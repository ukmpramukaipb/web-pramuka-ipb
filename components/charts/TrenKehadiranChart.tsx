"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cssVar } from "@/lib/design/tokens";
import { labelBulan } from "@/lib/domain/keaktifan-tren";

export interface TitikTrenKehadiran {
  /** `YYYY-MM` */
  bulan: string;
  /** null bila bulan itu tidak ada Rapat. */
  persen: number | null;
  hadir: number;
  wajib: number;
}

const warnaGaris = cssVar("anggrek-600");
const warnaIsi = cssVar("anggrek-300");
const warnaSumbu = cssVar("abu-600");
const warnaGrid = cssVar("abu-200");

/**
 * Tren kehadiran rapat 6 bulan terakhir (Req 15.1): persentase Peserta_Wajib yang Hadir atau Terlambat per bulan.
 * Bulan tanpa rapat menjadi celah pada garis. Tabel setara tersedia untuk pembaca layar.
 */
export function TrenKehadiranChart({ data, className }: { data: readonly TitikTrenKehadiran[]; className?: string }) {
  const titik = data.map((d) => ({ ...d, label: labelBulan(d.bulan) }));
  const ringkas = titik.map((t) => (t.persen === null ? `${t.label} belum ada rapat` : `${t.label} ${t.persen} persen`)).join(", ");
  return (
    <figure className={className}>
      <div className="h-56 w-full" role="img" aria-label={`Tren kehadiran rapat 6 bulan terakhir. ${ringkas}.`}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 224 }}>
          <AreaChart data={titik} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="isi-kehadiran" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={warnaIsi} stopOpacity={0.5} />
                <stop offset="100%" stopColor={warnaIsi} stopOpacity={0.05} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={warnaGrid} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: warnaSumbu, fontSize: 12 }} />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v: number) => `${v}%`} tickLine={false} axisLine={false} tick={{ fill: warnaSumbu, fontSize: 12 }} width={44} />
            <Tooltip
              formatter={(nilai, _nama, item) => [`${nilai}% (${(item.payload as { hadir: number }).hadir} dari ${(item.payload as { wajib: number }).wajib})`, "Kehadiran"]}
              contentStyle={{ borderRadius: 8, border: `1px solid ${warnaGrid}`, background: cssVar("putih"), fontSize: 12 }}
              cursor={{ stroke: warnaGrid }}
            />
            <Area type="monotone" dataKey="persen" stroke={warnaGaris} strokeWidth={2.5} fill="url(#isi-kehadiran)" connectNulls={false} dot={{ r: 4, fill: warnaGaris, stroke: cssVar("putih"), strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">
        <table>
          <caption>Kehadiran rapat per bulan</caption>
          <thead>
            <tr>
              <th scope="col">Bulan</th>
              <th scope="col">Kehadiran</th>
              <th scope="col">Hadir dari wajib</th>
            </tr>
          </thead>
          <tbody>
            {titik.map((t) => (
              <tr key={t.bulan}>
                <th scope="row">{t.label}</th>
                <td>{t.persen === null ? "Belum ada rapat" : `${t.persen}%`}</td>
                <td>
                  {t.hadir} dari {t.wajib}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}
