"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cssVar } from "@/lib/design/tokens";
import { labelBulan } from "@/lib/domain/keaktifan-tren";

interface TrenSkorChartProps {
  /** Skor terakhir tiap bulan, urut naik. */
  data: readonly { bulan: string; skor: number }[];
  /** Ambang_Tidak_Aktif; digambar sebagai garis putus-putus. */
  ambang: number;
  className?: string;
}

const warnaGaris = cssVar("anggrek-600");
const warnaAmbang = cssVar("tunas-600");
const warnaSumbu = cssVar("abu-600");
const warnaGrid = cssVar("abu-200");

/**
 * Tren Skor_Keaktifan per bulan (Req 12.6). Warna dari token Racana (garis anggrek, ambang tunas) lewat variabel CSS;
 * data yang sama tersedia sebagai tabel untuk pembaca layar.
 */
export function TrenSkorChart({ data, ambang, className }: TrenSkorChartProps) {
  const titik = data.map((d) => ({ ...d, label: labelBulan(d.bulan) }));
  return (
    <figure className={className}>
      <div className="h-60 w-full" role="img" aria-label={`Tren skor keaktifan ${titik.map((t) => `${t.label} ${t.skor}`).join(", ")}. Ambang tidak aktif ${ambang}.`}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 240 }}>
          <LineChart data={titik} margin={{ top: 12, right: 16, bottom: 4, left: -16 }}>
            <CartesianGrid vertical={false} stroke={warnaGrid} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: warnaSumbu, fontSize: 12 }} />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickLine={false} axisLine={false} tick={{ fill: warnaSumbu, fontSize: 12 }} width={44} />
            <ReferenceLine y={ambang} stroke={warnaAmbang} strokeDasharray="4 4" label={{ value: `Ambang ${ambang}`, position: "insideBottomRight", fill: warnaAmbang, fontSize: 11 }} />
            <Tooltip
              formatter={(nilai) => [`${nilai}`, "Skor"]}
              contentStyle={{ borderRadius: 8, border: `1px solid ${warnaGrid}`, background: cssVar("putih"), fontSize: 12 }}
              cursor={{ stroke: warnaGrid }}
            />
            <Line type="monotone" dataKey="skor" stroke={warnaGaris} strokeWidth={2.5} dot={{ r: 4, fill: warnaGaris, stroke: cssVar("putih"), strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">
        <table>
          <caption>Skor keaktifan per bulan</caption>
          <thead>
            <tr>
              <th scope="col">Bulan</th>
              <th scope="col">Skor</th>
            </tr>
          </thead>
          <tbody>
            {titik.map((t) => (
              <tr key={t.bulan}>
                <th scope="row">{t.label}</th>
                <td>{t.skor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}
