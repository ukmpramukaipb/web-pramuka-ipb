/**
 * Membuka halaman publik (Beranda, Tentang, Kegiatan, Galeri, Kontak, Daftar) saat masih masuk akan
 * MENGAKHIRI sesi portal, sehingga kembali ke portal wajib memasukkan kata sandi lagi.
 *
 * Dijalankan oleh komponen klien `BersihkanSesiPortal` di tata letak publik, bukan middleware: Next.js
 * menghapus header prefetch sebelum middleware berjalan, sehingga middleware tidak bisa membedakan
 * prefetch `<Link>` (tanpa klik) dari kunjungan sungguhan. Komponen hanya berjalan saat halaman benar-benar
 * ditampilkan.
 *
 * Dikecualikan:
 * - `/bantuan`: pengguna yang masuk dialihkan ke pusat bantuan portalnya.
 * - `/kegiatan/pratinjau`: pratinjau berita yang belum terbit, butuh sesi editor.
 * - Tautan "Lihat di situs" dari alat pengurus (`?dari=portal`).
 */
const AWALAN_PUBLIK = ["/tentang", "/kegiatan", "/galeri", "/kontak", "/daftar"] as const;
const PENGECUALIAN = ["/kegiatan/pratinjau"] as const;

const cocok = (path: string, awalan: string) => path === awalan || path.startsWith(`${awalan}/`);

/**
 * Parameter tautan "Lihat di situs" dari alat pengurus (Pengaturan Situs, editor berita): pengurus yang
 * memeriksa hasil kerjanya di tab baru tidak ikut keluar dari portal. Hanya menahan sesi pemiliknya
 * sendiri, jadi tidak membuka akses apa pun bagi orang lain.
 */
export const PARAM_DARI_PORTAL = "dari";
export const NILAI_DARI_PORTAL = "portal";

export function lihatDariPortal(href: string): string {
  return `${href}${href.includes("?") ? "&" : "?"}${PARAM_DARI_PORTAL}=${NILAI_DARI_PORTAL}`;
}

export function halamanPublikMengakhiriSesi(pathname: string, cari?: Pick<URLSearchParams, "get">): boolean {
  if (PENGECUALIAN.some((a) => cocok(pathname, a))) return false;
  if (cari?.get(PARAM_DARI_PORTAL) === NILAI_DARI_PORTAL) return false;
  return pathname === "/" || AWALAN_PUBLIK.some((a) => cocok(pathname, a));
}

/** Cookie sesi (dibaca server): cookie Supabase Auth (`sb-<ref>-auth-token`, bisa terpecah `.0`, `.1`) dan cookie aplikasi. */
export function namaCookieSesi(nama: string): boolean {
  return /^sb-.+-auth-token(\.\d+)?$/.test(nama) || nama === "rp_aktif" || nama === "rp_demo" || nama === "rp_reset";
}

/**
 * Penanda yang bisa dibaca peramban bahwa pengguna sedang masuk (cookie sesi aplikasi bersifat httpOnly).
 * Isinya hanya "1"; tidak memberi akses apa pun.
 */
export const PENANDA_MASUK = "rp_masuk";

/** Apakah `document.cookie` menunjukkan ada sesi: penanda aplikasi atau cookie Supabase Auth. */
export function adaTandaSesiDiPeramban(cookie: string): boolean {
  return cookie
    .split(";")
    .map((c) => c.trim().split("=")[0] ?? "")
    .some((nama) => nama === PENANDA_MASUK || /^sb-.+-auth-token(\.\d+)?$/.test(nama));
}
