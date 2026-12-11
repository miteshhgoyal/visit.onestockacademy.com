import { isValidObjectId } from "mongoose";
import { dbConnect } from "@/lib/db";
import { Lead } from "@/lib/models/Lead";
import { requireAdmin } from "@/lib/admin-auth";
import { sendLeadEvent } from "@/lib/meta/capi";
import { fail, json } from "@/lib/http";

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(req);
    const params = await props.params;
    const { id } = params;

    if (!isValidObjectId(id)) {
      return fail(400, "invalid_id", { message: "Invalid lead ID" });
    }

    const { searchParams } = new URL(req.url);
    const force = searchParams.get("force") === "1";

    await dbConnect();
    const lead = await Lead.findById(id);
    if (!lead) {
      return fail(404, "not_found", { message: "Lead not found" });
    }

    if (lead.meta?.capiStatus === "sent" && !force) {
      return json({
        ok: true,
        message: "Event already marked as sent. Pass ?force=1 to force resend.",
        capiStatus: lead.meta.capiStatus,
        sentAt: lead.meta.sentAt,
      });
    }

    const result = await sendLeadEvent(lead);

    return json({
      ok: result.ok,
      capiStatus: result.status,
      attempts: result.attempts,
      response: result.response,
    });
  } catch (error: any) {
    if (error?.status === 401) return fail(401, "unauthorized");
    console.error("[resend-meta] Error:", error);
    return fail(500, "failed_to_resend_meta");
  }
}
