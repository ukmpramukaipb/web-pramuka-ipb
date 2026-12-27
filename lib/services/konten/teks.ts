/** Bantuan teks polos untuk isi konten (modul murni tanpa dependensi, aman untuk peramban). */

/** Pecah teks polos menjadi paragraf. Mengenali baris baru Windows (`\r\n`) dan Mac lama (`\r`). */
export function paragrafTeks(teks: string): string[] {
  return teks
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}
