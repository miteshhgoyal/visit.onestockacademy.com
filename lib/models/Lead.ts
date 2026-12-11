import { Schema, model, models, type Model, type Types } from "mongoose";
import {
  OCCUPATION_OPTIONS,
  TRADING_CAPITAL_OPTIONS,
  TRADING_EXPERIENCE_OPTIONS,
  LEAD_STATUS_OPTIONS,
  CAPI_STATUS_OPTIONS,
  type Occupation,
  type TradingCapital,
  type TradingExperience,
  type LeadStatus,
  type CapiStatus,
} from "../lead-options";

export interface ILeadTracking {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  fbclid?: string;
  fbp?: string;
  fbc?: string;
  referrer?: string;
  landingUrl?: string;
  ip?: string;
  userAgent?: string;
}

export interface ILeadMeta {
  eventId: string;
  capiStatus: CapiStatus;
  capiResponse?: unknown;
  capiAttempts: number;
  sentAt?: Date;
}

export interface ILead {
  _id: Types.ObjectId;
  name: string;
  email: string;
  phone: string; // E.164
  age: number; // int 16-80
  city: string;
  occupation: Occupation;
  tradingCapital: TradingCapital;
  tradingExperience: TradingExperience;
  source: string | null;
  consent: boolean;
  consentAt: Date;
  tracking: ILeadTracking;
  lastTracking?: ILeadTracking;
  duplicateCount: number;
  lastSubmittedAt?: Date;
  meta: ILeadMeta;
  status: LeadStatus;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const trackingSchema = new Schema<ILeadTracking>(
  {
    utm_source: { type: String, trim: true },
    utm_medium: { type: String, trim: true },
    utm_campaign: { type: String, trim: true },
    utm_content: { type: String, trim: true },
    utm_term: { type: String, trim: true },
    fbclid: { type: String, trim: true },
    fbp: { type: String, trim: true },
    fbc: { type: String, trim: true },
    referrer: { type: String, trim: true },
    landingUrl: { type: String, trim: true },
    ip: { type: String, trim: true },
    userAgent: { type: String, trim: true },
  },
  { _id: false }
);

const metaSchema = new Schema<ILeadMeta>(
  {
    eventId: { type: String, required: true },
    capiStatus: {
      type: String,
      enum: CAPI_STATUS_OPTIONS,
      default: "pending",
      index: true,
    },
    capiResponse: { type: Schema.Types.Mixed },
    capiAttempts: { type: Number, default: 0 },
    sentAt: { type: Date },
  },
  { _id: false }
);

const leadSchema = new Schema<ILead>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    phone: { type: String, required: true, trim: true, index: true },
    age: { type: Number, required: true, min: 16, max: 80, index: true },
    city: { type: String, required: true, trim: true, minlength: 2, maxlength: 60, index: true },
    occupation: {
      type: String,
      enum: OCCUPATION_OPTIONS,
      required: true,
      index: true,
    },
    tradingCapital: {
      type: String,
      enum: TRADING_CAPITAL_OPTIONS,
      required: true,
    },
    tradingExperience: {
      type: String,
      enum: TRADING_EXPERIENCE_OPTIONS,
      required: true,
    },
    source: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },
    consent: { type: Boolean, required: true },
    consentAt: { type: Date, required: true, default: Date.now },
    tracking: { type: trackingSchema, default: () => ({}) },
    lastTracking: { type: trackingSchema },
    duplicateCount: { type: Number, default: 0 },
    lastSubmittedAt: { type: Date },
    meta: { type: metaSchema, required: true },
    status: {
      type: String,
      enum: LEAD_STATUS_OPTIONS,
      default: "new",
      index: true,
    },
    notes: { type: String, default: "", trim: true, maxlength: 2000 },
  },
  {
    timestamps: true,
    collection: "leads",
  }
);

// High-speed compound indexes for queries and dedupe
leadSchema.index({ createdAt: -1 });
leadSchema.index({ source: 1, createdAt: -1 });
leadSchema.index({ status: 1, createdAt: -1 });
leadSchema.index({ phone: 1, createdAt: -1 });
leadSchema.index({ email: 1, createdAt: -1 });

export const Lead: Model<ILead> =
  (models.Lead as Model<ILead> | undefined) ?? model<ILead>("Lead", leadSchema, "leads");
