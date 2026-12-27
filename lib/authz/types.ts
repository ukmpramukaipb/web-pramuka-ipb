import type { Role } from "./roles";

/** Satu penugasan Peran aktif. `bidangKode` dipakai untuk scope "-huminfo". */
export interface RoleAssignment {
  role: Role;
  bidangId: string | null;
  bidangKode: string | null;
}

/**
 * Pengguna yang sedang login beserta Peran aktifnya. Dibangun ulang pada setiap request
 * (tanpa cache lintas request) sehingga perubahan Peran berlaku pada request berikutnya (Req 2.2).
 */
export interface SessionUser {
  id: string;
  email: string;
  nama: string;
  /** Profil Anggota yang tertaut ke akun, bila ada (scope "self"). */
  anggotaId: string | null;
  assignments: readonly RoleAssignment[];
  /** Peran unik dari `assignments`. */
  roles: readonly Role[];
  /** Kegiatan yang dipimpin sebagai Ketua_Reka_Kerja (scope "-kegiatan"). */
  kegiatanIds: readonly string[];
  /** true bila sesi berasal dari mode demo (lihat README). */
  demo: boolean;
}

/** Konteks data yang dituju sebuah aksi, untuk izin ber-scope (Req 2.6). */
export interface Scope {
  bidangId?: string | null;
  kegiatanId?: string | null;
  anggotaId?: string | null;
}
