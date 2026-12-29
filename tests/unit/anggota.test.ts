/**
 * Unit test modul Anggota (tugas 10.5, Req 3.2, 3.3, 3.4): label masa jenjang (Tamu > 3 bulan, Calon Pandega > 2 tahun),
 * tanggal pelantikan, serta riwayat jenjang yang tercatat saat jenjang diubah (mode demo).
 */
import { beforeEach, describe, expect, it } from "vitest";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import { ForbiddenError } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import { BUTIR_SKU, kolomPelantikan, labelMasaJenjang, LABEL_MASA, RINCIAN_KEAGAMAAN_SKU, tambahBulan } from "@/lib/domain/jenjang";
import { sahkanButirSchema } from "@/lib/validation/anggota-form";
import { AksiDitolakError } from "@/lib/services/errors";
import { detailAnggota, tanggalPelantikanSaatIni, ubahJenjang } from "@/lib/services/anggota";
import { anggotaRepo } from "@/lib/services/anggota/repo";
import { resetDemoStore } from "@/lib/services/demo/store";
import { hariIni } from "@/lib/services/organisasi/types";

describe("tambahBulan", () => {
  it("menjumlah bulan kalender dan menjepit ke akhir bulan", () => {
    expect(tambahBulan("2026-01-15", 3)).toBe("2026-04-15");
    expect(tambahBulan("2026-01-31", 1)).toBe("2026-02-28");
    expect(tambahBulan("2024-01-31", 1)).toBe("2024-02-29");
    expect(tambahBulan("2025-11-30", 3)).toBe("2026-02-28");
    expect(tambahBulan("2024-03-10", 24)).toBe("2026-03-10");
  });
});

describe("label masa jenjang (Req 3.3, 3.4)", () => {
  it("Tamu Racana: tepat 3 bulan belum lewat, sehari setelahnya lewat", () => {
    expect(labelMasaJenjang("tamu", "2026-01-15", "2026-04-15")).toBeNull();
    expect(labelMasaJenjang("tamu", "2026-01-15", "2026-04-16")).toBe("lewat_tamu");
    expect(labelMasaJenjang("tamu", "2026-01-15", "2026-01-15")).toBeNull();
  });

  it("Calon Pandega: tepat 2 tahun belum lewat, sehari setelahnya lewat", () => {
    expect(labelMasaJenjang("calon_pandega", "2024-03-10", "2026-03-10")).toBeNull();
    expect(labelMasaJenjang("calon_pandega", "2024-03-10", "2026-03-11")).toBe("lewat_calon");
  });

  it("Pandega tidak pernah berlabel lewat masa; tanpa tanggal tidak dapat dinilai", () => {
    expect(labelMasaJenjang("pandega", "2000-01-01", "2030-01-01")).toBeNull();
    expect(labelMasaJenjang("tamu", null, "2030-01-01")).toBeNull();
    expect(labelMasaJenjang("calon_pandega", null, "2030-01-01")).toBeNull();
  });

  it("teks label sesuai Req 3.3 dan 3.4", () => {
    expect(LABEL_MASA.lewat_tamu).toBe("Melewati masa Tamu Racana");
    expect(LABEL_MASA.lewat_calon).toBe("Melewati masa Calon Pandega");
  });

  it("kolomPelantikan memetakan jenjang ke kolom tanggal; tanggalPelantikanSaatIni mengambil kolom jenjang aktif", () => {
    expect(kolomPelantikan("tamu")).toBe("tglPelantikanTamu");
    expect(kolomPelantikan("calon_pandega")).toBe("tglPelantikanCalon");
    expect(kolomPelantikan("pandega")).toBe("tglPelantikanPandega");
    expect(
      tanggalPelantikanSaatIni({ jenjang: "calon_pandega", tglPelantikanTamu: "2024-01-01", tglPelantikanCalon: "2024-06-01", tglPelantikanPandega: null }),
    ).toBe("2024-06-01");
  });
});

