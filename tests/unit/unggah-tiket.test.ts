/**
 * Unggah langsung (murni): permintaan tiket, tanda tangan dan isi tiket (kedaluwarsa, akun lain, kategori lain,
 * diubah), path sementara, pemilihan berkas sementara usang untuk cron, ukuran dari header Storage, dan format
 * permintaan PUT peramban (header sama dengan `uploadToSignedUrl` storage-js untuk badan mentah).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createResetToken } from "@/lib/auth/reset-token";
import { signToken } from "@/lib/auth/signed-token";
import { ukuranDariRespons } from "@/lib/supabase/storage";
import { bacaTiket, buatTiket, pathSementara, periksaPermintaanTiket, pilihSementaraUsang, TIKET_TTL_MS, UMUR_SEMENTARA_MS } from "@/lib/unggah/tiket";
import { pesanTerlaluBesar, periksaNamaUkuran, UPLOAD_RULES, validateUpload } from "@/lib/validation/upload";

const mintaTiket = vi.fn();
vi.mock("@/lib/actions/unggah", () => ({ mintaTiketUnggah: (...a: unknown[]) => mintaTiket(...a) }));

const RAHASIA = "rahasia-uji-tiket-unggah-0123456789abcdef";
const USER = "00000000-0000-4000-8000-0000000000a1";
const LAIN = "00000000-0000-4000-8000-0000000000b2";
const UUID = "11111111-2222-4333-8444-555555555555";
const T0 = Date.UTC(2026, 10, 30, 3, 0, 0);
const MB = 1024 * 1024;

async function tiketUji(over: Partial<Parameters<typeof buatTiket>[0]> = {}) {
  return buatTiket({ kategori: "dokumen", kind: "pdf", nama: "Proposal Bakti.pdf", userId: USER, uuid: UUID, ...over }, T0, RAHASIA);
}

describe("permintaan tiket", () => {
  it("menerima kategori, ekstensi, dan ukuran yang sah; nama dibersihkan dan jenis dari ekstensi", () => {
    expect(periksaPermintaanTiket({ kategori: "dokumen", nama: "C:\\Users\\a\\Laporan  Akhir.PDF", ukuran: 6 * MB })).toEqual({ ok: true, kategori: "dokumen", kind: "pdf", nama: "Laporan Akhir.PDF" });
    expect(periksaPermintaanTiket({ kategori: "bukti", nama: "nota.jpeg", ukuran: 1000 })).toMatchObject({ ok: true, kind: "jpg", nama: "nota.jpeg" });
    expect(periksaPermintaanTiket({ kategori: "desain", nama: "poster.png", ukuran: 25 * MB })).toMatchObject({ ok: true, kind: "png" });
  });

  it("menolak kategori asing, ekstensi tak diizinkan, ukuran 0, dan ukuran di atas batas dengan pesan yang sama seperti validateUpload", () => {
    expect(periksaPermintaanTiket({ kategori: "publik", nama: "a.pdf", ukuran: 10 })).toMatchObject({ ok: false, pesan: expect.stringContaining("tidak dikenal") });
    expect(periksaPermintaanTiket({ kategori: "__proto__", nama: "a.pdf", ukuran: 10 })).toMatchObject({ ok: false });
    expect(periksaPermintaanTiket({ kategori: "bukti", nama: "a.pdf" })).toMatchObject({ ok: false, pesan: expect.stringContaining("tidak lengkap") });
    expect(periksaPermintaanTiket(null)).toMatchObject({ ok: false });
    expect(periksaPermintaanTiket({ kategori: "inventaris", nama: "foto.pdf", ukuran: 10 })).toEqual({ ok: false, pesan: "Tipe berkas tidak didukung. Gunakan JPG, PNG." });
    expect(periksaPermintaanTiket({ kategori: "dokumen", nama: "virus.exe", ukuran: 10 })).toMatchObject({ ok: false, pesan: expect.stringContaining("Tipe berkas tidak didukung") });
    expect(periksaPermintaanTiket({ kategori: "bukti", nama: "a.png", ukuran: 0 })).toEqual({ ok: false, pesan: "Berkas kosong. Pilih berkas lain." });
    expect(periksaPermintaanTiket({ kategori: "bukti", nama: "a.png", ukuran: 5 * MB + 1 })).toEqual({ ok: false, pesan: "Berkas terlalu besar. Ukuran maksimal 5 MB." });
    expect(periksaPermintaanTiket({ kategori: "dokumen", nama: "a.pdf", ukuran: 25 * MB + 1 })).toEqual({ ok: false, pesan: pesanTerlaluBesar("dokumen") });
    // Pesan sama dengan pemeriksaan server setelah isi berkas tersedia.
    const besar = { name: "a.png", size: 5 * MB + 1 };
    expect(validateUpload("bukti", besar, new Uint8Array())).toEqual({ ok: false, message: "Berkas terlalu besar. Ukuran maksimal 5 MB." });
    expect(periksaNamaUkuran("bukti", besar)).toEqual({ ok: false, message: "Berkas terlalu besar. Ukuran maksimal 5 MB." });
  });

  it("path sementara hanya dari segmen aman", () => {
    expect(pathSementara(USER, UUID, "pdf")).toBe(`sementara/${USER}/${UUID}.pdf`);
    expect(() => pathSementara("../dokumen", UUID, "pdf")).toThrow();
    expect(() => pathSementara(USER, "a/b", "pdf")).toThrow();
  });
});

describe("tanda tangan tiket", () => {
  it("tiket sah: bucket kategori, path sementara milik pengguna, umur 2 jam, jenis dari ekstensi", async () => {
    const { tiket, payload, jenis } = await tiketUji();
    expect(payload).toEqual({ p: "unggah", kategori: "dokumen", bucket: "dokumen", path: `sementara/${USER}/${UUID}.pdf`, userId: USER, nama: "Proposal Bakti.pdf", exp: T0 + TIKET_TTL_MS });
    expect(jenis).toBe("application/pdf");
    expect(await bacaTiket(tiket, { userId: USER, kategori: "dokumen" }, T0 + TIKET_TTL_MS, RAHASIA)).toEqual({ ok: true, tiket: payload });
    // Rute unggah lokal menerima kategori apa pun yang tercatat di tiket.
    expect(await bacaTiket(tiket, { userId: USER, kategori: null }, T0, RAHASIA)).toMatchObject({ ok: true });
    const inv = await tiketUji({ kategori: "inventaris", kind: "jpg", nama: "tenda.jpg" });
    expect(inv.payload.bucket).toBe(UPLOAD_RULES.inventaris.bucket);
  });

  it("menolak tiket kedaluwarsa, milik akun lain, dan untuk kategori lain", async () => {
    const { tiket } = await tiketUji();
    expect(await bacaTiket(tiket, { userId: USER, kategori: "dokumen" }, T0 + TIKET_TTL_MS + 1, RAHASIA)).toMatchObject({ ok: false, alasan: "kedaluwarsa", pesan: expect.stringContaining("2 jam") });
    expect(await bacaTiket(tiket, { userId: LAIN, kategori: "dokumen" }, T0, RAHASIA)).toMatchObject({ ok: false, alasan: "akun-lain" });
    // Bucket sama (dokumen), kategori berbeda: tetap ditolak karena batas dan jenisnya lain.
    expect(await bacaTiket(tiket, { userId: USER, kategori: "notulensi" }, T0, RAHASIA)).toMatchObject({ ok: false, alasan: "kategori-lain" });
    expect(await bacaTiket(tiket, { userId: USER, kategori: "bukti" }, T0, RAHASIA)).toMatchObject({ ok: false, alasan: "kategori-lain" });
  });

  it("menolak tiket yang diubah, rahasia lain, token tujuan lain, dan isi yang tidak konsisten", async () => {
    const { tiket } = await tiketUji();
    const [badan, sig] = tiket.split(".");
    const palsu = JSON.parse(Buffer.from(badan!, "base64url").toString()) as Record<string, unknown>;
    palsu.userId = LAIN;
    palsu.path = `sementara/${LAIN}/${UUID}.pdf`;
    const diubah = `${Buffer.from(JSON.stringify(palsu)).toString("base64url")}.${sig}`;
    expect(await bacaTiket(diubah, { userId: LAIN, kategori: "dokumen" }, T0, RAHASIA)).toMatchObject({ ok: false, alasan: "tidak-sah" });
    expect(await bacaTiket(`${badan}.${sig!.slice(0, -2)}AA`, { userId: USER, kategori: "dokumen" }, T0, RAHASIA)).toMatchObject({ ok: false, alasan: "tidak-sah" });
    expect(await bacaTiket(tiket, { userId: USER, kategori: "dokumen" }, T0, `${RAHASIA}-lain`)).toMatchObject({ ok: false, alasan: "tidak-sah" });
    expect(await bacaTiket("", { userId: USER, kategori: "dokumen" }, T0, RAHASIA)).toMatchObject({ ok: false, alasan: "tidak-sah" });
    expect(await bacaTiket(null, { userId: USER, kategori: "dokumen" }, T0, RAHASIA)).toMatchObject({ ok: false, alasan: "tidak-sah" });
    // Token bertanda tangan sah dengan rahasia yang sama tetapi untuk keperluan lain.
    const reset = await createResetToken(USER, T0, RAHASIA, "n1");
    expect(await bacaTiket(reset, { userId: USER, kategori: "dokumen" }, T0, RAHASIA)).toMatchObject({ ok: false, alasan: "tidak-sah" });
    // Tanda tangan sah, tetapi path keluar dari folder sementara pemiliknya atau ekstensinya tidak cocok.
    const dasar = { p: "unggah", kategori: "dokumen", bucket: "dokumen", userId: USER, nama: "a.pdf", exp: T0 + 1000 };
    for (const ganti of [{ path: `arsip/${USER}/${UUID}.pdf` }, { path: `sementara/${LAIN}/${UUID}.pdf` }, { path: `sementara/${USER}/../x.pdf` }, { path: `sementara/${USER}/${UUID}.exe` }, { nama: "a.png", path: `sementara/${USER}/${UUID}.pdf` }, { bucket: "bukti", path: `sementara/${USER}/${UUID}.pdf` }]) {
      const t = await signToken({ ...dasar, ...ganti }, RAHASIA);
      expect(await bacaTiket(t, { userId: USER, kategori: "dokumen" }, T0, RAHASIA), JSON.stringify(ganti)).toMatchObject({ ok: false, alasan: "tidak-sah" });
    }
  });
});

describe("pembersihan berkas sementara", () => {
  it("memilih berkas (bukan folder) yang dibuat lebih dari 24 jam lalu; entri tanpa waktu dibiarkan", () => {
    const now = T0;
    const iso = (msLalu: number) => new Date(now - msLalu).toISOString();
    const entri = [
      { name: "lama.pdf", id: "1", created_at: iso(UMUR_SEMENTARA_MS + 1) },
      { name: "tepat-24-jam.pdf", id: "2", created_at: iso(UMUR_SEMENTARA_MS) },
      { name: "baru.pdf", id: "3", created_at: iso(60_000) },
      { name: "folder-user", id: null, created_at: null },
      { name: "hanya-updated.png", id: "4", created_at: null, updated_at: iso(3 * UMUR_SEMENTARA_MS) },
      { name: "tanpa-waktu.png", id: "5" },
      { name: "waktu-rusak.png", id: "6", created_at: "bukan tanggal" },
    ];
    expect(pilihSementaraUsang(entri, now)).toEqual(["lama.pdf", "hanya-updated.png"]);
    expect(pilihSementaraUsang(entri, now, 30_000)).toEqual(["lama.pdf", "tepat-24-jam.pdf", "baru.pdf", "hanya-updated.png"]);
    expect(pilihSementaraUsang([], now)).toEqual([]);
  });
});

describe("ukuran dari jawaban Storage", () => {
  const res = (status: number, headers: Record<string, string>) => ({ status, headers: new Headers(headers) });
  it("206 memakai total di Content-Range; 200 memakai Content-Length kecuali terkompresi", () => {
    expect(ukuranDariRespons(res(206, { "content-range": "bytes 0-15/6291456", "content-length": "16" }))).toBe(6291456);
    expect(ukuranDariRespons(res(206, { "content-range": "bytes 0-15/*" }))).toBeNull();
    expect(ukuranDariRespons(res(200, { "content-length": "1234" }))).toBe(1234);
    expect(ukuranDariRespons(res(200, { "content-length": "1234", "content-encoding": "gzip" }))).toBeNull();
    expect(ukuranDariRespons(res(200, {}))).toBeNull();
  });
});

describe("unggah dari peramban", () => {
  interface Kiriman {
    metode: string;
    url: string;
    header: Record<string, string>;
    badan: unknown;
  }
  const kiriman: Kiriman[] = [];
  let jawab: { status: number; teks: string } | "putus" = { status: 200, teks: '{"Key":"dokumen/sementara/x.pdf"}' };

  class XhrPalsu {
    status = 0;
    responseText = "";
    upload: { onprogress: ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = { onprogress: null };
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    ontimeout: (() => void) | null = null;
    onabort: (() => void) | null = null;
    private k: Kiriman = { metode: "", url: "", header: {}, badan: null };
    open(metode: string, url: string) {
      this.k.metode = metode;
      this.k.url = url;
    }
    setRequestHeader(nama: string, nilai: string) {
      this.k.header[nama.toLowerCase()] = nilai;
    }
    abort() {
      this.onabort?.();
    }
    send(badan: unknown) {
      this.k.badan = badan;
      kiriman.push(this.k);
      queueMicrotask(() => {
        this.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 });
        if (jawab === "putus") return this.onerror?.();
        this.status = jawab.status;
        this.responseText = jawab.teks;
        this.onload?.();
      });
    }
  }

  beforeEach(() => {
    kiriman.length = 0;
    jawab = { status: 200, teks: '{"Key":"dokumen/sementara/x.pdf"}' };
    mintaTiket.mockReset();
    vi.stubGlobal("XMLHttpRequest", XhrPalsu);
  });
  afterEach(() => vi.unstubAllGlobals());

  const URL_SUPABASE = "https://contoh.supabase.co/storage/v1/object/upload/sign/dokumen/sementara/u/x.pdf?token=abc";

  it("PUT badan mentah ke URL tiket dengan header content-type, x-upsert, dan cache-control; hasilnya tiket", async () => {
    const { unggahLangsung } = await import("@/lib/unggah/klien");
    mintaTiket.mockResolvedValue({ ok: true, tiket: "TIKET", unggah: { url: URL_SUPABASE, metode: "PUT", jenis: "application/pdf" } });
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], "laporan.pdf", { type: "" });
    const kemajuan: number[] = [];
    await expect(unggahLangsung("dokumen", file, (p) => kemajuan.push(p))).resolves.toBe("TIKET");
    expect(mintaTiket).toHaveBeenCalledWith({ kategori: "dokumen", nama: "laporan.pdf", ukuran: 5 });
    expect(kiriman).toHaveLength(1);
    expect(kiriman[0]).toEqual({ metode: "PUT", url: URL_SUPABASE, header: { "content-type": "application/pdf", "x-upsert": "false", "cache-control": "max-age=3600" }, badan: file });
    expect(kemajuan).toEqual([50, 100]);
  });

  it("memetakan kegagalan ke pesan Bahasa Indonesia", async () => {
    const { unggahLangsung, pesanGagalUnggah, PESAN_TERPUTUS } = await import("@/lib/unggah/klien");
    const file = new File([new Uint8Array(10)], "nota.png", { type: "image/png" });
    mintaTiket.mockResolvedValue({ ok: true, tiket: "T", unggah: { url: "/api/unggah/lokal?tiket=T", metode: "PUT", jenis: "image/png" } });

    jawab = "putus";
    await expect(unggahLangsung("bukti", file)).rejects.toThrow(PESAN_TERPUTUS);
    // Supabase menjawab 400 dengan statusCode "413" di badan JSON.
    jawab = { status: 400, teks: '{"statusCode":"413","error":"Payload too large","message":"The object exceeded the maximum allowed size"}' };
    await expect(unggahLangsung("bukti", file)).rejects.toThrow("Berkas terlalu besar. Ukuran maksimal 5 MB.");
    jawab = { status: 413, teks: "" };
    await expect(unggahLangsung("dokumen", file)).rejects.toThrow("Berkas terlalu besar. Ukuran maksimal 25 MB.");
    // Pesan dari rute unggah lokal dipakai apa adanya.
    jawab = { status: 403, teks: '{"ok":false,"pesan":"Berkas ini diunggah dari akun lain. Unggah ulang berkasnya dari akun Anda."}' };
    await expect(unggahLangsung("bukti", file)).rejects.toThrow("Berkas ini diunggah dari akun lain. Unggah ulang berkasnya dari akun Anda.");

    mintaTiket.mockResolvedValue({ ok: false, pesan: "Terlalu banyak unggahan dalam satu jam. Coba lagi nanti." });
    await expect(unggahLangsung("bukti", file)).rejects.toThrow("Terlalu banyak unggahan dalam satu jam. Coba lagi nanti.");
    mintaTiket.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(unggahLangsung("bukti", file)).rejects.toThrow(PESAN_TERPUTUS);

    expect(pesanGagalUnggah("bukti", 400, '{"statusCode":"403","error":"Unauthorized","message":"jwt expired"}')).toContain("tidak berlaku");
    expect(pesanGagalUnggah("bukti", 400, '{"statusCode":"409","error":"Duplicate","message":"The resource already exists"}')).toContain("sudah terunggah");
    expect(pesanGagalUnggah("bukti", 503, "")).toContain("bermasalah");
    expect(pesanGagalUnggah("bukti", 0, "")).toBe(PESAN_TERPUTUS);
  });
});
