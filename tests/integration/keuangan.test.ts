/**
 * Integrasi Modul Keuangan pada mode demo (tugas 15.6, Req 17–21): pencatatan Transaksi + bukti, saldo negatif,
 * ubah/batal beralasan + audit, alur pengajuan → setujui ganda → cairkan, Iuran (tagihan, bayar, bukti, verifikasi),
 * kesamaan angka layar/PDF/XLSX, pengingat Musyawarah Racana, dan Transparansi (rekonsiliasi + anonimisasi).
 * Tidak ada basis data atau jaringan.
 */
import ExcelJS from "exceljs";
import { beforeEach, describe, expect, it } from "vitest";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import { recentDemoAudit } from "@/lib/audit";
import { ForbiddenError } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { cashflowBulanan, hitungSaldo, ringkasPeriode } from "@/lib/domain/keuangan";
import { awalBulanWIB, bulanWIB, HARI_MS, tahunWIB } from "@/lib/domain/waktu";
import { fmtRupiah } from "@/lib/format";
import { prosesOutbox } from "@/lib/notif";
import { demoAnggota } from "@/lib/services/demo/seed/anggota";
import { DEMO_KEGIATAN } from "@/lib/services/demo/seed/kegiatan";
import { DEMO_BUKU_KAS, demoKeuangan } from "@/lib/services/demo/seed/keuangan";
import { demoNotifikasi } from "@/lib/services/demo/seed/notifikasi";
import { resetDemoStore } from "@/lib/services/demo/store";
import { AksiDitolakError, InputTidakValidError } from "@/lib/services/errors";
import {
  ajukanDana,
  batalkanTransaksi,
  bulanTagihan,
  cairkanPengajuan,
  catatBayarIuran,
  catatTransaksi,
  daftarIuran,
  daftarPengajuan,
  daftarTransaksi,
  iuranSaya,
  keDomain,
  laporanKegiatan,
  laporanKeuangan,
  lampirkanBukti,
  muatKonteks,
  putusPengajuan,
  rekapAnggaranKegiatan,
  tetapkanNominalIuran,
  ubahTransaksi,
  unggahBuktiIuran,
  verifikasiIuran,
} from "@/lib/services/keuangan";
import { buatTagihanIuranBulanan, pengingatLaporanKeuangan } from "@/lib/services/keuangan/cron";
import { eksporLaporanKegiatan, eksporLaporanKeuangan } from "@/lib/services/keuangan/ekspor";
import { keuanganRepo } from "@/lib/services/keuangan/repo";
import { dataTransparansi } from "@/lib/services/keuangan/transparansi";
import { rapatRepo } from "@/lib/services/rapat/repo";
import { bacaFilterTransparansi } from "@/lib/validation/keuangan";

const sesi = (email: string): SessionUser => demoSessionUser(findDemoUserByEmail(email)!);
const bendahara = sesi("bendahara@demo.racana-ipb.id");
const ketua = sesi("ketua@demo.racana-ipb.id");
const reka = sesi("reka@demo.racana-ipb.id");
const citra = sesi("anggota@demo.racana-ipb.id");
const admin = sesi("admin@demo.racana-ipb.id");

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
const bukti = (nama = "nota.png") => new File([PNG], nama, { type: "image/png" });
const hariIniWIB = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const bukuId = (nama: "induk" | "dewan" | "kegiatan" | "sponsor") => DEMO_BUKU_KAS[nama];

const transaksiBaru = (over: Record<string, string> = {}) => ({
  bukuKasId: bukuId("induk"),
  tanggal: hariIniWIB(),
  jenis: "Pengeluaran",
  nominal: "75000",
  kategori: "Konsumsi",
  keterangan: "Snack rapat uji",
  kegiatanId: "",
  ...over,
});

async function saldo(nama: "induk" | "dewan" | "kegiatan" | "sponsor") {
  const k = await muatKonteks();
  return hitungSaldo(k.bukuKas.find((b) => b.id === bukuId(nama))!.saldoAwal, k.domain, bukuId(nama));
}

const auditAksi = (aksi: string) => recentDemoAudit().filter((a) => a.aksi === aksi);

beforeEach(() => resetDemoStore());

