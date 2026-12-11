import { createHash } from "node:crypto";

/**
 * SHA-256 hash a string per Meta's Conversions API requirements.
 * Outputs 64-char lowercase hex string.
 */
export function sha256(value: string): string {
  return createHash("sha256").update(value.trim()).digest("hex");
}

/**
 * Normalizes email for Meta: lowercased, trimmed.
 */
export function hashEmail(email?: string): string | undefined {
  if (!email) return undefined;
  const normalized = email.trim().toLowerCase();
  return normalized ? sha256(normalized) : undefined;
}

/**
 * Normalizes phone for Meta: digits only, NO leading '+', NO leading zeros.
 * E.164 without plus sign (e.g. 919876543210).
 */
export function hashPhone(phone?: string): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, "").replace(/^0+/, "");
  return digits ? sha256(digits) : undefined;
}

/**
 * Normalizes first name for Meta: lowercased, trimmed, special punctuation removed.
 */
export function hashFirstName(name?: string): string | undefined {
  if (!name) return undefined;
  const parts = name.trim().split(/\s+/);
  const first = (parts[0] || "").toLowerCase().replace(/[^a-z]/g, "");
  return first ? sha256(first) : undefined;
}

/**
 * Normalizes city for Meta: lowercased, no spaces, no punctuation.
 */
export function hashCity(city?: string): string | undefined {
  if (!city) return undefined;
  const normalized = city.toLowerCase().replace(/[^a-z]/g, "");
  return normalized ? sha256(normalized) : undefined;
}

export const hashPII = {
  email: hashEmail,
  phone: hashPhone,
  firstName: hashFirstName,
  city: hashCity,
};

