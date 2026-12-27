"use client";

/**
 * Formulir per bagian Pengaturan Situs. Setiap formulir = kartu-kartu berisi isian berlabel, petunjuk
 * singkat, dan penghitung karakter, dibungkus `FormBagian` (simpan, lihat di situs, kembalikan).
 */
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useContext, useMemo, useState } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import type { MediaSosial } from "@/lib/services/organisasi/types";
import { formatNomorTampil, normalisasiTautanPeta, normalisasiWhatsApp, tautanSematPeta, tautanWhatsApp } from "@/lib/services/situs/teks";
import {
  BATAS,
  type BagianSitus,
  infoBagian,
  type Jejak,
  type SitusBeranda,
  type SitusFooter,
  type SitusIdentitas,
  type SitusKontak,
  type SitusLambang,
  type SitusSejarah,
  type SitusSeo,
  type SitusTentang,
  type SitusVisiMisi,
} from "@/lib/services/situs/types";

import { FormBagian } from "./FormBagian";
import { IsianDaftar, IsianTeks, PerubahanContext } from "./isian";
import { PratinjauTautan } from "./PratinjauTautan";

function Kelompok({ judul, keterangan, children }: { judul: string; keterangan?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="[--card-spacing:--spacing(4)] sm:[--card-spacing:--spacing(6)]">
      <CardHeader>
        <CardTitle>
          <h2 className="text-base font-semibold">{judul}</h2>
        </CardTitle>
        {keterangan ? <CardDescription>{keterangan}</CardDescription> : null}
      </CardHeader>
      <CardContent>
        <FieldGroup className="gap-6">{children}</FieldGroup>
      </CardContent>
    </Card>
  );
}

interface Dasar<T> {
  nilai: T & Jejak;
}

function Bungkus({ kunci, nilai, catatanKembalikan, children }: { kunci: BagianSitus; nilai: Jejak; catatanKembalikan?: string; children: (g: Record<string, string>, at?: number) => React.ReactNode }) {
  const info = infoBagian(kunci);
  return (
    <FormBagian kunci={kunci} judul={info.judul} lihat={info.lihat} versi={nilai.diubahPada ?? ""} bawaan={nilai.diubahPada === null} catatanKembalikan={catatanKembalikan}>
      {children}
    </FormBagian>
  );
}

/* ---------------- Identitas ---------------- */

export function FormIdentitas({ nilai }: Dasar<SitusIdentitas>) {
  return (
    <Bungkus kunci="identitas" nilai={nilai}>
      {(g) => (
        <>
          <Kelompok judul="Nama" keterangan="Tampil di kepala halaman, kaki halaman, judul tab peramban, dan saat tautan dibagikan.">
            <IsianTeks name="namaSitus" label="Nama situs" wajib maks={BATAS.namaSitus} nilaiAwal={nilai.namaSitus} galat={g.namaSitus} hint="Nama singkat organisasi, mis. Pramuka IPB." />
            <IsianTeks name="tagline" label="Keterangan di bawah nama" wajib maks={BATAS.tagline} nilaiAwal={nilai.tagline} galat={g.tagline} hint="Satu baris pendek di bawah nama, mis. UKM Pramuka IPB University." />
          </Kelompok>
          <Kelompok judul="Racana dan Gugusdepan" keterangan="Dipakai di Beranda, Tentang Kami, Lambang, Kontak, dan kaki halaman. Cukup diubah di sini.">
            <IsianTeks name="racanaPutra" label="Nama racana putra" wajib maks={BATAS.racana} nilaiAwal={nilai.racanaPutra} galat={g.racanaPutra} />
            <IsianTeks name="racanaPutri" label="Nama racana putri" wajib maks={BATAS.racana} nilaiAwal={nilai.racanaPutri} galat={g.racanaPutri} />
            <IsianTeks
              name="gugusdepan"
              label="Nomor Gugusdepan"
              wajib
              maks={BATAS.gugusdepan}
              nilaiAwal={nilai.gugusdepan}
              galat={g.gugusdepan}
              hint="Tulis lengkap dengan wilayahnya, mis. Kabupaten Bogor 30.091–30.092."
            />
          </Kelompok>
        </>
      )}
    </Bungkus>
  );
}

/* ---------------- Beranda ---------------- */

const JENJANG = [
  { awalan: "tamu", nama: "Tamu Racana", lama: "Lama masa" },
  { awalan: "calon", nama: "Calon Pandega", lama: "Lama masa" },
  { awalan: "pandega", nama: "Pandega", lama: "Kapan dicapai" },
] as const;

