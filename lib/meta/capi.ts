import { hashEmail, hashPhone, hashFirstName, hashCity } from "./hash";
import { Lead, type ILead } from "../models/Lead";
import { dbConnect } from "../db";
import { getServerEnv } from "../env";

export interface SendCapiResult {
  ok: boolean;
  status: "sent" | "failed" | "skipped";
  response?: unknown;
  attempts: number;
}

/**
 * Builds Meta Conversions API (CAPI) website Lead event payload.
 */
export function buildLeadCapiPayload(lead: Partial<ILead>, testEventCode?: string) {
  const env = getServerEnv();
  const eventTime = Math.floor(
    (lead.createdAt ? new Date(lead.createdAt).getTime() : Date.now()) / 1000
  );

  const userData: Record<string, unknown> = {};

  const em = hashEmail(lead.email);
  if (em) userData.em = [em];

  const ph = hashPhone(lead.phone);
  if (ph) userData.ph = [ph];

  const fn = hashFirstName(lead.name);
  if (fn) userData.fn = [fn];

  const ct = hashCity(lead.city);
  if (ct) userData.ct = [ct];

  if (lead.tracking?.ip) userData.client_ip_address = lead.tracking.ip;
  if (lead.tracking?.userAgent) userData.client_user_agent = lead.tracking.userAgent;
  if (lead.tracking?.fbp) userData.fbp = lead.tracking.fbp;
  if (lead.tracking?.fbc) userData.fbc = lead.tracking.fbc;

  const eventSourceUrl =
    lead.tracking?.landingUrl || env.NEXT_PUBLIC_SITE_URL || "https://visit.onestockacademy.com";

  const payload: Record<string, unknown> = {
    data: [
      {
        event_name: "Lead",
        event_time: eventTime,
        event_id: lead.meta?.eventId,
        event_source_url: eventSourceUrl,
        action_source: "website",
        user_data: userData,
        custom_data: {
          lead_source: lead.source ? lead.source.toLowerCase() : "unknown",
          occupation: lead.occupation,
          trading_experience: lead.tradingExperience,
          trading_capital: lead.tradingCapital,
        },
      },
    ],
  };

  const code = testEventCode || env.META_TEST_EVENT_CODE;
  if (code && code.trim()) {
    payload.test_event_code = code.trim();
  }

  return payload;
}

/**
 * Sends a Lead event to Meta Conversions API with retries and timeout.
 * Updates the Lead document's meta field in MongoDB.
 * Never throws to the caller.
 */
export async function sendLeadEvent(
  leadDoc: ILead | (Partial<ILead> & { _id: unknown; meta: { eventId: string } })
): Promise<SendCapiResult> {
  const env = getServerEnv();

  // If Meta API credentials are not configured, skip sending
  if (!env.META_ACCESS_TOKEN || !env.META_PIXEL_ID) {
    console.warn("[CAPI] META_ACCESS_TOKEN or META_PIXEL_ID not configured. Skipping CAPI send.");
    try {
      await dbConnect();
      await Lead.updateOne(
        { _id: leadDoc._id },
        { $set: { "meta.capiStatus": "skipped", "meta.capiResponse": { reason: "credentials_missing" } } }
      );
    } catch {
      // Ignore DB error on skip
    }
    return { ok: false, status: "skipped", attempts: 0 };
  }

  const payload = buildLeadCapiPayload(leadDoc);
  const url = `https://graph.facebook.com/${env.META_API_VERSION}/${env.META_PIXEL_ID}/events?access_token=${encodeURIComponent(
    env.META_ACCESS_TOKEN
  )}`;

  let attempts = 0;
  const maxAttempts = 3;
  let lastResponseData: unknown = null;
  let success = false;

  while (attempts < maxAttempts && !success) {
    attempts++;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000); // 5s timeout

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      clearTimeout(timeout);
      const data = await res.json().catch(() => ({}));
      lastResponseData = data;

      if (res.ok && !data.error) {
        success = true;
      } else {
        console.warn(`[CAPI] Attempt ${attempts} returned error:`, data.error?.message || res.statusText);
        if (attempts < maxAttempts) {
          // Exponential backoff: 500ms, 1500ms
          await new Promise((r) => setTimeout(r, 500 * Math.pow(3, attempts - 1)));
        }
      }
    } catch (err: unknown) {
      clearTimeout(timeout);
      const isAbort = (err as { name?: string })?.name === "AbortError";
      lastResponseData = { error: isAbort ? "Timeout (5000ms exceeded)" : String(err) };
      console.warn(`[CAPI] Attempt ${attempts} failed:`, isAbort ? "Timeout" : err);

      if (attempts < maxAttempts) {
        await new Promise((r) => setTimeout(r, 500 * Math.pow(3, attempts - 1)));
      }
    }
  }

  const finalStatus: "sent" | "failed" = success ? "sent" : "failed";

  try {
    await dbConnect();
    await Lead.updateOne(
      { _id: leadDoc._id },
      {
        $set: {
          "meta.capiStatus": finalStatus,
          "meta.capiResponse": lastResponseData,
          "meta.capiAttempts": attempts,
          ...(success ? { "meta.sentAt": new Date() } : {}),
        },
      }
    );
  } catch (dbErr) {
    console.error("[CAPI] Failed to update lead meta status in DB:", dbErr);
  }

  return {
    ok: success,
    status: finalStatus,
    response: lastResponseData,
    attempts,
  };
}
