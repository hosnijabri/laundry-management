// Nightly backup: `npm run db:backup` (scheduled by scripts/backup.cmd). Keeps automatic backups 30 days.
import "dotenv/config";
import { createBackup, pruneAutoBackups } from "../src/lib/backup";

async function main() {
  const { name, copied } = await createBackup("auto");
  const removed = await pruneAutoBackups(30);
  console.log(`${new Date().toISOString()} backup ${name}${copied === null ? "" : copied ? " (copied)" : " (COPY FAILED)"}; removed ${removed.length} older than 30 days`);
}

main().catch((e) => {
  console.error(new Date().toISOString(), "backup failed:", e);
  process.exit(1);
});
