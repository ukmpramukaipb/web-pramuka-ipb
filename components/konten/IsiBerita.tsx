import { cn } from "@/lib/utils";

/**
 * Tipografi isi berita. Dipakai halaman publik, pratinjau, dan bidang tulis editor agar yang terlihat saat menulis
 * sama dengan yang terbit. Subjudul tegas, daftar bertanda anggrek, kutipan bergaris emas Kencana.
 */
export const KELAS_ISI_BERITA = cn(
  "flex flex-col gap-5 text-base leading-8 text-gudep-950 sm:text-lg sm:leading-8",
  "[&_p]:text-pretty [&_strong]:font-bold [&_em]:italic",
  "[&_h2]:mt-3 [&_h2]:text-2xl [&_h2]:leading-tight [&_h2]:font-bold [&_h2]:tracking-tight [&_h2]:text-balance sm:[&_h2]:text-[1.75rem]",
  "[&_h3]:mt-1 [&_h3]:text-xl [&_h3]:leading-snug [&_h3]:font-bold [&_h3]:tracking-tight",
  "[&_ol]:flex [&_ol]:list-decimal [&_ol]:flex-col [&_ol]:gap-2 [&_ol]:pl-7 [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2 [&_ul]:pl-7",
  "[&_li]:pl-1 [&_li]:marker:font-semibold [&_li]:marker:text-primary [&_li_ol]:mt-2 [&_li_ul]:mt-2",
  "[&_blockquote]:border-l-4 [&_blockquote]:border-kencana-500 [&_blockquote]:bg-accent-subtle [&_blockquote]:py-3 [&_blockquote]:pr-4 [&_blockquote]:pl-5 [&_blockquote]:text-label [&_blockquote_p+p]:mt-3",
  "[&_a]:font-semibold [&_a]:text-primary [&_a]:underline [&_a]:decoration-2 [&_a]:underline-offset-4 hover:[&_a]:text-primary-hover",
);

/** Isi berita yang SUDAH disaring (`isiKeHtml`/`bersihkanHtml`). Jangan kirim HTML mentah ke komponen ini. */
export function IsiBerita({ html, className }: { html: string; className?: string }) {
  return <div className={cn(KELAS_ISI_BERITA, className)} dangerouslySetInnerHTML={{ __html: html }} />;
}
