import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { enforceAnalyticsRegionScope } from "@/lib/permissions";
import { handleApiError } from "@/lib/api-response";
import {
  getAnalyticsExportRows,
  type AnalyticsFilter,
} from "@/db/queries/analytics";

export const dynamic = "force-dynamic";

function csvCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  let str = String(val);
  // Cegah CSV Formula Injection (Excel / LibreOffice / Google Sheets)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const sp = req.nextUrl.searchParams;
    const ipmiMinRaw = sp.get("ipmiMin");
    const ipmiMaxRaw = sp.get("ipmiMax");

    const scopedRegion = enforceAnalyticsRegionScope(user, {
      prov: sp.get("prov") || undefined,
      kab: sp.get("kab") || undefined,
      kec: sp.get("kec") || undefined,
    });

    const filter: AnalyticsFilter = {
      type: sp.get("type") || "all",
      prov: scopedRegion.prov,
      kab: scopedRegion.kab,
      kec: scopedRegion.kec,
      status: sp.get("status") || undefined,
      q: sp.get("q") || undefined,
      level: sp.get("level") || undefined,
      ipmiMin:
        ipmiMinRaw !== null && ipmiMinRaw !== "" && Number.isFinite(Number(ipmiMinRaw))
          ? Number(ipmiMinRaw)
          : undefined,
      ipmiMax:
        ipmiMaxRaw !== null && ipmiMaxRaw !== "" && Number.isFinite(Number(ipmiMaxRaw))
          ? Number(ipmiMaxRaw)
          : undefined,
    };

    const rows = await getAnalyticsExportRows(filter);

    const headers = [
      "ID",
      "Nama",
      "Segmen",
      "Status",
      "Provinsi",
      "Wilayah",
      "Kode Wilayah",
      "Alamat",
      "Latitude",
      "Longitude",
      "Level Masjid",
      "Skor IPMI Total",
      "IPMI Kelembagaan",
      "IPMI SDM",
      "IPMI Dakwah",
      "IPMI Jamaah",
      "IPMI Sosial",
      "IPMI Ekonomi",
      "IPMI Aset",
      "IPMI Digitalisasi",
    ];

    const lines = [headers.map(csvCell).join(",")];
    for (const r of rows) {
      lines.push(
        [
          r.id,
          r.name,
          r.type,
          r.status,
          r.prov_name ?? "",
          r.region_name ?? "",
          r.region_code,
          r.address ?? "",
          r.lat ?? "",
          r.lng ?? "",
          r.level_masjid ?? "",
          r.skor_ipmi_total ?? "",
          r.ipmi_kelembagaan ?? "",
          r.ipmi_sdm ?? "",
          r.ipmi_dakwah ?? "",
          r.ipmi_jamaah ?? "",
          r.ipmi_sosial ?? "",
          r.ipmi_ekonomi ?? "",
          r.ipmi_aset ?? "",
          r.ipmi_digitalisasi ?? "",
        ]
          .map(csvCell)
          .join(",")
      );
    }

    const csv = "\uFEFF" + lines.join("\r\n");
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `jejakcahaya-analitik-${filter.type || "all"}-${stamp}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("api/analytics/export GET error:", err);
    return handleApiError(err, "Gagal mengekspor data analitik.");
  }
}
