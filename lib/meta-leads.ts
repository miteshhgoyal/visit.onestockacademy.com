import { getMetaLeadModel } from "@/lib/models/MetaLead";
import { escapeRegex } from "@/lib/lead-query";

/**
 * A lead already present in the Meta Ads leads collection (other DB).
 * Returned by findExistingMetaLead() so the submission flow can treat it
 * as a duplicate without creating a new CRM record.
 */
export interface ExistingMetaLead {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  phoneKey: string | null;
  emailKey: string | null;
  leadChannel: string | null;
  sourceLabel: string | null;
  campaignId: string | null;
  campaignName: string | null;
  adName: string | null;
  sourceKey: string;
  status: string;
  visitStatus: string | null;
  visitDate: Date | null;
  courseSold: string | null;
  isDuplicate: boolean;
  archived: boolean;
  createdTime: Date | null;
  leadgenId: string | null;
}

export interface MetaLeadFilterParams {
  q?: string;
  leadChannel?: string | string[];
  status?: string | string[];
  visitStatus?: string | string[];
  adType?: string | string[];
  courseSold?: string | string[];
  campaign?: string | string[];
  sourceKey?: string;
  sourceLabel?: string;
  assignedTo?: string;
  tags?: string | string[];
  phone?: string;
  email?: string;
  isDuplicate?: boolean;
  archived?: boolean;
  from?: string; // YYYY-MM-DD (against created_time)
  to?: string; // YYYY-MM-DD (against created_time)
}

/** Normalizes a phone to its digits-only dedupe key. */
export function metaPhoneKey(rawPhone: string): string | null {
  const digits = rawPhone.replace(/\D/g, "");
  return digits.length > 0 ? digits : null;
}

/**
 * Generates normalized phone key candidates (full digits + last 10 digits + 91-prefixed)
 * so E.164 numbers (+919876543210) match both 10-digit (`9876543210`) and 12-digit (`919876543210`) keys.
 */
export function metaPhoneCandidates(rawPhone: string): string[] {
  const digits = rawPhone.replace(/\D/g, "");
  if (!digits) return [];
  const set = new Set<string>([digits]);
  if (digits.length > 10) {
    set.add(digits.slice(-10));
  } else if (digits.length === 10) {
    set.add(`91${digits}`);
  }
  return Array.from(set);
}

/** Normalizes an email to its dedupe key. */
export function metaEmailKey(rawEmail: string): string | null {
  const normalized = rawEmail.trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
}

function toArray(val: string | string[] | undefined): string[] {
  if (!val) return [];
  if (Array.isArray(val))
    return val.flatMap((v) => String(v).split(",")).map((s) => s.trim()).filter(Boolean);
  return String(val).split(",").map((s) => s.trim()).filter(Boolean);
}

/** Parses YYYY-MM-DD into a UTC Date representing start of day in Asia/Kolkata (+05:30). */
function istStartOfDay(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
  return new Date(utcDate.getTime() - (5 * 60 + 30) * 60 * 1000);
}

/** Parses YYYY-MM-DD into a UTC Date representing end of day in Asia/Kolkata (+05:30). */
function istEndOfDay(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999));
  return new Date(utcDate.getTime() - (5 * 60 + 30) * 60 * 1000);
}

/**
 * Checks the Meta Ads leads collection (other DB) for a lead matching this
 * person's phone, email, or Meta leadgen id. Returns null when not found.
 */
export async function findExistingMetaLead(input: {
  phone?: string | null;
  email?: string | null;
  leadgenId?: string | null;
}): Promise<ExistingMetaLead | null> {
  const MetaLead = await getMetaLeadModel();

  const or: any[] = [];
  if (input.leadgenId) or.push({ leadgen_id: input.leadgenId });
  if (input.phone) {
    const candidates = metaPhoneCandidates(input.phone);
    if (candidates.length > 0) {
      or.push(
        { phoneKey: { $in: candidates } },
        { paidFromPhoneKeys: { $in: candidates } },
        { phone: input.phone }
      );
      for (const c of candidates) {
        if (c.length === 10) or.push({ phone: `+91${c}` });
        else if (c.length > 10) or.push({ phone: `+${c}` });
      }
    }
  }
  if (input.email) {
    const ek = metaEmailKey(input.email);
    if (ek) or.push({ emailKey: ek }, { email: ek });
  }
  if (or.length === 0) return null;

  const doc = await MetaLead.findOne({ $or: or }).lean<any>();
  if (!doc) return null;

  return {
    id: doc._id?.toString() ?? "",
    name: doc.name || "",
    phone: doc.phone || "",
    email: doc.email ?? null,
    phoneKey: doc.phoneKey ?? null,
    emailKey: doc.emailKey ?? null,
    leadChannel: doc.leadChannel ?? null,
    sourceLabel: doc.sourceLabel ?? null,
    campaignId: doc.campaign_id ?? null,
    campaignName: doc.campaign_name ?? null,
    adName: doc.ad_name ?? null,
    sourceKey: doc.sourceKey || "",
    status: doc.status,
    visitStatus: doc.visitStatus ?? null,
    visitDate: doc.visitDate ?? null,
    courseSold: doc.courseSold ?? null,
    isDuplicate: Boolean(doc.isDuplicate),
    archived: Boolean(doc.archived),
    createdTime: doc.created_time ?? null,
    leadgenId: doc.leadgen_id ?? null,
  };
}

