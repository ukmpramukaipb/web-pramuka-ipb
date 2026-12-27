import { NextResponse } from "next/server";
import { can } from "@/lib/authz/can";
import { getSessionUser } from "@/lib/authz/session";
import { bukaGambarKonten } from "@/lib/services/konten";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** `<idFoto>[-kecil][.<ext>]`; ekstensi hanya dipakai untuk unggahan yang belum tersimpan di konten. */
const FOTO = /^([A-Za-z0-9_-]{1,64}?)(-kecil)?(?:\.(webp|jpg|png))?$/;

/**
 * Isi satu URL tidak pernah berubah (setiap unggahan mendapat ID baru), jadi peramban boleh menyimpannya setahun.
 * CDN Vercel menyimpan 1 hari: foto yang dihapus atau konten yang ditarik hilang dari situs paling lama sehari
 * kemudian, dan Supabase hanya dipanggil sekali per foto per hari per wilayah CDN.
 */
const CACHE_PUBLIK = "public, max-age=31536000, s-maxage=86400, immutable";
const TIDAK_ADA = () => NextResponse.json({ error: "Gambar tidak ditemukan." }, { status: 404, headers: { "Cache-Control": "no-store" } });

/** `GET /api/konten/gambar/<kontenId>/<idFoto>[-kecil]`: foto berita/galeri (versi kecil untuk kisi dan kartu). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; foto: string }> }) {
  const { id, foto } = await params;
  const m = FOTO.exec(foto);
  if (!UUID.test(id) || !m?.[1]) return TIDAK_ADA();
  try {
    // Sesi hanya diperiksa bila konten belum tampil publik (pratinjau pengurus).
    const staf = async () => can(await getSessionUser(), "konten.kelola");
    const hasil = await bukaGambarKonten(id, m[1], { kecil: Boolean(m[2]), ekstensi: m[3] ?? null, staf });
    if (!hasil) return TIDAK_ADA();
    const cache = hasil.publik ? CACHE_PUBLIK : "private, no-store";
    // Foto lama (sebelum CMS baru, bisa > 4,5 MB) dialihkan ke URL bertanda tangan berumur 1 jam. Pengalihan ikut
    // di-cache CDN dan peramban 10 menit (total < 1 jam) agar tidak ada URL bertanda tangan baru di setiap kunjungan.
    if (hasil.isi.jenis === "alihkan") return NextResponse.redirect(hasil.isi.url, { status: 302, headers: { "Cache-Control": hasil.publik ? "public, max-age=600, s-maxage=600" : "private, no-store" } });
    return new NextResponse(hasil.isi.bytes as BodyInit, {
      headers: { "Content-Type": hasil.isi.mime, "Content-Length": String(hasil.isi.bytes.byteLength), "Cache-Control": cache, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
    });
  } catch (error) {
    console.error("[konten] gambar gagal", error);
    return NextResponse.json({ error: "Gambar gagal dibuka." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
