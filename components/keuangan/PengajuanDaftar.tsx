import { HandCoins } from "lucide-react";
import { EmptyState } from "@/components/patterns/EmptyState";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtRupiah, fmtTanggal } from "@/lib/format";
import type { PengajuanItem } from "@/lib/services/keuangan";
import { CairkanDialog, PutusanPengajuan } from "./DanaAksi";

interface Props {
  items: readonly PengajuanItem[];
  /** Buku kas untuk pencairan; kosong = tanpa tombol cairkan. */
  bukuKas?: readonly { id: string; nama: string }[];
  hari: string;
  kosongJudul: string;
  kosongDeskripsi: string;
  kosongAksi?: React.ReactNode;
}

function Persetujuan({ label, nama }: { label: string; nama: string | null }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={nama ? "text-sm font-medium text-success-text" : "text-sm text-muted-foreground"}>{nama ?? "Menunggu"}</dd>
    </div>
  );
}

/** Daftar Pengajuan_Dana berkartu: rincian pos, persetujuan ganda, dan aksi sesuai Peran (Req 18.3, 18.4). */
export function PengajuanDaftar({ items, bukuKas = [], hari, kosongJudul, kosongDeskripsi, kosongAksi }: Props) {
  if (items.length === 0) return <EmptyState icon={HandCoins} title={kosongJudul} description={kosongDeskripsi} action={kosongAksi} />;
  return (
    <ul className="flex flex-col gap-4" aria-label="Daftar pengajuan dana">
      {items.map((p) => {
        const judul = p.kegiatanNama ?? "Pengajuan dana";
        return (
          <li key={p.id}>
            <Card>
              <CardHeader className="gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>{judul}</CardTitle>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {p.melebihiAnggaran ? <Badge variant="danger">Melebihi anggaran</Badge> : null}
                    <StatusBadge domain="pengajuan_dana" status={p.status} />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Diajukan {p.pengaju} · dibutuhkan <span className="nums">{fmtTanggal(p.tanggalDibutuhkan, "pendek")}</span>
                </p>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <table className="w-full text-sm">
                  <caption className="sr-only">Rincian pos biaya {judul}</caption>
                  <thead className="sr-only">
                    <tr>
                      <th scope="col">Pos biaya</th>
                      <th scope="col">Nominal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.posBiaya.map((b, i) => (
                      <tr key={`${b.pos}-${i}`} className="border-b border-border last:border-0">
                        <td className="py-1.5 pr-3 text-label">{b.pos}</td>
                        <td className="nums py-1.5 text-right text-foreground">{fmtRupiah(b.nominal)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row" className="pt-2 pr-3 text-left font-semibold text-foreground">
                        Total
                      </th>
                      <td className="nums pt-2 text-right text-base font-semibold text-foreground">{fmtRupiah(p.total)}</td>
                    </tr>
                  </tfoot>
                </table>
                <dl className="grid grid-cols-2 gap-3 rounded-lg bg-muted/60 px-3 py-2">
                  <Persetujuan label="Bendahara" nama={p.disetujuiBendahara} />
                  <Persetujuan label="Ketua DR" nama={p.disetujuiKetua} />
                </dl>
                {p.status === "Ditolak" && p.alasanTolak ? <p className="text-sm text-danger-text">Ditolak: {p.alasanTolak}</p> : null}
                {p.bolehSetujui || p.bolehTolak || p.bolehCairkan ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <PutusanPengajuan id={p.id} judul={judul} total={p.total} bolehSetujui={p.bolehSetujui} bolehTolak={p.bolehTolak} />
                    {p.bolehCairkan && bukuKas.length > 0 ? <CairkanDialog id={p.id} judul={judul} total={p.total} bukuKas={bukuKas} hari={hari} /> : null}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
