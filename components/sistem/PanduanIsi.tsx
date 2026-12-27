import { Fragment } from "react";
import type { Blok, Inline } from "@/lib/services/sistem/panduan";
import { cn } from "@/lib/utils";

function TeksInline({ isi }: { isi: readonly Inline[] }) {
  return (
    <>
      {isi.map((x, i) => {
        if (x.t === "teks") return <Fragment key={i}>{x.v}</Fragment>;
        if (x.t === "kode") return <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em] break-words text-label">{x.v}</code>;
        if (x.t === "tebal") return <strong key={i} className="font-semibold text-foreground"><TeksInline isi={x.v} /></strong>;
        const luar = /^https?:\/\//.test(x.href);
        const href = luar || x.href.startsWith("#") || x.href.startsWith("/") ? x.href : `#${x.href}`;
        return (
          <a key={i} href={href} {...(luar ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="font-medium break-words text-primary underline underline-offset-3 hover:text-primary-hover">
            <TeksInline isi={x.v} />
          </a>
        );
      })}
    </>
  );
}

const UKURAN_JUDUL = {
  1: "text-2xl font-bold text-anggrek-700",
  2: "mt-10 border-t border-border pt-6 text-xl font-bold text-anggrek-800 first:mt-0 first:border-0 first:pt-0",
  3: "mt-6 text-lg font-semibold text-foreground",
  4: "mt-4 text-base font-semibold text-foreground",
} as const;

/** Render hasil `uraiMarkdown` dengan gaya baca panjang (ukuran 15-16 px, baris 70 karakter). */
export function PanduanIsi({ blok }: { blok: readonly Blok[] }) {
  return (
    <div className="flex max-w-[72ch] flex-col gap-3 text-[15px] leading-relaxed text-pretty text-foreground">
      {blok.map((b, i) => {
        switch (b.t) {
          case "judul": {
            // Judul halaman (h1) sudah ada di PageHeader; judul Markdown mulai dari h2.
            const Tag = `h${Math.max(2, b.level)}` as "h2" | "h3" | "h4";
            return (
              <Tag key={i} id={b.id} className={cn("scroll-mt-24 text-balance", UKURAN_JUDUL[b.level])}>
                <TeksInline isi={b.isi} />
              </Tag>
            );
          }
          case "paragraf":
            return (
              <p key={i}>
                <TeksInline isi={b.isi} />
              </p>
            );
          case "daftar": {
            const Tag = b.urut ? "ol" : "ul";
            return (
              <Tag key={i} start={b.urut && b.mulai !== 1 ? b.mulai : undefined} className={cn("flex flex-col gap-1.5 pl-6", b.urut ? "list-decimal" : "list-disc")}>
                {b.butir.map((x, j) => (
                  <li key={j} className="pl-1 marker:text-muted-foreground">
                    <TeksInline isi={x} />
                  </li>
                ))}
              </Tag>
            );
          }
          case "tabel":
            return (
              <div key={i} className="overflow-x-auto rounded-lg ring-1 ring-foreground/10">
                <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
                  <thead className="bg-muted">
                    <tr>
                      {b.kepala.map((x, j) => (
                        <th key={j} scope="col" className="px-3 py-2 font-semibold text-label">
                          <TeksInline isi={x} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.baris.map((r, j) => (
                      <tr key={j} className="border-t border-border align-top">
                        {r.map((x, k) => (
                          <td key={k} className="px-3 py-2">
                            <TeksInline isi={x} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "kode":
            return (
              <pre key={i} className="overflow-x-auto rounded-lg bg-muted px-4 py-3 font-mono text-xs leading-relaxed text-label">
                <code>{b.v}</code>
              </pre>
            );
          case "kutipan":
            return (
              <div key={i} className="rounded-lg border-l-4 border-kencana-500 bg-warning-subtle px-4 py-3 text-sm text-foreground">
                <PanduanIsi blok={b.isi} />
              </div>
            );
          case "garis":
            return <hr key={i} className="my-4 border-border" />;
        }
      })}
    </div>
  );
}
