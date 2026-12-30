/**
 * Integrasi unggah langsung pada mode demo (tanpa jaringan): tiket (`mintaTiketUnggah`, batas per jam), rute
 * `PUT /api/unggah/lokal`, cabang `berkasDariForm` (penanda, File langsung, tiket, penolakan isi), dan setiap Server
 * Action berkas yang tetap menerima File langsung sekaligus menerima tiket.
 */
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { PUT } from "@/app/api/unggah/lokal/route";
import { aksiAjukanRequest, aksiUnggahVersi } from "@/lib/actions/desain";
import { aksiBuatSuratKeluar, aksiCatatSuratMasuk, aksiLampirkanBerkasSurat, aksiUnggahDokumen, aksiUnggahLpj } from "@/lib/actions/dokumen";
import { aksiTambahBarang, aksiUbahBarang } from "@/lib/actions/inventaris";
import { aksiTambahLaporan } from "@/lib/actions/kegiatan";
import { aksiCairkanPengajuan, aksiCatatTransaksi, aksiLampirkanBukti, aksiUnggahBuktiIuran } from "@/lib/actions/keuangan";
import { aksiAjukanIzin, aksiSimpanRisalah } from "@/lib/actions/rapat";
import { mintaTiketUnggah } from "@/lib/actions/unggah";
import { kosongkanBatasMemori } from "@/lib/auth/batas-store";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import * as sesiModul from "@/lib/authz/session";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { TINGKAT_AKSES } from "@/lib/domain/dokumen";
import { HARI_MS, kunciTanggalWIB } from "@/lib/domain/waktu";
import type { ActionState } from "@/lib/services/action-state";
import { DEMO_BARANG } from "@/lib/services/demo/seed/inventaris";
import { DEMO_KEGIATAN } from "@/lib/services/demo/seed/kegiatan";
import { DEMO_BUKU_KAS } from "@/lib/services/demo/seed/keuangan";
import { DEMO_BIDANG } from "@/lib/services/demo/seed/organisasi";
import { daftarKoleksiDemo, resetDemoStore } from "@/lib/services/demo/store";
import { ajukanRequest, bukaBerkasDesain, daftarPengerja, mulaiKerjakan, opsiUntukPemohon, terimaRequest } from "@/lib/services/desain";
import { desainRepo } from "@/lib/services/desain/repo";
import { bukaBerkasDokumen, buatSuratKeluar } from "@/lib/services/dokumen";
import { dokumenRepo } from "@/lib/services/dokumen/repo";
import { AksiDitolakError } from "@/lib/services/errors";
import { bukaFotoBarang } from "@/lib/services/inventaris";
import { inventarisRepo } from "@/lib/services/inventaris/repo";
import { kegiatanRepo } from "@/lib/services/kegiatan/repo";
import { ajukanDana, catatTransaksi, putusPengajuan } from "@/lib/services/keuangan";
import { ambilBukti } from "@/lib/services/keuangan/berkas";
import { buatTagihanIuranBulanan } from "@/lib/services/keuangan/cron";
import { keuanganRepo } from "@/lib/services/keuangan/repo";
import { organisasiRepo } from "@/lib/services/organisasi/repo";
import { buatRapat } from "@/lib/services/rapat";
import { bukaNotulensi } from "@/lib/services/rapat/notulensi";
import { rapatRepo } from "@/lib/services/rapat/repo";
import { tugasRepo } from "@/lib/services/tugas/repo";
import { banyakBerkasDariForm, berkasDariForm, PESAN_BATAS_UNGGAH, terbitkanTiketUnggah } from "@/lib/services/unggah";
import { keInputWaktuWIB } from "@/lib/validation/rapat";
import type { UploadCategory } from "@/lib/validation/upload";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const sesi = (email: string): SessionUser => demoSessionUser(findDemoUserByEmail(email)!);
const sekretaris = sesi("sekretaris@demo.racana-ipb.id");
const bendahara = sesi("bendahara@demo.racana-ipb.id");
const ketua = sesi("ketua@demo.racana-ipb.id");
const citra = sesi("anggota@demo.racana-ipb.id");
const reka = sesi("reka@demo.racana-ipb.id");
const andika = sesi("kabid.ppm@demo.racana-ipb.id");
const kepalaHuminfo = sesi("kabid.huminfo@demo.racana-ipb.id");
const stafHuminfo = sesi("huminfo@demo.racana-ipb.id");