describe("data demo", () => {
  it("memiliki 4 buku kas, saldo tidak negatif, dan cashflow terisi pada 12 bulan", async () => {
    const k = await muatKonteks();
    expect(k.bukuKas.map((b) => b.nama).sort()).toEqual(["Kas Dewan Racana", "Kas Induk", "Kas Kegiatan", "Sponsorship"]);
    for (const b of k.bukuKas) expect(hitungSaldo(b.saldoAwal, k.domain, b.id)).toBeGreaterThanOrEqual(0);
    const cf = cashflowBulanan(k.domain, new Date(), 12);
    expect(cf).toHaveLength(12);
    expect(cf.filter((b) => b.pemasukan > 0 && b.pengeluaran > 0).length).toBeGreaterThanOrEqual(10);
  });

  it("setiap Iuran Lunas bertaut ke Pemasukan Kas Induk kategori Iuran", async () => {
    const lunas = (await keuanganRepo().listIuran({ status: ["Lunas"] })).slice(0, 25);
    expect(lunas.length).toBeGreaterThan(0);
    for (const i of lunas) {
      const t = await keuanganRepo().getTransaksi(i.transaksiId!);
      expect(t).toMatchObject({ iuranId: i.id, jenis: "Pemasukan", kategori: "Iuran", bukuKasId: bukuId("induk") });
    }
  });
});

describe("pencatatan Transaksi (Req 17)", () => {
  it("Pengeluaran tanpa bukti ditandai 'Bukti belum lengkap' dan masuk daftar tunggakan; lampirkan bukti melengkapinya", async () => {
    const rec = await catatTransaksi(bendahara, transaksiBaru());
    expect(rec.buktiStatus).toBe("belum");
    expect((await daftarTransaksi(bendahara)).tunggakan.map((t) => t.id)).toContain(rec.id);

    await lampirkanBukti(bendahara, { id: rec.id }, bukti());
    const sesudah = await keuanganRepo().getTransaksi(rec.id);
    expect(sesudah).toMatchObject({ buktiStatus: "lengkap" });
    expect(sesudah!.buktiPath).toMatch(/^demo\/transaksi\//);
    expect((await daftarTransaksi(bendahara)).tunggakan.map((t) => t.id)).not.toContain(rec.id);
  });

  it("menerima bukti JPG/PNG/PDF ≤ 5 MB dan menolak tipe atau ukuran lain (Req 17.7)", async () => {
    expect((await catatTransaksi(bendahara, transaksiBaru(), bukti())).buktiStatus).toBe("lengkap");
    const exe = new File([new Uint8Array([0x4d, 0x5a, 0x90, 0, 0, 0, 0, 0, 0, 0])], "nota.png", { type: "image/png" });
    await expect(catatTransaksi(bendahara, transaksiBaru(), exe)).rejects.toBeInstanceOf(AksiDitolakError);
    const besar = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "nota.png", { type: "image/png" });
    await expect(catatTransaksi(bendahara, transaksiBaru(), besar)).rejects.toMatchObject({ field: "bukti" });
  });

  it("memvalidasi isian wajib dan nominal bulat positif (Req 17.1)", async () => {
    await expect(catatTransaksi(bendahara, transaksiBaru({ nominal: "0" }))).rejects.toBeInstanceOf(InputTidakValidError);
    await expect(catatTransaksi(bendahara, transaksiBaru({ nominal: "12,5" }))).rejects.toBeInstanceOf(InputTidakValidError);
    await expect(catatTransaksi(bendahara, transaksiBaru({ keterangan: "" }))).rejects.toBeInstanceOf(InputTidakValidError);
    await expect(catatTransaksi(bendahara, transaksiBaru({ kategori: "Iuran", jenis: "Pemasukan" }))).rejects.toBeInstanceOf(InputTidakValidError);
  });

  it("hanya Bendahara yang boleh menulis; penolakan dicatat di Log Audit (Req 2.3)", async () => {
    await expect(catatTransaksi(citra, transaksiBaru())).rejects.toBeInstanceOf(ForbiddenError);
    await expect(catatTransaksi(ketua, transaksiBaru())).rejects.toBeInstanceOf(ForbiddenError);
    expect(auditAksi("akses_ditolak").length).toBeGreaterThanOrEqual(2);
  });

  it("Pengeluaran yang membuat saldo negatif butuh konfirmasi (Req 17.5)", async () => {
    const sebelum = await saldo("sponsor");
    const nominal = String(sebelum + 500_000);
    await expect(catatTransaksi(bendahara, transaksiBaru({ bukuKasId: bukuId("sponsor"), nominal }))).rejects.toMatchObject({ field: "konfirmasiNegatif" });
    expect(await saldo("sponsor")).toBe(sebelum);

    await catatTransaksi(bendahara, transaksiBaru({ bukuKasId: bukuId("sponsor"), nominal, konfirmasiNegatif: "on" }));
    expect(await saldo("sponsor")).toBe(-500_000);
    expect(auditAksi("transaksi_dicatat").at(0)?.sesudah).toMatchObject({ melewatiSaldoNegatif: true });
  });

  it("ubah wajib alasan dan mengaudit nilai sebelum dan sesudah (Req 17.4)", async () => {
    const rec = await catatTransaksi(bendahara, transaksiBaru({ nominal: "50000" }), bukti());
    const ubah = { id: rec.id, tanggal: rec.tanggal, nominal: "80000", kategori: "Konsumsi", keterangan: "Snack rapat uji (revisi)", kegiatanId: "" };
    await expect(ubahTransaksi(bendahara, { ...ubah, alasan: "" })).rejects.toBeInstanceOf(InputTidakValidError);

    await ubahTransaksi(bendahara, { ...ubah, alasan: "Salah ketik nominal" });
    const audit = auditAksi("transaksi_diubah")[0]!;
    expect(audit.sebelum).toMatchObject({ nominal: 50_000, keterangan: "Snack rapat uji" });
    expect(audit.sesudah).toMatchObject({ nominal: 80_000, keterangan: "Snack rapat uji (revisi)", alasanUbah: "Salah ketik nominal" });
    expect((await keuanganRepo().getTransaksi(rec.id))!.nominal).toBe(80_000);
  });

  it("simpan lalu batalkan mengembalikan saldo; alasan wajib; audit sebelum dan sesudah (Req 17.4, 17.6)", async () => {
    const awal = await saldo("induk");
    const rec = await catatTransaksi(bendahara, transaksiBaru({ nominal: "120000" }), bukti());
    expect(await saldo("induk")).toBe(awal - 120_000);
    await expect(batalkanTransaksi(bendahara, { id: rec.id, alasan: "" })).rejects.toBeInstanceOf(InputTidakValidError);

    await batalkanTransaksi(bendahara, { id: rec.id, alasan: "Tercatat dua kali" });
    expect(await saldo("induk")).toBe(awal);
    expect(auditAksi("transaksi_dibatalkan")[0]).toMatchObject({ sebelum: { dibatalkan: false, nominal: 120_000 }, sesudah: { dibatalkan: true, alasanUbah: "Tercatat dua kali" } });
    await expect(batalkanTransaksi(bendahara, { id: rec.id, alasan: "Sekali lagi" })).rejects.toBeTruthy();
  });

  it("Transaksi bertaut Iuran atau pencairan tidak dapat diubah langsung", async () => {
    const lunas = (await keuanganRepo().listIuran({ status: ["Lunas"] }))[0]!;
    await expect(batalkanTransaksi(bendahara, { id: lunas.transaksiId!, alasan: "Coba batalkan" })).rejects.toBeInstanceOf(AksiDitolakError);
  });
});

