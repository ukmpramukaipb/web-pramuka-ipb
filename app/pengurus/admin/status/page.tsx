import { Archive, BookOpen, RefreshCw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { DaftarEmailGagal } from "@/components/sistem/DaftarEmailGagal";
import { KartuStatus } from "@/components/sistem/KartuStatus";
import { RingkasanStatus } from "@/components/sistem/RingkasanStatus";
import { TombolEmailUji } from "@/components/sistem/TombolEmailUji";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { can } from "@/lib/authz/can";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtWaktu } from "@/lib/format";
import { muatHalaman } from "@/lib/services/guard-page";
import { ambilStatusSistem, type CatatanJob, formatUkuran, KUOTA_STORAGE_BYTE, totalByte, uraianEmailUji, uraianPenyedia, URL_PANDUAN } from "@/lib/services/sistem";

export const metadata: Metadata = { title: "Status Sistem" };
export const dynamic = "force-dynamic";

const NAMA_BUCKET: Record<string, string> = {
  bukti: "Bukti transfer & surat izin",
  dokumen: "Dokumen arsip",
  desain: "Desain & foto berita",
  publik: "Berkas publik",
};

function Bagian({ judul, keterangan, children }: { judul: string; keterangan: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3" aria-label={judul}>
      <div className="flex flex-col gap-0.5">
        <h2 className="text-lg font-semibold text-foreground">{judul}</h2>
        <p className="text-sm text-muted-foreground">{keterangan}</p>
      </div>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}

function Rincian({ baris }: { baris: readonly [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[auto_1fr]">
      {baris.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="mb-1.5 break-words text-foreground sm:mb-0">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function rincianJob(c: CatatanJob | null) {
  if (!c) return null;
  return (
    <Rincian
      baris={[
        ["Terakhir berjalan", `${fmtWaktu(c.mulai)} WIB, ${(c.durasiMs / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} detik`],
        ["Dipicu oleh", c.sumber ?? "tidak diketahui"],
        ["Terakhir berhasil", c.terakhirBerhasil ? `${fmtWaktu(c.terakhirBerhasil)} WIB` : "belum pernah"],
      ]}
    />
  );
}

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  // Penolakan sudah dicatat layout Admin; cek `can` dulu agar tidak tercatat dua kali.
  if (!can(user, "sistem.status")) return <AccessDenied what="Status Sistem" />;
  const hasil = await muatHalaman(() => ambilStatusSistem(user));
  if (!hasil.ok) return <AccessDenied what="Status Sistem" />;
  const s = hasil.data;
  const total = totalByte(s.storage.bucket);

  const butir = [
    { id: "kartu-mode", judul: "Mode situs", penilaian: s.mode },
    { id: "kartu-database", judul: "Basis data", penilaian: s.database },
    { id: "kartu-penyimpanan", judul: "Penyimpanan berkas", penilaian: s.storage },
    { id: "kartu-jeda", judul: "Jeda Supabase Free", penilaian: s.jeda },
    { id: "kartu-email", judul: "Email", penilaian: s.email },
    { id: "kartu-antrean", judul: "Antrean email", penilaian: s.outbox },
    { id: "kartu-harian", judul: "Tugas harian 06.00 WIB", penilaian: s.harian },
    { id: "kartu-pemicu", judul: "Pemicu 15 menit", penilaian: s.tick },
    { id: "kartu-cadangan", judul: "Cadangan data", penilaian: s.cadangan },
  ];

  return (
    <>
      <PageHeader
        title="Status Sistem"
        description="Satu halaman untuk melihat apakah situs, email, tugas terjadwal, penyimpanan, dan cadangan berjalan baik. Setiap peringatan menyebutkan langkah yang perlu dilakukan."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/admin/status")}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/pengurus/admin/status" prefetch={false}>
                <RefreshCw data-icon="inline-start" aria-hidden="true" />
                Periksa ulang
              </Link>
            </Button>
            <Button asChild variant="ghost">
              <Link href={URL_PANDUAN}>
                <BookOpen data-icon="inline-start" aria-hidden="true" />
                Panduan pengelola
              </Link>
            </Button>
          </>
        }
      />
      <div className="flex max-w-4xl flex-col gap-8">
        <RingkasanStatus ringkasan={s.ringkasan} diperiksaPada={s.diperiksaPada} butir={butir} />

        <Bagian judul="Situs dan data" keterangan="Apakah data tersimpan dengan aman dan masih ada ruang untuk berkas baru.">
          <KartuStatus id="kartu-mode" judul="Mode situs" penilaian={s.mode} />
          <KartuStatus id="kartu-database" judul="Basis data" penilaian={s.database} />
          <KartuStatus id="kartu-penyimpanan" judul="Penyimpanan berkas" penilaian={s.storage}>
            {s.storage.bucket.length > 0 ? (
              <>
                <Progress value={Math.min(100, (total / KUOTA_STORAGE_BYTE) * 100)} aria-label={`Storage terpakai ${formatUkuran(total)} dari 1 GB`} />
                <ul className="flex flex-col gap-1 text-xs">
                  {s.storage.bucket.map((b) => (
                    <li key={b.bucket} className="flex justify-between gap-3">
                      <span className="text-muted-foreground">{NAMA_BUCKET[b.bucket] ?? b.bucket}</span>
                      <span className="nums text-foreground">
                        {b.jumlah.toLocaleString("id-ID")} berkas · {formatUkuran(b.byte)}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </KartuStatus>
          <KartuStatus id="kartu-jeda" judul="Jeda Supabase Free" penilaian={s.jeda} />
        </Bagian>

        <Bagian judul="Email" keterangan="Email undangan, pengingat, dan notifikasi ke anggota.">
          <KartuStatus id="kartu-email" judul="Email" penilaian={s.email}>
            <Rincian
              baris={[
                ["Layanan email", uraianPenyedia(s.email.penyedia)],
                ["Alamat pengirim", s.email.pengirim],
                ...(s.email.uji ? ([["Email uji terakhir", `${fmtWaktu(s.email.uji.waktu)} WIB ke ${s.email.uji.ke}: ${uraianEmailUji(s.email.uji)}`]] as [string, string][]) : []),
              ]}
            />
            <TombolEmailUji tujuan={s.email.tujuanUji} />
          </KartuStatus>
          <KartuStatus id="kartu-antrean" judul="Antrean email" penilaian={s.outbox}>
            <DaftarEmailGagal daftar={s.outbox.daftar} emailSiap={s.email.siap} />
          </KartuStatus>
        </Bagian>

        <Bagian judul="Tugas terjadwal" keterangan="Tagihan iuran, skor keaktifan, pengingat rapat, dan pengiriman email berjalan otomatis.">
          <KartuStatus id="kartu-harian" judul="Tugas harian 06.00 WIB" penilaian={s.harian}>
            {rincianJob(s.harian.catatan)}
          </KartuStatus>
          <KartuStatus id="kartu-pemicu" judul="Pemicu 15 menit" penilaian={s.tick}>
            {rincianJob(s.tick.catatan)}
          </KartuStatus>
        </Bagian>

        <Bagian judul="Cadangan" keterangan="Salinan data untuk berjaga-jaga bila data terhapus atau proyek rusak.">
          <KartuStatus id="kartu-cadangan" judul="Cadangan data" penilaian={s.cadangan}>
            <Button asChild variant="outline" className="w-full sm:w-fit">
              <Link href="/pengurus/admin/cadangan">
                <Archive data-icon="inline-start" aria-hidden="true" />
                Buka Cadangan Data
              </Link>
            </Button>
          </KartuStatus>
        </Bagian>

        <section aria-labelledby="judul-versi" className="flex flex-col gap-2 rounded-xl bg-surface-2 px-5 py-4">
          <h2 id="judul-versi" className="text-sm font-semibold text-foreground">
            Versi aplikasi
          </h2>
          <Rincian
            baris={[
              ["Versi", s.versi.aplikasi],
              [
                "Kode",
                s.versi.commit ? (
                  s.versi.urlCommit ? (
                    <a href={s.versi.urlCommit} target="_blank" rel="noopener noreferrer" className="font-mono text-primary underline underline-offset-3">
                      {s.versi.commit}
                    </a>
                  ) : (
                    <span className="font-mono">{s.versi.commit}</span>
                  )
                ) : (
                  "tidak tersedia (bukan dari Vercel)"
                ),
              ],
              ...(s.versi.cabang ? ([["Cabang", s.versi.cabang]] as [string, string][]) : []),
              ...(s.versi.pesanCommit ? ([["Perubahan terakhir", s.versi.pesanCommit]] as [string, string][]) : []),
              ["Lingkungan", s.versi.lingkungan],
              ["Tanggal deploy", "lihat Vercel > Deployments (baris teratas berlabel Current)"],
            ]}
          />
        </section>
      </div>
    </>
  );
}
