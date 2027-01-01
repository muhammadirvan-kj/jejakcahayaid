export interface IpmiIndicator {
  id: string;
  label: string;
  /** Jika terhubung ke field fakta boolean di field_definitions */
  syncFieldKey?: string;
}

export interface IpmiDimension {
  key: string;
  label: string;
  weight: number; // dalam persen, total = 100
  indicators: IpmiIndicator[];
}

export const IPMI_DIMENSIONS: IpmiDimension[] = [
  {
    key: "ipmi_kelembagaan",
    label: "Kelembagaan",
    weight: 15,
    indicators: [
      {
        id: "memiliki_sk_dkm",
        label: "Memiliki SK DKM / legalitas kepengurusan resmi",
        syncFieldKey: "memiliki_sk_dkm",
      },
      {
        id: "kelembagaan_struktur",
        label: "Struktur kepengurusan aktif & terdokumentasi",
      },
      {
        id: "kelembagaan_sop",
        label: "Memiliki AD/ART, program kerja, atau SOP tertulis",
      },
      {
        id: "laporan_keuangan_rutin",
        label: "Laporan keuangan rutin & transparan ke jamaah",
        syncFieldKey: "laporan_keuangan_rutin",
      },
    ],
  },
  {
    key: "ipmi_sdm",
    label: "SDM Pengurus",
    weight: 15,
    indicators: [
      {
        id: "sdm_aktif",
        label: "Pengurus aktif minimal 5 orang dengan pembagian tugas jelas",
      },
      {
        id: "sdm_kaderisasi",
        label: "Ada regenerasi / keterlibatan remaja masjid",
      },
      {
        id: "sdm_pelatihan",
        label: "Pengurus pernah mengikuti pelatihan manajemen/DKM",
      },
      {
        id: "sdm_imam_khatib",
        label: "Tersedia imam & khatib tetap yang kompeten",
      },
    ],
  },
  {
    key: "ipmi_dakwah",
    label: "Dakwah & Ibadah",
    weight: 15,
    indicators: [
      {
        id: "dakwah_sholat_5waktu",
        label: "Sholat berjamaah 5 waktu rutin berjalan",
      },
      {
        id: "dakwah_kajian_rutin",
        label: "Ada kajian / taklim rutin minimal mingguan",
      },
      {
        id: "dakwah_tpq_quran",
        label: "Ada program pembelajaran Al-Qur'an / TPQ / tahsin",
      },
      {
        id: "dakwah_hari_besar",
        label: "Menyelenggarakan syiar / kegiatan Hari Besar Islam",
      },
    ],
  },
  {
    key: "ipmi_jamaah",
    label: "Jamaah",
    weight: 10,
    indicators: [
      {
        id: "jamaah_database",
        label: "Memiliki pendataan / database jamaah sekitar",
      },
      {
        id: "jamaah_subuh",
        label: "Jamaah Subuh & Maghrib aktif (>30% kapasitas)",
      },
      {
        id: "jamaah_inklusif",
        label: "Ada pembinaan khusus ibu-ibu, remaja, atau anak",
      },
      {
        id: "jamaah_partisipasi",
        label: "Partisipasi jamaah aktif dalam kegiatan & gotong royong",
      },
    ],
  },
  {
    key: "ipmi_sosial",
    label: "Sosial",
    weight: 10,
    indicators: [
      {
        id: "sosial_zis",
        label: "Mengelola ZIS (Zakat, Infaq, Sedekah) / UPZ aktif",
      },
      {
        id: "sosial_santunan",
        label: "Program santunan yatim, dhuafa, atau lansia rutin",
      },
      {
        id: "sosial_kesehatan_bencana",
        label: "Layanan sosial / kesehatan / tanggap bencana warga",
      },
      {
        id: "sosial_musyawarah",
        label: "Menjadi pusat layanan sosial & musyawarah masyarakat",
      },
    ],
  },
  {
    key: "ipmi_ekonomi",
    label: "Ekonomi",
    weight: 15,
    indicators: [
      {
        id: "punya_unit_ekonomi",
        label: "Memiliki unit usaha / koperasi / BMT masjid",
        syncFieldKey: "punya_unit_ekonomi",
      },
      {
        id: "ekonomi_umkm",
        label: "Program pemberdayaan / akses modal UMKM jamaah",
      },
      {
        id: "ekonomi_aset_produktif",
        label: "Memiliki aset produktif (sewa ruko/aula/wakaf produktif)",
      },
      {
        id: "ekonomi_mandiri",
        label: "Operasional masjid mandiri tanpa defisit rutin",
      },
    ],
  },
  {
    key: "ipmi_aset",
    label: "Aset & Fasilitas",
    weight: 10,
    indicators: [
      {
        id: "aset_sertifikat",
        label: "Status tanah jelas (sertifikat wakaf / SHM / resmi)",
      },
      {
        id: "aset_bersih_layak",
        label: "Bangunan, tempat wudhu, dan toilet bersih & layak",
      },
      {
        id: "aset_ramah_difabel",
        label: "Akses ramah lansia/difabel & area parkir memadai",
      },
      {
        id: "aset_inventaris",
        label: "Pencatatan inventaris & jadwal perawatan rutin",
      },
    ],
  },
  {
    key: "ipmi_digitalisasi",
    label: "Digitalisasi",
    weight: 10,
    indicators: [
      {
        id: "digital_qris",
        label: "Tersedia pembayaran digital (QRIS / transfer) untuk infaq",
      },
      {
        id: "digital_medsos",
        label: "Memiliki media sosial / grup WA jamaah yang aktif",
      },
      {
        id: "digital_pembukuan",
        label: "Pencatatan keuangan atau administrasi sudah digital",
      },
      {
        id: "digital_konten",
        label: "Publikasi jadwal kajian / laporan masjid secara online",
      },
    ],
  },
];

