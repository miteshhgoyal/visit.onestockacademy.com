"use client";

import { useEffect, useState } from "react";
import { Button, Card, Input, Badge } from "@/components/admin/AdminPrimitives";
import { useToast } from "@/components/admin/Toast";
import type { AppPaymentConfigs, CoursePaymentConfig } from "@/lib/payment-config";
import { DEFAULT_SOURCE_OPTIONS, type SourceOption } from "@/lib/source-types";
import {
  Settings,
  Sparkles,
  Globe,
  Building2,
  Plane,
  Save,
  Tag,
  ExternalLink,
  CheckCircle,
  HelpCircle,
  ListFilter,
  Plus,
  ArrowUp,
  ArrowDown,
  Info,
} from "lucide-react";

const initialFormState: AppPaymentConfigs = {
  default: {
    paymentUrl: "",
    showCoupon: false,
    couponCode: "",
    couponText: "Special Discount Code:",
    passCouponInUrl: true,
  },
  online: {
    paymentUrl: "",
    showCoupon: false,
    couponCode: "",
    couponText: "Special Discount Code:",
    passCouponInUrl: true,
  },
  offline: {
    paymentUrl: "",
    showCoupon: false,
    couponCode: "",
    couponText: "Special Discount Code:",
    passCouponInUrl: true,
  },
  bootcamp: {
    paymentUrl: "",
    showCoupon: false,
    couponCode: "",
    couponText: "Special Discount Code:",
    passCouponInUrl: true,
  },
};

interface EditableSourceOption extends SourceOption {
  isNew?: boolean;
}

