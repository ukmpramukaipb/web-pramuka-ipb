import { readFile } from "node:fs/promises";
import path from "node:path";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { PanduanIsi } from "@/components/sistem/PanduanIsi";
import { Button } from "@/components/ui/button";
import { can } from "@/lib/authz/can";
import { requirePortalUser } from "@/lib/authz/session";
import { daftarIsi, uraiMarkdown } from "@/lib/services/sistem/panduan";

export const metadata: Metadata = { title: "Panduan Pengelola" };

/** Baca docs/PANDUAN-PENGELOLA.md (ikut terbawa ke server lewat pelacakan berkas Next.js). */
async function bacaPanduan(): Promise<string | null> {
  try {
    return await readFile(path.join(process.cwd(), "docs", "PANDUAN-PENGELOLA.md"), "utf8");
  } catch {
    return null;
  }
}

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  // Penolakan sudah dicatat layout Admin; di sini cukup `can` agar tidak tercatat dua kali.
  if (!can(user, "sistem.status")) return <AccessDenied what="Panduan Pengelola" />;
  const md = await bacaPanduan();
  const blok = md ? uraiMarkdown(md).filter((b) => !(b.t === "judul" && b.level === 1)) : [];
  const isi = daftarIsi(blok);
  return (
    <>
      <PageHeader
        title="Panduan Pengelola"
        description="Langkah-langkah merawat Web Pramuka IPB tanpa developer: akun yang harus dimiliki organisasi, daftar periksa bulanan, dan apa yang dilakukan saat ada masalah."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/admin/status", [{ title: "Panduan Pengelola" }])}
        actions={
          <Button asChild variant="outline">
            <Link href="/pengurus/admin/status">
              <ArrowLeft data-icon="inline-start" aria-hidden="true" />
              Kembali ke Status Sistem
            </Link>
          </Button>
        }
      />
      {md ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <nav aria-label="Daftar isi panduan" className="min-w-0 lg:sticky lg:top-20 lg:self-start">
            <h2 className="mb-2 text-sm font-semibold text-foreground">Daftar isi</h2>
            <ol className="flex flex-col gap-0.5 text-sm">
              {isi.map((x) => (
                <li key={x.id}>
                  <a href={`#${x.id}`} className="block rounded-md px-2 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                    {x.teks}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <article aria-label="Isi panduan" className="min-w-0">
            <PanduanIsi blok={blok} />
          </article>
        </div>
      ) : (
        <p className="max-w-prose text-sm text-muted-foreground">
          Berkas panduan tidak ditemukan di server ini. Buka berkas <code className="font-mono">docs/PANDUAN-PENGELOLA.md</code> di repositori GitHub organisasi.
        </p>
      )}
    </>
  );
}
