/**
 * One-off data normalization script for existing leads in MongoDB.
 *
 * NOTE: DO NOT RUN WITHOUT EXPLICIT APPROVAL.
 *
 * Usage:
 *   Dry-run (default, read-only stats):
 *     tsx --env-file=.env scripts/normalize-source.ts
 *
 *   Execute updates:
 *     tsx --env-file=.env scripts/normalize-source.ts --apply
 */

import { dbConnect } from "../lib/db";
import { Lead } from "../lib/models/Lead";

async function main() {
  const isApply = process.argv.includes("--apply");

  console.log(`\n======================================================`);
  console.log(`[Lead Source Normalization Script]`);
  console.log(`Mode: ${isApply ? "🚀 APPLYING CHANGES" : "🔍 DRY RUN (No writes)"}`);
  console.log(`======================================================\n`);

  await dbConnect();

  // 1. Identify "online" (lowercase, uppercase variants, not exactly "Online")
  const onlineQuery = {
    source: { $in: ["online", "ONLINE", "OnLine"], $ne: "Online" },
  };
  const onlineCount = await Lead.countDocuments(onlineQuery);

  // 2. Identify "offline" (lowercase, uppercase variants, not exactly "Offline")
  const offlineQuery = {
    source: { $in: ["offline", "OFFLINE", "OffLine"], $ne: "Offline" },
  };
  const offlineCount = await Lead.countDocuments(offlineQuery);

  // 3. Identify legacy "bootcamp", "unknown", empty string "" to be set to null
  const nullQuery = {
    source: { $in: ["unknown", "UNKNOWN", "", "bootcamp", "BOOTCAMP"] },
  };
  const nullCount = await Lead.countDocuments(nullQuery);

  // 4. Identify leads that already have canonical values
  const alreadyCanonicalOnline = await Lead.countDocuments({ source: "Online" });
  const alreadyCanonicalOffline = await Lead.countDocuments({ source: "Offline" });
  const alreadyNull = await Lead.countDocuments({ source: null });

  console.log(`Current Status in Database:`);
  console.log(`  - Already canonical 'Online'  : ${alreadyCanonicalOnline}`);
  console.log(`  - Already canonical 'Offline' : ${alreadyCanonicalOffline}`);
  console.log(`  - Already canonical null      : ${alreadyNull}`);
  console.log(`\nPending Normalizations:`);
  console.log(`  - 'online' variants -> 'Online': ${onlineCount}`);
  console.log(`  - 'offline' variants -> 'Offline': ${offlineCount}`);
  console.log(`  - 'unknown' / 'bootcamp' / '' -> null: ${nullCount}`);
  console.log(`  - Total records to normalize: ${onlineCount + offlineCount + nullCount}`);

  if (!isApply) {
    console.log(`\n👉 Dry run complete. No modifications were made to the database.`);
    console.log(`   To apply these changes, re-run with: tsx --env-file=.env scripts/normalize-source.ts --apply\n`);
    process.exit(0);
  }

  console.log(`\nApplying updates to MongoDB collection 'leads'...`);

  if (onlineCount > 0) {
    const res = await Lead.updateMany(onlineQuery, { $set: { source: "Online" } });
    console.log(`  ✓ Updated ${res.modifiedCount} records to 'Online'`);
  }

  if (offlineCount > 0) {
    const res = await Lead.updateMany(offlineQuery, { $set: { source: "Offline" } });
    console.log(`  ✓ Updated ${res.modifiedCount} records to 'Offline'`);
  }

  if (nullCount > 0) {
    const res = await Lead.updateMany(nullQuery, { $set: { source: null } });
    console.log(`  ✓ Updated ${res.modifiedCount} records to null`);
  }

  console.log(`\n✅ Normalization finished successfully.\n`);
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Normalization script error:", err);
  process.exit(1);
});
