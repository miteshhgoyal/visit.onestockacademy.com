import { after } from "next/server";
import { randomUUID } from "node:crypto";
import { dbConnect } from "@/lib/db";
import { Lead } from "@/lib/models/Lead";
import { LeadFormSchema, normalizePhone } from "@/lib/validation/lead";
import { findExistingMetaLead } from "@/lib/meta-leads";
import { hit } from "@/lib/rate-limit";
import { getClientIp, getMetaCookies } from "@/lib/request";
import { sendLeadEvent } from "@/lib/meta/capi";
import { sha256 } from "@/lib/meta/hash";
import { sameOrigin, fail, json } from "@/lib/http";
import { buildPaymentRedirectUrl } from "@/lib/payment-config";
import { getActiveSourceOptions } from "@/lib/source-options";
import { normalizeSource } from "@/lib/source";
import type { ILeadTracking } from "@/lib/models/Lead";

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  const maskedLocal = local.length > 2 ? `${local[0]}***${local[local.length - 1]}` : "***";
  return `${maskedLocal}@${domain}`;
}

function maskPhone(phone: string): string {
  if (phone.length <= 4) return "****";
  return `${phone.slice(0, 3)}****${phone.slice(-3)}`;
}

export async function POST(req: Request) {
  // 1. Origin check
  if (!sameOrigin(req)) {
    return fail(403, "forbidden");
  }

  // 1b. Content-Type check
  const contentType = req.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return fail(415, "unsupported_media_type", { message: "Content-Type must be application/json" });
  }

  // 1c. 10 KB body limit check
  const contentLength = parseInt(req.headers.get("content-length") || "0", 10);
  if (contentLength > 10 * 1024) {
    return fail(413, "payload_too_large", { message: "Request payload exceeds 10 KB limit" });
  }

  const ip = getClientIp(req);

  // 2. Rate limit: 5 requests per 10 minutes per IP
  const ipRl = hit(`lead_submit_ip_${ip}`, 5, 600);
  if (!ipRl.ok) {
    return fail(429, "rate_limited", {
      message: "Too many submission attempts. Please wait a few minutes before trying again.",
      retryAfter: ipRl.retryAfter,
    });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail(400, "invalid_json", { message: "Malformed JSON payload" });
  }

  // 3. Honeypot check: bots fill hidden inputs
  const rawObj = body as Record<string, unknown> | null;
  if (rawObj?.website && String(rawObj.website).trim().length > 0) {
    // Fake success for bots (no DB write, no Meta event)
    return json({ ok: true, success: true });
  }

  // 3b. Shared Zod Validation
  const parsed = LeadFormSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] ? String(issue.path[0]) : "form";
      if (!fieldErrors[field]) fieldErrors[field] = issue.message;
    }
    return fail(400, "validation_error", { errors: fieldErrors });
  }

  const data = parsed.data;

  // Validate and normalize source against active options
  const activeSources = getActiveSourceOptions();
  const activeValues = new Set(activeSources.map((o) => o.value));
  const canonicalSource = normalizeSource(data.source, activeSources);

  const hasRawSource = rawObj && "source" in rawObj;
  const rawSourceValue = hasRawSource && rawObj.source !== null && rawObj.source !== undefined
    ? String(rawObj.source).trim()
    : null;

  // If raw source string was provided but invalid (e.g. "junk" or unlisted option)
  if (rawSourceValue !== null && rawSourceValue !== "" && !canonicalSource) {
    return fail(400, "validation_error", {
      errors: { source: "Please select a valid option" },
    });
  }

  // If raw source was provided as empty string (e.g. unselected required dropdown)
  if (hasRawSource && rawSourceValue === "") {
    return fail(400, "validation_error", {
      errors: { source: "Please select what you are interested in" },
    });
  }

  // Verify that non-null canonical source belongs to active options
  if (canonicalSource !== null && !activeValues.has(canonicalSource)) {
    return fail(400, "validation_error", {
      errors: { source: "Please select a valid option" },
    });
  }

  const normalizedPhone = normalizePhone(data.phone, data.countryCode)!;
  const normalizedEmail = data.email.toLowerCase().trim();

  // Additional rate limiting by phone & email hash (5 per 10m)
  const phoneRl = hit(`lead_submit_ph_${sha256(normalizedPhone)}`, 5, 600);
  const emailRl = hit(`lead_submit_em_${sha256(normalizedEmail)}`, 5, 600);
  if (!phoneRl.ok || !emailRl.ok) {
    return fail(429, "rate_limited", {
      message: "Too many submission attempts for this phone or email. Please wait a few minutes.",
    });
  }

  await dbConnect();

  // Extract cookies and tracking
  const metaCookies = getMetaCookies(req);
  const userAgent = req.headers.get("user-agent") || "";

  // Derive fbc if fbclid exists and no cookie was passed
  let fbc = data.fbc || metaCookies.fbc;
  if (!fbc && data.fbclid) {
    fbc = `fb.1.${Date.now()}.${data.fbclid}`;
  }
  const fbp = data.fbp || metaCookies.fbp;

  const currentTracking: ILeadTracking = {
    utm_source: data.utm_source,
    utm_medium: data.utm_medium,
    utm_campaign: data.utm_campaign,
    utm_content: data.utm_content,
    utm_term: data.utm_term,
    fbclid: data.fbclid,
    fbp,
    fbc,
    referrer: data.referrer,
    landingUrl: data.landingUrl,
    ip,
    userAgent,
  };

  // 4. Cross-DB dedupe: check if this lead already exists in the Meta Ads
  // leads collection (other DB, META_LEADS_DB_URI). If yes, treat the
  // submission as a duplicate - no local lead created, no Meta Pixel/CAPI event.
  try {
    const existingMeta = await findExistingMetaLead({
      phone: normalizedPhone,
      email: normalizedEmail,
    });
    if (existingMeta) {
      console.log(
        `[lead:meta-dedupe] Already in Meta Ads leads id=${existingMeta.id} phone=${maskPhone(
          normalizedPhone
        )} email=${maskEmail(normalizedEmail)}`
      );
      const redirectUrl = buildPaymentRedirectUrl(
        existingMeta.leadChannel || canonicalSource || undefined,
        {
          email: normalizedEmail,
          phone: normalizedPhone,
          name: existingMeta.name,
        },
        {
          landingUrl: data.landingUrl,
          activeSources,
        }
      );
      return json({
        ok: true,
        duplicate: true,
        isMetaLead: true,
        message: "This lead already exists in Meta Ads leads.",
        redirectUrl: redirectUrl || null,
        metaLead: {
          id: existingMeta.id,
          name: existingMeta.name,
          phone: existingMeta.phone,
          email: existingMeta.email,
          leadChannel: existingMeta.leadChannel,
          campaignName: existingMeta.campaignName,
          visitStatus: existingMeta.visitStatus,
          status: existingMeta.status,
          createdAt: existingMeta.createdTime,
        },
      });
    }
  } catch (err) {
    // Fail open: if the Meta Ads DB is unreachable, continue with the local flow.
    console.error("[lead:meta-dedupe] Meta leads check failed, continuing with local flow:", err);
  }

  // 4. Deduplication: match on phone OR email within the last 24 hours
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const existingLead = await Lead.findOne({
    $or: [{ phone: normalizedPhone }, { email: normalizedEmail }],
    createdAt: { $gte: twentyFourHoursAgo },
  });

  if (existingLead) {
    // Decision 0.3 Option B (modified):
    // Do NOT create a new lead. Do NOT fire Meta Pixel or CAPI.
    // Keep original profile fields and original source (first touch wins).
    await Lead.updateOne(
      { _id: existingLead._id },
      {
        $inc: { duplicateCount: 1 },
        $set: {
          lastSubmittedAt: new Date(),
          lastTracking: currentTracking,
        },
      }
    );

    console.log(
      `[lead:dedupe] Lead merged for phone=${maskPhone(normalizedPhone)}, email=${maskEmail(
        normalizedEmail
      )} (duplicateCount=${existingLead.duplicateCount + 1})`
    );

    const redirectUrl = buildPaymentRedirectUrl(
      existingLead.source,
      {
        email: normalizedEmail,
        phone: normalizedPhone,
        name: existingLead.name,
      },
      {
        landingUrl: data.landingUrl,
        activeSources,
      }
    );

    return json({
      ok: true,
      duplicate: true,
      message: "Submission received.",
      redirectUrl: redirectUrl || null,
    });
  }

  // 5. New lead creation
  const eventId = randomUUID();
  const newLead = await Lead.create({
    name: data.name,
    email: normalizedEmail,
    phone: normalizedPhone,
    age: data.age,
    city: data.city,
    occupation: data.occupation,
    tradingCapital: data.tradingCapital,
    tradingExperience: data.tradingExperience,
    source: canonicalSource,
    consent: true,
    consentAt: new Date(),
    tracking: currentTracking,
    duplicateCount: 0,
    meta: {
      eventId,
      capiStatus: "pending" as const,
      capiAttempts: 0,
    },
    status: "new" as const,
    notes: "",
  });

  console.log(
    `[lead:new] Lead created id=${newLead._id} source=${newLead.source} phone=${maskPhone(
      normalizedPhone
    )} email=${maskEmail(normalizedEmail)} eventId=${eventId}`
  );

  // 6. Non-blocking CAPI dispatch using after() so the user response is immediate
  const dispatchCapi = async () => {
    try {
      await sendLeadEvent(newLead);
    } catch (err) {
      console.error("[CAPI:background] Unexpected error during sendLeadEvent:", err);
    }
  };

  try {
    after(dispatchCapi);
  } catch {
    // Outside Next.js request scope (e.g. testing script)
    void dispatchCapi();
  }

  const redirectUrl = buildPaymentRedirectUrl(
    newLead.source,
    {
      email: normalizedEmail,
      phone: normalizedPhone,
      name: data.name,
    },
    {
      landingUrl: data.landingUrl,
      activeSources,
    }
  );

  // Respond immediately with eventId so browser Pixel can match it
  return json(
    {
      ok: true,
      duplicate: false,
      eventId,
      source: newLead.source,
      leadId: newLead._id,
      redirectUrl: redirectUrl || null,
    },
    201
  );
}
