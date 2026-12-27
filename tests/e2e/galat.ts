/**
 * Penyaring galat hulu untuk pemantauan konsol E2E.
 *
 * Di bawah beban paralel (beberapa worker Playwright + server di mesin yang sama) dan bundel JS yang sudah ter-cache,
 * React dapat memulai hidrasi sebelum parser HTML selesai membaca shell yang terpotong di batas chunk jaringan.
 * Hasilnya galat #418 (args "HTML" kosong) palsu, lalu rentetan "Cannot read properties of null (reading 'parentNode')"
 * dari skrip penyelesaian streaming. Ini cacat React (react/react#37321), bukan ketidakcocokan markup aplikasi:
 * HTML server identik byte-per-byte antara muatan yang gagal dan yang bersih, dan React memulihkan diri dengan render klien.
 *
 * Ketidakcocokan hidrasi sungguhan bersifat deterministik; itu tertangkap oleh `scripts/cari-hidrasi.ts` (serial,
 * tanpa beban) yang wajib bersih untuk seluruh halaman. Hanya pola persis di bawah yang diabaikan.
 */
const POLA_HULU = [
  /^Minified React error #418; visit https:\/\/react\.dev\/errors\/418\?args\[\]=HTML&args\[\]= /,
  /^Cannot read properties of null \(reading 'parentNode'\)$/,
];

export function rasHidrasiHulu(pesan: string): boolean {
  return POLA_HULU.some((p) => p.test(pesan));
}
