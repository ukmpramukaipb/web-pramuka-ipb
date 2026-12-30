"use client";

import { Copy, Download, Maximize2, QrCode } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { fmtRupiah } from "@/lib/format";
import type { InfoQris } from "@/lib/services/keuangan/tagihan";

/** Salin teks ke papan klip; peramban lama tanpa Clipboard API diberi tahu untuk menyalin manual. */
async function salin(teks: string, pesan: string) {
  try {
    await navigator.clipboard.writeText(teks);
    toast.success(pesan);
  } catch {
    toast.error("Tidak bisa menyalin otomatis. Ketik nominalnya secara manual.");
  }
}

/** Kotak nominal besar dengan tombol salin (angka tanpa titik, siap ditempel di aplikasi pembayaran). */
export function NominalBayar({ nominal }: { nominal: number }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-primary-subtle px-3 py-2">
      <div className="flex min-w-0 flex-col">
        <span className="text-xs text-label">Jumlah yang dibayar</span>
        <span className="nums text-2xl font-bold text-foreground">{fmtRupiah(nominal)}</span>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={() => salin(String(nominal), "Nominal disalin.")} aria-label={`Salin nominal ${fmtRupiah(nominal)}`}>
        <Copy data-icon="inline-start" aria-hidden="true" />
        Salin
      </Button>
    </div>
  );
}

const LANGKAH_KLAIM = "Simpan tangkapan layar bukti bayar, lalu tekan Saya sudah bayar.";

/**
 * QRIS besar (cukup untuk dipindai dari HP lain), nama penerima, tombol simpan gambar dan layar penuh, serta langkah
 * membayar. `nominal` kosong = tanpa kotak nominal (mis. pratinjau Bendahara).
 */
export function PanelQris({ qris, nominal, langkahAkhir = LANGKAH_KLAIM }: { qris: InfoQris | null; nominal?: number; langkahAkhir?: string }) {
  if (!qris) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-4 text-center">
        <QrCode className="size-8 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm font-medium text-foreground">QRIS belum dipasang</p>
        <p className="text-sm text-muted-foreground">Tanyakan cara bayar kepada Bendahara lewat menu Pesan atau saat latihan.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {nominal !== undefined ? <NominalBayar nominal={nominal} /> : null}
      <figure className="flex flex-col items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- gambar privat lewat rute API berotorisasi, bukan aset statis */}
        <img
          src={qris.src}
          alt={`Kode QRIS pembayaran${qris.namaPenerima ? ` atas nama ${qris.namaPenerima}` : ""}`}
          width={320}
          height={320}
          className="aspect-square w-full max-w-80 rounded-xl bg-white object-contain p-2 ring-1 ring-foreground/10"
        />
        {qris.namaPenerima ? <figcaption className="text-center text-sm font-semibold break-words text-foreground">{qris.namaPenerima}</figcaption> : null}
      </figure>
      {qris.catatan ? <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm break-words text-label">{qris.catatan}</p> : null}
      <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
        <Button asChild variant="outline">
          <a href={qris.unduh} download>
            <Download data-icon="inline-start" aria-hidden="true" />
            Simpan gambar QRIS
          </a>
        </Button>
        <Button asChild variant="ghost">
          <a href={qris.src} target="_blank" rel="noopener noreferrer">
            <Maximize2 data-icon="inline-start" aria-hidden="true" />
            Layar penuh
          </a>
        </Button>
      </div>
      <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm text-label">
        <li>Buka aplikasi bank atau dompet digital (m-banking, GoPay, OVO, DANA, ShopeePay), lalu pilih Bayar atau Scan QRIS.</li>
        <li>Pindai kode di atas dari HP lain, atau tekan Simpan gambar QRIS lalu pilih gambarnya dari galeri di aplikasi pembayaran.</li>
        <li>{nominal !== undefined ? <>Ketik nominal persis <span className="nums font-semibold text-foreground">{fmtRupiah(nominal)}</span>, lalu selesaikan pembayaran.</> : "Ketik nominal sesuai tagihan, lalu selesaikan pembayaran."}</li>
        <li>{langkahAkhir}</li>
      </ol>
    </div>
  );
}

/** Tombol + dialog QRIS untuk halaman yang tidak punya alur klaim (mis. Iuran Saya). */
export function LihatQrisDialog({ qris, nominal, judul, label = "Bayar dengan QRIS", deskripsi, langkahAkhir }: { qris: InfoQris | null; nominal?: number; judul: string; label?: string; deskripsi?: string; langkahAkhir?: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">
          <QrCode data-icon="inline-start" aria-hidden="true" />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{judul}</DialogTitle>
          {deskripsi ? <DialogDescription>{deskripsi}</DialogDescription> : null}
        </DialogHeader>
        <PanelQris qris={qris} nominal={nominal} langkahAkhir={langkahAkhir} />
        <DialogFooter className="mt-2">
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Tutup
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
