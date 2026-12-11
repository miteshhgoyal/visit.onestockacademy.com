import {
  Schema,
  type InferSchemaType,
  type Model,
  type Types,
} from "mongoose";
import { dbConnectMeta } from "@/lib/db-meta";
import { ksVisibilityPlugin } from "@/lib/ksVisibility";
import {
  ASSIGNMENT_TYPES,
  COURSES,
  HISTORY_TYPES,
  LEAD_CHANNELS,
  REQUEST_STATUSES,
  VISIT_STATUSES,
} from "@/types/metaLead";
import { leadProfileSchema } from "./ExtractedLead";

const userRef = { type: Schema.Types.ObjectId, ref: "User", default: null };

const historySchema = new Schema(
  {
    at: { type: Date, required: true },
    type: { type: String, enum: HISTORY_TYPES, required: true },
    /** null = the system (auto distribution, SLA sweep). */
    by: userRef,
    from: userRef,
    to: userRef,
    reason: { type: String, default: null },
    text: { type: String, default: null },
    batchId: { type: String, default: null },
  },
  { _id: true }
);

const noteSchema = new Schema(
  {
    text: { type: String, required: true },
    by: userRef,
    at: { type: Date, required: true },
  },
  { _id: true }
);

/**
 * One Meta Ads lead (a row of a Google Sheet export). Rows are written with
 * $setOnInsert only, so a re-sync never overwrites anything an RM or admin did.
 * Field names for Meta columns keep their export names (leadgen_id, ad_id ...).
 */
/**
 * One entry per CHANNEL the person submitted a form through (one lead per person).
 * The lead's own `leadChannel` stays the channel it first arrived through, so counts never shift.
 */
const touchpointSchema = new Schema(
  {
    channel: { type: String, enum: [...LEAD_CHANNELS], required: true },
    courses: { type: [String], default: [] },
    sourceKey: { type: String, default: "" },
    sourceLabel: { type: String, default: "" },
    formId: { type: String, default: null },
    refs: { type: [String], default: [] },
    firstSubmittedAt: { type: Date, required: true },
    lastSubmittedAt: { type: Date, required: true },
    submissionCount: { type: Number, default: 1 },
    utm: { type: Schema.Types.Mixed, default: () => ({}) },
    answers: { type: Schema.Types.Mixed, default: () => ({}) },
  },
  { _id: false, minimize: false }
);

