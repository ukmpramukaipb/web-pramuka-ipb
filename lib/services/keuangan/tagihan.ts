/**
 * Tagihan sekali bayar dengan satu QRIS statis. Bendahara membuat tagihan untuk seluruh Anggota aktif, satu jenjang,
 * atau Anggota pilihan; Anggota membayar lewat QRIS lalu menekan "Saya sudah bayar"; Bendahara memverifikasi secara
 * manual. Verifikasi Lunas membuat Pemasukan bertaut (seperti Iuran), sehingga saldo dan laporan ikut terhitung.
 *
 * Izin: baca = `keuangan.baca`, seluruh aksi Bendahara = `keuangan.kelola` (sama dengan verifikasi Iuran),
 * Anggota = `iuran.diri` dengan scope `anggotaId` baris miliknya. Setiap perubahan dicatat di Log_Audit.
 */
import "server-only";
import QRCode from "qrcode";
import { can } from "@/lib/authz/can";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import { getStatusMeta } from "@/lib/design/status";
import { escapeCSV } from "@/lib/domain/csv";
import { LABEL_JENJANG } from "@/lib/domain/jenjang";
import { fmtRupiah, fmtTanggal, fmtWaktu } from "@/lib/format";
import { kirimNotifikasi } from "@/lib/notif";
import type { BerkasMasuk } from "@/lib/supabase/storage";
import {
  bebaskanTagihanSchema,
  buatTagihanSchema,
  idTagihanSchema,
  klaimTagihanSchema,
  lunasTanpaKlaimSchema,
  qrisSchema,
  statusTagihanSchema,
  ubahTagihanSchema,
  verifikasiTagihanSchema,
} from "@/lib/validation/keuangan-tagihan";
import { anggotaRepo } from "../anggota/repo";
import type { AnggotaRecord } from "../anggota/types";
import { AksiDitolakError, parseInput, TidakDitemukanError } from "../errors";
import { usesDatabase } from "../mode";
import { organisasiRepo } from "../organisasi/repo";
import { hariIni } from "../organisasi/types";
import { withTransaction } from "../tx";
import { hapusBerkasBukti, isiBerkasBukti, simpanBukti } from "./berkas";
import { userIdsPeran } from "./index";
import { keuanganRepo } from "./repo";
import { tagihanRepo } from "./tagihan-repo";
import type { BukuKasRecord, QrisRecord, StatusTagihanAnggota, TagihanAnggotaRecord, TagihanRecord } from "./types";

type Actor = SessionUser;

const TAUTAN_ANGGOTA = "/anggota/tagihan";
const tautanRincian = (id: string, status?: StatusTagihanAnggota) => `/pengurus/keuangan/tagihan/${id}${status ? `?status=${status}` : ""}`;
export const KATEGORI_TRANSAKSI_TAGIHAN = "Tagihan";

/* ---------------- Bentuk data untuk halaman ---------------- */

export interface RingkasTagihan {
  sasaran: number;
  lunas: number;
  menunggu: number;
  belum: number;
  dibebaskan: number;
  /** Total nominal yang sudah Lunas. */
  terkumpul: number;
  /** Total nominal yang belum dibayar (belum bayar + menunggu verifikasi). */
  sisa: number;
  /** Persentase selesai (lunas + dibebaskan) dari sasaran, 0–100. */
  persen: number;
}

export interface TagihanItem {
  id: string;
  judul: string;
  keterangan: string | null;
  nominal: number;
  tenggat: string;
  bukuKasId: string;
  bukuKasNama: string;
  sasaranLabel: string;
  ditutup: boolean;
  /** Tenggat sudah lewat dan tagihan belum ditutup. */
  lewatTenggat: boolean;
  dibuatPada: string;
  ringkas: RingkasTagihan;
  /** Nominal hanya boleh diubah selama belum ada yang membayar atau mengirim klaim. */
  bolehUbahNominal: boolean;
  /** Tagihan hanya boleh dihapus selama belum ada pembayaran yang diverifikasi. */
  bolehHapus: boolean;
}

export interface KlaimItem {
  id: string;
  tagihanId: string;
  judulTagihan: string;
  nominal: number;
  bukuKasId: string;
  nama: string;
  klaimPada: string | null;
  catatanAnggota: string | null;
  adaBukti: boolean;
}

export interface BarisRincian {
  id: string;
  anggotaId: string;
  nama: string;
  keterangan: string;
  status: StatusTagihanAnggota;
  klaimPada: string | null;
  catatanAnggota: string | null;
  alasanTolak: string | null;
  catatanBendahara: string | null;
  adaBukti: boolean;
  diverifikasiPada: string | null;
  diverifikasiOleh: string | null;
}

export interface TagihanSayaItem {
  /** ID baris tagihan_anggota (dipakai untuk klaim dan batal klaim). */
  id: string;
  tagihanId: string;
  judul: string;
  keterangan: string | null;
  nominal: number;
  tenggat: string;
  status: StatusTagihanAnggota;
  ditutup: boolean;
  lewatTenggat: boolean;
  /** Boleh menekan "Bayar" / "Saya sudah bayar". */
  bisaBayar: boolean;
  /** Boleh membatalkan klaim yang masih menunggu verifikasi. */
  bisaBatal: boolean;
  alasanTolak: string | null;
  catatanAnggota: string | null;
  catatanBendahara: string | null;
  klaimPada: string | null;
  adaBukti: boolean;
  diverifikasiPada: string | null;
}

