"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartColorOrder, cssVar } from "@/lib/design/tokens";

export interface TitikBidang {
  bidang: string;
  jumlah: number;
  selesai: number;
}

const warnaJumlah = cssVar(chartColorOrder[0]);
const warnaSelesai = cssVar(chartColorOrder[1]);
const warnaSumbu = cssVar("abu-600");
const warnaGrid = cssVar("abu-200");

/**
 * Jumlah Request_Desain per Bidang beserta yang sudah Disetujui/Selesai (Req 24.7). Warna dari token Racana;
 * tabel setara untuk pembaca layar.
 */
export function LaporanDesainChart({ data, className }: { data: readonly TitikBidang[]; className?: string }) {
  return (
    <figure className={className}>
      <div
        className="h-64 w-full"
        role="img"
        aria-label={data.length === 0 ? "Grafik request per Bidang. Belum ada request pada bulan ini." : `Grafik request per Bidang. ${data.map((d) => `${d.bidang}: ${d.jumlah} request, ${d.selesai} selesai`).join("; ")}.`}
      >
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 256 }}>
          <BarChart data={[...data]} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={4} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={warnaGrid} />
            <XAxis dataKey="bidang" tickLine={false} axisLine={false} tick={{ fill: warnaSumbu, fontSize: 12 }} interval={0} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} tick={{ fill: warnaSumbu, fontSize: 12 }} />
            <Tooltip contentStyle={{ borderRadius: 8, border: `1px solid ${warnaGrid}`, background: cssVar("putih"), fontSize: 12 }} cursor={{ fill: cssVar("abu-100") }} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
            <Bar dataKey="jumlah" name="Diajukan" fill={warnaJumlah} radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} />
            <Bar dataKey="selesai" name="Disetujui/Selesai" fill={warnaSelesai} radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">
        <table>
          <caption>Request desain per Bidang</caption>
          <thead>
            <tr>
              <th scope="col">Bidang</th>
              <th scope="col">Diajukan</th>
              <th scope="col">Disetujui atau selesai</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.bidang}>
                <th scope="row">{d.bidang}</th>
                <td>{d.jumlah}</td>
                <td>{d.selesai}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}