export function FormBeranda({ nilai }: Dasar<SitusBeranda>) {
  return (
    <Bungkus kunci="beranda" nilai={nilai}>
      {(g) => (
        <>
          <Kelompok judul="Bagian paling atas" keterangan="Yang pertama dilihat pengunjung saat membuka situs.">
            <IsianTeks name="judulHero" label="Judul besar" wajib maks={BATAS.judulHero} nilaiAwal={nilai.judulHero} galat={g.judulHero} hint="Satu kalimat pendek tentang racana." />
            <IsianTeks name="paragrafHero" label="Paragraf pembuka" wajib panjang paragraf maks={BATAS.paragrafHero} nilaiAwal={nilai.paragrafHero} galat={g.paragrafHero} hint="Tampil di bawah judul besar." />
            <IsianTeks
              name="tombolAjakan"
              label="Tulisan tombol kuning"
              wajib
              maks={BATAS.tombolAjakan}
              nilaiAwal={nilai.tombolAjakan}
              galat={g.tombolAjakan}
              hint="Tombol ini membuka formulir pendaftaran. Pakai kata kerja, mis. Daftar Tamu Racana."
            />
          </Kelompok>
          <Kelompok judul="Ajakan bergabung" keterangan="Kotak ungu di bagian bawah Beranda. Teks yang tampil mengikuti status pendaftaran.">
            <IsianTeks name="judulAjakan" label="Judul ajakan" wajib maks={BATAS.judulAjakan} nilaiAwal={nilai.judulAjakan} galat={g.judulAjakan} />
            <IsianTeks name="ajakanDibuka" label="Teks saat pendaftaran dibuka" wajib panjang paragraf maks={BATAS.ajakan} nilaiAwal={nilai.ajakanDibuka} galat={g.ajakanDibuka} />
            <IsianTeks
              name="ajakanDitutup"
              label="Teks saat pendaftaran ditutup"
              wajib
              panjang
              paragraf
              maks={BATAS.ajakan}
              nilaiAwal={nilai.ajakanDitutup}
              galat={g.ajakanDitutup}
            />
          </Kelompok>
          <Kelompok judul="Tiga jenjang" keterangan="Nama jenjang tetap. Ubah lama masa dan penjelasannya.">
            {JENJANG.map((j) => {
              const kLama = `${j.awalan}Lama` as const;
              const kIsi = `${j.awalan}Isi` as const;
              return (
                <fieldset key={j.awalan} className="flex flex-col gap-4 border-t border-border pt-5 first:border-t-0 first:pt-0">
                  <legend className="mb-3 text-sm font-semibold text-foreground">{j.nama}</legend>
                  <IsianTeks name={kLama} label={j.lama} wajib maks={BATAS.jenjangLama} nilaiAwal={nilai[kLama]} galat={g[kLama]} />
                  <IsianTeks name={kIsi} label="Penjelasan" wajib panjang baris={2} maks={BATAS.jenjangIsi} nilaiAwal={nilai[kIsi]} galat={g[kIsi]} />
                </fieldset>
              );
            })}
          </Kelompok>
        </>
      )}
    </Bungkus>
  );
}

/* ---------------- Tentang Kami ---------------- */

export function FormTentang({ nilai, identitas }: Dasar<SitusTentang> & { identitas: SitusIdentitas }) {
  return (
    <Bungkus kunci="tentang" nilai={nilai}>
      {(g) => (
        <>
          <Kelompok judul="Halaman Tentang Kami">
            <IsianTeks name="judul" label="Judul halaman" wajib maks={BATAS.judulHalaman} nilaiAwal={nilai.judul} galat={g.judul} />
            <IsianTeks name="ringkasan" label="Ringkasan" wajib panjang paragraf maks={BATAS.ringkasan} nilaiAwal={nilai.ringkasan} galat={g.ringkasan} hint="Penjelasan singkat tentang organisasi, tampil di bawah judul." />
          </Kelompok>
          <Kelompok judul="Arti nama racana" keterangan="Tampil di Tentang Kami dan halaman Lambang. Nama racana diubah di bagian Identitas.">
            <IsianTeks name="artiPutra" label={`Arti nama ${identitas.racanaPutra}`} wajib maks={BATAS.arti} nilaiAwal={nilai.artiPutra} galat={g.artiPutra} hint="Mis. Matahari, air, dan emas." />
            <IsianTeks name="artiPutri" label={`Arti nama ${identitas.racanaPutri}`} wajib maks={BATAS.arti} nilaiAwal={nilai.artiPutri} galat={g.artiPutri} hint="Mis. Akhlak, bunga, dan bulan." />
          </Kelompok>
          <Kelompok judul="Halaman Struktur Organisasi" keterangan="Daftar pengurus di halaman itu terisi otomatis dari data peran. Di sini hanya keterangan pendampingnya.">
            <IsianTeks
              name="keteranganStruktur"
              label="Keterangan di samping daftar pengurus"
              panjang
              baris={3}
              maks={BATAS.keteranganStruktur}
              nilaiAwal={nilai.keteranganStruktur}
              galat={g.keteranganStruktur}
              hint="Boleh dikosongkan."
            />
          </Kelompok>
        </>
      )}
    </Bungkus>
  );
}

