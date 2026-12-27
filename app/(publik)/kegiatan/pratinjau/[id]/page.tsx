import { Eye, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArtikelBerita } from "@/components/konten/ArtikelBerita";
import { JudulHalaman, Wadah } from "@/components/publik/bagian";
import { AlbumGaleri } from "@/components/publik/kartu";
import { can } from "@/lib/authz/can";
import { getSessionUser } from "@/lib/authz/session";
import { getPratinjauKonten } from "@/lib/services/konten";
import { TidakDitemukanError } from "@/lib/services/errors";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Pratinjau", robots: { index: false, follow: false, googleBot: { index: false, follow: false } } };

const WAKTU = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

type Props = { params: Promise<{ id: string }> };

/**
 * Pratinjau konten apa pun statusnya, dengan tampilan persis halaman publik. Hanya untuk pengelola konten; pengunjung
 * lain mendapat 404 sehingga draf dan berita terjadwal tidak bocor.
 */
export default async function Page({ params }: Props) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!can(user, "konten.kelola") || !user) notFound();
  const p = await getPratinjauKonten(user, id).catch((e: unknown) => {
    if (e instanceof TidakDitemukanError) notFound();
    throw e;
  });
  const keadaan =
    p.status === "draf"
      ? "Ini masih draf. Pengunjung belum bisa melihatnya."
      : p.status === "terjadwal"
        ? `Dijadwalkan tampil mulai ${WAKTU.format(new Date(p.berita.terbitPada))} WIB. Sampai saat itu pengunjung belum bisa melihatnya.`
        : "Sudah tampil di situs. Begini tampilannya bagi pengunjung.";
  const catatan = (
    <div role="status" className="mb-6 flex flex-col gap-3 rounded-xl bg-warning-subtle p-4 text-sm leading-6 text-warning-text ring-1 ring-kencana-300 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2">
        <Eye className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          <strong className="font-semibold">Pratinjau.</strong> {keadaan}
        </span>
      </p>
      <Link
        href={`/pengurus/huminfo/konten/${id}`}
        className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-surface px-4 font-semibold text-primary ring-1 ring-foreground/15 hover:bg-primary-subtle focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <Pencil className="size-4" aria-hidden="true" />
        Kembali ke editor
      </Link>
    </div>
  );
  if (p.jenis === "berita") return <ArtikelBerita data={p.berita} kembali={false} catatan={catatan} />;
  return (
    <>
      <JudulHalaman judul="Galeri kegiatan">
        <div className="mt-6">{catatan}</div>
      </JudulHalaman>
      <Wadah className="py-12 sm:py-16">
        <AlbumGaleri album={p.galeri} />
      </Wadah>
    </>
  );
}
