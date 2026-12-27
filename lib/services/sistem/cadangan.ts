/**
 * Cadangan Data lengkap untuk Admin_Sistem: satu ZIP berisi satu CSV (ramah Excel, UTF-8 BOM) dan
 * satu JSON per tabel, daftar berkas Storage, ringkasan, dan README.txt.
 *
 * - Mode db  : setiap tabel Drizzle di `lib/db/schema` (tabel baru otomatis ikut), plus daftar
 *              objek `storage.objects` bila dapat dibaca.
 * - Mode demo: setiap koleksi memori yang berupa daftar rekaman.
 *
 * Kolom rahasia (kata sandi, token, nonce, hash, kunci API) dibuang sebelum ditulis. Kata sandi akun
 * tidak pernah ada di tabel aplikasi (dikelola Supabase Auth). Berkas foto/dokumen tidak disertakan;
 * hanya lokasinya.
 */
import "server-only";
import { getTableColumns, getTableName, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { recentDemoAudit } from "@/lib/audit";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import { getDb } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { escapeCSV } from "@/lib/domain/csv";
import { demoAktivitas } from "@/lib/services/demo/seed/aktivitas";
import { demoAnggota } from "@/lib/services/demo/seed/anggota";
import { demoAuditAwal } from "@/lib/services/demo/seed/audit";
import { demoDesain } from "@/lib/services/demo/seed/desain";
import { demoDokumen } from "@/lib/services/demo/seed/dokumen";
import { demoInventaris } from "@/lib/services/demo/seed/inventaris";
import { demoKeaktifan } from "@/lib/services/demo/seed/keaktifan";
import { demoKegiatan } from "@/lib/services/demo/seed/kegiatan";
import { demoKeuangan } from "@/lib/services/demo/seed/keuangan";
import { demoNotifikasi } from "@/lib/services/demo/seed/notifikasi";
import { demoOrganisasi } from "@/lib/services/demo/seed/organisasi";
import { demoPesan } from "@/lib/services/demo/seed/pesan";
import { demoRapat } from "@/lib/services/demo/seed/rapat";
import { demoTugas } from "@/lib/services/demo/seed/tugas";
import { daftarKoleksiDemo } from "@/lib/services/demo/store";
import { dataMode } from "@/lib/services/mode";
import { hariIni } from "@/lib/services/organisasi/types";
import { withTransaction } from "@/lib/services/tx";
import { gabungStatusSistem } from "./repo";
import { buatZip, type EntriZip } from "./zip";

/** Nama kolom/kunci yang tidak boleh masuk cadangan. */
export const POLA_KOLOM_RAHASIA = /(password|passwd|sandi|secret|rahasia|token|nonce|hash|api_?key|kunci_?api|service_?role)/i;

export function kolomRahasia(nama: string): boolean {
  return POLA_KOLOM_RAHASIA.test(nama);
}

export interface TabelCadangan {
  nama: string;
  kolom: string[];
  baris: Record<string, unknown>[];
  /** Kolom yang dibuang karena rahasia. */
  disembunyikan: string[];
}

export interface BerkasStorage {
  bucket: string;
  path: string;
  ukuranByte: number | null;
  dibuat: string | null;
  dirujukOleh: string;
}

export interface HasilCadangan {
  zip: Uint8Array;
  nama: string;
  jumlahTabel: number;
  jumlahBaris: number;
  ukuranByte: number;
}

/* ---------------- Serialisasi (murni) ---------------- */

function nilaiJson(v: unknown): unknown {
  if (v instanceof Date) return v.toISOString();
  if (v instanceof Uint8Array) return `[berkas biner ${v.byteLength} byte, tidak disertakan]`;
  if (typeof v === "bigint") return v.toString();
  if (v instanceof Map) return Object.fromEntries([...v].map(([k, x]) => [String(k), nilaiJson(x)]));
  if (v instanceof Set) return [...v].map(nilaiJson);
  if (Array.isArray(v)) return v.map(nilaiJson);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).filter(([k]) => !kolomRahasia(k)).map(([k, x]) => [k, nilaiJson(x)]));
  return v ?? null;
}

