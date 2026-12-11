import "server-only";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { DEFAULT_SOURCE_OPTIONS, type SourceOption } from "./source-types";

export { DEFAULT_SOURCE_OPTIONS, type SourceOption };

export const sourceOptionSchema = z.object({
  label: z.string().trim().min(1, "Label is required").max(80, "Label cannot exceed 80 characters"),
  value: z
    .string()
    .trim()
    .min(1, "Value is required")
    .max(50, "Value cannot exceed 50 characters"),
  active: z.boolean().default(true),
  order: z.number().int().default(0),
});

export const sourceOptionsListSchema = z
  .array(sourceOptionSchema)
  .min(1, "At least one source option is required")
  .refine(
    (items) => items.some((item) => item.active),
    { message: "At least one source option must be active" }
  )
  .refine(
    (items) => {
      const seen = new Set<string>();
      for (const item of items) {
        const lower = item.value.toLowerCase().trim();
        if (seen.has(lower)) return false;
        seen.add(lower);
      }
      return true;
    },
    { message: "Option values must be unique (case-insensitive)" }
  );

const CONFIG_FILE_PATH = path.join(process.cwd(), "data", "source-options.json");

/**
 * Loads all source options from disk, sorted by order ascending.
 * Falls back to DEFAULT_SOURCE_OPTIONS if absent or corrupted.
 */
export function getSourceOptions(): SourceOption[] {
  try {
    if (fs.existsSync(CONFIG_FILE_PATH)) {
      const raw = fs.readFileSync(CONFIG_FILE_PATH, "utf-8");
      const parsed = JSON.parse(raw);
      const validated = sourceOptionsListSchema.safeParse(parsed);
      if (validated.success) {
        return [...validated.data].sort((a, b) => a.order - b.order);
      }
    }
  } catch (err) {
    console.error("Failed to read source-options.json, falling back to defaults:", err);
  }
  return [...DEFAULT_SOURCE_OPTIONS];
}

/**
 * Returns only active source options, sorted by order ascending.
 */
export function getActiveSourceOptions(): SourceOption[] {
  return getSourceOptions().filter((opt) => opt.active);
}

/**
 * Saves validated source options to disk.
 */
export function saveSourceOptions(options: SourceOption[]): void {
  const validated = sourceOptionsListSchema.parse(options);
  const sorted = [...validated].sort((a, b) => a.order - b.order);

  const dir = path.dirname(CONFIG_FILE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(CONFIG_FILE_PATH, JSON.stringify(sorted, null, 2), "utf-8");
}
