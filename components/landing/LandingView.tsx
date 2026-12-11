"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { LeadForm } from "./LeadForm";
import { getLandingContent } from "@/lib/landing-content";
import {
  parseSourceFromParams,
  normalizeSourceValue,
  type SourceOption,
} from "@/lib/source-types";
import type { AppPaymentConfigs } from "@/lib/payment-config";
import {
  TrendingUp,
  GraduationCap,
  Award,
  Users,
  Building2,
  Plane,
  Briefcase,
  ShieldCheck,
  CheckCircle,
} from "lucide-react";

interface LandingViewProps {
  initialSource?: string | null;
  initialPaymentConfigs?: AppPaymentConfigs;
  sourceOptions?: SourceOption[];
}

const ICON_MAP = {
  TrendingUp,
  GraduationCap,
  Award,
  Users,
  Building2,
  Plane,
  Briefcase,
  ShieldCheck,
};

export function LandingView({ initialSource = null, initialPaymentConfigs, sourceOptions }: LandingViewProps) {
  const [source, setSource] = useState<string | null>(initialSource);
  const [hasQuerySource, setHasQuerySource] = useState<boolean>(Boolean(initialSource));
  const [isBootcampQuery, setIsBootcampQuery] = useState(false);
  const paymentConfigs = initialPaymentConfigs;

  useEffect(() => {
    try {
      const search = window.location.search;
      const parsed = parseSourceFromParams(search, sourceOptions);

      // Check if URL has ?bootcamp for visual theme rendering
      const hasBootcamp = search.toLowerCase().includes("bootcamp");
      setIsBootcampQuery(hasBootcamp);
      setHasQuerySource(Boolean(parsed));

      if (parsed) {
        setSource(parsed);
        sessionStorage.setItem("osa_source", parsed);
      } else {
        const stored = sessionStorage.getItem("osa_source");
        const normalizedStored = normalizeSourceValue(stored, sourceOptions);
        if (normalizedStored) {
          setSource(normalizedStored);
        } else if (initialSource) {
          setSource(initialSource);
        } else {
          setSource(null);
        }
      }
    } catch {
      // Ignore sessionStorage errors
    }

    const handlePopState = () => {
      try {
        const search = window.location.search;
        const parsed = parseSourceFromParams(search, sourceOptions);
        setSource(parsed || null);
        setHasQuerySource(Boolean(parsed));
        setIsBootcampQuery(search.toLowerCase().includes("bootcamp"));
      } catch {
        // Ignore
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [initialSource, sourceOptions]);

  // Determine theme content key: if source is set use it; if URL has bootcamp use bootcamp; else online
  const contentKey = source
    ? source.toLowerCase().trim()
    : isBootcampQuery
    ? "bootcamp"
    : "online";

  const paymentConfigKey = isBootcampQuery
    ? "bootcamp"
    : hasQuerySource && source
    ? source.toLowerCase().trim()
    : "default";

  const content = getLandingContent(contentKey);

  return (
    <div className="min-h-screen flex flex-col bg-[#080B11] text-white selection:bg-[#2350E0]/30">
      {/* 1. Header / Navbar (62px, dark, logo left) */}
      <header className="sticky top-0 z-40 w-full border-b border-white/[0.08] bg-[#080B11]/85 backdrop-blur-md">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 h-[62px] flex items-center justify-between">
          <Link href="/" className="inline-flex items-center" aria-label="One Stock Academy">
            <Logo variant="dark" height={36} />
          </Link>
          <div className="flex items-center gap-6">
            <Link
              href="/privacy"
              className="text-xs font-medium text-slate-400 hover:text-white transition"
            >
              Privacy Policy
            </Link>
          </div>
        </div>
      </header>

      {/* 2. Hero Section (Cinematic Dark with overlay) */}
      <main className="flex-1">
        <section className="relative overflow-hidden pt-10 pb-16 sm:pt-16 sm:pb-24 border-b border-white/[0.08] bg-[#080B11]">
          {/* Subtle Ambient Radial Glow */}
          <div
            className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 size-[650px] rounded-full bg-[#2350E0]/15 blur-[140px]"
            aria-hidden="true"
          />

          <div className="relative max-w-[1280px] mx-auto px-4 sm:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Left Column: Headline, Value Proposition, Bullet Points */}
              <div className="lg:col-span-6 space-y-6">
                {/* Eyebrow */}
                <div className="inline-flex items-center gap-2 rounded-full border border-[#2350E0]/30 bg-[#2350E0]/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#3B82F6]">
                  <span className="size-1.5 rounded-full bg-[#3B82F6] animate-pulse" />
                  <span>{content.eyebrow}</span>
                </div>

                {/* H1 Headline with highlight in blue */}
                <h1 className="font-heading text-3xl sm:text-4xl md:text-5xl lg:text-[48px] font-extrabold tracking-tight leading-[1.1] text-white">
                  {content.headlinePrefix}
                  <span className="text-[#2350E0]">{content.headlineHighlight}</span>
                </h1>

                {/* Value Line */}
                <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                  {content.valueProposition}
                </p>

                {/* Quick Highlights */}
                <div className="space-y-3 pt-2">
                  {content.highlights.map((item, idx) => (
                    <div key={idx} className="flex items-start gap-3">
                      <div className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full bg-[#2350E0]/15 text-[#3B82F6]">
                        <CheckCircle className="size-3.5" aria-hidden="true" />
                      </div>
                      <span className="text-sm text-slate-300">{item}</span>
                    </div>
                  ))}
                </div>

                {/* Trust Badge */}
                <div className="pt-4 flex items-center gap-4 text-xs text-slate-400">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="size-4 text-[#3B82F6]" aria-hidden="true" />
                    <span className="text-slate-300 font-medium">{content.trustBadge.label}</span>
                  </div>
                  <span>•</span>
                  <span>{content.trustBadge.sublabel}</span>
                </div>
              </div>

              {/* Right Column: High-Converting Form Card */}
              <div className="lg:col-span-6 w-full max-w-lg mx-auto lg:max-w-none">
                <LeadForm
                  initialSource={source}
                  sourceOptions={sourceOptions}
                  paymentConfig={
                    paymentConfigs
                      ? paymentConfigKey === "offline"
                        ? paymentConfigs.offline
                        : paymentConfigKey === "bootcamp"
                        ? paymentConfigs.bootcamp
                        : paymentConfigKey === "online"
                        ? paymentConfigs.online
                        : paymentConfigs.default ?? paymentConfigs.online
                      : undefined
                  }
                />
              </div>
            </div>
          </div>
        </section>

        {/* 3. Trust Strip (4 items in dark stat style) */}
        <section className="py-14 sm:py-16 bg-[#0B0F19] border-b border-white/[0.08]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {content.features.map((item, i) => {
                const IconComponent = ICON_MAP[item.icon] || TrendingUp;
                return (
                  <div
                    key={i}
                    className="rounded-xl border border-white/[0.08] bg-[#0F1420]/70 p-6 flex flex-col gap-3.5 transition-all duration-300 hover:border-[#2350E0]/40 hover:bg-[#0F1420] hover:shadow-xl hover:shadow-[#2350E0]/5"
                  >
                    <div className="flex size-11 items-center justify-center rounded-lg bg-[#2350E0]/15 text-[#3B82F6]">
                      <IconComponent className="size-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="font-heading text-base font-bold text-white tracking-tight">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* 4. Footer (Clean minimal, British spelling) */}
      <footer className="py-8 bg-[#080B11] border-t border-white/[0.08] text-xs text-slate-400">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Logo variant="dark" height={28} showWordmark={false} />
            <p>© {new Date().getFullYear()} One Stock Academy. All rights reserved.</p>
          </div>
          <div className="flex items-center gap-6">
            <Link href="/privacy" className="hover:text-white transition">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-white transition">
              Terms &amp; Conditions
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
