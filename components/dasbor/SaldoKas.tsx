import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

interface SaldoKasProps {
  bukuKas: readonly { id: string; nama: string; saldo: number }[];
  judul?: string;
  keterangan?: string;
}

/** Saldo setiap Buku_Kas (Req 14.4, 15.4): total sebagai angka utama, rincian per buku di bawahnya. Baca saja. */
export function SaldoKas({ bukuKas, judul = "Saldo buku kas", keterangan = "Saldo awal ditambah pemasukan dikurangi pengeluaran, tanpa transaksi dibatalkan." }: SaldoKasProps) {
  const total = bukuKas.reduce((s, b) => s + b.saldo, 0);
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>{judul}</CardTitle>
        <CardDescription>{keterangan}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className={cn("nums text-2xl font-semibold", total < 0 ? "text-danger-text" : "text-foreground")}>{fmtRupiah(total)}</p>
        <ul className="flex flex-col divide-y divide-border">
          {bukuKas.map((b) => (
            <li key={b.id} className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <span className="min-w-0 text-sm text-label">{b.nama}</span>
              <span className={cn("nums shrink-0 text-sm font-semibold", b.saldo < 0 ? "text-danger-text" : "text-foreground")}>{fmtRupiah(b.saldo)}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
