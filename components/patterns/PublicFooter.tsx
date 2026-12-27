import Link from "next/link";

import { Gerigi } from "@/components/publik/bagian";
import { publicCta, publicNav } from "@/lib/navigation";
import { infoKontak } from "@/lib/services/publik";
import { ambilSitus, IDENTITAS_BAWAAN } from "@/lib/services/situs";
import { formatNomorTampil, pesanWhatsApp, tautanWhatsApp } from "@/lib/services/situs/teks";

import { Lambang } from "./BrandMark";

const footerLink =
  "inline-flex min-h-11 items-center rounded-sm text-sm text-anggrek-100 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-anggrek-200 focus-visible:outline-none";

/** Footer Portal Publik di atas anggrek-900; teks, alamat, dan kontak mengikuti Pengaturan Situs. */
export async function PublicFooter() {
  const year = new Date().getFullYear();
  const [kontak, situs] = await Promise.all([infoKontak(), ambilSitus()]);
  const { identitas, footer, kontak: k } = situs;
  const sosial = [
    { nama: "Instagram", href: kontak.instagram },
    { nama: "YouTube", href: kontak.youtube },
    { nama: "TikTok", href: kontak.tiktok },
    { nama: "Facebook", href: kontak.facebook },
  ].filter((s) => s.href);
  const alamat = [k.alamatJalan, k.kota].filter(Boolean).join(", ");
  const pemilik = identitas.namaSitus === IDENTITAS_BAWAAN.namaSitus ? "Pramuka IPB University" : identitas.namaSitus;
  return (
    <footer id="kaki-halaman" className="bg-hero text-white">
      <Gerigi />
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="flex min-w-0 flex-col gap-3">
          <span className="flex min-w-0 items-center gap-2.5">
            <Lambang className="size-10" />
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-sm font-bold tracking-tight text-white">{identitas.namaSitus}</span>
              {identitas.tagline ? <span className="truncate text-xs font-medium text-anggrek-200">{identitas.tagline}</span> : null}
            </span>
          </span>
          <p className="max-w-[44ch] text-sm leading-6 whitespace-pre-line text-anggrek-100">{footer.teks}</p>
          {alamat ? <p className="text-sm break-words text-anggrek-100">{alamat}</p> : null}
        </div>
        <nav aria-label="Tautan footer">
          <p className="mb-2 text-sm font-semibold text-kencana-300">Jelajahi</p>
          <ul className="flex flex-col">
            {publicNav.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={footerLink}>
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0">
          <p className="mb-2 text-sm font-semibold text-kencana-300">Hubungi kami</p>
          <ul className="flex flex-col">
            {k.whatsapp ? (
              <li>
                <a href={tautanWhatsApp(k.whatsapp, pesanWhatsApp(identitas.namaSitus))} target="_blank" rel="noopener noreferrer" className={`${footerLink} nums`}>
                  WhatsApp {formatNomorTampil(k.whatsapp)}
                  <span className="sr-only"> (buka di tab baru)</span>
                </a>
              </li>
            ) : null}
            <li>
              <a href={`mailto:${kontak.emailPublik}`} className={`${footerLink} break-all`}>
                {kontak.emailPublik}
              </a>
            </li>
            {sosial.map((s) => (
              <li key={s.nama}>
                <a href={s.href} target="_blank" rel="noopener noreferrer" className={footerLink}>
                  {s.nama}
                  <span className="sr-only"> (buka di tab baru)</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-kencana-300">Bergabung</p>
          <ul className="flex flex-col">
            <li>
              <Link href={publicCta.daftar.href} className={footerLink}>
                {publicCta.daftar.title}
              </Link>
            </li>
            <li>
              <Link href={publicCta.masuk.href} className={footerLink}>
                Masuk ke portal
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="nums mx-auto max-w-[1200px] px-4 py-4 text-xs text-anggrek-200 sm:px-6">
          © {year} {pemilik}. Seluruh hak dilindungi.
        </p>
      </div>
    </footer>
  );
}
