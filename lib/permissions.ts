import type { SessionUser } from "@/lib/auth";

export class ForbiddenError extends Error {
  constructor(message = "Anda tidak memiliki izin untuk aksi ini.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export function isNationalAdmin(user: SessionUser): boolean {
  return user.role === "superadmin" || user.role === "admin_nasional";
}

export function isRegionInScope(
  userRegionCode: string,
  targetRegionCode: string | null | undefined
): boolean {
  if (!targetRegionCode) return false;
  return (
    targetRegionCode === userRegionCode ||
    targetRegionCode.startsWith(`${userRegionCode}.`)
  );
}

/**
 * Hanya mengizinkan superadmin & admin_nasional (mis. manajemen pengguna & pengaturan sistem).
 */
export function assertSuperAdmin(user: SessionUser): void {
  if (!isNationalAdmin(user)) {
    throw new ForbiddenError(
      "Akses ditolak. Fitur ini hanya untuk Superadmin / Admin Nasional."
    );
  }
}

/**
 * Hanya mengizinkan role admin (superadmin, admin_nasional, admin_provinsi, admin_kabkota)
 * untuk aksi verifikasi / moderasi. Menolak viewer dan kontributor.
 */
export function assertCanVerify(user: SessionUser): void {
  if (user.role === "viewer" || user.role === "kontributor") {
    throw new ForbiddenError(
      `Role ${user.role} tidak memiliki izin untuk melakukan verifikasi.`
    );
  }
}

/**
 * Memastikan user memiliki cakupan wilayah untuk operasi tulis.
 * - superadmin & admin_nasional: akses seluruh wilayah.
 * - admin_provinsi, admin_kabkota, kontributor: target harus persis atau sub-wilayah dari region_code user.
 * - viewer: dilarang menulis.
 */
export function assertRegionScope(
  user: SessionUser,
  targetRegionCode: string | null | undefined
): void {
  if (isNationalAdmin(user)) {
    return;
  }
  if (user.role === "viewer") {
    throw new ForbiddenError("Role viewer tidak diizinkan mengubah data.");
  }
  if (
    user.role === "admin_provinsi" ||
    user.role === "admin_kabkota" ||
    user.role === "kontributor"
  ) {
    if (!user.region_code) {
      throw new ForbiddenError("Akun wilayah Anda belum memiliki kode wilayah.");
    }
    if (!isRegionInScope(user.region_code, targetRegionCode)) {
      throw new ForbiddenError(
        `Wilayah ${targetRegionCode ?? "-"} berada di luar cakupan wilayah Anda (${user.region_code}).`
      );
    }
    return;
  }
  throw new ForbiddenError("Role Anda tidak memiliki izin untuk aksi ini.");
}

/**
 * Membatasi parameter filter wilayah (read/export) sesuai scope admin_provinsi / admin_kabkota.
 * Jika requested di luar scope atau kosong, dipaksa kembali ke user.region_code.
 */
export function resolveScopedRegionFilter(
  user: SessionUser,
  requestedRegionCode: string | null | undefined
): string | undefined {
  const cleaned = requestedRegionCode?.trim() || undefined;
  if (isNationalAdmin(user)) {
    return cleaned;
  }
  if (
    (user.role === "admin_provinsi" ||
      user.role === "admin_kabkota" ||
      user.role === "kontributor") &&
    user.region_code
  ) {
    if (cleaned && isRegionInScope(user.region_code, cleaned)) {
      return cleaned;
    }
    return user.region_code;
  }
  return cleaned;
}

/**
 * Membatasi filter prov/kab/kec (untuk /api/analytics & /api/analytics/export)
 * agar admin_provinsi dan admin_kabkota tidak bisa membaca/mengekspor data di luar wilayahnya.
 */
export function enforceAnalyticsRegionScope(
  user: SessionUser,
  params: { prov?: string; kab?: string; kec?: string }
): { prov?: string; kab?: string; kec?: string } {
  if (isNationalAdmin(user)) return params;
  if (
    (user.role === "admin_provinsi" ||
      user.role === "admin_kabkota" ||
      user.role === "kontributor") &&
    user.region_code
  ) {
    const scope = user.region_code;
    const parts = scope.split(".");
    if (parts.length === 1) {
      // Scope provinsi (mis. "32")
      return {
        prov: scope,
        kab: params.kab && isRegionInScope(scope, params.kab) ? params.kab : undefined,
        kec: params.kec && isRegionInScope(scope, params.kec) ? params.kec : undefined,
      };
    }
    if (parts.length === 2) {
      // Scope kab/kota (mis. "32.73")
      return {
        prov: parts[0],
        kab: scope,
        kec: params.kec && isRegionInScope(scope, params.kec) ? params.kec : undefined,
      };
    }
    // Scope kecamatan atau lebih spesifik
    return {
      prov: parts[0],
      kab: `${parts[0]}.${parts[1]}`,
      kec: scope,
    };
  }
  return params;
}
