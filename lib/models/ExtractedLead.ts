import { Schema } from "mongoose";
import { COURSES, type Course } from "@/types/metaLead";

/**
 * Standardized demographic / trading profile captured for a lead.
 * Embedded on MetaLead.profile (one document per lead).
 */
export const leadProfileSchema = new Schema(
  {
    age: { type: Number, min: 16, max: 80, default: null },
    ageBucket: { type: String, default: null },
    occupation: { type: String, trim: true, default: null },
    tradingCapital: { type: String, trim: true, default: null },
    tradingExperience: { type: String, trim: true, default: null },
    tradingExperienceYears: { type: Number, min: 0, default: null },
    city: { type: String, trim: true, default: null },
    state: { type: String, trim: true, default: null },
    courseInterest: { type: String, enum: [...COURSES, null], default: null },
    investmentCapacity: { type: String, trim: true, default: null },
    whatsappOptIn: { type: Boolean, default: true },
    callOptIn: { type: Boolean, default: true },
    updatedAt: { type: Date, default: null },
  },
  { _id: false, minimize: false }
);