/* ---------------- Sejarah ---------------- */

export function FormSejarah({ nilai }: Dasar<SitusSejarah>) {
  const awal = useMemo(() => nilai.tonggak.map((t) => ({ ...t })), [nilai.tonggak]);
  return (
    <Bungkus kunci="sejarah" nilai={nilai}>
      {(g, at) => (
        <>
          <Kelompok judul="Pengantar">
            <IsianTeks name="pengantar" label="Kalimat pembuka halaman" panjang baris={2} maks={BATAS.pengantar} nilaiAwal={nilai.pengantar} galat={g.pengantar} hint="Tampil di bawah judul halaman Sejarah. Boleh dikosongkan." />
          </Kelompok>
          <Card className="[--card-spacing:--spacing(4)] sm:[--card-spacing:--spacing(6)]">
            <CardContent>
              <IsianDaftar
                nama="tonggak"
                judul="Tonggak sejarah"
                keterangan="Tampil berurutan dari atas ke bawah; pakai tombol panah untuk mengubah urutan. Tahun boleh berupa rentang, mis. 2025/2026. Untuk paragraf baru di keterangan, tekan Enter dua kali."
                namaButir="Tonggak"
                labelTambah="Tambah tonggak"
                kosong="Belum ada tonggak. Tekan Tambah tonggak untuk menulis yang pertama."
                maks={BATAS.jumlahTonggak}
                awal={awal}
                galat={g}
                galatKe={at}
                kolom={[
                  { kunci: "tahun", label: "Tahun", maks: BATAS.tahun, wajib: true, lebar: "sempit" },
                  { kunci: "judul", label: "Peristiwa", maks: BATAS.judulTonggak, wajib: true, lebar: "sisa" },
                  { kunci: "keterangan", label: "Keterangan (opsional)", maks: BATAS.keteranganTonggak, panjang: true },
                ]}
              />
            </CardContent>
          </Card>
          <Kelompok judul="Kisah racana" keterangan="Opsional. Tampil di bawah daftar tonggak.">
            <IsianTeks
              name="kisah"
              label="Kisah lengkap"
              panjang
              paragraf
              baris={8}
              maks={BATAS.kisah}
              nilaiAwal={nilai.kisah}
              galat={g.kisah}
              hint="Ceritakan berdirinya racana, tokoh pendiri, atau perjalanan antarperiode."
            />
          </Kelompok>
        </>
      )}
    </Bungkus>
  );
}

/* ---------------- Visi & Misi ---------------- */

export function FormVisiMisi({ nilai }: Dasar<SitusVisiMisi>) {
  const awal = useMemo(() => nilai.misi.map((teks) => ({ teks })), [nilai.misi]);
  return (
    <Bungkus kunci="visiMisi" nilai={nilai}>
      {(g, at) => (
        <>
          <Kelompok judul="Visi">
            <IsianTeks name="pengantar" label="Kalimat pembuka halaman" panjang baris={2} maks={BATAS.pengantar} nilaiAwal={nilai.pengantar} galat={g.pengantar} hint="Boleh dikosongkan." />
            <IsianTeks name="visi" label="Rumusan visi" wajib panjang baris={3} maks={BATAS.visi} nilaiAwal={nilai.visi} galat={g.visi} hint="Tulis sesuai rumusan resmi Adat Racana." />
          </Kelompok>
          <Card className="[--card-spacing:--spacing(4)] sm:[--card-spacing:--spacing(6)]">
            <CardContent>
              <IsianDaftar
                nama="misi"
                judul="Butir misi"
                keterangan="Diberi nomor otomatis sesuai urutan."
                namaButir="Misi"
                labelTambah="Tambah butir misi"
                kosong="Belum ada butir misi. Bagian Misi tidak tampil di situs sampai ada butir yang diisi."
                maks={BATAS.jumlahMisi}
                awal={awal}
                galat={g}
                galatKe={at}
                kolom={[{ kunci: "teks", label: "Isi misi", maks: BATAS.butirMisi, wajib: true, panjang: true }]}
              />
            </CardContent>
          </Card>
        </>
      )}
    </Bungkus>
  );
}

