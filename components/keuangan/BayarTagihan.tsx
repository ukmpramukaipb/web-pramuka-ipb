"use client";

import { CircleCheck, Paperclip, QrCode, Undo2 } from "lucide-react";
import { useState } from "react";
import { ActionForm, SubmitButton, TextareaField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { FileUploadLangsung } from "@/components/patterns/FileUploadLangsung";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { aksiBatalKlaimTagihan, aksiKlaimTagihan } from "@/lib/actions/keuangan";
import { fmtRupiah } from "@/lib/format";
import type { InfoQris, TagihanSayaItem } from "@/lib/services/keuangan/tagihan";
import { acceptAttribute, UPLOAD_RULES } from "@/lib/validation/upload";
import { PanelQris } from "./QrisPembayaran";

type Tahap = null | "bayar" | "klaim";

/** Dialog "Saya sudah bayar": bukti opsional (unggah langsung) dan catatan opsional. */
function DialogKlaim({ item, open, onOpenChange }: { item: TagihanSayaItem; open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Saya sudah bayar</DialogTitle>
          <DialogDescription>
            {item.judul}, <span className="nums">{fmtRupiah(item.nominal)}</span>. Bendahara akan memeriksa pembayaran Anda, lalu status berubah menjadi Lunas.
          </DialogDescription>
        </DialogHeader>
        <ActionForm action={aksiKlaimTagihan} onSuccess={() => onOpenChange(false)}>
          {(state) => {
            const e = state.fieldErrors ?? {};
            return (
              <>
                <input type="hidden" name="id" value={item.id} />
                <FieldGroup className="gap-4 pb-4">
                  <div className="flex flex-col gap-1">
                    <FileUploadLangsung
                      kategori="bukti"
                      name="bukti"
                      label="Bukti bayar (boleh dikosongkan)"
                      accept={acceptAttribute("bukti").split(",")}
                      maxSizeBytes={UPLOAD_RULES.bukti.maxBytes}
                      description="Tangkapan layar atau foto struk. JPG, PNG, atau PDF, maksimal 5 MB. Bukti mempercepat pemeriksaan."
                    />
                    {e.bukti ? <p className="text-sm text-danger-text">{e.bukti}</p> : null}
                  </div>
                  <TextareaField name="catatan" label="Catatan untuk Bendahara (boleh dikosongkan)" rows={2} maxLength={300} error={e.catatan} placeholder="Mis. dibayar dari akun GoPay kakak" />
                </FieldGroup>
                <DialogFooter className="mt-2">
                  <DialogClose asChild>
                    <Button type="button" variant="outline">
                      Batal
                    </Button>
                  </DialogClose>
                  <SubmitButton pendingText="Mengirim…">Kirim</SubmitButton>
                </DialogFooter>
              </>
            );
          }}
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

/** Aksi satu tagihan milik Anggota: Bayar (QRIS), Saya sudah bayar, lihat bukti, dan batalkan klaim. */
export function AksiTagihanSaya({ item, qris }: { item: TagihanSayaItem; qris: InfoQris | null }) {
  const [tahap, setTahap] = useState<Tahap>(null);
  if (item.bisaBayar) {
    return (
      <div className="grid grid-cols-1 gap-2 min-[400px]:flex min-[400px]:flex-wrap">
        <Button onClick={() => setTahap("bayar")} aria-label={`Bayar ${item.judul}`}>
          <QrCode data-icon="inline-start" aria-hidden="true" />
          Bayar
        </Button>
        <Button variant="outline" onClick={() => setTahap("klaim")} aria-label={`Saya sudah bayar ${item.judul}`}>
          <CircleCheck data-icon="inline-start" aria-hidden="true" />
          Saya sudah bayar
        </Button>
        <Dialog open={tahap === "bayar"} onOpenChange={(v) => setTahap(v ? "bayar" : null)}>
          <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Bayar {item.judul}</DialogTitle>
              <DialogDescription>Bayar lewat QRIS racana, lalu beri tahu Bendahara dengan tombol Saya sudah bayar.</DialogDescription>
            </DialogHeader>
            <PanelQris qris={qris} nominal={item.nominal} />
            <DialogFooter className="mt-2">
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Tutup
                </Button>
              </DialogClose>
              <Button type="button" onClick={() => setTahap("klaim")}>
                <CircleCheck data-icon="inline-start" aria-hidden="true" />
                Saya sudah bayar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <DialogKlaim item={item} open={tahap === "klaim"} onOpenChange={(v) => setTahap(v ? "klaim" : null)} />
      </div>
    );
  }
  if (item.bisaBatal) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {item.adaBukti ? (
          <Button asChild variant="ghost" size="sm">
            <a href={`/api/export/bukti-tagihan?id=${item.id}`} target="_blank" rel="noopener noreferrer" aria-label={`Lihat bukti bayar ${item.judul}`}>
              <Paperclip data-icon="inline-start" aria-hidden="true" />
              Lihat bukti
            </a>
          </Button>
        ) : null}
        <FormDialog
          trigger={
            <Button variant="outline" size="sm" aria-label={`Batalkan klaim ${item.judul}`}>
              <Undo2 data-icon="inline-start" aria-hidden="true" />
              Batalkan klaim
            </Button>
          }
          title="Batalkan klaim bayar?"
          description={`${item.judul}. Status kembali Belum bayar dan bukti yang sudah dikirim dihapus. Anda bisa mengirim klaim lagi nanti.`}
          action={aksiBatalKlaimTagihan}
          submitLabel="Batalkan klaim"
          pendingText="Membatalkan…"
          hidden={{ id: item.id }}
        />
      </div>
    );
  }
  return null;
}