export interface InfoQris {
  /** Alamat gambar (rute berotorisasi) dengan penanda versi agar cache peramban berganti saat QRIS diganti. */
  src: string;
  unduh: string;
  namaPenerima: string | null;
  catatan: string | null;
  diubahPada: string;
}

export interface OpsiAnggotaTagihan {
  id: string;
  nama: string;
  keterangan: string | null;
  tanda: string | null;
  jenjang: AnggotaRecord["jenjang"];
}

/* ---------------- Pembantu ---------------- */

function ringkasBaris(nominal: number, baris: readonly TagihanAnggotaRecord[]): RingkasTagihan {
  const n = (s: StatusTagihanAnggota) => baris.filter((b) => b.status === s).length;
  const lunas = n("lunas");
  const dibebaskan = n("dibebaskan");
  const menunggu = n("menunggu_verifikasi");
  const belum = n("belum_bayar");
  return {
    sasaran: baris.length,
    lunas,
    menunggu,
    belum,
    dibebaskan,
    terkumpul: lunas * nominal,
    sisa: (belum + menunggu) * nominal,
    persen: baris.length === 0 ? 0 : Math.round(((lunas + dibebaskan) / baris.length) * 100),
  };
}

function labelSasaran(t: TagihanRecord, jumlah: number): string {
  if (t.sasaran === "semua") return `Semua anggota aktif (${jumlah} orang)`;
  if (t.sasaran === "jenjang" && t.sasaranJenjang) return `${LABEL_JENJANG[t.sasaranJenjang]} aktif (${jumlah} orang)`;
  return `${jumlah} anggota pilihan`;
}

function keItem(t: TagihanRecord, baris: readonly TagihanAnggotaRecord[], bukuKas: readonly BukuKasRecord[], now: Date): TagihanItem {
  const milik = baris.filter((b) => b.tagihanId === t.id);
  return {
    id: t.id,
    judul: t.judul,
    keterangan: t.keterangan,
    nominal: t.nominal,
    tenggat: t.tenggat,
    bukuKasId: t.bukuKasId,
    bukuKasNama: bukuKas.find((b) => b.id === t.bukuKasId)?.nama ?? "Buku kas",
    sasaranLabel: labelSasaran(t, milik.length),
    ditutup: t.ditutup,
    lewatTenggat: !t.ditutup && t.tenggat < hariIni(now),
    dibuatPada: t.dibuatPada.toISOString(),
    ringkas: ringkasBaris(t.nominal, milik),
    bolehUbahNominal: !milik.some((b) => b.status === "lunas" || b.status === "menunggu_verifikasi"),
    bolehHapus: !milik.some((b) => b.status === "lunas"),
  };
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);

async function muatTagihan(id: string): Promise<TagihanRecord> {
  const t = await tagihanRepo().getTagihan(id);
  if (!t) throw new TidakDitemukanError("Tagihan tidak ditemukan.");
  return t;
}

async function muatBaris(id: string): Promise<{ baris: TagihanAnggotaRecord; tagihan: TagihanRecord }> {
  const baris = await tagihanRepo().getBaris(id);
  if (!baris) throw new TidakDitemukanError("Tagihan tidak ditemukan.");
  return { baris, tagihan: await muatTagihan(baris.tagihanId) };
}

async function muatBukuKas(id: string, field = "bukuKasId"): Promise<BukuKasRecord> {
  const buku = (await keuanganRepo().listBukuKas()).find((b) => b.id === id);
  if (!buku) throw new AksiDitolakError("Buku kas tidak ditemukan.", field);
  return buku;
}

async function userIdAnggota(anggotaId: string): Promise<string[]> {
  const a = await anggotaRepo().get(anggotaId);
  return a?.userId ? [a.userId] : [];
}

async function namaAkun(): Promise<Map<string, string>> {
  return new Map((await organisasiRepo().listAkun()).map((a) => [a.id, a.nama]));
}

const PESAN_SUDAH_DIPROSES = "Status tagihan ini baru saja berubah. Muat ulang halaman lalu coba lagi.";

/* ---------------- QRIS (satu, statis) ---------------- */

function keInfoQris(q: QrisRecord): InfoQris {
  const v = encodeURIComponent(q.diubahPada);
  return { src: `/api/keuangan/qris?v=${v}`, unduh: `/api/keuangan/qris?v=${v}&unduh=1`, namaPenerima: q.namaPenerima, catatan: q.catatan, diubahPada: q.diubahPada };
}

/** QRIS boleh dilihat setiap Anggota (untuk membayar) dan pembaca keuangan (Bendahara, Ketua DR, Pembina). */
async function bolehLihatQris(user: Actor): Promise<void> {
  if (can(user, "keuangan.baca")) return;
  await authorize(user, "iuran.diri");
}

/** Info QRIS untuk ditampilkan, atau null bila Bendahara belum memasangnya. */
export async function infoQris(user: Actor): Promise<InfoQris | null> {
  await bolehLihatQris(user);
  const q = await tagihanRepo().qris();
  return q ? keInfoQris(q) : null;
}