const MB = 1024 * 1024;
const MENIT = 60_000;
const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0];
const JPG = [0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1];
const EXE = [0x4d, 0x5a, 0x90, 0, 0, 0, 0, 0, 0, 0];
/** Berkas berisi tanda tangan `awal` lalu diisi nol sampai `ukuran` byte. */
function berkas(awal: number[], nama: string, type: string, ukuran = awal.length): File {
  const isi = new Uint8Array(ukuran);
  isi.set(awal.slice(0, ukuran));
  for (let i = awal.length; i < ukuran; i += 4093) isi[i] = i % 251;
  return new File([isi], nama, { type });
}
const pdf = (nama = "berkas uji.pdf", ukuran?: number) => berkas(PDF, nama, "application/pdf", ukuran);
const png = (nama = "foto uji.png", ukuran?: number) => berkas(PNG, nama, "image/png", ukuran);
const jpg = (nama = "foto uji.jpg", ukuran?: number) => berkas(JPG, nama, "image/jpeg", ukuran);
const isiBerkas = async (f: File) => new Uint8Array(await f.arrayBuffer());
/** Bandingkan isi lewat Buffer: `toEqual` pada larik byte berukuran MB sangat lambat. */
const samaByte = (a: Uint8Array, b: Uint8Array) => expect(Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(Buffer.from(b.buffer, b.byteOffset, b.byteLength)), `isi berkas berbeda (${a.byteLength} vs ${b.byteLength} byte)`).toBe(true);

let spySesi: MockInstance<typeof sesiModul.getSessionUser>;
const masuk = (user: SessionUser | null) => spySesi.mockResolvedValue(user);

beforeEach(() => {
  resetDemoStore();
  kosongkanBatasMemori();
  spySesi = vi.spyOn(sesiModul, "getSessionUser");
});
afterEach(() => vi.restoreAllMocks());

function putLokal(url: string, file: Blob | null, headers: Record<string, string> = {}) {
  return PUT(new Request(new URL(url, "http://localhost"), { method: "PUT", body: file, headers }));
}

/** Alur peramban: minta tiket lalu PUT isi berkas ke URL tiket. */
async function unggahTiket(user: SessionUser, kategori: UploadCategory, file: File, jenis?: string): Promise<string> {
  masuk(user);
  const r = await mintaTiketUnggah({ kategori, nama: file.name, ukuran: file.size });
  if (!r.ok) throw new Error(r.pesan);
  expect(r.unggah.metode).toBe("PUT");
  const res = await putLokal(r.unggah.url, file, { "content-type": jenis ?? r.unggah.jenis });
  expect(res.status, await res.clone().text()).toBe(200);
  return r.tiket;
}

const koleksiSementara = () => daftarKoleksiDemo().get("unggah-sementara") as Map<string, { bytes: Uint8Array; jenis: string | null }> | undefined;

