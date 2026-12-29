import { ChevronRight, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { IKON_BAGIAN } from "@/components/situs/ikon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { lihatDariPortal } from "@/lib/auth/sesi-publik";
import { can } from "@/lib/authz/can";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtWaktu } from "@/lib/format";
import { DAFTAR_BAGIAN, muatPengaturanSitus } from "@/lib/services/situs";

export const metadata: Metadata = { title: "Pengaturan Situs" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const { situs } = await muatPengaturanSitus(user);
  const belum = DAFTAR_BAGIAN.filter((b) => situs[b.kunci].diubahPada === null);

  return (
    <>
      <PageHeader
        title="Pengaturan Situs"
        description="Ubah teks dan kontak yang tampil di situs publik. Pilih satu bagian, ubah isinya, lalu tekan Simpan. Perubahan langsung tampil di situs."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/situs")}
        actions={
          <Button asChild variant="outline">
            <a href={lihatDariPortal("/")} target="_blank" rel="noopener noreferrer">
              <ExternalLink data-icon="inline-start" aria-hidden="true" />
              Buka situs
              <span className="sr-only"> (tab baru)</span>
            </a>
          </Button>
        }
      />
      <div className="flex max-w-3xl flex-col gap-4">
        <p className="text-sm text-label">
          {belum.length === 0
            ? "Semua bagian sudah pernah diubah pengurus."
            : `${belum.length} dari ${DAFTAR_BAGIAN.length} bagian masih memakai teks bawaan.`}
        </p>
        <ul className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
          {DAFTAR_BAGIAN.map((b) => {
            const Ikon = IKON_BAGIAN[b.kunci];
            const j = situs[b.kunci];
            return (
              <li key={b.slug} className="border-t border-border first:border-t-0">
                <Link
                  href={`/pengurus/situs/${b.slug}`}
                  className="group/bagian flex items-center gap-4 px-4 py-4 transition-colors hover:bg-primary-subtle focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset sm:px-5"
                >
                  <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-primary">
                    <Ikon className="size-5" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-base font-semibold text-foreground group-hover/bagian:text-primary-hover">{b.judul}</span>
                    <span className="text-sm leading-5 text-muted-foreground">{b.keterangan}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {j.diubahPada ? (
                        <>
                          <Badge variant="success">Sudah diubah</Badge>
                          <span className="nums">
                            {fmtWaktu(j.diubahPada)}
                            {j.diubahOleh ? ` oleh ${j.diubahOleh}` : ""}
                          </span>
                        </>
                      ) : (
                        <Badge variant="warning">Teks bawaan</Badge>
                      )}
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground transition-transform group-hover/bagian:translate-x-0.5" />
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="text-sm text-muted-foreground">
          {can(user, "konten.kelola") ? (
            <>
              Berita dan galeri dikelola di{" "}
              <Link href="/pengurus/huminfo/konten" className="font-medium text-primary underline underline-offset-4">
                Konten Publik
              </Link>
              .{" "}
            </>
          ) : (
            "Berita dan galeri dikelola Bidang Huminfo di menu Konten Publik. "
          )}
          Daftar pengurus di halaman Struktur terisi otomatis dari data peran.
        </p>
      </div>
    </>
  );
}
