import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import {
  logMcpAudit,
  verifyMcpApiKey,
  type McpApiKeyRecord,
} from "@/db/queries/mcp";
import { getLocationDetail } from "@/db/queries/locations";
import { listCollaborations } from "@/db/queries/collaborations";

export const dynamic = "force-dynamic";

const PROTOCOL_VERSION = "2025-03-26";
const SERVER_INFO = {
  name: "jejakcahaya-mcp",
  version: "1.1.0",
};

const MARKED_SQL_EXPR = `EXISTS (
  SELECT 1 FROM location_field_values lfv_m
  JOIN field_definitions fd_m ON fd_m.id = lfv_m.field_id
  WHERE lfv_m.location_id = l.id
    AND (
      (l.type = 'mosque' AND fd_m.key IN ('level_masjid', 'skor_ipmi_total', 'ipmi_checklist')
        AND (lfv_m.value_text IS NOT NULL OR lfv_m.value_number IS NOT NULL OR lfv_m.value_json IS NOT NULL))
      OR (l.type <> 'mosque'
        AND (lfv_m.value_text IS NOT NULL OR lfv_m.value_number IS NOT NULL OR lfv_m.value_boolean IS NOT NULL OR lfv_m.value_json IS NOT NULL OR lfv_m.value_date IS NOT NULL))
    )
)`;

interface McpToolDef {
  name: string;
  description: string;
  requiredScope: string;
  inputSchema: Record<string, unknown>;
}

const MCP_TOOLS: McpToolDef[] = [
  {
    name: "list_regions",
    description:
      "Daftar kode wilayah Kemendagri (level 1 = Provinsi, level 2 = Kab/Kota, level 3 = Kecamatan, level 4 = Desa/Kelurahan). Gunakan untuk mendapatkan region_code sebelum memfilter lokasi atau statistik.",
    requiredScope: "locations:read",
    inputSchema: {
      type: "object",
      properties: {
        level: {
          type: "integer",
          enum: [1, 2, 3, 4],
          description: "Level wilayah: 1 (Provinsi), 2 (Kab/Kota), 3 (Kecamatan), 4 (Desa/Kelurahan).",
        },
        parent_code: {
          type: "string",
          description: "Kode induk wilayah, misal '32' untuk Kab/Kota di Jawa Barat.",
        },
        q: {
          type: "string",
          description: "Cari nama wilayah (opsional).",
        },
        limit: {
          type: "integer",
          default: 50,
          maximum: 100,
        },
      },
    },
  },
  {
    name: "get_region_stats",
    description:
      "Ringkasan statistik data lokasi Jejak Cahaya (total, sudah termarking, belum termarking, koordinat akurat) secara nasional atau per wilayah/segmen.",
    requiredScope: "stats:read",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          enum: ["all", "mosque", "school", "pesantren", "university", "business", "ngo"],
          default: "mosque",
          description: "Segmen lokasi (default: mosque).",
        },
        region_code: {
          type: "string",
          description: "Filter kode wilayah (mis. '32' untuk Jabar, '32.73' untuk Kota Bandung).",
        },
      },
    },
  },
  {
    name: "search_locations",
    description:
      "Cari daftar lokasi (masjid, sekolah, pesantren, kampus, bisnis, ngo) berdasarkan kata kunci, segmen, wilayah, dan status marking.",
    requiredScope: "locations:read",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          enum: ["mosque", "school", "pesantren", "university", "business", "ngo"],
          default: "mosque",
        },
        q: {
          type: "string",
          description: "Kata kunci nama atau alamat lokasi.",
        },
        region_code: {
          type: "string",
          description: "Prefix kode wilayah Kemendagri (mis. '32' atau '32.73').",
        },
        marked: {
          type: "string",
          enum: ["all", "marked", "unmarked"],
          default: "all",
        },
        has_contact: {
          type: "string",
          enum: ["all", "yes", "no"],
          default: "all",
          description: "Filter ketersediaan kontak (phone / nama_kontak_dkm / nomor_kontak_dkm).",
        },
        limit: {
          type: "integer",
          default: 20,
          maximum: 50,
        },
        offset: {
          type: "integer",
          default: 0,
        },
      },
    },
  },
  {
    name: "get_location_detail",
    description:
      "Ambil profil lengkap 1 lokasi berdasarkan ID termasuk atribut dinamis, level masjid, dan skor IPMI.",
    requiredScope: "locations:read",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: {
          type: "string",
          description: "ID lokasi (angka dalam string).",
        },
      },
    },
  },
  {
    name: "list_collaborations",
    description:
      "Daftar data kolaborasi lembaga mitra (jenis KO / WA / MA) berjenjang Nasional, Provinsi, dan Kota/Kabupaten.",
    requiredScope: "collaborations:read",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Kata kunci nama lembaga atau keterangan." },
        category: { type: "string", enum: ["KO", "WA", "MA"] },
        level: { type: "string", enum: ["nasional", "provinsi", "kabkota"] },
        region_code: { type: "string", description: "Kode provinsi atau kab/kota." },
        limit: { type: "integer", default: 20, maximum: 50 },
        offset: { type: "integer", default: 0 },
      },
    },
  },
];

function extractBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const xKey = req.headers.get("x-api-key");
  return xKey ? xKey.trim() : null;
}

function resolveEffectiveRegion(partner: McpApiKeyRecord, requested?: string): string | undefined {
  const req = requested?.trim() || "";
  if (!partner.region_scope) return req || undefined;
  if (!req) return partner.region_scope;
  if (req.startsWith(partner.region_scope)) return req;
  return partner.region_scope;
}

function maskPhone(phone: string | null | undefined, includePii: boolean): string | null {
  if (!phone) return null;
  if (includePii) return phone;
  if (phone.length <= 4) return "****";
  return `${phone.slice(0, 4)}****${phone.slice(-2)}`;
}

async function executeMcpTool(
  partner: McpApiKeyRecord,
  toolName: string,
  args: Record<string, unknown>
) {
  const toolDef = MCP_TOOLS.find((t) => t.name === toolName);
  if (!toolDef) {
    throw new Error(`Tool '${toolName}' tidak ditemukan.`);
  }
  if (!partner.scopes.includes(toolDef.requiredScope)) {
    throw new Error(
      `Akses ditolak: partner '${partner.partner_name}' tidak memiliki scope '${toolDef.requiredScope}'.`
    );
  }

  if (toolName === "list_regions") {
    const level = typeof args.level === "number" ? args.level : undefined;
    const parentCode = typeof args.parent_code === "string" ? args.parent_code.trim() : "";
    const q = typeof args.q === "string" ? args.q.trim() : "";
    const limit = Math.min(Math.max(Number(args.limit) || 50, 1), 100);

    const conds: string[] = [];
    const params: unknown[] = [];
    if (level) {
      params.push(level);
      conds.push(`level = $${params.length}`);
    }
    if (parentCode) {
      params.push(parentCode);
      conds.push(`parent_code = $${params.length}`);
    }
    if (partner.region_scope) {
      params.push(`${partner.region_scope}%`);
      conds.push(`code LIKE $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      conds.push(`name ILIKE $${params.length}`);
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
    params.push(limit);
    const { rows } = await query(
      `SELECT code, name, level, parent_code
       FROM regions
       ${whereSql}
       ORDER BY code ASC
       LIMIT $${params.length}`,
      params
    );
    return { count: rows.length, regions: rows };
  }

  if (toolName === "get_region_stats") {
    const type = typeof args.type === "string" ? args.type : "mosque";
    const region = resolveEffectiveRegion(
      partner,
      typeof args.region_code === "string" ? args.region_code : undefined
    );

    const conds: string[] = [];
    const params: unknown[] = [];
    if (type !== "all") {
      params.push(type);
      conds.push(`l.type = $${params.length}`);
    }
    if (region) {
      params.push(`${region}%`);
      conds.push(`l.region_code LIKE $${params.length}`);
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
    const { rows } = await query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE l.lat IS NOT NULL AND l.lng IS NOT NULL)::int AS with_coordinates,
         COUNT(*) FILTER (WHERE ${MARKED_SQL_EXPR})::int AS marked
       FROM locations l
       ${whereSql}`,
      params
    );
    const s = rows[0] ?? { total: 0, with_coordinates: 0, marked: 0 };
    return {
      type,
      region_code: region ?? "ALL",
      ...s,
      unmarked: Math.max(0, Number(s.total) - Number(s.marked)),
    };
  }

  if (toolName === "search_locations") {
    const type = typeof args.type === "string" ? args.type : "mosque";
    const q = typeof args.q === "string" ? args.q.trim() : "";
    const marked = typeof args.marked === "string" ? args.marked : "all";
    const hasContact = typeof args.has_contact === "string" ? args.has_contact : "all";
    const region = resolveEffectiveRegion(
      partner,
      typeof args.region_code === "string" ? args.region_code : undefined
    );
    const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 50);
    const offset = Math.max(Number(args.offset) || 0, 0);

    const conds: string[] = [`l.type = $1`];
    const params: unknown[] = [type];
    if (region) {
      params.push(`${region}%`);
      conds.push(`l.region_code LIKE $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      conds.push(`(l.name ILIKE $${params.length} OR l.address ILIKE $${params.length})`);
    }
    if (marked === "marked") {
      conds.push(MARKED_SQL_EXPR);
    } else if (marked === "unmarked") {
      conds.push(`NOT (${MARKED_SQL_EXPR})`);
    }
    const contactExpr = `(
      (l.phone IS NOT NULL AND BTRIM(l.phone) <> '')
      OR EXISTS (
        SELECT 1 FROM location_field_values lfv_c
        JOIN field_definitions fd_c ON fd_c.id = lfv_c.field_id
        WHERE lfv_c.location_id = l.id
          AND fd_c.key IN ('nama_kontak_dkm', 'nomor_kontak_dkm')
          AND lfv_c.value_text IS NOT NULL AND BTRIM(lfv_c.value_text) <> ''
      )
    )`;
    if (hasContact === "yes") {
      conds.push(contactExpr);
    } else if (hasContact === "no") {
      conds.push(`NOT ${contactExpr}`);
    }

    const whereSql = conds.join(" AND ");
    const [countRes, rowsRes] = await Promise.all([
      query<{ total: number }>(`SELECT COUNT(*)::int AS total FROM locations l WHERE ${whereSql}`, params),
      query(
        `SELECT l.id::text AS id, l.name, l.type, l.address,
                l.region_code, rp.name AS prov_name, rk.name AS kab_name, rc.name AS kec_name,
                l.lat::float8 AS lat, l.lng::float8 AS lng,
                (${MARKED_SQL_EXPR}) AS is_marked
         FROM locations l
         LEFT JOIN regions rp ON rp.code = LEFT(l.region_code, 2) AND rp.level = 1
         LEFT JOIN regions rk ON rk.code = LEFT(l.region_code, 5) AND rk.level = 2
         LEFT JOIN regions rc ON rc.code = l.region_code
         WHERE ${whereSql}
         ORDER BY is_marked DESC, l.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
    ]);

    return {
      total: countRes.rows[0]?.total ?? 0,
      limit,
      offset,
      locations: rowsRes.rows,
    };
  }

  if (toolName === "get_location_detail") {
    const id = String(args.id ?? "").trim();
    const detail = await getLocationDetail(id);
    if (!detail) {
      return { error: "Lokasi tidak ditemukan." };
    }
    if (
      partner.region_scope &&
      !detail.location.region_code.startsWith(partner.region_scope)
    ) {
      throw new Error("Akses ditolak: lokasi berada di luar cakupan wilayah partner.");
    }
    const safeFields = detail.fields
      .filter((f) => f.key !== "ipmi_checklist")
      .map((f) => ({
        key: f.key,
        label: f.label,
        value:
          f.key === "nomor_kontak_dkm"
            ? maskPhone(f.value_text, partner.include_pii)
            : f.value_text ?? f.value_number ?? f.value_boolean ?? f.value_date,
      }));

    return {
      location: {
        ...detail.location,
        phone: maskPhone(detail.location.phone, partner.include_pii),
      },
      fields: safeFields,
    };
  }

  if (toolName === "list_collaborations") {
    const q = typeof args.q === "string" ? args.q.trim() : undefined;
    const category = typeof args.category === "string" ? args.category : undefined;
    const level = typeof args.level === "string" ? args.level : undefined;
    const region = resolveEffectiveRegion(
      partner,
      typeof args.region_code === "string" ? args.region_code : undefined
    );
    const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 50);
    const offset = Math.max(Number(args.offset) || 0, 0);

    const res = await listCollaborations({
      q,
      category,
      level,
      provCode: region && region.length === 2 ? region : undefined,
      kabCode: region && region.length >= 5 ? region.slice(0, 5) : undefined,
      scopeRole: partner.region_scope
        ? partner.region_scope.length >= 5
          ? "kabkota"
          : "provinsi"
        : "national",
      scopeRegionCode: partner.region_scope,
      limit,
      offset,
    });

    return {
      total: res.total,
      summary: res.summary,
      collaborations: res.data.map((c) => ({
        ...c,
        contact_phone: maskPhone(c.contact_phone, partner.include_pii),
      })),
    };
  }

  throw new Error(`Tool '${toolName}' belum diimplementasikan.`);
}