describe("Anggaran dan Pengajuan_Dana (Req 18)", () => {
  const input = (over: Record<string, string> = {}) => ({
    kegiatanId: DEMO_KEGIATAN.baktiDesa,
    posBiaya: JSON.stringify([
      { pos: "Cat", nominal: 400_000 },
      { pos: "Kuas", nominal: 100_000 },
    ]),
    tanggalDibutuhkan: hariIniWIB(),
    ...over,
  });

  it("alur pengajuan → setujui ganda → cairkan menghasilkan Pengeluaran tertaut", async () => {
    const p = await ajukanDana(reka, input());
    expect(p).toMatchObject({ status: "Diajukan", total: 500_000 });
    const penerima = demoNotifikasi().notifikasi.filter((n) => n.judul.startsWith("Pengajuan dana:")).map((n) => n.userId);
    expect(penerima).toEqual(expect.arrayContaining([bendahara.id, ketua.id]));

    await expect(cairkanPengajuan(bendahara, { id: p.id, bukuKasId: bukuId("kegiatan"), tanggal: hariIniWIB() })).rejects.toBeInstanceOf(AksiDitolakError);
    expect((await putusPengajuan(bendahara, { id: p.id, keputusan: "setujui" })).status).toBe("Diajukan");
    expect((await putusPengajuan(ketua, { id: p.id, keputusan: "setujui" })).status).toBe("Disetujui");

    const awal = await saldo("kegiatan");
    const trx = await cairkanPengajuan(bendahara, { id: p.id, bukuKasId: bukuId("kegiatan"), tanggal: hariIniWIB() });
    expect(trx).toMatchObject({ jenis: "Pengeluaran", nominal: 500_000, pengajuanDanaId: p.id, kegiatanId: DEMO_KEGIATAN.baktiDesa, buktiStatus: "belum" });
    expect(await saldo("kegiatan")).toBe(awal - 500_000);
    expect((await keuanganRepo().getPengajuan(p.id))!.status).toBe("Dicairkan");
    await expect(cairkanPengajuan(bendahara, { id: p.id, bukuKasId: bukuId("kegiatan"), tanggal: hariIniWIB() })).rejects.toBeInstanceOf(AksiDitolakError);
    expect(demoNotifikasi().notifikasi.some((n) => n.userId === reka.id && n.judul.startsWith("Dana dicairkan"))).toBe(true);
  });

  it("dua persetujuan harus dari dua orang berbeda", async () => {
    const ganda: SessionUser = { ...bendahara, roles: ["Bendahara", "Ketua_DR"], assignments: [...bendahara.assignments, ...ketua.assignments.filter((a) => a.role === "Ketua_DR")] };
    const p = await ajukanDana(reka, input());
    await putusPengajuan(ganda, { id: p.id, keputusan: "setujui" });
    await expect(putusPengajuan(ganda, { id: p.id, keputusan: "setujui" })).rejects.toBeInstanceOf(AksiDitolakError);
    expect((await keuanganRepo().getPengajuan(p.id))!.status).toBe("Diajukan");
  });

  it("menolak wajib beralasan dan memberi tahu pengaju (Req 18.4)", async () => {
    const p = await ajukanDana(reka, input());
    await expect(putusPengajuan(ketua, { id: p.id, keputusan: "tolak", alasanTolak: "" })).rejects.toBeInstanceOf(InputTidakValidError);
    await putusPengajuan(ketua, { id: p.id, keputusan: "tolak", alasanTolak: "Belum ada rincian dari bidang" });
    expect(await keuanganRepo().getPengajuan(p.id)).toMatchObject({ status: "Ditolak", alasanTolak: "Belum ada rincian dari bidang" });
    expect(demoNotifikasi().notifikasi.some((n) => n.userId === reka.id && n.judul.startsWith("Pengajuan dana ditolak"))).toBe(true);
  });

  it("pengajuan butuh Kegiatan, rincian pos, dan hak ajukan", async () => {
    await expect(ajukanDana(reka, input({ posBiaya: "[]" }))).rejects.toBeInstanceOf(InputTidakValidError);
    await expect(ajukanDana(reka, input({ kegiatanId: DEMO_KEGIATAN.pelatihanDasar }))).rejects.toBeTruthy(); // bukan kegiatan yang dipimpin
    await expect(ajukanDana(citra, input())).rejects.toBeInstanceOf(ForbiddenError);
    await expect(putusPengajuan(reka, { id: "00000000-0000-4000-8000-000000000001", keputusan: "setujui" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("rekap per Kegiatan menampilkan Anggaran, dicairkan, realisasi, selisih, dan label Melebihi anggaran (Req 18.5, 18.6)", async () => {
    const { rekap } = await rekapAnggaranKegiatan(bendahara);
    const kemah = rekap.find((r) => r.kegiatanId === DEMO_KEGIATAN.kemah)!;
    expect(kemah).toMatchObject({ anggaran: 3_500_000, totalDisetujui: 3_900_000, melebihiAnggaran: true });
    const bakti = rekap.find((r) => r.kegiatanId === DEMO_KEGIATAN.baktiDesa)!;
    expect(bakti.dicairkan).toBe(3_000_000);
    expect(bakti.selisih).toBe(bakti.anggaran! - bakti.realisasi);
    expect(bakti.melebihiAnggaran).toBe(false);

    // Pengajuan baru yang disetujui membuat Bakti Desa melewati anggaran.
    const p = await ajukanDana(reka, { kegiatanId: DEMO_KEGIATAN.baktiDesa, posBiaya: JSON.stringify([{ pos: "Tambahan besar", nominal: 3_600_000 }]), tanggalDibutuhkan: hariIniWIB() });
    await putusPengajuan(bendahara, { id: p.id, keputusan: "setujui" });
    await putusPengajuan(ketua, { id: p.id, keputusan: "setujui" });
    expect((await rekapAnggaranKegiatan(bendahara)).rekap.find((r) => r.kegiatanId === DEMO_KEGIATAN.baktiDesa)!.melebihiAnggaran).toBe(true);
    expect((await daftarPengajuan(ketua)).items.find((i) => i.id === p.id)!.melebihiAnggaran).toBe(true);
  });
});

describe("Iuran (Req 19)", () => {
  it("nominal minimal Rp1.000 dan Bendahara saja yang boleh menetapkan", async () => {
    await expect(tetapkanNominalIuran(bendahara, { nominal: "999" })).rejects.toBeInstanceOf(InputTidakValidError);
    await tetapkanNominalIuran(bendahara, { nominal: "1000" });
    expect(await keuanganRepo().nominalIuran()).toBe(1000);
    await expect(tetapkanNominalIuran(ketua, { nominal: "5000" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("cron membuat tagihan Belum Lunas bagi setiap Anggota aktif sekali per bulan", async () => {
    const depan = new Date(Date.now() + 40 * HARI_MS);
    const aktif = demoAnggota().anggota.filter((a) => a.status === "aktif").length;
    await tetapkanNominalIuran(bendahara, { nominal: "12500" });
    const a = await buatTagihanIuranBulanan(depan);
    expect(a).toMatchObject({ dibuat: aktif, nominal: 12_500 });
    const tagihan = await keuanganRepo().listIuran({ bulan: a.bulan });
    expect(tagihan).toHaveLength(aktif);
    expect(tagihan.every((i) => i.status === "Belum Lunas" && i.nominal === 12_500)).toBe(true);
    expect((await buatTagihanIuranBulanan(depan)).dibuat).toBe(0);
    const berakun = demoAnggota().anggota.filter((a) => a.status === "aktif" && a.userId).length;
    expect(demoNotifikasi().notifikasi.filter((n) => n.judul.startsWith("Tagihan iuran") && n.isi?.includes("12.500")).length).toBe(berakun);
  });

  async function iuranBelumLunas() {
    const [i] = await keuanganRepo().listIuran({ anggotaId: citra.anggotaId!, status: ["Belum Lunas"] });
    if (i) return i;
    // Citra aktif; buat tagihan bulan depan bila seed tidak menyisakan tunggakan.
    await buatTagihanIuranBulanan(new Date(Date.now() + 40 * HARI_MS));
    return (await keuanganRepo().listIuran({ anggotaId: citra.anggotaId!, status: ["Belum Lunas"] }))[0]!;
  }

  it("catat pembayaran → Lunas + Pemasukan Kas Induk, idempoten", async () => {
    const i = await iuranBelumLunas();
    const awal = await saldo("induk");
    const trx = await catatBayarIuran(bendahara, { id: i.id });
    expect(trx).toMatchObject({ jenis: "Pemasukan", bukuKasId: bukuId("induk"), nominal: i.nominal, kategori: "Iuran", iuranId: i.id });
    expect((await keuanganRepo().getIuran(i.id))).toMatchObject({ status: "Lunas", transaksiId: trx.id });
    expect(await saldo("induk")).toBe(awal + i.nominal);
    await expect(catatBayarIuran(bendahara, { id: i.id })).rejects.toBeInstanceOf(AksiDitolakError);
    expect(await saldo("induk")).toBe(awal + i.nominal);
    await expect(catatBayarIuran(citra, { id: i.id })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("unggah bukti → Menunggu Verifikasi; terima → Lunas; tolak → Belum Lunas dengan alasan", async () => {
    const i = await iuranBelumLunas();
    await expect(unggahBuktiIuran(citra, { id: i.id }, null)).rejects.toMatchObject({ field: "bukti" });
    await unggahBuktiIuran(citra, { id: i.id }, bukti("transfer.png"));
    expect(await keuanganRepo().getIuran(i.id)).toMatchObject({ status: "Menunggu Verifikasi" });
    expect(demoNotifikasi().notifikasi.some((n) => n.userId === bendahara.id && n.judul === "Bukti iuran menunggu verifikasi")).toBe(true);

    await expect(verifikasiIuran(bendahara, { id: i.id, keputusan: "tolak", alasanTolak: "" })).rejects.toBeInstanceOf(InputTidakValidError);
    await verifikasiIuran(bendahara, { id: i.id, keputusan: "tolak", alasanTolak: "Nominal tidak sesuai" });
    expect((await keuanganRepo().getIuran(i.id))!.status).toBe("Belum Lunas");

    await unggahBuktiIuran(citra, { id: i.id }, bukti("transfer2.png"));
    await verifikasiIuran(bendahara, { id: i.id, keputusan: "terima" });
    const lunas = (await keuanganRepo().getIuran(i.id))!;
    expect(lunas.status).toBe("Lunas");
    expect(lunas.transaksiId).toBeTruthy();
  });

  it("Anggota hanya dapat mengunggah bukti untuk iurannya sendiri; Iuran Saya menghitung tunggakan", async () => {
    const lain = (await keuanganRepo().listIuran()).find((i) => i.anggotaId !== citra.anggotaId && i.status === "Belum Lunas");
    if (lain) await expect(unggahBuktiIuran(citra, { id: lain.id }, bukti())).rejects.toBeInstanceOf(ForbiddenError);
    const saya = await iuranSaya(citra);
    expect(saya.punyaProfil).toBe(true);
    expect(saya.tunggakan).toBe(saya.items.filter((i) => i.status === "Belum Lunas").reduce((s, i) => s + i.nominal, 0));
    const ringkas = await daftarIuran(bendahara, bulanTagihan(new Date()));
    expect(ringkas.ringkasan.lunas.jumlah + ringkas.ringkasan.menunggu.jumlah + ringkas.ringkasan.belum.jumlah).toBe(ringkas.rows.length);
  });
});

/** Ambil seluruh string teks dari PDF buatan `buatPdf` (aliran tidak dikompres). */
function teksPdf(bytes: Uint8Array): string {
  const s = Buffer.from(bytes).toString("latin1");
  return [...s.matchAll(/\((.*)\) Tj/g)].map((m) => m[1]!.replace(/\\([()\\])/g, "$1")).join("\n").replace(/\u00a0/g, " ");
}

async function angkaXlsx(bytes: Uint8Array): Promise<number[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer);
  const out: number[] = [];
  wb.getWorksheet("Laporan")!.eachRow((row) => row.eachCell((c) => typeof c.value === "number" && out.push(c.value)));
  return out;
}

describe("laporan keuangan (Req 21)", () => {
  const dari = () => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1)).toISOString().slice(0, 10);
  };

  it("memuat saldo awal, rincian per kategori, dan saldo akhir yang konsisten dengan domain", async () => {
    const { model } = await laporanKeuangan(bendahara, { dari: dari(), sampai: hariIniWIB(), buku: bukuId("induk") });
    const k = await muatKonteks();
    const awal = new Date(`${dari()}T00:00:00+07:00`);
    const akhir = new Date(new Date(`${hariIniWIB()}T00:00:00+07:00`).getTime() + HARI_MS);
    const ref = ringkasPeriode(k.bukuKas.find((b) => b.id === bukuId("induk"))!.saldoAwal, k.domain, { mulai: awal, selesai: akhir }, bukuId("induk"));
    expect(model).toMatchObject({ saldoAwal: ref.saldoAwal, totalPemasukan: ref.pemasukan, totalPengeluaran: ref.pengeluaran, saldoAkhir: ref.saldoAkhir });
    expect(model.saldoAkhir - model.saldoAwal).toBe(model.totalPemasukan - model.totalPengeluaran);
    expect(model.pemasukan.reduce((s, r) => s + r.total, 0)).toBe(model.totalPemasukan);
    expect(model.pengeluaran.reduce((s, r) => s + r.total, 0)).toBe(model.totalPengeluaran);
    await expect(laporanKeuangan(bendahara, { dari: "2026-05-02", sampai: "2026-05-01" })).rejects.toBeInstanceOf(InputTidakValidError);
    await expect(laporanKeuangan(citra, { dari: dari(), sampai: hariIniWIB() })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("PDF dan XLSX memuat angka yang sama dengan laporan di layar", async () => {
    const input = { dari: dari(), sampai: hariIniWIB(), buku: "" };
    const { dokumen } = await laporanKeuangan(bendahara, input);
    const angkaLayar = dokumen.baris.flatMap((b) => b.sel.filter((s) => s.angka !== undefined).map((s) => s.angka!));
    expect(angkaLayar.length).toBeGreaterThan(5);

    const xlsx = await eksporLaporanKeuangan(bendahara, input, "xlsx");
    expect(xlsx.tipe).toContain("spreadsheetml");
    expect(await angkaXlsx(xlsx.isi)).toEqual(angkaLayar);

    const pdf = await eksporLaporanKeuangan(bendahara, input, "pdf");
    expect(pdf.nama.endsWith(".pdf")).toBe(true);
    expect(Buffer.from(pdf.isi.subarray(0, 5)).toString()).toBe("%PDF-");
    const teks = teksPdf(pdf.isi);
    for (const b of dokumen.baris) for (const s of b.sel) if (s.angka !== undefined) expect(teks).toContain(fmtRupiah(s.angka).replace(/\u00a0/g, " "));
  });

  it("laporan Kegiatan memuat anggaran, realisasi, daftar bukti, dan sama di PDF/XLSX (Req 21.3)", async () => {
    const { model, dokumen } = await laporanKegiatan(bendahara, { kegiatan: DEMO_KEGIATAN.pelatihanDasar });
    expect(model).toMatchObject({ anggaran: 4_200_000, melebihiAnggaran: false });
    expect(model.realisasi).toBe(model.transaksi.reduce((s, t) => s + t.nominal, 0));
    expect(model.selisih).toBe(model.anggaran! - model.realisasi);
    expect(model.transaksi.some((t) => !t.adaBukti)).toBe(true);
    const xlsx = await eksporLaporanKegiatan(bendahara, { kegiatan: DEMO_KEGIATAN.pelatihanDasar }, "xlsx");
    expect(await angkaXlsx(xlsx.isi)).toEqual(dokumen.baris.flatMap((b) => b.sel.filter((s) => s.angka !== undefined).map((s) => s.angka!)));
  });
});

describe("pengingat Musyawarah Racana (Req 21.4)", () => {
  it("menjadwalkan pengingat Bendahara tepat 14 hari sebelum dan mengirimnya sekali", async () => {
    const musyawarah = (await rapatRepo().list({ status: ["terjadwal"] })).find((r) => r.jenisRapat === "Musyawarah_Racana")!;
    const now = new Date();
    const hasil = await pengingatLaporanKeuangan(now);
    expect(hasil.musyawarah).toBeGreaterThanOrEqual(1);
    expect((await pengingatLaporanKeuangan(now)).penerima).toBe(0); // idempoten

    const jatuhTempo = new Date(musyawarah.mulai.getTime() - 14 * HARI_MS);
    const antri = demoNotifikasi().outbox.filter((o) => o.dedupeKey?.startsWith(`laporan-keuangan:${musyawarah.id}`));
    expect(antri).toHaveLength(1);
    expect(antri[0]!.userId).toBe(bendahara.id);
    expect(antri[0]!.nextAttempt.getTime()).toBe(Math.max(now.getTime(), jatuhTempo.getTime()));

    await prosesOutbox({ now: new Date(antri[0]!.nextAttempt.getTime() + 1000) });
    const terima = demoNotifikasi().notifikasi.filter((n) => n.userId === bendahara.id && n.judul === "Siapkan laporan keuangan untuk Musyawarah Racana");
    expect(terima).toHaveLength(1);
    expect(terima[0]!.tautan).toBe("/pengurus/keuangan/laporan");
  });
});

describe("Transparansi Keuangan (Req 20)", () => {
  const f = (q: Record<string, string> = {}) => bacaFilterTransparansi(q);

  it("saldo, cashflow 12 bulan, dan ringkasan bulan rekonsiliatif dengan fungsi domain (Req 20.1, 20.5)", async () => {
    const now = new Date();
    const d = await dataTransparansi(citra, f(), now);
    const k = await muatKonteks();
    expect(d.bukuKas).toHaveLength(4);
    for (const b of d.bukuKas) expect(b.saldo).toBe(hitungSaldo(k.bukuKas.find((x) => x.id === b.id)!.saldoAwal, k.domain, b.id));
    expect(d.totalSaldo).toBe(d.bukuKas.reduce((s, b) => s + b.saldo, 0));
    expect(d.cashflow).toHaveLength(12);
    expect(d.cashflow).toEqual(cashflowBulanan(k.domain, now, 12));

    const r = d.ringkasanBulan;
    expect(r.saldoAkhir - r.saldoAwal).toBe(r.pemasukan - r.pengeluaran);
    const mulai = awalBulanWIB(tahunWIB(now), bulanWIB(now) - 11);
    const selesai = awalBulanWIB(tahunWIB(now), bulanWIB(now) + 1);
    const tahunan = ringkasPeriode(k.bukuKas.reduce((s, b) => s + b.saldoAwal, 0), k.domain, { mulai, selesai });
    expect(d.cashflow.reduce((s, b) => s + b.pemasukan - b.pengeluaran, 0)).toBe(tahunan.saldoAkhir - tahunan.saldoAwal);
  });

  it("angka mengikuti saringan Buku_Kas dan bulan pada ringkasan dan daftar", async () => {
    const now = new Date();
    const bulan = d12(now);
    const d = await dataTransparansi(citra, f({ buku: bukuId("kegiatan"), bulan }), now);
    expect(d.transaksi.every((t) => t.bukuKasNama === "Kas Kegiatan" && t.tanggal.startsWith(bulan))).toBe(true);
    const k = await muatKonteks();
    const [th, bl] = bulan.split("-").map(Number) as [number, number];
    const ref = ringkasPeriode(k.bukuKas.find((b) => b.id === bukuId("kegiatan"))!.saldoAwal, k.domain, { mulai: awalBulanWIB(th, bl), selesai: awalBulanWIB(th, bl + 1) }, bukuId("kegiatan"));
    expect(d.ringkasanBulan).toEqual(ref);
    expect(d.cashflow).toEqual(cashflowBulanan(k.domain, now, 12, bukuId("kegiatan")));
  });

  it("menyaring daftar menurut bulan, kategori, buku kas, dan kegiatan (Req 20.3)", async () => {
    const now = new Date();
    const semua = await dataTransparansi(citra, f(), now);
    expect(semua.total).toBeGreaterThan(20);
    const kategori = await dataTransparansi(citra, f({ kategori: "Konsumsi" }), now);
    expect(kategori.total).toBeGreaterThan(0);
    expect(kategori.total).toBeLessThan(semua.total);
    expect(kategori.transaksi.every((t) => t.kategori === "Konsumsi")).toBe(true);
    const kegiatan = await dataTransparansi(citra, f({ kegiatan: DEMO_KEGIATAN.pelatihanDasar }), now);
    expect(kegiatan.total).toBeGreaterThan(0);
    expect(kegiatan.transaksi.every((t) => t.kegiatanNama === "Pelatihan Dasar Calon Pandega")).toBe(true);
    const buku = await dataTransparansi(citra, f({ buku: bukuId("sponsor") }), now);
    expect(buku.transaksi.every((t) => t.bukuKasNama === "Sponsorship")).toBe(true);
    const bulan = await dataTransparansi(citra, f({ bulan: d12(now) }), now);
    expect(bulan.transaksi.every((t) => t.tanggal.startsWith(d12(now)))).toBe(true);
    expect(kategori.totalSaringan.pengeluaran).toBe(kategori.transaksi.length === kategori.total ? kategori.transaksi.reduce((s, t) => s + (t.jenis === "Pengeluaran" ? t.nominal : 0), 0) : kategori.totalSaringan.pengeluaran);
  });

  it("identitas pembayar Iuran tidak pernah tampil; hanya total per bulan (Req 20.4)", async () => {
    const now = new Date();
    const d = await dataTransparansi(citra, { ...f(), kategori: "Iuran" }, now);
    expect(d.transaksi.length).toBeGreaterThan(0);
    expect(d.transaksi.every((t) => t.agregatIuran && t.keterangan.startsWith("Total iuran anggota") && !t.adaBukti)).toBe(true);
    const k = await muatKonteks();
    const lunasAktif = k.transaksi.filter((t) => t.iuranId && !t.dibatalkan).reduce((s, t) => s + t.nominal, 0);
    expect(d.totalSaringan.pemasukan).toBe(lunasAktif);

    const semua = await dataTransparansi(citra, { ...f(), halaman: 1 }, now);
    const json = JSON.stringify([d, semua]);
    for (const a of demoAnggota().anggota) expect(json).not.toContain(a.nama);
    for (const i of await keuanganRepo().listIuran()) expect(json).not.toContain(i.id);
  });

  it("transaksi baru Bendahara langsung tampak dan totalnya ikut berubah", async () => {
    const now = new Date();
    const sebelum = await dataTransparansi(citra, f(), now);
    const rec = await catatTransaksi(bendahara, transaksiBaru({ nominal: "99000", keterangan: "Konsumsi uji transparansi" }), bukti());
    const sesudah = await dataTransparansi(citra, f(), now);
    expect(sesudah.total).toBe(sebelum.total + 1);
    expect(sesudah.totalSaldo).toBe(sebelum.totalSaldo - 99_000);
    expect(sesudah.transaksi.find((t) => t.id === rec.id)).toMatchObject({ keterangan: "Konsumsi uji transparansi", nominal: 99_000, adaBukti: true });
    await batalkanTransaksi(bendahara, { id: rec.id, alasan: "Uji" });
    expect((await dataTransparansi(citra, f(), now)).total).toBe(sebelum.total);
  });

  it("peran tanpa izin transparansi ditolak", async () => {
    await expect(dataTransparansi(admin, f())).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("keDomain menjaga tanggal kalender WIB", () => {
    const t = demoKeuangan().transaksi[0]!;
    expect(keDomain(t).tanggal.toISOString()).toBe(`${t.tanggal}T05:00:00.000Z`);
  });
});

/** Bulan `YYYY-MM` yang pasti punya transaksi seed: dua bulan lalu. */
function d12(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1)).toISOString().slice(0, 7);
}