describe("tiket unggah", () => {
  it("butuh sesi; tiket mengarah ke rute unggah lokal pada mode demo", async () => {
    masuk(null);
    expect(await mintaTiketUnggah({ kategori: "dokumen", nama: "a.pdf", ukuran: 10 })).toEqual({ ok: false, pesan: "Sesi Anda berakhir. Masuk kembali untuk melanjutkan." });
    masuk(sekretaris);
    const r = await mintaTiketUnggah({ kategori: "dokumen", nama: "Laporan.pdf", ukuran: 6 * MB });
    expect(r).toMatchObject({ ok: true, unggah: { metode: "PUT", jenis: "application/pdf" } });
    if (!r.ok) return;
    expect(r.unggah.url).toBe(`/api/unggah/lokal?tiket=${encodeURIComponent(r.tiket)}`);
  });

  it("menolak kategori, ekstensi, dan ukuran yang tidak sah dengan pesan aturan unggah", async () => {
    masuk(citra);
    expect(await mintaTiketUnggah({ kategori: "konten", nama: "a.png", ukuran: 10 })).toMatchObject({ ok: false });
    expect(await mintaTiketUnggah({ kategori: "bukti", nama: "a.docx", ukuran: 10 })).toEqual({ ok: false, pesan: "Tipe berkas tidak didukung. Gunakan JPG, PNG, PDF." });
    expect(await mintaTiketUnggah({ kategori: "bukti", nama: "a.png", ukuran: 0 })).toEqual({ ok: false, pesan: "Berkas kosong. Pilih berkas lain." });
    expect(await mintaTiketUnggah({ kategori: "bukti", nama: "a.png", ukuran: 6 * MB })).toEqual({ ok: false, pesan: "Berkas terlalu besar. Ukuran maksimal 5 MB." });
  });

  it("paling banyak 60 tiket per akun per jam; akun lain tidak terpengaruh", async () => {
    const now = new Date();
    const minta = (u: SessionUser, t = now) => terbitkanTiketUnggah(u, { kategori: "bukti", nama: "nota.png", ukuran: 100 }, t);
    for (let i = 0; i < 60; i++) expect((await minta(citra)).ok).toBe(true);
    expect(await minta(citra)).toEqual({ ok: false, pesan: PESAN_BATAS_UNGGAH });
    expect(PESAN_BATAS_UNGGAH).toBe("Terlalu banyak unggahan dalam satu jam. Coba lagi nanti.");
    // Permintaan yang ditolak tidak memperpanjang hukuman.
    expect(await minta(citra)).toEqual({ ok: false, pesan: PESAN_BATAS_UNGGAH });
    expect((await minta(reka)).ok).toBe(true);
    expect((await minta(citra, new Date(now.getTime() + 61 * MENIT))).ok).toBe(true);
  });
});

