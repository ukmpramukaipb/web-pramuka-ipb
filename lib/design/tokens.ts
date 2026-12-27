/**
 * Token_Warna_Racana untuk kode TypeScript (grafik, uji kontras, peta status).
 *
 * Nilai hex di sini adalah cermin dari `app/globals.css` (Lampiran C requirements).
 * Komponen UI tidak boleh memakai hex ini langsung untuk styling; pakai utilitas Tailwind
 * (`bg-primary`, `text-success-text`) atau `cssVar()` untuk pustaka yang butuh string warna
 * seperti Recharts.
 */

export const racanaPalette = {
  anggrek: {
    50: "#F9F2F7",
    100: "#F2E2EC",
    200: "#E6C5D9",
    300: "#D8A5C3",
    400: "#C67DA9",
    500: "#B96195",
    600: "#B04B87",
    700: "#8D3C6C",
    800: "#6A2D51",
    900: "#461E36",
  },
  kencana: {
    50: "#FEF9E7",
    100: "#FEF2D0",
    200: "#FDE5A0",
    300: "#FBD871",
    400: "#FACA3D",
    500: "#F9BE12",
    600: "#D4A20F",
    700: "#89690A",
    800: "#644C07",
    900: "#3E3005",
  },
  kirana: {
    50: "#F3EEF2",
    100: "#E5D9E1",
    200: "#CBB4C4",
    300: "#B18EA6",
    400: "#976988",
    500: "#824B71",
    600: "#773B64",
    700: "#6E2E5A",
    800: "#532344",
    900: "#3D1932",
  },
  tunas: {
    50: "#FDEEEE",
    100: "#FAD4D6",
    200: "#F4A9AE",
    300: "#EC7A83",
    400: "#E14857",
    500: "#D42539",
    600: "#C8102E",
    700: "#B3121F",
    800: "#8C0F19",
    900: "#5E0A11",
  },
  tirta: {
    50: "#EAF4FB",
    100: "#CCE4F4",
    200: "#9DCAEA",
    300: "#66ABDC",
    400: "#3A8FCB",
    500: "#247DBB",
    600: "#1C6FA8",
    700: "#165A89",
    800: "#11466B",
    900: "#0B2F48",
  },
  daun: {
    50: "#F0F7EA",
    100: "#DAECCB",
    200: "#B6D99A",
    300: "#8DC164",
    400: "#67A73B",
    500: "#4C9128",
    600: "#3A7D1F",
    700: "#2E6418",
    800: "#234C12",
    900: "#17320C",
  },
  abu: {
    50: "#F7F7F6",
    100: "#EDEDEB",
    200: "#DADAD7",
    300: "#BDBDB8",
    400: "#9A9A93",
    500: "#77776F",
    600: "#5E5E57",
    700: "#474742",
    800: "#33332F",
    900: "#22221F",
  },
  gudep: { 950: "#141414" },
  putih: "#FFFFFF",
} as const;

export type RacanaScale = Exclude<keyof typeof racanaPalette, "putih" | "gudep">;
export type RacanaStep = keyof (typeof racanaPalette)["anggrek"];
/** Nama token bergaya `anggrek-600`. */
export type RacanaToken = `${RacanaScale}-${RacanaStep}` | "gudep-950" | "putih";

export function tokenHex(token: RacanaToken): string {
  if (token === "putih") return racanaPalette.putih;
  if (token === "gudep-950") return racanaPalette.gudep[950];
  const [scale, step] = token.split("-") as [RacanaScale, `${RacanaStep}`];
  return racanaPalette[scale][Number(step) as RacanaStep];
}

/** Referensi CSS variable untuk pustaka yang menerima string warna (Recharts, SVG). */
export function cssVar(token: RacanaToken): string {
  if (token === "putih") return "var(--color-white)";
  return `var(--color-${token})`;
}

/** Urutan warna grafik (Lampiran C.6): cashflow, rekap presensi, dsb. */
export const chartColorOrder = [
  "anggrek-600",
  "kencana-500",
  "kirana-500",
  "tirta-600",
  "tunas-600",
  "abu-500",
] as const satisfies readonly RacanaToken[];

