import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Progress } from "@/components/ui/progress";
import { BUTIR_SKK, BUTIR_SKU } from "@/lib/domain/jenjang";
import { fmtTanggal } from "@/lib/format";
import type { ProgresSkuSkkRecord } from "@/lib/services/anggota/types";
import { SahkanButirDialog } from "./DetailActions";

/** Progres SKU/SKK per butir dengan tanggal pengesahan (Req 3.7). `aksi` diisi bila pengguna boleh mengesahkan. */
export function SkuSkkPanel({ progres, aksi }: { progres: readonly ProgresSkuSkkRecord[]; aksi?: { anggotaId: string; hariIni: string } }) {
  const bagian = [
    { jenis: "sku" as const, judul: "Syarat Kecakapan Umum (SKU) Pandega", katalog: BUTIR_SKU },
    { jenis: "skk" as const, judul: "Syarat Kecakapan Khusus (SKK)", katalog: BUTIR_SKK },
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {bagian.map((b) => {
        const sah = new Map(progres.filter((p) => p.jenis === b.jenis && p.tanggalSah).map((p) => [p.butir, p.tanggalSah!]));
        const jumlah = b.katalog.filter((k) => sah.has(k)).length;
        const pct = Math.round((jumlah / b.katalog.length) * 100);
        return (
          <section key={b.jenis} aria-labelledby={`judul-${b.jenis}`} className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id={`judul-${b.jenis}`} className="text-sm font-semibold text-foreground">
                  {b.judul}
                </h2>
                <span className="nums shrink-0 text-sm font-semibold text-anggrek-700">
                  {jumlah}/{b.katalog.length}
                </span>
              </div>
              <Progress value={pct} aria-label={`${b.judul}: ${jumlah} dari ${b.katalog.length} disahkan`} />
            </div>
            <ul className="flex flex-col divide-y divide-border rounded-lg ring-1 ring-foreground/10">
              {b.katalog.map((butir) => {
                const tgl = sah.get(butir);
                return (
                  <li key={butir} className="flex min-h-12 items-center justify-between gap-3 px-3 py-2">
                    <div className="flex min-w-0 flex-col">
                      <span className={tgl ? "text-sm font-medium text-foreground" : "text-sm text-label"}>{butir}</span>
                      {tgl ? <span className="nums text-xs text-muted-foreground">Disahkan {fmtTanggal(tgl, "pendek")}</span> : null}
                    </div>
                    {tgl ? (
                      <StatusBadge domain="sku_skk" status="sah" className="shrink-0" />
                    ) : aksi ? (
                      <SahkanButirDialog anggotaId={aksi.anggotaId} jenis={b.jenis} butir={butir} hariIni={aksi.hariIni} />
                    ) : (
                      <StatusBadge domain="sku_skk" status="belum" className="shrink-0" />
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