/** Isi gambar QRIS untuk rute `/api/keuangan/qris`. Mode demo tanpa berkas: QR contoh dibuat saat itu juga. */
export async function bukaGambarQris(user: Actor): Promise<{ bytes: Uint8Array; mime: string; nama: string }> {
  await bolehLihatQris(user);
  const q = await tagihanRepo().qris();
  if (!q) throw new TidakDitemukanError("QRIS belum dipasang Bendahara.");
  const isi = await isiBerkasBukti(q.path);
  const ext = q.mime === "image/png" ? "png" : "jpg";
  if (isi) return { bytes: isi.bytes, mime: q.mime, nama: `qris-racana-ipb.${ext}` };
  if (usesDatabase()) throw new TidakDitemukanError("Gambar QRIS tidak ditemukan. Minta Bendahara memasang ulang QRIS.");
  const png = await QRCode.toBuffer("CONTOH QRIS MODE DEMO RACANA IPB - BUKAN UNTUK PEMBAYARAN", { type: "png", width: 640, margin: 2, errorCorrectionLevel: "M" });
  return { bytes: new Uint8Array(png), mime: "image/png", nama: "qris-contoh-demo.png" };
}

const mimeDariPath = (path: string) => (path.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg");

/** Pasang atau ganti QRIS. Tanpa berkas baru, hanya teks pendamping yang diperbarui. */
export async function simpanQris(user: Actor, input: unknown, gambar: BerkasMasuk | null, now = new Date()) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(qrisSchema, input);
  const repo = tagihanRepo();
  const sebelum = await repo.qris();
  const adaBerkas = Boolean(gambar && gambar.size > 0);
  if (!adaBerkas && !sebelum) throw new AksiDitolakError("Pilih gambar QRIS (JPG atau PNG, maksimal 2 MB).", "qris");
  const pathBaru = adaBerkas ? await simpanBukti(gambar, ["qris"], "qris", "qris") : null;
  const rec: QrisRecord = {
    path: pathBaru ?? sebelum!.path,
    mime: pathBaru ? mimeDariPath(pathBaru) : sebelum!.mime,
    namaPenerima: v.namaPenerima,
    catatan: v.catatan,
    diubahPada: now.toISOString(),
  };
  await withTransaction(async (u) => {
    await tagihanRepo(u.db).setQris(rec, user.id);
    await u.audit({
      pelakuId: user.id,
      aksi: sebelum ? (pathBaru ? "qris_diganti" : "qris_diubah") : "qris_dipasang",
      entitas: "pengaturan_sistem",
      entitasId: "qris_pembayaran",
      sebelum: sebelum ? { path: sebelum.path, namaPenerima: sebelum.namaPenerima, catatan: sebelum.catatan } : null,
      sesudah: { path: rec.path, namaPenerima: rec.namaPenerima, catatan: rec.catatan },
    });
  });
  if (pathBaru && sebelum && sebelum.path !== pathBaru) await hapusBerkasBukti([sebelum.path]);
  return { baru: !sebelum, gambarDiganti: Boolean(pathBaru && sebelum) };
}

/** Hapus QRIS; Anggota melihat pesan "QRIS belum dipasang" sampai Bendahara memasang lagi. */
export async function hapusQris(user: Actor) {
  await authorize(user, "keuangan.kelola");
  const sebelum = await tagihanRepo().qris();
  if (!sebelum) throw new AksiDitolakError("QRIS belum dipasang.");
  await withTransaction(async (u) => {
    await tagihanRepo(u.db).setQris(null, user.id);
    await u.audit({ pelakuId: user.id, aksi: "qris_dihapus", entitas: "pengaturan_sistem", entitasId: "qris_pembayaran", sebelum: { path: sebelum.path, namaPenerima: sebelum.namaPenerima, catatan: sebelum.catatan }, sesudah: null });
  });
  await hapusBerkasBukti([sebelum.path]);
}

/* ---------------- Pembacaan Bendahara ---------------- */

/** Halaman Tagihan Bendahara: daftar tagihan dengan progres, antrean klaim lintas tagihan, QRIS, dan opsi formulir. */
export async function halamanTagihan(user: Actor, now = new Date()) {
  await authorize(user, "keuangan.baca");
  const repo = tagihanRepo();
  const [daftar, baris, bukuKas, qris, anggota] = await Promise.all([repo.listTagihan(), repo.listBaris(), keuanganRepo().listBukuKas(), repo.qris(), anggotaRepo().listAll({})]);
  const bolehKelola = can(user, "keuangan.kelola");
  const petaTagihan = new Map(daftar.map((t) => [t.id, t]));
  const petaNama = new Map(anggota.map((a) => [a.id, a.nama]));
  const items = daftar.map((t) => keItem(t, baris, bukuKas, now));
  // Tagihan terbuka di atas (tenggat terdekat lebih dulu), lalu yang ditutup.
  items.sort((a, b) => Number(a.ditutup) - Number(b.ditutup) || (a.ditutup ? b.dibuatPada.localeCompare(a.dibuatPada) : a.tenggat.localeCompare(b.tenggat)));
  const antrean = baris
    .filter((b) => b.status === "menunggu_verifikasi")
    .map<KlaimItem>((b) => {
      const t = petaTagihan.get(b.tagihanId)!;
      return { id: b.id, tagihanId: t.id, judulTagihan: t.judul, nominal: t.nominal, bukuKasId: t.bukuKasId, nama: petaNama.get(b.anggotaId) ?? "Anggota", klaimPada: iso(b.klaimPada), catatanAnggota: b.catatanAnggota, adaBukti: Boolean(b.buktiPath) };
    })
    .sort((a, b) => (a.klaimPada ?? "").localeCompare(b.klaimPada ?? ""));
  const aktif = anggota.filter((a) => a.status === "aktif").sort((a, b) => a.nama.localeCompare(b.nama, "id"));
  return {
    bolehKelola,
    hari: hariIni(now),
    items,
    antrean,
    qris: qris ? keInfoQris(qris) : null,
    bukuKas: bukuKas.map((b) => ({ id: b.id, nama: b.nama })),
    opsiAnggota: bolehKelola
      ? aktif.map<OpsiAnggotaTagihan>((a) => ({ id: a.id, nama: a.nama, keterangan: [LABEL_JENJANG[a.jenjang], a.nim].filter(Boolean).join(" · "), tanda: a.userId ? null : "Belum punya akun", jenjang: a.jenjang }))
      : [],
    ringkas: {
      terbuka: items.filter((i) => !i.ditutup).length,
      menunggu: antrean.length,
      terkumpul: items.reduce((s, i) => s + i.ringkas.terkumpul, 0),
      sisa: items.filter((i) => !i.ditutup).reduce((s, i) => s + i.ringkas.sisa, 0),
    },
  };
}