export const chartColors: readonly string[] = chartColorOrder.map(cssVar);

export type SemanticTone = "success" | "warning" | "danger" | "info" | "neutral";

/** Pasangan warna semantik (C.6): latar 50, isi/ikon 600, teks di atas latar 700/800. */
export const semanticPairs = {
  success: { bg: "daun-50", fill: "daun-600", text: "daun-700", nama: "Hijau Daun" },
  warning: { bg: "kencana-50", fill: "kencana-500", text: "kencana-800", nama: "Kuning Kencana" },
  danger: { bg: "tunas-50", fill: "tunas-600", text: "tunas-700", nama: "Merah Tunas" },
  info: { bg: "tirta-50", fill: "tirta-600", text: "tirta-700", nama: "Biru Tirta" },
  neutral: { bg: "abu-100", fill: "abu-500", text: "abu-700", nama: "Abu Buku" },
} as const satisfies Record<
  SemanticTone,
  { bg: RacanaToken; fill: RacanaToken; text: RacanaToken; nama: string }
>;

/** Pasangan kontras dari Lampiran C.7 (dipakai uji kontras pada tugas 2.4). */
export const contrastPairs = [
  { fg: "gudep-950", bg: "putih", min: 4.5, lulus: true },
  { fg: "gudep-950", bg: "kencana-50", min: 4.5, lulus: true },
  { fg: "gudep-950", bg: "kencana-500", min: 4.5, lulus: true },
  { fg: "putih", bg: "kencana-500", min: 4.5, lulus: false },
  { fg: "putih", bg: "anggrek-600", min: 4.5, lulus: true },
  { fg: "putih", bg: "anggrek-700", min: 4.5, lulus: true },
  { fg: "putih", bg: "anggrek-800", min: 4.5, lulus: true },
  { fg: "anggrek-600", bg: "putih", min: 4.5, lulus: true },
  { fg: "anggrek-700", bg: "anggrek-50", min: 4.5, lulus: true },
  { fg: "anggrek-600", bg: "kencana-50", min: 4.5, lulus: true },
  { fg: "kencana-300", bg: "anggrek-800", min: 4.5, lulus: true },
  { fg: "kencana-500", bg: "anggrek-800", min: 3, lulus: true },
  { fg: "kencana-700", bg: "putih", min: 4.5, lulus: true },
  { fg: "kencana-800", bg: "kencana-100", min: 4.5, lulus: true },
  { fg: "putih", bg: "kirana-500", min: 4.5, lulus: true },
  { fg: "kirana-700", bg: "kirana-50", min: 4.5, lulus: true },
  { fg: "putih", bg: "tunas-600", min: 4.5, lulus: true },
  { fg: "tunas-700", bg: "tunas-50", min: 4.5, lulus: true },
  { fg: "putih", bg: "tirta-600", min: 4.5, lulus: true },
  { fg: "tirta-700", bg: "tirta-50", min: 4.5, lulus: true },
  { fg: "putih", bg: "daun-600", min: 4.5, lulus: true },
  { fg: "daun-700", bg: "daun-50", min: 4.5, lulus: true },
  { fg: "abu-600", bg: "putih", min: 4.5, lulus: true },
  { fg: "abu-500", bg: "putih", min: 3, lulus: true },
  { fg: "abu-300", bg: "putih", min: 3, lulus: false },
] as const satisfies readonly { fg: RacanaToken; bg: RacanaToken; min: number; lulus: boolean }[];

/** Skala tipe (px) — rasio 1,25 dari 14px. Kelas Tailwind yang dipetakan di globals.css. */
export const typeScale = {
  caption: { px: 11, className: "text-xs" },
  body: { px: 14, className: "text-sm" },
  h4: { px: 16, className: "text-base" },
  h3: { px: 18, className: "text-lg" },
  h2: { px: 22, className: "text-xl" },
  h1: { px: 28, className: "text-2xl" },
  display: { px: 44, className: "text-4xl" },
} as const;

export const radius = { input: 6, card: 10, modal: 14 } as const;
