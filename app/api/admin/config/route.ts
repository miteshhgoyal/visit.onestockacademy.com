import { requireAdmin } from "@/lib/admin-auth";
import {
  getPaymentConfigs,
  savePaymentConfigs,
  appPaymentConfigsSchema,
} from "@/lib/payment-config";
import {
  getSourceOptions,
  saveSourceOptions,
  sourceOptionsListSchema,
} from "@/lib/source-options";
import { json, fail, sameOrigin } from "@/lib/http";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const configs = getPaymentConfigs();
    const sourceOptions = getSourceOptions();
    return json({ ok: true, data: configs, sourceOptions });
  } catch (err: any) {
    if (err?.message === "unauthorized") {
      return fail(401, "unauthorized");
    }
    console.error("GET /api/admin/config error:", err);
    return fail(500, "internal_error");
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin(req);

    if (!sameOrigin(req)) {
      return fail(403, "forbidden");
    }

    const body = await req.json();

    // Check if updating source options
    if (body.sourceOptions !== undefined || Array.isArray(body)) {
      const optionsToValidate = body.sourceOptions !== undefined ? body.sourceOptions : body;
      const parsedOptions = sourceOptionsListSchema.safeParse(optionsToValidate);

      if (!parsedOptions.success) {
        return fail(400, "invalid_source_options", {
          message: parsedOptions.error.issues[0]?.message || "Invalid source options configuration",
          issues: parsedOptions.error.issues,
        });
      }

      saveSourceOptions(parsedOptions.data);
    }

    // Check if updating payment configs
    const paymentPayload = body.paymentConfigs !== undefined ? body.paymentConfigs : body;
    if (paymentPayload && typeof paymentPayload === "object" && !Array.isArray(paymentPayload) && paymentPayload.online) {
      const parsedPayment = appPaymentConfigsSchema.safeParse(paymentPayload);
      if (!parsedPayment.success) {
        return fail(400, "invalid_config", { issues: parsedPayment.error.issues });
      }
      savePaymentConfigs(parsedPayment.data);
    }

    return json({
      ok: true,
      data: getPaymentConfigs(),
      sourceOptions: getSourceOptions(),
    });
  } catch (err: any) {
    if (err?.message === "unauthorized") {
      return fail(401, "unauthorized");
    }
    console.error("PATCH /api/admin/config error:", err);
    return fail(500, "internal_error");
  }
}
