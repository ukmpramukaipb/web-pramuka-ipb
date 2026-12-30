"use client";

import { useRouter } from "next/navigation";
import { CircleCheck, CircleX, PackageCheck, Play, RotateCcw, Upload, UserCheck } from "lucide-react";
import { ActionForm, SelectField, SubmitButton, TextareaField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { FileUploadLangsung } from "@/components/patterns/FileUploadLangsung";
import { Button } from "@/components/ui/button";
import { aksiMintaRevisi, aksiMulaiKerjakan, aksiSelesaikanRequest, aksiSetujuiDesain, aksiTerimaRequest, aksiTolakRequest, aksiUnggahVersi } from "@/lib/actions/desain";
import { acceptAttribute, UPLOAD_RULES } from "@/lib/validation/upload";

export interface OpsiPengerja {
  id: string;
  nama: string;
  aktif: number;
}

/** Kepala_Bidang Huminfo menerima request dan wajib menunjuk satu Staf_Huminfo (Req 23.1). */
export function TerimaDialog({ id, judul, pengerja, ukuran = "sm" }: { id: string; judul: string; pengerja: readonly OpsiPengerja[]; ukuran?: "sm" | "default" }) {
  const muat = useMuat();
  return (
    <FormDialog
      onSuccess={muat}
      trigger={
        <Button size={ukuran} aria-label={`Terima request ${judul}`}>
          <UserCheck data-icon="inline-start" aria-hidden="true" />
          Terima
        </Button>
      }
      title="Terima request dan tunjuk pengerja"
      description={`${judul}. Request masuk antrean dan pengerja diberi tahu.`}
      action={aksiTerimaRequest}
      submitLabel="Terima request"
      hidden={{ id }}
    >
      {(e) => (
        <SelectField
          name="pengerjaId"
          label="Pengerja (Staf Huminfo)"
          required
          placeholder="Pilih pengerja"
          options={pengerja.map((p) => ({ value: p.id, label: `${p.nama} · ${p.aktif} aktif` }))}
          description="Pilih staf dengan beban paling ringan agar pekerjaan merata."
          error={e.pengerjaId}
        />
      )}
    </FormDialog>
  );
}

export function TolakDialog({ id, judul, ukuran = "sm" }: { id: string; judul: string; ukuran?: "sm" | "default" }) {
  const muat = useMuat();
  return (
    <FormDialog
      onSuccess={muat}
      trigger={
        <Button variant="destructive-subtle" size={ukuran} aria-label={`Tolak request ${judul}`}>
          <CircleX data-icon="inline-start" aria-hidden="true" />
          Tolak
        </Button>
      }
      title="Tolak request?"
      description={`${judul}. Alasan penolakan dikirim kepada pemohon.`}
      action={aksiTolakRequest}
      submitLabel="Tolak request"
      submitVariant="destructive"
      hidden={{ id }}
    >
      {(e) => <TextareaField name="alasan" label="Alasan penolakan" required rows={3} maxLength={500} error={e.alasan} />}
    </FormDialog>
  );
}

/** Staf mulai mengerjakan: Dalam_Antrean menjadi Dikerjakan dan pemohon diberi tahu (Req 23.5). */
export function MulaiButton({ id, judul, ukuran = "sm" }: { id: string; judul: string; ukuran?: "sm" | "default" }) {
  const muat = useMuat();
  return (
    <ActionForm action={aksiMulaiKerjakan} errorDisplay="toast" onSuccess={muat}>
      <input type="hidden" name="id" value={id} />
      <SubmitButton size={ukuran} pendingText="Memulai…" icon={<Play data-icon="inline-start" aria-hidden="true" />} aria-label={`Mulai kerjakan ${judul}`}>
        Mulai kerjakan
      </SubmitButton>
    </ActionForm>
  );
}

/** Unggah versi bernomor; request pindah ke Menunggu_Review (Req 24.1). */
export function UnggahVersiDialog({ id, judul, versiBerikut, ukuran = "sm" }: { id: string; judul: string; versiBerikut: number; ukuran?: "sm" | "default" }) {
  const muat = useMuat();
  return (
    <FormDialog
      onSuccess={muat}
      trigger={
        <Button size={ukuran} aria-label={`Unggah versi ${versiBerikut} untuk ${judul}`}>
          <Upload data-icon="inline-start" aria-hidden="true" />
          Unggah versi {versiBerikut}
        </Button>
      }
      title={`Unggah versi ${versiBerikut}`}
      description={`${judul}. Pemohon diberi tahu dan meninjau hasilnya.`}
      action={aksiUnggahVersi}
      submitLabel="Unggah dan kirim review"
      pendingText="Mengunggah…"
      hidden={{ id }}
    >
      {(e) => (
        <>
          <div className="flex flex-col gap-1">
            <FileUploadLangsung kategori="desain" name="berkas" label="Berkas hasil desain" required accept={acceptAttribute("desain").split(",")} maxSizeBytes={UPLOAD_RULES.desain.maxBytes} />
            {e.berkas ? <p className="text-sm text-danger-text">{e.berkas}</p> : null}
          </div>
          <TextareaField name="catatan" label="Catatan untuk pemohon (opsional)" rows={2} maxLength={500} error={e.catatan} />
        </>
      )}
    </FormDialog>
  );
}

/** Pemohon meminta revisi; catatan wajib (Req 24.2). */
export function MintaRevisiDialog({ id, judul, revisiKe, ukuran = "default" }: { id: string; judul: string; revisiKe: number; ukuran?: "sm" | "default" }) {
  const muat = useMuat();
  return (
    <FormDialog
      onSuccess={muat}
      trigger={
        <Button variant="outline" size={ukuran}>
          <RotateCcw data-icon="inline-start" aria-hidden="true" />
          Minta revisi
        </Button>
      }
      title={`Minta revisi ke-${revisiKe}`}
      description={`${judul}. Tulis bagian yang perlu diubah agar pengerja dapat memperbaikinya sekali jalan.${revisiKe >= 3 ? " Revisi ke-3 juga diberitahukan kepada Kepala Bidang Huminfo untuk meninjau ruang lingkup." : ""}`}
      action={aksiMintaRevisi}
      submitLabel="Kirim permintaan revisi"
      hidden={{ id }}
    >
      {(e) => <TextareaField name="catatan" label="Catatan revisi" required rows={4} maxLength={1000} error={e.catatan} />}
    </FormDialog>
  );
}

/** Pemohon menyetujui hasil; versi terbaru menjadi versi final (Req 24.4). */
export function SetujuiDialog({ id, judul, versi, ukuran = "default" }: { id: string; judul: string; versi: number | null; ukuran?: "sm" | "default" }) {
  const muat = useMuat();
  return (
    <FormDialog
      onSuccess={muat}
      trigger={
        <Button size={ukuran}>
          <CircleCheck data-icon="inline-start" aria-hidden="true" />
          Setujui desain
        </Button>
      }
      title="Setujui hasil desain?"
      description={`${judul}${versi ? `: versi ${versi} akan ditandai sebagai versi final` : ""}. Setelah disetujui, request tidak dapat diminta revisi lagi.`}
      action={aksiSetujuiDesain}
      submitLabel="Setujui"
      hidden={{ id }}
    />
  );
}

/** Staf menandai sudah dipublikasikan atau diserahkan; versi final masuk arsip dokumen (Req 24.5). */
export function SelesaikanDialog({ id, judul, ukuran = "default" }: { id: string; judul: string; ukuran?: "sm" | "default" }) {
  const muat = useMuat();
  return (
    <FormDialog
      onSuccess={muat}
      trigger={
        <Button size={ukuran}>
          <PackageCheck data-icon="inline-start" aria-hidden="true" />
          Tandai selesai
        </Button>
      }
      title="Tandai sudah dipublikasikan atau diserahkan?"
      description={`${judul}. Versi final disimpan ke arsip dokumen pada folder Kegiatan atau Bidang pemohon.`}
      action={aksiSelesaikanRequest}
      submitLabel="Tandai selesai"
      hidden={{ id }}
    />
  );
}

/** Muat ulang data server setelah aksi sukses; toast sudah tampil sebelum kartu berpindah kolom. */
function useMuat() {
  const router = useRouter();
  return () => router.refresh();
}
