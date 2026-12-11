"use client";

import { useState, useEffect, useRef, useTransition } from "react";
import {
  OCCUPATION_OPTIONS,
  TRADING_CAPITAL_OPTIONS,
  TRADING_EXPERIENCE_OPTIONS,
  type Occupation,
  type TradingCapital,
  type TradingExperience,
} from "@/lib/lead-options";
import { LeadFormSchema } from "@/lib/validation/lead";
import {
  parseSourceFromParams,
  normalizeSourceValue,
  DEFAULT_SOURCE_OPTIONS,
  type SourceOption,
} from "@/lib/source-types";
import { getLandingContent } from "@/lib/landing-content";
import { COUNTRIES, type CountryOption } from "./country-data";
import { Confetti } from "./Confetti";
import { ArrowRight, CheckCircle2, Lock, ShieldCheck, Loader2, ChevronDown, Tag } from "lucide-react";
import type { CoursePaymentConfig } from "@/lib/payment-config";

declare global {
  interface Window {
    fbq?: (action: string, eventName: string, params?: Record<string, unknown>, options?: { eventID?: string }) => void;
  }
}

interface LeadFormProps {
  className?: string;
  initialSource?: string | null;
  paymentConfig?: CoursePaymentConfig;
  sourceOptions?: SourceOption[];
}

