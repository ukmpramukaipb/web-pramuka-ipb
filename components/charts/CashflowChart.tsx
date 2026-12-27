"use client";

import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartColorOrder, cssVar } from "@/lib/design/tokens";
import { fmtRupiah } from "@/lib/format";

export interface TitikCashflow {
  /** `YYYY-MM` */
  bulan: string;
  pemasukan: number;
  pengeluaran: number;
  selisih: number;
}

interface CashflowChartProps {
  /** 12 bulan terakhir, urut naik. */
  data: readonly TitikCashflow[];
  className?: string;
}

const BULAN_PENDEK = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"] as const;
const BULAN_PANJANG = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"] as const;

function bagi(bulan: string): [string, number] {
  const [tahun, bln] = bulan.split("-");
  return [tahun ?? "", Number(bln) - 1];
}

const labelPendek = (bulan: string) => BULAN_PENDEK[bagi(bulan)[1]] ?? bulan;
const labelPanjang = (bulan: string) => `${BULAN_PANJANG[bagi(bulan)[1]] ?? bulan} ${bagi(bulan)[0]}`;

// Urutan warna Racana (C.6): Pemasukan = anggrek-600, Pengeluaran = kencana-500; selisih = aksen Biru Tirta.
const warnaMasuk = cssVar(chartColorOrder[0]);
const warnaKeluar = cssVar(chartColorOrder[1]);
const warnaSelisih = cssVar(chartColorOrder[3]);
const warnaSumbu = cssVar("abu-600");
const warnaGrid = cssVar("abu-200");

const ringkas = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });

/**
 * Cashflow 12 bulan (Req 20.1): batang Pemasukan dan Pengeluaran per bulan plus garis selisih. Seluruh warna dari token
 * Racana lewat variabel CSS; tabel setara tersedia untuk pembaca layar dan tampil di halaman sebagai rincian bulanan.
 */
export function CashflowChart({ data, className }: CashflowChartProps) {
  const titik = data.map((d) => ({ ...d, label: labelPendek(d.bulan), labelPanjang: labelPanjang(d.bulan) }));
  const ada = titik.some((t) => t.pemasukan > 0 || t.pengeluaran > 0);
  return (
    <figure className={className}>
      <div
        className="h-72 w-full"
        role="img"
        aria-label={
          ada
            ? `Grafik cashflow 12 bulan terakhir. ${titik.map((t) => `${t.labelPanjang}: pemasukan ${fmtRupiah(t.pemasukan)}, pengeluaran ${fmtRupiah(t.pengeluaran)}`).join("; ")}.`
            : "Grafik cashflow 12 bulan terakhir. Belum ada transaksi."
        }
      >
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 288 }}>
          <ComposedChart data={titik} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke={warnaGrid} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: warnaSumbu, fontSize: 12 }} interval="preserveStartEnd" minTickGap={6} />
            <YAxis tickLine={false} axisLine={false} width={44} tick={{ fill: warnaSumbu, fontSize: 12 }} tickFormatter={(v: number) => ringkas.format(v)} />
            <Tooltip
              labelFormatter={(_, payload) => (payload?.[0]?.payload as { labelPanjang?: string } | undefined)?.labelPanjang ?? ""}
              formatter={(nilai, nama) => [fmtRupiah(Number(nilai)), String(nama)]}
              contentStyle={{ borderRadius: 8, border: `1px solid ${warnaGrid}`, background: cssVar("putih"), fontSize: 12 }}
              cursor={{ fill: cssVar("abu-100") }}
            />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
            <Bar dataKey="pemasukan" name="Pemasukan" fill={warnaMasuk} radius={[3, 3, 0, 0]} maxBarSize={14} isAnimationActive={false} />
            <Bar dataKey="pengeluaran" name="Pengeluaran" fill={warnaKeluar} radius={[3, 3, 0, 0]} maxBarSize={14} isAnimationActive={false} />
            <Line type="monotone" dataKey="selisih" name="Selisih" stroke={warnaSelisih} strokeWidth={2} dot={{ r: 3, fill: warnaSelisih, stroke: cssVar("putih"), strokeWidth: 1.5 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">
        <table>
          <caption>Cashflow 12 bulan terakhir</caption>
          <thead>
            <tr>
              <th scope="col">Bulan</th>
              <th scope="col">Pemasukan</th>
              <th scope="col">Pengeluaran</th>
              <th scope="col">Selisih</th>
            </tr>
          </thead>
          <tbody>
            {titik.map((t) => (
              <tr key={t.bulan}>
                <th scope="row">{t.labelPanjang}</th>
                <td>{fmtRupiah(t.pemasukan)}</td>
                <td>{fmtRupiah(t.pengeluaran)}</td>
                <td>{fmtRupiah(t.selisih)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}
