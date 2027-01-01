export type LocationType =
  | "mosque"
  | "school"
  | "pesantren"
  | "university"
  | "business"
  | "ngo";

export interface EntityMeta {
  type: LocationType;
  label: string;
  plural: string;
  shortDesc: string;
  color: string;
}

export const ENTITY_CONFIG: Record<LocationType, EntityMeta> = {
  mosque: {
    type: "mosque",
    label: "Masjid",
    plural: "Masjid",
    shortDesc: "Sebaran dan profil masjid dari SIMAS Kemenag & kontributor",
    color: "#10B981",
  },
  school: {
    type: "school",
    label: "Sekolah",
    plural: "Sekolah",
    shortDesc: "Sekolah dasar & menengah di seluruh Indonesia",
    color: "#38BDF8",
  },
  pesantren: {
    type: "pesantren",
    label: "Pesantren",
    plural: "Pesantren",
    shortDesc: "Pondok pesantren & lembaga pendidikan Islam",
    color: "#F59E0B",
  },
  university: {
    type: "university",
    label: "Perguruan Tinggi",
    plural: "Kampus",
    shortDesc: "Universitas, institut, dan sekolah tinggi",
    color: "#818CF8",
  },
  business: {
    type: "business",
    label: "Usaha / Bisnis",
    plural: "Bisnis",
    shortDesc: "Unit usaha, UMKM, koperasi, dan BMT",
    color: "#34D399",
  },
  ngo: {
    type: "ngo",
    label: "Lembaga / NGO",
    plural: "NGO & Sosial",
    shortDesc: "Lembaga zakat, sosial, dan kemanusiaan",
    color: "#FB923C",
  },
};

export const STATUS_BADGE: Record<
  string,
  { label: string; className: string }
> = {
  verified: {
    label: "Terverifikasi",
    className:
      "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30",
  },
  pending: {
    label: "Menunggu",
    className: "bg-amber-500/15 text-amber-400 border border-amber-500/30",
  },
  needs_revision: {
    label: "Perlu Revisi",
    className: "bg-orange-500/15 text-orange-400 border border-orange-500/30",
  },
  rejected: {
    label: "Ditolak",
    className: "bg-red-500/15 text-red-400 border border-red-500/30",
  },
  ok: {
    label: "Akurat",
    className:
      "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30",
  },
  missing: {
    label: "Belum Ada",
    className: "bg-slate-500/15 text-slate-400 border border-slate-500/30",
  },
  duplicate: {
    label: "Duplikat",
    className: "bg-amber-500/15 text-amber-400 border border-amber-500/30",
  },
  out_of_bounds: {
    label: "Luar Batas",
    className: "bg-red-500/15 text-red-400 border border-red-500/30",
  },
};
