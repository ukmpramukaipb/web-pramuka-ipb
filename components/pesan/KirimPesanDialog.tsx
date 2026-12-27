"use client";

import { MessageSquarePlus } from "lucide-react";
import { FormDialog } from "@/components/forms/FormDialog";
import { TextareaField, TextField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { aksiKirimPesan } from "@/lib/actions/pesan";

interface KirimPesanDialogProps {
  penerima: readonly { id: string; nama: string }[];
  label?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  disabled?: boolean;
  /** Subjek awal, mis. ajakan hadir. */
  judulAwal?: string;
}

/**
 * Kirim pesan tunggal atau massal (Req 16.1, 16.2). Pada pengiriman massal setiap penerima mendapat percakapan
 * terpisah berisi pesan yang sama; penerima juga mendapat notifikasi in-app dan email.
 */
export function KirimPesanDialog({ penerima, label = "Kirim pesan", variant = "outline", size = "sm", disabled, judulAwal = "" }: KirimPesanDialogProps) {
  const banyak = penerima.length > 1;
  const nama = banyak ? `${penerima.length} anggota` : (penerima[0]?.nama ?? "anggota");
  return (
    <FormDialog
      trigger={
        <Button type="button" variant={variant} size={size} disabled={disabled || penerima.length === 0}>
          <MessageSquarePlus data-icon="inline-start" aria-hidden="true" />
          {label}
        </Button>
      }
      title={`Kirim pesan kepada ${nama}`}
      description={banyak ? "Pesan yang sama dikirim sebagai percakapan terpisah kepada setiap penerima. Tiap penerima mendapat notifikasi dan email." : "Pesan masuk ke kotak pesan anggota dan dikirim juga lewat email."}
      action={aksiKirimPesan}
      submitLabel="Kirim pesan"
      pendingText="Mengirim…"
      hidden={{ anggotaIds: JSON.stringify(penerima.map((p) => p.id)) }}
      className="sm:max-w-lg"
    >
      {(e) => (
        <>
          {banyak ? (
            <ul className="flex flex-wrap gap-1.5" aria-label="Penerima">
              {penerima.map((p) => (
                <li key={p.id} className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-label">
                  {p.nama}
                </li>
              ))}
            </ul>
          ) : null}
          <TextField name="judul" label="Subjek" required defaultValue={judulAwal} maxLength={120} placeholder="Mis. Kami menunggu kehadiranmu kembali" error={e.judul} />
          <TextareaField name="isi" label="Pesan" required rows={6} maxLength={2000} placeholder="Tulis pesan yang hangat dan tidak menghakimi." error={e.isi ?? e.anggotaIds} />
        </>
      )}
    </FormDialog>
  );
}
