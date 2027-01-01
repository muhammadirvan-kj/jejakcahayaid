import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getCurrentUser } from "@/lib/auth";
import { enforceAnalyticsRegionScope } from "@/lib/permissions";
import { handleApiError } from "@/lib/api-response";
import { exportCollaborations } from "@/db/queries/collaborations";
import { resolveCollabScope } from "../route";

export const dynamic = "force-dynamic";

function safeExcelCell(val: unknown): string | number {
  if (val === null || val === undefined) return "";
  if (typeof val === "number") return Number.isFinite(val) ? val : "";
  const str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) return `'${str}`;
  return str;
}

const LEVEL_LABEL: Record<string, string> = {
  nasional: "Nasional",
  provinsi: "Provinsi",
  kabkota: "Kota/Kabupaten",
};

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const sp = req.nextUrl.searchParams;

    const scope = resolveCollabScope(user);
    const scoped = enforceAnalyticsRegionScope(user, {
      prov: sp.get("prov_code") || undefined,
      kab: sp.get("kab_code") || undefined,
    });

    const rows = await exportCollaborations({
      q: sp.get("q") || undefined,
      category: sp.get("category") || undefined,
      level: sp.get("level") || undefined,
      provCode: scoped.prov ?? "",
      kabCode: scoped.kab ?? "",
      scopeRole: scope.scopeRole,
      scopeRegionCode: scope.scopeRegionCode,
    });

    const headers = [
      "ID",
      "Nama Lembaga",
      "Jenis",
      "Level",
      "Provinsi",
      "Kota/Kabupaten",
      "Kode Wilayah",
      "Nama Kontak",
      "Nomor Kontak",
      "Keterangan",
      "Terakhir Diperbarui",
    ];

    const sheetData: Array<Array<string | number>> = [headers];
    for (const r of rows) {
      sheetData.push([
        safeExcelCell(r.id),
        safeExcelCell(r.institution_name),
        safeExcelCell(r.category),
        safeExcelCell(LEVEL_LABEL[r.level] ?? r.level),
        safeExcelCell(r.prov_name ?? (r.level === "nasional" ? "Nasional" : "")),
        safeExcelCell(r.kab_name ?? ""),
        safeExcelCell(r.region_code ?? ""),
        safeExcelCell(r.contact_name),
        safeExcelCell(r.contact_phone ?? ""),
        safeExcelCell(r.notes ?? ""),
        safeExcelCell(r.updated_at),
      ]);
    }

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    ws["!cols"] = [
      { wch: 8 },
      { wch: 32 },
      { wch: 10 },
      { wch: 16 },
      { wch: 24 },
      { wch: 26 },
      { wch: 14 },
      { wch: 24 },
      { wch: 18 },
      { wch: 36 },
      { wch: 22 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, "Data Kolaborasi");

    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename = `data-kolaborasi-jejakcahaya-${dateStr}.xlsx`;

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("api/collaborations/export GET error:", err);
    return handleApiError(err, "Gagal mengekspor data kolaborasi.");
  }
}
