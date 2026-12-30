/**
 * Integrasi Tagihan + QRIS statis pada mode demo: membuat tagihan (semua, jenjang, pilihan) beserta notifikasi,
 * klaim dan pembatalan klaim Anggota, verifikasi Bendahara yang membuat Pemasukan, penolakan beralasan, lunas tanpa
 * klaim, pembebasan, aturan ubah/tutup/hapus, privasi baris dan bukti, QRIS (pasang, ganti, hapus), dan ekspor CSV.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import { recentDemoAudit } from "@/lib/audit";
import { ForbiddenError } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { hitungSaldo } from "@/lib/domain/keuangan";
import { ambilPreferensi, simpanPreferensi } from "@/lib/notif";
import { demoAnggota } from "@/lib/services/demo/seed/anggota";
import { DEMO_BUKU_KAS, demoKeuangan } from "@/lib/services/demo/seed/keuangan";
import { demoNotifikasi } from "@/lib/services/demo/seed/notifikasi";
import { DEMO_TAGIHAN, demoTagihan } from "@/lib/services/demo/seed/tagihan";
import { resetDemoStore } from "@/lib/services/demo/store";
import { AksiDitolakError, InputTidakValidError, TidakDitemukanError } from "@/lib/services/errors";
import { batalkanTransaksi, bukaBuktiTransaksi, muatKonteks, ubahTransaksi } from "@/lib/services/keuangan";
import { keuanganRepo } from "@/lib/services/keuangan/repo";
import {
  aturStatusTagihan,
  batalKlaim,
  bebaskanTagihan,
  bukaBuktiTagihan,
  bukaGambarQris,
  buatTagihan,
  eksporTagihanCsv,
  halamanTagihan,
  hapusQris,
  hapusTagihan,
  infoQris,
  klaimBayar,
  lunasTanpaKlaim,
  rincianTagihan,
  simpanQris,
  tagihanSaya,
  ubahTagihan,
  verifikasiTagihan,
} from "@/lib/services/keuangan/tagihan";
import { tagihanRepo } from "@/lib/services/keuangan/tagihan-repo";
import { dataTransparansi } from "@/lib/services/keuangan/transparansi";
import { bacaFilterTransparansi } from "@/lib/validation/keuangan";

const sesi = (email: string): SessionUser => demoSessionUser(findDemoUserByEmail(email)!);
const bendahara = sesi("bendahara@demo.racana-ipb.id");
const ketua = sesi("ketua@demo.racana-ipb.id");
const citra = sesi("anggota@demo.racana-ipb.id");
const reka = sesi("reka@demo.racana-ipb.id");
const admin = sesi("admin@demo.racana-ipb.id");

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0, 0, 0, 0]);
const png = (nama = "bukti.png") => new File([PNG], nama, { type: "image/png" });
const jpg = (nama = "bukti.jpg") => new File([JPG], nama, { type: "image/jpeg" });
const tanggal = (hari: number) => new Date(Date.now() + 7 * 3_600_000 + hari * 86_400_000).toISOString().slice(0, 10);

const aktif = () => demoAnggota().anggota.filter((a) => a.status === "aktif");
/** Terbaru di depan (urutan `recentDemoAudit`). */
const auditAksi = (aksi: string) => recentDemoAudit().filter((a) => a.aksi === aksi);
const notifUntuk = (userId: string, awalJudul: string) => demoNotifikasi().notifikasi.filter((n) => n.userId === userId && n.judul.startsWith(awalJudul));

function tagihanBaru(over: Record<string, string> = {}) {
  return buatTagihan(bendahara, { judul: "Kaos uji", keterangan: "", nominal: "50000", tenggat: tanggal(7), bukuKasId: DEMO_BUKU_KAS.induk, sasaran: "semua", ...over });
}

async function barisMilik(tagihanId: string, anggotaId: string) {
  const [b] = await tagihanRepo().listBaris({ tagihanId, anggotaId });
  if (!b) throw new Error("baris tidak ada");
  return b;
}

async function saldo(id: string) {
  const k = await muatKonteks();
  return hitungSaldo(k.bukuKas.find((b) => b.id === id)!.saldoAwal, k.domain, id);
}