export async function GET() {
  return NextResponse.json({
    name: SERVER_INFO.name,
    version: SERVER_INFO.version,
    protocol: PROTOCOL_VERSION,
    transport: "streamable-http",
    auth: "Authorization: Bearer <jc_mcp_...>",
    status: "ok",
  });
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    null;

  const token = extractBearerToken(req);
  if (!token) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32001,
          message: "Unauthorized: sertakan header Authorization: Bearer <API_KEY>.",
        },
      },
      { status: 401 }
    );
  }

  const partner = await verifyMcpApiKey(token);
  if (!partner) {
    await logMcpAudit({
      apiKeyId: null,
      partnerName: "unknown",
      method: "auth",
      status: "denied",
      durationMs: Date.now() - startedAt,
      ipAddress: ip,
    });
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32001,
          message: "Unauthorized: API key tidak valid, nonaktif, atau kedaluwarsa.",
        },
      },
      { status: 401 }
    );
  }

  let body: {
    jsonrpc?: string;
    id?: string | number | null;
    method?: string;
    params?: Record<string, unknown>;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error: payload harus JSON valid." },
      },
      { status: 400 }
    );
  }

  const id = body.id ?? null;
  const method = body.method ?? "";

  if (method === "initialize") {
    await logMcpAudit({
      apiKeyId: partner.id,
      partnerName: partner.partner_name,
      method,
      status: "ok",
      durationMs: Date.now() - startedAt,
      ipAddress: ip,
    });
    return NextResponse.json({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      },
    });
  }

  if (method === "notifications/initialized") {
    return new NextResponse(null, { status: 202 });
  }

  if (method === "ping") {
    return NextResponse.json({ jsonrpc: "2.0", id, result: {} });
  }

  if (method === "tools/list") {
    const allowedTools = MCP_TOOLS.filter((t) =>
      partner.scopes.includes(t.requiredScope)
    ).map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
    }));

    await logMcpAudit({
      apiKeyId: partner.id,
      partnerName: partner.partner_name,
      method,
      status: "ok",
      durationMs: Date.now() - startedAt,
      ipAddress: ip,
    });

    return NextResponse.json({
      jsonrpc: "2.0",
      id,
      result: { tools: allowedTools },
    });
  }

  if (method === "tools/call") {
    const toolName = String(body.params?.name ?? "");
    const toolArgs =
      body.params?.arguments && typeof body.params.arguments === "object"
        ? (body.params.arguments as Record<string, unknown>)
        : {};

    try {
      const output = await executeMcpTool(partner, toolName, toolArgs);
      await logMcpAudit({
        apiKeyId: partner.id,
        partnerName: partner.partner_name,
        method,
        toolName,
        argsSummary: toolArgs,
        status: "ok",
        durationMs: Date.now() - startedAt,
        ipAddress: ip,
      });

      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify(output, null, 2),
            },
          ],
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal mengeksekusi tool.";
      await logMcpAudit({
        apiKeyId: partner.id,
        partnerName: partner.partner_name,
        method,
        toolName,
        argsSummary: toolArgs,
        status: "error",
        durationMs: Date.now() - startedAt,
        ipAddress: ip,
      });
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          isError: true,
          content: [{ type: "text", text: msg }],
        },
      });
    }
  }

  return NextResponse.json(
    {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method '${method}' tidak didukung.` },
    },
    { status: 400 }
  );
}
