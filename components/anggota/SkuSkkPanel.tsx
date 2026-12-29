import { ChevronRight } from "lucide-react";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Progress } from "@/components/ui/progress";
import { BUTIR_SKK, BUTIR_SKU, RINCIAN_KEAGAMAAN_SKU, SUMBER_SKU } from "@/lib/domain/jenjang";
import { fmtTanggal } from "@/lib/format";
import type { ProgresSkuSkkRecord } from "@/lib/services/anggota/types";
import { SahkanButirDialog } from "./DetailActions";

/** Rincian resmi butir SKU 1 (syarat keagamaan) per agama; tertutup secara bawaan. */
function RincianKeagamaan() {
  return (
    <details className="group">
      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1 rounded text-sm font-medium text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 transition-transform group-open:rotate-90" aria-hidden="true" />
        Lihat rincian per agama
      </summary>
      <div className="mt-1 flex flex-col gap-3 rounded-lg bg-surface-2 px-3 py-3">
        {RINCIAN_KEAGAMAAN_SKU.map((r) => (
          <div key={r.agama} className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold text-foreground">{r.agama}</h3>
            <ul className="ml-4 flex list-disc flex-col gap-1 text-sm text-label">
              {r.butir.map((x) => (
                <li key={x} className="break-words">
                  {x}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}

/** Progres SKU/SKK per butir dengan tanggal pengesahan (Req 3.7). `aksi` diisi bila pengguna boleh mengesahkan. */
export function SkuSkkPanel({ progres, aksi }: { progres: readonly ProgresSkuSkkRecord[]; aksi?: { anggotaId: string; hariIni: string } }) {
  const bagian = [
    { jenis: "sku" as const, judul: "Syarat Kecakapan Umum (SKU) Pandega", katalog: BUTIR_SKU, sumber: SUMBER_SKU },
    { jenis: "skk" as const, judul: "Syarat Kecakapan Khusus (SKK)", katalog: BUTIR_SKK, sumber: null },
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {bagian.map((b) => {
        const sah = new Map(progres.filter((p) => p.jenis === b.jenis && p.tanggalSah).map((p) => [p.butir, p.tanggalSah!]));
        const jumlah = b.katalog.filter((k) => sah.has(k)).length;
        const pct = Math.round((jumlah / b.katalog.length) * 100);
        // SKU bernomor sesuai urutan resmi; nomor hanya tampilan, kunci progres tetap teks butir.
        const bernomor = b.jenis === "sku";
        const Daftar = bernomor ? "ol" : "ul";
        return (
          <section key={b.jenis} aria-labelledby={`judul-${b.jenis}`} className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 id={`judul-${b.jenis}`} className="text-sm font-semibold text-foreground">
                    {b.judul}
                  </h2>
                  {b.sumber ? <p className="text-xs text-muted-foreground">Sumber: {b.sumber}</p> : null}
                </div>
                <span className="nums shrink-0 text-sm font-semibold text-anggrek-700">
                  {jumlah}/{b.katalog.length}
                </span>
              </div>
              <Progress value={pct} aria-label={`${b.judul}: ${jumlah} dari ${b.katalog.length} disahkan`} />
            </div>
            <Daftar role="list" className="flex flex-col divide-y divide-border rounded-lg ring-1 ring-foreground/10">
              {b.katalog.map((butir, i) => {
                const tgl = sah.get(butir);
                const aksiButir = tgl ? (
                  <StatusBadge domain="sku_skk" status="sah" className="shrink-0" />
                ) : aksi ? (
                  <SahkanButirDialog anggotaId={aksi.anggotaId} jenis={b.jenis} butir={butir} nomor={bernomor ? i + 1 : undefined} hariIni={aksi.hariIni} />
                ) : (
                  <StatusBadge domain="sku_skk" status="belum" className="shrink-0" />
                );
                const teks = (
                  <>
                    <span className={tgl ? "text-sm font-medium text-foreground" : "text-sm text-label"}>{butir}</span>
                    {tgl ? <span className="nums text-xs text-muted-foreground">Disahkan {fmtTanggal(tgl, "pendek")}</span> : null}
                  </>
                );
                if (!bernomor) {
                  return (
                    <li key={butir} className="flex min-h-12 items-center justify-between gap-3 px-3 py-2">
                      <div className="flex min-w-0 flex-col">{teks}</div>
                      {aksiButir}
                    </li>
                  );
                }
                // Teks butir panjang: di HP tombol/status turun ke bawah teks agar teks memakai lebar penuh;
                // mulai sm tombol di kanan, sejajar baris pertama teks.
                return (
                  <li key={butir} className="grid min-h-12 grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 gap-y-1.5 px-3 py-2 sm:grid-cols-[1.5rem_minmax(0,1fr)_auto]">
                    <span className="nums text-right text-sm text-muted-foreground sm:pt-1">{i + 1}.</span>
                    <div className="flex min-w-0 flex-col gap-0.5 break-words text-pretty sm:pt-1">{teks}</div>
                    <div className="col-start-2 flex items-center sm:col-start-3 sm:row-start-1 sm:h-7">{aksiButir}</div>
                    {i === 0 ? (
                      <div className="col-start-2 min-w-0 sm:col-span-2">
                        <RincianKeagamaan />
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </Daftar>
          </section>
        );
      })}
    </div>
  );
}