/* ---------------- Makna Lambang ---------------- */

export function FormLambang({ nilai }: Dasar<SitusLambang>) {
  const awal = useMemo(() => nilai.unsur.map((u) => ({ ...u })), [nilai.unsur]);
  return (
    <Bungkus kunci="lambang" nilai={nilai}>
      {(g, at) => (
        <>
          <Kelompok judul="Pengantar dan logo">
            <IsianTeks name="pengantar" label="Kalimat pembuka halaman" panjang baris={2} maks={BATAS.pengantar} nilaiAwal={nilai.pengantar} galat={g.pengantar} hint="Boleh dikosongkan." />
            <IsianTeks name="uraianLogo" label="Uraian logo" panjang paragraf maks={BATAS.uraian} nilaiAwal={nilai.uraianLogo} galat={g.uraianLogo} hint="Tampil di samping gambar logo." />
          </Kelompok>
          <Card className="[--card-spacing:--spacing(4)] sm:[--card-spacing:--spacing(6)]">
            <CardContent>
              <IsianDaftar
                nama="unsur"
                judul="Unsur logo dan maknanya"
                keterangan="Mis. Roda gigi emas, Dua tunas kelapa. Tulis filosofi resmi bila sudah disahkan."
                namaButir="Unsur"
                labelTambah="Tambah unsur"
                kosong="Belum ada unsur logo."
                maks={BATAS.jumlahUnsur}
                awal={awal}
                galat={g}
                galatKe={at}
                kolom={[
                  { kunci: "nama", label: "Nama unsur", maks: BATAS.namaUnsur, wajib: true },
                  { kunci: "makna", label: "Makna", maks: BATAS.maknaUnsur, wajib: true, panjang: true },
                ]}
              />
            </CardContent>
          </Card>
          <Kelompok judul="Lambang racana menurut Adat" keterangan="Daftar warna lambang dan maknanya tetap mengikuti Adat Racana dan tidak diubah di sini.">
            <IsianTeks name="uraianAdat" label="Uraian lambang" panjang paragraf maks={BATAS.uraian} nilaiAwal={nilai.uraianAdat} galat={g.uraianAdat} hint="Tampil di atas daftar warna lambang." />
          </Kelompok>
        </>
      )}
    </Bungkus>
  );
}

/* ---------------- Kontak ---------------- */

const MEDIA: { key: Exclude<keyof MediaSosial, "emailPublik">; label: string; ph: string }[] = [
  { key: "instagram", label: "Instagram", ph: "https://instagram.com/pramukaipb" },
  { key: "youtube", label: "YouTube", ph: "https://youtube.com/@pramukaipb" },
  { key: "tiktok", label: "TikTok", ph: "https://tiktok.com/@pramukaipb" },
  { key: "facebook", label: "Facebook", ph: "https://facebook.com/pramukaipb" },
];

