# Design System — Jejak Cahaya (SPSN Production)

Panduan visual & komponen produksi. Sumber acuan: prototype SPSN (`spsn_prototype`: `src/index.css`, `src/components/*`, `src/pages/*`). Produksi memakai **Tailwind CSS v4 + shadcn/ui (Radix) + lucide-react**, bukan CSS custom prototype — nilai token di bawah dipetakan ke `@theme` di `app/globals.css`.

---

## 1. Prinsip UI

- **Satu-satunya acuan tampilan = prototype SPSN** (`spsn_prototype` di repo & https://spsn-prototype.vercel.app/). Tidak mencari sumber inspirasi desain lain; jangan mengganti gaya, token, atau pola layout. Fitur baru (field dinamis, OKR, leaderboard) **memperluas** bahasa desain prototype: pakai token warna/typografi/radius yang sama, komponen shadcn/ui yang sama (`Card`, `Table`, `Tabs`, `Badge`, `Dialog`, `Form`), pola header halaman + filter bar + tabel/kartu yang sama. Lihat §8.
- **Mobile-first & responsif** — kontributor lapangan banyak memakai ponsel.
- **Padat informasi, tetap lapang** — tabel & filter rapat namun mudah dipindai; kartu dengan radius 14px.
- **Konsisten per tipe** — 6 tipe entitas memakai satu komponen generik dengan konfigurasi (`FieldConfig`), bukan 6 halaman berbeda.
- **Status selalu terlihat** — badge status & warna marker konsisten di peta, direktori, antrian, detail.
- **Bahasa Indonesia** untuk semua label, pesan error, notifikasi.
- **Aksesibel** — kontras WCAG AA, fokus keyboard terlihat (`ring` hijau), `aria-label` pada tombol ikon, dialog dapat ditutup `Esc`.

---

## 2. Token Desain

### 2.1 Tipografi

| Peran | Font | Fallback | Catatan |
|-------|------|----------|---------|
| Heading | **Cabin** (Google Fonts via `next/font/google`, weight 400–700) | system-ui, Segoe UI, Roboto | `letter-spacing: -0.015em`, bold 700 |
| Body | **Albert Sans** (Google Fonts via `next/font/google`, 300–900) | system-ui, Segoe UI, Roboto | Default body 14–15px |
| Mono | `Geist Mono` / `ui-monospace` (sudah ada di template) | monospace | kode, SQL, ID |

Ukuran acuan prototype: judul halaman ~1.05–1.4rem, judul kartu 1.1–1.2rem, body 0.85–0.88rem, label form 0.82rem, header tabel 0.72rem uppercase tracking 0.05em, badge 0.72rem.

### 2.2 Warna Semantik (default gelap)

| Token | Dark (default) | Light (`[data-theme=light]`) | Pemakaian |
|-------|---------------|-----------------------------|-----------|
| `--bg-main` | `#0B1120` | `#F8FAFC` | Latar halaman |
| `--bg-surface` | `#0E162B` | `#FFFFFF` | Topbar |
| `--bg-sidebar` → `--bg-sidebar-end` | `#0F172A` → `#090E1A` | `#0F172A` | Gradien sidebar (gelap di kedua tema) |
| `--bg-card` | `#131E36` | `#FFFFFF` | Kartu |
| `--bg-card-subtle` | `#182746` | `#F1F5F9` | Tombol sekunder, sub-panel |
| `--bg-hover` | `#1E325A` | `#F1F5F9` | Hover baris/tombol |
| `--border-color` | `#243B66` | `#E2E8F0` | Border umum |
| `--heading-text` | `#FFFFFF` | `#0F172A` | Heading |
| `--text-main` | `#F8FAFC` | `#1E293B` | Teks utama |
| `--text-muted` | `#94A3B8` | `#64748B` | Label, subjudul |
| `--text-dim` | `#64748B` | `#94A3B8` | Teks tersier |
| `--input-bg` | `#0B1120` | `#FFFFFF` | Latar input |
| `--table-header-bg` | `#0D162B` | `#F8FAFC` | Header tabel |
| `--table-border` | `rgba(36,59,102,.5)` | `#E2E8F0` | Garis baris tabel |

### 2.3 Warna Aksen & Status

| Token | Nilai | Pemakaian |
|-------|-------|-----------|
| `primary` | `#10B981` | Aksi utama, fokus, active nav |
| `primary-light` | `#34D399` | Hover, teks verified |
| `primary-glow` | `rgba(16,185,129,.25)` | Ring fokus, bayangan tombol |
| `secondary` | `#6366F1` | Aksen sekunder, badge role |
| `secondary-light` | `#818CF8` | Teks badge role |
| `accent-gold` | `#F59E0B` | Pending, peringatan |
| `accent-red` | `#EF4444` | Bahaya, rejected |
| `accent-blue` | `#38BDF8` | Info, grafik |
| `verified` | teks `#34D399`, bg `rgba(16,185,129,.15)`, border `rgba(16,185,129,.3)` | Status verified |
| `pending` | teks `#FBBF24`, bg `rgba(245,158,11,.15)`, border `rgba(245,158,11,.3)` | Status pending |
| `needs_revision` | teks `#FB923C`, bg `rgba(251,146,60,.15)`, border `rgba(251,146,60,.3)` | Status perlu perbaikan (oranye, dipisah dari rejected) |
| `rejected` | teks `#F87171`, bg `rgba(239,68,68,.15)`, border `rgba(239,68,68,.3)` | Status ditolak |
| `role` | teks `#A5B4FC`, bg `rgba(99,102,241,.15)`, border `rgba(99,102,241,.3)` | Badge role |
| marker tanpa foto | abu-abu outline `#94A3B8` | Data dasar tanpa foto |

Tombol primer: gradien `linear-gradient(135deg,#10B981,#059669)`, teks putih, bayangan `0 2px 10px rgba(16,185,129,.3)`; hover `#34D399 → #10B981`.

### 2.4 Radius, Bayangan, Spacing

| Token | Nilai |
|-------|-------|
| `radius-sm` / `md` / `lg` / `xl` | `6px` / `10px` / `14px` / `20px` |
| Kartu | radius `14px`, padding `20px`, border 1px, shadow-sm |
| Tombol | radius `10px`, padding `8px 16px`, font `0.85rem` semibold, gap `8px` |
| Input | radius `10px`, padding `10px 14px`, font `0.88rem`, ring fokus `0 0 0 2px primary-glow` |
| Badge | pill (`9999px`), padding `3px 8px`, uppercase, `0.72rem` |
| Tabel | header padding `12px 16px`, sel `13px 16px`, radius container `14px` |
| Grid halaman | padding `24px` (mobile `14px–16px`) |

### 2.5 Layout

| Elemen | Ukuran | Perilaku |
|--------|--------|----------|
| Sidebar | `290px`, collapsed `78px` | Fixed kiri, scroll internal; di ≤900px jadi drawer overlay + backdrop, ditutup saat pilih menu |
| Topbar | tinggi `68px` | Kiri: tombol toggle sidebar + judul & subjudul halaman; kanan: toggle tema + menu profil pengguna |
| Area konten | padding `24px` | Scroll vertikal independen |
| Grid responsif | `responsive-two-col` `minmax(320px,1fr) 300px`; `responsive-split-grid` `minmax(340px,1fr) 1.2fr`; `responsive-map-grid` `1fr 340px`; `responsive-queue-grid` `1.2fr 1fr` | Di ≤900px semua menjadi 1 kolom |
| Breakpoint | `900px` (tablet/mobile: drawer sidebar, kolom tunggal), `640px` (compact: sembunyikan subjudul panjang, perkecil padding) | |

**Perubahan produksi (beda dari prototype):**
- Role switcher simulasi di topbar **dihapus** → diganti menu pengguna (nama, badge role, link profil & notifikasi, tombol **Keluar**).
- Tema default mengikuti preferensi tersimpan (`localStorage`) atau default terang; toggle terang/gelap tetap ada. Siapkan skrip anti-flash di `<html>` (set `data-theme` sebelum hidrasi).
- Footer sidebar "OSM & DB Server Connected" diganti indikator status nyata atau dihapus.
- Menu sidebar mengikuti role (`menuForRole`) dari `lib/permissions.ts`.

---

## 3. Inventaris Komponen

### 3.1 Primitif (`components/ui` — shadcn/ui)

`Button` (variant: default/primary, secondary, destructive, ghost, outline; size sm/md/lg/icon), `Input`, `Textarea`, `Select`, `Checkbox`, `RadioGroup`, `Label`, `Badge`, `Card`, `Table`, `Tabs`, `Dialog`, `AlertDialog`, `Sheet` (drawer mobile), `DropdownMenu`, `Tooltip`, `Popover`, `Command` (combobox pencarian wilayah), `Skeleton`, `Pagination` (kustom keyset: prev/next + info), `Sonner` (toast), `Avatar`, `Separator`, `Breadcrumb`, `Progress`.

### 3.2 Layout (`components/layout`)

| Komponen | Isi |
|----------|-----|
| `AppSidebar` | Brand (logo badge + "SPSN" + subtitle "Pemetaan Spasial Nasional"), grup menu per role dengan ikon lucide, active state gradien hijau, tombol collapse, mode mobile drawer |
| `Topbar` | `SidebarTrigger`, `PageHeader` (judul + subjudul per menu, mis. dari `MENU_TITLES`), `ThemeToggle`, `UserMenu` |
| `AppProviders` | TanStack Query client, Toaster (sonner), ThemeProvider |
| `PageHeader` | Judul halaman + deskripsi + slot aksi kanan |

### 3.3 Domain (`components/features`)

| Fitur | Komponen | Catatan |
|-------|----------|---------|
| Peta | `MapView` (client, dynamic), `MapFilters`, `MapLegend`, `LocationDetailPanel`, `MapPinPicker` | Leaflet + `leaflet.markercluster`; tile: OSM Standard (default), Esri World Imagery, OpenTopoMap; pusat default DIY `[-7.7828, 110.375]`, zoom 12 |
| Filter wilayah | `RegionCascader` | 4 dropdown bertingkat (Provinsi → Kab/Kota → Kecamatan → Desa) dari `/api/regions?parent=`; varian 1–4 level sesuai kebutuhan halaman |
| Direktori | `DirectoryTabs`, `DirectoryTable` (TanStack Table, server-driven), `DirectoryFilters`, `EntityBadge` | Tab: Direktori, Afiliasi, Korelasi, Statistik |
| Detail | `LocationDetailDialog` | Info umum, afiliasi (badge ormas + confidence), atribut EAV per tipe, galeri foto, status & riwayat |
| Kontribusi | `LocationForm`, `EntityTypePicker` (6 chip), `DynamicAttributeFields`, `PhotoUploader` (drag-drop dnd-kit/sortable, presigned R2, maks 5, preview), `RichTextEditor` (TipTap), `SuccessState` | Layout split: form kiri, peta pin kanan |
| Verifikasi | `VerificationQueue`, `VerificationDetail`, `VerifyDialog` (setujui/tolak/perlu revisi + catatan wajib), `VerificationTimeline` | Antrian `pending` + `needs_revision` |
| Analitik | `StatCard`, `TypeDistributionChart`, `OrmasShareChart` (donut), `RegionComparisonChart` (bar), `TrendChart` (line), `ExportPanel` | Recharts (client) |
| Deep-Dive | `RegionList`, `RegionKpiCards`, `RegionBreakdown` | Level nasional → provinsi → kab/kota → kecamatan → desa |
| AI BI | `AiChat`, `PresetQuestions`, `AiAnswer` (narasi + tabel + chart), `SqlDisclosure` (opsional untuk admin) | |
| Pengguna | `UserTable`, `InviteUserForm`, `ActivityLogTable`, `RoleBadge` | |
| Notifikasi | `NotificationBell`, `NotificationList` | |
| Auth | `LoginOtpForm` (step email → step OTP 6 digit + hitung mundur kirim ulang 60 dtk) | Halaman `/login`, tanpa sidebar |

### 3.4 Konfigurasi Tipe Entitas (`lib/constants.ts`)

Satu objek `ENTITY_CONFIG: Record<LocationType, {...}>` berisi: label tunggal/jamak, ikon lucide (masuk: `Building2`/`Landmark`, sekolah: `GraduationCap`, kampus: `School`, pesantren: `BookOpen`, bisnis: `Store`, ngo: `HeartHandshake`), deskripsi halaman peta, filter atribut yang relevan (`jenjang`, `sektor`, `akreditasi`, `skala_usaha`, `sektor_usaha`, `kategori`), dan field EAV wajib/opsional untuk form. Semua halaman `[type]` membaca konfigurasi ini.

---

## 4. Pola Halaman

1. **Peta Spasial (`/peta/[type]`)** — header + baris filter (cari nama, status, afiliasi ormas, filter atribut sesuai tipe, `RegionCascader`) di atas kartu; grid peta (kiri, tinggi ±540px) + panel detail (kanan, 340px). Klik marker → panel detail; klik peta kosong → tutup panel. Legenda status di sudut peta. Mobile: peta di atas, detail jadi sheet/dialog.
2. **Direktori (`/direktori/[type]`)** — tab; tab Direktori: toolbar (cari, filter wilayah, filter atribut, tombol **Tambah Lokasi** bila boleh), tabel (Nama, Wilayah, Status, Afiliasi, Sumber, Aksi), pagination keyset, klik baris → dialog detail. Tab Afiliasi: ringkasan per ormas. Tab Korelasi: distribusi per kecamatan. Tab Statistik: mini chart.
3. **Deep-Dive (`/deep-dive/[level]`)** — daftar wilayah (kiri) + panel detail wilayah terpilih (KPI kartu per tipe, bar chart perbandingan wilayah anak, breakdown afiliasi, tabel). Level mengikuti role & scope.
4. **Kontribusi Tambah/Edit (`/kontribusi/tambah`)** — split grid: form (tipe entitas, nama, `RegionCascader`, koordinat + `MapPinPicker`, alamat, afiliasi + sub-ormas + confidence, kapasitas/tahun, deskripsi TipTap, field EAV dinamis per tipe, foto) | peta pin. Submit → status `pending` → tampilan sukses dengan tombol "Tambah Lokasi Lain" / "Lihat Antrian".
5. **Antrian Verifikasi (`/kontribusi/antrian`)** — grid 1.2fr 1fr: kiri daftar item `pending`/`needs_revision` (badge status, wilayah, kontributor, waktu), kanan panel review (detail lengkap + peta + foto + riwayat) dengan tombol Setujui / Tolak / Perlu Revisi (dialog catatan). Setelah aksi → item hilang dari antrian + toast.
6. **Analitik (`/analitik/*`)** — tab Agregat (KPI + chart distribusi tipe & ormas + tren), Wilayah (tabel/bar per wilayah), Export (kartu format CSV, XLSX, GeoJSON, PDF + tombol unduh).
7. **AI BI (`/ai-bi/tanya`)** — percakapan: pertanyaan user (kanan) & jawaban AI (kiri: narasi, tabel, chart, loading skeleton), daftar pertanyaan contoh, input di bawah (disabled saat memuat).
8. **Pengguna (`/pengguna/*`)** — tab Daftar (tabel + filter role/status + aksi aktif/nonaktif/edit), Undang (form: nama, email, role, wilayah, telepon), Log (tabel audit + filter).
9. **Pengaturan (`/pengaturan/*`)** — Profil (nama, telepon, info role/wilayah), Notifikasi (preferensi/daftar), Sistem (khusus superadmin: info konfigurasi non-rahasia, status koneksi).
10. **Login (`/login`)** — kartu terpusat di latar `bg-main`: logo, judul "Masuk ke Jejak Cahaya", input email → tombol "Kirim Kode OTP" → input OTP 6 digit (one-time-code, auto-focus) + hitung mundur kirim ulang → tombol "Verifikasi & Masuk". Pesan generik ("Jika email terdaftar, kode telah dikirim").

---

## 5. State & Interaksi

| State | Perilaku |
|-------|----------|
| Loading halaman | `loading.tsx` / `<Suspense>` + `Skeleton` (kartu, tabel, peta) |
| Loading aksi | Tombol disabled + spinner; tidak double-submit |
| Kosong | Ilustrasi ikon + pesan ("Belum ada data", "Tidak ada hasil untuk filter ini") + aksi relevan |
| Error | Alert/toast dengan pesan ramah; error validasi tampil di bawah field terkait (`details` dari API) |
| Sukses | Toast sonner (hijau) + update daftar (invalidate query / `router.refresh()`) |
| Konfirmasi destruktif | `AlertDialog` (hapus lokasi, nonaktifkan pengguna, hapus foto) |
| Zebra/row table | Hover `bg-hover`; header sticky saat scroll panjang |
| Peta | Debounce `moveend` 300ms; skeleton saat memuat titik; cluster menampilkan jumlah; klik cluster zoom-in |

---

## 6. Aksesibilitas & Responsif

- Semua tombol ikon punya `aria-label`/`title`; fokus keyboard terlihat (ring `primary`).
- Form: `Label` terhubung `htmlFor`; pesan error `aria-describedby`, `aria-invalid`.
- Tabel: `<thead>` semantik, scope kolom; pada mobile tabel scroll horizontal di container (tidak memotong data).
- Dialog & sheet Radix: focus trap, `Esc` menutup, `aria-modal`.
- Kontras teks muted `#94A3B8` di atas `#0B1120` ≥ 4.5:1 untuk teks normal; di light `#64748B` di atas `#FFFFFF` OK.
- Target sentuh minimal 40×40px di mobile (tombol, nav item, kontrol peta).
- Hormati `prefers-reduced-motion` untuk transisi besar.

---

## 7. Catatan Migrasi dari Prototype

1. Salin token warna/radius/spacing di atas ke `@theme` Tailwind v4 (`app/globals.css`) + variabel `--bg-*` untuk dark/light via `[data-theme]` (atau class `.dark`).
2. Ganti seluruh inline style hard-code di halaman prototype dengan kelas Tailwind + komponen shadcn; jangan bawa pola `[style*="color: #fff"]` hack light-mode.
3. Font: hapus `<link>` Google Fonts; pakai `next/font/google` (`Cabin`, `Albert_Sans`) dengan `variable`.
4. CSS Leaflet: impor di komponen peta atau `globals.css`; jangan pakai `<link>` unpkg; marker icon dibundel lokal (bukan URL unpkg).
5. Ganti `RealMapView` (Leaflet langsung) → `MapView` client component dengan clustering; tambahkan tile switcher (OSM/Esri/OpenTopoMap) dan atribusi.
6. Hapus role switcher & data mock; ganti dengan data API nyata.

---

## 8. Ekstensi Fitur Baru di Atas Bahasa Desain Prototype

Prinsip: **tidak ada gaya/komponen baru di luar bahasa prototype**; fitur baru disusun dari primitif & pola yang sudah ada (`Card`, `Table`, `Tabs`, `Badge`, `Dialog`, `Form`, `RegionCascader`, `StatCard`, `ExportPanel`, `PageHeader`).

### 8.1 Field Dinamis (`/pengaturan/field-dinamis`, form lokasi, rekap field)

| Kebutuhan | Komponen | Mengikuti pola prototype |
|-----------|----------|--------------------------|
| Tabel definisi field (key, label, tipe, wajib, grup, urutan, aktif) | `FieldDefinitionTable` (TanStack Table server-driven) + `Badge` tipe/wajib | Tab Direktori / tabel `/pengguna/daftar` |
| Form buat/ubah definisi | `FieldDefinitionDialog` (Dialog + RHF + zod), opsi pilihan pakai `dnd-kit` sortable | `UserTable` + `VerifyDialog` |
| Render field di form lokasi | `DynamicFieldRenderer` menggantikan `DynamicAttributeFields` (field EAV inti tetap ada sebagai bagian grup "Data Inti" per tipe) | Layout split `LocationForm`: form kiri, peta kanan; input memakai `Input`/`Select`/`Checkbox`/`RadioGroup`, unggah file memakai `PhotoUploader` (presigned R2, maks 5) |
| Rekap & statistik | `FieldStatsPanel`: `StatCard` (SUM/AVG/COUNT) + `TypeDistributionChart`/`RegionComparisonChart` + `ExportPanel` | Tab Statistik di Direktori & halaman Analitik |

- Warna & badge status field: opsional = `Badge` outline/netral, wajib = aksen hijau (`#10B981`) seperti badge status terverifikasi; nonaktif = abu-abu.
- Form dinamis tetap satu kolom di mobile, dua kolom ≥1024px seperti form kontribusi prototype.

### 8.2 OKR & Leaderboard (`/okr`, `/okr/kelola`, `/okr/progress`, `/okr/leaderboard`)

| Halaman | Susunan | Mengikuti pola prototype |
|---------|---------|--------------------------|
| `/okr` | `PageHeader` + `StatCard` (skor wilayah, progress kuartal, KR on-track) + `RegionComparisonChart` (skor KR) | Dashboard Agregat / Deep-Dive KPI |
| `/okr/kelola` | `Tabs` (Periode · Objective & KR · Breakdown Kuartalan) + tabel + `Dialog` form; breakdown berupa 4 input target Q1–Q4 dengan ringkasan total vs target tahunan | Tab Direktori + form pengguna |
| `/okr/progress` | Tabel KR wilayah sendiri (bobot, target, capaian, progress bar, status badge) + `Dialog` isi capaian (angka, catatan, bukti URL) | Antrian Verifikasi (`VerificationDetail` + `VerifyDialog`) |
| `/okr/leaderboard` | `Tabs` **Wilayah (Provinsi)** \| **Kota/Kabupaten** + filter `RegionCascader` 1 level (provinsi) + periode (Select kuartal/tahunan) + tabel peringkat dengan medali/angka, skor, progress bar, `refreshedAt` + tombol "Segarkan" (admin pusat) | Tab Korelasi/Afiliasi di Direktori; tabel + pagination yang sama |

- Warna status OKR memakai palet status prototype: `achieved` = hijau (`#10B981`), `on_track` = hijau muda/teal, `at_risk` = amber, `off_track` = merah, `not_started` = abu-abu.
- Ikon: `Target`, `Trophy`, `TrendingUp`, `TrendingDown`, `ClipboardList` (lucide-react) — setara ikon menu prototype.
- Menu sidebar grup baru **"OKR"** (ikon `Target`) untuk role admin wilayah+; sub-menu: Ringkasan, Isi Progress, Leaderboard, Kelola (khusus pusat) — gaya item sama dengan grup Analitik.
- Grafik memakai Recharts dengan palet & ukuran font yang sama seperti `TypeDistributionChart`/`RegionComparisonChart`.

### 8.3 Checklist sebelum menambah halaman baru
- [ ] Token warna/font/radius dari §2, tanpa warna hex baru di luar palet status.
- [ ] `PageHeader` + `Topbar` title terdaftar di `MENU_TITLES`.
- [ ] Komponen dari §3.1; tidak menambah library UI/ikon lain.
- [ ] State loading (`Skeleton`), kosong, error, dan responsif ≤900px/≤640px mengikuti §5–§6.
