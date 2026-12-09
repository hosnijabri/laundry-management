"use server";

import { z } from "zod";
import { runAction } from "@/lib/session";
import { RuleError } from "@/lib/rules";
import { audit } from "@/lib/domain";
import { createBackup, restoreBackup, syncCopies } from "@/lib/backup";

export async function backupNow(raw: unknown) {
  return runAction(z.object({}), "settings.manage", raw, async (_input, { user, db }) => {
    const { name, copied } = await createBackup("manual").catch((e) => {
      console.error(e);
      throw new RuleError("backup_failed");
    });
    await audit(db, user, "DB_BACKUP", "Database", name, null, { name });
    return { name, copied };
  });
}

/** Owner only. The current state is backed up first, so a restore can itself be undone. */
export async function restoreFromBackup(raw: unknown) {
  return runAction(
    z.object({ name: z.string().regex(/^[\w.-]+\.dump$/), confirm: z.literal(true) }),
    "settings.manage",
    raw,
    async (input, { user, db }) => {
      const { name: safety } = await createBackup("before-restore").catch((e) => {
        console.error(e);
        throw new RuleError("backup_failed");
      });
      await restoreBackup(input.name).catch((e) => {
        console.error(e);
        throw new RuleError("restore_failed");
      });
      // Written into the restored database; skipped if this owner did not exist yet in that backup.
      await audit(db, user, "DB_RESTORE", "Database", input.name, null, { restored: input.name, safety }).catch(() => {});
      return { safety };
    },
  );
}

/** Copies any backups missing from the extra (cloud-synced / USB) folder. */
export async function syncBackupCopies(raw: unknown) {
  return runAction(z.object({}), "settings.manage", raw, async () => {
    const copied = await syncCopies().catch((e) => {
      console.error(e);
      throw new RuleError("backup_copy_failed");
    });
    return { copied };
  });
}
