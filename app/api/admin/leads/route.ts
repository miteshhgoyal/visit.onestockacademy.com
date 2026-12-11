import { isValidObjectId } from "mongoose";
import { dbConnect } from "@/lib/db";
import { Lead } from "@/lib/models/Lead";
import { requireAdmin } from "@/lib/admin-auth";
import { buildLeadFilterQuery, type LeadFilterParams } from "@/lib/lead-query";
import { LEAD_STATUS_OPTIONS, type LeadStatus } from "@/lib/lead-options";
import { getMetaLeadLookup } from "@/lib/meta-leads";
import { fail, json } from "@/lib/http";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const { searchParams } = new URL(req.url);

    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "25", 10)));
    const skip = (page - 1) * limit;
    const onlyFromMeta =
      searchParams.get("fromMeta") === "true" || searchParams.get("fromMeta") === "1";

    const filterParams: LeadFilterParams = {
      q: searchParams.get("q") || undefined,
      source: searchParams.getAll("source").length ? searchParams.getAll("source") : searchParams.get("source") || undefined,
      status: searchParams.getAll("status").length ? searchParams.getAll("status") : searchParams.get("status") || undefined,
      occupation: searchParams.getAll("occupation").length ? searchParams.getAll("occupation") : searchParams.get("occupation") || undefined,
      tradingCapital: searchParams.getAll("tradingCapital").length ? searchParams.getAll("tradingCapital") : searchParams.get("tradingCapital") || undefined,
      tradingExperience: searchParams.getAll("tradingExperience").length ? searchParams.getAll("tradingExperience") : searchParams.get("tradingExperience") || undefined,
      ageMin: searchParams.get("ageMin") || undefined,
      ageMax: searchParams.get("ageMax") || undefined,
      city: searchParams.get("city") || undefined,
      from: searchParams.get("from") || undefined,
      to: searchParams.get("to") || undefined,
    };

    const baseQuery = buildLeadFilterQuery(filterParams);

    const allowedSortFields = new Set([
      "createdAt",
      "name",
      "email",
      "phone",
      "age",
      "city",
      "source",
      "status",
      "fromMeta",
    ]);
    const requestedSort = searchParams.get("sortField") || "createdAt";
    const sortField = allowedSortFields.has(requestedSort) ? requestedSort : "createdAt";
    const sortOrder = searchParams.get("sortOrder") === "asc" ? 1 : -1;
    const sort = { [sortField]: sortOrder } as Record<string, 1 | -1>;

    await dbConnect();
    const [metaLookup, allStubs, rawPageLeads] = await Promise.all([
      getMetaLeadLookup(),
      Lead.find(baseQuery, { _id: 1, phone: 1, email: 1, fromMeta: 1 }).lean(),
      onlyFromMeta
        ? Promise.resolve(null)
        : Lead.find(baseQuery).sort(sort).skip(skip).limit(limit).lean(),
    ]);

    const matchedIds: string[] = [];
    for (const stub of allStubs) {
      const isMeta = Boolean(stub.fromMeta) || Boolean(metaLookup.match(stub.phone, stub.email));
      if (isMeta) matchedIds.push(stub._id.toString());
    }

    const totalMatching = allStubs.length;
    const fromMetaCount = matchedIds.length;
    const effectiveTotal = onlyFromMeta ? fromMetaCount : totalMatching;

    const leads = onlyFromMeta
      ? matchedIds.length > 0
        ? await Lead.find({ ...baseQuery, _id: { $in: matchedIds } })
            .sort(sort)
            .skip(skip)
            .limit(limit)
            .lean()
        : []
      : (rawPageLeads ?? []);

    const formatted = leads.map((l) => {
      const liveMatch = metaLookup.match(l.phone, l.email);
      const isFromMeta = Boolean(l.fromMeta) || Boolean(liveMatch);
      const metaMatch = liveMatch
        ? {
            metaLeadId: liveMatch.metaLeadId,
            campaignName: liveMatch.campaignName,
            adName: liveMatch.adName,
            leadChannel: liveMatch.leadChannel,
            createdTime: liveMatch.createdTime ? new Date(liveMatch.createdTime).toISOString() : null,
          }
        : l.metaMatch
        ? {
            metaLeadId: l.metaMatch.metaLeadId,
            campaignName: l.metaMatch.campaignName ?? null,
            adName: l.metaMatch.adName ?? null,
            leadChannel: l.metaMatch.leadChannel ?? null,
            createdTime: l.metaMatch.createdTime ? new Date(l.metaMatch.createdTime).toISOString() : null,
          }
        : undefined;

      return {
        ...l,
        _id: l._id.toString(),
        fromMeta: isFromMeta,
        metaMatch,
        createdAt: l.createdAt.toISOString(),
        updatedAt: l.updatedAt.toISOString(),
        consentAt: l.consentAt ? l.consentAt.toISOString() : undefined,
        lastSubmittedAt: l.lastSubmittedAt ? l.lastSubmittedAt.toISOString() : undefined,
      };
    });

    return json({
      ok: true,
      leads: formatted,
      counts: {
        all: totalMatching,
        fromMeta: fromMetaCount,
        nonMeta: Math.max(0, totalMatching - fromMetaCount),
      },
      metaDbConnected: metaLookup.available,
      pagination: {
        total: effectiveTotal,
        page,
        limit,
        totalPages: Math.ceil(effectiveTotal / limit) || 1,
      },
    });
  } catch (error: any) {
    if (error?.status === 401) {
      return fail(401, "unauthorized");
    }
    console.error("[api/admin/leads GET] Error:", error);
    return fail(500, "failed_to_fetch_leads");
  }
}