const metaLeadSchema = new Schema(
  {
    leadgen_id: { type: String, required: true },
    sourceKey: { type: String, required: true },
    sourceLabel: { type: String, default: "" },
    /** Reference to admin-defined LeadSource (Ad Source). */
    adSourceId: { type: Schema.Types.ObjectId, ref: "LeadSource", default: null },

    name: { type: String, default: "" },
    phone: { type: String, default: "" },
    /** Canonical dedupe key (digits-only phone). */
    phoneKey: { type: String, default: null },
    email: { type: String, default: null },
    emailKey: { type: String, default: null },
    city: { type: String, default: null },
    /**
     * Every other sheet column (key = normalized header, e.g. your_age). Sheet-ingested values keep their type:
     * numbers as numbers, dates as ISO strings, the rest as text. Empty values are not stored. Keys are sanitized (no "." or "$").
     */
    customFields: { type: Schema.Types.Mixed, default: () => ({}) },

    platform: { type: String, default: null },
    isOrganic: { type: Boolean, default: false },
    ad_id: { type: String, default: null },
    ad_name: { type: String, default: null },
    adset_id: { type: String, default: null },
    adset_name: { type: String, default: null },
    campaign_id: { type: String, default: null },
    campaign_name: { type: String, default: null },
    form_id: { type: String, default: null },
    form_name: { type: String, default: null },
    /** Explicit channel: offline, online, bootcamp, or null (unassigned) */
    leadChannel: { type: String, enum: [...LEAD_CHANNELS, null], default: null },
    /** Ad classification: offline (default/active), online, bootcamp */
    adType: { type: String, enum: [...LEAD_CHANNELS], default: "offline" },
    /**
     * Sheet-ingested ad leads (POST /api/leads/ingest). The channel itself is `leadChannel` above.
     * adId = stable id of the ad sheet (AdSource.adId); leads from before ad sheets existed have none ("Legacy" tab).
     * sourceRowKey = idempotency key of the sheet row; unique per ad.
     */
    adId: { type: String, default: null },
    adName: { type: String, default: null },
    sourceRowKey: { type: String, default: null },
    /** The phone cell exactly as the sheet had it (`phone` is the normalized form, `phoneKey` the dedupe key). */
    phoneRaw: { type: String, default: null },
    /** The lead_status column of the Meta export (not the CRM status). */
    meta_lead_status: { type: String, default: null },
    created_time: { type: Date, required: true },

    status: { type: String, required: true },
    assignedTo: { ...userRef },
    assignedAt: { type: Date, default: null },
    assignedBy: { ...userRef },
    assignmentType: { type: String, enum: [...ASSIGNMENT_TYPES, null], default: null },
    followUpAt: { type: Date, default: null },
    visitStatus: { type: String, enum: [...VISIT_STATUSES, null], default: null },
    visitDate: { type: Date, default: null },
    visitNote: { type: String, default: "" },
    visitUpdatedAt: { type: Date, default: null },
    firstContactedAt: { type: Date, default: null },
    lastActivityAt: { type: Date, default: null },
    tags: { type: [String], default: [] },
    notes: { type: [noteSchema], default: [] },
    history: { type: [historySchema], default: [] },

    isDuplicate: { type: Boolean, default: false },
    duplicateOf: { type: Schema.Types.ObjectId, ref: "MetaLead", default: null },
    archived: { type: Boolean, default: false },
    archivedAt: { type: Date, default: null },

    reassignRequest: {
      status: { type: String, enum: [...REQUEST_STATUSES, null], default: null },
      by: userRef,
      reason: { type: String, default: null },
      at: { type: Date, default: null },
      resolvedBy: userRef,
      resolvedAt: { type: Date, default: null },
      resolutionNote: { type: String, default: null },
    },

    slaReassignCount: { type: Number, default: 0 },
    callCount: { type: Number, default: 0 },
    lastCallOutcome: { type: String, default: null },
    lastCallAt: { type: Date, default: null },
    /** Whether the LAST call reached the lead (null = never called, or called before this field existed). */
    lastCallConnected: { type: Boolean, default: null },
    /** Course the lead bought (offline | online | bootcamp). Only set while the status is a Converted one; cleared when it leaves it. */
    courseSold: { type: String, enum: [...COURSES, null], default: null },
    courseSoldAt: { type: Date, default: null },
    /** Payer phone number(s) captured when marking Course Sold (can differ from lead's own phone). */
    paidFromPhones: {
      type: [
        new Schema(
          {
            phone: { type: String, required: true },
            phoneKey: { type: String, required: true },
            addedAt: { type: Date, required: true },
            addedBy: userRef,
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    paidFromPhoneKeys: { type: [String], default: [] },
    paidFromUpdatedAt: { type: Date, default: null },

    /** Lowercase name + email + phone digits + leadgen id (substring search). */
    searchText: { type: String, default: "" },
    isSeed: { type: Boolean, default: false },
    /** Ingest time (the model has no automatic timestamps: bulk upserts stay idempotent). */
    createdAt: { type: Date, required: true },
    /** Random id of the ingest call that inserted this lead (tells "inserted now" from "already existed"). */
    ingestBatchId: { type: String, default: null },

    /** Every form this person filled in, one entry per channel. Empty on leads saved before this existed (derived from the legacy fields). */
    touchpoints: { type: [touchpointSchema], default: [] },
    /** true on the canonical (live) lead of a person; false / absent on merged losers. The unique identity index is partial on it (scripts/migrations). */
    identityActive: { type: Boolean },
    /** Cleanup merge: the lead this row was merged into (the row is archived and hidden), and the rows merged into this one. */
    mergedInto: { type: Schema.Types.ObjectId, ref: "MetaLead", default: null },
    mergedFrom: { type: [Schema.Types.ObjectId], default: [] },
    mergedAt: { type: Date, default: null },

    /** Lead profile (standardized demographic/trading info) */
    profile: { type: leadProfileSchema, default: null },
    /** Partnership broker relation */
    ourBroker: {
      type: String,
      enum: ["NOT_USING", "ALREADY_USING", "MOVED_AFTER_CALL", "WANTS_TO_MOVE", "NOT_INTERESTED", null],
      default: null,
    },
    ourBrokerPartner: { type: Schema.Types.ObjectId, ref: "Lookup", default: null },
  },
  { collection: "meta_leads", timestamps: false, minimize: false }
);

metaLeadSchema.index({ leadgen_id: 1 }, { unique: true });
metaLeadSchema.index({ adSourceId: 1, created_time: -1 });
metaLeadSchema.index({ sourceKey: 1, created_time: -1 });
metaLeadSchema.index({ campaign_id: 1 });
metaLeadSchema.index({ assignedTo: 1, status: 1 });
metaLeadSchema.index({ assignedTo: 1, assignedAt: -1 });
metaLeadSchema.index({ created_time: -1 });
metaLeadSchema.index({ phone: 1 });
metaLeadSchema.index({ phoneKey: 1 });
metaLeadSchema.index({ phoneKey: 1, assignedTo: 1 });
metaLeadSchema.index({ paidFromPhoneKeys: 1 });
metaLeadSchema.index({ emailKey: 1 });
metaLeadSchema.index({ followUpAt: 1 });
metaLeadSchema.index({ visitStatus: 1, visitDate: 1 });
metaLeadSchema.index({ firstContactedAt: 1, assignedAt: 1 });
metaLeadSchema.index({ "reassignRequest.status": 1 }, { partialFilterExpression: { "reassignRequest.status": "pending" } });
metaLeadSchema.index({ tags: 1 });
metaLeadSchema.index({ isSeed: 1 });
metaLeadSchema.index({ adType: 1, created_time: -1 });
metaLeadSchema.index({ leadChannel: 1, created_time: -1 });
// Ad sheets: tabs per channel / ad, and one lead per sheet row (partial: older leads have no adId).
metaLeadSchema.index({ leadChannel: 1, adId: 1 });
metaLeadSchema.index({ courseSold: 1, created_time: -1 });
// One lead per person: a re-delivered submission is found by its ref (non-unique here; the UNIQUE live-phone index lives in scripts/migrations and is created only after the cleanup).
metaLeadSchema.index({ "touchpoints.refs": 1 });
metaLeadSchema.index({ mergedInto: 1 }, { sparse: true });
metaLeadSchema.index({ adId: 1, sourceRowKey: 1 }, { unique: true, partialFilterExpression: { adId: { $type: "string" }, sourceRowKey: { $type: "string" } } });

// Kill Switch Mode 2: records flagged `ksHidden` are invisible on every read (src/lib/ksVisibility.ts).
metaLeadSchema.plugin(ksVisibilityPlugin);

export type MetaLeadDoc = InferSchemaType<typeof metaLeadSchema> & { _id: Types.ObjectId };

let metaLeadModel: Model<MetaLeadDoc> | null = null;

/**
 * Returns the MetaLead model bound to the secondary (Meta Ads) DB connection.
 * Lazily connects on first use and caches the compiled model on that connection.
 */
export async function getMetaLeadModel(): Promise<Model<MetaLeadDoc>> {
  if (metaLeadModel) return metaLeadModel;
  const conn = await dbConnectMeta();
  metaLeadModel =
    (conn.models.MetaLead as Model<MetaLeadDoc> | undefined) ??
    conn.model<MetaLeadDoc>("MetaLead", metaLeadSchema);
  return metaLeadModel;
}


