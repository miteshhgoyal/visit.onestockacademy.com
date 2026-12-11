import { LandingView } from "@/components/landing/LandingView";
import { parseSource } from "@/lib/source";
import { getPaymentConfigs } from "@/lib/payment-config";
import { getActiveSourceOptions } from "@/lib/source-options";

interface PageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

export default async function LeadCapturePage({ searchParams }: PageProps) {
  const resolvedParams = searchParams ? await searchParams : {};
  const activeSources = getActiveSourceOptions();
  const serverSource = parseSource(resolvedParams, activeSources);
  const paymentConfigs = getPaymentConfigs();

  return (
    <LandingView
      initialSource={serverSource}
      initialPaymentConfigs={paymentConfigs}
      sourceOptions={activeSources}
    />
  );
}
