"use client";

import { RotateCcw } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { aksiKirimUlangEmail } from "@/lib/actions/sistem";
import { fmtWaktu } from "@/lib/format";
import { LABEL_KATEGORI, type KategoriNotifikasi } from "@/lib/notif/types";
import type { EmailBermasalahView } from "@/lib/services/sistem";

/**
 * Daftar email gagal / tidak dikirim di outbox, dengan "Coba kirim ulang" per email atau sekaligus (dengan konfirmasi).
 * Tombol nonaktif bila email belum diatur (kiriman ulang pasti gagal).
 */
export function DaftarEmailGagal({ daftar, emailSiap }: { daftar: readonly EmailBermasalahView[]; emailSiap: boolean }) {
  if (daftar.length === 0) return null;
  const label = (k: string) => LABEL_KATEGORI[k as KategoriNotifikasi]?.label ?? k;
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y divide-border rounded-lg bg-surface-2/60 ring-1 ring-foreground/5">
        {daftar.map((e) => (
          <li key={e.id} className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-sm font-medium text-pretty text-foreground">{e.judul}</p>
              <p className="text-xs break-all text-muted-foreground">
                {e.penerima ?? "Penerima tidak ditemukan"} · {label(e.kategori)} · {fmtWaktu(e.dibuatPada)}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={e.belumDiatur ? "neutral" : "danger"}>{e.belumDiatur ? "Tidak dikirim: email belum diatur" : `Gagal setelah ${e.percobaan} kali mencoba`}</Badge>
                {!e.belumDiatur && e.galat ? <span className="text-xs break-words text-danger-text">{e.galat}</span> : null}
              </div>
            </div>
            <ActionForm action={aksiKirimUlangEmail} errorDisplay="toast" className="shrink-0">
              <input type="hidden" name="id" value={e.id} />
              <SubmitButton variant="outline" size="sm" disabled={!emailSiap} pendingText="Mengirim…" icon={<RotateCcw data-icon="inline-start" aria-hidden="true" />} aria-label={`Coba kirim ulang: ${e.judul}`}>
                Coba kirim ulang
              </SubmitButton>
            </ActionForm>
          </li>
        ))}
      </ul>
      {daftar.length > 1 ? (
        <FormDialog
          trigger={
            <Button variant="outline" className="w-fit" disabled={!emailSiap}>
              <RotateCcw data-icon="inline-start" aria-hidden="true" />
              Kirim ulang semua ({daftar.length})
            </Button>
          }
          title={`Kirim ulang ${daftar.length} email?`}
          description="Semua email di daftar ini dikirim lagi sekarang ke penerimanya masing-masing. Email yang sudah terkirim tidak bisa ditarik kembali."
          action={aksiKirimUlangEmail}
          submitLabel={`Ya, kirim ulang ${daftar.length} email`}
          pendingText="Mengirim…"
        >
          {() => daftar.map((e) => <input key={e.id} type="hidden" name="id" value={e.id} />)}
        </FormDialog>
      ) : null}
      {!emailSiap ? <p className="text-xs text-muted-foreground">Kirim ulang baru bisa dipakai setelah email diatur (BREVO_API_KEY atau RESEND_API_KEY, dan EMAIL_FROM).</p> : null}
    </div>
  );
}
