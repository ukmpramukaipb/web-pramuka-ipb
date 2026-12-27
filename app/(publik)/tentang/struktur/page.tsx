import type { Metadata } from "next";

import { JudulHalaman, Wadah } from "@/components/publik/bagian";
import { type OrangPublik, strukturPublik } from "@/lib/services/publik";
import { ambilSitus } from "@/lib/services/situs";
import { buatMetadata } from "@/lib/seo";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { identitas } = await ambilSitus();
  return buatMetadata({
    judul: "Struktur Organisasi",
    deskripsi: `Susunan pengurus ${identitas.namaSitus} University pada periode berjalan: Pembina Gugusdepan, Dewan Racana, dan kepala bidang.`,
    path: "/tentang/struktur",
    namaSitus: identitas.namaSitus,
  });
}

function inisial(nama: string): string {
  return nama
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((k) => k[0]!.toUpperCase())
    .join("");
}

function Orang({ o }: { o: OrangPublik }) {
  return (
    <li className="flex items-center gap-3 border-t border-border py-3">
      <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-subtle text-sm font-bold text-anggrek-800">
        {inisial(o.nama)}
      </span>
      <div className="min-w-0">
        <p className="truncate text-base font-semibold text-gudep-950">{o.nama}</p>
        <p className="text-sm text-label">{o.jabatan}</p>
      </div>
    </li>
  );
}

function Kosong({ children }: { children: React.ReactNode }) {
  return <li className="border-t border-border py-4 text-sm text-muted-foreground">{children}</li>;
}

export default async function Page() {
  const [s, { tentang }] = await Promise.all([strukturPublik(), ambilSitus()]);
  return (
    <>
      <JudulHalaman
        judul="Struktur organisasi"
        pengantar={s.periode ? `Pengurus periode ${s.periode}. Daftar ini mengikuti data peran kepengurusan dan berubah otomatis saat periode berganti.` : "Belum ada periode kepengurusan yang aktif."}
      />

      <section aria-labelledby="judul-inti">
        <Wadah className="grid gap-8 py-12 sm:py-16 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <div>
            <h2 id="judul-inti" className="text-2xl font-bold tracking-tight text-gudep-950 sm:text-3xl">
              Pembina dan Dewan Racana
            </h2>
            {tentang.keteranganStruktur ? <p className="mt-3 max-w-[40ch] text-sm leading-6 whitespace-pre-line text-label">{tentang.keteranganStruktur}</p> : null}
          </div>
          <ul className="grid gap-x-10 sm:grid-cols-2">
            {s.pembina.map((o) => (
              <Orang key={`${o.jabatan}-${o.nama}`} o={o} />
            ))}
            {s.inti.map((o) => (
              <Orang key={`${o.jabatan}-${o.nama}`} o={o} />
            ))}
            {s.pembina.length + s.inti.length === 0 ? <Kosong>Data pengurus inti belum tersedia.</Kosong> : null}
          </ul>
        </Wadah>
      </section>

      <section aria-labelledby="judul-bidang" className="bg-surface">
        <Wadah className="grid gap-8 py-12 sm:py-16 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <h2 id="judul-bidang" className="text-2xl font-bold tracking-tight text-gudep-950 sm:text-3xl">
            Bidang
          </h2>
          <ul className="flex flex-col">
            {s.bidang.map((b) => (
              <li key={b.nama} className="border-t border-border py-4 first:border-t-0 first:pt-0">
                <h3 className="text-base font-bold text-gudep-950">{b.nama}</h3>
                <ul className="mt-1">
                  {b.kepala.length > 0 ? b.kepala.map((o) => <Orang key={o.nama} o={{ ...o, jabatan: "Kepala Bidang" }} />) : <Kosong>Kepala bidang belum ditetapkan.</Kosong>}
                </ul>
              </li>
            ))}
            {s.bidang.length === 0 ? <Kosong>Data bidang belum tersedia.</Kosong> : null}
          </ul>
        </Wadah>
      </section>
    </>
  );
}