export const IPMI_DIMENSION_KEYS = new Set(IPMI_DIMENSIONS.map((d) => d.key));

export const IPMI_SYNC_FIELD_KEYS = new Set(
  IPMI_DIMENSIONS.flatMap((d) =>
    d.indicators.map((i) => i.syncFieldKey).filter((k): k is string => Boolean(k))
  )
);

export const IPMI_WEIGHTS: Record<string, number> = Object.fromEntries(
  IPMI_DIMENSIONS.map((d) => [d.key, d.weight / 100])
);

export function recommendLevelFromIpmi(score: number): string {
  if (score <= 0) return "Level 0";
  if (score <= 20) return "Level 1";
  if (score <= 40) return "Level 2";
  if (score <= 60) return "Level 3";
  if (score <= 80) return "Level 4";
  return "Level 5";
}

export interface IpmiCalculationResult {
  dimensionScores: Record<string, number>;
  totalScore: number;
  checkedCount: number;
  totalIndicators: number;
  recommendedLevel: string;
  syncedFacts: Record<string, boolean>;
}

export function calculateIpmiFromChecklist(
  checks: Record<string, boolean>
): IpmiCalculationResult {
  const dimensionScores: Record<string, number> = {};
  const syncedFacts: Record<string, boolean> = {};
  let weightedSum = 0;
  let checkedCount = 0;
  let totalIndicators = 0;

  for (const dim of IPMI_DIMENSIONS) {
    const count = dim.indicators.length;
    totalIndicators += count;
    let dimChecked = 0;
    for (const ind of dim.indicators) {
      const isChecked = Boolean(checks[ind.id]);
      if (isChecked) {
        dimChecked += 1;
        checkedCount += 1;
      }
      if (ind.syncFieldKey) {
        syncedFacts[ind.syncFieldKey] = isChecked;
      }
    }
    const dimScore = count > 0 ? Math.round((dimChecked / count) * 100) : 0;
    dimensionScores[dim.key] = dimScore;
    weightedSum += dimScore * (dim.weight / 100);
  }

  const totalScore = Math.round(weightedSum * 10) / 10;

  return {
    dimensionScores,
    totalScore,
    checkedCount,
    totalIndicators,
    recommendedLevel: recommendLevelFromIpmi(totalScore),
    syncedFacts,
  };
}

/**
 * Rekonstruksi checklist awal dari data tersimpan:
 * - Jika `ipmi_checklist` tersedia, gunakan langsung.
 * - Jika belum ada (data lama yang hanya punya skor dimensi & field fakta),
 *   sinkronkan dari field fakta dan estimasikan indikator tercentang sesuai skor dimensi.
 */
export function hydrateChecklistFromValues(
  values: Record<string, unknown>
): Record<string, boolean> {
  const result: Record<string, boolean> = {};

  const savedChecklist = values.ipmi_checklist;
  if (
    savedChecklist &&
    typeof savedChecklist === "object" &&
    !Array.isArray(savedChecklist)
  ) {
    const obj = savedChecklist as Record<string, unknown>;
    for (const dim of IPMI_DIMENSIONS) {
      for (const ind of dim.indicators) {
        result[ind.id] = Boolean(obj[ind.id]);
      }
    }
    return result;
  }

  // Fallback untuk data lama sebelum format checklist
  for (const dim of IPMI_DIMENSIONS) {
    const rawScore = Number(values[dim.key]);
    const hasScore =
      values[dim.key] !== undefined &&
      values[dim.key] !== null &&
      values[dim.key] !== "" &&
      Number.isFinite(rawScore);
    const targetCount = hasScore
      ? Math.round((Math.min(Math.max(rawScore, 0), 100) / 100) * dim.indicators.length)
      : 0;

    let assigned = 0;
    // Prioritaskan field fakta boolean yang sudah tersimpan
    for (const ind of dim.indicators) {
      if (ind.syncFieldKey && values[ind.syncFieldKey] === true) {
        result[ind.id] = true;
        assigned += 1;
      } else {
        result[ind.id] = false;
      }
    }
    // Lengkapi sisa indikator jika sebelumnya ada skor numerik
    if (assigned < targetCount) {
      for (const ind of dim.indicators) {
        if (!result[ind.id] && assigned < targetCount) {
          result[ind.id] = true;
          assigned += 1;
        }
      }
    }
  }

  return result;
}
