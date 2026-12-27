import { BookOpen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FormNotice } from "@/components/auth/FormNotice";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Lampu } from "@/components/sistem/KartuStatus";
import { TombolUnduhCadangan } from "@/components/sistem/TombolUnduhCadangan";
import { can } from "@/lib/authz/can";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtWaktu } from "@/lib/format";
import { muatHalaman } from "@/lib/services/guard-page";
import { formatUkuran, infoCadangan, PANDUAN, tautanPanduan } from "@/lib/services/sistem";

export const metadata: Metadata = { title: "Cadangan Data" };
export const dynamic = "force-dynamic";

const ISI = [
  ["Satu berkas CSV per tabel", "bisa dibuka langsung di Excel atau Google Sheets"],
  ["Satu berkas JSON per tabel", "salinan persis yang dipakai pengembang untuk memulihkan data"],
  ["Daftar foto dan dokumen", "lokasi setiap berkas di Supabase Storage (berkasnya sendiri tidak ikut)"],
  ["README.txt", "penjelasan isi ZIP dan cara menyimpannya"],
] as const;

const LANGKAH_SIMPAN = [
  "Tekan Unduh cadangan lengkap dan tunggu sampai berkas ZIP tersimpan di perangkat.",
  "Buka Google Drive organisasi, masuk ke folder Cadangan Web (buat bila belum ada).",
  "Unggah berkas ZIP tanpa mengganti namanya. Nama berkas sudah berisi tanggal.",
  "Simpan paling sedikit 3 cadangan terakhir. Cadangan yang lebih lama boleh dihapus.",
  "Hapus berkas ZIP dari perangkat pribadi setelah terunggah, karena berisi data pribadi anggota.",
];

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  // Penolakan sudah dicatat layout Admin; cek `can` dulu agar tidak tercatat dua kali.
  if (!can(user, "sistem.cadangan")) return <AccessDenied what="Cadangan Data" />;
  const hasil = await muatHalaman(() => infoCadangan(user));
  if (!hasil.ok) return <AccessDenied what="Cadangan Data" />;
  const { catatan, penilaian, mode } = hasil.data;

  return (
    <>
      <PageHeader
        title="Cadangan Data"
        description="Unduh salinan seluruh data aplikasi dalam satu berkas ZIP, lalu simpan di Google Drive organisasi. Lakukan sebulan sekali."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/admin/cadangan")}
      />
      <div className="flex max-w-3xl flex-col gap-8">
        <section aria-labelledby="judul-unduh" className="flex flex-col gap-5 rounded-2xl bg-card px-5 py-6 ring-1 ring-foreground/10 sm:px-7">
          <div className="flex items-start gap-4">
            <Lampu tingkat={penilaian.tingkat} besar />
            <div className="flex min-w-0 flex-col gap-1">
              <h2 id="judul-unduh" className="text-xl font-bold text-balance text-foreground">
                {catatan ? `Cadangan terakhir: ${fmtWaktu(catatan.waktu)} WIB` : "Belum ada cadangan yang diunduh"}
              </h2>
              <p className="text-sm text-pretty text-muted-foreground">
                {catatan
                  ? `Oleh ${catatan.olehNama}: ${catatan.jumlahTabel} tabel, ${catatan.jumlahBaris.toLocaleString("id-ID")} baris, ${formatUkuran(catatan.ukuranByte)}. ${penilaian.tingkat === "baik" ? "Masih baru." : "Sudah lebih dari 30 hari, saatnya mengunduh lagi."}`
                  : "Unduh cadangan pertama sekarang. Prosesnya beberapa detik."}
              </p>
            </div>
          </div>
          {mode === "demo" ? <FormNotice tone="info">Mode demo: cadangan berisi data contoh, bukan data organisasi.</FormNotice> : null}
          <TombolUnduhCadangan />
        </section>

        <section aria-labelledby="judul-isi" className="flex flex-col gap-3">
          <h2 id="judul-isi" className="text-lg font-semibold text-foreground">
            Isi berkas ZIP
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {ISI.map(([judul, ket]) => (
              <li key={judul} className="rounded-xl bg-surface-2 px-4 py-3">
                <p className="text-sm font-semibold text-foreground">{judul}</p>
                <p className="text-sm text-muted-foreground">{ket}</p>
              </li>
            ))}
          </ul>
          <p className="text-sm text-pretty text-muted-foreground">
            Kata sandi, kode presensi, dan kunci rahasia tidak ikut. Kata sandi akun dikelola Supabase dan tidak pernah tersimpan di tabel aplikasi.
          </p>
        </section>

        <section aria-labelledby="judul-simpan" className="flex flex-col gap-3">
          <h2 id="judul-simpan" className="text-lg font-semibold text-foreground">
            Cara menyimpan
          </h2>
          <ol className="flex list-decimal flex-col gap-1.5 pl-6 text-sm text-pretty text-foreground">
            {LANGKAH_SIMPAN.map((l) => (
              <li key={l} className="pl-1 marker:text-muted-foreground">
                {l}
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="judul-otomatis" className="flex flex-col gap-2 rounded-xl bg-surface-2 px-5 py-4">
          <h2 id="judul-otomatis" className="text-base font-semibold text-foreground">
            Cadangan otomatis mingguan
          </h2>
          <p className="text-sm text-pretty text-muted-foreground">
            Selain unduhan ini, GitHub Actions dapat membuat salinan basis data lengkap (pg_dump, terkunci kata sandi) setiap Minggu dan menyimpannya 90 hari. Cadangan itu dipakai pengembang bila seluruh proyek
            harus dipulihkan. Pengaturannya sekali saja.
          </p>
          <Link
            href={tautanPanduan(PANDUAN.cadanganOtomatis)}
            className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-md text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-8"
          >
            <BookOpen className="size-4" aria-hidden="true" />
            Cara mengaktifkan cadangan otomatis
          </Link>
        </section>
      </div>
    </>
  );
}