export default function AdminSettingsPage() {
  const { showToast } = useToast();
  const [configs, setConfigs] = useState<AppPaymentConfigs>(initialFormState);
  const [sourceOptions, setSourceOptions] = useState<EditableSourceOption[]>(
    DEFAULT_SOURCE_OPTIONS.map((o) => ({ ...o, isNew: false }))
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    async function loadConfig() {
      try {
        const res = await fetch("/api/admin/config");
        if (!res.ok) throw new Error("Failed to load configs");
        const json = await res.json();
        if (json.ok) {
          if (json.data) setConfigs(json.data);
          if (json.sourceOptions && Array.isArray(json.sourceOptions)) {
            setSourceOptions(
              json.sourceOptions.map((o: SourceOption) => ({ ...o, isNew: false }))
            );
          }
        }
      } catch (err) {
        console.error("Config fetch error:", err);
        showToast("Unable to load settings from server.", "error");
      } finally {
        setLoading(false);
      }
    }
    loadConfig();
  }, [showToast]);

  const updateCourseConfig = <K extends keyof CoursePaymentConfig>(
    course: "default" | "online" | "offline" | "bootcamp",
    field: K,
    value: CoursePaymentConfig[K]
  ) => {
    setSavedSuccess(false);
    setConfigs((prev) => ({
      ...prev,
      [course]: {
        ...prev[course],
        [field]: value,
      },
    }));
  };

  const handleUpdateOptionLabel = (index: number, newLabel: string) => {
    setSavedSuccess(false);
    setSourceOptions((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], label: newLabel };
      return next;
    });
  };

  const handleUpdateOptionValue = (index: number, newValue: string) => {
    setSavedSuccess(false);
    setSourceOptions((prev) => {
      const next = [...prev];
      if (next[index].isNew) {
        next[index] = { ...next[index], value: newValue };
      }
      return next;
    });
  };

  const handleToggleOptionActive = (index: number) => {
    setSavedSuccess(false);
    setSourceOptions((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], active: !next[index].active };
      return next;
    });
  };

  const handleMoveOption = (index: number, direction: "up" | "down") => {
    setSavedSuccess(false);
    setSourceOptions((prev) => {
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      return next.map((opt, i) => ({ ...opt, order: i }));
    });
  };

  const handleAddOption = () => {
    setSavedSuccess(false);
    setSourceOptions((prev) => [
      ...prev,
      {
        label: "",
        value: "",
        active: true,
        order: prev.length,
        isNew: true,
      },
    ]);
  };

  const handleRemoveNewOption = (index: number) => {
    setSavedSuccess(false);
    setSourceOptions((prev) => {
      // Only permit removing unsaved new rows
      if (!prev[index].isNew) return prev;
      return prev.filter((_, i) => i !== index).map((opt, i) => ({ ...opt, order: i }));
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate options
    if (sourceOptions.length === 0) {
      showToast("At least one dropdown option is required.", "error");
      return;
    }

    if (!sourceOptions.some((o) => o.active)) {
      showToast("At least one dropdown option must be active.", "error");
      return;
    }

    const seenValues = new Set<string>();
    for (const opt of sourceOptions) {
      const trimmedLabel = opt.label.trim();
      const trimmedValue = opt.value.trim();

      if (!trimmedLabel) {
        showToast("All options must have a label.", "error");
        return;
      }
      if (!trimmedValue) {
        showToast("All options must have a stored value.", "error");
        return;
      }
      const lower = trimmedValue.toLowerCase();
      if (seenValues.has(lower)) {
        showToast(`Duplicate value '${trimmedValue}' is not allowed. Values must be unique.`, "error");
        return;
      }
      seenValues.add(lower);
    }

    setSaving(true);
    setSavedSuccess(false);

    try {
      const payload = {
        paymentConfigs: configs,
        sourceOptions: sourceOptions.map((opt, idx) => ({
          label: opt.label.trim(),
          value: opt.value.trim(),
          active: opt.active,
          order: idx,
        })),
      };

      const res = await fetch("/api/admin/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.message || "Failed to update configurations");
      }

      // Mark all saved rows as not new (values now immutable)
      if (json.sourceOptions) {
        setSourceOptions(
          json.sourceOptions.map((o: SourceOption) => ({ ...o, isNew: false }))
        );
      }

      setSavedSuccess(true);
      showToast("Settings and dropdown options have been saved.", "success");
    } catch (err: any) {
      showToast(err.message || "Server error while saving settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 sm:p-8 flex items-center justify-center min-h-[400px]">
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <span className="size-4 animate-spin rounded-full border-2 border-[#2350E0] border-t-transparent" />
          <span>Loading course configurations...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 sm:p-8 max-w-5xl mx-auto space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] pb-6">
        <div>
          <div className="flex items-center gap-2">
            <Settings className="size-5 text-[#2350E0] dark:text-[#3B82F6]" />
            <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Course &amp; Lead Form Config
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Configure lead capture dropdown options, optional post-submission payment URLs, and promotional coupons.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {savedSuccess && (
            <span className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              <CheckCircle className="size-4" />
              <span>Saved</span>
            </span>
          )}
          <Button
            type="button"
            onClick={handleSave}
            loading={saving}
            icon={<Save className="size-4" />}
          >
            Save All Configurations
          </Button>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* NEW CARD: Lead form "What are you interested in?" options */}
        <Card className="p-6 space-y-6 border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0F1420]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-white/[0.06]">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg text-[#2350E0] bg-[#2350E0]/10 dark:text-[#3B82F6] dark:bg-[#2350E0]/20">
                <ListFilter className="size-5" />
              </div>
              <div>
                <h2 className="font-heading text-base font-bold text-slate-900 dark:text-white">
                  Lead form: &apos;What are you interested in?&apos; options
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Manage the dropdown options shown to leads when no campaign source is in the URL.
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={<Plus className="size-3.5" />}
              onClick={handleAddOption}
            >
              Add option
            </Button>
          </div>

          <div className="space-y-3">
            {sourceOptions.map((opt, idx) => (
              <div
                key={opt.isNew ? `new-${idx}` : opt.value}
                className="flex flex-col sm:flex-row sm:items-center gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50/50 dark:bg-white/[0.02]"
              >
                {/* Reorder Buttons */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMoveOption(idx, "up")}
                    aria-label="Move up"
                    className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition"
                  >
                    <ArrowUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sourceOptions.length - 1}
                    onClick={() => handleMoveOption(idx, "down")}
                    aria-label="Move down"
                    className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition"
                  >
                    <ArrowDown className="size-4" />
                  </button>
                </div>

                {/* Label Input */}
                <div className="flex-1 min-w-0 space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Display Label (shown to visitor)
                  </label>
                  <Input
                    type="text"
                    required
                    value={opt.label}
                    onChange={(e) => handleUpdateOptionLabel(idx, e.target.value)}
                    placeholder="e.g. Online Live Masterclass"
                    maxLength={80}
                  />
                </div>

                {/* Stored Value (Read-only for saved rows, editable for newly added rows) */}
                <div className="w-full sm:w-48 space-y-1 shrink-0">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      DB Value ({opt.isNew ? "new" : "immutable"})
                    </label>
                    {!opt.isNew && (
                      <span className="text-[10px] text-slate-400 font-mono">locked</span>
                    )}
                  </div>
                  <Input
                    type="text"
                    required
                    readOnly={!opt.isNew}
                    disabled={!opt.isNew}
                    value={opt.value}
                    onChange={(e) => handleUpdateOptionValue(idx, e.target.value)}
                    placeholder="e.g. Online"
                    maxLength={50}
                    className={`font-mono ${!opt.isNew ? "bg-slate-100 dark:bg-white/[0.05] text-slate-500 cursor-not-allowed" : ""}`}
                  />
                </div>

                {/* Active Toggle */}
                <div className="flex items-center gap-2 pt-2 sm:pt-4 shrink-0">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={opt.active}
                      onChange={() => handleToggleOptionActive(idx)}
                      className="size-4 rounded border-slate-300 text-[#2350E0] focus:ring-[#2350E0] accent-[#2350E0] cursor-pointer"
                    />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {opt.active ? (
                        <Badge variant="success">Active</Badge>
                      ) : (
                        <Badge variant="neutral">Disabled</Badge>
                      )}
                    </span>
                  </label>

                  {/* Remove button if unsaved new row */}
                  {opt.isNew && (
                    <button
                      type="button"
                      onClick={() => handleRemoveNewOption(idx)}
                      className="text-xs text-red-500 hover:text-red-700 px-2 py-1 rounded transition"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Note under the card */}
          <div className="flex items-start gap-2 pt-3 border-t border-slate-100 dark:border-white/[0.06] text-xs text-amber-800 dark:text-amber-400/90 bg-amber-50 dark:bg-amber-950/20 p-3 rounded-lg border border-amber-200/60 dark:border-amber-900/40">
            <Info className="size-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>
              Note: Only &apos;Online&apos; and &apos;Offline&apos; are matched by the CRM. Any other value is treated as No Source there.
            </span>
          </div>
        </Card>

        {/* 0. Default Landing Page Card (No query attached) */}
        <CourseConfigSection
          title="Default Landing Page (No Query Attached)"
          sourceBadge="Root / (Default)"
          icon={Sparkles}
          iconColor="text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-400"
          config={configs.default}
          onChange={(field, value) => updateCourseConfig("default", field, value)}
          previewUrl="/"
        />

        {/* 1. Online Course Card */}
        <CourseConfigSection
          title="Online Live Masterclass"
          sourceBadge="Online (?online)"
          icon={Globe}
          iconColor="text-blue-600 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-400"
          config={configs.online}
          onChange={(field, value) => updateCourseConfig("online", field, value)}
          previewUrl="/?online"
        />

        {/* 2. In-Office Programme Card */}
        <CourseConfigSection
          title="In-Office Physical Mentorship"
          sourceBadge="Offline (?offline)"
          icon={Building2}
          iconColor="text-purple-600 bg-purple-50 dark:bg-purple-950/40 dark:text-purple-400"
          config={configs.offline}
          onChange={(field, value) => updateCourseConfig("offline", field, value)}
          previewUrl="/?offline"
        />

        {/* 3. Dubai Bootcamp Card */}
        <CourseConfigSection
          title="Dubai Residency Bootcamp"
          sourceBadge="Bootcamp (?bootcamp)"
          icon={Plane}
          iconColor="text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400"
          config={configs.bootcamp}
          onChange={(field, value) => updateCourseConfig("bootcamp", field, value)}
          previewUrl="/?bootcamp"
        />

        {/* Bottom Save Button */}
        <div className="pt-4 flex items-center justify-end gap-3">
          <Button
            type="submit"
            loading={saving}
            size="lg"
            icon={<Save className="size-4" />}
          >
            Save All Configurations
          </Button>
        </div>
      </form>
    </div>
  );
}

interface CourseConfigSectionProps {
  title: string;
  sourceBadge: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  config: CoursePaymentConfig;
  onChange: <K extends keyof CoursePaymentConfig>(field: K, value: CoursePaymentConfig[K]) => void;
  previewUrl: string;
}

function CourseConfigSection({
  title,
  sourceBadge,
  icon: Icon,
  iconColor,
  config,
  onChange,
  previewUrl,
}: CourseConfigSectionProps) {
  return (
    <Card className="p-6 space-y-6 border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0F1420]">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg ${iconColor}`}>
            <Icon className="size-5" />
          </div>
          <div>
            <h2 className="font-heading text-base font-bold text-slate-900 dark:text-white">
              {title}
            </h2>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-white/[0.06] px-2 py-0.5 rounded">
                {sourceBadge}
              </span>
            </div>
          </div>
        </div>

        <a
          href={previewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-[#2350E0] dark:hover:text-[#3B82F6] transition"
        >
          <span>Preview Form</span>
          <ExternalLink className="size-3.5" />
        </a>
      </div>

      {/* Payment URL Input */}
      <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
          Payment / Checkout Redirect URL
        </label>
        <div className="relative">
          <input
            type="url"
            value={config.paymentUrl}
            onChange={(e) => onChange("paymentUrl", e.target.value)}
            placeholder="e.g. https://pages.razorpay.com/pl_XXXXX/view"
            className="w-full h-10 px-3.5 rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-black/30 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 transition outline-none focus:border-[#2350E0] focus:ring-2 focus:ring-[#2350E0]/20 font-mono"
          />
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
          <HelpCircle className="size-3 shrink-0" />
          <span>
            When set, leads who submit from this page will be instantly redirected to this link.
            Leave empty to show the normal confirmation screen instead.
          </span>
        </p>
      </div>

      {/* Promotional Coupon Section */}
      <div className="pt-2 border-t border-slate-100 dark:border-white/[0.05] space-y-4">
        {/* Toggle */}
        <label className="flex items-center gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={config.showCoupon}
            onChange={(e) => onChange("showCoupon", e.target.checked)}
            className="size-4 rounded border-slate-300 text-[#2350E0] focus:ring-[#2350E0] accent-[#2350E0] cursor-pointer"
          />
          <div className="flex items-center gap-2">
            <Tag className="size-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Display Promotional Coupon near Submit Button
            </span>
          </div>
        </label>

        {/* Expanded Coupon Fields */}
        {config.showCoupon && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06]">
            {/* Coupon Code */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Coupon Code
              </label>
              <input
                type="text"
                value={config.couponCode}
                onChange={(e) => onChange("couponCode", e.target.value.toUpperCase().trim())}
                placeholder="e.g. PRO50"
                maxLength={20}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-black/30 text-xs font-mono font-bold tracking-wider text-emerald-700 dark:text-emerald-400 placeholder:text-slate-400 uppercase outline-none focus:border-[#2350E0] focus:ring-2 focus:ring-[#2350E0]/20"
              />
            </div>

            {/* Coupon Label */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Display Label
              </label>
              <input
                type="text"
                value={config.couponText}
                onChange={(e) => onChange("couponText", e.target.value)}
                placeholder="e.g. Special Discount Available:"
                maxLength={50}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-black/30 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#2350E0] focus:ring-2 focus:ring-[#2350E0]/20"
              />
            </div>

            {/* Pass Coupon in URL Checkbox */}
            <div className="sm:col-span-2 pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={config.passCouponInUrl}
                  onChange={(e) => onChange("passCouponInUrl", e.target.checked)}
                  className="size-3.5 rounded border-slate-300 text-[#2350E0] focus:ring-[#2350E0] accent-[#2350E0] cursor-pointer"
                />
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  Automatically append coupon to redirect URL (<code className="font-mono text-[11px] text-slate-700 dark:text-slate-300">?coupon={config.couponCode || "CODE"}</code>)
                </span>
              </label>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