/** Rincian satu tagihan: baris per Anggota dengan saringan status dan nama. */
export async function rincianTagihan(user: Actor, id: string, f: { status?: StatusTagihanAnggota; q?: string } = {}, now = new Date()) {
  await authorize(user, "keuangan.baca");
  const t = await muatTagihan(id);
  const repo = tagihanRepo();
  const [baris, bukuKas, anggota, akun] = await Promise.all([repo.listBaris({ tagihanId: t.id }), keuanganRepo().listBukuKas(), anggotaRepo().listAll({}), namaAkun()]);
  const petaAnggota = new Map(anggota.map((a) => [a.id, a]));
  const semua = baris
    .map<BarisRincian>((b) => {
      const a = petaAnggota.get(b.anggotaId);
      return {
        id: b.id,
        anggotaId: b.anggotaId,
        nama: a?.nama ?? "Anggota",
        keterangan: a ? [LABEL_JENJANG[a.jenjang], a.nim].filter(Boolean).join(" · ") : "",
        status: b.status,
        klaimPada: iso(b.klaimPada),
        catatanAnggota: b.catatanAnggota,
        alasanTolak: b.alasanTolak,
        catatanBendahara: b.catatanBendahara,
        adaBukti: Boolean(b.buktiPath),
        diverifikasiPada: iso(b.diverifikasiPada),
        diverifikasiOleh: b.diverifikasiOleh ? (akun.get(b.diverifikasiOleh) ?? "Bendahara") : null,
      };
    })
    .sort((a, b) => a.nama.localeCompare(b.nama, "id"));
  const kata = f.q?.toLowerCase();
  const rows = semua.filter((r) => (!f.status || r.status === f.status) && (!kata || r.nama.toLowerCase().includes(kata) || r.keterangan.toLowerCase().includes(kata)));
  return {
    bolehKelola: can(user, "keuangan.kelola"),
    tagihan: keItem(t, baris, bukuKas, now),
    rows,
    totalBaris: semua.length,
    saringan: { status: f.status ?? null, q: f.q ?? "" },
    bukuKas: bukuKas.map((b) => ({ id: b.id, nama: b.nama })),
    hari: hariIni(now),
  };
}

/* ---------------- Pembacaan Anggota ---------------- */

function urutTagihanSaya(a: TagihanSayaItem, b: TagihanSayaItem): number {
  const kelompok = (x: TagihanSayaItem) => (x.bisaBayar ? 0 : x.status === "menunggu_verifikasi" ? 1 : x.status === "belum_bayar" ? 2 : 3);
  const ka = kelompok(a);
  const kb = kelompok(b);
  if (ka !== kb) return ka - kb;
  if (ka === 3) return (b.diverifikasiPada ?? "").localeCompare(a.diverifikasiPada ?? "");
  return a.tenggat.localeCompare(b.tenggat);
}

/** Tagihan milik Anggota yang login: yang perlu dibayar di atas (lewat tenggat paling atas), riwayat di bawah. */
export async function tagihanSaya(user: Actor, now = new Date()) {
  await authorize(user, "iuran.diri", { anggotaId: user.anggotaId });
  if (!user.anggotaId) return { punyaProfil: false as const, items: [] as TagihanSayaItem[], qris: null, ringkas: { perluDibayar: 0, jumlahPerlu: 0, menunggu: 0, lewatTenggat: 0 } };
  const repo = tagihanRepo();
  const [mine, daftar, qris] = await Promise.all([repo.listBaris({ anggotaId: user.anggotaId }), repo.listTagihan(), repo.qris()]);
  const petaTagihan = new Map(daftar.map((t) => [t.id, t]));
  const hari = hariIni(now);
  const items = mine
    .filter((b) => petaTagihan.has(b.tagihanId))
    .map<TagihanSayaItem>((b) => {
      const t = petaTagihan.get(b.tagihanId)!;
      const bisaBayar = b.status === "belum_bayar" && !t.ditutup;
      return {
        id: b.id,
        tagihanId: t.id,
        judul: t.judul,
        keterangan: t.keterangan,
        nominal: t.nominal,
        tenggat: t.tenggat,
        status: b.status,
        ditutup: t.ditutup,
        lewatTenggat: bisaBayar && t.tenggat < hari,
        bisaBayar,
        bisaBatal: b.status === "menunggu_verifikasi",
        alasanTolak: b.status === "belum_bayar" ? b.alasanTolak : null,
        catatanAnggota: b.catatanAnggota,
        catatanBendahara: b.status === "dibebaskan" ? b.catatanBendahara : null,
        klaimPada: iso(b.klaimPada),
        adaBukti: Boolean(b.buktiPath),
        diverifikasiPada: iso(b.diverifikasiPada),
      };
    })
    .sort(urutTagihanSaya);
  const perlu = items.filter((i) => i.bisaBayar);
  return {
    punyaProfil: true as const,
    items,
    qris: qris ? keInfoQris(qris) : null,
    ringkas: {
      perluDibayar: perlu.reduce((s, i) => s + i.nominal, 0),
      jumlahPerlu: perlu.length,
      menunggu: items.filter((i) => i.status === "menunggu_verifikasi").length,
      lewatTenggat: perlu.filter((i) => i.lewatTenggat).length,
    },
  };
}

