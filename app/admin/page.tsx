"use client";

import { useEffect, useState, useCallback } from "react";
import { Card } from "@/components/admin/AdminPrimitives";
import { RefreshCw } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";

interface StatsData {
  kpis: {
    totalLeadsAllTime: number;
    todayLeads: number;
    last7DaysLeads: number;
    last30DaysLeads: number;
    filteredTotal: number;
    conversionRate: number;
    fromMetaCount: number;
    fromMetaRate: number;
    totalDuplicates: number;
    avgAge: number;
    medianAge: number;
  };
  timeSeries: {
    date: string;
    online: number;
    offline: number;
    bootcamp: number;
    unknown: number;
    total: number;
  }[];
  bySource: {
    source: string;
    count: number;
    sharePct: number;
    conversionRate: number;
  }[];
  byAge: {
    bucket: string;
    count: number;
    sharePct: number;
  }[];
  byOccupation: { occupation: string; count: number }[];
  byCapital: { capital: string; count: number }[];
  byExperience: { experience: string; count: number }[];
  byCity: { city: string; count: number }[];
  statusFunnel: { status: string; count: number }[];
  crossTabs: {
    sourceXExperience: { _id: { source: string; experience: string }; count: number }[];
    sourceXCapital: { _id: { source: string; capital: string }; count: number }[];
    ageXSource: { _id: { ageBucket: string; source: string }; count: number }[];
    ageXCapital: { _id: { ageBucket: string; capital: string }; count: number }[];
    ageXExperience: { _id: { ageBucket: string; experience: string }; count: number }[];
  };
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<StatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState("30d");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [onlyFromMeta, setOnlyFromMeta] = useState(false);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      const now = new Date();
      const today = now.toISOString().slice(0, 10);

      if (dateRange === "today") {
        q.set("from", today);
        q.set("to", today);
      } else if (dateRange === "7d") {
        const past = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        q.set("from", past);
        q.set("to", today);
      } else if (dateRange === "30d") {
        const past = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        q.set("from", past);
        q.set("to", today);
      }

      if (sourceFilter !== "all") {
        q.set("source", sourceFilter);
      }
      if (onlyFromMeta) {
        q.set("fromMeta", "true");
      }

