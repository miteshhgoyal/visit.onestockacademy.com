"use client";

import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import {
  OCCUPATION_OPTIONS,
  TRADING_CAPITAL_OPTIONS,
  TRADING_EXPERIENCE_OPTIONS,
  LEAD_STATUS_OPTIONS,
  type LeadStatus,
} from "@/lib/lead-options";
import { Button, Card } from "@/components/admin/AdminPrimitives";
import { Drawer } from "@/components/admin/Drawer";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { useToast } from "@/components/admin/Toast";
import {
  Search,
  Download,
  Trash2,
  Phone,
  MessageCircle,
  Mail,
  RefreshCw,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

interface LeadItem {
  _id: string;
  name: string;
  email: string;
  phone: string;
  age: number;
  city: string;
  occupation: string;
  tradingCapital: string;
  tradingExperience: string;
  source: string | null;
  consent: boolean;
  consentAt?: string;
  duplicateCount: number;
  lastSubmittedAt?: string;
  tracking?: {
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    utm_content?: string;
    utm_term?: string;
    referrer?: string;
    landingUrl?: string;
    ip?: string;
    userAgent?: string;
  };
  lastTracking?: Record<string, unknown>;
  fromMeta: boolean;
  metaMatch?: {
    metaLeadId?: string;
    campaignName?: string | null;
    adName?: string | null;
    leadChannel?: string | null;
    createdTime?: string | null;
  };
  status: LeadStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

function sourceBadge(source?: string | null) {
  const lower = source ? source.toLowerCase().trim() : "";
  switch (lower) {
    case "online":
      return "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20";
    case "offline":
      return "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20";
    case "bootcamp":
      return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
    default:
      return "bg-gray-500/10 text-gray-600 dark:text-gray-400 border-gray-500/20";
  }
}

function statusBadge(status: LeadStatus) {
  switch (status) {
    case "new":
      return "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20";
    case "contacted":
      return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
    case "qualified":
      return "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20";
    case "converted":
      return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
    case "lost":
      return "bg-red-500/10 text-danger border-red-500/20";
    default:
      return "bg-gray-500/10 text-gray-500 border-gray-500/20";
  }
}

export default function LeadsPage() {
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [totalLeads, setTotalLeads] = useState(0);
  const [counts, setCounts] = useState<{ all: number; fromMeta: number; nonMeta: number }>({
    all: 0,
    fromMeta: 0,
    nonMeta: 0,
  });
  const [page, setPage] = useState(1);
  const [limit] = useState(25);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  // Filters state
  const [search, setSearch] = useState(searchParams.get("q") || "");
  const [sourceFilter, setSourceFilter] = useState(searchParams.get("source") || "all");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "all");
  const [occupationFilter, setOccupationFilter] = useState(searchParams.get("occupation") || "all");
  const [capitalFilter, setCapitalFilter] = useState(searchParams.get("tradingCapital") || "all");
  const [experienceFilter, setExperienceFilter] = useState(searchParams.get("tradingExperience") || "all");
  const [onlyFromMeta, setOnlyFromMeta] = useState(
    searchParams.get("fromMeta") === "true" || searchParams.get("fromMeta") === "1"
  );
  const [datePreset, setDatePreset] = useState("all");
  const [fromDate, setFromDate] = useState(searchParams.get("from") || "");
  const [toDate, setToDate] = useState(searchParams.get("to") || "");

  // Selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<LeadStatus>("contacted");

  // Drawer & Edit
  const [activeLead, setActiveLead] = useState<LeadItem | null>(null);
  const [editStatus, setEditStatus] = useState<LeadStatus>("new");
  const [editNotes, setEditNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  // Deletion confirm
  const [deleteTarget, setDeleteTarget] = useState<LeadItem | null>(null);
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);

  // Export Modal
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<"csv" | "xlsx">("csv");
  const [exportColumns, setExportColumns] = useState<Record<string, boolean>>({
    createdAt: true,
    name: true,
    phone: true,
    email: true,
    age: true,
    city: true,
    occupation: true,
    tradingCapital: true,
    tradingExperience: true,
    source: true,
    fromMeta: true,
    metaCampaign: true,
    status: true,
    duplicateCount: true,
    utm_source: true,
    utm_medium: true,
    utm_campaign: true,
    notes: true,
  });

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });

      if (search.trim()) q.set("q", search.trim());
      if (sourceFilter !== "all") q.set("source", sourceFilter);
      if (statusFilter !== "all") q.set("status", statusFilter);
      if (occupationFilter !== "all") q.set("occupation", occupationFilter);
      if (capitalFilter !== "all") q.set("tradingCapital", capitalFilter);
      if (experienceFilter !== "all") q.set("tradingExperience", experienceFilter);
      if (onlyFromMeta) q.set("fromMeta", "true");
      if (fromDate) q.set("from", fromDate);
      if (toDate) q.set("to", toDate);

      const res = await fetch(`/api/admin/leads?${q.toString()}`);
      const data = await res.json();
      if (data.ok) {
        setLeads(data.leads || []);
        setTotalLeads(data.pagination?.total || 0);
        setTotalPages(data.pagination?.totalPages || 1);
        if (data.counts) {
          setCounts(data.counts);
        }
      }
    } catch (e) {
      console.error("Failed to fetch leads:", e);
      showToast("Failed to fetch leads", "error");
    } finally {
      setLoading(false);
    }
  }, [
    page,
    limit,
    search,
    sourceFilter,
    statusFilter,
    occupationFilter,
    capitalFilter,
    experienceFilter,
    onlyFromMeta,
    fromDate,
    toDate,
    showToast,
  ]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  // Date Preset handler
  const handleDatePreset = (preset: string) => {
    setDatePreset(preset);
    const now = new Date();
    const today = now.toISOString().slice(0, 10);

    if (preset === "today") {
      setFromDate(today);
      setToDate(today);
    } else if (preset === "7d") {
      const past = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      setFromDate(past);
      setToDate(today);
    } else if (preset === "30d") {
      const past = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      setFromDate(past);
      setToDate(today);
    } else if (preset === "all") {
      setFromDate("");
      setToDate("");
    }
    setPage(1);
  };

  const clearAllFilters = () => {
    setSearch("");
    setSourceFilter("all");
    setStatusFilter("all");
    setOccupationFilter("all");
    setCapitalFilter("all");
    setExperienceFilter("all");
    setOnlyFromMeta(false);
    setDatePreset("all");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  // Open Drawer
  const openLeadDrawer = (lead: LeadItem) => {
    setActiveLead(lead);
    setEditStatus(lead.status);
    setEditNotes(lead.notes || "");
  };

  // Save Lead Status / Notes
  const handleSaveLeadDetails = async () => {
    if (!activeLead) return;
    setSavingNotes(true);
    try {
      const res = await fetch(`/api/admin/leads/${activeLead._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: editStatus, notes: editNotes }),
      });
      const data = await res.json();
      if (data.ok) {
        showToast("Lead updated successfully", "success");
        setLeads((prev) =>
          prev.map((l) => (l._id === activeLead._id ? { ...l, status: editStatus, notes: editNotes } : l))
        );
        setActiveLead((prev) => (prev ? { ...prev, status: editStatus, notes: editNotes } : null));
      } else {
        showToast(data.message || "Failed to update lead", "error");
      }
    } catch {
      showToast("Error updating lead", "error");
    } finally {
      setSavingNotes(false);
    }
  };

  // Delete Lead
  const handleDeleteLead = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/admin/leads/${deleteTarget._id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.ok) {
        showToast("Lead deleted", "success");
        setLeads((prev) => prev.filter((l) => l._id !== deleteTarget._id));
        if (activeLead?._id === deleteTarget._id) setActiveLead(null);
        setTotalLeads((t) => Math.max(0, t - 1));
      } else {
        showToast("Failed to delete lead", "error");
      }
    } catch {
      showToast("Error deleting lead", "error");
    } finally {
      setDeleteTarget(null);
    }
  };

  // Bulk Status Update
  const handleBulkStatusUpdate = async () => {
    if (selectedIds.size === 0) return;
    try {
      const res = await fetch("/api/admin/leads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selectedIds), status: bulkStatus }),
      });
      const data = await res.json();
      if (data.ok) {
        showToast(`Updated status for ${data.modifiedCount} leads`, "success");
        setSelectedIds(new Set());
        fetchLeads();
      }
    } catch {
      showToast("Bulk status update failed", "error");
    }
  };

  // Bulk Delete
  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    try {
      const res = await fetch("/api/admin/leads", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });
      const data = await res.json();
      if (data.ok) {
        showToast(`Deleted ${data.deletedCount} leads`, "success");
        setSelectedIds(new Set());
        setBulkDeleteConfirmOpen(false);
        fetchLeads();
      }
    } catch {
      showToast("Bulk deletion failed", "error");
    }
  };

  // Trigger Export
  const triggerExport = () => {
    const q = new URLSearchParams({ format: exportFormat });
    if (search.trim()) q.set("q", search.trim());
    if (sourceFilter !== "all") q.set("source", sourceFilter);
    if (statusFilter !== "all") q.set("status", statusFilter);
    if (occupationFilter !== "all") q.set("occupation", occupationFilter);
    if (capitalFilter !== "all") q.set("tradingCapital", capitalFilter);
    if (experienceFilter !== "all") q.set("tradingExperience", experienceFilter);
    if (onlyFromMeta) q.set("fromMeta", "true");
    if (fromDate) q.set("from", fromDate);
    if (toDate) q.set("to", toDate);

    if (selectedIds.size > 0) {
      q.set("ids", Array.from(selectedIds).join(","));
    }

    const cols = Object.entries(exportColumns)
      .filter(([_, enabled]) => enabled)
      .map(([key]) => key);
    for (const c of cols) {
      q.append("columns", c);
    }

    window.open(`/api/admin/leads/export?${q.toString()}`, "_blank");
    setExportModalOpen(false);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === leads.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(leads.map((l) => l._id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-textDark dark:text-white">
            Captured Leads
          </h1>
          <p className="mt-1 text-xs text-textMutedLight dark:text-textMutedDark">
            {counts.all.toLocaleString()} total registrations ·{" "}
            <span className="font-semibold text-blue-600 dark:text-blue-400">
              {counts.fromMeta.toLocaleString()} from Meta
            </span>{" "}
            · Click a row to inspect attribution and CRM details
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setExportModalOpen(true)}
            icon={<Download className="size-3.5" />}
          >
            Export Leads
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={fetchLeads}
            loading={loading}
            icon={<RefreshCw className="size-3.5" />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <Card className="p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Search Box */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 size-4 text-textMutedLight" />
            <input
              type="text"
              placeholder="Search name, phone, email, city..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full h-10 pl-9 pr-3 rounded-md border border-dividerLight dark:border-dividerDark bg-white dark:bg-black text-xs text-textDark dark:text-white placeholder-textMutedLight outline-none focus:border-primary transition"
            />
          </div>

          {/* Source Filter */}
          <select
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 px-3 rounded-md border border-dividerLight dark:border-dividerDark bg-white dark:bg-black text-xs text-textDark dark:text-white outline-none focus:border-primary"
          >
            <option value="all">All Sources</option>
            <option value="Online">ONLINE</option>
            <option value="Offline">OFFLINE</option>
            <option value="No Source">NO SOURCE</option>
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 px-3 rounded-md border border-dividerLight dark:border-dividerDark bg-white dark:bg-black text-xs text-textDark dark:text-white outline-none focus:border-primary"
          >
            <option value="all">All Statuses</option>
            {LEAD_STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{s.toUpperCase()}</option>
            ))}
          </select>

          {/* Only From Meta Checkbox Filter */}
          <label
            className={`h-10 px-3 rounded-md border flex items-center justify-between gap-2 cursor-pointer select-none transition text-xs ${
              onlyFromMeta
                ? "border-[#2350E0] bg-[#2350E0]/10 text-[#2350E0] dark:text-[#60A5FA] font-semibold"
                : "border-dividerLight dark:border-dividerDark bg-white dark:bg-black text-textDark dark:text-white hover:border-primary/50"
            }`}
          >
            <span className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={onlyFromMeta}
                onChange={(e) => {
                  setOnlyFromMeta(e.target.checked);
                  setPage(1);
                }}
                className="size-4 rounded accent-primary cursor-pointer"
              />
              <span>Only From Meta</span>
            </span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/15 text-blue-600 dark:text-blue-400">
              {counts.fromMeta.toLocaleString()}
            </span>
          </label>
        </div>

        {/* Secondary Filters: Occupation, Capital, Experience, Date presets */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-dividerLight dark:border-dividerDark">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={occupationFilter}
              onChange={(e) => {
                setOccupationFilter(e.target.value);
                setPage(1);
              }}
              className="h-8.5 px-2.5 rounded-md border border-dividerLight dark:border-dividerDark bg-white dark:bg-black text-xs text-textDark dark:text-white"
            >
              <option value="all">Occupation: All</option>
              {OCCUPATION_OPTIONS.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>

            <select
              value={capitalFilter}
              onChange={(e) => {
                setCapitalFilter(e.target.value);
                setPage(1);
              }}
              className="h-8.5 px-2.5 rounded-md border border-dividerLight dark:border-dividerDark bg-white dark:bg-black text-xs text-textDark dark:text-white"
            >
              <option value="all">Capital: All</option>
              {TRADING_CAPITAL_OPTIONS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <select
              value={experienceFilter}
              onChange={(e) => {
                setExperienceFilter(e.target.value);
                setPage(1);
              }}
              className="h-8.5 px-2.5 rounded-md border border-dividerLight dark:border-dividerDark bg-white dark:bg-black text-xs text-textDark dark:text-white"
            >
              <option value="all">Experience: All</option>
              {TRADING_EXPERIENCE_OPTIONS.map((ex) => (
                <option key={ex} value={ex}>{ex}</option>
              ))}
            </select>
          </div>

          {/* Date Presets */}
          <div className="flex items-center gap-1.5">
            {[
              { id: "all", label: "All Time" },
              { id: "today", label: "Today" },
              { id: "7d", label: "7D" },
              { id: "30d", label: "30D" },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleDatePreset(p.id)}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition ${
                  datePreset === p.id
                    ? "bg-primary text-white"
                    : "text-textMutedLight dark:text-textMutedDark hover:bg-lightBg dark:hover:bg-black"
                }`}
              >
                {p.label}
              </button>
            ))}

            {(search ||
              sourceFilter !== "all" ||
              statusFilter !== "all" ||
              occupationFilter !== "all" ||
              capitalFilter !== "all" ||
              experienceFilter !== "all" ||
              onlyFromMeta ||
              datePreset !== "all") && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-xs font-semibold text-danger hover:underline ml-2 flex items-center gap-1"
              >
                <X className="size-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </Card>

      {/* Bulk Action Bar (Visible when rows selected) */}
      {selectedIds.size > 0 && (
        <div className="rounded-lg bg-primary/10 border border-primary/30 p-3 px-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-semibold text-primary">
            {selectedIds.size} {selectedIds.size === 1 ? "lead" : "leads"} selected
          </span>

          <div className="flex items-center gap-2">
            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as LeadStatus)}
              className="h-8 px-2.5 rounded border border-dividerLight dark:border-dividerDark bg-white dark:bg-black text-xs font-medium"
            >
              {LEAD_STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>Change to: {s.toUpperCase()}</option>
              ))}
            </select>
            <Button size="sm" onClick={handleBulkStatusUpdate}>
              Apply Status
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => setBulkDeleteConfirmOpen(true)}
              icon={<Trash2 className="size-3.5" />}
            >
              Delete
            </Button>
          </div>
        </div>
      )}

      {/* Leads Table */}
      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-lightBg dark:bg-black/40 border-b border-dividerLight dark:border-dividerDark text-textMutedLight dark:text-textMutedDark font-semibold uppercase tracking-wider text-[11px] sticky top-0 z-10">
              <tr>
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={leads.length > 0 && selectedIds.size === leads.length}
                    onChange={toggleSelectAll}
                    className="size-4 rounded accent-primary cursor-pointer"
                  />
                </th>
                <th className="py-3 px-4">Name &amp; City</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Age / Occupation</th>
                <th className="py-3 px-4">Capital / Experience</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">From Meta</th>
                <th className="py-3 px-4">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dividerLight dark:divide-dividerDark">
              {loading && leads.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-textMutedLight dark:text-textMutedDark">
                    Loading leads data...
                  </td>
                </tr>
              ) : leads.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-textMutedLight dark:text-textMutedDark">
                    No leads matching current filters found.
                  </td>
                </tr>
              ) : (
                leads.map((lead) => {
                  const isSelected = selectedIds.has(lead._id);
                  const cleanPhoneDigits = lead.phone.replace(/\D/g, "");

                  return (
                    <tr
                      key={lead._id}
                      onClick={() => openLeadDrawer(lead)}
                      className={`hover:bg-lightBg dark:hover:bg-darkCard/80 transition cursor-pointer ${
                        isSelected ? "bg-primary/5 dark:bg-primary/10" : ""
                      }`}
                    >
                      <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(lead._id)}
                          className="size-4 rounded accent-primary cursor-pointer"
                        />
                      </td>

                      {/* Name & City */}
                      <td className="py-3 px-4">
                        <div className="font-semibold text-textDark dark:text-white">
                          {lead.name}
                        </div>
                        <div className="text-[11px] text-textMutedLight dark:text-textMutedDark">
                          {lead.city || "—"}
                        </div>
                      </td>

                      {/* Contact & Quick Actions */}
                      <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                        <div className="font-mono text-textDark dark:text-white font-medium">
                          {lead.phone}
                        </div>
                        <div className="text-[11px] text-textMutedLight truncate max-w-[160px]">
                          {lead.email}
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <a
                            href={`tel:${lead.phone}`}
                            title="Call candidate"
                            className="text-textMutedLight hover:text-primary transition"
                          >
                            <Phone className="size-3" />
                          </a>
                          <a
                            href={`https://wa.me/${cleanPhoneDigits}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Chat on WhatsApp"
                            className="text-textMutedLight hover:text-emerald-500 transition"
                          >
                            <MessageCircle className="size-3" />
                          </a>
                          <a
                            href={`mailto:${lead.email}`}
                            title="Send email"
                            className="text-textMutedLight hover:text-primary transition"
                          >
                            <Mail className="size-3" />
                          </a>
                        </div>
                      </td>

                      {/* Age & Occupation */}
                      <td className="py-3 px-4">
                        <div className="text-textDark dark:text-white">
                          {lead.age} yrs
                        </div>
                        <div className="text-[11px] text-textMutedLight">
                          {lead.occupation}
                        </div>
                      </td>

                      {/* Capital & Experience */}
                      <td className="py-3 px-4">
                        <div className="text-textDark dark:text-white font-medium">
                          {lead.tradingCapital}
                        </div>
                        <div className="text-[11px] text-textMutedLight">
                          {lead.tradingExperience}
                        </div>
                      </td>

                      {/* Source */}
                      <td className="py-3 px-4">
                        <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${sourceBadge(lead.source)}`}>
                          {lead.source || "No Source"}
                        </span>
                      </td>

                      {/* Inline Status */}
                      <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                        <select
                          value={lead.status}
                          onChange={async (e) => {
                            const newStatus = e.target.value as LeadStatus;
                            setLeads((prev) =>
                              prev.map((l) => (l._id === lead._id ? { ...l, status: newStatus } : l))
                            );
                            await fetch(`/api/admin/leads/${lead._id}`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ status: newStatus }),
                            });
                            showToast(`Status updated to ${newStatus}`, "success");
                          }}
                          className={`h-7 px-2 rounded text-[11px] font-semibold border ${statusBadge(
                            lead.status
                          )} bg-transparent outline-none cursor-pointer`}
                        >
                          {LEAD_STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st} className="bg-white dark:bg-black text-textDark dark:text-white">
                              {st.toUpperCase()}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* From Meta */}
                      <td className="py-3 px-4">
                        {lead.fromMeta ? (
                          <span
                            title={
                              lead.metaMatch?.campaignName
                                ? `Campaign: ${lead.metaMatch.campaignName}`
                                : "Matched in Meta Ads DB"
                            }
                            className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase border bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20"
                          >
                            Meta
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold uppercase border bg-gray-500/10 text-gray-500 dark:text-gray-400 border-gray-500/20">
                            No
                          </span>
                        )}
                      </td>

                      {/* Date */}
                      <td className="py-3 px-4 text-textMutedLight whitespace-nowrap">
                        {new Date(lead.createdAt).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="p-4 border-t border-dividerLight dark:border-dividerDark flex items-center justify-between text-xs text-textMutedLight">
          <div>
            Showing {(page - 1) * limit + 1}–{Math.min(page * limit, totalLeads)} of {totalLeads} leads
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded border border-dividerLight dark:border-dividerDark disabled:opacity-30"
              aria-label="Previous page"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="font-semibold text-textDark dark:text-white">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded border border-dividerLight dark:border-dividerDark disabled:opacity-30"
              aria-label="Next page"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      </Card>

      {/* Lead Detail Drawer */}
      <Drawer
        isOpen={Boolean(activeLead)}
        onClose={() => setActiveLead(null)}
        title={activeLead?.name || "Lead Details"}
        description={`Registered on ${activeLead?.createdAt ? new Date(activeLead.createdAt).toLocaleString("en-IN") : ""}`}
        footer={
          <div className="w-full flex items-center justify-between">
            <button
              type="button"
              onClick={() => activeLead && setDeleteTarget(activeLead)}
              className="text-xs font-semibold text-danger hover:underline flex items-center gap-1"
            >
              <Trash2 className="size-3.5" />
              <span>Delete Lead</span>
            </button>
            <Button size="sm" loading={savingNotes} onClick={handleSaveLeadDetails}>
              Save Notes &amp; Status
            </Button>
          </div>
        }
      >
        {activeLead && (
          <div className="space-y-6 text-xs">
            {/* Quick Actions Header */}
            <div className="flex items-center justify-between p-3 rounded-lg bg-lightBg dark:bg-black/60 border border-dividerLight dark:border-dividerDark">
              <div>
                <span className="text-textMutedLight block text-[11px]">Direct Contact</span>
                <span className="font-mono font-semibold text-textDark dark:text-white text-sm">
                  {activeLead.phone}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`https://wa.me/${activeLead.phone.replace(/\D/g, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 font-semibold flex items-center gap-1.5 hover:bg-emerald-500/20"
                >
                  <MessageCircle className="size-3.5" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href={`tel:${activeLead.phone}`}
                  className="px-3 py-1.5 rounded bg-primaryTint text-primary border border-primary/20 font-semibold flex items-center gap-1.5 hover:bg-primary/20"
                >
                  <Phone className="size-3.5" />
                  <span>Call</span>
                </a>
              </div>
            </div>

            {/* Profile Info Grid */}
            <div className="grid grid-cols-2 gap-3 p-4 rounded-lg border border-dividerLight dark:border-dividerDark">
              <div>
                <span className="text-textMutedLight text-[11px] block">Email</span>
                <span className="font-medium text-textDark dark:text-white break-all">{activeLead.email}</span>
              </div>
              <div>
                <span className="text-textMutedLight text-[11px] block">Age &amp; City</span>
                <span className="font-medium text-textDark dark:text-white">{activeLead.age} yrs · {activeLead.city}</span>
              </div>
              <div>
                <span className="text-textMutedLight text-[11px] block">Occupation</span>
                <span className="font-medium text-textDark dark:text-white">{activeLead.occupation}</span>
              </div>
              <div>
                <span className="text-textMutedLight text-[11px] block">Trading Capital</span>
                <span className="font-medium text-textDark dark:text-white">{activeLead.tradingCapital}</span>
              </div>
              <div>
                <span className="text-textMutedLight text-[11px] block">Experience</span>
                <span className="font-medium text-textDark dark:text-white">{activeLead.tradingExperience}</span>
              </div>
              <div>
                <span className="text-textMutedLight text-[11px] block">Lead Source</span>
                <span className="font-semibold text-primary uppercase">{activeLead.source || "No Source"}</span>
              </div>
            </div>

            {/* Meta Ads Origin (Cross-DB Check) */}
            <div className="p-4 rounded-lg border border-dividerLight dark:border-dividerDark space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-textDark dark:text-white">Came From Meta Ads</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                    activeLead.fromMeta
                      ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20"
                      : "bg-gray-500/10 text-gray-500 border-gray-500/20"
                  }`}
                >
                  {activeLead.fromMeta ? "Yes · Meta Lead" : "No"}
                </span>
              </div>
              {activeLead.fromMeta && activeLead.metaMatch ? (
                <div className="text-[11px] text-textMutedLight space-y-1 pt-1">
                  {activeLead.metaMatch.campaignName && (
                    <div>
                      Campaign:{" "}
                      <span className="text-textDark dark:text-white font-medium">
                        {activeLead.metaMatch.campaignName}
                      </span>
                    </div>
                  )}
                  {activeLead.metaMatch.adName && (
                    <div>
                      Ad:{" "}
                      <span className="text-textDark dark:text-white font-medium">
                        {activeLead.metaMatch.adName}
                      </span>
                    </div>
                  )}
                  {activeLead.metaMatch.leadChannel && (
                    <div>
                      Channel:{" "}
                      <span className="text-textDark dark:text-white uppercase font-semibold">
                        {activeLead.metaMatch.leadChannel}
                      </span>
                    </div>
                  )}
                  {activeLead.metaMatch.createdTime && (
                    <div>
                      Meta Created: {new Date(activeLead.metaMatch.createdTime).toLocaleString("en-IN")}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-textMutedLight">
                  {activeLead.fromMeta
                    ? "Matched against the Meta Ads leads database."
                    : "No matching record found in the Meta Ads leads database."}
                </p>
              )}
            </div>

            {/* Deduplication & Last Touch Tracking */}
            {activeLead.duplicateCount > 0 && (
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400">
                <span className="font-semibold block">Duplicate Submissions ({activeLead.duplicateCount})</span>
                <p className="text-[11px] mt-0.5">
                  Last submitted at: {activeLead.lastSubmittedAt ? new Date(activeLead.lastSubmittedAt).toLocaleString("en-IN") : "—"}
                </p>
              </div>
            )}

            {/* Attribution Details */}
            <div className="p-4 rounded-lg border border-dividerLight dark:border-dividerDark space-y-2">
              <span className="font-semibold text-textDark dark:text-white block">Ad Attribution &amp; Technical</span>
              <div className="grid grid-cols-2 gap-2 text-[11px] text-textMutedLight">
                <div>UTM Source: <span className="text-textDark dark:text-white font-mono">{activeLead.tracking?.utm_source || "—"}</span></div>
                <div>UTM Medium: <span className="text-textDark dark:text-white font-mono">{activeLead.tracking?.utm_medium || "—"}</span></div>
                <div>UTM Campaign: <span className="text-textDark dark:text-white font-mono">{activeLead.tracking?.utm_campaign || "—"}</span></div>
                <div>IP: <span className="font-mono">{activeLead.tracking?.ip || "—"}</span></div>
                <div className="col-span-2">Referrer: <span className="truncate block font-mono">{activeLead.tracking?.referrer || "Direct"}</span></div>
              </div>
            </div>

            {/* Status Selector */}
            <div>
              <label className="block text-xs font-semibold text-textDark dark:text-white mb-1.5">
                Pipeline Status
              </label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as LeadStatus)}
                className="w-full h-10 px-3 rounded-md border border-dividerLight dark:border-dividerDark bg-white dark:bg-black text-xs text-textDark dark:text-white"
              >
                {LEAD_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>{st.toUpperCase()}</option>
                ))}
              </select>
            </div>

            {/* CRM Notes */}
            <div>
              <label className="block text-xs font-semibold text-textDark dark:text-white mb-1.5">
                Internal CRM Notes
              </label>
              <textarea
                rows={4}
                placeholder="Log call updates, investor profile notes, or masterclass attendance details..."
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full p-3 rounded-md border border-dividerLight dark:border-dividerDark bg-white dark:bg-black text-xs text-textDark dark:text-white outline-none focus:border-primary"
              />
            </div>
          </div>
        )}
      </Drawer>

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Lead Record"
        description={`Are you sure you want to permanently delete ${deleteTarget?.name}? This action cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={handleDeleteLead}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Bulk Delete Modal */}
      <ConfirmDialog
        isOpen={bulkDeleteConfirmOpen}
        title="Bulk Delete Leads"
        description={`Are you sure you want to delete ${selectedIds.size} selected leads?`}
        confirmLabel="Delete All Selected"
        onConfirm={handleBulkDelete}
        onCancel={() => setBulkDeleteConfirmOpen(false)}
      />

      {/* Export Options Modal */}
      {exportModalOpen && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setExportModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-dividerLight dark:border-dividerDark bg-white dark:bg-darkCard p-6 shadow-floating text-textDark dark:text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-dividerLight dark:border-dividerDark">
              <h3 className="font-heading text-lg font-bold">Export Filtered Leads</h3>
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                className="p-1 rounded text-textMutedLight"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="py-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-2">Export Format</label>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-medium">
                    <input
                      type="radio"
                      name="exportFormat"
                      checked={exportFormat === "csv"}
                      onChange={() => setExportFormat("csv")}
                      className="accent-primary size-4"
                    />
                    <span>CSV (UTF-8 with Excel BOM)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-medium">
                    <input
                      type="radio"
                      name="exportFormat"
                      checked={exportFormat === "xlsx"}
                      onChange={() => setExportFormat("xlsx")}
                      className="accent-primary size-4"
                    />
                    <span>Excel (.xlsx)</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-2">Select Columns</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto p-2 rounded border border-dividerLight dark:border-dividerDark">
                  {Object.keys(exportColumns).map((colKey) => (
                    <label key={colKey} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={exportColumns[colKey]}
                        onChange={(e) =>
                          setExportColumns((prev) => ({ ...prev, [colKey]: e.target.checked }))
                        }
                        className="accent-primary size-3.5 rounded"
                      />
                      <span className="capitalize">{colKey.replace(/([A-Z])/g, " $1")}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-dividerLight dark:border-dividerDark">
              <Button variant="ghost" size="sm" onClick={() => setExportModalOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={triggerExport} icon={<Download className="size-3.5" />}>
                Download Export
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
