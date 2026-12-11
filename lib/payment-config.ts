import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { parseSourceFromParams, type SourceOption } from "./source-types";

export const coursePaymentConfigSchema = z.object({
  paymentUrl: z.string().trim().default(""),
  showCoupon: z.boolean().default(false),
  couponCode: z.string().trim().default(""),
  couponText: z.string().trim().default("Special Discount Code:"),
  passCouponInUrl: z.boolean().default(true),
});

export const appPaymentConfigsSchema = z.object({
  default: coursePaymentConfigSchema.default({
    paymentUrl: process.env.DEFAULT_PAYMENT_URL || "",
    showCoupon: false,
    couponCode: "",
    couponText: "Special Discount Code:",
    passCouponInUrl: true,
  }),
  online: coursePaymentConfigSchema,
  offline: coursePaymentConfigSchema,
  bootcamp: coursePaymentConfigSchema,
});

export type CoursePaymentConfig = z.infer<typeof coursePaymentConfigSchema>;
export type AppPaymentConfigs = z.infer<typeof appPaymentConfigsSchema>;

const CONFIG_FILE_PATH = path.join(process.cwd(), "data", "payment-configs.json");

export function getDefaultPaymentConfigs(): AppPaymentConfigs {
  return {
    default: {
      paymentUrl: process.env.DEFAULT_PAYMENT_URL || "",
      showCoupon: false,
      couponCode: "",
      couponText: "Special Discount Code:",
      passCouponInUrl: true,
    },
    online: {
      paymentUrl: process.env.ONLINE_PAYMENT_URL || "",
      showCoupon: false,
      couponCode: "",
      couponText: "Special Discount Code:",
      passCouponInUrl: true,
    },
    offline: {
      paymentUrl: process.env.OFFLINE_PAYMENT_URL || "",
      showCoupon: false,
      couponCode: "",
      couponText: "Special Discount Code:",
      passCouponInUrl: true,
    },
    bootcamp: {
      paymentUrl: process.env.BOOTCAMP_PAYMENT_URL || "",
      showCoupon: false,
      couponCode: "",
      couponText: "Special Discount Code:",
      passCouponInUrl: true,
    },
  };
}

/**
 * Loads payment configurations from disk or returns defaults.
 */
export function getPaymentConfigs(): AppPaymentConfigs {
  try {
    if (fs.existsSync(CONFIG_FILE_PATH)) {
      const raw = fs.readFileSync(CONFIG_FILE_PATH, "utf-8");
      const parsed = JSON.parse(raw);
      const validated = appPaymentConfigsSchema.safeParse(parsed);
      if (validated.success) {
        return validated.data;
      }
    }
  } catch (err) {
    console.error("Failed to read payment-configs.json:", err);
  }
  return getDefaultPaymentConfigs();
}

/**
 * Saves payment configurations to disk.
 */
export function savePaymentConfigs(configs: AppPaymentConfigs): void {
  const dir = path.dirname(CONFIG_FILE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(CONFIG_FILE_PATH, JSON.stringify(configs, null, 2), "utf-8");
}

export type PaymentConfigKey = "default" | "online" | "offline" | "bootcamp";

function mapSourceToConfigKey(value?: string | null): PaymentConfigKey {
  const lower = value ? value.toLowerCase().trim() : "";
  if (lower === "offline") return "offline";
  if (lower === "bootcamp") return "bootcamp";
  if (lower === "online") return "online";
  return "default";
}

/**
 * Determines which payment config key applies to a submission.
 * When landingUrl is available, the page's query context (root `/` vs `?online`/`?offline`/`?bootcamp`)
 * takes precedence over the dropdown-selected source so Root `/` uses `configs.default`.
 */
export function resolvePaymentConfigKey(options: {
  source?: string | null;
  landingUrl?: string | null;
  activeSources?: SourceOption[];
}): PaymentConfigKey {
  const { source, landingUrl, activeSources } = options;

  if (landingUrl && landingUrl.trim()) {
    try {
      const url = new URL(landingUrl.trim(), "http://localhost");
      const querySource = parseSourceFromParams(url.searchParams, activeSources);
      if (querySource) {
        return mapSourceToConfigKey(querySource);
      }

      for (const [key, val] of url.searchParams.entries()) {
        if (
          key.toLowerCase() === "bootcamp" ||
          (key.toLowerCase() === "source" && val.toLowerCase().trim() === "bootcamp")
        ) {
          return "bootcamp";
        }
      }

      return "default";
    } catch {
      // Fall back to source-based resolution if landingUrl cannot be parsed
    }
  }

  return mapSourceToConfigKey(source);
}

/**
 * Constructs the payment redirect URL for a given course source / landing page,
 * appending coupon codes and attribution if configured.
 */
export function buildPaymentRedirectUrl(
  source?: string | null,
  lead?: { email?: string; phone?: string; name?: string },
  options?: { landingUrl?: string | null; activeSources?: SourceOption[] }
): string | null {
  const configs = getPaymentConfigs();
  const key = resolvePaymentConfigKey({
    source,
    landingUrl: options?.landingUrl,
    activeSources: options?.activeSources,
  });
  const courseConfig = configs[key] || configs.default;

  if (!courseConfig || !courseConfig.paymentUrl || !courseConfig.paymentUrl.trim()) {
    return null;
  }

  const rawUrl = courseConfig.paymentUrl.trim();
  const appendParams = (url: URL) => {
    if (courseConfig.showCoupon && courseConfig.couponCode && courseConfig.passCouponInUrl) {
      url.searchParams.set("coupon", courseConfig.couponCode.trim());
    }
    if (lead?.email) {
      url.searchParams.set("email", lead.email.trim());
    }
    if (lead?.phone) {
      url.searchParams.set("phone", lead.phone.trim());
    }
  };

  try {
    if (rawUrl.startsWith("/")) {
      const url = new URL(rawUrl, "http://localhost");
      appendParams(url);
      return `${url.pathname}${url.search}${url.hash}`;
    }

    const url = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
    appendParams(url);
    return url.toString();
  } catch {
    let result = rawUrl;
    if (courseConfig.showCoupon && courseConfig.couponCode && courseConfig.passCouponInUrl) {
      const sep = result.includes("?") ? "&" : "?";
      result += `${sep}coupon=${encodeURIComponent(courseConfig.couponCode.trim())}`;
    }
    return result;
  }
}