/* ---------------- Tulis: Bendahara mengelola tagihan ---------------- */

/** Anggota sasaran: seluruh Anggota aktif, Anggota aktif satu jenjang, atau Anggota aktif pilihan. */
async function sasaranAnggota(v: { sasaran: "semua" | "jenjang" | "pilihan"; jenjang: AnggotaRecord["jenjang"] | null; anggotaIds: readonly string[] }): Promise<AnggotaRecord[]> {
  const aktif = await anggotaRepo().listAll({ status: ["aktif"] });
  if (v.sasaran === "semua") return aktif;
  if (v.sasaran === "jenjang") return aktif.filter((a) => a.jenjang === v.jenjang);
  const peta = new Map(aktif.map((a) => [a.id, a]));
  const tidakAktif = v.anggotaIds.filter((id) => !peta.has(id));
  if (tidakAktif.length > 0) throw new AksiDitolakError(`${tidakAktif.length} anggota yang dipilih tidak ditemukan atau tidak berstatus aktif. Pilih ulang anggotanya.`, "anggotaIds");
  return v.anggotaIds.map((id) => peta.get(id)!);
}

/** Buat tagihan; setiap Anggota sasaran diberi tahu (in-app + email sesuai preferensi, lewat outbox). */
export async function buatTagihan(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(buatTagihanSchema, input);
  if (v.tenggat < hariIni(now)) throw new AksiDitolakError("Tenggat tidak boleh sebelum hari ini.", "tenggat");
  const buku = await muatBukuKas(v.bukuKasId);
  const sasaran = await sasaranAnggota(v);
  if (sasaran.length === 0) throw new AksiDitolakError(v.sasaran === "jenjang" ? "Tidak ada anggota aktif pada jenjang ini." : "Tidak ada anggota aktif yang bisa ditagih.", v.sasaran === "jenjang" ? "jenjang" : "sasaran");
  const penerima = sasaran.filter((a) => a.userId).map((a) => a.userId!);
  return withTransaction(async (u) => {
    const { tagihan, baris } = await tagihanRepo(u.db).insertTagihan(
      { judul: v.judul, keterangan: v.keterangan, nominal: v.nominal, tenggat: v.tenggat, bukuKasId: buku.id, sasaran: v.sasaran, sasaranJenjang: v.jenjang, dibuatOleh: user.id },
      sasaran.map((a) => a.id),
    );
    await u.audit({ pelakuId: user.id, aksi: "tagihan_dibuat", entitas: "tagihan", entitasId: tagihan.id, sesudah: { ...tagihan, jumlahSasaran: baris.length, anggotaIds: baris.map((b) => b.anggotaId) } });
    await kirimNotifikasi(
      { userIds: penerima, kategori: "keuangan", judul: `Tagihan baru: ${tagihan.judul}`, isi: `${fmtRupiah(tagihan.nominal)}, bayar paling lambat ${fmtTanggal(tagihan.tenggat)} lewat QRIS.`, tautan: TAUTAN_ANGGOTA },
      { db: u.db, now },
    );
    return { tagihan, jumlah: baris.length, tanpaAkun: sasaran.length - penerima.length };
  });
}

/** Ubah judul, keterangan, tenggat, dan buku kas; nominal hanya selama belum ada yang membayar atau mengirim klaim. */
export async function ubahTagihan(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(ubahTagihanSchema, input);
  const sebelum = await muatTagihan(v.id);
  const baris = await tagihanRepo().listBaris({ tagihanId: sebelum.id });
  if (v.nominal !== sebelum.nominal && baris.some((b) => b.status === "lunas" || b.status === "menunggu_verifikasi")) {
    throw new AksiDitolakError("Nominal tidak bisa diubah karena sudah ada anggota yang membayar atau mengirim klaim.", "nominal");
  }
  if (v.tenggat !== sebelum.tenggat && v.tenggat < hariIni(now)) throw new AksiDitolakError("Tenggat baru tidak boleh sebelum hari ini.", "tenggat");
  await muatBukuKas(v.bukuKasId);
  const patch = { judul: v.judul, keterangan: v.keterangan, nominal: v.nominal, tenggat: v.tenggat, bukuKasId: v.bukuKasId };
  const berubahPenting = v.nominal !== sebelum.nominal || v.tenggat !== sebelum.tenggat;
  const belumBayar = berubahPenting && !sebelum.ditutup ? await Promise.all(baris.filter((b) => b.status === "belum_bayar").map((b) => userIdAnggota(b.anggotaId))) : [];
  await withTransaction(async (u) => {
    await tagihanRepo(u.db).updateTagihan(sebelum.id, patch);
    await u.audit({
      pelakuId: user.id,
      aksi: "tagihan_diubah",
      entitas: "tagihan",
      entitasId: sebelum.id,
      sebelum: { judul: sebelum.judul, keterangan: sebelum.keterangan, nominal: sebelum.nominal, tenggat: sebelum.tenggat, bukuKasId: sebelum.bukuKasId },
      sesudah: patch,
    });
    if (belumBayar.length > 0) {
      await kirimNotifikasi({ userIds: belumBayar.flat(), kategori: "keuangan", judul: `Tagihan diubah: ${v.judul}`, isi: `Sekarang ${fmtRupiah(v.nominal)}, bayar paling lambat ${fmtTanggal(v.tenggat)}.`, tautan: TAUTAN_ANGGOTA }, { db: u.db, now });
    }
  });
}

