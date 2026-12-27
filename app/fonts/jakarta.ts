import localFont from "next/font/local";

// Plus Jakarta Sans (variable, subset latin) disimpan di repo agar build tidak
// bergantung pada unduhan Google Fonts. Sumber: @fontsource-variable/plus-jakarta-sans
// 6.0.1, lisensi OFL-1.1 (lihat OFL-LICENSE.txt).
export const jakarta = localFont({
  src: "./plus-jakarta-sans-latin-wght-normal.woff2",
  weight: "200 800",
  style: "normal",
  display: "swap",
  variable: "--font-jakarta",
});