export function LeadForm({
  className = "",
  initialSource = null,
  paymentConfig,
  sourceOptions,
}: LeadFormProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [selectedCountry, setSelectedCountry] = useState<CountryOption>(COUNTRIES[0]);
  const [countryDropdownOpen, setCountryDropdownOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState("");
  const [email, setEmail] = useState("");
  const [age, setAge] = useState<string>("");
  const [city, setCity] = useState("");
  const [occupation, setOccupation] = useState<Occupation | "">("");
  const [tradingCapital, setTradingCapital] = useState<TradingCapital | "">("");
  const [tradingExperience, setTradingExperience] = useState<TradingExperience | "">("");
  const [consent, setConsent] = useState(true);
  const [honeypot, setHoneypot] = useState("");

  const [options, setOptions] = useState<SourceOption[]>(
    sourceOptions && sourceOptions.length > 0 ? sourceOptions : DEFAULT_SOURCE_OPTIONS
  );
  const [leadSource, setLeadSource] = useState<string | null>(initialSource);
  const [hasValidSourceQuery, setHasValidSourceQuery] = useState<boolean>(() => {
    if (initialSource) {
      const active = (sourceOptions ?? DEFAULT_SOURCE_OPTIONS).filter((o) => o.active);
      return active.some((o) => o.value === initialSource);
    }
    return false;
  });

  const [trackingData, setTrackingData] = useState<{
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    utm_content?: string;
    utm_term?: string;
    fbclid?: string;
    referrer?: string;
    landingUrl?: string;
  }>({});

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isPending, startTransition] = useTransition();

  const [activePaymentConfig, setActivePaymentConfig] = useState<CoursePaymentConfig | undefined>(paymentConfig);

  useEffect(() => {
    if (paymentConfig) {
      setActivePaymentConfig(paymentConfig);
    } else {
      fetch("/api/config")
        .then((res) => res.json())
        .then((res) => {
          if (res.ok && res.data) {
            const isBootcamp =
              typeof window !== "undefined" &&
              window.location.search.toLowerCase().includes("bootcamp");
            const lower = hasValidSourceQuery && leadSource ? leadSource.toLowerCase() : "";
            const key = isBootcamp
              ? "bootcamp"
              : lower === "offline"
              ? "offline"
              : lower === "bootcamp"
              ? "bootcamp"
              : lower === "online"
              ? "online"
              : "default";
            setActivePaymentConfig(res.data[key] || res.data.default || res.data.online);
          }
          if (res.ok && res.leadSources && (!sourceOptions || sourceOptions.length === 0)) {
            setOptions(res.leadSources);
          }
        })
        .catch(() => {});
    }
  }, [paymentConfig, leadSource, hasValidSourceQuery, sourceOptions]);

  const isSubmittingRef = useRef(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (sourceOptions && sourceOptions.length > 0) {
      setOptions(sourceOptions);
    }
  }, [sourceOptions]);

  useEffect(() => {
    if (initialSource) {
      setLeadSource(initialSource);
    }
  }, [initialSource]);

  // Initialize and persist source and tracking on mount
  useEffect(() => {
    try {
      const search = window.location.search;
      const parsed = parseSourceFromParams(search, options);
      const active = options.filter((o) => o.active);
      const isValidQuery = Boolean(parsed && active.some((o) => o.value === parsed));

      setHasValidSourceQuery(isValidQuery);

      if (isValidQuery && parsed) {
        setLeadSource(parsed);
        sessionStorage.setItem("osa_source", parsed);
      } else {
        const stored = sessionStorage.getItem("osa_source");
        const normalizedStored = normalizeSourceValue(stored, options);
        if (normalizedStored && active.some((o) => o.value === normalizedStored)) {
          setLeadSource(normalizedStored);
        } else if (initialSource && active.some((o) => o.value === initialSource)) {
          setLeadSource(initialSource);
        } else {
          setLeadSource(null);
        }
      }

      // Attribution params
      const params = new URLSearchParams(search);
      const utm_source = params.get("utm_source") || sessionStorage.getItem("osa_utm_source") || undefined;
      const utm_medium = params.get("utm_medium") || sessionStorage.getItem("osa_utm_medium") || undefined;
      const utm_campaign = params.get("utm_campaign") || sessionStorage.getItem("osa_utm_campaign") || undefined;
      const utm_content = params.get("utm_content") || sessionStorage.getItem("osa_utm_content") || undefined;
      const utm_term = params.get("utm_term") || sessionStorage.getItem("osa_utm_term") || undefined;
      const fbclid = params.get("fbclid") || sessionStorage.getItem("osa_fbclid") || undefined;
      const referrer = document.referrer || sessionStorage.getItem("osa_referrer") || undefined;
      const landingUrl = window.location.href;

      if (utm_source) sessionStorage.setItem("osa_utm_source", utm_source);
      if (utm_medium) sessionStorage.setItem("osa_utm_medium", utm_medium);
      if (utm_campaign) sessionStorage.setItem("osa_utm_campaign", utm_campaign);
      if (utm_content) sessionStorage.setItem("osa_utm_content", utm_content);
      if (utm_term) sessionStorage.setItem("osa_utm_term", utm_term);
      if (fbclid) sessionStorage.setItem("osa_fbclid", fbclid);
      if (referrer) sessionStorage.setItem("osa_referrer", referrer);

      setTrackingData({
        utm_source,
        utm_medium,
        utm_campaign,
        utm_content,
        utm_term,
        fbclid,
        referrer,
        landingUrl,
      });
    } catch {
      // Ignore storage errors in restrictive environments
    }
  }, [options, initialSource]);

  // Close country dropdown when clicked outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setCountryDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredCountries = COUNTRIES.filter(
    (c) =>
      c.name.toLowerCase().includes(countrySearch.toLowerCase()) ||
      c.dialCode.includes(countrySearch)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || isPending) return;

    setFormError(null);
    setFieldErrors({});

    // If query was not valid, dropdown selection is required
    if (!hasValidSourceQuery && !leadSource) {
      setFieldErrors({
        source: "Please select what you are interested in",
      });
      return;
    }

    // Read client cookies for Meta attribution
    let fbp: string | undefined;
    let fbc: string | undefined;
    try {
      const matchFbp = document.cookie.match(/_fbp=([^;]+)/);
      if (matchFbp) fbp = matchFbp[1];
      const matchFbc = document.cookie.match(/_fbc=([^;]+)/);
      if (matchFbc) fbc = matchFbc[1];
    } catch {
      /* ignore */
    }

    if (!fbc && trackingData.fbclid) {
      fbc = `fb.1.${Date.now()}.${trackingData.fbclid}`;
    }

    const payload = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      countryCode: selectedCountry.dialCode,
      age: parseInt(age, 10),
      city: city.trim(),
      occupation,
      tradingCapital,
      tradingExperience,
      consent,
      source: leadSource,
      website: honeypot, // Honeypot
      ...trackingData,
      landingUrl:
        trackingData.landingUrl ||
        (typeof window !== "undefined" ? window.location.href : undefined),
      fbp,
      fbc,
    };

    const parsed = LeadFormSchema.safeParse(payload);
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as string;
        if (!errors[field]) errors[field] = issue.message;
      }
      setFieldErrors(errors);
      return;
    }

    isSubmittingRef.current = true;

    startTransition(async () => {
      try {
        const res = await fetch("/api/leads", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(payload),
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok || !data.ok) {
          if (data.errors) {
            setFieldErrors(data.errors);
          } else {
            setFormError(data.message || data.error || "An unexpected error occurred. Please try again.");
          }
          isSubmittingRef.current = false;
          return;
        }

        // Meta Pixel tracking: Fire ONLY if not a duplicate
        if (!data.duplicate && data.eventId) {
          try {
            if (typeof window !== "undefined" && window.fbq) {
              window.fbq(
                "track",
                "Lead",
                {
                  lead_source: leadSource ? leadSource.toLowerCase() : "unknown",
                  occupation: payload.occupation,
                  trading_experience: payload.tradingExperience,
                  trading_capital: payload.tradingCapital,
                },
                { eventID: data.eventId }
              );
            }
          } catch (pixelErr) {
            console.warn("[MetaPixel] Failed to fire Lead event:", pixelErr);
          }
        }

        // Instant redirect if payment link is configured
        if (data.redirectUrl) {
          window.location.href = data.redirectUrl;
          return;
        }

        // Success state fallback if no payment link configured
        setIsSubmitted(true);
      } catch (err) {
        console.error("Submission failed:", err);
        setFormError("Unable to connect to the server. Please check your internet connection.");
      } finally {
        isSubmittingRef.current = false;
      }
    });
  };

  const currentContent = getLandingContent(leadSource);

  if (isSubmitted) {
    return (
      <div className={`relative overflow-hidden rounded-2xl bg-white p-6 sm:p-8 shadow-2xl border border-slate-200 text-center text-slate-900 ${className}`}>
        <Confetti />
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckCircle2 className="size-8" aria-hidden="true" />
        </div>
        <h2 className="mt-4 font-heading text-2xl font-bold tracking-tight text-slate-900">
          Registration Confirmed!
        </h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-sm mx-auto">
          {currentContent.formCard.successMessage}
        </p>

        <div className="mt-6 rounded-xl bg-slate-50 p-4 border border-slate-200 text-left">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <ShieldCheck className="size-4 text-[#2350E0]" aria-hidden="true" />
            <span>Next Steps</span>
          </div>
          <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
            {currentContent.formCard.nextSteps.map((step, idx) => (
              <li key={idx}>• {step}</li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className={`rounded-2xl bg-white p-6 sm:p-8 shadow-2xl border border-slate-200/90 text-slate-900 ${className}`}>
      {/* Form Card Header */}
      <div className="mb-6">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#2350E0]/10 border border-[#2350E0]/20 px-3 py-1 text-[11px] font-semibold text-[#2350E0] uppercase tracking-wider">
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          <span>{currentContent.formCard.badge}</span>
        </div>
        <h2 className="mt-2.5 font-heading text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900">
          {currentContent.formCard.title}
        </h2>
        <p className="mt-1 text-xs text-slate-500 leading-relaxed">
          {currentContent.formCard.subtitle}
        </p>
      </div>

      {formError && (
        <div
          role="alert"
          aria-live="polite"
          className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-600"
        >
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Honeypot field (hidden from humans) */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor="website">Website</label>
          <input
            id="website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
          />
        </div>

        {/* 1. Full Name */}
        <div>
          <label htmlFor="lead-name" className="block text-xs font-semibold text-slate-800 mb-1.5">
            Full Name <span className="text-red-500 font-bold">*</span>
          </label>
          <input
            id="lead-name"
            type="text"
            required
            autoComplete="name"
            maxLength={80}
            placeholder="e.g. Rahul Sharma"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={`w-full h-11 px-3.5 rounded-lg border text-sm text-slate-900 bg-white placeholder:text-slate-400 transition outline-none focus:border-[#2350E0] focus:ring-2 focus:ring-[#2350E0]/20 ${
              fieldErrors.name ? "border-red-500 bg-red-50/20" : "border-slate-300"
            }`}
          />
          {fieldErrors.name && (
            <p className="mt-1 text-xs text-red-600 font-medium" role="alert" aria-live="polite">
              {fieldErrors.name}
            </p>
          )}
        </div>

        {/* 2. Phone with Country Selector */}
        <div>
          <label htmlFor="lead-phone" className="block text-xs font-semibold text-slate-800 mb-1.5">
            WhatsApp / Mobile Number <span className="text-red-500 font-bold">*</span>
          </label>
          <div className="flex gap-2">
            {/* Country Selector Dropdown */}
            <div className="relative shrink-0" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setCountryDropdownOpen(!countryDropdownOpen)}
                className="h-11 px-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center gap-1.5 transition outline-none focus:ring-2 focus:ring-[#2350E0]/20 focus:border-[#2350E0] cursor-pointer"
                aria-label="Select country code"
                aria-haspopup="listbox"
                aria-expanded={countryDropdownOpen}
              >
                <span>{selectedCountry.dialCode}</span>
                <ChevronDown className="size-3 text-slate-500" aria-hidden="true" />
              </button>

              {countryDropdownOpen && (
                <div className="absolute left-0 top-12 z-50 w-64 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl">
                  <input
                    type="text"
                    placeholder="Search country..."
                    value={countrySearch}
                    onChange={(e) => setCountrySearch(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#2350E0] focus:bg-white mb-1.5"
                  />
                  {filteredCountries.map((c) => (
                    <button
                      key={`${c.code}-${c.dialCode}`}
                      type="button"
                      onClick={() => {
                        setSelectedCountry(c);
                        setCountryDropdownOpen(false);
                        setCountrySearch("");
                      }}
                      className="w-full text-left px-2.5 py-2 text-xs text-slate-800 hover:bg-slate-100 rounded-md flex items-center justify-between transition cursor-pointer"
                    >
                      <span className="truncate pr-2">{c.name}</span>
                      <span className="text-slate-400 font-mono text-[11px]">{c.dialCode}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* National Number Input */}
            <div className="flex-1 min-w-0">
              <input
                id="lead-phone"
                type="tel"
                inputMode="tel"
                required
                autoComplete="tel"
                placeholder={selectedCountry.dialCode === "+91" ? "10-digit number" : "Mobile number"}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={`w-full h-11 px-3.5 rounded-lg border text-sm text-slate-900 bg-white placeholder:text-slate-400 transition outline-none focus:border-[#2350E0] focus:ring-2 focus:ring-[#2350E0]/20 ${
                  fieldErrors.phone ? "border-red-500 bg-red-50/20" : "border-slate-300"
                }`}
              />
            </div>
          </div>
          {fieldErrors.phone && (
            <p className="mt-1 text-xs text-red-600 font-medium" role="alert" aria-live="polite">
              {fieldErrors.phone}
            </p>
          )}
        </div>

        {/* 3. Email Address */}
        <div>
          <label htmlFor="lead-email" className="block text-xs font-semibold text-slate-800 mb-1.5">
            Email Address <span className="text-red-500 font-bold">*</span>
          </label>
          <input
            id="lead-email"
            type="email"
            required
            autoComplete="email"
            placeholder="e.g. rahul@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={`w-full h-11 px-3.5 rounded-lg border text-sm text-slate-900 bg-white placeholder:text-slate-400 transition outline-none focus:border-[#2350E0] focus:ring-2 focus:ring-[#2350E0]/20 ${
              fieldErrors.email ? "border-red-500 bg-red-50/20" : "border-slate-300"
            }`}
          />
          {fieldErrors.email && (
            <p className="mt-1 text-xs text-red-600 font-medium" role="alert" aria-live="polite">
              {fieldErrors.email}
            </p>
          )}
        </div>

        {/* 4. Age & City (2-column on tablet+) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="lead-age" className="block text-xs font-semibold text-slate-800 mb-1.5">
              Age (16–80) <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              id="lead-age"
              type="number"
              inputMode="numeric"
              min={16}
              max={80}
              required
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className={`w-full h-11 px-3.5 rounded-lg border text-sm text-slate-900 bg-white placeholder:text-slate-400 transition outline-none focus:border-[#2350E0] focus:ring-2 focus:ring-[#2350E0]/20 ${
                fieldErrors.age ? "border-red-500 bg-red-50/20" : "border-slate-300"
              }`}
            />
            {fieldErrors.age && (
              <p className="mt-1 text-xs text-red-600 font-medium" role="alert" aria-live="polite">
                {fieldErrors.age}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="lead-city" className="block text-xs font-semibold text-slate-800 mb-1.5">
              City <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              id="lead-city"
              type="text"
              required
              placeholder="e.g. Mumbai"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className={`w-full h-11 px-3.5 rounded-lg border text-sm text-slate-900 bg-white placeholder:text-slate-400 transition outline-none focus:border-[#2350E0] focus:ring-2 focus:ring-[#2350E0]/20 ${
                fieldErrors.city ? "border-red-500 bg-red-50/20" : "border-slate-300"
              }`}
            />
            {fieldErrors.city && (
              <p className="mt-1 text-xs text-red-600 font-medium" role="alert" aria-live="polite">
                {fieldErrors.city}
              </p>
            )}
          </div>
        </div>

        {/* 5. What are you interested in? (Shown ONLY when query param is missing or not in active options) */}
        {!hasValidSourceQuery && (
          <div>
            <label htmlFor="lead-interest" className="block text-xs font-semibold text-slate-800 mb-1.5">
              What are you interested in? <span className="text-red-500 font-bold">*</span>
            </label>
            <div className="relative">
              <select
                id="lead-interest"
                required
                value={leadSource || ""}
                onChange={(e) => {
                  const val = e.target.value;
                  setLeadSource(val || null);
                  if (val) {
                    sessionStorage.setItem("osa_source", val);
                    setFieldErrors((prev) => {
                      const updated = { ...prev };
                      delete updated.source;
                      return updated;
                    });
                  }
                }}
                className={`w-full h-11 px-3.5 pr-9 rounded-lg border text-sm text-slate-900 bg-white appearance-none transition outline-none focus:border-[#2350E0] focus:ring-2 focus:ring-[#2350E0]/20 cursor-pointer ${
                  fieldErrors.source ? "border-red-500 bg-red-50/20" : "border-slate-300"
                }`}
              >
                <option value="" disabled className="text-slate-400">Select an option</option>
                {options
                  .filter((o) => o.active)
                  .map((opt) => (
                    <option key={opt.value} value={opt.value} className="text-slate-900">
                      {opt.label}
                    </option>
                  ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-3.5 size-4 text-slate-500" aria-hidden="true" />
            </div>
            {fieldErrors.source && (
              <p className="mt-1 text-xs text-red-600 font-medium" role="alert" aria-live="polite">
                {fieldErrors.source}
              </p>
            )}
          </div>
        )}

        {/* 6. Occupation */}
        <div>
          <label htmlFor="lead-occupation" className="block text-xs font-semibold text-slate-800 mb-1.5">
            Current Occupation <span className="text-red-500 font-bold">*</span>
          </label>
          <div className="relative">
            <select
              id="lead-occupation"
              required
              value={occupation}
              onChange={(e) => setOccupation(e.target.value as Occupation)}
              className={`w-full h-11 px-3.5 pr-9 rounded-lg border text-sm text-slate-900 bg-white appearance-none transition outline-none focus:border-[#2350E0] focus:ring-2 focus:ring-[#2350E0]/20 cursor-pointer ${
                fieldErrors.occupation ? "border-red-500 bg-red-50/20" : "border-slate-300"
              }`}
            >
              <option value="" disabled className="text-slate-400">Select occupation</option>
              {OCCUPATION_OPTIONS.map((opt) => (
                <option key={opt} value={opt} className="text-slate-900">{opt}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-3.5 size-4 text-slate-500" aria-hidden="true" />
          </div>
          {fieldErrors.occupation && (
            <p className="mt-1 text-xs text-red-600 font-medium" role="alert" aria-live="polite">
              {fieldErrors.occupation}
            </p>
          )}
        </div>

        {/* 7. Trading Capital */}
        <div>
          <label htmlFor="lead-capital" className="block text-xs font-semibold text-slate-800 mb-1.5">
            Planned Trading Capital <span className="text-red-500 font-bold">*</span>
          </label>
          <div className="relative">
            <select
              id="lead-capital"
              required
              value={tradingCapital}
              onChange={(e) => setTradingCapital(e.target.value as TradingCapital)}
              className={`w-full h-11 px-3.5 pr-9 rounded-lg border text-sm text-slate-900 bg-white appearance-none transition outline-none focus:border-[#2350E0] focus:ring-2 focus:ring-[#2350E0]/20 cursor-pointer ${
                fieldErrors.tradingCapital ? "border-red-500 bg-red-50/20" : "border-slate-300"
              }`}
            >
              <option value="" disabled className="text-slate-400">Select capital range</option>
              {TRADING_CAPITAL_OPTIONS.map((opt) => (
                <option key={opt} value={opt} className="text-slate-900">{opt}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-3.5 size-4 text-slate-500" aria-hidden="true" />
          </div>
          {fieldErrors.tradingCapital && (
            <p className="mt-1 text-xs text-red-600 font-medium" role="alert" aria-live="polite">
              {fieldErrors.tradingCapital}
            </p>
          )}
        </div>

        {/* 8. Trading Experience */}
        <div>
          <label htmlFor="lead-experience" className="block text-xs font-semibold text-slate-800 mb-1.5">
            Trading Experience <span className="text-red-500 font-bold">*</span>
          </label>
          <div className="relative">
            <select
              id="lead-experience"
              required
              value={tradingExperience}
              onChange={(e) => setTradingExperience(e.target.value as TradingExperience)}
              className={`w-full h-11 px-3.5 pr-9 rounded-lg border text-sm text-slate-900 bg-white appearance-none transition outline-none focus:border-[#2350E0] focus:ring-2 focus:ring-[#2350E0]/20 cursor-pointer ${
                fieldErrors.tradingExperience ? "border-red-500 bg-red-50/20" : "border-slate-300"
              }`}
            >
              <option value="" disabled className="text-slate-400">Select experience level</option>
              {TRADING_EXPERIENCE_OPTIONS.map((opt) => (
                <option key={opt} value={opt} className="text-slate-900">{opt}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-3.5 size-4 text-slate-500" aria-hidden="true" />
          </div>
          {fieldErrors.tradingExperience && (
            <p className="mt-1 text-xs text-red-600 font-medium" role="alert" aria-live="polite">
              {fieldErrors.tradingExperience}
            </p>
          )}
        </div>

        {/* 9. Consent Checkbox */}
        <div className="pt-1">
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              required
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 size-4 rounded border-slate-300 text-[#2350E0] focus:ring-[#2350E0] accent-[#2350E0] cursor-pointer shrink-0"
            />
            <span className="text-xs text-slate-600 leading-relaxed cursor-pointer select-none">
              I agree to be contacted by One Stock Academy via WhatsApp, phone, or email regarding trading programmes and market insights.
            </span>
          </label>
          {fieldErrors.consent && (
            <p className="mt-1 text-xs text-red-600 font-medium" role="alert" aria-live="polite">
              {fieldErrors.consent}
            </p>
          )}
        </div>

        {/* Optional Promotional Coupon Callout near Submit Button */}
        {activePaymentConfig?.showCoupon && activePaymentConfig?.couponCode && (
          <div className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 sm:p-3 text-xs shadow-xs">
            <div className="flex items-center gap-2 text-emerald-900 font-medium">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <Tag className="size-3.5" aria-hidden="true" />
              </span>
              <span>{activePaymentConfig.couponText || "Special Discount Code:"}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-mono font-bold tracking-wider bg-white border border-emerald-300 text-emerald-800 px-2.5 py-0.5 rounded-md text-xs shadow-xs">
                {activePaymentConfig.couponCode}
              </span>
            </div>
          </div>
        )}

        {/* 10. Submit Button with Arrow micro-interaction */}
        <button
          type="submit"
          disabled={isPending}
          className="w-full h-12 rounded-xl bg-[#2350E0] hover:bg-[#1E6BFF] text-white font-semibold text-sm shadow-md shadow-[#2350E0]/25 hover:shadow-lg hover:shadow-[#2350E0]/35 transition-all flex items-center justify-center gap-2 group cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              <span>Confirming Registration...</span>
            </>
          ) : (
            <>
              <span>{currentContent.formCard.submitText}</span>
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </>
          )}
        </button>

        {/* Security Notice */}
        <div className="pt-2 text-center flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <Lock className="size-3 text-slate-400" aria-hidden="true" />
          <span>Your information is strictly confidential. Zero spam policy.</span>
        </div>
      </form>
    </div>
  );
}