/** Tutup (Anggota tidak bisa lagi mengirim klaim) atau buka kembali sebuah tagihan. */
export async function aturStatusTagihan(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(statusTagihanSchema, input);
  const t = await muatTagihan(v.id);
  const tutup = v.aksi === "tutup";
  if (t.ditutup === tutup) throw new AksiDitolakError(tutup ? "Tagihan ini sudah ditutup." : "Tagihan ini masih dibuka.");
  const patch = { ditutup: tutup, ditutupPada: tutup ? now : null };
  await withTransaction(async (u) => {
    await tagihanRepo(u.db).updateTagihan(t.id, patch);
    await u.audit({ pelakuId: user.id, aksi: tutup ? "tagihan_ditutup" : "tagihan_dibuka", entitas: "tagihan", entitasId: t.id, sebelum: { ditutup: t.ditutup }, sesudah: patch });
  });
  return { ditutup: tutup };
}

/** Hapus tagihan yang belum punya pembayaran terverifikasi. Anggota yang sudah mengirim klaim diberi tahu. */
export async function hapusTagihan(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(idTagihanSchema, input);
  const t = await muatTagihan(v.id);
  const baris = await tagihanRepo().listBaris({ tagihanId: t.id });
  if (baris.some((b) => b.status === "lunas")) {
    throw new AksiDitolakError("Tagihan ini tidak bisa dihapus karena sudah ada pembayaran yang diverifikasi. Tutup tagihan bila tidak ingin menerima pembayaran lagi.");
  }
  const menunggu = baris.filter((b) => b.status === "menunggu_verifikasi");
  const penerima = (await Promise.all(menunggu.map((b) => userIdAnggota(b.anggotaId)))).flat();
  await withTransaction(async (u) => {
    await tagihanRepo(u.db).deleteTagihan(t.id);
    await u.audit({ pelakuId: user.id, aksi: "tagihan_dihapus", entitas: "tagihan", entitasId: t.id, sebelum: { ...t, ringkas: ringkasBaris(t.nominal, baris) }, sesudah: null });
    if (penerima.length > 0) {
      await kirimNotifikasi(
        { userIds: penerima, kategori: "keuangan", judul: `Tagihan dibatalkan: ${t.judul}`, isi: "Bendahara menghapus tagihan ini. Bila Anda sudah membayar, hubungi Bendahara untuk pengembalian dana.", tautan: TAUTAN_ANGGOTA },
        { db: u.db, now },
      );
    }
  });
  await hapusBerkasBukti(baris.map((b) => b.buktiPath));
}

/* ---------------- Tulis: Anggota ---------------- */

/** "Saya sudah bayar": bukti opsional + catatan opsional → Menunggu Verifikasi; Bendahara diberi tahu. */
export async function klaimBayar(user: Actor, input: unknown, bukti: BerkasMasuk | null = null, now = new Date()) {
  await authorize(user, "iuran.diri");
  const v = parseInput(klaimTagihanSchema, input);
  const { baris, tagihan } = await muatBaris(v.id);
  await authorize(user, "iuran.diri", { anggotaId: baris.anggotaId });
  if (tagihan.ditutup) throw new AksiDitolakError("Tagihan ini sudah ditutup Bendahara, jadi tidak bisa menerima klaim bayar lagi. Hubungi Bendahara.");
  if (baris.status === "menunggu_verifikasi") throw new AksiDitolakError("Klaim Anda sudah terkirim dan sedang diperiksa Bendahara.");
  if (baris.status !== "belum_bayar") throw new AksiDitolakError("Tagihan ini sudah selesai.");
  const buktiPath = await simpanBukti(bukti, ["tagihan", tagihan.id]);
  const patch = { status: "menunggu_verifikasi" as const, klaimPada: now, buktiPath, catatanAnggota: v.catatan, alasanTolak: null };
  await withTransaction(async (u) => {
    if (!(await tagihanRepo(u.db).updateBaris(baris.id, patch, ["belum_bayar"]))) throw new AksiDitolakError(PESAN_SUDAH_DIPROSES);
    await u.audit({
      pelakuId: user.id,
      aksi: "tagihan_diklaim",
      entitas: "tagihan_anggota",
      entitasId: baris.id,
      sebelum: { status: baris.status, alasanTolak: baris.alasanTolak },
      sesudah: { status: patch.status, adaBukti: Boolean(buktiPath), catatanAnggota: v.catatan, tagihanId: tagihan.id },
    });
    await kirimNotifikasi(
      { userIds: await userIdsPeran(["Bendahara"]), kategori: "keuangan", judul: "Klaim bayar tagihan menunggu verifikasi", isi: `${user.nama} sudah membayar ${tagihan.judul} (${fmtRupiah(tagihan.nominal)}).`, tautan: tautanRincian(tagihan.id, "menunggu_verifikasi") },
      { db: u.db, now },
    );
  });
}

