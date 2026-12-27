/**
 * Pembantu teks dan kontak Pengaturan Situs. Modul murni (aman untuk Client Component dan pengujian).
 */
import type { SitusKontak } from "./types";

/** Samakan akhir baris: formulir peramban mengirim `\r\n`, sebagian salinan teks memakai `\r`. */
export function normalisasiBaris(teks: string): string {
  return teks.replace(/\r\n?/g, "\n");
}

/**
 * Pecah teks menjadi paragraf. Baris kosong (boleh berisi spasi) memulai paragraf baru; baris baru
 * tunggal tetap di dalam paragraf (tampilkan dengan `whitespace-pre-line`).
 */
export function pecahParagraf(teks: string): string[] {
  return normalisasiBaris(teks)
    .split(/\n[ \t]*\n\s*/)
    .map((p) =>
      p
        .split("\n")
        .map((baris) => baris.trim())
        .filter(Boolean)
        .join("\n"),
    )
    .filter(Boolean);
}

/** Potong teks satu baris pada batas kata, paling banyak `maks` karakter (untuk deskripsi meta). */
export function ringkas(teks: string, maks = 160): string {
  const t = teks.replace(/\s+/g, " ").trim();
  if (t.length <= maks) return t;
  const potong = t.slice(0, maks - 1);
  const spasi = potong.lastIndexOf(" ");
  return `${(spasi > maks * 0.6 ? potong.slice(0, spasi) : potong).replace(/[\s,.;:]+$/, "")}…`;
}

/** Huruf pertama kecil (untuk menyambung ke kalimat), kecuali kata berhuruf besar semua seperti "IPB". */
export function sambungKalimat(teks: string): string {
  const t = teks.trim();
  const kata = t.split(/\s/, 1)[0] ?? "";
  if (kata.length > 1 && kata === kata.toUpperCase()) return t;
  return t.charAt(0).toLowerCase() + t.slice(1);
}

/** Tambahkan titik di akhir bila belum ada tanda baca penutup. */
export function denganTitik(teks: string): string {
  const t = teks.trim();
  return t === "" || /[.!?…]$/.test(t) ? t : `${t}.`;
}

/** Baris-baris tidak kosong (mis. jam layanan). */
export function pecahBaris(teks: string): string[] {
  return normalisasiBaris(teks)
    .split("\n")
    .map((b) => b.trim())
    .filter(Boolean);
}

/* ---------------- WhatsApp dan telepon ---------------- */

/**
 * Normalkan nomor WhatsApp Indonesia ke format internasional tanpa tanda plus (`628…`).
 * Menerima `0812-3456-7890`, `+62 812 3456 7890`, `62812…`, `812…`, `0062…`, dan `+62 (0)812…`.
 * Mengembalikan `""` untuk isian kosong dan `null` bila bukan nomor ponsel Indonesia yang sah.
 */
export function normalisasiWhatsApp(masukan: string): string | null {
  const t = masukan.trim();
  if (t === "") return "";
  let d = t.replace(/[\s.\-()/]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (!/^\d+$/.test(d)) return null;
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("620")) d = `62${d.slice(3)}`;
  else if (d.startsWith("0")) d = `62${d.slice(1)}`;
  else if (d.startsWith("8")) d = `62${d}`;
  // Nomor ponsel Indonesia: 08 diikuti 8–11 angka (total 10–13 angka bila ditulis dengan 0).
  return /^628\d{8,11}$/.test(d) ? d : null;
}

/** Tampilan nomor yang akrab bagi pembaca Indonesia: `0812-3456-7890`. */
export function formatNomorTampil(nomor628: string): string {
  if (!nomor628.startsWith("62")) return nomor628;
  const lokal = `0${nomor628.slice(2)}`;
  const kelompok = [lokal.slice(0, 4)];
  for (let i = 4; i < lokal.length; i += 4) kelompok.push(lokal.slice(i, i + 4));
  return kelompok.join("-");
}

