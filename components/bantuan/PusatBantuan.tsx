import { MessagesSquare } from "lucide-react";
import Link from "next/link";

import { PageHeader } from "@/components/patterns/PageHeader";
import { Button } from "@/components/ui/button";
import { ringkasPanduan } from "@/lib/bantuan";
import { dasarBantuan, type PortalBantuan } from "@/lib/bantuan/rute";
import { portals } from "@/lib/navigation";
import { bolehBuka, type PenggunaMenu } from "@/lib/navigation-akses";
import { URL_PANDUAN } from "@/lib/services/sistem/types";

import { DaftarPanduan } from "./DaftarPanduan";
import { TautanBesar } from "./TautanBesar";

interface PusatBantuanProps {
  /** `null` = versi publik (belum masuk). */
  portal: PortalBantuan | null;
  user: PenggunaMenu | null;
}

/** Pusat bantuan: kolom cari dan daftar panduan, panduan untuk Peran pengguna di urutan pertama. */
export function PusatBantuan({ portal, user }: PusatBantuanProps) {
  const dasar = dasarBantuan(portal);
  const daftar = ringkasPanduan(user ? user.roles : null);
  const pesan = portal ? `/${portal}/pesan` : null;
  const bolehPesan = pesan !== null && bolehBuka(user, pesan);
  // Panduan Pengelola (docs/PANDUAN-PENGELOLA.md) hanya untuk Admin Sistem, di Portal Pengurus.
  const pengelola = portal === "pengurus" && bolehBuka(user, URL_PANDUAN);

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <PageHeader
        title="Bantuan"
        description="Panduan langkah demi langkah untuk pekerjaan sehari-hari di aplikasi Pramuka IPB. Ketik yang ingin Anda lakukan, atau pilih dari daftar."
        breadcrumbs={portal ? [{ title: portals[portal].title, href: portals[portal].basePath }, { title: "Bantuan" }] : undefined}
        help={false}
        className="mb-0"
      />
      <DaftarPanduan
        daftar={daftar}
        dasar={dasar}
        pisahPeran={Boolean(user)}
        sisipan={
          pengelola ? (
            <section aria-labelledby="judul-pengelola" className="flex flex-col gap-3">
              <div className="flex flex-col gap-0.5">
                <h2 id="judul-pengelola" className="text-xl font-semibold text-foreground">
                  Merawat aplikasi
                </h2>
                <p className="text-sm text-pretty text-muted-foreground">Untuk Admin Sistem: pekerjaan rutin agar situs tetap berjalan tanpa developer.</p>
              </div>
              <TautanBesar
                href={URL_PANDUAN}
                judul="Panduan Pengelola"
                keterangan="Akun yang harus dimiliki organisasi, daftar periksa bulanan, dan apa yang dilakukan saat situs bermasalah."
              />
            </section>
          ) : null
        }
      />
      <section aria-labelledby="judul-masih-bingung" className="flex flex-col gap-3 rounded-card bg-primary-subtle p-5">
        <h2 id="judul-masih-bingung" className="text-base font-semibold text-foreground">
          Masih bingung?
        </h2>
        <p className="text-sm text-pretty text-foreground">
          {bolehPesan
            ? "Kirim pertanyaan kepada pengurus lewat menu Pesan. Sertakan tangkapan layar agar mudah dibantu."
            : user
              ? "Hubungi Admin Sistem Pramuka IPB. Sertakan tangkapan layar dan jam kejadian agar mudah dibantu."
              : "Hubungi pengurus Pramuka IPB lewat halaman Kontak, atau tanyakan kepada Sekretaris di sekretariat."}
        </p>
        {bolehPesan ? (
          <Button asChild variant="outline" className="self-start bg-card">
            <Link href={pesan!}>
              <MessagesSquare data-icon="inline-start" aria-hidden="true" />
              Buka Pesan
            </Link>
          </Button>
        ) : !user ? (
          <Button asChild variant="outline" className="self-start bg-card">
            <Link href="/kontak">Buka halaman Kontak</Link>
          </Button>
        ) : null}
      </section>
    </div>
  );
}