/** Nilai sel CSV. Teks yang bisa dibaca Excel sebagai rumus diberi awalan `'` (salinan JSON tetap asli). */
export function selCsv(v: unknown): string {
  const j = nilaiJson(v);
  if (j === null || j === undefined) return "";
  if (typeof j === "string") {
    const rumus = /^[=+@\t\r]/.test(j) || (j.startsWith("-") && !/^-\d+([.,]\d+)?$/.test(j));
    return escapeCSV(rumus ? `'${j}` : j);
  }
  if (typeof j === "object") return escapeCSV(JSON.stringify(j));
  return escapeCSV(String(j));
}

export function tabelKeCsv(t: TabelCadangan): string {
  const baris = [t.kolom.map(escapeCSV).join(",")];
  for (const r of t.baris) baris.push(t.kolom.map((k) => selCsv(r[k])).join(","));
  return `\uFEFF${baris.join("\r\n")}\r\n`;
}

export function tabelKeJson(t: TabelCadangan): string {
  return JSON.stringify(t.baris.map((r) => Object.fromEntries(t.kolom.map((k) => [k, nilaiJson(r[k])]))), null, 2);
}

/** Susun tabel dari rekaman mentah: kolom = gabungan kunci (urutan kemunculan), kolom rahasia dibuang. */
export function susunTabel(nama: string, rekaman: readonly Record<string, unknown>[], urutanKolom?: readonly string[]): TabelCadangan {
  const semua = new Set<string>(urutanKolom ?? []);
  for (const r of rekaman) for (const k of Object.keys(r)) semua.add(k);
  const kolom = [...semua].filter((k) => !kolomRahasia(k));
  const disembunyikan = [...semua].filter(kolomRahasia);
  return { nama, kolom, baris: rekaman.map((r) => Object.fromEntries(kolom.map((k) => [k, r[k]]))), disembunyikan };
}

const namaBerkas = (s: string) => s.replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-|-$/g, "") || "tabel";

function readme(opsi: { dibuat: Date; oleh: string; mode: "db" | "demo"; tabel: TabelCadangan[]; berkas: BerkasStorage[]; storageTerbaca: boolean }): string {
  const wib = new Date(opsi.dibuat.getTime() + 7 * 3_600_000).toISOString().replace("T", " ").slice(0, 16);
  const tersembunyi = [...new Set(opsi.tabel.flatMap((t) => t.disembunyikan.map((k) => `${t.nama}.${k}`)))];
  const baris = [
    "CADANGAN DATA WEB PRAMUKA IPB",
    "",
    `Dibuat  : ${wib} WIB oleh ${opsi.oleh}`,
    `Sumber  : ${opsi.mode === "db" ? "basis data sungguhan (Supabase)" : "MODE DEMO - data contoh, bukan data organisasi"}`,
    `Isi     : ${opsi.tabel.length} tabel, ${opsi.tabel.reduce((n, t) => n + t.baris.length, 0)} baris, ${opsi.berkas.length} berkas tercatat di Storage`,
    "",
    "ISI FOLDER",
    "- csv/      Satu berkas per tabel. Buka dengan Excel atau Google Sheets (huruf UTF-8 sudah benar).",
    "- json/     Data yang sama persis dalam format JSON. Dipakai pengembang untuk memulihkan data.",
    "- berkas-storage.csv  Daftar foto dan dokumen beserta lokasinya di Supabase Storage.",
    "- ringkasan.json      Jumlah baris per tabel dan kolom yang sengaja dibuang.",
    "",
    "YANG TIDAK IKUT DI ZIP INI",
    "- Isi berkas foto, bukti transfer, dan dokumen. ZIP ini hanya mencatat lokasinya (berkas-storage.csv).",
    "  Unduh berkasnya dari dasbor Supabase > Storage > pilih bucket > pilih berkas > Download.",
    "- Kata sandi akun. Kata sandi dikelola Supabase Auth dan tidak pernah disimpan di tabel aplikasi.",
    "- Rahasia lain: kode presensi (token dan nonce) serta kunci API di Vercel.",
    ...(tersembunyi.length ? ["", `Kolom yang dibuang: ${tersembunyi.join(", ")}`] : []),
    ...(opsi.mode === "db" && !opsi.storageTerbaca ? ["", "Catatan: daftar Storage diambil dari kolom *_path di tabel karena storage.objects tidak dapat dibaca."] : []),
    "",
    "CARA MENYIMPAN",
    "1. Simpan ZIP ini di Google Drive organisasi, folder \"Cadangan Web\".",
    "2. Biarkan nama berkas apa adanya (berisi tanggal). Simpan paling sedikit 3 cadangan terakhir.",
    "3. ZIP ini berisi data pribadi anggota (nama, NIM, kontak). Jangan dibagikan di grup atau tautan publik.",
    "",
    "MEMBACA DATA",
    "- Waktu ditulis dalam format UTC, mis. 2026-12-27T01:00:00.000Z. Tambahkan 7 jam untuk WIB.",
    "- Teks yang diawali tanda petik (') di CSV adalah pengaman Excel. Nilai aslinya ada di folder json/.",
    "",
    "MEMULIHKAN DATA",
    "Serahkan ZIP ini bersama cadangan otomatis mingguan (GitHub Actions) kepada pengembang.",
    "Langkahnya ada di docs/PANDUAN-PENGELOLA.md bagian \"Mengunduh cadangan data\".",
    "",
  ];
  return baris.join("\r\n");
}

