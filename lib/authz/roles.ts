/**
 * Sumber kebenaran Peran (Req 2.1). Dipakai oleh skema DB (enum `peran`),
 * matriks izin, navigasi, dan middleware. Modul ini murni (tanpa I/O).
 */
export const ROLES = [
  "Pembina",
  "Ketua_DR",
  "Pemangku_Adat",
  "Sekretaris",
  "Bendahara",
  "Kepala_Bidang",
  "Staf_Huminfo",
  "Ketua_Reka_Kerja",
  "Anggota",
  "Admin_Sistem",
] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** Label yang dibaca manusia untuk UI. */
export const ROLE_LABELS: Record<Role, string> = {
  Pembina: "Pembina Gugusdepan",
  Ketua_DR: "Ketua Dewan Racana",
  Pemangku_Adat: "Pemangku Adat",
  Sekretaris: "Sekretaris",
  Bendahara: "Bendahara",
  Kepala_Bidang: "Kepala Bidang",
  Staf_Huminfo: "Staf Huminfo",
  Ketua_Reka_Kerja: "Ketua Reka Kerja",
  Anggota: "Anggota",
  Admin_Sistem: "Admin Sistem",
};

/**
 * Urutan prioritas untuk menentukan Peran utama (Req 1.1: redirect pasca-login
 * ke portal Peran utama). Peran pertama yang dimiliki akun menjadi Peran utama.
 */
export const ROLE_PRIORITY: readonly Role[] = [
  "Pembina",
  "Ketua_DR",
  "Pemangku_Adat",
  "Sekretaris",
  "Bendahara",
  "Kepala_Bidang",
  "Staf_Huminfo",
  "Admin_Sistem",
  "Ketua_Reka_Kerja",
  "Anggota",
];

export function primaryRole(roles: readonly Role[]): Role | null {
  const owned = new Set(roles);
  return ROLE_PRIORITY.find((r) => owned.has(r)) ?? null;
}

/** Label Peran untuk kepala aplikasi, mis. "Ketua Dewan Racana · Bendahara" (Anggota disembunyikan bila ada Peran lain). */
export function roleSummary(roles: readonly Role[]): string {
  const main = primaryRole(roles);
  if (!main) return "Tanpa Peran aktif";
  const others = roles.filter((r) => r !== main && r !== "Anggota");
  return [ROLE_LABELS[main], ...others.map((r) => ROLE_LABELS[r])].join(" · ");
}
