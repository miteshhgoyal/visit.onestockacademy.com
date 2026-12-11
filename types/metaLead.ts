/**
 * Shared enum values for the Meta Ads leads (`meta_leads`) collection.
 *
 * Lives in `types/` so both the Mongoose schema (`lib/models/MetaLead.ts`)
 * and the API/service layer can import them without depending on the models
 * layer (which would create a circular import).
 */

export const LEAD_CHANNELS = ["offline", "online", "bootcamp"] as const;
export type LeadChannel = (typeof LEAD_CHANNELS)[number];

export const ASSIGNMENT_TYPES = ["round_robin", "manual", "geo", "performance"] as const;
export type AssignmentType = (typeof ASSIGNMENT_TYPES)[number];

export const COURSES = ["offline", "online", "bootcamp"] as const;
export type Course = (typeof COURSES)[number];

export const HISTORY_TYPES = [
  "created",
  "assigned",
  "reassigned",
  "status_changed",
  "visited",
  "converted",
  "lost",
  "duplicate_merged",
  "note_added",
  "call_logged",
  "reassign_requested",
  "sla_reassigned",
  "archived",
] as const;
export type HistoryType = (typeof HISTORY_TYPES)[number];

export const REQUEST_STATUSES = ["pending", "approved", "rejected"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const VISIT_STATUSES = ["scheduled", "visited", "no_show", "cancelled"] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];