/** Rakit ZIP dari tabel yang sudah dikumpulkan (murni, dipakai juga oleh pengujian). */
export function rakitZipCadangan(opsi: { tabel: TabelCadangan[]; berkas: BerkasStorage[]; dibuat: Date; oleh: string; mode: "db" | "demo"; storageTerbaca: boolean }): Uint8Array {
  const entri: EntriZip[] = [{ nama: "README.txt", isi: readme(opsi) }];
  const ringkasan = {
    dibuat: opsi.dibuat.toISOString(),
    oleh: opsi.oleh,
    mode: opsi.mode,
    tabel: opsi.tabel.map((t) => ({ nama: t.nama, baris: t.baris.length, kolom: t.kolom.length, kolomDibuang: t.disembunyikan })),
    berkasStorage: opsi.berkas.length,
  };
  entri.push({ nama: "ringkasan.json", isi: JSON.stringify(ringkasan, null, 2) });
  const berkas = susunTabel("berkas-storage", opsi.berkas as unknown as Record<string, unknown>[], ["bucket", "path", "ukuranByte", "dibuat", "dirujukOleh"]);
  entri.push({ nama: "berkas-storage.csv", isi: tabelKeCsv(berkas) });
  for (const t of opsi.tabel) {
    const n = namaBerkas(t.nama);
    entri.push({ nama: `csv/${n}.csv`, isi: tabelKeCsv(t) }, { nama: `json/${n}.json`, isi: tabelKeJson(t) });
  }
  return buatZip(entri, opsi.dibuat);
}

/* ---------------- Pengumpulan data ---------------- */

function adalahRekaman(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date) && !(v instanceof Uint8Array);
}

const KOLOM_PATH = /(path|paths)$/i;

/** Ambil path Storage dari kolom `*_path` / `*_paths` (string atau array string). */
function kumpulkanPath(t: TabelCadangan, ke: Map<string, BerkasStorage>): void {
  for (const k of t.kolom.filter((c) => KOLOM_PATH.test(c))) {
    for (const r of t.baris) {
      const v = r[k];
      const daftar = Array.isArray(v) ? v : [v];
      for (const x of daftar) {
        const path = typeof x === "string" ? x : adalahRekaman(x) && typeof x.path === "string" ? x.path : null;
        if (!path) continue;
        const ada = ke.get(path);
        if (ada) ada.dirujukOleh = ada.dirujukOleh ? `${ada.dirujukOleh}; ${t.nama}.${k}` : `${t.nama}.${k}`;
        else ke.set(path, { bucket: "", path, ukuranByte: null, dibuat: null, dirujukOleh: `${t.nama}.${k}` });
      }
    }
  }
}

async function tabelDb(): Promise<{ tabel: TabelCadangan[]; berkas: BerkasStorage[]; storageTerbaca: boolean }> {
  const db = getDb();
  const daftar = (Object.values(schema) as unknown[]).filter((v): v is PgTable => is(v, PgTable));
  const tabel: TabelCadangan[] = [];
  for (const t of daftar.sort((a, b) => getTableName(a).localeCompare(getTableName(b)))) {
    const kolom = getTableColumns(t);
    const rows = (await db.select().from(t)) as Record<string, unknown>[];
    // Pakai nama kolom SQL (snake_case) agar cocok dengan basis data saat pemulihan.
    const peta = Object.entries(kolom).map(([key, col]) => [key, col.name] as const);
    const mentah = rows.map((r) => Object.fromEntries(peta.map(([key, nama]) => [nama, r[key]])));
    tabel.push(susunTabel(getTableName(t), mentah, peta.map(([, nama]) => nama)));
  }
  const berkas = new Map<string, BerkasStorage>();
  let storageTerbaca = true;
  try {
    const obj = await db.execute<{ bucket_id: string; name: string; ukuran: string | number | null; created_at: string | Date | null }>(
      sql`select bucket_id, name, (metadata->>'size')::bigint as ukuran, created_at from storage.objects order by bucket_id, name`,
    );
    for (const o of obj) {
      berkas.set(o.name, { bucket: o.bucket_id, path: o.name, ukuranByte: o.ukuran === null ? null : Number(o.ukuran), dibuat: o.created_at ? new Date(o.created_at).toISOString() : null, dirujukOleh: "" });
    }
  } catch (error) {
    storageTerbaca = false;
    console.warn("[cadangan] storage.objects tidak terbaca", error instanceof Error ? error.message : error);
  }
  for (const t of tabel) kumpulkanPath(t, berkas);
  return { tabel, berkas: [...berkas.values()], storageTerbaca };
}