describe("katalog SKU Pandega (Kepkwarnas 198/2011, Lampiran IV)", () => {
  it("24 butir unik sesuai urutan resmi, rincian butir 1 untuk lima agama", () => {
    expect(BUTIR_SKU).toHaveLength(24);
    expect(new Set(BUTIR_SKU).size).toBe(24);
    expect(BUTIR_SKU[0]).toBe("Menjalankan syarat keagamaan sesuai agama yang dianut");
    expect(BUTIR_SKU[18]).toBe("Mengikuti Kursus Pembina Pramuka Mahir Tingkat Dasar (KMD)");
    expect(BUTIR_SKU[23]).toBe("Melakukan perencanaan dan pengelolaan perkemahan serta pengembaraan selama 3 hari berturut-turut");
    expect(RINCIAN_KEAGAMAAN_SKU.map((r) => [r.agama, r.butir.length])).toEqual([
      ["Islam", 7],
      ["Katolik", 3],
      ["Protestan", 4],
      ["Hindu", 8],
      ["Buddha", 6],
    ]);
  });

  it("pengesahan hanya menerima teks butir katalog baru", () => {
    const dasar = { anggotaId: "00000000-0000-4000-8000-000000000001", jenis: "sku", tanggalSah: "2026-01-10" };
    expect(sahkanButirSchema.safeParse({ ...dasar, butir: BUTIR_SKU[13] }).success).toBe(true);
    expect(sahkanButirSchema.safeParse({ ...dasar, butir: "Mengelola perkemahan" }).success).toBe(false);
  });

  it("data demo: Pandega punya 24 butir SKU, semuanya disahkan sebelum pelantikan Pandega", async () => {
    resetDemoStore();
    const pandega = (await anggotaRepo().listAll({ jenjang: "pandega" })).filter((a) => a.tglPelantikanPandega);
    expect(pandega.length).toBeGreaterThan(0);
    const progres = await anggotaRepo().progres(pandega.map((a) => a.id));
    for (const a of pandega) {
      const sku = progres.filter((p) => p.anggotaId === a.id && p.jenis === "sku");
      expect(sku.map((p) => p.butir).sort(), a.nama).toEqual([...BUTIR_SKU].sort());
      for (const p of sku) expect(p.tanggalSah! < a.tglPelantikanPandega!, `${a.nama}: ${p.tanggalSah}`).toBe(true);
    }
  });
});

describe("riwayat jenjang tercatat saat jenjang diubah (Req 3.2)", () => {
  const sesi = (email: string) => demoSessionUser(findDemoUserByEmail(email)!);
  beforeEach(() => resetDemoStore());

  async function anggotaTamu() {
    const semua = await anggotaRepo().listAll({ status: ["aktif", "nonaktif"] } as never);
    const a = semua.find((x) => x.jenjang === "tamu");
    expect(a, "seed memuat Tamu Racana aktif").toBeTruthy();
    return a!;
  }

  it("Sekretaris menaikkan jenjang: tanggal pelantikan, riwayat, dan labelnya tercatat", async () => {
    const a = await anggotaTamu();
    const sebelum = await anggotaRepo().riwayat(a.id);
    const tanggal = hariIni();
    await ubahJenjang(sesi("sekretaris@demo.racana-ipb.id"), { anggotaId: a.id, jenjangBaru: "calon_pandega", tanggal });
    const sesudah = await anggotaRepo().get(a.id);
    expect(sesudah!.jenjang).toBe("calon_pandega");
    expect(sesudah!.tglPelantikanCalon).toBe(tanggal);
    const riwayat = await anggotaRepo().riwayat(a.id);
    expect(riwayat).toHaveLength(sebelum.length + 1);
    const idLama = new Set(sebelum.map((r) => r.id));
    const baru = riwayat.filter((r) => !idLama.has(r.id));
    expect(baru).toHaveLength(1);
    expect(baru[0]).toMatchObject({ jenjangLama: "tamu", jenjangBaru: "calon_pandega", tanggal, anggotaId: a.id });
  });

  it("menolak tanggal masa depan, jenjang yang sama, dan Peran tanpa hak tulis", async () => {
    const a = await anggotaTamu();
    const sekretaris = sesi("sekretaris@demo.racana-ipb.id");
    const besok = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    await expect(ubahJenjang(sekretaris, { anggotaId: a.id, jenjangBaru: "calon_pandega", tanggal: besok })).rejects.toBeInstanceOf(AksiDitolakError);
    await expect(ubahJenjang(sekretaris, { anggotaId: a.id, jenjangBaru: "tamu", tanggal: hariIni() })).rejects.toBeInstanceOf(AksiDitolakError);
    await expect(ubahJenjang(sesi("bendahara@demo.racana-ipb.id"), { anggotaId: a.id, jenjangBaru: "calon_pandega", tanggal: hariIni() })).rejects.toBeInstanceOf(ForbiddenError);
    expect((await anggotaRepo().get(a.id))!.jenjang).toBe("tamu");
  });

  it("detail Anggota memuat riwayat jenjang untuk pembaca yang berhak", async () => {
    const a = await anggotaTamu();
    await ubahJenjang(sesi("sekretaris@demo.racana-ipb.id"), { anggotaId: a.id, jenjangBaru: "calon_pandega", tanggal: hariIni() });
    const d = (await detailAnggota(sesi("sekretaris@demo.racana-ipb.id"), a.id)) as unknown as { riwayat?: { jenjangBaru: string }[] };
    expect(d.riwayat?.some((r) => r.jenjangBaru === "calon_pandega")).toBe(true);
  });
});
