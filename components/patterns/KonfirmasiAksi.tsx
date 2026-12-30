"use client";

import { useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";

/**
 * Dialog "Yakin?" sebelum aksi penting dijalankan (keluar, hapus, cabut, tolak, verifikasi, kirim ke banyak orang).
 *
 * Dua cara pakai:
 * - `aksiForm`: Server Action biasa `(formData) => void` (mis. `keluar`), dikirim lewat <form> dengan `hidden`.
 * - `onKonfirmasi`: fungsi klien (boleh async); dialog menunggu sampai selesai lalu menutup.
 * Untuk Server Action ber-`ActionState` (menampilkan toast/galat), pakai `FormDialog` tanpa isian: itu sudah dialog konfirmasi.
 *
 * Bisa dikendalikan dari luar (`open` + `onOpenChange`), mis. dari item DropdownMenu yang tertutup saat dipilih.
 * Tombol Batal mendapat fokus pertama agar Enter tidak langsung menjalankan aksi berbahaya.
 */
interface KonfirmasiAksiProps {
  /** Tombol pemicu (dibungkus DialogTrigger asChild). Kosongkan bila memakai `open`/`onOpenChange`. */
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  judul: string;
  deskripsi?: React.ReactNode;
  labelKonfirmasi: string;
  labelBatal?: string;
  teksProses?: string;
  /** `destructive` untuk aksi yang menghapus, mencabut, atau tidak bisa dibatalkan. */
  varian?: "destructive" | "default";
  aksiForm?: (formData: FormData) => void | Promise<void>;
  hidden?: Record<string, string>;
  onKonfirmasi?: () => void | Promise<void>;
}

function TombolKirim({ label, teksProses, varian }: { label: string; teksProses?: string; varian: "destructive" | "default" }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={varian} disabled={pending}>
      {pending ? <Spinner aria-hidden="true" /> : null}
      {pending ? (teksProses ?? "Memproses…") : label}
    </Button>
  );
}

export function KonfirmasiAksi({
  trigger,
  open: openLuar,
  onOpenChange,
  judul,
  deskripsi,
  labelKonfirmasi,
  labelBatal = "Batal",
  teksProses,
  varian = "default",
  aksiForm,
  hidden,
  onKonfirmasi,
}: KonfirmasiAksiProps) {
  const [openDalam, setOpenDalam] = useState(false);
  const [pending, startTransition] = useTransition();
  const open = openLuar ?? openDalam;
  const setOpen = (v: boolean) => {
    if (openLuar === undefined) setOpenDalam(v);
    onOpenChange?.(v);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent
        role="alertdialog"
        className="sm:max-w-md"
        onOpenAutoFocus={(e) => {
          // Fokus ke tombol Batal, bukan tombol aksi.
          e.preventDefault();
          (e.currentTarget as HTMLElement).querySelector<HTMLButtonElement>("[data-konfirmasi-batal]")?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{judul}</DialogTitle>
          {deskripsi ? <DialogDescription>{deskripsi}</DialogDescription> : null}
        </DialogHeader>
        {aksiForm ? (
          <form action={aksiForm}>
            {hidden ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
            <DialogFooter className="mt-2">
              <DialogClose asChild>
                <Button type="button" variant="outline" data-konfirmasi-batal="">
                  {labelBatal}
                </Button>
              </DialogClose>
              <TombolKirim label={labelKonfirmasi} teksProses={teksProses} varian={varian} />
            </DialogFooter>
          </form>
        ) : (
          <DialogFooter className="mt-2">
            <DialogClose asChild>
              <Button type="button" variant="outline" data-konfirmasi-batal="" disabled={pending}>
                {labelBatal}
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant={varian}
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  await onKonfirmasi?.();
                  setOpen(false);
                })
              }
            >
              {pending ? <Spinner aria-hidden="true" /> : null}
              {pending ? (teksProses ?? "Memproses…") : labelKonfirmasi}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
