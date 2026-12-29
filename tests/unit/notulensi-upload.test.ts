/**
 * Aturan lampiran notulensi Risalah_Rapat (murni): kategori unggah `notulensi` (PDF/DOCX/JPG/PNG ≤ 4 MB, tipe dari
 * magic bytes), aturan "isi atau lampiran", skema formulir, dan pembersihan nama berkas.
 */
import { describe, expect, it } from "vitest";
import { periksaIsiRisalah, PESAN_RISALAH_KOSONG, risalahSchema } from "@/lib/validation/rapat";
import { acceptAttribute, bersihkanNamaBerkas, UPLOAD_RULES, validateUpload } from "@/lib/validation/upload";

const MB = 1024 * 1024;
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]);
const ZIP = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0, 0, 0]);
const EXE = new Uint8Array([0x4d, 0x5a, 0x90, 0, 0, 0, 0, 0]);
const RAPAT_ID = "00000000-0000-4000-8400-000000000001";

describe("kategori unggah notulensi", () => {
  it("bucket privat dokumen, maksimal 4 MB, hanya PDF, DOCX, JPG, PNG", () => {
    expect(UPLOAD_RULES.notulensi).toEqual({ bucket: "dokumen", maxBytes: 4 * MB, kinds: ["pdf", "docx", "jpg", "png"] });
    expect(acceptAttribute("notulensi")).toBe(".pdf,.docx,.jpg,.jpeg,.png");
  });

  it("menerima jenis yang diizinkan bila magic bytes cocok dengan ekstensi", () => {
    expect(validateUpload("notulensi", { name: "notulen.pdf", size: 1000 }, PDF)).toMatchObject({ ok: true, kind: "pdf", mime: "application/pdf" });
    expect(validateUpload("notulensi", { name: "notulen.docx", size: 1000 }, ZIP)).toMatchObject({ ok: true, kind: "docx" });
    expect(validateUpload("notulensi", { name: "foto.jpg", size: 1000 }, JPG)).toMatchObject({ ok: true, kind: "jpg" });
    expect(validateUpload("notulensi", { name: "foto.JPEG", size: 1000 }, JPG)).toMatchObject({ ok: true, kind: "jpg" });
    expect(validateUpload("notulensi", { name: "foto.png", size: 1000 }, PNG)).toMatchObject({ ok: true, kind: "png" });
  });

  it("menolak jenis lain dan berkas yang isinya tidak cocok dengan ekstensinya", () => {
    const tolak = "Tipe berkas tidak didukung. Gunakan PDF, DOCX, JPG, PNG.";
    expect(validateUpload("notulensi", { name: "rekap.xlsx", size: 1000 }, ZIP)).toEqual({ ok: false, message: tolak });
    expect(validateUpload("notulensi", { name: "slide.pptx", size: 1000 }, ZIP)).toEqual({ ok: false, message: tolak });
    expect(validateUpload("notulensi", { name: "notulen.pdf", size: 1000 }, EXE)).toEqual({ ok: false, message: tolak });
    expect(validateUpload("notulensi", { name: "notulen.pdf", size: 1000 }, PNG)).toEqual({ ok: false, message: tolak });
    expect(validateUpload("notulensi", { name: "notulen.docx", size: 1000 }, PDF)).toEqual({ ok: false, message: tolak });
  });

  it("batas ukuran tepat 4 MB (di bawah batas badan permintaan Vercel)", () => {
    expect(validateUpload("notulensi", { name: "notulen.pdf", size: 4 * MB }, PDF).ok).toBe(true);
    expect(validateUpload("notulensi", { name: "notulen.pdf", size: 4 * MB + 1 }, PDF)).toEqual({ ok: false, message: "Berkas terlalu besar. Ukuran maksimal 4 MB." });
    expect(validateUpload("notulensi", { name: "notulen.pdf", size: 0 }, PDF).ok).toBe(false);
    expect(UPLOAD_RULES.notulensi.maxBytes).toBeLessThan(4.5 * MB);
  });
});

describe("aturan isi atau lampiran", () => {
  it("teks saja, berkas saja, atau keduanya sah; keduanya kosong ditolak", () => {
    expect(periksaIsiRisalah("", false)).toBe(PESAN_RISALAH_KOSONG);
    expect(periksaIsiRisalah("   \n ", false)).toBe(PESAN_RISALAH_KOSONG);
    expect(PESAN_RISALAH_KOSONG).toBe("Tulis isi risalah atau lampirkan berkas notulensi.");
    expect(periksaIsiRisalah("Rapat dibuka pukul 19.30 dan kuorum tercapai.", false)).toBeNull();
    expect(periksaIsiRisalah("", true)).toBeNull();
    expect(periksaIsiRisalah("Terlampir", true)).toBeNull();
    expect(periksaIsiRisalah("Rapat dibuka pukul 19.30 dan kuorum tercapai.", true)).toBeNull();
  });

  it("tanpa lampiran, teks tetap minimal 10 karakter", () => {
    expect(periksaIsiRisalah("Pendek", false)).toBe("Risalah wajib diisi (min. 10 karakter)");
  });

  it("skema formulir: isi boleh kosong, centang Hapus lampiran ini dibaca sebagai boolean", () => {
    expect(risalahSchema.parse({ rapatId: RAPAT_ID })).toMatchObject({ isi: "", hapusLampiran: false, terbitkan: false, tindakLanjut: [] });
    expect(risalahSchema.parse({ rapatId: RAPAT_ID, isi: "  isi  ", hapusLampiran: "on" })).toMatchObject({ isi: "isi", hapusLampiran: true });
    expect(risalahSchema.safeParse({ rapatId: RAPAT_ID, isi: "x".repeat(20001) }).success).toBe(false);
  });
});

describe("nama berkas lampiran", () => {
  it("membuang folder, karakter kendali, dan tanda kutip; merapikan spasi", () => {
    expect(bersihkanNamaBerkas("C:\\fakepath\\notulen.pdf")).toBe("notulen.pdf");
    expect(bersihkanNamaBerkas("folder/sub/notulen.pdf")).toBe("notulen.pdf");
    expect(bersihkanNamaBerkas('Notulen "BPH"\r\n Oktober.pdf')).toBe("Notulen BPH Oktober.pdf");
    expect(bersihkanNamaBerkas("  rapat    pimpinan.docx  ")).toBe("rapat pimpinan.docx");
    expect(bersihkanNamaBerkas("Évaluasi rapat ✅.pdf")).toBe("Évaluasi rapat ✅.pdf");
  });

  it("nama kosong memakai cadangan; nama panjang dipotong dengan ekstensi tetap", () => {
    expect(bersihkanNamaBerkas("\u0000\u0007", "notulensi.pdf")).toBe("notulensi.pdf");
    const panjang = bersihkanNamaBerkas(`${"a".repeat(300)}.pdf`);
    expect(panjang).toHaveLength(120);
    expect(panjang.endsWith(".pdf")).toBe(true);
  });
});
