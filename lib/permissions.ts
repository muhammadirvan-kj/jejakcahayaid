import type { SessionUser } from "@/lib/auth";

export class ForbiddenError extends Error {
  constructor(message = "Anda tidak memiliki izin untuk aksi ini.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/**
 * Memastikan user memiliki cakupan wilayah untuk operasi tulis.
 * - superadmin & admin_nasional: akses seluruh wilayah.
 * - admin_provinsi & admin_kabkota: region_code target harus diawali region_code user.
 * - viewer: dilarang menulis.
 */
export function assertRegionScope(
  user: SessionUser,
  targetRegionCode: string | null | undefined
): void {
  if (user.role === "superadmin" || user.role === "admin_nasional") {
    return;
  }
  if (user.role === "viewer") {
    throw new ForbiddenError("Role viewer tidak diizinkan mengubah data.");
  }
  if (user.role === "admin_provinsi" || user.role === "admin_kabkota") {
    if (!user.region_code) {
      throw new ForbiddenError("Akun admin wilayah belum memiliki kode wilayah.");
    }
    if (!targetRegionCode || !targetRegionCode.startsWith(user.region_code)) {
      throw new ForbiddenError(
        `Wilayah ${targetRegionCode ?? "-"} berada di luar cakupan wilayah Anda (${user.region_code}).`
      );
    }
  }
}
