# CampusX Database Backup, Migration & Recovery Guide

**Database Engine:** MongoDB / MongoDB Atlas (`mongoose@9.13.4` + `mongodb@7.9.1`; replica set required for multi-document ACID transactions).  
**Financial & Historical Integrity:** Money is stored in integer paise (`currency: "INR"`), timestamps in UTC, `DepositLedgerEntry` is append-only, and `AuditLog` pre-hooks prevent update/delete tampering.

---

## 1. Current Observed Database & Backup Status

- **Automated Code Verification (`PASS`):** Multi-document transactions, `SchemaMigration` ledger, and `--dry-run` idempotency verified against `MongoMemoryReplSet` (`server/tests/securityHardening.test.js`, `bookings.test.js`, `razorpayPayments.test.js`).
- **Local Atlas Dev Inspection (`PARTIAL`):** Earlier read-only `db:migrate -- --dry-run` against the configured `development` Atlas cluster (`<configured-dev-atlas-shard-host>.mongodb.net`) reported `DRY_RUN_PENDING` (`collegesMissingTimezone=0, updatedColleges=0, modelsChecked=24`). A subsequent workstation probe returned Atlas IP-allowlist SSL rejection (`tlsv1 alert internal error`), demonstrating IP allowlisting is active.
- **External Provider Configuration (`PARTIAL` / Pending Manual Verification):** MongoDB Atlas automated snapshot schedule, retention policy, and isolated staging DB restore drill have **not** yet been verified in the Atlas Console.

---

## 2. Atlas Backup & Retention Verification Procedure

1. Open **MongoDB Atlas Console** -> target staging/production cluster -> **Backup**:
   - Confirm **Cloud Backup** (Continuous or Scheduled Snapshots) is enabled (note: Atlas M0 free tier lacks managed snapshots; use scheduled `mongodump` or upgrade to M10+ for Point-in-Time Restore).
   - Record snapshot frequency and retention policy (e.g., daily snapshots retained >= 7 days).
2. Identify the **latest completed snapshot ID & timestamp** before any staging migration or release gate.
3. Confirm database user least privilege (`readWrite` on CampusX target DB only) and **separate databases/clusters** for `development`, `staging`, and `production` so staging never connects to a dev DB.

---

## 3. Isolated Staging Restore Drill Procedure (Never Restore Over Live DB)

> **CRITICAL:** Never restore over production or the existing development database. Always restore into a fresh temporary database or dedicated staging cluster.

```powershell
# Option A: Logical backup & isolated restore test using mongodump / mongorestore
mongodump --uri="$env:SOURCE_MONGODB_URI" --archive=".\backups\campusx-backup.archive.gz" --gzip --oplog

# Restore into a separate isolated database/URI (never live dev/prod!)
mongorestore --uri="$env:ISOLATED_STAGING_RESTORE_URI" --archive=".\backups\campusx-backup.archive.gz" --gzip --nsExclude="admin.*"
```

If using **Atlas Cloud Backup Restore**, choose **Restore -> Download / Restore to another staging cluster**, never **Replace source cluster** during a drill.

### Post-Restore Verification Steps
1. Verify index integrity on the restored target:
   ```powershell
   npm --prefix server run db:init-indexes
   ```
2. Verify collections and counts (`College`, `User`, `RentalItem`, `Booking`, `Payment`, `DepositHold`, `DepositLedgerEntry`, `ServiceOrder`, `Service`, `AuditLog`, `SchemaMigration`).
3. Verify application connectivity to the restored database by checking `GET /api/v1/health/ready` returns `200 OK` (`database.isReady: true`, `supportsTransactions: true`).
4. Record RPO, RTO, snapshot ID, timestamp, restored DB name, verified counts, and operator sign-off in `docs/PRODUCTION_RELEASE_GATE.md`.

### Current Restore Drill Status (`PARTIAL` — Not Yet Executed)
- **Target RPO / RTO (Recommended Staging & Production Targets):** RPO <= 24 hours (daily automated snapshots; <= 1 hour if Atlas M10+ Continuous PITR is enabled); RTO <= 2 hours for logical/snapshot restore to a fresh database.
- **Actual Restore Result:** **Not yet executed against a live Atlas backup.** Automated `SchemaMigration` / `--dry-run` checks pass in tests (`MongoMemoryReplSet`) and ran read-only earlier against the configured dev Atlas cluster, but backup restoration remains `PARTIAL` until an operator completes the isolated restore drill above.

---

## 4. Forward-Only Schema Migrations (`SchemaMigration`)

1. **Read-Only Staging Dry-Run (`--dry-run`):**
   ```powershell
   npm --prefix server run db:migrate -- --dry-run
   ```
   - Verifies SHA-256 checksums (`version:name:description`) against `SchemaMigration`.
   - Reports pending migrations, missing required defaults (`College.timezone`), and Mongoose index conflicts across all 24 models **without modifying any records**.
2. **Apply Authorized Migration (only after verified snapshot & explicit sign-off):**
   ```powershell
   npm --prefix server run db:migrate
   ```
