import Link from "next/link";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { SessionUser } from "@/lib/authz/types";
import { fmtRupiah, fmtTanggal } from "@/lib/format";
import { muatHalaman } from "@/lib/services/guard-page";
import { tagihanSaya } from "@/lib/services/keuangan/tagihan";

/**
 * Kartu Beranda Portal Anggota: tagihan yang perlu dibayar atau sedang diperiksa Bendahara. Tidak tampil bila tidak
 * ada (beranda tetap ringkas bagi yang sudah lunas).
 */
export async function KartuTagihanSaya({ user }: { user: SessionUser }) {
  const r = await muatHalaman(() => tagihanSaya(user));
  if (!r.ok || !r.data.punyaProfil) return null;
  const d = r.data;
  const tampil = d.items.filter((i) => i.bisaBayar || i.status === "menunggu_verifikasi");
  if (tampil.length === 0) return null;
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle>Tagihan</CardTitle>
        <CardDescription>
          {d.ringkas.jumlahPerlu > 0 ? (
            <>
              {d.ringkas.jumlahPerlu} tagihan perlu dibayar, total <span className="nums font-semibold text-foreground">{fmtRupiah(d.ringkas.perluDibayar)}</span>.
            </>
          ) : (
            "Pembayaran Anda sedang diperiksa Bendahara."
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ul className="flex flex-col divide-y divide-border">
          {tampil.slice(0, 3).map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
              <div className="flex min-w-0 flex-col">
                <span className="font-semibold break-words text-foreground">{i.judul}</span>
                <span className="nums text-xs text-muted-foreground">
                  {fmtRupiah(i.nominal)} · paling lambat {fmtTanggal(i.tenggat, "pendek")}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {i.lewatTenggat ? <Badge variant="danger">Lewat tenggat</Badge> : null}
                <StatusBadge domain="tagihan" status={i.status} />
              </div>
            </li>
          ))}
        </ul>
        <Button asChild className="min-h-11 self-start">
          <Link href="/anggota/tagihan">{d.ringkas.jumlahPerlu > 0 ? "Bayar tagihan" : "Buka Tagihan Saya"}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
