import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  CircleDashed,
  ExternalLink,
  ImageIcon,
  Layers,
  MapPin,
  Phone,
  SlidersHorizontal,
} from "lucide-react";
import { getLocationDetail } from "@/db/queries/locations";
import {
  ENTITY_CONFIG,
  STATUS_BADGE,
  type LocationType,
} from "@/lib/constants";
import { InlineMarkingEditor } from "@/components/lokasi/InlineMarkingEditor";
import { InlineCoordEditor } from "@/components/lokasi/InlineCoordEditor";
import { resolveImageUrl } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function LocationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const detail = await getLocationDetail(id);
  if (!detail) notFound();

  const { location, fields, photos } = detail;
  const meta =
    ENTITY_CONFIG[location.type as LocationType] ?? ENTITY_CONFIG.mosque;
  const statusBadge = STATUS_BADGE[location.status] ?? {
    label: location.status,
    className: "bg-slate-500/15 text-slate-500",
  };

  const regionText = [location.kec_name, location.kab_name, location.prov_name]
    .filter(Boolean)
    .join(", ");

  const levelField = fields.find((f) => f.key === "level_masjid");
  const ipmiField = fields.find((f) => f.key === "skor_ipmi_total");

  const visibleFields = fields.filter((f) => f.key !== "ipmi_checklist");
  const isMarked =
    location.type === "mosque"
      ? Boolean(
          levelField?.value_text ||
            (ipmiField?.value_number !== null &&
              ipmiField?.value_number !== undefined)
        )
      : visibleFields.length > 0;

  // Group all dynamic fields by group_label
  const grouped = new Map<string, typeof visibleFields>();
  for (const f of visibleFields) {
    const g = f.group_label || "Umum";
    if (!grouped.has(g)) grouped.set(g, []);
    grouped.get(g)!.push(f);
  }

  const resolvedSimasUrl = resolveImageUrl(location.simas_image_url);
  const allPhotos = [
    ...photos.map((p) => ({
      id: p.id,
      url: resolveImageUrl(p.url) || p.url,
      caption: p.caption || location.name,
    })),
    ...(resolvedSimasUrl
      ? [
          {
            id: "simas-cover",
            url: resolvedSimasUrl,
            caption: "Foto dari SIMAS Kemenag",
          },
        ]
      : []),
  ];

  const formatNum = (raw: string | number) => {
    const n = Number(raw);
    if (!Number.isFinite(n)) return String(raw);
    return Number.isInteger(n)
      ? n.toLocaleString("id-ID")
      : n.toLocaleString("id-ID", { maximumFractionDigits: 2 });
  };

  const formatFieldVal = (f: (typeof fields)[number]) => {
    if (f.value_text !== null) return f.value_text;
    if (f.value_number !== null) return formatNum(f.value_number);
    if (f.value_boolean !== null) return f.value_boolean ? "Ya" : "Tidak";
    if (f.value_date !== null) return f.value_date;
    return "—";
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/direktori/${location.type}`}
          className="inline-flex items-center gap-2 rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-hover)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Kembali ke Direktori {meta.plural}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={
              location.lat != null && location.lng != null
                ? `/peta/${location.type}?focus=${location.id}&lat=${location.lat}&lng=${location.lng}`
                : `/peta/${location.type}`
            }
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-hover)]"
          >
            <MapPin className="h-3.5 w-3.5 text-emerald-500" />
            Lihat di Peta {meta.plural}
          </Link>
          {location.lat != null && location.lng != null && (
            <a
              href={`https://www.google.com/maps?q=${location.lat},${location.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
            >
              Buka Google Maps
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Main Profile Card */}
      <section className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-500">
                {meta.label}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${statusBadge.className}`}
              >
                {statusBadge.label}
              </span>
              {isMarked ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-indigo-600 dark:text-indigo-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Sudah Termarking
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-slate-500">
                  <CircleDashed className="h-3 w-3" />
                  Belum Termarking
                </span>
              )}
            </div>
            <h2 className="font-[family-name:var(--font-cabin)] text-2xl font-bold text-[var(--heading-text)]">
              {location.name}
            </h2>
            {regionText && (
              <p className="text-sm text-[var(--text-muted)]">{regionText}</p>
            )}
            {location.address && (
              <p className="text-xs text-[var(--text-muted)]">
                {location.address}
              </p>
            )}
          </div>

          {/* Status Marking, Level & IPMI Highlight */}
          <div className="flex flex-wrap gap-3">
            <div
              className={`rounded-xl border px-4 py-3 ${
                isMarked
                  ? "border-indigo-500/30 bg-indigo-500/10"
                  : "border-slate-400/30 bg-slate-500/10"
              }`}
            >
              <div
                className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase ${
                  isMarked
                    ? "text-indigo-600 dark:text-indigo-300"
                    : "text-slate-500"
                }`}
              >
                {isMarked ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <CircleDashed className="h-3.5 w-3.5" />
                )}
                Status Marking
              </div>
              <div className="mt-1 font-[family-name:var(--font-cabin)] text-xl font-bold text-[var(--heading-text)]">
                {isMarked ? "Sudah Termarking" : "Belum Termarking"}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase text-emerald-500">
                <Layers className="h-3.5 w-3.5" />
                Level Masjid
              </div>
              <div className="mt-1 font-[family-name:var(--font-cabin)] text-xl font-bold text-[var(--heading-text)]">
                {levelField?.value_text || "Belum dipilih"}
              </div>
            </div>
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase text-sky-500">
                <Award className="h-3.5 w-3.5" />
                Skor IPMI
              </div>
              <div className="mt-1 font-[family-name:var(--font-cabin)] text-xl font-bold text-[var(--heading-text)]">
                {ipmiField?.value_number !== null && ipmiField?.value_number !== undefined
                  ? `${formatNum(ipmiField.value_number)} / 100`
                  : "—"}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-3 border-t border-[var(--border-color)] pt-4 text-xs text-[var(--text-muted)] sm:grid-cols-3">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-emerald-500" />
            <span>
              Koordinat:{" "}
              <strong className="text-[var(--heading-text)]">
                {location.lat != null && location.lng != null
                  ? `${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}`
                  : "Belum ada"}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-sky-500" />
            <span>
              Telepon:{" "}
              <strong className="text-[var(--heading-text)]">
                {location.phone || "—"}
              </strong>
            </span>
          </div>
          <div>
            Kode Wilayah:{" "}
            <strong className="text-[var(--heading-text)]">
              {location.region_code}
            </strong>
          </div>
        </div>

        <div className="mt-4">
          <InlineCoordEditor
            locationId={location.id}
            regionCode={location.region_code}
            initialLat={location.lat}
            initialLng={location.lng}
            initialAddress={location.address}
          />
        </div>

        {location.description && (
          <p className="mt-4 rounded-xl bg-[var(--bg-card-subtle)] p-3.5 text-sm text-[var(--text-main)]">
            {location.description}
          </p>
        )}
      </section>

      {/* Galeri Foto */}
      <section className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6">
        <div className="mb-4 flex items-center gap-2">
          <ImageIcon className="h-5 w-5 text-emerald-500" />
          <h3 className="text-base font-bold text-[var(--heading-text)]">
            Galeri Foto ({allPhotos.length})
          </h3>
        </div>
        {allPhotos.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            Belum ada foto untuk lokasi ini.
          </p>
        ) : (
          <div
            className={
              allPhotos.length === 1
                ? "max-w-2xl"
                : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            }
          >
            {allPhotos.map((p) => (
              <a
                key={p.id}
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] transition hover:border-emerald-500/50"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.url}
                  alt={p.caption}
                  className="max-h-[460px] w-full bg-slate-100 object-contain dark:bg-slate-900/60"
                />
                <div className="flex items-center justify-between px-3 py-2 text-xs text-[var(--text-muted)]">
                  <span>{p.caption}</span>
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    Buka ukuran penuh ↗
                  </span>
                </div>
              </a>
            ))}
          </div>
        )}
      </section>

      {/* Semua Field Dinamis */}
      <section className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-emerald-500" />
            <h3 className="text-base font-bold text-[var(--heading-text)]">
              Atribut &amp; Field Dinamis ({visibleFields.length})
            </h3>
          </div>
          <InlineMarkingEditor
            locationId={String(location.id)}
            locationType={location.type}
            initialLevel={levelField?.value_text}
          />
        </div>

        {visibleFields.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            Belum ada nilai field dinamis yang terisi untuk lokasi ini.
          </p>
        ) : (
          <div className="space-y-5">
            {Array.from(grouped.entries()).map(([groupName, items]) => (
              <div key={groupName}>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-500">
                  {groupName}
                </h4>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((f) => (
                    <div
                      key={f.key}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-3"
                    >
                      <div className="text-[11px] font-medium text-[var(--text-muted)]">
                        {f.label}
                      </div>
                      <div className="mt-1 text-sm font-semibold text-[var(--heading-text)]">
                        {formatFieldVal(f)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
