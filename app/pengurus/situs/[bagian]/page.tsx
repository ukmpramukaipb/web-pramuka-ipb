import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { FormBeranda, FormFooter, FormIdentitas, FormKontak, FormLambang, FormSejarah, FormSeo, FormTentang, FormVisiMisi } from "@/components/situs/formulir";
import { NavBagianSitus } from "@/components/situs/NavBagianSitus";
import { Badge } from "@/components/ui/badge";
import { requirePortalUser } from "@/lib/authz/session";
import { siteUrl } from "@/lib/env";
import { fmtWaktu } from "@/lib/format";
import { bagianDariSlug, DAFTAR_BAGIAN, type DataPengaturanSitus, type InfoBagian, type Jejak, muatPengaturanSitus } from "@/lib/services/situs";

type Props = { params: Promise<{ bagian: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const info = bagianDariSlug((await params).bagian);
  return { title: info ? `${info.judul} · Pengaturan Situs` : "Pengaturan Situs" };
}

/** Bagian yang teks bawaannya berupa contoh (kotak "Contoh isi" tampil bagi pengurus sampai disimpan). */
const BAGIAN_CONTOH = new Set(["sejarah", "visiMisi", "lambang"]);

function StatusSimpan({ info, jejak }: { info: InfoBagian; jejak: Jejak }) {
  if (!jejak.diubahPada) {
    return (
      <p className="flex flex-wrap items-center gap-2 text-sm text-label">
        <Badge variant="warning">Teks bawaan</Badge>
        {BAGIAN_CONTOH.has(info.kunci)
          ? "Bagian ini masih memakai teks contoh. Setelah disimpan, kotak Contoh isi di situs hilang."
          : "Bagian ini belum pernah diubah pengurus."}
      </p>
    );
  }
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-label">
      <Badge variant="success">Sudah diubah</Badge>
      <span className="nums">
        Terakhir disimpan {fmtWaktu(jejak.diubahPada)}
        {jejak.diubahOleh ? ` oleh ${jejak.diubahOleh}` : ""}.
      </span>
    </p>
  );
}

function Formulir({ info, data }: { info: InfoBagian; data: DataPengaturanSitus }) {
  const s = data.situs;
  switch (info.kunci) {
    case "identitas":
      return <FormIdentitas nilai={s.identitas} />;
    case "beranda":
      return <FormBeranda nilai={s.beranda} />;
    case "tentang":
      return <FormTentang nilai={s.tentang} identitas={s.identitas} />;
    case "sejarah":
      return <FormSejarah nilai={s.sejarah} />;
    case "visiMisi":
      return <FormVisiMisi nilai={s.visiMisi} />;
    case "lambang":
      return <FormLambang nilai={s.lambang} />;
    case "kontak":
      return <FormKontak nilai={s.kontak} mediaSosial={data.mediaSosial} />;
    case "footer":
      return <FormFooter nilai={s.footer} />;
    case "seo":
      return <FormSeo nilai={s.seo} judulSitus={`${s.identitas.namaSitus}: racana mahasiswa IPB University`} host={new URL(siteUrl()).host} />;
  }
}

export default async function Page({ params }: Props) {
  const info = bagianDariSlug((await params).bagian);
  if (!info) notFound();
  const user = await requirePortalUser("pengurus");
  const data = await muatPengaturanSitus(user);
  const belumDiubah = DAFTAR_BAGIAN.filter((b) => data.situs[b.kunci].diubahPada === null).map((b) => b.kunci);

  return (
    <>
      <Link
        href="/pengurus/situs"
        className="mb-3 inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-medium text-primary hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:hidden"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        Semua bagian
      </Link>
      <PageHeader title={info.judul} description={info.keterangan} breadcrumbs={crumbsFor("pengurus", "/pengurus/situs", [{ title: info.judul }])} />
      <div className="grid gap-8 lg:grid-cols-[13rem_minmax(0,1fr)] xl:gap-12">
        <aside className="hidden lg:block">
          <NavBagianSitus belumDiubah={belumDiubah} />
        </aside>
        <div className="flex max-w-3xl min-w-0 flex-col gap-5">
          <StatusSimpan info={info} jejak={data.situs[info.kunci]} />
          <Formulir info={info} data={data} />
        </div>
      </div>
    </>
  );
}
