/** Ekspor laporan keuangan PDF dan XLSX (Req 21.2) dan pembukaan bukti. Keduanya dirender dari `DokumenLaporan` yang sama. */
import "server-only";
import type { SessionUser } from "@/lib/authz/types";
import { fmtRupiah } from "@/lib/format";
import { laporanKePdf } from "@/lib/pdf/laporan-pdf";
import { buatPdf } from "@/lib/pdf/simple-pdf";
import { laporanKeXlsx } from "@/lib/xlsx/laporan-xlsx";
import { hariIni } from "../organisasi/types";
import { ambilBukti } from "./berkas";
import { bukaBuktiIuran, bukaBuktiTransaksi, laporanKegiatan, laporanKeuangan } from "./index";
import { bukaBuktiTagihan } from "./tagihan";

export type FormatLaporan = "pdf" | "xlsx";

export interface BerkasUnduh {
  isi: Uint8Array;
  nama: string;
  tipe: string;
}

const TIPE: Record<FormatLaporan, string> = { pdf: "application/pdf", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "laporan";

async function render(dokumen: Parameters<typeof laporanKePdf>[0], format: FormatLaporan, nama: string): Promise<BerkasUnduh> {
  return { isi: format === "pdf" ? laporanKePdf(dokumen) : await laporanKeXlsx(dokumen), nama: `${nama}.${format}`, tipe: TIPE[format] };
}

export async function eksporLaporanKeuangan(user: SessionUser, input: unknown, format: FormatLaporan, now = new Date()): Promise<BerkasUnduh> {
  const { model, dokumen } = await laporanKeuangan(user, input, now);
  return render(dokumen, format, `laporan-keuangan-${slug(model.bukuKasLabel)}-${model.dari}-${model.sampai}`);
}

export async function eksporLaporanKegiatan(user: SessionUser, input: unknown, format: FormatLaporan, now = new Date()): Promise<BerkasUnduh> {
  const { model, dokumen } = await laporanKegiatan(user, input, now);
  return render(dokumen, format, `laporan-kegiatan-${slug(model.namaKegiatan)}-${hariIni(now)}`);
}

export type HasilBukti = { jenis: "alihkan"; url: string } | { jenis: "berkas"; isi: Uint8Array; tipe: string; nama: string };

/**
 * Bukti Transaksi (terbuka bagi Anggota), Iuran, atau klaim Tagihan (Bendahara/pemilik). Data awal demo tanpa berkas
 * dijawab PDF ringkasan.
 */
export async function bukaBukti(user: SessionUser, jenis: "transaksi" | "iuran" | "tagihan", id: string): Promise<HasilBukti | null> {
  const { path, transaksi } =
    jenis === "transaksi"
      ? await bukaBuktiTransaksi(user, id)
      : { ...(jenis === "iuran" ? await bukaBuktiIuran(user, id) : await bukaBuktiTagihan(user, id)), transaksi: null };
  if (!path) return null;
  const b = await ambilBukti(path);
  if (b.jenis === "alihkan") return { jenis: "alihkan", url: b.url };
  if (b.jenis === "isi") return { jenis: "berkas", isi: b.bytes, tipe: b.mime, nama: b.nama };
  const baris = transaksi
    ? [
        ["Tanggal", transaksi.tanggal],
        ["Jenis", transaksi.jenis],
        ["Kategori", transaksi.kategori],
        ["Keterangan", transaksi.keterangan ?? "-"],
        ["Nominal", fmtRupiah(transaksi.nominal)],
      ]
    : [["Jenis", jenis === "tagihan" ? "Bukti bayar tagihan" : "Bukti transfer iuran"]];
  const isi = buatPdf({
    judul: "Bukti transaksi (contoh data demo)",
    subjudul: "Berkas asli tidak disimpan pada mode demo.",
    kolom: [
      { judul: "Isian", lebar: 14 },
      { judul: "Nilai", lebar: 90 },
    ],
    baris,
  });
  return { jenis: "berkas", isi, tipe: "application/pdf", nama: "bukti-contoh.pdf" };
}
