import { createHash } from "node:crypto";
import { dbConnect } from "@/lib/db";
import { Lead, type ILeadTracking, type IMetaMatch } from "@/lib/models/Lead";
import { LeadFormSchema, normalizePhone } from "@/lib/validation/lead";
import { findExistingMetaLead } from "@/lib/meta-leads";
import { hit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { sameOrigin, fail, json } from "@/lib/http";
import { buildPaymentRedirectUrl } from "@/lib/payment-config";
import { getActiveSourceOptions } from "@/lib/source-options";
import { normalizeSource } from "@/lib/source";

function sha256(value: string): string {
  return createHash("sha256").update(value.trim()).digest("hex");
}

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
    // Fake success for bots (no DB write)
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
  const rawSourceValue =
    hasRawSource && rawObj.source !== null && rawObj.source !== undefined
      ? String(rawObj.source).trim()
      : null;

  if (rawSourceValue !== null && rawSourceValue !== "" && !canonicalSource) {
    return fail(400, "validation_error", {
      errors: { source: "Please select a valid option" },
    });
  }

  if (hasRawSource && rawSourceValue === "") {
    return fail(400, "validation_error", {
      errors: { source: "Please select what you are interested in" },
    });
  }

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

  const userAgent = req.headers.get("user-agent") || "";
  const currentTracking: ILeadTracking = {
    utm_source: data.utm_source,
    utm_medium: data.utm_medium,
    utm_campaign: data.utm_campaign,
    utm_content: data.utm_content,
    utm_term: data.utm_term,
    referrer: data.referrer,
    landingUrl: data.landingUrl,
    ip,
    userAgent,
  };

  // 4. Cross-DB check: check if this lead came from Meta Ads (other DB: meta_leads)
  let fromMeta = false;
  let metaMatch: IMetaMatch | undefined;
  try {
    const existingMeta = await findExistingMetaLead({
      phone: normalizedPhone,
      email: normalizedEmail,
    });
    if (existingMeta) {
      fromMeta = true;
      metaMatch = {
        metaLeadId: existingMeta.id,
        campaignName: existingMeta.campaignName,
        adName: existingMeta.adName,
        leadChannel: existingMeta.leadChannel,
        createdTime: existingMeta.createdTime,
        matchedAt: new Date(),
      };
      console.log(
        `[lead:meta-check] Matched Meta lead id=${existingMeta.id} phone=${maskPhone(
          normalizedPhone
        )} email=${maskEmail(normalizedEmail)}`
      );
    }
  } catch (err) {
    // Fail open: if the Meta Ads DB is unreachable, continue with local flow.
    console.error("[lead:meta-check] Meta leads check failed, continuing:", err);
  }

  // 5. Deduplication within local leads: match on phone OR email within the last 24 hours
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const existingLead = await Lead.findOne({
    $or: [{ phone: normalizedPhone }, { email: normalizedEmail }],
    createdAt: { $gte: twentyFourHoursAgo },
  });

  if (existingLead) {
    const setFields: Record<string, unknown> = {
      lastSubmittedAt: new Date(),
      lastTracking: currentTracking,
    };
    if (fromMeta) {
      setFields.fromMeta = true;
      if (metaMatch) setFields.metaMatch = metaMatch;
    }

    await Lead.updateOne(
      { _id: existingLead._id },
      {
        $inc: { duplicateCount: 1 },
        $set: setFields,
      }
    );

    console.log(
      `[lead:dedupe] Lead merged for phone=${maskPhone(normalizedPhone)}, email=${maskEmail(
        normalizedEmail
      )} (duplicateCount=${existingLead.duplicateCount + 1}, fromMeta=${fromMeta || existingLead.fromMeta})`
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
      fromMeta: Boolean(fromMeta || existingLead.fromMeta),
      message: "Submission received.",
      redirectUrl: redirectUrl || null,
    });
  }

  // 6. New lead creation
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
    fromMeta,
    ...(metaMatch ? { metaMatch } : {}),
    status: "new" as const,
    notes: "",
  });

  console.log(
    `[lead:new] Lead created id=${newLead._id} source=${newLead.source} fromMeta=${fromMeta} phone=${maskPhone(
      normalizedPhone
    )} email=${maskEmail(normalizedEmail)}`
  );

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

  return json(
    {
      ok: true,
      duplicate: false,
      fromMeta,
      source: newLead.source,
      leadId: newLead._id,
      redirectUrl: redirectUrl || null,
    },
    201
  );
}
