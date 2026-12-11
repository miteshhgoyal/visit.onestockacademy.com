import { dbConnect } from "@/lib/db";
import { Lead } from "@/lib/models/Lead";
import { requireAdmin } from "@/lib/admin-auth";
import { buildLeadFilterQuery, type LeadFilterParams } from "@/lib/lead-query";
import { AGE_BUCKETS } from "@/lib/lead-options";
import { getMetaLeadLookup } from "@/lib/meta-leads";
import { fail, json } from "@/lib/http";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const { searchParams } = new URL(req.url);

    const onlyFromMeta =
      searchParams.get("fromMeta") === "true" || searchParams.get("fromMeta") === "1";

    const filterParams: LeadFilterParams = {
      q: searchParams.get("q") || undefined,
      source: searchParams.getAll("source").length ? searchParams.getAll("source") : searchParams.get("source") || undefined,
      status: searchParams.getAll("status").length ? searchParams.getAll("status") : searchParams.get("status") || undefined,
      from: searchParams.get("from") || undefined,
      to: searchParams.get("to") || undefined,
    };

    await dbConnect();
    const baseQuery = buildLeadFilterQuery(filterParams);
    const metaLookup = await getMetaLeadLookup();

    // Determine which leads match Meta DB (and also support filtering stats by onlyFromMeta)
    const filteredStubs = await Lead.find(baseQuery, { _id: 1, phone: 1, email: 1, fromMeta: 1 }).lean();
    const matchedIds: unknown[] = [];
    for (const s of filteredStubs) {
      if (Boolean(s.fromMeta) || Boolean(metaLookup.match(s.phone, s.email))) {
        matchedIds.push(s._id);
      }
    }

    const matchQuery = onlyFromMeta ? { ...baseQuery, _id: { $in: matchedIds } } : baseQuery;

    const todayStart = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [globalCounts, facetResult] = await Promise.all([
      Promise.all([
        Lead.countDocuments({}),
        Lead.countDocuments({ createdAt: { $gte: todayStart } }),
        Lead.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
        Lead.countDocuments({ createdAt: { $gte: thirtyDaysAgo } }),
      ]),
      Lead.aggregate([
        { $match: matchQuery },
        {
          $addFields: {
            canonicalSource: {
              $let: {
                vars: { rawLower: { $toLower: { $ifNull: ["$source", ""] } } },
                in: {
                  $switch: {
                    branches: [
                      { case: { $eq: ["$$rawLower", "online"] }, then: "Online" },
                      { case: { $eq: ["$$rawLower", "offline"] }, then: "Offline" },
                      { case: { $eq: ["$$rawLower", "bootcamp"] }, then: "Bootcamp" },
                      { case: { $in: ["$$rawLower", ["", "unknown", "null"]] }, then: "No Source" },
                    ],
                    default: { $ifNull: ["$source", "No Source"] },
                  },
                },
              },
            },
            ageBucket: {
              $switch: {
                branches: [
                  { case: { $lte: ["$age", 20] }, then: "16-20" },
                  { case: { $lte: ["$age", 25] }, then: "21-25" },
                  { case: { $lte: ["$age", 30] }, then: "26-30" },
                  { case: { $lte: ["$age", 40] }, then: "31-40" },
                  { case: { $lte: ["$age", 50] }, then: "41-50" },
                ],
                default: "51+",
              },
            },
            dateStr: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$createdAt",
                timezone: "+05:30",
              },
            },
          },
        },
        {
          $facet: {
            kpis: [
              {
                $group: {
                  _id: null,
                  total: { $sum: 1 },
                  converted: {
                    $sum: { $cond: [{ $eq: ["$status", "converted"] }, 1, 0] },
                  },
                  totalDuplicates: { $sum: { $ifNull: ["$duplicateCount", 0] } },
                  avgAge: { $avg: "$age" },
                  ages: { $push: "$age" },
                },
              },
            ],
            timeSeries: [
              {
                $group: {
                  _id: { date: "$dateStr", source: "$canonicalSource" },
                  count: { $sum: 1 },
                },
              },
              { $sort: { "_id.date": 1 } },
            ],
            bySource: [
              {
                $group: {
                  _id: "$canonicalSource",
                  count: { $sum: 1 },
                  converted: {
                    $sum: { $cond: [{ $eq: ["$status", "converted"] }, 1, 0] },
                  },
                },
              },
              { $sort: { count: -1 } },
            ],
            byAge: [
              {
                $group: {
                  _id: "$ageBucket",
                  count: { $sum: 1 },
                },
              },
            ],
            byOccupation: [
              {
                $group: {
                  _id: "$occupation",
                  count: { $sum: 1 },
                },
              },
              { $sort: { count: -1 } },
            ],
            byCapital: [
              {
                $group: {
                  _id: "$tradingCapital",
                  count: { $sum: 1 },
                },
              },
              { $sort: { count: -1 } },
            ],
            byExperience: [
              {
                $group: {
                  _id: "$tradingExperience",
                  count: { $sum: 1 },
                },
              },
              { $sort: { count: -1 } },
            ],
            byCity: [
              {
                $group: {
                  _id: "$city",
                  count: { $sum: 1 },
                },
              },
              { $sort: { count: -1 } },
              { $limit: 10 },
            ],
            statusFunnel: [
              {
                $group: {
                  _id: "$status",
                  count: { $sum: 1 },
                },
              },
            ],
            sourceXExperience: [
              {
                $group: {
                  _id: { source: "$canonicalSource", experience: "$tradingExperience" },
                  count: { $sum: 1 },
                },
              },
            ],
            sourceXCapital: [
              {
                $group: {
                  _id: { source: "$canonicalSource", capital: "$tradingCapital" },
                  count: { $sum: 1 },
                },
              },
            ],
            ageXSource: [
              {
                $group: {
                  _id: { ageBucket: "$ageBucket", source: "$canonicalSource" },
                  count: { $sum: 1 },
                },
              },
            ],
            ageXCapital: [
              {
                $group: {
                  _id: { ageBucket: "$ageBucket", capital: "$tradingCapital" },
                  count: { $sum: 1 },
                },
              },
            ],
            ageXExperience: [
              {
                $group: {
                  _id: { ageBucket: "$ageBucket", experience: "$tradingExperience" },
                  count: { $sum: 1 },
                },
              },
            ],
          },
        },
      ]),
    ]);

    const facets = facetResult[0] || {};
    const rawKpis = facets.kpis?.[0] || {};

    const filteredTotal = rawKpis.total || 0;
    const convertedCount = rawKpis.converted || 0;
    const fromMetaCount = matchedIds.length;
    const fromMetaRate =
      filteredStubs.length > 0
        ? Math.round((fromMetaCount / filteredStubs.length) * 1000) / 10
        : 0;
    const totalDuplicates = rawKpis.totalDuplicates || 0;
    const avgAge = rawKpis.avgAge ? Math.round(rawKpis.avgAge * 10) / 10 : 0;

    let medianAge = 0;
    if (Array.isArray(rawKpis.ages) && rawKpis.ages.length > 0) {
      const sortedAges = [...rawKpis.ages].sort((a, b) => a - b);
      const mid = Math.floor(sortedAges.length / 2);
      medianAge =
        sortedAges.length % 2 !== 0
          ? sortedAges[mid]
          : Math.round(((sortedAges[mid - 1] + sortedAges[mid]) / 2) * 10) / 10;
    }

    const conversionRate =
      filteredTotal > 0 ? Math.round((convertedCount / filteredTotal) * 1000) / 10 : 0;

    const timeMap = new Map<string, Record<string, any>>();
    for (const item of facets.timeSeries || []) {
      const date = item._id.date;
      const src = item._id.source as string;
      const count = item.count as number;
      if (!timeMap.has(date)) {
        timeMap.set(date, { date, Online: 0, Offline: 0, "No Source": 0, Other: 0, total: 0 });
      }
      const entry = timeMap.get(date)!;
      if (src === "Online" || src === "Offline" || src === "No Source") {
        entry[src] = (entry[src] || 0) + count;
      } else {
        entry[src] = (entry[src] || 0) + count;
        entry.Other = (entry.Other || 0) + count;
      }
      if (src === "Online") entry.online = (entry.online || 0) + count;
      if (src === "Offline") entry.offline = (entry.offline || 0) + count;
      if (src === "Bootcamp") entry.bootcamp = (entry.bootcamp || 0) + count;
      if (src === "No Source") entry.unknown = (entry.unknown || 0) + count;
      entry.total += count;
    }

    const timeSeries = Array.from(timeMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    const bySource = (facets.bySource || []).map((s: any) => ({
      source: s._id || "No Source",
      count: s.count,
      sharePct: filteredTotal > 0 ? Math.round((s.count / filteredTotal) * 1000) / 10 : 0,
      conversionRate: s.count > 0 ? Math.round((s.converted / s.count) * 1000) / 10 : 0,
    }));

    const ageMap = new Map<string, number>();
    for (const a of facets.byAge || []) {
      ageMap.set(a._id, a.count);
    }
    const byAge = AGE_BUCKETS.map((bucket) => ({
      bucket,
      count: ageMap.get(bucket) || 0,
      sharePct: filteredTotal > 0 ? Math.round(((ageMap.get(bucket) || 0) / filteredTotal) * 1000) / 10 : 0,
    }));

    return json({
      ok: true,
      kpis: {
        totalLeadsAllTime: globalCounts[0],
        todayLeads: globalCounts[1],
        last7DaysLeads: globalCounts[2],
        last30DaysLeads: globalCounts[3],
        filteredTotal,
        conversionRate,
        fromMetaCount,
        fromMetaRate,
        totalDuplicates,
        avgAge,
        medianAge,
      },
      timeSeries,
      bySource,
      byAge,
      byOccupation: facets.byOccupation?.map((o: any) => ({ occupation: o._id, count: o.count })) || [],
      byCapital: facets.byCapital?.map((c: any) => ({ capital: c._id, count: c.count })) || [],
      byExperience: facets.byExperience?.map((e: any) => ({ experience: e._id, count: e.count })) || [],
      byCity: facets.byCity?.map((c: any) => ({ city: c._id, count: c.count })) || [],
      statusFunnel: facets.statusFunnel?.map((s: any) => ({ status: s._id, count: s.count })) || [],
      crossTabs: {
        sourceXExperience: facets.sourceXExperience || [],
        sourceXCapital: facets.sourceXCapital || [],
        ageXSource: facets.ageXSource || [],
        ageXCapital: facets.ageXCapital || [],
        ageXExperience: facets.ageXExperience || [],
      },
    });
  } catch (error: any) {
    if (error?.status === 401) return fail(401, "unauthorized");
    console.error("[api/admin/stats] Error:", error);
    return fail(500, "failed_to_fetch_stats");
  }
}
