/** Perhitungan perubahan wizard Ganti Kepengurusan (lib/services/organisasi/rencana.ts), modul murni. */
import { describe, expect, it } from "vitest";
import { adaBlokir, hitungPerubahan, INTI_KOSONG, type IsiRencana, type KeadaanSaatIni, saranPeriode } from "@/lib/services/organisasi/rencana";
import { pendaftaranEfektif } from "@/lib/services/organisasi/jadwal-pendaftaran";

const keadaan: KeadaanSaatIni = {
  hariIni: "2026-12-27",
  periodeAktif: { id: "p1", nama: "2025/2026", mulai: "2025-12-14" },
  namaPeriode: ["2024/2025", "2025/2026"],
  bidangAktif: [
    { id: "b-hum", kode: "huminfo", nama: "Huminfo" },
    { id: "b-ppm", kode: "ppm", nama: "PPM" },
  ],
  peran: [
    { userId: "u-ketua", role: "Ketua_DR", bidangId: null },
    { userId: "u-ketua", role: "Anggota", bidangId: null },
    { userId: "u-sek", role: "Sekretaris", bidangId: null },
    { userId: "u-sek", role: "Anggota", bidangId: null },
    { userId: "u-kabid", role: "Kepala_Bidang", bidangId: "b-hum" },
    { userId: "u-kabid", role: "Anggota", bidangId: null },
    { userId: "u-citra", role: "Anggota", bidangId: null },
    { userId: "u-pembina", role: "Pembina", bidangId: null },
    { userId: "u-admin", role: "Admin_Sistem", bidangId: null },
    { userId: "u-reka", role: "Ketua_Reka_Kerja", bidangId: null },
  ],
  akun: [
    { id: "u-ketua", nama: "Raka", status: "aktif" },
    { id: "u-sek", nama: "Nadia", status: "aktif" },
    { id: "u-kabid", nama: "Sekar", status: "aktif" },
    { id: "u-citra", nama: "Citra", status: "aktif" },
    { id: "u-pembina", nama: "Pak Hendra", status: "aktif" },
    { id: "u-admin", nama: "Admin", status: "aktif" },
    { id: "u-reka", nama: "Dimas", status: "aktif" },
  ],
  anggota: [
    { anggotaId: "a-ketua", userId: "u-ketua", nama: "Raka", bidangId: null },
    { anggotaId: "a-sek", userId: "u-sek", nama: "Nadia", bidangId: null },
    { anggotaId: "a-kabid", userId: "u-kabid", nama: "Sekar", bidangId: "b-hum" },
    { anggotaId: "a-citra", userId: "u-citra", nama: "Citra", bidangId: "b-ppm" },
    { anggotaId: "a-reka", userId: "u-reka", nama: "Dimas", bidangId: null },
    { anggotaId: "a-tanpa", userId: null, nama: "Tanpa Akun", bidangId: null },
  ],
};

const rencana = (over: Partial<IsiRencana> = {}): IsiRencana => ({
  periode: { nama: "2026/2027", mulai: "2027-01-01", selesai: "2027-12-31" },
  inti: { ...INTI_KOSONG, Ketua_DR: "a-citra", Sekretaris: "a-sek" },
  bidang: [
    { kode: "huminfo", nama: "Huminfo", kepala: "a-ketua", staf: ["a-kabid"] },
    { kode: "ppm", nama: "PPM", kepala: null, staf: [] },
  ],
  admin: { tambah: [], lepas: [] },
  ...over,
});

