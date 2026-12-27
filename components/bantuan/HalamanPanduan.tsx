import { ArrowLeft, ArrowRight, Lightbulb } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";

import { PageHeader } from "@/components/patterns/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { daftarSiapa, labelSiapa, panduanBySlug, pecahTebal, type Panduan } from "@/lib/bantuan";
import { dasarBantuan, type PortalBantuan } from "@/lib/bantuan/rute";
import { portals } from "@/lib/navigation";
import { bolehBuka, type PenggunaMenu } from "@/lib/navigation-akses";

import { TautanBesar } from "./TautanBesar";

/** Teks dengan nama tombol/menu dicetak tebal (penanda `**`). */
function Bertanda({ teks }: { teks: string }) {
  return (
    <>
      {pecahTebal(teks).map((b, i) =>
        b.tebal ? (
          <strong key={i} className="font-semibold text-foreground">
            {b.teks}
          </strong>
        ) : (
          <Fragment key={i}>{b.teks}</Fragment>
        )
      )}
    </>
  );
}

interface HalamanPanduanProps {
  panduan: Panduan;
  portal: PortalBantuan | null;
  user: PenggunaMenu | null;
}

/** Satu panduan: siapa yang bisa, tombol mulai, langkah bernomor, tips, tanya jawab, dan panduan terkait. */
export function HalamanPanduan({ panduan: p, portal, user }: HalamanPanduanProps) {
  const dasar = dasarBantuan(portal);
  // Tombol mulai hanya bila halaman tujuannya bisa dibuka pengguna ini (tanpa sesi: hanya halaman non-portal).
  const mulai = p.mulai && (user ? bolehBuka(user, p.mulai.href) : !/^\/(anggota|pengurus|pembina)(\/|$)/.test(p.mulai.href)) ? p.mulai : null;
  const lanjutan = p.lanjutan && user && bolehBuka(user, p.lanjutan.href) ? p.lanjutan : null;
  const terkait = (p.terkait ?? []).map(panduanBySlug).filter((x): x is Panduan => Boolean(x));
  const crumbs = [
    ...(portal ? [{ title: portals[portal].title, href: portals[portal].basePath }] : []),
    { title: "Bantuan", href: dasar },
    { title: p.judul },
  ];

  return (
    <article className="flex max-w-3xl flex-col gap-8">
      <PageHeader
        title={p.judul}
        description={p.ringkasan}
        breadcrumbs={crumbs}
        help={false}
        className="mb-0"
        actions={
          mulai ? (
            <Button asChild>
              <Link href={mulai.href}>
                {mulai.label}
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          ) : null
        }
      />

      <section aria-labelledby="judul-siapa" className="flex flex-col gap-2">
        <h2 id="judul-siapa" className="text-sm font-semibold text-label">
          Siapa yang bisa
        </h2>
        <ul className="flex flex-wrap gap-1.5" aria-label={labelSiapa(p)}>
          {daftarSiapa(p).map((s) => (
            <li key={s}>
              <Badge variant="neutral">{s}</Badge>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="judul-langkah" className="flex flex-col gap-4">
        <h2 id="judul-langkah" className="text-xl font-semibold text-foreground">
          Langkah-langkah
        </h2>
        <ol role="list" className="flex flex-col">
          {p.langkah.map((l, i) => (
            <li key={i} className="group/langkah relative flex gap-4 pb-6 last:pb-0">
              {/* Garis jejak putus-putus antar langkah, seperti tanda jejak di medan kemah. */}
              <span aria-hidden="true" className="absolute top-10 bottom-1 left-[17px] border-l-2 border-dashed border-kencana-300 group-last/langkah:hidden" />
              <span className="nums flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-base font-bold text-accent-foreground">
                <span className="sr-only">Langkah </span>
                {i + 1}
              </span>
              <div className="flex min-w-0 flex-col gap-1 pt-1.5">
                <p className="text-base text-pretty text-foreground">
                  <Bertanda teks={l.teks} />
                </p>
                {l.catatan ? (
                  <p className="text-sm text-pretty text-muted-foreground">
                    <Bertanda teks={l.catatan} />
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </section>

      {p.tips?.length ? (
        <section aria-labelledby="judul-tips" className="flex flex-col gap-3 rounded-card bg-primary-subtle p-5">
          <h2 id="judul-tips" className="flex items-center gap-2 text-base font-semibold text-foreground">
            <Lightbulb className="size-5 text-primary" aria-hidden="true" />
            Perlu diketahui
          </h2>
          <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-pretty text-foreground marker:text-primary">
            {p.tips.map((t, i) => (
              <li key={i}>
                <Bertanda teks={t} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {lanjutan ? (
        <section aria-labelledby="judul-lanjutan" className="flex flex-col gap-3">
          <h2 id="judul-lanjutan" className="text-base font-semibold text-foreground">
            Bacaan lanjutan
          </h2>
          <TautanBesar href={lanjutan.href} judul={lanjutan.label} keterangan={lanjutan.keterangan} />
        </section>
      ) : null}

      {p.tanyaJawab?.length ? (
        <section aria-labelledby="judul-tanya" className="flex flex-col gap-3">
          <h2 id="judul-tanya" className="text-xl font-semibold text-foreground">
            Masalah yang sering terjadi
          </h2>
          <div className="flex flex-col divide-y divide-border overflow-hidden rounded-card border border-border bg-card">
            {p.tanyaJawab.map((t) => (
              <details key={t.tanya} className="group/tanya">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-base font-semibold text-foreground select-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
                  {t.tanya}
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open/tanya:rotate-90" aria-hidden="true" />
                </summary>
                <p className="px-4 pb-4 text-sm text-pretty text-foreground">
                  <Bertanda teks={t.jawab} />
                </p>
              </details>
            ))}
          </div>
        </section>
      ) : null}

      {terkait.length ? (
        <nav aria-labelledby="judul-terkait" className="flex flex-col gap-3">
          <h2 id="judul-terkait" className="text-base font-semibold text-foreground">
            Panduan terkait
          </h2>
          <ul className="flex flex-col gap-1">
            {terkait.map((t) => (
              <li key={t.slug}>
                <Link href={`${dasar}/${t.slug}`} className="inline-flex min-h-11 items-center gap-2 rounded text-base font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                  {t.judul}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      <Button asChild variant="outline" className="self-start">
        <Link href={dasar}>
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          Semua panduan
        </Link>
      </Button>
    </article>
  );
}
