import type { Metadata } from "next";

import { JudulHalaman, Wadah } from "@/components/publik/bagian";
import { FormDaftar } from "@/components/publik/FormDaftar";
import { statusPendaftaranPublik } from "@/lib/services/anggota/pendaftaran";
import { ambilSitus } from "@/lib/services/situs";
import { formatNomorTampil, pesanWhatsApp, tautanWhatsApp } from "@/lib/services/situs/teks";
import { buatMetadata } from "@/lib/seo";

export const revalidate = 60;

export const metadata: Metadata = buatMetadata({
  judul: "Daftar Tamu Racana",
  deskripsi: "Pendaftaran calon anggota Pramuka IPB University sebagai Tamu Racana: isi formulir, terima konfirmasi lewat email, lalu tunggu jadwal pelantikan.",
  path: "/daftar",
});

const LANGKAH = [
  "Isi formulir dengan NIM IPB Anda.",
  "Terima email konfirmasi.",
  "Sekretariat menghubungi Anda untuk jadwal pelantikan Tamu Racana.",
  "Setelah dilantik, undangan aktivasi akun dikirim ke email Anda.",
] as const;

export default async function Page() {
  const [s, { identitas, kontak }] = await Promise.all([statusPendaftaranPublik(), ambilSitus()]);
  const alamatSekretariat = [kontak.alamatJalan, kontak.kota].filter(Boolean).join(", ");
  return (
    <>
      <JudulHalaman
        judul={s.dibuka ? "Daftar sebagai Tamu Racana" : "Pendaftaran sedang ditutup"}
        pengantar={
          s.dibuka
            ? "Untuk mahasiswa IPB University. Tamu Racana adalah jenjang awal dan berlangsung paling lama tiga bulan."
            : "Sekretaris membuka pendaftaran per gelombang. Saat ini formulir belum tersedia."
        }
      />
      <section aria-label={s.dibuka ? "Formulir pendaftaran" : "Informasi penutupan"}>
        <Wadah className="grid gap-12 py-12 sm:py-16 lg:grid-cols-[1.3fr_0.7fr] lg:gap-20">
          {s.dibuka ? (
            <FormDaftar />
          ) : (
            <div className="max-w-[56ch]">
              <p className="text-base leading-7 text-label">
                Kabar gelombang berikutnya kami umumkan di media sosial resmi. Bila ada pertanyaan, hubungi sekretariat lewat{" "}
                {kontak.whatsapp ? (
                  <>
                    WhatsApp{" "}
                    <a
                      href={tautanWhatsApp(kontak.whatsapp, pesanWhatsApp(identitas.namaSitus))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="nums font-semibold text-primary underline underline-offset-4 hover:text-primary-hover"
                    >
                      {formatNomorTampil(kontak.whatsapp)}
                    </a>
                    , email{" "}
                  </>
                ) : (
                  "email "
                )}
                <a href={`mailto:${s.emailSekretariat}`} className="font-semibold break-all text-primary underline underline-offset-4 hover:text-primary-hover">
                  {s.emailSekretariat}
                </a>
                {alamatSekretariat ? `${kontak.whatsapp ? "," : ""} atau datang ke ${alamatSekretariat}.` : "."}
              </p>
            </div>
          )}
          <aside>
            <h2 className="text-lg font-bold text-gudep-950">Setelah mendaftar</h2>
            <ol className="mt-4 flex flex-col">
              {LANGKAH.map((l, i) => (
                <li key={l} className="grid grid-cols-[2rem_1fr] gap-3 border-t border-border py-3 first:border-t-0 first:pt-0">
                  <span className="nums text-lg leading-6 font-bold text-kencana-700" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className="text-sm leading-6 text-label">{l}</span>
                </li>
              ))}
            </ol>
          </aside>
        </Wadah>
      </section>
    </>
  );
}