// Bulk update status
export async function PATCH(req: Request) {
  try {
    await requireAdmin(req);
    const body = await req.json();
    const { ids, all, filters, status } = body;

    if (!LEAD_STATUS_OPTIONS.includes(status as LeadStatus)) {
      return fail(400, "invalid_status", { message: "Invalid status value" });
    }

    await dbConnect();

    if (all && filters) {
      const query = buildLeadFilterQuery(filters);
      const res = await Lead.updateMany(query, { $set: { status, updatedAt: new Date() } });
      return json({ ok: true, modifiedCount: res.modifiedCount });
    }

    if (!Array.isArray(ids) || ids.length === 0) {
      return fail(400, "no_ids", { message: "No lead IDs provided" });
    }

    const validIds = ids.filter((id) => isValidObjectId(id));
    const result = await Lead.updateMany(
      { _id: { $in: validIds } },
      { $set: { status, updatedAt: new Date() } }
    );

    return json({ ok: true, modifiedCount: result.modifiedCount });
  } catch (error: any) {
    if (error?.status === 401) return fail(401, "unauthorized");
    console.error("[api/admin/leads PATCH] Error:", error);
    return fail(500, "failed_to_bulk_update");
  }
}

// Bulk delete
export async function DELETE(req: Request) {
  try {
    await requireAdmin(req);
    const body = await req.json();
    const { ids, all, filters } = body;

    await dbConnect();

    if (all && filters) {
      const query = buildLeadFilterQuery(filters);
      const res = await Lead.deleteMany(query);
      return json({ ok: true, deletedCount: res.deletedCount });
    }

    if (!Array.isArray(ids) || ids.length === 0) {
      return fail(400, "no_ids", { message: "No lead IDs provided" });
    }

    const validIds = ids.filter((id) => isValidObjectId(id));
    const result = await Lead.deleteMany({ _id: { $in: validIds } });

    return json({ ok: true, deletedCount: result.deletedCount });
  } catch (error: any) {
    if (error?.status === 401) return fail(401, "unauthorized");
    console.error("[api/admin/leads DELETE] Error:", error);
    return fail(500, "failed_to_bulk_delete");
  }
}
