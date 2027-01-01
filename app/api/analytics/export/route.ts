import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getCurrentUser } from "@/lib/auth";
import { enforceAnalyticsRegionScope } from "@/lib/permissions";
import { handleApiError } from "@/lib/api-response";
import {
  getAnalyticsExportRows,
  type AnalyticsFilter,
} from "@/db/queries/analytics";

export const dynamic = "force-dynamic";

function safeExcelCell(val: unknown): string | number {
  if (val === null || val === undefined) return "";
  if (typeof val === "number") return Number.isFinite(val) ? val : "";
  const str = String(val);
  // Cegah Excel Formula Injection
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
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
      "Telepon Lokasi",
      "Nama Pengurus / Ketua DKM",
      "Nomor Kontak / WA DKM",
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

    const sheetData: Array<Array<string | number>> = [headers];
    for (const r of rows) {
      sheetData.push([
        safeExcelCell(r.id),
        safeExcelCell(r.name),
        safeExcelCell(r.type),
        safeExcelCell(r.status),
        safeExcelCell(r.prov_name ?? ""),
        safeExcelCell(r.region_name ?? ""),
        safeExcelCell(r.region_code),
        safeExcelCell(r.address ?? ""),
        safeExcelCell(r.phone ?? ""),
        safeExcelCell(r.nama_kontak_dkm ?? ""),
        safeExcelCell(r.nomor_kontak_dkm ?? ""),
        safeExcelCell(r.lat ?? ""),
        safeExcelCell(r.lng ?? ""),
        safeExcelCell(r.level_masjid ?? ""),
        safeExcelCell(r.skor_ipmi_total ?? ""),
        safeExcelCell(r.ipmi_kelembagaan ?? ""),
        safeExcelCell(r.ipmi_sdm ?? ""),
        safeExcelCell(r.ipmi_dakwah ?? ""),
        safeExcelCell(r.ipmi_jamaah ?? ""),
        safeExcelCell(r.ipmi_sosial ?? ""),
        safeExcelCell(r.ipmi_ekonomi ?? ""),
        safeExcelCell(r.ipmi_aset ?? ""),
        safeExcelCell(r.ipmi_digitalisasi ?? ""),
      ]);
    }

    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    ws["!cols"] = [
      { wch: 10 },
      { wch: 32 },
      { wch: 12 },
      { wch: 12 },
      { wch: 22 },
      { wch: 24 },
      { wch: 14 },
      { wch: 36 },
      { wch: 18 },
      { wch: 26 },
      { wch: 20 },
      { wch: 12 },
      { wch: 12 },
      { wch: 16 },
      { wch: 15 },
      { wch: 16 },
      { wch: 12 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 12 },
      { wch: 16 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Data Tabular");
    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `jejakcahaya-data-${filter.type || "all"}-${stamp}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("api/analytics/export GET error:", err);
    return handleApiError(err, "Gagal mengekspor data Excel.");
  }
}