beforeEach(() => resetDemoStore());

describe("data demo", () => {
  it("tiga tagihan dengan status campuran; setiap baris Lunas bertaut ke Pemasukan kategori Tagihan", async () => {
    const daftar = await tagihanRepo().listTagihan();
    expect(daftar.map((t) => t.id).sort()).toEqual(Object.values(DEMO_TAGIHAN).sort());
    const baris = await tagihanRepo().listBaris();
    expect(new Set(baris.map((b) => b.status))).toEqual(new Set(["belum_bayar", "menunggu_verifikasi", "lunas", "dibebaskan"]));
    for (const b of baris.filter((x) => x.status === "lunas")) {
      const t = await keuanganRepo().getTransaksi(b.transaksiId!);
      expect(t).toMatchObject({ tagihanAnggotaId: b.id, jenis: "Pemasukan", kategori: "Tagihan" });
    }
    const saya = await tagihanSaya(citra);
    expect(saya.items.some((i) => i.bisaBayar)).toBe(true);
    expect(saya.items.some((i) => i.alasanTolak)).toBe(true);
    expect(saya.items.some((i) => i.lewatTenggat)).toBe(true);
  });

  it("QRIS contoh tersedia dan gambarnya berupa PNG", async () => {
    expect(await infoQris(citra)).toMatchObject({ namaPenerima: expect.stringContaining("CONTOH") });
    const g = await bukaGambarQris(citra);
    expect(g.mime).toBe("image/png");
    expect([...g.bytes.subarray(0, 8)]).toEqual([...PNG.subarray(0, 8)]);
  });
});

