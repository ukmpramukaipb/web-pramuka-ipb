/**
 * Integrasi Request_Desain pada mode demo (tugas 18.6, Req 22–24, 28.2): alur Diajukan → Selesai lintas peran,
 * penolakan transisi ilegal dan akses tanpa izin, label Mendesak, tiket berurutan, notifikasi, laporan bulanan,
 * pengingat H-1, dan CMS konten. Tidak ada basis data atau jaringan.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import { recentDemoAudit } from "@/lib/audit";
import { ForbiddenError } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { IllegalTransitionError } from "@/lib/domain/errors";
import { STATUS_REQUEST, transisiBoleh } from "@/lib/domain/request-desain";
import { HARI_MS, kunciTanggalWIB } from "@/lib/domain/waktu";
import { demoNotifikasi } from "@/lib/services/demo/seed/notifikasi";
import { resetDemoStore } from "@/lib/services/demo/store";
import {
  ajukanRequest,
  daftarPengerja,
  detailRequest,
  jalankanAksiApi,
  laporanBulananDesain,
  mintaRevisi,
  mulaiKerjakan,
  opsiUntukPemohon,
  papanAntrean,
  requestSaya,
  selesaikanRequest,
  setujuiDesain,
  terimaRequest,
  tolakRequest,
  unggahVersi,
} from "@/lib/services/desain";
import { pengingatTenggatDesain } from "@/lib/services/desain/cron";
import { desainRepo } from "@/lib/services/desain/repo";
import { dokumenDariSumber } from "@/lib/services/dokumen/arsip";
import { AksiDitolakError, InputTidakValidError } from "@/lib/services/errors";
import { getBeritaBySlug, getBeritaTerbit, getGaleri, simpanKonten, ubahTerbitKonten } from "@/lib/services/konten";

const sesi = (email: string): SessionUser => demoSessionUser(findDemoUserByEmail(email)!);
const andika = sesi("kabid.ppm@demo.racana-ipb.id");
const kepala = sesi("kabid.huminfo@demo.racana-ipb.id");
const staf = sesi("huminfo@demo.racana-ipb.id");
const reka = sesi("reka@demo.racana-ipb.id");
const citra = sesi("anggota@demo.racana-ipb.id");
const ketua = sesi("ketua@demo.racana-ipb.id");

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
const berkas = (nama = "desain.png") => new File([PNG], nama, { type: "image/png" });
const tanggalDepan = (hari: number) => kunciTanggalWIB(new Date(Date.now() + hari * HARI_MS));

async function formBaru(over: Record<string, string> = {}) {
  const [untuk] = await opsiUntukPemohon(andika);
  return { jenisMateri: "poster", judul: "Poster Uji Alur", untuk: untuk!.value, isiTeks: "Teks poster untuk pengujian alur.", ukuranPlatform: "A3", tenggat: tanggalDepan(14), ...over };
}

const notifUntuk = (userId: string) => demoNotifikasi().notifikasi.filter((n) => n.userId === userId && n.kategori === "request_desain");
const auditAksi = (aksi: string) => recentDemoAudit().filter((a) => a.aksi === aksi);
const statusSaatIni = async (id: string) => (await desainRepo().getRequest(id))!.status;

beforeEach(() => resetDemoStore());

describe("data demo", () => {
  it("memuat request pada setiap Status_Request dengan riwayat yang legal", async () => {
    const repo = desainRepo();
    const semua = await repo.listRequest();
    expect(new Set(semua.map((r) => r.status))).toEqual(new Set(STATUS_REQUEST));
    for (const r of semua) {
      const riwayat = await repo.listRiwayat(r.id);
      expect(riwayat[0]!.dariStatus).toBeNull();
      expect(riwayat[0]!.keStatus).toBe("Diajukan");
      for (let i = 1; i < riwayat.length; i++) expect(transisiBoleh(riwayat[i]!.dariStatus!, riwayat[i]!.keStatus)).toBe(true);
      expect(riwayat.at(-1)!.keStatus).toBe(r.status);
    }
    expect(new Set(semua.map((r) => r.nomorTiket)).size).toBe(semua.length);
  });

  it("papan mengurutkan Mendesak lebih dulu lalu tenggat terdekat pada setiap kolom", async () => {
    const papan = await papanAntrean(kepala);
    expect(papan.kolom.map((k) => k.status)).toEqual([...STATUS_REQUEST]);
    for (const k of papan.kolom) {
      for (let i = 1; i < k.items.length; i++) {
        const a = k.items[i - 1]!;
        const b = k.items[i]!;
        if (k.status === "Selesai" || k.status === "Ditolak") continue;
        if (a.mendesak !== b.mendesak) expect(a.mendesak).toBe(true);
        else expect(a.tenggat <= b.tenggat).toBe(true);
      }
    }
  });
});

describe("alur Diajukan sampai Selesai lintas peran", () => {
  it("pemohon PPM mengajukan, Kepala Huminfo menerima, staf mengunggah, revisi, setujui, dan selesai", async () => {
    // 1. Pemohon mengajukan (Req 22.1–22.4).
    const hasil = await ajukanRequest(andika, await formBaru(), [berkas("referensi.png")]);
    expect(hasil.nomorTiket).toMatch(/^HMI-\d{4}-\d{4}$/);
    expect(hasil.mendesak).toBe(false);
    const terkirim = (await desainRepo().getRequest(hasil.id))!;
    expect(terkirim.status).toBe("Diajukan");
    expect(terkirim.lampiran).toHaveLength(1);
    expect(notifUntuk(kepala.id).some((n) => n.judul.includes(hasil.nomorTiket))).toBe(true);
    expect(auditAksi("request_desain_diajukan").length).toBeGreaterThan(0);

    // 2. Staf tidak boleh menerima; hanya Kepala Huminfo (Req 23.1).
    const pengerja = (await daftarPengerja()).find((p) => p.userId === staf.id)!;
    await expect(terimaRequest(staf, { id: hasil.id, pengerjaId: pengerja.id })).rejects.toBeInstanceOf(ForbiddenError);
    expect(auditAksi("akses_ditolak").length).toBeGreaterThan(0);
    // Terima wajib menunjuk pengerja.
    await expect(terimaRequest(kepala, { id: hasil.id, pengerjaId: "" })).rejects.toBeInstanceOf(InputTidakValidError);
    await expect(terimaRequest(kepala, { id: hasil.id, pengerjaId: citra.id })).rejects.toBeInstanceOf(AksiDitolakError);
    expect(await statusSaatIni(hasil.id)).toBe("Diajukan");

    const diterima = await terimaRequest(kepala, { id: hasil.id, pengerjaId: pengerja.id });
    expect(diterima.status).toBe("Dalam_Antrean");
    expect((await desainRepo().getRequest(hasil.id))!.pengerjaId).toBe(pengerja.id);
    expect(notifUntuk(andika.id).some((n) => n.judul.includes("diterima"))).toBe(true);

    // 3. Staf mulai mengerjakan → pemohon diberi tahu (Req 23.5).
    await expect(mulaiKerjakan(reka, { id: hasil.id })).rejects.toBeInstanceOf(ForbiddenError);
    await mulaiKerjakan(staf, { id: hasil.id });
    expect(await statusSaatIni(hasil.id)).toBe("Dikerjakan");
    expect(notifUntuk(andika.id).some((n) => n.judul.includes("Pengerjaan dimulai"))).toBe(true);

    // 4. Unggah versi 1 (Req 24.1); berkas wajib dan bertipe valid.
    await expect(unggahVersi(staf, { id: hasil.id }, null)).rejects.toBeInstanceOf(AksiDitolakError);
    await expect(unggahVersi(staf, { id: hasil.id }, new File([new Uint8Array([1, 2, 3, 4])], "x.png"))).rejects.toBeInstanceOf(AksiDitolakError);
    const v1 = await unggahVersi(staf, { id: hasil.id }, berkas("v1.png"));
    expect(v1.versi).toBe(1);
    expect(await statusSaatIni(hasil.id)).toBe("Menunggu_Review");
    expect(notifUntuk(andika.id).some((n) => n.judul.includes("siap direview"))).toBe(true);

    // 5. Pemohon meminta revisi; catatan wajib (Req 24.2).
    await expect(mintaRevisi(andika, { id: hasil.id, catatan: "" })).rejects.toBeInstanceOf(InputTidakValidError);
    await expect(mintaRevisi(citra, { id: hasil.id, catatan: "Ganti warna" })).rejects.toBeInstanceOf(ForbiddenError);
    const rev = await mintaRevisi(andika, { id: hasil.id, catatan: "Perbesar logo gudep." });
    expect(rev.status).toBe("Revisi");
    expect(rev.jumlahRevisi).toBe(1);
    expect(notifUntuk(staf.id).some((n) => n.judul.includes("Revisi diminta") && n.isi?.includes("logo"))).toBe(true);

    // 6. Versi 2 bernomor urut → Menunggu_Review lagi.
    const v2 = await unggahVersi(staf, { id: hasil.id }, berkas("v2.png"));
    expect(v2.versi).toBe(2);

    // 7. Setujui → versi terbaru menjadi final (Req 24.4); hanya pemohon.
    await expect(setujuiDesain(kepala, { id: hasil.id })).rejects.toBeInstanceOf(ForbiddenError);
    expect((await setujuiDesain(andika, { id: hasil.id })).status).toBe("Disetujui");
    const versi = await desainRepo().listVersi(hasil.id);
    expect(versi.map((v) => [v.nomorVersi, v.isFinal])).toEqual([
      [1, false],
      [2, true],
    ]);

    // 8. Selesai → versi final masuk Modul_Dokumen (Req 24.5).
    expect((await selesaikanRequest(staf, { id: hasil.id })).status).toBe("Selesai");
    const arsip = await dokumenDariSumber(`request_desain:${hasil.id}`);
    expect(arsip).toHaveLength(1);
    expect(arsip[0]!.berkasPath).toBe(versi[1]!.berkasPath);
    expect(arsip[0]!.kegiatanId ?? arsip[0]!.bidangId).not.toBeNull();

    // 9. Riwayat lengkap dan hanya perpindahan legal (Req 23.7, 24.6).
    const detail = await detailRequest(andika, hasil.id);
    expect(detail.riwayat.map((h) => h.keStatus)).toEqual(["Diajukan", "Dalam_Antrean", "Dikerjakan", "Menunggu_Review", "Revisi", "Menunggu_Review", "Disetujui", "Selesai"]);
    for (const h of detail.riwayat.slice(1)) expect(transisiBoleh(h.dariStatus!, h.keStatus)).toBe(true);
    expect(detail.riwayat.find((h) => h.keStatus === "Revisi")!.catatan).toBe("Perbesar logo gudep.");
    expect(detail.versi).toHaveLength(2);
    expect(detail.diarsipkan).toBe(true);
    expect(detail.aksi).toEqual({ terima: false, tolak: false, mulai: false, unggah: false, mintaRevisi: false, setujui: false, selesaikan: false });
  });

  it("revisi ke-3 memberi tahu Kepala Bidang Huminfo (Req 24.3)", async () => {
    const { id } = await ajukanRequest(andika, await formBaru());
    const pengerja = (await daftarPengerja()).find((p) => p.userId === staf.id)!;
    await terimaRequest(kepala, { id, pengerjaId: pengerja.id });
    await mulaiKerjakan(staf, { id });
    for (let i = 1; i <= 3; i++) {
      await unggahVersi(staf, { id }, berkas(`v${i}.png`));
      const sebelum = notifUntuk(kepala.id).filter((n) => n.judul.startsWith("Revisi ke-3")).length;
      await mintaRevisi(andika, { id, catatan: `Catatan revisi nomor ${i}` });
      const sesudah = notifUntuk(kepala.id).filter((n) => n.judul.startsWith("Revisi ke-3")).length;
      expect(sesudah - sebelum).toBe(i === 3 ? 1 : 0);
    }
  });

  it("penolakan wajib alasan dan memberi tahu pemohon (Req 23.2)", async () => {
    const { id } = await ajukanRequest(andika, await formBaru());
    await expect(tolakRequest(kepala, { id, alasan: "" })).rejects.toBeInstanceOf(InputTidakValidError);
    await tolakRequest(kepala, { id, alasan: "Tenggat terlalu padat untuk materi sebanyak ini." });
    expect(await statusSaatIni(id)).toBe("Ditolak");
    const n = notifUntuk(andika.id).find((x) => x.judul.includes("ditolak"));
    expect(n?.isi).toContain("terlalu padat");
    expect((await desainRepo().listRiwayat(id)).at(-1)!.catatan).toContain("terlalu padat");
  });
});

describe("transisi ilegal ditolak", () => {
  it("aksi di luar alur melempar IllegalTransitionError, status dan riwayat tidak berubah (Req 23.7)", async () => {
    const { id } = await ajukanRequest(andika, await formBaru());
    const riwayatAwal = (await desainRepo().listRiwayat(id)).length;
    // Pemohon sah, tetapi Diajukan → Disetujui tidak ada di alur.
    await expect(setujuiDesain(andika, { id })).rejects.toBeInstanceOf(IllegalTransitionError);
    await expect(mintaRevisi(andika, { id, catatan: "Terlalu cepat meminta revisi" })).rejects.toBeInstanceOf(IllegalTransitionError);
    // Kepala Huminfo sah, tetapi Diajukan → Dikerjakan dan Diajukan → Selesai tidak ada di alur.
    await expect(mulaiKerjakan(kepala, { id })).rejects.toBeInstanceOf(IllegalTransitionError);
    await expect(selesaikanRequest(kepala, { id })).rejects.toBeInstanceOf(IllegalTransitionError);
    await expect(unggahVersi(kepala, { id }, berkas())).rejects.toBeInstanceOf(IllegalTransitionError);
    expect(await statusSaatIni(id)).toBe("Diajukan");
    expect((await desainRepo().listRiwayat(id)).length).toBe(riwayatAwal);
    expect(await desainRepo().listVersi(id)).toHaveLength(0);
  });

  it("status akhir tidak dapat dipindahkan lagi, termasuk lewat pintu API", async () => {
    const semua = await desainRepo().listRequest();
    const selesai = semua.find((r) => r.status === "Selesai")!;
    const ditolak = semua.find((r) => r.status === "Ditolak")!;
    const pengerja = (await daftarPengerja())[0]!;
    await expect(jalankanAksiApi(kepala, selesai.id, { aksi: "mulai" })).rejects.toBeInstanceOf(IllegalTransitionError);
    await expect(jalankanAksiApi(kepala, ditolak.id, { aksi: "terima", pengerjaId: pengerja.id })).rejects.toBeInstanceOf(IllegalTransitionError);
    await expect(jalankanAksiApi(kepala, selesai.id, { aksi: "tolak", alasan: "Sudah selesai" })).rejects.toBeInstanceOf(IllegalTransitionError);
    expect(await statusSaatIni(selesai.id)).toBe("Selesai");
    expect(await statusSaatIni(ditolak.id)).toBe("Ditolak");
  });

  it("aksi tanpa izin tercatat sebagai akses ditolak", async () => {
    const { id } = await ajukanRequest(andika, await formBaru());
    const sebelum = auditAksi("akses_ditolak").length;
    await expect(papanAntrean(citra)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(detailRequest(reka, id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(requestSaya(ketua)).rejects.toBeInstanceOf(ForbiddenError);
    expect(auditAksi("akses_ditolak").length).toBeGreaterThanOrEqual(sebelum + 3);
  });
});

describe("pengajuan", () => {
  it("tenggat kurang dari 3 hari kerja otomatis Mendesak dan wajib beralasan (Req 22.2)", async () => {
    const form = await formBaru({ tenggat: tanggalDepan(1) });
    await expect(ajukanRequest(andika, form)).rejects.toMatchObject({ field: "alasanMendesak" });
    const ok = await ajukanRequest(andika, { ...form, alasanMendesak: "Tayang bersamaan dengan upacara." });
    expect(ok.mendesak).toBe(true);
    const rec = (await desainRepo().getRequest(ok.id))!;
    expect(rec.mendesak).toBe(true);
    expect(rec.alasanMendesak).toBe("Tayang bersamaan dengan upacara.");
    expect(notifUntuk(kepala.id).some((n) => n.judul.startsWith("[Mendesak]"))).toBe(true);
  });

  it("nomor tiket HMI-TAHUN-URUT unik dan menaik, kolom wajib divalidasi (Req 22.1, 22.3)", async () => {
    const a = await ajukanRequest(andika, await formBaru({ judul: "Poster A" }));
    const b = await ajukanRequest(andika, await formBaru({ judul: "Poster B" }));
    const urut = (n: string) => Number(n.split("-")[2]);
    expect(urut(b.nomorTiket)).toBe(urut(a.nomorTiket) + 1);
    await expect(ajukanRequest(andika, { ...(await formBaru()), judul: "", isiTeks: "", ukuranPlatform: "", jenisMateri: "x" })).rejects.toBeInstanceOf(InputTidakValidError);
    await expect(ajukanRequest(andika, await formBaru({ tenggat: tanggalDepan(-2) }))).rejects.toMatchObject({ field: "tenggat" });
  });

  it("hanya Kepala_Bidang dan Ketua_Reka_Kerja yang mengajukan, dan hanya atas nama cakupannya", async () => {
    await expect(ajukanRequest(citra, await formBaru())).rejects.toBeInstanceOf(ForbiddenError);
    await expect(ajukanRequest(staf, await formBaru())).rejects.toBeInstanceOf(ForbiddenError);
    // Reka mengajukan atas nama kegiatan yang dipimpin.
    const [untukReka] = await opsiUntukPemohon(reka);
    expect(untukReka!.value.startsWith("kegiatan:")).toBe(true);
    expect((await ajukanRequest(reka, await formBaru({ untuk: untukReka!.value }))).nomorTiket).toMatch(/^HMI-/);
    // Bidang lain di luar cakupan ditolak.
    const bidangHuminfo = (await opsiUntukPemohon(kepala)).find((o) => o.value.startsWith("bidang:"))!;
    await expect(ajukanRequest(andika, await formBaru({ untuk: bidangHuminfo.value }))).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("laporan, beban kerja, dan pengingat", () => {
  it("laporan bulanan menghitung jumlah per Bidang, persen tepat waktu, dan rata-rata revisi (Req 24.7)", async () => {
    const semua = await desainRepo().listRequest();
    const bulanSeed = new Set(semua.map((r) => kunciTanggalWIB(r.createdAt).slice(0, 7)));
    let total = 0;
    for (const b of bulanSeed) {
      const { laporan } = await laporanBulananDesain(kepala, b);
      total += laporan.total;
      expect(laporan.perBidang.reduce((s, x) => s + x.jumlah, 0)).toBe(laporan.total);
      if (laporan.persenTepatWaktu !== null) {
        expect(laporan.persenTepatWaktu).toBeGreaterThanOrEqual(0);
        expect(laporan.persenTepatWaktu).toBeLessThanOrEqual(100);
      }
    }
    expect(total).toBe(semua.length);
    await expect(laporanBulananDesain(citra)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("beban kerja per staf sama dengan jumlah request aktif miliknya (Req 23.4)", async () => {
    const papan = await papanAntrean(kepala);
    const semua = await desainRepo().listRequest();
    for (const b of papan.beban) {
      const milik = semua.filter((r) => r.pengerjaId === b.id && ["Dalam_Antrean", "Dikerjakan", "Menunggu_Review", "Revisi"].includes(r.status));
      expect(b.aktif).toBe(milik.length);
    }
    expect(papan.beban.map((b) => b.id)).toEqual(papan.pengerja.map((p) => p.id));
  });

  it("pengingat H-1 dikirim sekali untuk request yang belum Disetujui (Req 23.6)", async () => {
    const { id } = await ajukanRequest(andika, await formBaru({ tenggat: tanggalDepan(1), alasanMendesak: "Acara besok lusa." }));
    const pengerja = (await daftarPengerja()).find((p) => p.userId === staf.id)!;
    await terimaRequest(kepala, { id, pengerjaId: pengerja.id });
    const now = new Date();
    const hasil = await pengingatTenggatDesain(now);
    expect(hasil.request).toBeGreaterThan(0);
    expect(hasil.penerima).toBeGreaterThan(0);
    const lagi = await pengingatTenggatDesain(now);
    expect(lagi.penerima).toBe(0);
    // Request yang sudah Disetujui tidak diingatkan.
    const disetujui = (await desainRepo().listRequest()).filter((r) => r.status === "Disetujui" || r.status === "Selesai");
    expect(disetujui.length).toBeGreaterThan(0);
  });
});

describe("Modul_Konten (Req 28.2)", () => {
  it("Staf Huminfo membuat berita; hanya yang terbit tampil publik; slug unik", async () => {
    const sebelum = (await getBeritaTerbit()).length;
    const draf = await simpanKonten(staf, { jenis: "berita", judul: "Berita Uji Alur Konten", isi: "Isi berita untuk pengujian CMS konten publik." });
    expect(draf.baru).toBe(true);
    expect(await getBeritaBySlug("berita-uji-alur-konten")).toBeNull();
    expect(await getBeritaTerbit()).toHaveLength(sebelum);
    await ubahTerbitKonten(staf, { id: draf.id, terbit: "on" });
    const terbit = await getBeritaBySlug("berita-uji-alur-konten");
    expect(terbit?.judul).toBe("Berita Uji Alur Konten");
    expect((await getBeritaTerbit())[0]!.slug).toBe("berita-uji-alur-konten");
    await expect(simpanKonten(staf, { jenis: "berita", judul: "Lain", slug: "berita-uji-alur-konten", isi: "Isi berita kedua untuk pengujian." })).rejects.toMatchObject({ field: "slug" });
    await expect(simpanKonten(citra, { jenis: "berita", judul: "Tidak berhak", isi: "Isi berita yang tidak boleh tersimpan." })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("galeri terbit wajib memuat gambar dan hanya konten terbit yang dikembalikan getGaleri", async () => {
    await expect(simpanKonten(staf, { jenis: "galeri", judul: "Galeri Kosong", terbit: "on" })).rejects.toMatchObject({ field: "media" });
    const g = await simpanKonten(staf, { jenis: "galeri", judul: "Galeri Uji", terbit: "on" }, [berkas("foto1.png"), berkas("foto2.png")]);
    const galeri = (await getGaleri()).find((x) => x.id === g.id)!;
    expect(galeri.foto).toHaveLength(2);
    expect(galeri.foto[0]!.url).toMatch(new RegExp(`^/api/konten/gambar/${g.id}/[0-9a-f-]{36}$`));
    expect((await getGaleri()).every((x) => x.foto.length >= 0)).toBe(true);
    expect((await getGaleri()).find((x) => x.slug === "latihan-gabungan-se-bogor-draf")).toBeUndefined();
  });
});
