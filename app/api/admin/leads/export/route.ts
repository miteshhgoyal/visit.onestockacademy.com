import ExcelJS from "exceljs";
import { isValidObjectId } from "mongoose";
import { dbConnect } from "@/lib/db";
import { Lead, type ILead } from "@/lib/models/Lead";
import { requireAdmin } from "@/lib/admin-auth";
import { buildLeadFilterQuery, type LeadFilterParams } from "@/lib/lead-query";
import { getMetaLeadLookup } from "@/lib/meta-leads";
import { fail } from "@/lib/http";

function formatIstDate(date?: Date | null): string {
  if (!date) return "";
  const d = new Date(date.getTime() + (5 * 60 + 30) * 60 * 1000);
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const year = d.getUTCFullYear();
  const hours = String(d.getUTCHours()).padStart(2, "0");
  const minutes = String(d.getUTCMinutes()).padStart(2, "0");
  return `${day}-${month}-${year} ${hours}:${minutes}`;
}

function sanitizeCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  let str = String(val);
  // CSV Injection prevention
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return str;
}

function escapeCsvCell(val: unknown): string {
  const str = sanitizeCell(val).replace(/"/g, '""');
  return `"${str}"`;
}

type ExportLeadRow = ILead & {
  fromMeta: boolean;
  metaCampaign?: string | null;
};

const ALL_COLUMNS: { key: string; label: string; getValue: (lead: ExportLeadRow) => string | number }[] = [
  { key: "createdAt", label: "Date (IST)", getValue: (l) => formatIstDate(l.createdAt) },
  { key: "name", label: "Name", getValue: (l) => l.name },
  { key: "phone", label: "Phone", getValue: (l) => l.phone },
  { key: "email", label: "Email", getValue: (l) => l.email },
  { key: "age", label: "Age", getValue: (l) => l.age },
  { key: "city", label: "City", getValue: (l) => l.city },
  { key: "occupation", label: "Occupation", getValue: (l) => l.occupation },
  { key: "tradingCapital", label: "Trading Capital", getValue: (l) => l.tradingCapital },
  { key: "tradingExperience", label: "Trading Experience", getValue: (l) => l.tradingExperience },
  {
    key: "source",
    label: "Source",
    getValue: (l) => {
      const src = l.source ? String(l.source).trim() : "";
      if (!src || src.toLowerCase() === "unknown") return "";
      if (src.toLowerCase() === "online") return "Online";
      if (src.toLowerCase() === "offline") return "Offline";
      return src;
    },
  },
  { key: "fromMeta", label: "From Meta", getValue: (l) => (l.fromMeta ? "Yes" : "No") },
  { key: "metaCampaign", label: "Meta Campaign", getValue: (l) => l.metaCampaign || "" },
  { key: "status", label: "Status", getValue: (l) => l.status },
  { key: "duplicateCount", label: "Duplicates", getValue: (l) => l.duplicateCount ?? 0 },
  { key: "utm_source", label: "UTM Source", getValue: (l) => l.tracking?.utm_source || "" },
  { key: "utm_medium", label: "UTM Medium", getValue: (l) => l.tracking?.utm_medium || "" },
  { key: "utm_campaign", label: "UTM Campaign", getValue: (l) => l.tracking?.utm_campaign || "" },
  { key: "referrer", label: "Referrer", getValue: (l) => l.tracking?.referrer || "" },
  { key: "notes", label: "Notes", getValue: (l) => l.notes || "" },
];

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const { searchParams } = new URL(req.url);

    const format = (searchParams.get("format") || "csv").toLowerCase();
    const selectedColumns = searchParams.getAll("columns").length
      ? searchParams.getAll("columns")
      : ALL_COLUMNS.map((c) => c.key);

    const activeCols = ALL_COLUMNS.filter((c) => selectedColumns.includes(c.key));
    const columnsToRender = activeCols.length > 0 ? activeCols : ALL_COLUMNS;

    const onlyFromMeta =
      searchParams.get("fromMeta") === "true" || searchParams.get("fromMeta") === "1";

    const filterParams: LeadFilterParams = {
      q: searchParams.get("q") || undefined,
      source: searchParams.getAll("source").length ? searchParams.getAll("source") : searchParams.get("source") || undefined,
      status: searchParams.getAll("status").length ? searchParams.getAll("status") : searchParams.get("status") || undefined,
      occupation: searchParams.getAll("occupation").length ? searchParams.getAll("occupation") : searchParams.get("occupation") || undefined,
      tradingCapital: searchParams.getAll("tradingCapital").length ? searchParams.getAll("tradingCapital") : searchParams.get("tradingCapital") || undefined,
      tradingExperience: searchParams.getAll("tradingExperience").length ? searchParams.getAll("tradingExperience") : searchParams.get("tradingExperience") || undefined,
      ageMin: searchParams.get("ageMin") || undefined,
      ageMax: searchParams.get("ageMax") || undefined,
      city: searchParams.get("city") || undefined,
      from: searchParams.get("from") || undefined,
      to: searchParams.get("to") || undefined,
    };

    await dbConnect();
    const query = buildLeadFilterQuery(filterParams);

    const idsParam = searchParams.get("ids");
    if (idsParam) {
      const ids = idsParam.split(",").filter((id) => isValidObjectId(id.trim()));
      if (ids.length > 0) {
        query._id = { $in: ids };
      }
    }

    const [rawLeads, metaLookup] = await Promise.all([
      Lead.find(query).sort({ createdAt: -1 }).lean<ILead[]>(),
      getMetaLeadLookup(),
    ]);

    const enriched: ExportLeadRow[] = rawLeads
      .map((l) => {
        const liveMatch = metaLookup.match(l.phone, l.email);
        const isFromMeta = Boolean(l.fromMeta) || Boolean(liveMatch);
        return {
          ...l,
          fromMeta: isFromMeta,
          metaCampaign: liveMatch?.campaignName ?? l.metaMatch?.campaignName ?? null,
        };
      })
      .filter((l) => (!onlyFromMeta ? true : l.fromMeta));

    const todayStr = new Date().toISOString().slice(0, 10);
    const sourceSuffix = typeof filterParams.source === "string" ? filterParams.source : "all";

    if (format === "xlsx") {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "One Stock Academy";
      workbook.created = new Date();

      const worksheet = workbook.addWorksheet("Leads", {
        views: [{ state: "frozen", ySplit: 1 }],
      });

      worksheet.columns = columnsToRender.map((col) => ({
        header: col.label,
        key: col.key,
        width: Math.max(16, col.label.length + 4),
      }));

      worksheet.getRow(1).font = { bold: true };
      worksheet.getRow(1).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFF0F4FF" },
      };

      for (const lead of enriched) {
        const rowData: Record<string, any> = {};
        for (const col of columnsToRender) {
          const rawVal = col.getValue(lead);
          rowData[col.key] = sanitizeCell(rawVal);
        }
        worksheet.addRow(rowData);
      }

      const buffer = await workbook.xlsx.writeBuffer();
      const filename = `onestock-leads_${todayStr}_${sourceSuffix}.xlsx`;

      return new Response(buffer, {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    }

    // Default: CSV with UTF-8 BOM
    const headers = columnsToRender.map((c) => escapeCsvCell(c.label)).join(",");
    const rows = enriched.map((lead) =>
      columnsToRender.map((c) => escapeCsvCell(c.getValue(lead))).join(",")
    );

    const csvContent = "\uFEFF" + headers + "\n" + rows.join("\n");
    const filename = `onestock-leads_${todayStr}_${sourceSuffix}.csv`;

    return new Response(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error: any) {
    if (error?.status === 401) return fail(401, "unauthorized");
    console.error("[leads export] Error:", error);
    return fail(500, "failed_to_export_leads");
  }
}
