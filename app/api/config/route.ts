import { getPaymentConfigs } from "@/lib/payment-config";
import { getActiveSourceOptions } from "@/lib/source-options";
import { hit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { json, fail } from "@/lib/http";

export async function GET(req: Request) {
  const ip = getClientIp(req);
  const rl = hit(`config_get_${ip}`, 60, 60);
  if (!rl.ok) {
    return fail(429, "rate_limited", { retryAfter: rl.retryAfter });
  }

  const configs = getPaymentConfigs();
  const activeSources = getActiveSourceOptions();

  return json(
    {
      ok: true,
      leadSources: activeSources,
      data: {
        default: {
          hasPaymentUrl: Boolean(configs.default?.paymentUrl?.trim()),
          showCoupon: configs.default?.showCoupon ?? false,
          couponCode: configs.default?.couponCode ?? "",
          couponText: configs.default?.couponText ?? "",
        },
        online: {
          hasPaymentUrl: Boolean(configs.online.paymentUrl?.trim()),
          showCoupon: configs.online.showCoupon,
          couponCode: configs.online.couponCode,
          couponText: configs.online.couponText,
        },
        offline: {
          hasPaymentUrl: Boolean(configs.offline.paymentUrl?.trim()),
          showCoupon: configs.offline.showCoupon,
          couponCode: configs.offline.couponCode,
          couponText: configs.offline.couponText,
        },
        bootcamp: {
          hasPaymentUrl: Boolean(configs.bootcamp.paymentUrl?.trim()),
          showCoupon: configs.bootcamp.showCoupon,
          couponCode: configs.bootcamp.couponCode,
          couponText: configs.bootcamp.couponText,
        },
      },
    },
    200,
    {
      "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
    }
  );
}