export interface MetaMatchSummary {
  metaLeadId: string;
  campaignName: string | null;
  adName: string | null;
  leadChannel: string | null;
  createdTime: Date | null;
}

export interface MetaLeadLookup {
  available: boolean;
  match(phone?: string | null, email?: string | null): MetaMatchSummary | null;
}

const gMetaLookup = globalThis as unknown as {
  _metaLookupCache?: {
    expiresAt: number;
    byPhone: Map<string, MetaMatchSummary>;
    byEmail: Map<string, MetaMatchSummary>;
  };
};

/**
 * Loads a lightweight in-memory lookup index from the other DB's `meta_leads`
 * collection (cached for 30s) to check whether any reception lead came from Meta.
 * Fails open (returns `{ available: false, match: () => null }`) if Meta DB is unreachable.
 */
export async function getMetaLeadLookup(forceRefresh = false): Promise<MetaLeadLookup> {
  const now = Date.now();
  const cached = gMetaLookup._metaLookupCache;
  if (!forceRefresh && cached && cached.expiresAt > now) {
    return {
      available: true,
      match(phone?: string | null, email?: string | null) {
        if (phone) {
          for (const c of metaPhoneCandidates(phone)) {
            const hit = cached.byPhone.get(c);
            if (hit) return hit;
          }
        }
        if (email) {
          const ek = metaEmailKey(email);
          if (ek) {
            const hit = cached.byEmail.get(ek);
            if (hit) return hit;
          }
        }
        return null;
      },
    };
  }

  try {
    const MetaLead = await getMetaLeadModel();
    const docs = await MetaLead.find(
      {},
      {
        phoneKey: 1,
        phone: 1,
        paidFromPhoneKeys: 1,
        emailKey: 1,
        email: 1,
        campaign_name: 1,
        ad_name: 1,
        leadChannel: 1,
        created_time: 1,
      }
    )
      .sort({ created_time: -1 })
      .lean<any[]>();

    const byPhone = new Map<string, MetaMatchSummary>();
    const byEmail = new Map<string, MetaMatchSummary>();

    for (const d of docs) {
      const summary: MetaMatchSummary = {
        metaLeadId: d._id?.toString() ?? "",
        campaignName: d.campaign_name ?? null,
        adName: d.ad_name ?? null,
        leadChannel: d.leadChannel ?? null,
        createdTime: d.created_time ?? null,
      };

      const phoneInputs: string[] = [];
      if (d.phoneKey) phoneInputs.push(String(d.phoneKey));
      if (d.phone) phoneInputs.push(String(d.phone));
      if (Array.isArray(d.paidFromPhoneKeys)) {
        for (const p of d.paidFromPhoneKeys) {
          if (p) phoneInputs.push(String(p));
        }
      }

      for (const raw of phoneInputs) {
        for (const c of metaPhoneCandidates(raw)) {
          if (!byPhone.has(c)) byPhone.set(c, summary);
        }
      }

      for (const rawEmail of [d.emailKey, d.email]) {
        if (!rawEmail) continue;
        const ek = metaEmailKey(String(rawEmail));
        if (ek && !byEmail.has(ek)) byEmail.set(ek, summary);
      }
    }

    gMetaLookup._metaLookupCache = {
      expiresAt: now + 30_000,
      byPhone,
      byEmail,
    };

    return {
      available: true,
      match(phone?: string | null, email?: string | null) {
        if (phone) {
          for (const c of metaPhoneCandidates(phone)) {
            const hit = byPhone.get(c);
            if (hit) return hit;
          }
        }
        if (email) {
          const ek = metaEmailKey(email);
          if (ek) {
            const hit = byEmail.get(ek);
            if (hit) return hit;
          }
        }
        return null;
      },
    };
  } catch (err) {
    console.error("[meta-leads] Failed to build MetaLead lookup, falling back to stored flags:", err);
    return {
      available: false,
      match: () => null,
    };
  }
}