function PratinjauWhatsApp({ masukan }: { masukan: string }) {
  const n = normalisasiWhatsApp(masukan);
  if (n === "") return <p className="text-sm text-muted-foreground">Tanpa nomor, tombol WhatsApp tidak ditampilkan di situs.</p>;
  if (n === null) return <p className="text-sm font-medium text-warning-text">Nomor belum lengkap atau bukan nomor ponsel Indonesia. Contoh: 0812-3456-7890.</p>;
  return (
    <p className="text-sm text-label">
      Tombol di situs membuka <span className="nums font-medium text-foreground">wa.me/{n}</span> ({formatNomorTampil(n)}).{" "}
      <a href={tautanWhatsApp(n)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold text-primary underline underline-offset-4">
        Coba tautan
        <ExternalLink className="size-3.5" aria-hidden="true" />
        <span className="sr-only"> (tab baru)</span>
      </a>
    </p>
  );
}

function PilihanPeta({ awal, galat, sematan }: { awal: boolean; galat?: string; sematan: string | null }) {
  const tandai = useContext(PerubahanContext);
  const [tampil, setTampil] = useState(awal);
  return (
    <div className="flex flex-col gap-4">
      <Field orientation="horizontal" data-invalid={galat ? true : undefined}>
        <input type="hidden" name="tampilkanPeta" value={tampil ? "ya" : ""} />
        <Checkbox
          id="f-tampilkanPeta"
          checked={tampil}
          onCheckedChange={(v) => {
            setTampil(v === true);
            tandai();
          }}
          aria-describedby="f-tampilkanPeta-ket"
          aria-invalid={galat ? true : undefined}
        />
        <FieldContent>
          <FieldLabel htmlFor="f-tampilkanPeta">Tampilkan peta di halaman Kontak</FieldLabel>
          <FieldDescription id="f-tampilkanPeta-ket">Peta Google Maps kecil di bawah alamat sekretariat.</FieldDescription>
          {galat ? <FieldError>{galat}</FieldError> : null}
        </FieldContent>
      </Field>
      {tampil && sematan ? (
        <figure className="flex flex-col gap-2">
          <figcaption className="text-xs font-semibold text-muted-foreground">Pratinjau peta</figcaption>
          <iframe src={sematan} title="Pratinjau peta lokasi sekretariat" loading="lazy" className="aspect-[4/3] w-full rounded-lg border-0 ring-1 ring-foreground/10" />
        </figure>
      ) : null}
    </div>
  );
}

export function FormKontak({ nilai, mediaSosial }: Dasar<SitusKontak> & { mediaSosial: MediaSosial }) {
  const [wa, setWa] = useState(nilai.whatsapp ? formatNomorTampil(nilai.whatsapp) : "");
  const [alamat, setAlamat] = useState({ alamatJalan: nilai.alamatJalan, kota: nilai.kota, provinsi: nilai.provinsi });
  const [peta, setPeta] = useState(nilai.tautanPeta);
  const tautanPetaSah = normalisasiTautanPeta(peta);
  const sematan = tautanSematPeta({ ...alamat, tautanPeta: tautanPetaSah ?? "" });
  return (
    <Bungkus kunci="kontak" nilai={nilai} catatanKembalikan="Email dan media sosial tidak ikut dikembalikan.">
      {(g) => (
        <>
          <Kelompok judul="Alamat sekretariat" keterangan="Tampil di Beranda, Kontak, halaman Daftar, dan kaki halaman.">
            <IsianTeks
              name="alamatJalan"
              label="Alamat"
              wajib
              maks={BATAS.alamatJalan}
              nilaiAwal={nilai.alamatJalan}
              galat={g.alamatJalan}
              hint="Nama jalan, nomor, dan kecamatan, mis. Jalan Pinus No. 8, Dramaga."
              onNilai={(v) => setAlamat((a) => ({ ...a, alamatJalan: v }))}
            />
            <div className="grid gap-6 sm:grid-cols-2">
              <IsianTeks name="kota" label="Kota atau kabupaten" maks={BATAS.kota} nilaiAwal={nilai.kota} galat={g.kota} onNilai={(v) => setAlamat((a) => ({ ...a, kota: v }))} />
              <IsianTeks name="provinsi" label="Provinsi" maks={BATAS.provinsi} nilaiAwal={nilai.provinsi} galat={g.provinsi} onNilai={(v) => setAlamat((a) => ({ ...a, provinsi: v }))} />
            </div>
            <IsianTeks
              name="jamLayanan"
              label="Jam layanan"
              panjang
              baris={2}
              maks={BATAS.jamLayanan}
              nilaiAwal={nilai.jamLayanan}
              galat={g.jamLayanan}
              hint="Satu baris untuk satu jadwal, mis. Senin–Jumat, 16.00–20.00 WIB. Boleh dikosongkan."
            />
          </Kelompok>

          <Kelompok judul="WhatsApp dan telepon" keterangan="Bila nomor WhatsApp diisi, tombol Chat lewat WhatsApp muncul di halaman Kontak dan kaki halaman.">
            <div className="flex flex-col gap-2">
              <IsianTeks
                name="whatsapp"
                label="Nomor WhatsApp sekretariat"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maks={20}
                nilaiAwal={wa}
                galat={g.whatsapp}
                hint="Nomor ponsel yang aktif di WhatsApp, mis. 0812-3456-7890. Awalan 0812, +62 812, atau 62812 sama-sama boleh."
                onNilai={setWa}
              />
              <PratinjauWhatsApp masukan={wa} />
            </div>
            <IsianTeks
              name="telepon"
              label="Nomor telepon"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maks={BATAS.telepon}
              nilaiAwal={nilai.telepon}
              galat={g.telepon}
              hint="Opsional, mis. (0251) 862-1234. Kosongkan bila tidak ada."
            />
          </Kelompok>

          <Kelompok judul="Peta lokasi" keterangan="Tanpa tautan, tombol Buka di Google Maps mencari alamat di atas.">
            <IsianTeks
              name="tautanPeta"
              label="Tautan Google Maps"
              type="url"
              inputMode="url"
              maks={BATAS.tautanPeta}
              nilaiAwal={nilai.tautanPeta}
              galat={g.tautanPeta ?? (peta.trim() && tautanPetaSah === null ? "Tautan ini bukan dari Google Maps." : undefined)}
              hint="Opsional. Di Google Maps: cari lokasi sekretariat, tekan Bagikan, pilih Salin link, lalu tempel di sini. Bentuknya seperti https://maps.app.goo.gl/…"
              onNilai={setPeta}
            />
            <PilihanPeta awal={nilai.tampilkanPeta} galat={g.tampilkanPeta} sematan={sematan} />
          </Kelompok>

          <Kelompok
            judul="Email dan media sosial"
            keterangan={
              <>
                Tampil di halaman Kontak dan kaki halaman. Isian ini sama dengan menu Admin Sistem › Media Sosial. Kosongkan tautan yang tidak dipakai.
              </>
            }
          >
            <IsianTeks name="emailPublik" label="Email publik" type="email" inputMode="email" autoComplete="email" wajib maks={120} nilaiAwal={mediaSosial.emailPublik} galat={g.emailPublik} />
            <div className="grid gap-6 sm:grid-cols-2">
              {MEDIA.map((m) => (
                <IsianTeks key={m.key} name={m.key} label={m.label} type="url" inputMode="url" maks={200} hint={`Mis. ${m.ph}`} nilaiAwal={mediaSosial[m.key]} galat={g[m.key]} />
              ))}
            </div>
          </Kelompok>
        </>
      )}
    </Bungkus>
  );
}

/* ---------------- Kaki halaman ---------------- */

export function FormFooter({ nilai }: Dasar<SitusFooter>) {
  return (
    <Bungkus kunci="footer" nilai={nilai}>
      {(g) => (
        <Kelompok judul="Teks kaki halaman" keterangan="Tampil di bagian paling bawah setiap halaman publik, di bawah logo. Alamat dan kontak diambil dari bagian Kontak.">
          <IsianTeks name="teks" label="Teks singkat" wajib panjang baris={3} maks={BATAS.footer} nilaiAwal={nilai.teks} galat={g.teks} hint="Satu atau dua kalimat tentang organisasi." />
        </Kelompok>
      )}
    </Bungkus>
  );
}

/* ---------------- Google & WhatsApp ---------------- */

export function FormSeo({ nilai, judulSitus, host }: Dasar<SitusSeo> & { judulSitus: string; host: string }) {
  const [deskripsi, setDeskripsi] = useState(nilai.deskripsi);
  return (
    <Bungkus kunci="seo" nilai={nilai}>
      {(g) => (
        <Kelompok judul="Deskripsi situs" keterangan="Google dan WhatsApp menampilkan kalimat ini di bawah judul situs. Pratinjau di bawah ikut berubah saat Anda mengetik.">
          <IsianTeks
            name="deskripsi"
            label="Deskripsi singkat"
            wajib
            panjang
            baris={3}
            maks={BATAS.seo}
            saran={BATAS.seoSaran}
            nilaiAwal={nilai.deskripsi}
            galat={g.deskripsi}
            hint={`Sebaiknya tidak lebih dari ${BATAS.seoSaran} karakter agar tidak terpotong. Sebutkan siapa kalian dan apa yang bisa dilakukan pengunjung.`}
            onNilai={setDeskripsi}
          />
          <PratinjauTautan judul={judulSitus} deskripsi={deskripsi} host={host} />
          <p className="text-sm text-muted-foreground">
            Google dan WhatsApp menyimpan salinan lama selama beberapa hari, jadi perubahan bisa butuh waktu untuk terlihat di sana. Judul situs diambil dari{" "}
            <Link href={`/pengurus/situs/${infoBagian("identitas").slug}`} className="font-medium text-primary underline underline-offset-4">
              Identitas
            </Link>
            .
          </p>
        </Kelompok>
      )}
    </Bungkus>
  );
}