function tabelDemo(): { tabel: TabelCadangan[]; berkas: BerkasStorage[] } {
  // Pastikan semua koleksi bawaan terisi agar cadangan tidak bergantung pada halaman yang sudah dibuka.
  for (const isi of [demoAktivitas, demoAnggota, demoAuditAwal, demoDesain, demoDokumen, demoInventaris, demoKeaktifan, demoKegiatan, demoKeuangan, demoNotifikasi, demoOrganisasi, demoPesan, demoRapat, demoTugas]) isi();
  const tabel: TabelCadangan[] = [];
  const berkas = new Map<string, BerkasStorage>();
  for (const [koleksi, isi] of [...daftarKoleksiDemo()].sort(([a], [b]) => a.localeCompare(b))) {
    if (isi instanceof Map) {
      // Berkas unggahan demo (isi biner di memori): catat lokasinya saja.
      for (const [path, v] of isi) {
        const ukuran = adalahRekaman(v) && v.bytes instanceof Uint8Array ? v.bytes.byteLength : null;
        berkas.set(String(path), { bucket: koleksi, path: String(path), ukuranByte: ukuran, dibuat: null, dirujukOleh: "" });
      }
      continue;
    }
    if (!adalahRekaman(isi)) continue;
    for (const [prop, nilai] of Object.entries(isi)) {
      if (kolomRahasia(prop) || !Array.isArray(nilai) || !nilai.every(adalahRekaman)) continue;
      tabel.push(susunTabel(`${koleksi}.${prop}`, nilai));
    }
  }
  tabel.push(susunTabel("audit.sesi-server-ini", recentDemoAudit() as unknown as Record<string, unknown>[]));
  for (const t of tabel) kumpulkanPath(t, berkas);
  return { tabel, berkas: [...berkas.values()] };
}

/** Kumpulkan seluruh tabel (tanpa otorisasi; untuk pengujian dan `buatCadangan`). */
export async function kumpulkanCadangan(): Promise<{ tabel: TabelCadangan[]; berkas: BerkasStorage[]; storageTerbaca: boolean; mode: "db" | "demo" }> {
  const mode = dataMode();
  if (mode === "db") return { ...(await tabelDb()), mode };
  return { ...tabelDemo(), storageTerbaca: true, mode };
}

/**
 * Buat ZIP cadangan lengkap untuk Admin_Sistem, catat waktu unduh di Status Sistem, dan tulis Log_Audit.
 */
export async function buatCadangan(user: SessionUser, now = new Date()): Promise<HasilCadangan> {
  await authorize(user, "sistem.cadangan");
  const data = await kumpulkanCadangan();
  const zip = rakitZipCadangan({ ...data, dibuat: now, oleh: user.nama });
  const jumlahBaris = data.tabel.reduce((n, t) => n + t.baris.length, 0);
  const ringkas = { jumlahTabel: data.tabel.length, jumlahBaris, ukuranByte: zip.byteLength };
  await withTransaction(async (u) => {
    await gabungStatusSistem({ cadangan: { waktu: now.toISOString(), olehNama: user.nama, ...ringkas } }, u.db);
    await u.audit({ pelakuId: user.id, aksi: "cadangan_diunduh", entitas: "sistem", entitasId: "cadangan", sesudah: { ...ringkas, berkasStorage: data.berkas.length, mode: data.mode } });
  });
  return { zip, nama: `cadangan-pramuka-ipb-${hariIni(now)}${data.mode === "demo" ? "-demo" : ""}.zip`, ...ringkas };
}
