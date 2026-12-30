"use client";

import { CircleCheck, CircleX, Paperclip, Settings2, Upload } from "lucide-react";
import { TextareaField, TextField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { FileUploadLangsung } from "@/components/patterns/FileUploadLangsung";
import { Button } from "@/components/ui/button";
import { aksiCatatBayarIuran, aksiTetapkanNominalIuran, aksiUnggahBuktiIuran, aksiVerifikasiIuran } from "@/lib/actions/keuangan";
import { fmtRupiah } from "@/lib/format";
import { acceptAttribute, UPLOAD_RULES } from "@/lib/validation/upload";

/** Tetapkan nominal Iuran bulanan, minimal Rp1.000 (Req 19.1). */
export function NominalIuranDialog({ nominal }: { nominal: number }) {
  return (
    <FormDialog
      trigger={
        <Button variant="outline">
          <Settings2 data-icon="inline-start" aria-hidden="true" />
          Nominal iuran
        </Button>
      }
      title="Nominal iuran bulanan"
      description={`Saat ini ${fmtRupiah(nominal)} per Anggota. Perubahan berlaku untuk tagihan bulan berikutnya.`}
      action={aksiTetapkanNominalIuran}
      submitLabel="Simpan nominal"
    >
      {(e) => <TextField name="nominal" label="Nominal per bulan (Rp)" required inputMode="numeric" autoComplete="off" defaultValue={String(nominal)} error={e.nominal} description="Minimal Rp1.000." />}
    </FormDialog>
  );
}

/** Catat pembayaran: tagihan Lunas dan Pemasukan Kas Induk (Req 19.3). Minta konfirmasi karena tidak bisa dibatalkan. */
export function BayarIuranButton({ id, nama, bulan, nominal }: { id: string; nama: string; bulan: string; nominal: number }) {
  return (
    <FormDialog
      trigger={
        <Button size="sm" variant="outline" aria-label={`Catat bayar iuran ${nama}`}>
          <CircleCheck data-icon="inline-start" aria-hidden="true" />
          Catat bayar
        </Button>
      }
      title="Catat iuran ini lunas?"
      description={`${nama} · ${bulan} · ${fmtRupiah(nominal)}. Iuran menjadi Lunas dan Pemasukan Kas Induk dicatat. Pastikan uangnya sudah Anda terima.`}
      action={aksiCatatBayarIuran}
      submitLabel="Ya, catat lunas"
      pendingText="Mencatat…"
      hidden={{ id }}
    />
  );
}

/** Verifikasi bukti transfer Anggota: terima (dengan konfirmasi) atau tolak dengan alasan (Req 19.5). */
export function VerifikasiIuranAksi({ id, nama, bulan, nominal }: { id: string; nama: string; bulan: string; nominal: number }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button asChild variant="ghost" size="sm">
        <a href={`/api/export/bukti-iuran?id=${id}`} target="_blank" rel="noopener noreferrer" aria-label={`Lihat bukti iuran ${nama}`}>
          <Paperclip data-icon="inline-start" aria-hidden="true" />
          Lihat bukti
        </a>
      </Button>
      <FormDialog
        trigger={
          <Button size="sm" aria-label={`Terima bukti iuran ${nama}`}>
            <CircleCheck data-icon="inline-start" aria-hidden="true" />
            Terima
          </Button>
        }
        title="Terima bukti iuran?"
        description={`${nama} · ${bulan} · ${fmtRupiah(nominal)}. Iuran menjadi Lunas dan Pemasukan Kas Induk dicatat. Pastikan uangnya sudah masuk.`}
        action={aksiVerifikasiIuran}
        submitLabel="Terima bukti"
        pendingText="Memverifikasi…"
        hidden={{ id, keputusan: "terima" }}
      />
      <FormDialog
        trigger={
          <Button variant="destructive-subtle" size="sm" aria-label={`Tolak bukti iuran ${nama}`}>
            <CircleX data-icon="inline-start" aria-hidden="true" />
            Tolak
          </Button>
        }
        title="Tolak bukti iuran?"
        description={`${nama}. Tagihan kembali Belum Lunas dan Anggota diberi tahu alasannya.`}
        action={aksiVerifikasiIuran}
        submitLabel="Tolak bukti"
        submitVariant="destructive"
        hidden={{ id, keputusan: "tolak" }}
      >
        {(e) => <TextareaField name="alasanTolak" label="Alasan penolakan" required rows={3} maxLength={500} error={e.alasanTolak} placeholder="Mis. nominal pada bukti tidak sesuai" />}
      </FormDialog>
    </div>
  );
}

/** Anggota mengunggah bukti transfer iuran miliknya (Req 19.5). */
export function UnggahBuktiIuranDialog({ id, bulan, ulang }: { id: string; bulan: string; ulang?: boolean }) {
  return (
    <FormDialog
      trigger={
        <Button variant={ulang ? "ghost" : "outline"} size="sm" aria-label={`${ulang ? "Ganti" : "Unggah"} bukti iuran ${bulan}`}>
          <Upload data-icon="inline-start" aria-hidden="true" />
          {ulang ? "Ganti bukti" : "Unggah bukti"}
        </Button>
      }
      title={`Bukti iuran ${bulan}`}
      description="Bendahara akan memverifikasi bukti transfer Anda. Status menjadi Lunas setelah diterima."
      action={aksiUnggahBuktiIuran}
      submitLabel="Kirim bukti"
      hidden={{ id }}
    >
      {(e) => (
        <div className="flex flex-col gap-1">
          <FileUploadLangsung kategori="bukti" name="bukti" label="Bukti transfer" required accept={acceptAttribute("bukti").split(",")} maxSizeBytes={UPLOAD_RULES.bukti.maxBytes} description="JPG, PNG, atau PDF, maksimal 5 MB." />
          {e.bukti ? <p className="text-sm text-danger-text">{e.bukti}</p> : null}
        </div>
      )}
    </FormDialog>
  );
}
