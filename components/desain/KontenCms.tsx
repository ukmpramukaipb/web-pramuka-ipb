"use client";

/**
 * Daftar berita dan album galeri untuk Huminfo dan Admin_Sistem. Menulis dan mengubah dilakukan di halaman editor
 * penuh (`/pengurus/huminfo/konten/baru`, `/pengurus/huminfo/konten/[id]`); di sini hanya ringkasan, pratinjau, dan
 * aksi cepat (terbitkan, tarik, hapus), masing-masing dengan konfirmasi karena mengubah apa yang dilihat pengunjung.
 */
import { ExternalLink, Eye, EyeOff, ImageIcon, ImagePlus, Newspaper, Pencil, PenLine, Send, Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { FormDialog } from "@/components/forms/FormDialog";
import { EmptyState } from "@/components/patterns/EmptyState";
import { lihatDariPortal } from "@/lib/auth/sesi-publik";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { aksiHapusKonten, aksiTerbitKonten } from "@/lib/actions/desain";
import { fmtWaktu } from "@/lib/format";
import type { KontenItem } from "@/lib/services/konten";

type Jenis = "berita" | "galeri";

const LABEL: Record<Jenis, { satu: string; jamak: string; ikon: typeof Newspaper; baru: string; hrefBaru: string; ikonBaru: typeof Newspaper }> = {
  berita: { satu: "berita", jamak: "Berita", ikon: Newspaper, baru: "Tulis berita baru", hrefBaru: "/pengurus/huminfo/konten/baru", ikonBaru: PenLine },
  galeri: { satu: "album", jamak: "Galeri", ikon: ImageIcon, baru: "Buat album galeri", hrefBaru: "/pengurus/huminfo/konten/baru?jenis=galeri", ikonBaru: ImagePlus },
};

function keteranganWaktu(item: KontenItem): string {
  if (item.status === "terjadwal" && item.terbitPada) return `Tampil mulai ${fmtWaktu(item.terbitPada)} WIB`;
  if (item.status === "terbit" && item.terbitPada) return `Terbit ${fmtWaktu(item.terbitPada)} WIB`;
  return `Disimpan ${fmtWaktu(item.diperbarui)} WIB`;
}

function BarisKonten({ item }: { item: KontenItem }) {
  const l = LABEL[item.jenis];
  const hrefUbah = `/pengurus/huminfo/konten/${item.id}`;
  const hrefLihat =
    item.status === "terbit" ? lihatDariPortal(item.jenis === "berita" ? `/kegiatan/${item.slug}` : "/galeri") : `/kegiatan/pratinjau/${item.id}`;
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-3.5 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 gap-3">
        <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted sm:size-20" aria-hidden="true">
          {item.media[0] ? (
            <Image src={item.media[0].urlKecil} alt="" fill unoptimized sizes="80px" className="object-cover" />
          ) : (
            <span className="flex size-full items-center justify-center text-muted-foreground">
              <l.ikon className="size-6" />
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h3 className="text-base leading-snug font-semibold text-foreground">
            <Link href={hrefUbah} className="rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              {item.judul}
            </Link>
          </h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <StatusBadge domain="konten" status={item.status} />
            <span className="nums text-xs text-muted-foreground">
              {keteranganWaktu(item)} · {item.media.length} foto
            </span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href={hrefUbah} aria-label={`Ubah ${item.judul}`}>
            <Pencil data-icon="inline-start" aria-hidden="true" />
            Ubah
          </Link>
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href={hrefLihat} aria-label={`${item.status === "terbit" ? "Lihat di situs" : "Pratinjau"}: ${item.judul}`}>
            {item.status === "terbit" ? <ExternalLink data-icon="inline-start" aria-hidden="true" /> : <Eye data-icon="inline-start" aria-hidden="true" />}
            {item.status === "terbit" ? "Lihat di situs" : "Pratinjau"}
          </Link>
        </Button>
        {item.status === "draf" ? (
          <FormDialog
            trigger={
              <Button variant="ghost" size="sm" aria-label={`Terbitkan: ${item.judul}`}>
                <Send data-icon="inline-start" aria-hidden="true" />
                Terbitkan
              </Button>
            }
            title={`Terbitkan ${l.satu} ini?`}
            description={`"${item.judul}" tampil di situs umum dan bisa dilihat semua pengunjung${item.terbitPada ? " mulai tanggal terbit yang sudah diatur" : " sekarang juga"}. Anda bisa menariknya lagi kapan saja.`}
            action={aksiTerbitKonten}
            submitLabel={`Ya, terbitkan ${l.satu}`}
            pendingText="Menerbitkan…"
            hidden={{ id: item.id, terbit: "on" }}
          />
        ) : (
          <FormDialog
            trigger={
              <Button variant="ghost" size="sm" aria-label={`${item.status === "terjadwal" ? "Batalkan jadwal" : "Tarik dari situs"}: ${item.judul}`}>
                <EyeOff data-icon="inline-start" aria-hidden="true" />
                {item.status === "terjadwal" ? "Batalkan jadwal" : "Tarik"}
              </Button>
            }
            title={item.status === "terjadwal" ? `Batalkan jadwal ${l.satu}?` : `Tarik ${l.satu} dari situs?`}
            description={`"${item.judul}" kembali menjadi draf. Pengunjung tidak bisa melihatnya sampai diterbitkan lagi. Isi dan foto tetap tersimpan.`}
            action={aksiTerbitKonten}
            submitLabel={item.status === "terjadwal" ? "Batalkan jadwal" : "Tarik dari situs"}
            pendingText="Memproses…"
            hidden={{ id: item.id }}
          />
        )}
        <FormDialog
          trigger={
            <Button variant="destructive-subtle" size="sm" aria-label={`Hapus: ${item.judul}`}>
              <Trash2 data-icon="inline-start" aria-hidden="true" />
              Hapus
            </Button>
          }
          title={`Hapus ${l.satu} ini?`}
          description={`"${item.judul}" beserta ${item.media.length} fotonya dihapus permanen dan tidak bisa dikembalikan. Bila hanya ingin menyembunyikannya, pilih Tarik.`}
          action={aksiHapusKonten}
          submitLabel="Hapus permanen"
          submitVariant="destructive"
          pendingText="Menghapus…"
          hidden={{ id: item.id }}
        />
      </div>
    </li>
  );
}

/** Daftar berita dan galeri (Req 28.2). */
export function KontenCms({ berita, galeri, tabAwal = "berita" }: { berita: readonly KontenItem[]; galeri: readonly KontenItem[]; tabAwal?: Jenis }) {
  const set: Record<Jenis, readonly KontenItem[]> = { berita, galeri };
  return (
    <Tabs defaultValue={tabAwal} className="min-w-0">
      <TabsList>
        {(Object.keys(set) as Jenis[]).map((j) => (
          <TabsTrigger key={j} value={j}>
            {LABEL[j].jamak}
            <span className="nums ml-1.5 text-xs text-muted-foreground">{set[j].length}</span>
          </TabsTrigger>
        ))}
      </TabsList>
      {(Object.keys(set) as Jenis[]).map((j) => {
        const l = LABEL[j];
        return (
          <TabsContent key={j} value={j} className="flex flex-col gap-4">
            {set[j].length === 0 ? (
              <EmptyState
                icon={l.ikon}
                title={j === "berita" ? "Belum ada berita" : "Belum ada album"}
                description={j === "berita" ? "Tulis berita pertama tentang kegiatan racana. Anda bisa menyimpannya sebagai draf dulu sebelum diterbitkan." : "Buat album pertama, pilih foto dari ponsel, lalu terbitkan agar tampil di halaman Galeri."}
                action={
                  <Button asChild>
                    <Link href={l.hrefBaru}>
                      <l.ikonBaru data-icon="inline-start" aria-hidden="true" />
                      {l.baru}
                    </Link>
                  </Button>
                }
              />
            ) : (
              <ul className="flex flex-col gap-3" aria-label={`Daftar ${l.jamak.toLowerCase()}`}>
                {set[j].map((k) => (
                  <BarisKonten key={k.id} item={k} />
                ))}
              </ul>
            )}
          </TabsContent>
        );
      })}
    </Tabs>
  );
}