describe("hitungPerubahan", () => {
  it("mengelompokkan orang menjadi baru, berganti, tetap, dan selesai", () => {
    const p = hitungPerubahan(rencana(), keadaan);
    const per = Object.fromEntries(p.baris.map((b) => [b.nama, b]));
    expect(per.Citra).toMatchObject({ keadaan: "berganti", sebelum: ["Staf PPM"], sesudah: ["Ketua Dewan Racana"] });
    expect(per.Raka).toMatchObject({ keadaan: "berganti", sebelum: ["Ketua Dewan Racana"], sesudah: ["Kepala Bidang Huminfo"] });
    expect(per.Nadia).toMatchObject({ keadaan: "tetap" });
    expect(per.Sekar).toMatchObject({ keadaan: "berganti", sebelum: ["Kepala Bidang Huminfo"], sesudah: ["Staf Huminfo"] });
    expect(per.Dimas).toMatchObject({ keadaan: "selesai", sebelum: ["Ketua Reka Kerja"], sesudah: [] });
    expect(p.rekaKerjaBerakhir).toBe(1);
    // Anggota dan Pembina tidak berubah.
    expect(p.tetap).toEqual({ anggota: 4, pembina: 1 });
    expect(p.baris.find((b) => b.nama === "Pak Hendra")).toBeUndefined();
    expect(adaBlokir(p)).toBe(false);
    expect(p.masalah.some((m) => m.pesan.includes("Bendahara belum dipilih"))).toBe(true);
  });

  it("menolak bila tidak ada Ketua, ada orang tanpa akun, atau nama periode sudah dipakai", () => {
    const p = hitungPerubahan(rencana({ periode: { nama: "2025/2026", mulai: "2025-01-01", selesai: "2025-12-31" }, inti: { ...INTI_KOSONG, Bendahara: "a-tanpa" } }), keadaan);
    const blokir = p.masalah.filter((m) => m.tingkat === "blokir").map((m) => m.pesan).join(" | ");
    expect(blokir).toMatch(/Pilih Ketua Dewan Racana/);
    expect(blokir).toMatch(/sudah dipakai/);
    expect(blokir).toMatch(/harus setelah 2025-12-14/);
    expect(blokir).toMatch(/belum punya akun: Tanpa Akun/);
    expect(p.tanpaAkun).toEqual([{ anggotaId: "a-tanpa", nama: "Tanpa Akun" }]);
  });

  it("staf tanpa akun tidak menghalangi; staf Huminfo tanpa akun hanya diberi peringatan", () => {
    const p = hitungPerubahan(
      rencana({
        bidang: [
          { kode: "huminfo", nama: "Huminfo", kepala: "a-ketua", staf: ["a-tanpa"] },
          { kode: "ppm", nama: "PPM", kepala: null, staf: [] },
        ],
      }),
      keadaan,
    );
    expect(adaBlokir(p)).toBe(false);
    expect(p.tanpaAkun).toEqual([]);
    expect(p.masalah.some((m) => m.tingkat === "peringatan" && /Staf Huminfo yang belum punya akun \(Tanpa Akun\)/.test(m.pesan))).toBe(true);
  });

  it("tidak pernah membiarkan Admin Sistem habis", () => {
    const lepasSaja = hitungPerubahan(rencana({ admin: { tambah: [], lepas: ["u-admin"] } }), keadaan);
    expect(lepasSaja.masalah.some((m) => m.tingkat === "blokir" && /minimal satu Admin Sistem/.test(m.pesan))).toBe(true);
    const serahTerima = hitungPerubahan(rencana({ admin: { tambah: ["u-citra"], lepas: ["u-admin"] } }), keadaan);
    expect(adaBlokir(serahTerima)).toBe(false);
    expect(serahTerima.admin).toEqual({ sebelum: ["Admin"], sesudah: ["Citra"] });
  });

  it("Admin nonaktif tidak dihitung sebagai penerus", () => {
    const k = { ...keadaan, akun: keadaan.akun.map((a) => (a.id === "u-citra" ? { ...a, status: "nonaktif" as const } : a)) };
    const p = hitungPerubahan(rencana({ admin: { tambah: ["u-citra"], lepas: ["u-admin"] } }), k);
    expect(adaBlokir(p)).toBe(true);
  });
});

describe("saranPeriode", () => {
  it("mulai sehari setelah periode aktif berakhir, lama satu tahun", () => {
    expect(saranPeriode("2026-12-31", "2026-12-27")).toEqual({ nama: "2027/2028", mulai: "2027-01-01", selesai: "2027-12-31" });
    expect(saranPeriode("2025-06-30", "2026-03-01")).toEqual({ nama: "2026/2027", mulai: "2026-03-01", selesai: "2027-02-28" });
  });
});

describe("pendaftaranEfektif (jadwal buka/tutup)", () => {
  const j = { buka: "2027-01-10", tutup: "2027-01-31" };
  it("mengikuti jadwal lalu tombol manual", () => {
    expect(pendaftaranEfektif(true, j, "2027-01-09")).toBe(false);
    expect(pendaftaranEfektif(false, j, "2027-01-10")).toBe(true);
    expect(pendaftaranEfektif(false, j, "2027-01-31")).toBe(true);
    expect(pendaftaranEfektif(true, j, "2027-02-01")).toBe(false);
    expect(pendaftaranEfektif(true, { buka: null, tutup: "2027-01-31" }, "2027-01-15")).toBe(true);
    expect(pendaftaranEfektif(false, { buka: null, tutup: null }, "2027-01-15")).toBe(false);
  });
});
