export type UserRole =
  | "superadmin"
  | "admin_nasional"
  | "admin_provinsi"
  | "admin_kabkota"
  | "kontributor"
  | "viewer";

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  region_code: string | null;
}

/**
 * Fase 2 (mode superadmin tanpa login):
 * Seluruh halaman & API memanggil helper terpusat ini.
 * Pada Fase 4 (Auth OTP), cukup ganti isi fungsi ini untuk membaca cookie
 * `__Host-jc_session` dari tabel `sessions` tanpa membongkar ulang halaman/API.
 */
export async function getCurrentUser(): Promise<SessionUser> {
  return {
    id: 0,
    email: "superadmin@jejakcahaya.id",
    name: "Superadmin Jejak Cahaya",
    role: "superadmin",
    region_code: null,
  };
}
