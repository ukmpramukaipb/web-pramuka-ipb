import { ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import { AksiTagihanSaya } from "@/components/keuangan/BayarTagihan";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtRupiah, fmtTanggal, fmtWaktu } from "@/lib/format";
import { muatHalaman } from "@/lib/services/guard-page";
import { type InfoQris, type TagihanSayaItem, tagihanSaya } from "@/lib/services/keuangan/tagihan";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Tagihan Saya" };

function KartuTagihan({ item, qris }: { item: TagihanSayaItem; qris: InfoQris | null }) {
  return (
    <li>
      <Card className={cn(item.lewatTenggat && "ring-2 ring-danger/60")} data-testid="kartu-tagihan">
        <CardHeader className="gap-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <CardTitle className="min-w-0 break-words">{item.judul}</CardTitle>
            <StatusBadge domain="tagihan" status={item.status} />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span>
              Bayar paling lambat <span className="nums font-medium text-foreground">{fmtTanggal(item.tenggat)}</span>
            </span>
            {item.lewatTenggat ? <Badge variant="danger">Lewat tenggat</Badge> : null}
            {item.ditutup ? <Badge variant="neutral">Ditutup</Badge> : null}
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="nums text-2xl font-bold text-foreground">{fmtRupiah(item.nominal)}</p>
          {item.keterangan ? <p className="text-sm break-words text-label">{item.keterangan}</p> : null}
          {item.alasanTolak ? (
            <p className="rounded-lg bg-danger-subtle px-3 py-2 text-sm break-words text-danger-text">
              <span className="font-semibold">Klaim sebelumnya ditolak:</span> {item.alasanTolak}
            </p>
          ) : null}
          {item.status === "menunggu_verifikasi" ? (
            <p className="text-sm text-label">
              Klaim dikirim {item.klaimPada ? <span className="nums">{fmtWaktu(item.klaimPada)} WIB</span> : null}. Bendahara sedang memeriksa pembayaran Anda.
            </p>
          ) : null}
          {item.status === "lunas" && item.diverifikasiPada ? (
            <p className="text-sm text-label">
              Diverifikasi Bendahara <span className="nums">{fmtWaktu(item.diverifikasiPada)} WIB</span>.
            </p>
          ) : null}
          {item.status === "dibebaskan" ? <p className="text-sm break-words text-label">Anda dibebaskan dari tagihan ini{item.catatanBendahara ? `: ${item.catatanBendahara}` : "."}</p> : null}
          {item.status === "belum_bayar" && item.ditutup ? <p className="text-sm text-label">Tagihan sudah ditutup Bendahara. Hubungi Bendahara bila Anda belum membayar.</p> : null}
          <AksiTagihanSaya item={item} qris={qris} />
        </CardContent>
      </Card>
    </li>
  );
}

export default async function Page() {
  const user = await requirePortalUser("anggota");
  const r = await muatHalaman(() => tagihanSaya(user));
  if (!r.ok) return <AccessDenied backHref="/anggota" what="halaman tagihan" />;
  const d = r.data;
  const aktif = d.items.filter((i) => i.bisaBayar || i.status === "menunggu_verifikasi");
  const riwayat = d.items.filter((i) => !aktif.includes(i));

  return (
    <>
      <PageHeader
        title="Tagihan saya"
        description="Tagihan dari Bendahara, misalnya kaos atau biaya kegiatan. Bayar lewat QRIS, lalu tekan Saya sudah bayar agar Bendahara memeriksanya."
        breadcrumbs={crumbsFor("anggota", "/anggota/tagihan")}
      />
      {!d.punyaProfil ? (
        <EmptyState icon={ReceiptText} title="Profil Anggota belum tertaut" description="Akun ini belum terhubung ke buku induk sehingga tagihan belum tersedia. Hubungi Sekretaris." />
      ) : d.items.length === 0 ? (
        <EmptyState icon={ReceiptText} title="Belum ada tagihan" description="Tagihan dari Bendahara akan tampil di sini, dan Anda mendapat notifikasi saat ada tagihan baru." />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid gap-3 sm:grid-cols-2">
            <StatCard
              label="Perlu dibayar"
              value={fmtRupiah(d.ringkas.perluDibayar)}
              hint={d.ringkas.jumlahPerlu === 0 ? "Tidak ada tagihan yang perlu dibayar" : `${d.ringkas.jumlahPerlu} tagihan`}
              delta={d.ringkas.lewatTenggat > 0 ? { label: `${d.ringkas.lewatTenggat} lewat tenggat`, direction: "naik", tone: "danger" } : undefined}
            />
            <StatCard label="Menunggu verifikasi" value={`${d.ringkas.menunggu} tagihan`} hint="Klaim sudah Anda kirim" />
          </div>
          <section aria-labelledby="judul-aktif" className="flex flex-col gap-3">
            <h2 id="judul-aktif" className="text-lg font-semibold text-foreground">
              Perlu dibayar
            </h2>
            {aktif.length === 0 ? (
              <p className="text-sm text-muted-foreground">Semua tagihan sudah selesai. Terima kasih.</p>
            ) : (
              <ul className="grid gap-4 lg:grid-cols-2" aria-label="Tagihan yang perlu dibayar">
                {aktif.map((i) => (
                  <KartuTagihan key={i.id} item={i} qris={d.qris} />
                ))}
              </ul>
            )}
          </section>
          {riwayat.length > 0 ? (
            <section aria-labelledby="judul-riwayat" className="flex flex-col gap-3">
              <h2 id="judul-riwayat" className="text-lg font-semibold text-foreground">
                Riwayat
              </h2>
              <ul className="grid gap-4 lg:grid-cols-2" aria-label="Riwayat tagihan">
                {riwayat.map((i) => (
                  <KartuTagihan key={i.id} item={i} qris={d.qris} />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}