/** Anggota membatalkan klaim yang masih menunggu verifikasi; bukti yang terlanjur dikirim dihapus. */
export async function batalKlaim(user: Actor, input: unknown) {
  await authorize(user, "iuran.diri");
  const v = parseInput(idTagihanSchema, input);
  const { baris } = await muatBaris(v.id);
  await authorize(user, "iuran.diri", { anggotaId: baris.anggotaId });
  if (baris.status !== "menunggu_verifikasi") throw new AksiDitolakError(baris.status === "lunas" ? "Pembayaran ini sudah diverifikasi Bendahara sehingga tidak bisa dibatalkan." : "Tidak ada klaim yang bisa dibatalkan.");
  const patch = { status: "belum_bayar" as const, klaimPada: null, buktiPath: null, catatanAnggota: null };
  await withTransaction(async (u) => {
    if (!(await tagihanRepo(u.db).updateBaris(baris.id, patch, ["menunggu_verifikasi"]))) throw new AksiDitolakError(PESAN_SUDAH_DIPROSES);
    await u.audit({ pelakuId: user.id, aksi: "klaim_tagihan_dibatalkan", entitas: "tagihan_anggota", entitasId: baris.id, sebelum: { status: baris.status, adaBukti: Boolean(baris.buktiPath) }, sesudah: { status: patch.status } });
  });
  await hapusBerkasBukti([baris.buktiPath]);
}

/* ---------------- Tulis: Bendahara memverifikasi ---------------- */

/** Tandai Lunas + buat Pemasukan bertaut (bukti klaim ikut dilampirkan bila ada). */
async function lunasi(user: Actor, baris: TagihanAnggotaRecord, t: TagihanRecord, buku: BukuKasRecord, opsi: { statusSebelum: StatusTagihanAnggota; catatanBendahara: string | null; aksi: string }, now: Date) {
  const penerima = await userIdAnggota(baris.anggotaId);
  return withTransaction(async (u) => {
    const trx = await keuanganRepo(u.db).insertTransaksi({
      bukuKasId: buku.id,
      tanggal: hariIni(now),
      jenis: "Pemasukan",
      nominal: t.nominal,
      kategori: KATEGORI_TRANSAKSI_TAGIHAN,
      keterangan: `Pembayaran tagihan: ${t.judul}`,
      kegiatanId: null,
      pengajuanDanaId: null,
      iuranId: null,
      tagihanAnggotaId: baris.id,
      buktiPath: baris.buktiPath,
      buktiStatus: "lengkap",
      dibatalkan: false,
      alasanUbah: null,
      dicatatOleh: user.id,
    });
    const patch = { status: "lunas" as const, transaksiId: trx.id, diverifikasiOleh: user.id, diverifikasiPada: now, catatanBendahara: opsi.catatanBendahara, alasanTolak: null };
    if (!(await tagihanRepo(u.db).updateBaris(baris.id, patch, [opsi.statusSebelum]))) throw new AksiDitolakError(PESAN_SUDAH_DIPROSES);
    await u.audit({
      pelakuId: user.id,
      aksi: opsi.aksi,
      entitas: "tagihan_anggota",
      entitasId: baris.id,
      sebelum: { status: baris.status },
      sesudah: { status: "lunas", transaksiId: trx.id, bukuKasId: buku.id, nominal: t.nominal, tagihanId: t.id, catatanBendahara: opsi.catatanBendahara },
    });
    await kirimNotifikasi({ userIds: penerima, kategori: "keuangan", judul: `Tagihan lunas: ${t.judul}`, isi: `Pembayaran ${fmtRupiah(t.nominal)} sudah diverifikasi Bendahara.`, tautan: TAUTAN_ANGGOTA }, { db: u.db, now });
    return trx;
  });
}

/** Verifikasi klaim: terima → Lunas + Pemasukan di buku kas pilihan; tolak → kembali Belum bayar dengan alasan. */
export async function verifikasiTagihan(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(verifikasiTagihanSchema, input);
  const { baris, tagihan } = await muatBaris(v.id);
  if (baris.status !== "menunggu_verifikasi") throw new AksiDitolakError("Hanya klaim yang menunggu verifikasi yang dapat diperiksa.");
  if (v.keputusan === "terima") {
    const buku = await muatBukuKas(v.bukuKasId);
    await lunasi(user, baris, tagihan, buku, { statusSebelum: "menunggu_verifikasi", catatanBendahara: null, aksi: "tagihan_diverifikasi" }, now);
    return { status: "lunas" as const };
  }
  const penerima = await userIdAnggota(baris.anggotaId);
  const patch = { status: "belum_bayar" as const, alasanTolak: v.alasanTolak, klaimPada: null, buktiPath: null };
  await withTransaction(async (u) => {
    if (!(await tagihanRepo(u.db).updateBaris(baris.id, patch, ["menunggu_verifikasi"]))) throw new AksiDitolakError(PESAN_SUDAH_DIPROSES);
    await u.audit({ pelakuId: user.id, aksi: "klaim_tagihan_ditolak", entitas: "tagihan_anggota", entitasId: baris.id, sebelum: { status: baris.status, adaBukti: Boolean(baris.buktiPath) }, sesudah: { status: patch.status, alasanTolak: v.alasanTolak } });
    await kirimNotifikasi({ userIds: penerima, kategori: "keuangan", judul: `Klaim bayar ditolak: ${tagihan.judul}`, isi: v.alasanTolak, tautan: TAUTAN_ANGGOTA }, { db: u.db, now });
  });
  await hapusBerkasBukti([baris.buktiPath]);
  return { status: "belum_bayar" as const };
}

