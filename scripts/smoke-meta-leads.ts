import { getMetaLeadModel } from "../lib/models/MetaLead";
import {
  findExistingMetaLead,
  getMetaLeadStats,
  getMetaLeadFilters,
  buildMetaLeadFilterQuery,
} from "../lib/meta-leads";
import { dbConnect } from "../lib/db";
import { dbConnectMeta } from "../lib/db-meta";

function assert(condition: boolean, name: string, detail?: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${name}`);
  } else {
    console.error(`  ❌ FAIL: ${name}${detail ? ` (${detail})` : ""}`);
    process.exitCode = 1;
  }
}

async function main() {
  console.log("\n👉 Meta Leads smoke test (cross-DB dedupe + stats + filters)");
  await dbConnect();
  await dbConnectMeta();

  const MetaLead = await getMetaLeadModel();
  const leadgenId = `smoke_${Date.now()}`;
  const testPhone = "+919876543210";
  const testEmail = "smoke.user@example.com";

  // Clean up any stray smoke docs from previous runs
  await MetaLead.deleteMany({
    $or: [
      { phoneKey: "919876543210" },
      { emailKey: "smoke.user@example.com" },
      { leadgen_id: /^smoke_/ },
    ],
  });

  // Seed a Meta Ads lead in the OTHER DB (meta_leads collection)
  const created = await MetaLead.create({
    leadgen_id: leadgenId,
    sourceKey: "smoke_source",
    sourceLabel: "Smoke Campaign",
    name: "Smoke User",
    phone: "+919876543210",
    phoneKey: "919876543210",
    email: "smoke.user@example.com",
    emailKey: "smoke.user@example.com",
    city: "Delhi",
    status: "contacted",
    visitStatus: "visited",
    leadChannel: "online",
    adType: "online",
    campaign_id: "camp_123",
    campaign_name: "Smoke Campaign",
    ad_name: "Smoke Ad",
    created_time: new Date(),
    createdAt: new Date(),
  });
  console.log(`  Seeded meta lead id=${created._id}`);

  // 1. Dedupe check by phone (with formatting variance) + email (case variance)
  const byPhone = await findExistingMetaLead({
    phone: "+91 98765-43210", // same digits, different format
  });
  assert(!!byPhone && byPhone.phoneKey === "919876543210", "findExistingMetaLead matches by normalized phone");

  const byEmail = await findExistingMetaLead({
    email: "SMOKE.USER@Example.Com", // case variance
  });
  assert(!!byEmail && byEmail.emailKey === "smoke.user@example.com", "findExistingMetaLead matches by normalized email");

  const byLeadgen = await findExistingMetaLead({ leadgenId });
  assert(!!byLeadgen && byLeadgen.leadgenId === leadgenId, "findExistingMetaLead matches by leadgen_id");

  const notFound = await findExistingMetaLead({ phone: "+910000000000", email: "none@example.com" });
  assert(!notFound, "findExistingMetaLead returns null for unknown lead");

  // 2. Stats
  const stats = await getMetaLeadStats({});
  assert(typeof stats.kpis.totalLeads === "number" && stats.kpis.totalLeads >= 1, "stats totalLeads >= 1");
  assert(stats.kpis.visitedLeads >= 1, "stats visitedLeads >= 1");
  assert(Array.isArray(stats.byVisitStatus) && stats.byVisitStatus.length >= 1, "stats byVisitStatus present");
  assert(Array.isArray(stats.timeSeries) && stats.timeSeries.length === 30, "stats timeSeries has 30 days");
  console.log(`  Stats: total=${stats.kpis.totalLeads} visited=${stats.kpis.visitedLeads} conversion=${stats.kpis.conversionRate}%`);

  // Stats filtered by channel
  const channelStats = await getMetaLeadStats({ leadChannel: "online" });
  assert(channelStats.kpis.totalLeads >= 1, "stats filter by leadChannel works");

  // Filtered query builder sanity
  const q = buildMetaLeadFilterQuery({ q: "Smoke", visitStatus: "visited" });
  assert(q.$or?.length === 5 && q.visitStatus === "visited", "buildMetaLeadFilterQuery builds correctly");

  // 3. Filters dropdowns
  const filters = await getMetaLeadFilters();
  assert(Array.isArray(filters.leadChannel) && filters.leadChannel.includes("online"), "filters include leadChannel");
  assert(Array.isArray(filters.visitStatus) && filters.visitStatus.includes("visited"), "filters include visitStatus");
  assert(Array.isArray(filters.status) && filters.status.includes("contacted"), "filters include status");
  console.log(
    `  Filters: channels=${JSON.stringify(filters.leadChannel)} visits=${JSON.stringify(filters.visitStatus)}`
  );

  // Cleanup smoke data
  await MetaLead.deleteMany({
    $or: [
      { phoneKey: "919876543210" },
      { emailKey: "smoke.user@example.com" },
      { leadgen_id: leadgenId },
    ],
  });
  console.log("  Cleaned up smoke data");
  console.log("🏁 Meta Leads smoke test complete\n");
}

main().catch((err) => {
  console.error("Smoke test failed:", err);
  process.exitCode = 1;
});
