/**
 * Integrasi Modul Dokumen, Surat Keluar, dan Inventaris pada mode demo (tugas 19.4, Req 26–27): pencarian tidak pernah
 * mengembalikan dokumen di luar tingkat akses, unggah (tipe, ukuran, cakupan Bidang), LPJ yang menandai Tugas,
 * penomoran Surat Keluar, serta penolakan pinjam melebihi stok. Tanpa basis data atau jaringan.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_USERS, findDemoUserByEmail } from "@/lib/auth/demo-users";
import { recentDemoAudit } from "@/lib/audit";
import { ForbiddenError } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { bolehBacaDokumen, cocokKataKunci, TINGKAT_AKSES } from "@/lib/domain/dokumen";
import { kunciTanggalWIB } from "@/lib/domain/waktu";
import { DEMO_BARANG } from "@/lib/services/demo/seed/inventaris";
import { DEMO_BIDANG } from "@/lib/services/demo/seed/organisasi";
import { resetDemoStore } from "@/lib/services/demo/store";
import { bukaBerkasDokumen, buatSuratKeluar, daftarDokumen, daftarSurat, unggahDokumen, unggahLpj } from "@/lib/services/dokumen";
import { dokumenRepo } from "@/lib/services/dokumen/repo";
import { AksiDitolakError } from "@/lib/services/errors";
import { ajukanPeminjaman, daftarPeminjaman, katalogInventaris, kembalikanBarang, putuskanPeminjaman } from "@/lib/services/inventaris";
import { peminjamanTerlambat } from "@/lib/services/inventaris/cron";
import { inventarisRepo } from "@/lib/services/inventaris/repo";
import { organisasiRepo } from "@/lib/services/organisasi/repo";
import { tugasRepo } from "@/lib/services/tugas/repo";

const sesi = (email: string): SessionUser => demoSessionUser(findDemoUserByEmail(email)!);
const sekretaris = sesi("sekretaris@demo.racana-ipb.id");
const citra = sesi("anggota@demo.racana-ipb.id");
const kabidHuminfo = sesi("kabid.huminfo@demo.racana-ipb.id");
const reka = sesi("reka@demo.racana-ipb.id");

const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a];
const pdf = (nama = "dokumen.pdf") => new File([new Uint8Array(PDF)], nama, { type: "application/pdf" });
const hariIni = () => kunciTanggalWIB(new Date());

async function periodeAktifId() {
  return (await organisasiRepo().periodeAktif())!.id;
}

async function formUnggah(over: Record<string, string> = {}) {
  return { judul: "Daftar Kebutuhan Perkemahan Uji", jenis: "Lainnya", periodeId: await periodeAktifId(), bidangId: "", kegiatanId: "", tingkatAkses: "Pengurus", keterangan: "Rahasia rencana kemah uji", ...over };
}

beforeEach(() => resetDemoStore());

describe("pencarian dokumen menghormati tingkat akses (Req 26.3)", () => {
  it("setiap Peran hanya menerima dokumen yang boleh dibacanya, untuk semua kata kunci dan halaman", async () => {
    const semua = await dokumenRepo().list({ tingkat: TINGKAT_AKSES });
    expect(new Set(semua.map((d) => d.tingkatAkses))).toEqual(new Set(TINGKAT_AKSES));
    for (const akun of DEMO_USERS) {
      const user = demoSessionUser(akun);
      for (const q of ["", "anggaran", "proposal", "lpj", "notulen", "sk", "rahasia"]) {
        for (let page = 1; page <= 4; page++) {
          const d = await daftarDokumen(user, { q, page: String(page) });
          for (const r of d.rows) expect(bolehBacaDokumen(user.roles, r.tingkatAkses), `${akun.email} q=${q}: ${r.judul}`).toBe(true);
        }
        const diharapkan = semua.filter((x) => bolehBacaDokumen(user.roles, x.tingkatAkses));
        if (!q) {
          const d = await daftarDokumen(user, {});
          expect(d.total).toBe(diharapkan.length);
          // Angka kelompok jenis tidak membocorkan dokumen tertutup.
          expect(d.kelompok.reduce((s, k) => s + k.jumlah, 0)).toBe(diharapkan.length);
        }
      }
    }
  });

  it("Anggota tidak menemukan dokumen khusus pengurus, Sekretaris menemukannya", async () => {
    const kata = "Rencana Anggaran Internal";
    const anggota = await daftarDokumen(citra, { q: kata });
    expect(anggota.total).toBe(0);
    expect(anggota.rows).toEqual([]);
    expect(anggota.kelompok).toEqual([]);
    const pengurus = await daftarDokumen(sekretaris, { q: kata });
    expect(pengurus.rows.map((r) => r.judul)).toContain("Rencana Anggaran Internal Dewan Racana 2026");
  });

  it("kata kunci mencari judul dan metadata (nomor, keterangan, jenis, bidang)", async () => {
    const hasil = await daftarDokumen(sekretaris, { q: "Cibanteng" });
    expect(hasil.total).toBeGreaterThan(1);
    expect(cocokKataKunci({ judul: "Poster", jenis: "Lainnya", keterangan: "taman baca" }, "baca taman")).toBe(true);
    expect((await daftarDokumen(sekretaris, { jenis: "Surat_Keluar" })).rows.every((r) => r.jenis === "Surat_Keluar")).toBe(true);
  });

  it("dokumen yang baru diunggah bertingkat Pengurus tidak muncul bagi Anggota; berkasnya dijawab 403 dan dicatat", async () => {
    const rec = await unggahDokumen(sekretaris, await formUnggah(), pdf());
    expect((await daftarDokumen(sekretaris, { q: "Perkemahan Uji" })).rows.map((r) => r.id)).toContain(rec.id);
    expect((await daftarDokumen(citra, { q: "Perkemahan Uji" })).total).toBe(0);
    expect((await daftarDokumen(citra, { q: "rahasia" })).total).toBe(0);

    await expect(bukaBerkasDokumen(citra, rec.id)).rejects.toBeInstanceOf(ForbiddenError);
    expect(recentDemoAudit().some((a) => a.aksi === "akses_ditolak" && a.pelakuId === citra.id)).toBe(true);
    await expect(bukaBerkasDokumen(sekretaris, rec.id)).resolves.toBeTruthy();
  });
});

describe("unggah dokumen (Req 26.2, 26.6)", () => {
  it("mengaudit unggahan dan menolak tipe, ukuran, serta cakupan Bidang yang salah", async () => {
    const rec = await unggahDokumen(sekretaris, await formUnggah({ tingkatAkses: "Anggota" }), pdf());
    expect(recentDemoAudit().find((a) => a.aksi === "dokumen_diunggah")).toMatchObject({ entitasId: rec.id, sesudah: { tingkatAkses: "Anggota" } });
    expect((await daftarDokumen(citra, { q: "Perkemahan Uji" })).rows.map((r) => r.id)).toContain(rec.id);

    const exe = new File([new Uint8Array([0x4d, 0x5a, 0x90, 0, 0, 0, 0, 0, 0, 0])], "laporan.pdf", { type: "application/pdf" });
    await expect(unggahDokumen(sekretaris, await formUnggah(), exe)).rejects.toBeInstanceOf(AksiDitolakError);
    const besar = new File([new Uint8Array([...PDF, ...new Uint8Array(25 * 1024 * 1024)])], "besar.pdf", { type: "application/pdf" });
    await expect(unggahDokumen(sekretaris, await formUnggah(), besar)).rejects.toMatchObject({ field: "berkas" });
    await expect(unggahDokumen(sekretaris, await formUnggah(), null)).rejects.toBeInstanceOf(AksiDitolakError);

    await expect(unggahDokumen(citra, await formUnggah(), pdf())).rejects.toBeInstanceOf(ForbiddenError);
    // Kepala Bidang Huminfo hanya boleh mengarsipkan untuk bidangnya sendiri.
    await expect(unggahDokumen(kabidHuminfo, await formUnggah({ bidangId: DEMO_BIDANG.ppm }), pdf())).rejects.toBeInstanceOf(ForbiddenError);
    await expect(unggahDokumen(kabidHuminfo, await formUnggah({ bidangId: DEMO_BIDANG.huminfo }), pdf())).resolves.toBeTruthy();
  });
});

describe("unggah LPJ (Req 26.5)", () => {
  it("mengarsipkan LPJ khusus pengurus dan menandai Tugas menunggu verifikasi Sekretaris", async () => {
    const tugas = await tugasRepo().insert({ judul: "Unggah LPJ Kegiatan Uji", deskripsi: null, penerimaId: citra.anggotaId!, pemberiId: sekretaris.id, tenggat: new Date(Date.now() + 5 * 86_400_000), kegiatanId: null, bidangId: DEMO_BIDANG.diklat, rapatId: null });
    await expect(unggahLpj(reka, { tugasId: tugas.id }, pdf("lpj.pdf"))).rejects.toBeInstanceOf(ForbiddenError);

    const hasil = await unggahLpj(citra, { tugasId: tugas.id }, pdf("lpj.pdf"));
    expect(hasil.dokumen).toMatchObject({ jenis: "LPJ_Kegiatan", tingkatAkses: "Pengurus", tugasId: tugas.id });
    expect((await tugasRepo().get(tugas.id))!.status).toBe("Selesai_menunggu_verifikasi");
    expect((await daftarDokumen(sekretaris, { q: "LPJ Kegiatan Uji" })).rows.map((r) => r.id)).toContain(hasil.dokumen.id);
    expect((await daftarDokumen(citra, { q: "LPJ Kegiatan Uji" })).total).toBe(0);

    await expect(unggahLpj(citra, { tugasId: tugas.id }, pdf("lpj.pdf"))).rejects.toBeInstanceOf(AksiDitolakError);
  });

  it("menolak Tugas yang bukan Tugas LPJ", async () => {
    const biasa = await tugasRepo().insert({ judul: "Siapkan tenda", deskripsi: null, penerimaId: citra.anggotaId!, pemberiId: sekretaris.id, tenggat: new Date(Date.now() + 86_400_000), kegiatanId: null, bidangId: DEMO_BIDANG.diklat, rapatId: null });
    await expect(unggahLpj(citra, { tugasId: biasa.id }, pdf())).rejects.toBeInstanceOf(AksiDitolakError);
  });
});

describe("Surat Keluar bernomor otomatis (Req 26.4)", () => {
  it("memberi nomor berurutan dan unik sesuai format, sama dengan pratinjau", async () => {
    const sebelum = await daftarSurat(sekretaris, {});
    const a = await buatSuratKeluar(sekretaris, { perihal: "Permohonan Izin Lapangan", tujuan: "Kepala Desa Cibanteng" }, null);
    expect(a.nomorSurat).toBe(sebelum.nomorBerikut);
    const b = await buatSuratKeluar(sekretaris, { perihal: "Undangan Rapat", tujuan: "Seluruh Anggota", tingkatAkses: "Anggota" }, pdf("surat.pdf"));
    expect(b.nomorUrut).toBe(a.nomorUrut! + 1);
    expect(a.nomorSurat).toMatch(/^\d{3}\/RSTK-IPK\/[IVX]+\/\d{4}$/);
    expect(new Set([a.nomorSurat, b.nomorSurat]).size).toBe(2);
    expect((await daftarSurat(sekretaris, {})).nomorBerikut).not.toBe(b.nomorSurat);
    expect(recentDemoAudit().find((x) => x.aksi === "surat_keluar_dibuat")).toMatchObject({ sesudah: { nomorSurat: b.nomorSurat } });
    await expect(buatSuratKeluar(kabidHuminfo, { perihal: "Uji", tujuan: "Uji" }, null)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("Inventaris (Req 27)", () => {
  const pinjam = (jumlah: number, over: Record<string, string> = {}) => ({ barangId: DEMO_BARANG.kompas, jumlah: String(jumlah), tglPinjam: hariIni(), tglKembali: hariIni(), keperluan: "Latihan navigasi uji", ...over });
  const tersedia = async () => (await katalogInventaris(citra)).items.find((b) => b.id === DEMO_BARANG.kompas)!.tersedia;

  it("menolak pinjam melebihi stok dan menyebut jumlah tersedia; pinjam sebesar stok diterima", async () => {
    const sisa = await tersedia();
    expect(sisa).toBeGreaterThan(0);
    await expect(ajukanPeminjaman(citra, pinjam(sisa + 1))).rejects.toThrow(new RegExp(`hanya ${sisa} dari ${sisa + 1}`));
    await expect(ajukanPeminjaman(citra, pinjam(sisa + 1))).rejects.toMatchObject({ field: "jumlah" });
    expect(await tersedia()).toBe(sisa);

    await ajukanPeminjaman(citra, pinjam(sisa));
    expect(await tersedia()).toBe(0);
    await expect(ajukanPeminjaman(citra, pinjam(1))).rejects.toThrow(/hanya 0 dari 1/);
  });

  it("menolak jumlah tidak valid, tanggal lampau, barang rusak berat, dan Peran tanpa profil Anggota", async () => {
    await expect(ajukanPeminjaman(citra, pinjam(0))).rejects.toBeTruthy();
    const kemarin = kunciTanggalWIB(new Date(Date.now() - 2 * 86_400_000));
    await expect(ajukanPeminjaman(citra, pinjam(1, { tglPinjam: kemarin }))).rejects.toBeInstanceOf(AksiDitolakError);
    await expect(ajukanPeminjaman(citra, pinjam(1, { tglKembali: kemarin }))).rejects.toBeInstanceOf(AksiDitolakError);
    await expect(ajukanPeminjaman(citra, pinjam(1, { barangId: DEMO_BARANG.tendaRusak }))).rejects.toBeInstanceOf(AksiDitolakError);
    await expect(ajukanPeminjaman(sesi("pembina@demo.racana-ipb.id"), pinjam(1))).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("pengajuan ditolak Sekretaris melepas stok; pengembalian memulihkan jumlah tersedia", async () => {
    const sisa = await tersedia();
    const { peminjaman } = await ajukanPeminjaman(citra, pinjam(sisa));
    await expect(putuskanPeminjaman(citra, { id: peminjaman.id, keputusan: "setujui" })).rejects.toBeInstanceOf(ForbiddenError);
    await putuskanPeminjaman(sekretaris, { id: peminjaman.id, keputusan: "tolak" });
    expect(await tersedia()).toBe(sisa);

    const kedua = await ajukanPeminjaman(citra, pinjam(sisa));
    await putuskanPeminjaman(sekretaris, { id: kedua.peminjaman.id, keputusan: "setujui" });
    expect(await tersedia()).toBe(0);
    await kembalikanBarang(sekretaris, { id: kedua.peminjaman.id });
    expect(await tersedia()).toBe(sisa);
    expect((await inventarisRepo().getPeminjaman(kedua.peminjaman.id))).toMatchObject({ status: "Dikembalikan", tglDikembalikan: hariIni() });
    // Tidak dapat dikembalikan dua kali, dan pengajuan yang belum disetujui tidak dapat "dikembalikan".
    await expect(kembalikanBarang(sekretaris, { id: kedua.peminjaman.id })).rejects.toBeInstanceOf(AksiDitolakError);
    const baru = await ajukanPeminjaman(citra, pinjam(1));
    await expect(kembalikanBarang(sekretaris, { id: baru.peminjaman.id })).rejects.toBeInstanceOf(AksiDitolakError);
  });

  it("jumlah total tidak boleh di bawah jumlah yang sedang dipinjam (invarian tersedia + dipinjam = total)", async () => {
    for (const b of (await katalogInventaris(citra)).items) expect(b.tersedia + b.dipinjam).toBe(b.jumlahTotal);
  });

  it("cron harian menandai peminjaman lewat tenggat Terlambat dan idempoten", async () => {
    const pertama = await peminjamanTerlambat(new Date());
    expect(pertama.ditandai).toBeGreaterThanOrEqual(1);
    const kedua = await peminjamanTerlambat(new Date());
    expect(kedua.ditandai).toBe(0);
    expect(kedua.terlambat).toBe(pertama.terlambat);
    expect(kedua.notifikasi).toBe(0);
    const aktif = (await daftarPeminjaman(sekretaris)).aktif;
    expect(aktif.filter((p) => p.hariTerlambat > 0).every((p) => p.status === "Terlambat")).toBe(true);
  });
});
