// Database backups with PostgreSQL's own tools (pg_dump / pg_restore). Used by Settings → Backups
// and by the nightly task (scripts/backup.ts). No "server-only" import: the nightly script runs in plain Node.
//
// shortcut: a backup is the WHOLE database (every shop/tenant). Fine for one self-hosted shop;
// before hosting several shops on one database, restrict restore to a platform admin or dump per tenant.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { copyFile, mkdir, readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";

const run = promisify(execFile);

export const BACKUP_DIR = path.resolve(process.env.BACKUP_DIR || "backups");
const NAME = /^[\w.-]+\.dump$/;
const tool = (name: string) => (process.env.PG_BIN_DIR ? path.join(process.env.PG_BIN_DIR, name) : name);

/** libpq-style connection string: Prisma's ?schema=… parameter is not understood by pg_dump. */
function dbUrl() {
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.delete("schema");
  return url.toString();
}

export type BackupKind = "auto" | "manual" | "before-restore";
export type BackupFile = { name: string; kind: BackupKind; size: number; at: string };

const kindOf = (name: string): BackupKind =>
  name.startsWith("auto-") ? "auto" : name.startsWith("before-restore-") ? "before-restore" : "manual";

/** Optional second folder (USB drive, cloud-synced folder) that gets a copy of every backup, so one dead disk cannot take both. */
export const copyDir = () => (process.env.BACKUP_COPY_DIR ? path.resolve(process.env.BACKUP_COPY_DIR) : null);

/** `copied`: null = no extra folder is set, false = the copy failed (the backup itself is still saved). */
export async function createBackup(kind: BackupKind): Promise<{ name: string; copied: boolean | null }> {
  await mkdir(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-"); // UTC, sortable
  const file = path.join(BACKUP_DIR, `${kind}-${stamp}.dump`);
  await run(tool("pg_dump"), ["--format=custom", "--no-owner", `--file=${file}`, `--dbname=${dbUrl()}`]);
  const name = path.basename(file);
  const extra = copyDir();
  if (!extra) return { name, copied: null };
  try {
    await mkdir(extra, { recursive: true });
    await copyFile(file, path.join(extra, name));
    return { name, copied: true };
  } catch (e) {
    console.error("backup copy failed:", e);
    return { name, copied: false };
  }
}

/** Copies every backup the extra folder is missing (e.g. taken before the folder was set, or while it was unplugged). */
export async function syncCopies(): Promise<number> {
  const extra = copyDir();
  if (!extra) return 0;
  await mkdir(extra, { recursive: true });
  const have = new Set((await listBackups(extra)).map((b) => b.name));
  const missing = (await listBackups()).filter((b) => !have.has(b.name));
  for (const b of missing) await copyFile(path.join(BACKUP_DIR, b.name), path.join(extra, b.name));
  return missing.length;
}

export async function listBackups(dir = BACKUP_DIR): Promise<BackupFile[]> {
  const names = (await readdir(dir).catch(() => [] as string[])).filter((n) => NAME.test(n));
  const rows = await Promise.all(
    names.map(async (name) => {
      const s = await stat(path.join(dir, name));
      return { name, kind: kindOf(name), size: s.size, at: s.mtime.toISOString() };
    }),
  );
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

/**
 * Replaces the whole database with a backup, in one transaction (on any error nothing changes),
 * then applies migrations the backup may predate so the app's tables match the code again.
 */
export async function restoreBackup(name: string): Promise<void> {
  if (!NAME.test(name)) throw new Error("invalid backup name");
  const file = path.join(BACKUP_DIR, name);
  await stat(file);
  await run(tool("pg_restore"), ["--clean", "--if-exists", "--no-owner", "--single-transaction", `--dbname=${dbUrl()}`, file]);
  await run(process.execPath, [path.resolve("node_modules/prisma/build/index.js"), "migrate", "deploy"], { env: process.env });
}

/** Deletes automatic backups older than `days`. Manual and before-restore backups are kept. */
export async function pruneAutoBackups(days = 30): Promise<string[]> {
  const cutoff = Date.now() - days * 86_400_000;
  const prune = async (dir: string) => {
    const old = (await listBackups(dir)).filter((b) => b.kind === "auto" && new Date(b.at).getTime() < cutoff);
    await Promise.all(old.map((b) => unlink(path.join(dir, b.name))));
    return old.map((b) => b.name);
  };
  const extra = copyDir();
  if (extra) await prune(extra).catch((e) => console.error("backup copy prune failed:", e));
  return prune(BACKUP_DIR);
}