describe("PUT /api/unggah/lokal", () => {
  async function tiket(user: SessionUser, kategori: UploadCategory = "bukti", nama = "nota.png", ukuran = 16) {
    const r = await terbitkanTiketUnggah(user, { kategori, nama, ukuran });
    if (!r.ok) throw new Error(r.pesan);
    return r;
  }

  it("menyimpan isi berkas untuk pemilik tiket dan menolak unggahan kedua ke tiket yang sama", async () => {
    const r = await tiket(citra);
    masuk(citra);
    const res = await putLokal(r.unggah.url, png(), { "content-type": "image/png" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const tersimpan = [...(koleksiSementara()?.values() ?? [])];
    expect(tersimpan).toHaveLength(1);
    expect([...tersimpan[0]!.bytes]).toEqual(PNG);
    expect(tersimpan[0]!.jenis).toBe("image/png");
    expect((await putLokal(r.unggah.url, png())).status).toBe(409);
  });

  it("401 tanpa sesi, 403 untuk tiket akun lain, tiket rusak, atau asal situs lain", async () => {
    const r = await tiket(citra);
    masuk(null);
    expect((await putLokal(r.unggah.url, png())).status).toBe(401);
    masuk(reka);
    const lain = await putLokal(r.unggah.url, png());
    expect(lain.status).toBe(403);
    expect(await lain.json()).toMatchObject({ ok: false, pesan: expect.stringContaining("akun lain") });
    masuk(citra);
    expect((await putLokal(`/api/unggah/lokal?tiket=${encodeURIComponent(`${r.tiket}x`)}`, png())).status).toBe(403);
    expect((await putLokal("/api/unggah/lokal", png())).status).toBe(403);
    expect((await putLokal(r.unggah.url, png(), { origin: "https://situs-jahat.example" })).status).toBe(403);
    expect(koleksiSementara()?.size ?? 0).toBe(0);
  });

  it("413 bila badan melewati batas kategori tiket (header atau isi sebenarnya); 400 bila kosong", async () => {
    const r = await tiket(citra, "bukti", "nota.png", 100);
    masuk(citra);
    // Ukuran yang diakui saat meminta tiket tidak dipercaya: isi sebenarnya dihitung.
    const besar = await putLokal(r.unggah.url, png("nota.png", 5 * MB + 1));
    expect(besar.status).toBe(413);
    expect(await besar.json()).toMatchObject({ pesan: "Berkas terlalu besar. Ukuran maksimal 5 MB." });
    expect((await putLokal(r.unggah.url, new Blob([]))).status).toBe(400);
    expect(koleksiSementara()?.size ?? 0).toBe(0);
    // Batas mengikuti kategori: 6 MB sah untuk dokumen.
    const d = await tiket(sekretaris, "dokumen", "arsip.pdf", 6 * MB);
    masuk(sekretaris);
    expect((await putLokal(d.unggah.url, pdf("arsip.pdf", 6 * MB), { "content-type": "application/pdf" })).status).toBe(200);
  });
});

describe("berkasDariForm", () => {
  it("penanda unggahan berjalan atau gagal menolak kiriman pada field berkas", async () => {
    const fd = new FormData();
    fd.set("__unggahBerjalan", "1");
    await expect(berkasDariForm(fd, "bukti", "bukti", citra)).rejects.toMatchObject({ name: "AksiDitolakError", field: "bukti", message: "Tunggu sampai unggahan berkas selesai, lalu kirim lagi." });
    await expect(banyakBerkasDariForm(fd, "lampiran", "desain", citra)).rejects.toMatchObject({ field: "lampiran" });
    const gagal = new FormData();
    gagal.set("__unggahGagal", "1");
    await expect(berkasDariForm(gagal, "foto", "inventaris", citra)).rejects.toMatchObject({ field: "foto", message: expect.stringContaining("belum berhasil") });
  });

  it("File langsung diteruskan apa adanya; File kosong, string kosong, atau tanpa nilai → null", async () => {
    const f = png();
    const fd = new FormData();
    fd.set("bukti", f);
    const hasil = await berkasDariForm(fd, "bukti", "bukti", citra);
    expect(hasil).toBeInstanceOf(File);
    samaByte(await isiBerkas(hasil as File), await isiBerkas(f));
    const kosong = new FormData();
    kosong.set("bukti", new File([], ""));
    expect(await berkasDariForm(kosong, "bukti", "bukti", citra)).toBeNull();
    kosong.set("bukti", "  ");
    expect(await berkasDariForm(kosong, "bukti", "bukti", citra)).toBeNull();
    expect(await berkasDariForm(new FormData(), "bukti", "bukti", citra)).toBeNull();
  });

  it("tiket → File berisi byte yang diunggah, nama yang dibersihkan, dan jenis dari magic bytes", async () => {
    const asli = pdf("C:\\fakepath\\Proposal  Bakti.pdf", 6 * MB);
    const t = await unggahTiket(sekretaris, "dokumen", asli);
    const fd = new FormData();
    fd.set("berkas", t);
    const hasil = (await berkasDariForm(fd, "berkas", "dokumen", sekretaris)) as File;
    expect(hasil).toBeInstanceOf(File);
    expect(hasil.name).toBe("Proposal Bakti.pdf");
    expect(hasil.type).toBe("application/pdf");
    expect(hasil.size).toBe(6 * MB);
    samaByte(await isiBerkas(hasil), await isiBerkas(asli));
  });

  it("menolak tiket untuk kategori lain atau dari akun lain", async () => {
    const t = await unggahTiket(citra, "bukti", png());
    const fd = new FormData();
    fd.set("foto", t);
    await expect(berkasDariForm(fd, "foto", "inventaris", citra)).rejects.toMatchObject({ field: "foto", message: expect.stringContaining("formulir lain") });
    await expect(berkasDariForm(fd, "foto", "bukti", reka)).rejects.toMatchObject({ field: "foto", message: expect.stringContaining("akun lain") });
    // Tiket tetap bisa dipakai pemiliknya di formulir yang benar.
    await expect(berkasDariForm(fd, "foto", "bukti", citra)).resolves.toBeInstanceOf(File);
  });

  it("magic bytes salah atau Content-Type tak cocok → ditolak dan berkas sementara dibuang", async () => {
    const exe = berkas(EXE, "nota.png", "image/png");
    const t = await unggahTiket(citra, "bukti", exe);
    const fd = new FormData();
    fd.set("bukti", t);
    await expect(berkasDariForm(fd, "bukti", "bukti", citra)).rejects.toMatchObject({ field: "bukti", message: "Tipe berkas tidak didukung. Gunakan JPG, PNG, PDF." });
    expect(koleksiSementara()?.size).toBe(0);
    await expect(berkasDariForm(fd, "bukti", "bukti", citra)).rejects.toMatchObject({ message: expect.stringContaining("tidak ditemukan lagi") });

    const html = await unggahTiket(citra, "bukti", png(), "text/html");
    fd.set("bukti", html);
    await expect(berkasDariForm(fd, "bukti", "bukti", citra)).rejects.toMatchObject({ message: "Tipe berkas tidak didukung. Gunakan JPG, PNG, PDF." });
    expect(koleksiSementara()?.size).toBe(0);
  });

  it("ukuran asli di atas batas → ditolak dan dibuang", async () => {
    const t = await unggahTiket(citra, "bukti", png());
    const entri = [...koleksiSementara()!.values()][0]!;
    entri.bytes = new Uint8Array(5 * MB + 1);
    entri.bytes.set(PNG);
    const fd = new FormData();
    fd.set("bukti", t);
    await expect(berkasDariForm(fd, "bukti", "bukti", citra)).rejects.toMatchObject({ field: "bukti", message: "Berkas terlalu besar. Ukuran maksimal 5 MB." });
    expect(koleksiSementara()?.size).toBe(0);
  });

  it("banyakBerkasDariForm membaca semua nilai field (tiket dan File) sesuai urutan", async () => {
    const a = await unggahTiket(andika, "desain", png("referensi-a.png"));
    const b = await unggahTiket(andika, "desain", pdf("naskah-b.pdf"));
    const fd = new FormData();
    fd.append("lampiran", a);
    fd.append("lampiran", jpg("langsung-c.jpg"));
    fd.append("lampiran", b);
    fd.append("lampiran", new File([], ""));
    const hasil = await banyakBerkasDariForm(fd, "lampiran", "desain", andika);
    expect(hasil.map((f) => [f.name, f.type])).toEqual([
      ["referensi-a.png", "image/png"],
      ["langsung-c.jpg", "image/jpeg"],
      ["naskah-b.pdf", "application/pdf"],
    ]);
  });
});

/* ---------------- Setiap Server Action berkas ---------------- */

type Aksi = (prev: ActionState<never>, fd: FormData) => Promise<ActionState<unknown>>;

interface Kasus {
  nama: string;
  user: SessionUser;
  aksi: Aksi;
  field: string;
  kategori: UploadCategory;
  berkas: () => File;
  siapkan: () => Promise<Record<string, string>>;
  /** Periksa berkas tersimpan sama dengan yang diunggah (opsional). */
  periksa?: (isian: Record<string, string>, asli: File) => Promise<void>;
}

const hariIni = () => kunciTanggalWIB(new Date());
const tanggalDepan = (hari: number) => kunciTanggalWIB(new Date(Date.now() + hari * HARI_MS));

async function samaIsi(hasil: { jenis: string } & Partial<{ bytes: Uint8Array }>, asli: File) {
  expect(hasil.jenis).toBe("isi");
  samaByte(new Uint8Array(hasil.bytes!), await isiBerkas(asli));
}

async function rapatUji(offsetMenit: number) {
  const now = new Date();
  const mulai = new Date(now.getTime() + offsetMenit * MENIT);
  const input = { jenisRapat: "Latihan", judul: "Latihan uji unggah", mulai: keInputWaktuWIB(mulai), selesai: keInputWaktuWIB(new Date(mulai.getTime() + 90 * MENIT)), lokasi: "Sekretariat", tautan: "", agenda: "Agenda uji", bidangId: "" };
  return (await buatRapat(sekretaris, input, now)).rapat;
}

async function iuranBelumLunas() {
  const [i] = await keuanganRepo().listIuran({ anggotaId: citra.anggotaId!, status: ["Belum Lunas"] });
  if (i) return i;
  await buatTagihanIuranBulanan(new Date(Date.now() + 40 * HARI_MS));
  return (await keuanganRepo().listIuran({ anggotaId: citra.anggotaId!, status: ["Belum Lunas"] }))[0]!;
}

const transaksiBaru = () => ({ bukuKasId: DEMO_BUKU_KAS.induk, tanggal: hariIni(), jenis: "Pengeluaran", nominal: "75000", kategori: "Konsumsi", keterangan: "Snack rapat uji unggah", kegiatanId: "" });

async function formRequestDesain() {
  const [untuk] = await opsiUntukPemohon(andika);
  return { jenisMateri: "poster", judul: "Poster Uji Unggah", untuk: untuk!.value, isiTeks: "Teks poster untuk uji unggah langsung.", ukuranPlatform: "A3", tenggat: tanggalDepan(14) };
}

const KASUS: Kasus[] = [
  {
    nama: "aksiUnggahDokumen",
    user: sekretaris,
    aksi: aksiUnggahDokumen as Aksi,
    field: "berkas",
    kategori: "dokumen",
    berkas: () => pdf("Arsip 6 MB.pdf", 6 * MB),
    siapkan: async () => ({ judul: "Arsip Uji Unggah Langsung", jenis: "Lainnya", periodeId: (await organisasiRepo().periodeAktif())!.id, bidangId: "", kegiatanId: "", tingkatAkses: "Pengurus", keterangan: "" }),
    periksa: async (isian, asli) => {
      const d = (await dokumenRepo().list({ tingkat: TINGKAT_AKSES })).find((x) => x.judul === isian.judul)!;
      expect(d.berkasNama).toBe("Arsip 6 MB.pdf");
      await samaIsi(await bukaBerkasDokumen(sekretaris, d.id), asli);
    },
  },
  {
    nama: "aksiUnggahLpj",
    user: citra,
    aksi: aksiUnggahLpj as Aksi,
    field: "berkas",
    kategori: "dokumen",
    berkas: () => pdf("lpj.pdf"),
    siapkan: async () => {
      const t = await tugasRepo().insert({ judul: "Unggah LPJ Kegiatan Uji Unggah", deskripsi: null, penerimaId: citra.anggotaId!, pemberiId: sekretaris.id, tenggat: new Date(Date.now() + 5 * HARI_MS), kegiatanId: null, bidangId: DEMO_BIDANG.diklat, rapatId: null });
      return { tugasId: t.id, keterangan: "" };
    },
  },
  {
    nama: "aksiBuatSuratKeluar",
    user: sekretaris,
    aksi: aksiBuatSuratKeluar as Aksi,
    field: "berkas",
    kategori: "dokumen",
    berkas: () => pdf("surat keluar.pdf"),
    siapkan: async () => ({ perihal: "Permohonan izin lapangan uji", tujuan: "Kepala Desa Cibanteng", tingkatAkses: "Pengurus", kegiatanId: "", catatan: "" }),
  },
  {
    nama: "aksiCatatSuratMasuk",
    user: sekretaris,
    aksi: aksiCatatSuratMasuk as Aksi,
    field: "berkas",
    kategori: "dokumen",
    berkas: () => jpg("pindaian.jpg"),
    siapkan: async () => ({ perihal: "Undangan Kwarcab uji", pengirim: "Kwartir Cabang Bogor", nomorAsal: "", tingkatAkses: "Pengurus" }),
  },
  {
    nama: "aksiLampirkanBerkasSurat",
    user: sekretaris,
    aksi: aksiLampirkanBerkasSurat as Aksi,
    field: "berkas",
    kategori: "dokumen",
    berkas: () => pdf("lampiran surat.pdf"),
    siapkan: async () => ({ id: (await buatSuratKeluar(sekretaris, { perihal: "Surat tanpa berkas uji", tujuan: "Rektor IPB", tingkatAkses: "Pengurus", kegiatanId: "", catatan: "" }, null)).id }),
  },
  {
    nama: "aksiTambahBarang",
    user: sekretaris,
    aksi: aksiTambahBarang as Aksi,
    field: "foto",
    kategori: "inventaris",
    berkas: () => jpg("matras.jpg", 4 * MB),
    siapkan: async () => ({ kode: "UJI-UNGGAH", nama: "Matras Uji", kategori: "Perkemahan", jumlahTotal: "3", kondisi: "Baik", lokasi: "" }),
    periksa: async (_, asli) => {
      const b = (await inventarisRepo().findBarangByKode("UJI-UNGGAH"))!;
      await samaIsi(await bukaFotoBarang(sekretaris, b.id), asli);
    },
  },
  {
    nama: "aksiUbahBarang",
    user: sekretaris,
    aksi: aksiUbahBarang as Aksi,
    field: "foto",
    kategori: "inventaris",
    berkas: () => png("kompas.png"),
    siapkan: async () => {
      const b = (await inventarisRepo().getBarang(DEMO_BARANG.kompas))!;
      return { id: b.id, kode: b.kode, nama: b.nama, kategori: b.kategori, jumlahTotal: String(b.jumlahTotal), kondisi: b.kondisi, lokasi: b.lokasi ?? "" };
    },
  },
  {
    nama: "aksiTambahLaporan",
    user: reka,
    aksi: aksiTambahLaporan as Aksi,
    field: "foto",
    kategori: "bukti",
    berkas: () => jpg("laporan.jpg"),
    siapkan: async () => ({ kegiatanId: DEMO_KEGIATAN.baktiDesa, teks: "Pengecatan taman baca selesai 70 persen." }),
    periksa: async () => {
      const l = (await kegiatanRepo().listLaporan([DEMO_KEGIATAN.baktiDesa])).find((x) => x.teks === "Pengecatan taman baca selesai 70 persen.")!;
      expect(l.fotoPath).toMatch(/^demo\/laporan\/.+\.jpg$/);
    },
  },
  {
    nama: "aksiCatatTransaksi",
    user: bendahara,
    aksi: aksiCatatTransaksi as Aksi,
    field: "bukti",
    kategori: "bukti",
    berkas: () => jpg("nota 4 MB.jpg", 4 * MB),
    siapkan: async () => transaksiBaru(),
  },
  {
    nama: "aksiLampirkanBukti",
    user: bendahara,
    aksi: aksiLampirkanBukti as Aksi,
    field: "bukti",
    kategori: "bukti",
    berkas: () => png("nota.png"),
    siapkan: async () => ({ id: (await catatTransaksi(bendahara, transaksiBaru(), null)).id }),
    periksa: async (isian, asli) => {
      const t = (await keuanganRepo().getTransaksi(isian.id!))!;
      await samaIsi(await ambilBukti(t.buktiPath!), asli);
    },
  },
  {
    nama: "aksiCairkanPengajuan",
    user: bendahara,
    aksi: aksiCairkanPengajuan as Aksi,
    field: "bukti",
    kategori: "bukti",
    berkas: () => pdf("bukti cair.pdf"),
    siapkan: async () => {
      const p = await ajukanDana(reka, { kegiatanId: DEMO_KEGIATAN.baktiDesa, posBiaya: JSON.stringify([{ pos: "Cat", nominal: 400_000 }]), tanggalDibutuhkan: hariIni() });
      await putusPengajuan(bendahara, { id: p.id, keputusan: "setujui" });
      await putusPengajuan(ketua, { id: p.id, keputusan: "setujui" });
      return { id: p.id, bukuKasId: DEMO_BUKU_KAS.kegiatan, tanggal: hariIni() };
    },
  },
  {
    nama: "aksiUnggahBuktiIuran",
    user: citra,
    aksi: aksiUnggahBuktiIuran as Aksi,
    field: "bukti",
    kategori: "bukti",
    berkas: () => png("transfer.png"),
    siapkan: async () => ({ id: (await iuranBelumLunas()).id }),
    periksa: async (isian) => expect(await keuanganRepo().getIuran(isian.id!)).toMatchObject({ status: "Menunggu Verifikasi" }),
  },
  {
    nama: "aksiAjukanIzin",
    user: citra,
    aksi: aksiAjukanIzin as Aksi,
    field: "bukti",
    kategori: "bukti",
    berkas: () => pdf("surat dokter.pdf"),
    siapkan: async () => ({ rapatId: (await rapatUji(3 * 24 * 60)).id, jenis: "Sakit", alasan: "Demam tinggi, istirahat di kos" }),
    periksa: async (isian) => expect((await rapatRepo().getIzinAnggota(isian.rapatId!, citra.anggotaId!))?.buktiPath).toMatch(/^demo\/.+\.pdf$/),
  },
  {
    nama: "aksiSimpanRisalah",
    user: sekretaris,
    aksi: aksiSimpanRisalah as Aksi,
    field: "lampiran",
    kategori: "notulensi",
    berkas: () => pdf("notulen rapat.pdf", 3 * MB),
    siapkan: async () => ({ rapatId: (await rapatUji(-120)).id, isi: "", tindakLanjut: "[]" }),
    periksa: async (isian, asli) => {
      const n = await bukaNotulensi(sekretaris, isian.rapatId!);
      expect(n.nama).toBe("notulen rapat.pdf");
      samaByte(new Uint8Array(n.bytes), await isiBerkas(asli));
    },
  },
  {
    nama: "aksiAjukanRequest",
    user: andika,
    aksi: aksiAjukanRequest as Aksi,
    field: "lampiran",
    kategori: "desain",
    berkas: () => png("referensi.png"),
    siapkan: formRequestDesain,
    periksa: async (_, asli) => {
      const r = (await desainRepo().listRequest()).find((x) => x.judul === "Poster Uji Unggah")!;
      expect(r.lampiran.map((l) => l.nama)).toEqual(["referensi.png"]);
      const b = await bukaBerkasDesain(andika, { jenis: "lampiran", id: r.id, n: 0 });
      samaByte(new Uint8Array((b as unknown as { bytes: Uint8Array }).bytes), await isiBerkas(asli));
    },
  },
  {
    nama: "aksiUnggahVersi",
    user: stafHuminfo,
    aksi: aksiUnggahVersi as Aksi,
    field: "berkas",
    kategori: "desain",
    berkas: () => png("poster final.png", 7 * MB),
    siapkan: async () => {
      const r = await ajukanRequest(andika, await formRequestDesain(), []);
      const pengerja = (await daftarPengerja()).find((p) => p.userId === stafHuminfo.id)!;
      await terimaRequest(kepalaHuminfo, { id: r.id, pengerjaId: pengerja.id });
      await mulaiKerjakan(stafHuminfo, { id: r.id });
      return { id: r.id, catatan: "" };
    },
  },
];

describe("Server Action berkas: File langsung dan tiket unggah", () => {
  for (const k of KASUS) {
    for (const cara of ["File langsung", "tiket"] as const) {
      it(`${k.nama}: ${cara}`, async () => {
        const isian = await k.siapkan();
        const asli = k.berkas();
        const fd = new FormData();
        for (const [kunci, nilai] of Object.entries(isian)) fd.set(kunci, nilai);
        fd.set(k.field, cara === "tiket" ? await unggahTiket(k.user, k.kategori, asli) : asli);
        masuk(k.user);
        const hasil = await k.aksi({ status: "idle" }, fd);
        expect(hasil, hasil.message).toMatchObject({ status: "success" });
        await k.periksa?.(isian, asli);
      });
    }
  }

  it("tiket kategori lain atau unggahan yang masih berjalan ditolak pada field berkasnya", async () => {
    const isian = await KASUS[0]!.siapkan();
    const fd = new FormData();
    for (const [kunci, nilai] of Object.entries(isian)) fd.set(kunci, nilai);
    fd.set("berkas", await unggahTiket(sekretaris, "bukti", pdf("bukti.pdf")));
    masuk(sekretaris);
    expect(await aksiUnggahDokumen({ status: "idle" }, fd)).toMatchObject({ status: "error", fieldErrors: { berkas: expect.stringContaining("formulir lain") } });
    fd.delete("berkas");
    fd.set("__unggahBerjalan", "1");
    expect(await aksiUnggahDokumen({ status: "idle" }, fd)).toMatchObject({ status: "error", fieldErrors: { berkas: "Tunggu sampai unggahan berkas selesai, lalu kirim lagi." } });
    expect((await dokumenRepo().list({ tingkat: TINGKAT_AKSES })).some((d) => d.judul === isian.judul)).toBe(false);
  });

  it("tiket yang sama bisa dikirim ulang setelah formulir ditolak karena isian lain", async () => {
    const isian = await KASUS[0]!.siapkan();
    const asli = pdf("arsip ulang.pdf");
    const tiket = await unggahTiket(sekretaris, "dokumen", asli);
    const fd = new FormData();
    for (const [kunci, nilai] of Object.entries({ ...isian, judul: "" })) fd.set(kunci, nilai);
    fd.set("berkas", tiket);
    masuk(sekretaris);
    expect(await aksiUnggahDokumen({ status: "idle" }, fd)).toMatchObject({ status: "error", fieldErrors: { judul: expect.any(String) } });
    fd.set("judul", isian.judul!);
    expect(await aksiUnggahDokumen({ status: "idle" }, fd)).toMatchObject({ status: "success" });
    await expect(berkasDariForm(fd, "berkas", "bukti", sekretaris)).rejects.toBeInstanceOf(AksiDitolakError);
  });
});