/** Tautan `wa.me` dengan pesan pembuka opsional. */
export function tautanWhatsApp(nomor628: string, pesan?: string): string {
  const dasar = `https://wa.me/${nomor628}`;
  return pesan ? `${dasar}?text=${encodeURIComponent(pesan)}` : dasar;
}

export function pesanWhatsApp(namaSitus: string): string {
  return `Halo ${namaSitus}, saya ingin bertanya.`;
}

/** Telepon sah: hanya angka, spasi, +, -, titik, kurung; 6–15 angka. Kosong diperbolehkan. */
export function teleponSah(masukan: string): boolean {
  const t = masukan.trim();
  if (t === "") return true;
  if (!/^\+?[\d\s.\-()]+$/.test(t)) return false;
  const angka = t.replace(/\D/g, "").length;
  return angka >= 6 && angka <= 15;
}

export function rapikanTelepon(masukan: string): string {
  return masukan.trim().replace(/\s+/g, " ");
}

/** Tautan `tel:` (angka dan tanda plus saja). */
export function tautanTelepon(telepon: string): string {
  return `tel:${telepon.replace(/[^\d+]/g, "")}`;
}

/* ---------------- Alamat dan peta ---------------- */

export function alamatLengkap(k: Pick<SitusKontak, "alamatJalan" | "kota" | "provinsi">): string {
  return [k.alamatJalan, k.kota, k.provinsi].map((s) => s.trim()).filter(Boolean).join(", ");
}

const HOST_PETA = /^(www\.)?(google\.(com|co\.id)|maps\.google\.(com|co\.id)|maps\.app\.goo\.gl|goo\.gl)$/;

/**
 * Rapikan isian peta: boleh tautan bagikan Google Maps atau kode sematan `<iframe src="…">`.
 * Mengembalikan URL yang disimpan, `""` bila kosong, atau `null` bila bukan tautan Google Maps.
 */
export function normalisasiTautanPeta(masukan: string): string | null {
  let t = masukan.trim();
  if (t === "") return "";
  const iframe = /<iframe[^>]*\ssrc=["']([^"']+)["']/i.exec(t);
  if (iframe) t = iframe[1]!.replace(/&amp;/g, "&");
  try {
    const u = new URL(t);
    if (u.protocol !== "https:" || !HOST_PETA.test(u.hostname)) return null;
    if (u.hostname.endsWith("goo.gl") && u.hostname !== "maps.app.goo.gl" && !u.pathname.startsWith("/maps")) return null;
    if (/google\./.test(u.hostname) && !u.hostname.startsWith("maps.") && !u.pathname.startsWith("/maps")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function sematanBawaan(url: string): boolean {
  try {
    return new URL(url).pathname.startsWith("/maps/embed");
  } catch {
    return false;
  }
}

/** Koordinat `lat,lng` dari tautan Google Maps (`@-6.55,106.72` atau `q=-6.55,106.72`), bila ada. */
export function koordinatDariTautan(url: string): string | null {
  const at = /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/.exec(url);
  if (at) return `${at[1]},${at[2]}`;
  const q = /[?&](?:q|query|ll)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/.exec(url);
  return q ? `${q[1]},${q[2]}` : null;
}

/** Tautan "Buka di Google Maps": tautan dari pengurus, atau pencarian alamat. */
export function tautanBukaPeta(k: Pick<SitusKontak, "alamatJalan" | "kota" | "provinsi" | "tautanPeta">): string | null {
  if (k.tautanPeta && !sematanBawaan(k.tautanPeta)) return k.tautanPeta;
  const alamat = alamatLengkap(k);
  return alamat ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(alamat)}` : null;
}

/** URL `<iframe>` peta: kode sematan resmi, koordinat dari tautan, atau pencarian alamat. */
export function tautanSematPeta(k: Pick<SitusKontak, "alamatJalan" | "kota" | "provinsi" | "tautanPeta">): string | null {
  if (k.tautanPeta && sematanBawaan(k.tautanPeta)) return k.tautanPeta;
  const q = (k.tautanPeta && koordinatDariTautan(k.tautanPeta)) || alamatLengkap(k);
  return q ? `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=17&output=embed` : null;
}