      const res = await fetch(`/api/admin/stats?${q.toString()}`);
      const json = await res.json();
      if (json.ok) {
        setData(json);
      }
    } catch (e) {
      console.error("Failed to load analytics:", e);
    } finally {
      setLoading(false);
    }
  }, [dateRange, sourceFilter, onlyFromMeta]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return (
    <div className="space-y-8">
      {/* Page Title & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-textDark dark:text-white">
            Performance Analytics
          </h1>
          <p className="mt-1 text-xs text-textMutedLight dark:text-textMutedDark">
            Live lead acquisition metrics, source breakdowns, and demographic cross-tabulations.
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <label className="h-9 px-3 rounded-md border border-dividerLight dark:border-dividerDark bg-white dark:bg-black text-xs text-textDark dark:text-white flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyFromMeta}
              onChange={(e) => setOnlyFromMeta(e.target.checked)}
              className="size-3.5 rounded accent-primary cursor-pointer"
            />
            <span>Only From Meta</span>
          </label>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="h-9 px-3 rounded-md border border-dividerLight dark:border-dividerDark bg-white dark:bg-black text-xs text-textDark dark:text-white"
          >
            <option value="all">All Sources</option>
            <option value="Online">Online</option>
            <option value="Offline">Offline</option>
            <option value="No Source">No Source</option>
          </select>

          <div className="flex items-center gap-1 rounded-md border border-dividerLight dark:border-dividerDark bg-white dark:bg-black p-1">
            {[
              { id: "all", label: "All" },
              { id: "today", label: "Today" },
              { id: "7d", label: "7D" },
              { id: "30d", label: "30D" },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setDateRange(p.id)}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition ${
                  dateRange === p.id
                    ? "bg-primary text-white"
                    : "text-textMutedLight dark:text-textMutedDark hover:bg-lightBg dark:hover:bg-darkCard"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={fetchStats}
            className="p-2 rounded-md border border-dividerLight dark:border-dividerDark text-textMutedLight hover:bg-lightBg dark:hover:bg-black"
            title="Refresh statistics"
          >
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* 6 Key KPI Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <Card className="p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-textMutedLight">Total Leads</span>
          <div className="mt-2 text-2xl font-bold text-textDark dark:text-white">
            {loading ? "..." : (data?.kpis.totalLeadsAllTime ?? 0).toLocaleString()}
          </div>
          <span className="mt-1 block text-[10px] text-textMutedLight">All-time total</span>
        </Card>

        <Card className="p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-textMutedLight">Today&apos;s Leads</span>
          <div className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {loading ? "..." : (data?.kpis.todayLeads ?? 0).toLocaleString()}
          </div>
          <span className="mt-1 block text-[10px] text-textMutedLight">Last 24 hours</span>
        </Card>

        <Card className="p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-textMutedLight">Last 7 Days</span>
          <div className="mt-2 text-2xl font-bold text-primary">
            {loading ? "..." : (data?.kpis.last7DaysLeads ?? 0).toLocaleString()}
          </div>
          <span className="mt-1 block text-[10px] text-textMutedLight">Weekly volume</span>
        </Card>

        <Card className="p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-textMutedLight">Conversion Rate</span>
          <div className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {loading ? "..." : `${data?.kpis.conversionRate ?? 0}%`}
          </div>
          <span className="mt-1 block text-[10px] text-textMutedLight">Converted / Total</span>
        </Card>

        <Card className="p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-textMutedLight">From Meta Leads</span>
          <div className="mt-2 text-2xl font-bold text-primary">
            {loading ? "..." : (data?.kpis.fromMetaCount ?? 0).toLocaleString()}
          </div>
          <span className="mt-1 block text-[10px] text-textMutedLight">
            {loading ? "Checking Meta DB..." : `${data?.kpis.fromMetaRate ?? 0}% matched in Meta DB`}
          </span>
        </Card>

        <Card className="p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-textMutedLight">Median / Avg Age</span>
          <div className="mt-2 text-2xl font-bold text-textDark dark:text-white">
            {loading ? "..." : `${data?.kpis.medianAge ?? 0} / ${data?.kpis.avgAge ?? 0}`}
          </div>
          <span className="mt-1 block text-[10px] text-textMutedLight">Investor demographic</span>
        </Card>
      </div>

      {/* Leads Over Time Chart (Grouped by Source) */}
      <Card className="p-6">
        <div className="flex items-center justify-between pb-4 border-b border-dividerLight dark:border-dividerDark">
          <div>
            <h3 className="font-heading text-base font-bold text-textDark dark:text-white">
              Acquisition Trend by Source
            </h3>
            <p className="text-xs text-textMutedLight dark:text-textMutedDark">
              Daily volume split across ?online, ?offline, ?bootcamp
            </p>
          </div>
        </div>

        <div className="mt-6 h-72 w-full">
          {!data?.timeSeries || data.timeSeries.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-textMutedLight">
              No trend data available for this range.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.timeSeries} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0A0A0A",
                    borderColor: "#262626",
                    borderRadius: "8px",
                    color: "#fff",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "10px" }} />
                <Bar dataKey="Online" name="Online" fill="#2350E0" stackId="a" />
                <Bar dataKey="Offline" name="Offline" fill="#9333EA" stackId="a" />
                <Bar dataKey="No Source" name="No Source" fill="#6B7280" stackId="a" />
                <Bar dataKey="Other" name="Other" fill="#16A34A" stackId="a" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      {/* Source Breakdown & Age Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* By Source Card */}
        <div className="lg:col-span-5">
          <Card className="p-6 h-full">
            <h3 className="font-heading text-base font-bold text-textDark dark:text-white">
              Lead Source Performance
            </h3>
            <p className="text-xs text-textMutedLight dark:text-textMutedDark mt-0.5">
              Traffic distribution from URL entry links
            </p>

            <div className="mt-6 space-y-4">
              {(data?.bySource || []).map((s) => (
                <div key={s.source} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold uppercase text-textDark dark:text-white">
                      {s.source}
                    </span>
                    <span className="text-textMutedLight font-medium">
                      {s.count} leads ({s.sharePct}%) · {s.conversionRate}% conv.
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-dividerLight dark:bg-dividerDark">
                    <div
                      style={{ width: `${Math.min(100, s.sharePct)}%` }}
                      className={`h-full rounded-full ${
                        s.source.toLowerCase() === "online"
                          ? "bg-primary"
                          : s.source.toLowerCase() === "offline"
                          ? "bg-purple-600"
                          : s.source.toLowerCase() === "bootcamp"
                          ? "bg-emerald-600"
                          : "bg-gray-500"
                      }`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* By Age Distribution Card */}
        <div className="lg:col-span-7">
          <Card className="p-6 h-full">
            <h3 className="font-heading text-base font-bold text-textDark dark:text-white">
              Age Demographic Distribution
            </h3>
            <p className="text-xs text-textMutedLight dark:text-textMutedDark mt-0.5">
              Breakdown across fixed age brackets (16 to 80)
            </p>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3">
              {(data?.byAge || []).map((b) => (
                <div
                  key={b.bucket}
                  className="rounded-lg border border-dividerLight dark:border-dividerDark p-3.5 bg-lightBg/50 dark:bg-black/40 text-center"
                >
                  <span className="text-xs font-semibold text-textMutedLight">{b.bucket} yrs</span>
                  <div className="mt-1 font-heading text-xl font-bold text-textDark dark:text-white">
                    {b.count}
                  </div>
                  <span className="text-[10px] text-textMutedLight">{b.sharePct}% share</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* Breakdowns: Occupation, Capital, Experience, Top Cities */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* By Occupation */}
        <Card className="p-5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-textMutedLight">Occupation</h4>
          <div className="mt-4 space-y-2.5">
            {(data?.byOccupation || []).map((o) => (
              <div key={o.occupation} className="flex items-center justify-between text-xs">
                <span className="text-textDark dark:text-white">{o.occupation}</span>
                <span className="font-semibold text-primary">{o.count}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* By Capital */}
        <Card className="p-5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-textMutedLight">Trading Capital</h4>
          <div className="mt-4 space-y-2.5">
            {(data?.byCapital || []).map((c) => (
              <div key={c.capital} className="flex items-center justify-between text-xs">
                <span className="text-textDark dark:text-white truncate max-w-[140px]">{c.capital}</span>
                <span className="font-semibold text-primary">{c.count}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* By Experience */}
        <Card className="p-5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-textMutedLight">Experience</h4>
          <div className="mt-4 space-y-2.5">
            {(data?.byExperience || []).map((e) => (
              <div key={e.experience} className="flex items-center justify-between text-xs">
                <span className="text-textDark dark:text-white">{e.experience}</span>
                <span className="font-semibold text-primary">{e.count}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Top Cities */}
        <Card className="p-5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-textMutedLight">Top Cities</h4>
          <div className="mt-4 space-y-2.5">
            {(data?.byCity || []).slice(0, 6).map((ci) => (
              <div key={ci.city} className="flex items-center justify-between text-xs">
                <span className="text-textDark dark:text-white capitalize">{ci.city}</span>
                <span className="font-semibold text-primary">{ci.count}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Cross-Tabulation Matrix: Source × Experience & Source × Capital */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Source × Experience Matrix */}
        <Card className="p-6">
          <h3 className="font-heading text-base font-bold text-textDark dark:text-white">
            Source × Experience Cross-Tab
          </h3>
          <p className="text-xs text-textMutedLight dark:text-textMutedDark mt-0.5">
            Lead count by entry link versus reported trading experience
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-dividerLight dark:border-dividerDark text-textMutedLight">
                  <th className="py-2 px-3">Source</th>
                  <th className="py-2 px-3">Beginner</th>
                  <th className="py-2 px-3">Intermediate</th>
                  <th className="py-2 px-3">Above Inter.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dividerLight dark:divide-dividerDark">
                {(data?.bySource && data.bySource.length > 0
                  ? data.bySource.map((s) => s.source)
                  : ["Online", "Offline", "No Source"]
                ).map((src) => {
                  const getCount = (exp: string) => {
                    const found = data?.crossTabs?.sourceXExperience?.find(
                      (item) => item._id.source === src && item._id.experience === exp
                    );
                    return found?.count || 0;
                  };

                  return (
                    <tr key={src} className="hover:bg-lightBg dark:hover:bg-black/40">
                      <td className="py-2.5 px-3 font-semibold uppercase">{src}</td>
                      <td className="py-2.5 px-3 font-mono">{getCount("Beginner")}</td>
                      <td className="py-2.5 px-3 font-mono">{getCount("Intermediate")}</td>
                      <td className="py-2.5 px-3 font-mono">{getCount("Above intermediate")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Source × Capital Matrix */}
        <Card className="p-6">
          <h3 className="font-heading text-base font-bold text-textDark dark:text-white">
            Source × Capital Cross-Tab
          </h3>
          <p className="text-xs text-textMutedLight dark:text-textMutedDark mt-0.5">
            Lead count by entry link versus declared capital range
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-dividerLight dark:border-dividerDark text-textMutedLight">
                  <th className="py-2 px-3">Source</th>
                  <th className="py-2 px-3">&lt; ₹10k</th>
                  <th className="py-2 px-3">₹10k–50k</th>
                  <th className="py-2 px-3">₹50k–2L</th>
                  <th className="py-2 px-3">₹2L–10L</th>
                  <th className="py-2 px-3">&gt; ₹10L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dividerLight dark:divide-dividerDark">
                {(data?.bySource && data.bySource.length > 0
                  ? data.bySource.map((s) => s.source)
                  : ["Online", "Offline", "No Source"]
                ).map((src) => {
                  const getCount = (cap: string) => {
                    const found = data?.crossTabs?.sourceXCapital?.find(
                      (item) => item._id.source === src && item._id.capital === cap
                    );
                    return found?.count || 0;
                  };

                  return (
                    <tr key={src} className="hover:bg-lightBg dark:hover:bg-black/40">
                      <td className="py-2.5 px-3 font-semibold uppercase">{src}</td>
                      <td className="py-2.5 px-3 font-mono">{getCount("Below ₹10,000")}</td>
                      <td className="py-2.5 px-3 font-mono">{getCount("₹10,000 to ₹50,000")}</td>
                      <td className="py-2.5 px-3 font-mono">{getCount("₹50,000 to ₹2,00,000")}</td>
                      <td className="py-2.5 px-3 font-mono">{getCount("₹2,00,000 to ₹10,00,000")}</td>
                      <td className="py-2.5 px-3 font-mono">{getCount("Above ₹10,00,000")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