/** Bendahara mencatat Lunas tanpa klaim Anggota (mis. dibayar tunai saat latihan). */
export async function lunasTanpaKlaim(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(lunasTanpaKlaimSchema, input);
  const { baris, tagihan } = await muatBaris(v.id);
  if (baris.status === "menunggu_verifikasi") throw new AksiDitolakError("Anggota ini sudah mengirim klaim. Periksa klaimnya dengan tombol Verifikasi lunas.");
  if (baris.status !== "belum_bayar") throw new AksiDitolakError("Tagihan anggota ini sudah selesai.");
  const buku = await muatBukuKas(v.bukuKasId);
  return lunasi(user, baris, tagihan, buku, { statusSebelum: "belum_bayar", catatanBendahara: v.catatan, aksi: "tagihan_dilunasi_tanpa_klaim" }, now);
}

/** Bebaskan satu Anggota dari tagihan (alasan wajib); tidak membuat transaksi. */
export async function bebaskanTagihan(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(bebaskanTagihanSchema, input);
  const { baris, tagihan } = await muatBaris(v.id);
  if (baris.status !== "belum_bayar") throw new AksiDitolakError(baris.status === "menunggu_verifikasi" ? "Anggota ini sudah mengirim klaim. Tolak klaimnya lebih dulu bila memang ingin dibebaskan." : "Tagihan anggota ini sudah selesai.");
  const penerima = await userIdAnggota(baris.anggotaId);
  const patch = { status: "dibebaskan" as const, catatanBendahara: v.alasan, diverifikasiOleh: user.id, diverifikasiPada: now, alasanTolak: null };
  await withTransaction(async (u) => {
    if (!(await tagihanRepo(u.db).updateBaris(baris.id, patch, ["belum_bayar"]))) throw new AksiDitolakError(PESAN_SUDAH_DIPROSES);
    await u.audit({ pelakuId: user.id, aksi: "tagihan_dibebaskan", entitas: "tagihan_anggota", entitasId: baris.id, sebelum: { status: baris.status }, sesudah: { status: patch.status, alasan: v.alasan, tagihanId: tagihan.id } });
    await kirimNotifikasi({ userIds: penerima, kategori: "keuangan", judul: `Anda dibebaskan dari tagihan: ${tagihan.judul}`, isi: v.alasan, tautan: TAUTAN_ANGGOTA }, { db: u.db, now });
  });
}

/* ---------------- Berkas dan ekspor ---------------- */

/** Bukti klaim hanya untuk Bendahara atau pemilik baris. */
export async function bukaBuktiTagihan(user: Actor, id: string): Promise<{ path: string | null }> {
  const bendahara = can(user, "keuangan.kelola");
  if (!bendahara) await authorize(user, "iuran.diri");
  const { baris } = await muatBaris(id);
  if (!bendahara) await authorize(user, "iuran.diri", { anggotaId: baris.anggotaId });
  return { path: baris.buktiPath };
}

/** Sel CSV aman untuk spreadsheet: nilai berawalan =, +, -, @ diberi tanda kutip tunggal agar tidak dijalankan sebagai rumus. */
const sel = (v: string | null | undefined) => {
  const s = v ?? "";
  return escapeCSV(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "tagihan";

/** CSV status pembayaran satu tagihan (UTF-8 dengan BOM agar terbaca Excel). */
export async function eksporTagihanCsv(user: Actor, id: string, now = new Date()): Promise<{ isi: string; nama: string }> {
  const d = await rincianTagihan(user, id, {}, now);
  const header = ["Nama", "Jenjang dan NIM", "Status", "Nominal", "Waktu klaim (WIB)", "Catatan anggota", "Alasan ditolak", "Catatan bendahara", "Diverifikasi (WIB)", "Diverifikasi oleh"];
  const baris = d.rows.map((r) =>
    [
      r.nama,
      r.keterangan,
      getStatusMeta("tagihan", r.status).label,
      String(d.tagihan.nominal),
      r.klaimPada ? fmtWaktu(r.klaimPada) : "",
      r.catatanAnggota,
      r.alasanTolak,
      r.catatanBendahara,
      r.diverifikasiPada ? fmtWaktu(r.diverifikasiPada) : "",
      r.diverifikasiOleh,
    ]
      .map(sel)
      .join(","),
  );
  return { isi: `\uFEFF${[header.map(sel).join(","), ...baris].join("\r\n")}\r\n`, nama: `tagihan-${slug(d.tagihan.judul)}-${hariIni(now)}.csv` };
}