/**
 * Builds a secure, parameterised MongoDB filter query for Meta leads.
 * Reused by the stats endpoint and any Meta leads list/export.
 */
export function buildMetaLeadFilterQuery(params: MetaLeadFilterParams): Record<string, any> {
  const query: Record<string, any> = {};

  // 1. Text search
  if (params.q && typeof params.q === "string" && params.q.trim()) {
    const escaped = escapeRegex(params.q.trim());
    query.$or = [
      { name: { $regex: escaped, $options: "i" } },
      { phone: { $regex: escaped, $options: "i" } },
      { email: { $regex: escaped, $options: "i" } },
      { city: { $regex: escaped, $options: "i" } },
      { searchText: { $regex: escaped, $options: "i" } },
    ];
  }

  // 2. Single / multi-value enum filters
  const enumFields: Record<string, string | string[] | undefined> = {
    leadChannel: params.leadChannel,
    status: params.status,
    visitStatus: params.visitStatus,
    adType: params.adType,
    courseSold: params.courseSold,
  };
  for (const [field, raw] of Object.entries(enumFields)) {
    const values = toArray(raw);
    if (values.length === 1) query[field] = values[0];
    else if (values.length > 1) query[field] = { $in: values };
  }

  // 3. Campaign / source / tags / assignment / exact fields
  if (params.campaign) {
    const values = toArray(params.campaign);
    if (values.length === 1) query.campaign_name = values[0];
    else if (values.length > 1) query.campaign_name = { $in: values };
  }
  if (params.sourceKey) query.sourceKey = params.sourceKey;
  if (params.sourceLabel)
    query.sourceLabel = { $regex: escapeRegex(params.sourceLabel), $options: "i" };
  if (params.tags) {
    const values = toArray(params.tags);
    if (values.length) query.tags = { $in: values };
  }
  if (params.assignedTo) query.assignedTo = params.assignedTo;
  if (params.phone) query.phone = params.phone;
  if (params.email) query.email = params.email.toLowerCase().trim();
  if (params.isDuplicate === true) query.isDuplicate = true;
  if (params.archived === true) query.archived = true;
  if (params.archived === false) query.archived = { $ne: true };

  // 4. Date range on created_time (IST boundaries)
  if (params.from || params.to) {
    const dateQuery: { $gte?: Date; $lte?: Date } = {};
    if (params.from && /^\d{4}-\d{2}-\d{2}$/.test(params.from)) {
      dateQuery.$gte = istStartOfDay(params.from);
    }
    if (params.to && /^\d{4}-\d{2}-\d{2}$/.test(params.to)) {
      dateQuery.$lte = istEndOfDay(params.to);
    }
    if (dateQuery.$gte || dateQuery.$lte) query.created_time = dateQuery;
  }

  return query;
}

/** Aggregation stats for Meta leads (KPIs + breakdowns). */
export interface MetaLeadStats {
  kpis: {
    totalLeads: number;
    todayLeads: number;
    last7DaysLeads: number;
    last30DaysLeads: number;
    duplicateLeads: number;
    visitedLeads: number;
    courseSoldLeads: number;
    conversionRate: number;
  };
  byVisitStatus: Array<{ _id: string | null; count: number }>;
  byStatus: Array<{ _id: string; count: number }>;
  byChannel: Array<{ _id: string | null; count: number }>;
  byCourse: Array<{ _id: string | null; count: number }>;
  topCampaigns: Array<{ campaign: string | null; count: number }>;
  timeSeries: Array<{ date: string; count: number }>;
}