describe("membuat tagihan", () => {
  it("untuk semua Anggota aktif: satu baris per anggota, notifikasi in-app + email sesuai preferensi, dan audit", async () => {
    await simpanPreferensi(citra.id, { ...(await ambilPreferensi(citra.id)), keuangan: true });
    const r = await tagihanBaru();
    expect(r.jumlah).toBe(aktif().length);
    const baris = await tagihanRepo().listBaris({ tagihanId: r.tagihan.id });
    expect(new Set(baris.map((b) => b.anggotaId))).toEqual(new Set(aktif().map((a) => a.id)));
    expect(baris.every((b) => b.status === "belum_bayar")).toBe(true);
    const berakun = aktif().filter((a) => a.userId);
    expect(demoNotifikasi().notifikasi.filter((n) => n.judul === "Tagihan baru: Kaos uji")).toHaveLength(berakun.length);
    expect(r.tanpaAkun).toBe(aktif().length - berakun.length);
    expect(demoNotifikasi().outbox.some((o) => o.userId === citra.id && o.kanal === "email" && o.payload.judul === "Tagihan baru: Kaos uji")).toBe(true);
    expect(auditAksi("tagihan_dibuat")[0]).toMatchObject({ pelakuId: bendahara.id, entitasId: r.tagihan.id, sesudah: expect.objectContaining({ jumlahSasaran: aktif().length }) });
  });

  it("untuk satu jenjang: hanya Anggota aktif berjenjang itu", async () => {
    const r = await tagihanBaru({ sasaran: "jenjang", jenjang: "calon_pandega" });
    const harap = aktif().filter((a) => a.jenjang === "calon_pandega");
    expect(r.jumlah).toBe(harap.length);
    expect(new Set((await tagihanRepo().listBaris({ tagihanId: r.tagihan.id })).map((b) => b.anggotaId))).toEqual(new Set(harap.map((a) => a.id)));
    await expect(tagihanBaru({ sasaran: "jenjang", jenjang: "" })).rejects.toBeInstanceOf(InputTidakValidError);
  });

  it("untuk anggota pilihan: hanya yang dipilih; anggota tidak aktif ditolak; minimal satu", async () => {
    const r = await tagihanBaru({ sasaran: "pilihan", anggotaIds: JSON.stringify([citra.anggotaId, reka.anggotaId]) });
    expect(r.jumlah).toBe(2);
    const bukanAktif = demoAnggota().anggota.find((a) => a.status !== "aktif")!;
    await expect(tagihanBaru({ sasaran: "pilihan", anggotaIds: JSON.stringify([bukanAktif.id]) })).rejects.toMatchObject({ field: "anggotaIds" });
    await expect(tagihanBaru({ sasaran: "pilihan", anggotaIds: "[]" })).rejects.toBeInstanceOf(InputTidakValidError);
  });

  it("validasi nominal, tenggat, dan izin Bendahara", async () => {
    await expect(tagihanBaru({ nominal: "999" })).rejects.toBeInstanceOf(InputTidakValidError);
    await expect(tagihanBaru({ tenggat: tanggal(-1) })).rejects.toMatchObject({ field: "tenggat" });
    await expect(buatTagihan(ketua, { judul: "X uji", nominal: "5000", tenggat: tanggal(3), bukuKasId: DEMO_BUKU_KAS.induk, sasaran: "semua" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(buatTagihan(citra, { judul: "X uji", nominal: "5000", tenggat: tanggal(3), bukuKasId: DEMO_BUKU_KAS.induk, sasaran: "semua" })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("alur Anggota", () => {
  it("klaim dengan bukti → Menunggu verifikasi dan Bendahara diberi tahu; batal klaim → Belum bayar dan bukti dihapus", async () => {
    const { tagihan } = await tagihanBaru();
    const b = await barisMilik(tagihan.id, citra.anggotaId!);
    await klaimBayar(citra, { id: b.id, catatan: "Dari GoPay kakak" }, png());
    const klaim = await barisMilik(tagihan.id, citra.anggotaId!);
    expect(klaim).toMatchObject({ status: "menunggu_verifikasi", catatanAnggota: "Dari GoPay kakak" });
    expect(klaim.buktiPath).toMatch(/^demo\/tagihan\//);
    expect(demoKeuangan().berkas.has(klaim.buktiPath!)).toBe(true);
    expect(notifUntuk(bendahara.id, "Klaim bayar tagihan")).toHaveLength(1);
    expect((await halamanTagihan(bendahara)).antrean.map((k) => k.id)).toContain(b.id);
    await expect(klaimBayar(citra, { id: b.id }, null)).rejects.toBeInstanceOf(AksiDitolakError);

    await batalKlaim(citra, { id: b.id });
    const batal = await barisMilik(tagihan.id, citra.anggotaId!);
    expect(batal).toMatchObject({ status: "belum_bayar", buktiPath: null, klaimPada: null });
    expect(demoKeuangan().berkas.has(klaim.buktiPath!)).toBe(false);
    expect(auditAksi("klaim_tagihan_dibatalkan")).toHaveLength(1);
    await expect(batalKlaim(citra, { id: b.id })).rejects.toBeInstanceOf(AksiDitolakError);
  });

  it("klaim tanpa bukti boleh; tagihan yang ditutup tidak bisa diklaim sampai dibuka lagi", async () => {
    const { tagihan } = await tagihanBaru();
    const b = await barisMilik(tagihan.id, citra.anggotaId!);
    await aturStatusTagihan(bendahara, { id: tagihan.id, aksi: "tutup" });
    await expect(klaimBayar(citra, { id: b.id })).rejects.toThrow(/ditutup/);
    expect((await tagihanSaya(citra)).items.find((i) => i.id === b.id)).toMatchObject({ bisaBayar: false, ditutup: true });
    await aturStatusTagihan(bendahara, { id: tagihan.id, aksi: "buka" });
    await klaimBayar(citra, { id: b.id });
    expect(await barisMilik(tagihan.id, citra.anggotaId!)).toMatchObject({ status: "menunggu_verifikasi", buktiPath: null });
  });

  it("Anggota hanya melihat dan mengklaim baris miliknya; bukti hanya untuk pemilik dan Bendahara", async () => {
    const { tagihan } = await tagihanBaru();
    const milikReka = await barisMilik(tagihan.id, reka.anggotaId!);
    await expect(klaimBayar(citra, { id: milikReka.id })).rejects.toBeInstanceOf(ForbiddenError);
    await klaimBayar(reka, { id: milikReka.id }, png());
    await expect(batalKlaim(citra, { id: milikReka.id })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(bukaBuktiTagihan(citra, milikReka.id)).rejects.toBeInstanceOf(ForbiddenError);
    expect((await bukaBuktiTagihan(reka, milikReka.id)).path).toBeTruthy();
    expect((await bukaBuktiTagihan(bendahara, milikReka.id)).path).toBeTruthy();

    const saya = await tagihanSaya(citra);
    const semuaMilik = await tagihanRepo().listBaris({ anggotaId: citra.anggotaId! });
    expect(saya.items.map((i) => i.id).sort()).toEqual(semuaMilik.map((b) => b.id).sort());
    expect(saya.items.some((i) => i.id === milikReka.id)).toBe(false);
    await expect(rincianTagihan(citra, tagihan.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(halamanTagihan(citra)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("verifikasi Bendahara", () => {
  it("terima → Lunas + Pemasukan di buku kas pilihan dengan bukti klaim; tidak bisa diverifikasi dua kali", async () => {
    const { tagihan } = await tagihanBaru({ bukuKasId: DEMO_BUKU_KAS.induk });
    const b = await barisMilik(tagihan.id, citra.anggotaId!);
    await klaimBayar(citra, { id: b.id }, png());
    const klaim = await barisMilik(tagihan.id, citra.anggotaId!);
    const awal = await saldo(DEMO_BUKU_KAS.kegiatan);
    await expect(verifikasiTagihan(bendahara, { id: b.id, keputusan: "terima", bukuKasId: "" })).rejects.toBeInstanceOf(InputTidakValidError);
    await expect(verifikasiTagihan(citra, { id: b.id, keputusan: "terima", bukuKasId: DEMO_BUKU_KAS.kegiatan })).rejects.toBeInstanceOf(ForbiddenError);
    expect(await verifikasiTagihan(bendahara, { id: b.id, keputusan: "terima", bukuKasId: DEMO_BUKU_KAS.kegiatan })).toEqual({ status: "lunas" });

    const lunas = await barisMilik(tagihan.id, citra.anggotaId!);
    expect(lunas).toMatchObject({ status: "lunas", diverifikasiOleh: bendahara.id });
    const trx = await keuanganRepo().getTransaksi(lunas.transaksiId!);
    expect(trx).toMatchObject({ jenis: "Pemasukan", nominal: 50_000, kategori: "Tagihan", bukuKasId: DEMO_BUKU_KAS.kegiatan, tagihanAnggotaId: b.id, buktiPath: klaim.buktiPath, dicatatOleh: bendahara.id });
    expect(trx!.keterangan).not.toContain(citra.nama);
    expect(await saldo(DEMO_BUKU_KAS.kegiatan)).toBe(awal + 50_000);
    expect(notifUntuk(citra.id, "Tagihan lunas: Kaos uji")).toHaveLength(1);
    expect(auditAksi("tagihan_diverifikasi")[0]).toMatchObject({ entitasId: b.id, sebelum: { status: "menunggu_verifikasi" }, sesudah: expect.objectContaining({ status: "lunas", transaksiId: trx!.id }) });

    await expect(verifikasiTagihan(bendahara, { id: b.id, keputusan: "terima", bukuKasId: DEMO_BUKU_KAS.induk })).rejects.toBeInstanceOf(AksiDitolakError);
    expect(await saldo(DEMO_BUKU_KAS.kegiatan)).toBe(awal + 50_000);
    // Pemasukan tertaut hanya bisa diurus dari modul Tagihan.
    await expect(batalkanTransaksi(bendahara, { id: trx!.id, alasan: "uji batal" })).rejects.toBeInstanceOf(AksiDitolakError);
    await expect(ubahTransaksi(bendahara, { id: trx!.id, tanggal: trx!.tanggal, nominal: "1000", kategori: "Lainnya", keterangan: "ubah uji", kegiatanId: "", alasan: "uji ubah" })).rejects.toBeInstanceOf(AksiDitolakError);
    await expect(batalKlaim(citra, { id: b.id })).rejects.toBeInstanceOf(AksiDitolakError);
  });

  it("tolak → kembali Belum bayar dengan alasan yang terlihat Anggota; alasan wajib", async () => {
    const { tagihan } = await tagihanBaru();
    const b = await barisMilik(tagihan.id, citra.anggotaId!);
    await klaimBayar(citra, { id: b.id }, png());
    const buktiLama = (await barisMilik(tagihan.id, citra.anggotaId!)).buktiPath!;
    await expect(verifikasiTagihan(bendahara, { id: b.id, keputusan: "tolak", alasanTolak: "" })).rejects.toBeInstanceOf(InputTidakValidError);
    expect(await verifikasiTagihan(bendahara, { id: b.id, keputusan: "tolak", alasanTolak: "Belum ada uang masuk" })).toEqual({ status: "belum_bayar" });
    expect(await barisMilik(tagihan.id, citra.anggotaId!)).toMatchObject({ status: "belum_bayar", alasanTolak: "Belum ada uang masuk", buktiPath: null, transaksiId: null });
    expect(demoKeuangan().berkas.has(buktiLama)).toBe(false);
    expect((await tagihanSaya(citra)).items.find((i) => i.id === b.id)).toMatchObject({ bisaBayar: true, alasanTolak: "Belum ada uang masuk" });
    expect(notifUntuk(citra.id, "Klaim bayar ditolak")).toHaveLength(1);
    // Klaim baru menghapus alasan lama.
    await klaimBayar(citra, { id: b.id });
    expect((await barisMilik(tagihan.id, citra.anggotaId!)).alasanTolak).toBeNull();
  });

  it("lunas tanpa klaim (tunai) membuat Pemasukan; bebaskan tanpa transaksi dengan alasan wajib", async () => {
    const { tagihan } = await tagihanBaru();
    const b = await barisMilik(tagihan.id, citra.anggotaId!);
    const trx = await lunasTanpaKlaim(bendahara, { id: b.id, bukuKasId: DEMO_BUKU_KAS.induk, catatan: "Tunai saat latihan" });
    expect(trx).toMatchObject({ jenis: "Pemasukan", nominal: 50_000, buktiPath: null, tagihanAnggotaId: b.id });
    expect(await barisMilik(tagihan.id, citra.anggotaId!)).toMatchObject({ status: "lunas", catatanBendahara: "Tunai saat latihan", transaksiId: trx.id });

    const r = await barisMilik(tagihan.id, reka.anggotaId!);
    await klaimBayar(reka, { id: r.id });
    await expect(lunasTanpaKlaim(bendahara, { id: r.id, bukuKasId: DEMO_BUKU_KAS.induk })).rejects.toBeInstanceOf(AksiDitolakError);
    await expect(bebaskanTagihan(bendahara, { id: r.id, alasan: "Ditanggung panitia" })).rejects.toBeInstanceOf(AksiDitolakError);

    const lain = (await tagihanRepo().listBaris({ tagihanId: tagihan.id, status: ["belum_bayar"] }))[0]!;
    const jumlahTrx = (await keuanganRepo().listTransaksi()).length;
    await expect(bebaskanTagihan(bendahara, { id: lain.id, alasan: "" })).rejects.toBeInstanceOf(InputTidakValidError);
    await bebaskanTagihan(bendahara, { id: lain.id, alasan: "Ditanggung panitia" });
    expect(await tagihanRepo().getBaris(lain.id)).toMatchObject({ status: "dibebaskan", catatanBendahara: "Ditanggung panitia", transaksiId: null });
    expect((await keuanganRepo().listTransaksi()).length).toBe(jumlahTrx);
    const d = await rincianTagihan(bendahara, tagihan.id);
    expect(d.tagihan.ringkas).toMatchObject({ lunas: 1, menunggu: 1, dibebaskan: 1, terkumpul: 50_000 });
    expect((await rincianTagihan(bendahara, tagihan.id, { status: "dibebaskan" })).rows.map((x) => x.id)).toEqual([lain.id]);
  });
});

describe("ubah, tutup, dan hapus tagihan", () => {
  it("nominal hanya bisa diubah sebelum ada klaim; perubahan tenggat memberi tahu yang belum bayar", async () => {
    const { tagihan } = await tagihanBaru();
    const ubah = (over: Record<string, string>) => ubahTagihan(bendahara, { id: tagihan.id, judul: "Kaos uji", keterangan: "", nominal: "50000", tenggat: tagihan.tenggat, bukuKasId: DEMO_BUKU_KAS.induk, ...over });
    await ubah({ nominal: "60000" });
    expect((await tagihanRepo().getTagihan(tagihan.id))!.nominal).toBe(60_000);
    expect(notifUntuk(citra.id, "Tagihan diubah")).toHaveLength(1);

    await klaimBayar(citra, { id: (await barisMilik(tagihan.id, citra.anggotaId!)).id });
    await expect(ubah({ nominal: "70000" })).rejects.toMatchObject({ field: "nominal" });
    await ubah({ nominal: "60000", judul: "Kaos angkatan uji", tenggat: tanggal(10) });
    expect(await tagihanRepo().getTagihan(tagihan.id)).toMatchObject({ judul: "Kaos angkatan uji", nominal: 60_000, tenggat: tanggal(10) });
    expect(notifUntuk(citra.id, "Tagihan diubah")).toHaveLength(1); // Citra sudah mengklaim.
    expect(notifUntuk(reka.id, "Tagihan diubah")).toHaveLength(2);
    expect(auditAksi("tagihan_diubah")[0]).toMatchObject({ sebelum: expect.objectContaining({ judul: "Kaos uji" }), sesudah: expect.objectContaining({ judul: "Kaos angkatan uji" }) });
    await expect(ubahTagihan(citra, { id: tagihan.id, judul: "X", nominal: "1000", tenggat: tanggal(1), bukuKasId: DEMO_BUKU_KAS.induk })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("tidak bisa dihapus bila sudah ada pembayaran terverifikasi; tanpa itu terhapus beserta barisnya", async () => {
    const { tagihan } = await tagihanBaru();
    const b = await barisMilik(tagihan.id, citra.anggotaId!);
    await lunasTanpaKlaim(bendahara, { id: b.id, bukuKasId: DEMO_BUKU_KAS.induk });
    await expect(hapusTagihan(bendahara, { id: tagihan.id })).rejects.toBeInstanceOf(AksiDitolakError);
    expect(await tagihanRepo().getTagihan(tagihan.id)).not.toBeNull();

    const kedua = (await tagihanBaru({ judul: "Tagihan salah" })).tagihan;
    await klaimBayar(reka, { id: (await barisMilik(kedua.id, reka.anggotaId!)).id }, png());
    await expect(hapusTagihan(citra, { id: kedua.id })).rejects.toBeInstanceOf(ForbiddenError);
    await hapusTagihan(bendahara, { id: kedua.id });
    expect(await tagihanRepo().getTagihan(kedua.id)).toBeNull();
    expect(await tagihanRepo().listBaris({ tagihanId: kedua.id })).toEqual([]);
    expect(notifUntuk(reka.id, "Tagihan dibatalkan: Tagihan salah")).toHaveLength(1);
    expect(auditAksi("tagihan_dihapus")[0]).toMatchObject({ entitasId: kedua.id, sesudah: null });
  });
});

describe("QRIS statis", () => {
  it("pasang (gambar wajib), ganti gambar, ubah teks, hapus; berkas lama dibuang", async () => {
    await hapusQris(bendahara);
    expect(await infoQris(citra)).toBeNull();
    await expect(bukaGambarQris(citra)).rejects.toBeInstanceOf(TidakDitemukanError);
    await expect(simpanQris(bendahara, { namaPenerima: "RACANA IPB" }, null)).rejects.toMatchObject({ field: "qris" });

    expect(await simpanQris(bendahara, { namaPenerima: "RACANA IPB", catatan: "Tulis nama di catatan" }, png("qris.png"))).toMatchObject({ baru: true });
    const pertama = demoTagihan().qris!;
    expect(pertama).toMatchObject({ mime: "image/png", namaPenerima: "RACANA IPB", catatan: "Tulis nama di catatan" });
    expect(pertama.path).toMatch(/^demo\/qris\//);
    expect((await bukaGambarQris(citra)).bytes).toEqual(PNG);

    expect(await simpanQris(bendahara, { namaPenerima: "RACANA IPB" }, jpg("qris-baru.jpg"))).toMatchObject({ gambarDiganti: true });
    const kedua = demoTagihan().qris!;
    expect(kedua.mime).toBe("image/jpeg");
    expect(kedua.path).not.toBe(pertama.path);
    expect(demoKeuangan().berkas.has(pertama.path)).toBe(false);
    expect((await infoQris(citra))!.src).toContain(encodeURIComponent(kedua.diubahPada));

    await simpanQris(bendahara, { namaPenerima: "", catatan: "Catatan baru" }, null);
    expect(demoTagihan().qris).toMatchObject({ path: kedua.path, namaPenerima: null, catatan: "Catatan baru" });

    await hapusQris(bendahara);
    expect(demoTagihan().qris).toBeNull();
    expect(demoKeuangan().berkas.has(kedua.path)).toBe(false);
    await expect(hapusQris(bendahara)).rejects.toBeInstanceOf(AksiDitolakError);
    expect(auditAksi("qris_dipasang")).toHaveLength(1);
    expect(auditAksi("qris_diganti")).toHaveLength(1);
    expect(auditAksi("qris_dihapus")).toHaveLength(2);
  });

  it("hanya JPG/PNG ≤ 2 MB; hanya Bendahara yang mengelola; semua anggota dan pembaca keuangan boleh melihat", async () => {
    const pdf = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 1, 2, 3])], "qris.pdf", { type: "application/pdf" });
    await expect(simpanQris(bendahara, {}, pdf)).rejects.toMatchObject({ field: "qris" });
    const besar = new File([new Uint8Array(2 * 1024 * 1024 + 1).fill(0x89, 0, 1)], "qris.png", { type: "image/png" });
    await expect(simpanQris(bendahara, {}, besar)).rejects.toMatchObject({ field: "qris" });
    await expect(simpanQris(citra, {}, png("qris.png"))).rejects.toBeInstanceOf(ForbiddenError);
    await expect(hapusQris(ketua)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await infoQris(reka)).not.toBeNull();
    expect(await infoQris(ketua)).not.toBeNull();
    await expect(infoQris(admin)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("privasi dan ekspor", () => {
  it("bukti bayar Tagihan tidak bisa dibuka lewat Transparansi; Bendahara tetap bisa", async () => {
    const { tagihan } = await tagihanBaru();
    const b = await barisMilik(tagihan.id, citra.anggotaId!);
    await klaimBayar(citra, { id: b.id }, png());
    await verifikasiTagihan(bendahara, { id: b.id, keputusan: "terima", bukuKasId: DEMO_BUKU_KAS.induk });
    const trxId = (await barisMilik(tagihan.id, citra.anggotaId!)).transaksiId!;
    const d = await dataTransparansi(reka, { ...bacaFilterTransparansi({}), kategori: "Tagihan" });
    const baris = d.transaksi.find((t) => t.id === trxId);
    expect(baris).toMatchObject({ kategori: "Tagihan", adaBukti: false });
    expect(baris!.keterangan).not.toContain(citra.nama);
    await expect(bukaBuktiTransaksi(reka, trxId)).rejects.toBeInstanceOf(TidakDitemukanError);
    expect((await bukaBuktiTransaksi(bendahara, trxId)).path).toBeTruthy();
  });

  it("CSV status pembayaran untuk pembaca keuangan, bukan untuk Anggota; sel berawalan = diberi kutip", async () => {
    const { tagihan } = await tagihanBaru({ judul: "Kaos CSV" });
    await klaimBayar(citra, { id: (await barisMilik(tagihan.id, citra.anggotaId!)).id, catatan: "=1+1" });
    const csv = await eksporTagihanCsv(bendahara, tagihan.id);
    expect(csv.nama).toMatch(/^tagihan-kaos-csv-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(csv.isi.startsWith("\uFEFFNama,")).toBe(true);
    expect(csv.isi).toContain(citra.nama);
    expect(csv.isi).toContain("Menunggu verifikasi");
    expect(csv.isi).toContain("'=1+1");
    expect((await eksporTagihanCsv(ketua, tagihan.id)).isi).toContain(citra.nama);
    await expect(eksporTagihanCsv(citra, tagihan.id)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
