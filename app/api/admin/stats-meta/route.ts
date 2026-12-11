import { dbConnectMeta } from "@/lib/db-meta";
import { requireAdmin } from "@/lib/admin-auth";
import { getMetaLeadStats, type MetaLeadFilterParams } from "@/lib/meta-leads";
import { fail, json } from "@/lib/http";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const { searchParams } = new URL(req.url);

    const filterParams: MetaLeadFilterParams = {
      q: searchParams.get("q") || undefined,
      leadChannel:
        searchParams.getAll("leadChannel").length > 0
          ? searchParams.getAll("leadChannel")
          : searchParams.get("leadChannel") || undefined,
      status:
        searchParams.getAll("status").length > 0
          ? searchParams.getAll("status")
          : searchParams.get("status") || undefined,
      visitStatus:
        searchParams.getAll("visitStatus").length > 0
          ? searchParams.getAll("visitStatus")
          : searchParams.get("visitStatus") || undefined,
      adType:
        searchParams.getAll("adType").length > 0
          ? searchParams.getAll("adType")
          : searchParams.get("adType") || undefined,
      courseSold:
        searchParams.getAll("courseSold").length > 0
          ? searchParams.getAll("courseSold")
          : searchParams.get("courseSold") || undefined,
      campaign:
        searchParams.getAll("campaign").length > 0
          ? searchParams.getAll("campaign")
          : searchParams.get("campaign") || undefined,
      sourceKey: searchParams.get("sourceKey") || undefined,
      sourceLabel: searchParams.get("sourceLabel") || undefined,
      assignedTo: searchParams.get("assignedTo") || undefined,
      tags: searchParams.getAll("tags").length > 0 ? searchParams.getAll("tags") : searchParams.get("tags") || undefined,
      isDuplicate: searchParams.get("isDuplicate") === "true" ? true : undefined,
      archived: searchParams.get("archived") === "true" ? true : searchParams.get("archived") === "false" ? false : undefined,
      from: searchParams.get("from") || undefined,
      to: searchParams.get("to") || undefined,
    };

    await dbConnectMeta();
    const stats = await getMetaLeadStats(filterParams);
    return json({ ok: true, stats });
  } catch (error: any) {
    if (error?.status === 401) return fail(401, "unauthorized");
    console.error("[api/admin/stats-meta] Error:", error);
    return fail(500, "failed_to_fetch_meta_stats");
  }
}