export async function getMetaLeadStats(
  params: MetaLeadFilterParams
): Promise<MetaLeadStats> {
  const MetaLead = await getMetaLeadModel();
  const match = buildMetaLeadFilterQuery(params);

  const todayStart = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [kpis, byVisitStatus, byStatus, byChannel, byCourse, topCampaigns, rawTimeSeries] =
    await Promise.all([
      MetaLead.aggregate([
        { $match: match },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            today: {
              $sum: { $cond: [{ $gte: ["$created_time", todayStart] }, 1, 0] },
            },
            last7Days: {
              $sum: { $cond: [{ $gte: ["$created_time", sevenDaysAgo] }, 1, 0] },
            },
            last30Days: {
              $sum: { $cond: [{ $gte: ["$created_time", thirtyDaysAgo] }, 1, 0] },
            },
            duplicates: { $sum: { $cond: [{ $eq: ["$isDuplicate", true] }, 1, 0] } },
            visited: {
              $sum: { $cond: [{ $eq: ["$visitStatus", "visited"] }, 1, 0] },
            },
            courseSold: {
              $sum: { $cond: [{ $ne: ["$courseSold", null] }, 1, 0] },
            },
          },
        },
      ]),
      MetaLead.aggregate([
        { $match: match },
        { $group: { _id: "$visitStatus", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      MetaLead.aggregate([
        { $match: match },
        { $group: { _id: "$status", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      MetaLead.aggregate([
        { $match: match },
        { $group: { _id: "$leadChannel", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      MetaLead.aggregate([
        { $match: match },
        { $group: { _id: "$courseSold", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      MetaLead.aggregate([
        { $match: match },
        { $group: { _id: "$campaign_name", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      MetaLead.aggregate([
        {
          $match: {
            ...match,
            created_time: { ...(match.created_time || {}), $gte: thirtyDaysAgo },
          },
        },
        {
          $addFields: {
            dateStr: {
              $dateToString: { format: "%Y-%m-%d", date: "$created_time", timezone: "+05:30" },
            },
          },
        },
        { $group: { _id: "$dateStr", count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
    ]);

  const kpiRow = kpis[0] || {
    total: 0,
    today: 0,
    last7Days: 0,
    last30Days: 0,
    duplicates: 0,
    visited: 0,
    courseSold: 0,
  };
  const total = (kpiRow.total as number) || 0;
  const conversionRate = total > 0 ? Math.round(((kpiRow.courseSold as number) / total) * 1000) / 10 : 0;

  const timeMap = new Map<string, number>();
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    timeMap.set(d.toISOString().slice(0, 10), 0);
  }
  for (const item of rawTimeSeries || []) {
    timeMap.set(item._id as string, item.count as number);
  }
  const timeSeries = Array.from(timeMap.entries()).map(([date, count]) => ({ date, count }));

  return {
    kpis: {
      totalLeads: total,
      todayLeads: (kpiRow.today as number) || 0,
      last7DaysLeads: (kpiRow.last7Days as number) || 0,
      last30DaysLeads: (kpiRow.last30Days as number) || 0,
      duplicateLeads: (kpiRow.duplicates as number) || 0,
      visitedLeads: (kpiRow.visited as number) || 0,
      courseSoldLeads: (kpiRow.courseSold as number) || 0,
      conversionRate,
    },
    byVisitStatus: byVisitStatus.map((s) => ({ _id: s._id, count: s.count })),
    byStatus: byStatus.map((s) => ({ _id: s._id, count: s.count })),
    byChannel: byChannel.map((s) => ({ _id: s._id, count: s.count })),
    byCourse: byCourse.map((s) => ({ _id: s._id, count: s.count })),
    topCampaigns: topCampaigns.map((s) => ({ campaign: s._id, count: s.count })),
    timeSeries,
  };
}

/** Distinct filter values for Meta leads dropdowns. */
export interface MetaLeadFilters {
  leadChannel: string[];
  visitStatus: string[];
  status: string[];
  adType: string[];
  courseSold: string[];
  campaigns: string[];
  tags: string[];
}

export async function getMetaLeadFilters(): Promise<MetaLeadFilters> {
  const MetaLead = await getMetaLeadModel();
  const visible = {
    $or: [{ ksHidden: { $exists: false } }, { ksHidden: false }],
    archived: { $ne: true },
  } as Record<string, any>;

  const [leadChannel, visitStatus, status, adType, courseSold, campaigns, tags] =
    await Promise.all([
      MetaLead.distinct("leadChannel", visible),
      MetaLead.distinct("visitStatus", visible),
      MetaLead.distinct("status", visible),
      MetaLead.distinct("adType", visible),
      MetaLead.distinct("courseSold", visible),
      MetaLead.distinct("campaign_name", visible),
      MetaLead.distinct("tags", visible),
    ]);

  return {
    leadChannel: leadChannel.filter(Boolean).sort() as string[],
    visitStatus: visitStatus.filter(Boolean).sort() as string[],
    status: status.filter(Boolean).sort() as string[],
    adType: adType.filter(Boolean).sort() as string[],
    courseSold: courseSold.filter(Boolean).sort() as string[],
    campaigns: campaigns.filter(Boolean).sort().slice(0, 50) as string[],
    tags: tags.filter(Boolean).sort() as string[],
  };
}


