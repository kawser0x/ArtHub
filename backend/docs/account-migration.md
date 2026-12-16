# ArtHub account migration

Migration 0005 keeps user UUIDs, roles, email verification state, artwork ownership and favorites. It creates a Better Auth credential with no usable password for each legacy password account lacking a provider. Existing provider credentials remain unchanged. It then removes password_hash, code_hash and expires from users. Keep verified_at for historical comparisons.

## Rehearsal

Run `npm run test:cutover` from backend/. The test populates a disposable database through migration 0004, saves a data directory snapshot, closes the source, restores the snapshot and compares account and marketplace records before and after 0005. It checks recovery, verification, permissions, native login and rejection of legacy routes and tokens. No external mail or persistent database is used.

## Persistent installation

1. Pause writes and stop the old API and workers. Record the current release, migration status and database name. Retain the original configuration and Better Auth secrets privately.
2. Use the database host's snapshot facility or PostgreSQL tools. Keep the backup encrypted outside this repository. The example below assumes authenticated PostgreSQL service profiles for the source and a separate empty rehearsal database. Choose a fresh backup path.

   ```powershell
   pg_dump --dbname="service=arthub_source" --format=custom --file="$env:BACKUP_FILE"
   if ($LASTEXITCODE) { throw "Backup failed" }
   pg_restore --dbname="service=arthub_rehearsal" --no-owner --exit-on-error "$env:BACKUP_FILE"
   if ($LASTEXITCODE) { throw "Restore failed" }
   ```

3. Compare account IDs, emails, roles, verified status, artwork IDs and owners, and favorite pairs between the source and restored copy. Keep any exported comparison files private. Stop on any mismatch. For the original prototype, verified status is derived from verified_at. For Prisma installations, use email_verified.
4. Set DATABASE_URL to the restored copy and confirm its target. Only for an original pre-Prisma database matching schema.sql, run `npx prisma migrate resolve --applied 0001_prototype`. Run `npm run db:migrate` and `npx prisma migrate status`. Compare the records again. Confirm existing credential hashes remain unchanged and legacy accounts have null credential passwords. Test a sample recovery with a captured mailbox.
5. After the rehearsal passes, apply the same migration sequence to the backed-up source during the write freeze. Start the new release with the existing BETTER_AUTH_SECRET. Remove JWT_SECRET from the active service. Check health, verified login and protected routes before accepting traffic. Direct legacy users to [account recovery](../README.md#account-recovery).

## Rollback

Keep writes paused. Restore the original backup into a new empty database and verify it against the recorded source. Point the previous release at that restore and validate it before reopening access. Never run the old API against the migrated tables. Rotate the old JWT signing secret if reactivating the previous release. Reconcile any writes made after the backup before switching databases.
