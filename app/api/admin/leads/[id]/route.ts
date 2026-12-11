import { isValidObjectId } from "mongoose";
import { dbConnect } from "@/lib/db";
import { Lead } from "@/lib/models/Lead";
import { requireAdmin } from "@/lib/admin-auth";
import { LEAD_STATUS_OPTIONS, type LeadStatus } from "@/lib/lead-options";
import { getMetaLeadLookup } from "@/lib/meta-leads";
import { fail, json } from "@/lib/http";

export async function GET(req: Request, props: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(req);
    const params = await props.params;
    const { id } = params;

    if (!isValidObjectId(id)) {
      return fail(400, "invalid_id", { message: "Invalid lead ID" });
    }

    await dbConnect();
    const [lead, metaLookup] = await Promise.all([
      Lead.findById(id).lean(),
      getMetaLeadLookup(),
    ]);
    if (!lead) {
      return fail(404, "not_found", { message: "Lead not found" });
    }

    const liveMatch = metaLookup.match(lead.phone, lead.email);
    const fromMeta = Boolean(lead.fromMeta) || Boolean(liveMatch);

    return json({
      ok: true,
      lead: {
        ...lead,
        _id: lead._id.toString(),
        fromMeta,
        metaMatch: liveMatch ?? lead.metaMatch,
        createdAt: lead.createdAt.toISOString(),
        updatedAt: lead.updatedAt.toISOString(),
        consentAt: lead.consentAt ? lead.consentAt.toISOString() : undefined,
        lastSubmittedAt: lead.lastSubmittedAt ? lead.lastSubmittedAt.toISOString() : undefined,
      },
    });
  } catch (error: any) {
    if (error?.status === 401) return fail(401, "unauthorized");
    console.error("[api/admin/leads/[id] GET] Error:", error);
    return fail(500, "failed_to_fetch_lead");
  }
}

export async function PATCH(req: Request, props: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(req);
    const params = await props.params;
    const { id } = params;

    if (!isValidObjectId(id)) {
      return fail(400, "invalid_id", { message: "Invalid lead ID" });
    }

    const body = await req.json();
    const update: Record<string, unknown> = {};

    if (body.status !== undefined) {
      if (!LEAD_STATUS_OPTIONS.includes(body.status as LeadStatus)) {
        return fail(400, "invalid_status", { message: "Invalid status value" });
      }
      update.status = body.status;
    }

    if (body.notes !== undefined) {
      update.notes = String(body.notes).slice(0, 2000).trim();
    }

    await dbConnect();
    const updated = await Lead.findByIdAndUpdate(
      id,
      { $set: update },
      { returnDocument: "after", runValidators: true }
    ).lean();

    if (!updated) {
      return fail(404, "not_found", { message: "Lead not found" });
    }

    return json({
      ok: true,
      lead: {
        ...updated,
        _id: updated._id.toString(),
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error: any) {
    if (error?.status === 401) return fail(401, "unauthorized");
    console.error("[api/admin/leads/[id] PATCH] Error:", error);
    return fail(500, "failed_to_update_lead");
  }
}

export async function DELETE(req: Request, props: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(req);
    const params = await props.params;
    const { id } = params;

    if (!isValidObjectId(id)) {
      return fail(400, "invalid_id", { message: "Invalid lead ID" });
    }

    await dbConnect();
    const deleted = await Lead.findByIdAndDelete(id);
    if (!deleted) {
      return fail(404, "not_found", { message: "Lead not found" });
    }

    return json({ ok: true });
  } catch (error: any) {
    if (error?.status === 401) return fail(401, "unauthorized");
    console.error("[api/admin/leads/[id] DELETE] Error:", error);
    return fail(500, "failed_to_delete_lead");
  }
}
