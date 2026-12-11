import { z } from "zod";

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  ADMIN_EMAIL: z.string().email("ADMIN_EMAIL must be a valid email"),
  ADMIN_PASSWORD: z.string().min(1, "ADMIN_PASSWORD is required"),
  ADMIN_EMAILS: z.string().optional(),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  NEXT_PUBLIC_SITE_URL: z.string().url().default("https://visit.onestockacademy.com"),
  NEXT_PUBLIC_META_PIXEL_ID: z.string().optional().default(""),
  META_PIXEL_ID: z.string().optional().default(""),
  META_ACCESS_TOKEN: z.string().optional().default(""),
  META_API_VERSION: z.string().default("v27.0"),
  META_TEST_EVENT_CODE: z.string().optional(),
  /** Dedicated MongoDB URI for the Meta Ads leads database (other DB). Falls back to MONGODB_URI when unset. */
  META_LEADS_DB_URI: z.string().optional().default(""),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;

  const parsed = serverEnvSchema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    MONGODB_URI: process.env.MONGODB_URI,
    ADMIN_EMAIL: process.env.ADMIN_EMAIL,
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
    ADMIN_EMAILS: process.env.ADMIN_EMAILS,
    SESSION_SECRET: process.env.SESSION_SECRET,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || "https://visit.onestockacademy.com",
    NEXT_PUBLIC_META_PIXEL_ID: process.env.NEXT_PUBLIC_META_PIXEL_ID || process.env.META_PIXEL_ID || "",
    META_PIXEL_ID: process.env.META_PIXEL_ID || process.env.NEXT_PUBLIC_META_PIXEL_ID || "",
    META_ACCESS_TOKEN: process.env.META_ACCESS_TOKEN || "",
    META_API_VERSION: process.env.META_API_VERSION || "v27.0",
    META_TEST_EVENT_CODE: process.env.META_TEST_EVENT_CODE,
    META_LEADS_DB_URI: process.env.META_LEADS_DB_URI || "",
  });

  if (!parsed.success) {
    const errors = parsed.error.issues
      .map((issue) => ` - ${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("\n");
    console.error(`\n❌ [env] Invalid environment configuration:\n${errors}\n`);
    throw new Error(`Environment validation failed:\n${errors}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}
