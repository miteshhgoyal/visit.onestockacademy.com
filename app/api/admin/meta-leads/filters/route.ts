import { requireAdmin } from "@/lib/admin-auth";
import { getMetaLeadFilters } from "@/lib/meta-leads";
import { fail, json } from "@/lib/http";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const filters = await getMetaLeadFilters();
    return json({ ok: true, filters });
  } catch (error: any) {
    if (error?.status === 401) return fail(401, "unauthorized");
    console.error("[api/admin/meta-leads/filters] Error:", error);
    return fail(500, "failed_to_fetch_meta_filters");
  }
}
