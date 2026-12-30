"use client";

import { ArrowRightLeft, Megaphone, UserPlus } from "lucide-react";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { FileUploadLangsung } from "@/components/patterns/FileUploadLangsung";
import { Button } from "@/components/ui/button";
import { aksiTambahDelegasi, aksiTambahLaporan, aksiUbahStatusKegiatan } from "@/lib/actions/kegiatan";
import { pilihanStatusKegiatan, type StatusKegiatan } from "@/lib/domain/kegiatan";
import { UPLOAD_RULES } from "@/lib/validation/upload";

const CATATAN_STATUS: Partial<Record<StatusKegiatan, string>> = {
  Selesai: "Tugas “Rapat Evaluasi Reka Kerja” (7 hari) dan “Unggah LPJ Kegiatan” (30 hari) dibuat otomatis untuk Ketua Reka Kerja.",
  Dibatalkan: "Kegiatan yang dibatalkan tidak dapat diaktifkan kembali.",
};

/** Ubah status Kegiatan; hanya transisi yang sah yang ditawarkan (Req 10.4). */
export function StatusKegiatanDialog({ id, nama, status }: { id: string; nama: string; status: StatusKegiatan }) {
  const pilihan = pilihanStatusKegiatan(status);
  if (pilihan.length === 0) return null;
  return (
    <FormDialog
      trigger={
        <Button variant="outline" size="sm" aria-label={`Ubah status ${nama}`}>
          <ArrowRightLeft data-icon="inline-start" aria-hidden="true" />
          Ubah status
        </Button>
      }
      title="Ubah status kegiatan"
      description={`${nama} saat ini berstatus ${status}.`}
      action={aksiUbahStatusKegiatan}
      submitLabel="Simpan status"
      hidden={{ id }}
    >
      {(e) => (
        <>
          <SelectField name="status" label="Status baru" required placeholder="Pilih status" options={pilihan.map((s) => ({ value: s, label: s }))} error={e.status} />
          <p className="text-xs text-muted-foreground">{pilihan.map((s) => CATATAN_STATUS[s]).filter(Boolean).join(" ") || "Status berubah sesuai urutan kegiatan."}</p>
        </>
      )}
    </FormDialog>
  );
}

/** Laporan perkembangan beserta foto opsional untuk Kegiatan_Berlangsung (Req 10.6). */
export function LaporanDialog({ kegiatanId, nama }: { kegiatanId: string; nama: string }) {
  return (
    <FormDialog
      className="sm:max-w-lg"
      trigger={
        <Button size="sm" aria-label={`Tulis laporan ${nama}`}>
          <Megaphone data-icon="inline-start" aria-hidden="true" />
          Tulis laporan
        </Button>
      }
      title="Laporan perkembangan"
      description={`${nama}. Laporan tampil di linimasa Portal Pengurus dan Portal Pembina.`}
      action={aksiTambahLaporan}
      submitLabel="Kirim laporan"
      hidden={{ kegiatanId }}
    >
      {(e) => (
        <>
          <TextareaField name="teks" label="Perkembangan terbaru" required rows={4} maxLength={1500} error={e.teks} placeholder="Apa yang sudah dikerjakan, kendala, dan rencana berikutnya" />
          <div className="flex flex-col gap-1">
            <FileUploadLangsung kategori="bukti" name="foto" label="Foto (opsional)" accept={[".jpg", ".jpeg", ".png"]} maxSizeBytes={UPLOAD_RULES.bukti.maxBytes} description="JPG atau PNG, maksimal 5 MB." />
            {e.foto ? <p className="text-sm text-danger-text">{e.foto}</p> : null}
          </div>
        </>
      )}
    </FormDialog>
  );
}

/** Tunjuk Delegasi_Racana; sistem membuat Tugas “Unggah LPJ Delegasi” 21 hari setelah kegiatan selesai (Req 10.7). */
export function DelegasiDialog({ anggota }: { anggota: readonly { id: string; nama: string }[] }) {
  return (
    <FormDialog
      className="sm:max-w-lg"
      trigger={
        <Button>
          <UserPlus data-icon="inline-start" aria-hidden="true" />
          Tunjuk delegasi
        </Button>
      }
      title="Tunjuk Delegasi Racana"
      description="Anggota yang ditunjuk menerima notifikasi dan Tugas “Unggah LPJ Delegasi” bertenggat 21 hari setelah kegiatan selesai."
      action={aksiTambahDelegasi}
      submitLabel="Tunjuk delegasi"
    >
      {(e) => (
        <>
          <TextField name="namaKegiatanLuar" label="Kegiatan luar" required maxLength={200} error={e.namaKegiatanLuar} placeholder="Mis. Jambore Nasional Penegak dan Pandega" />
          <SelectField name="anggotaId" label="Anggota delegasi" required placeholder="Pilih Anggota" options={anggota.map((a) => ({ value: a.id, label: a.nama }))} error={e.anggotaId} />
          <TextField name="tanggalSelesai" label="Tanggal selesai kegiatan" type="date" required error={e.tanggalSelesai} />
        </>
      )}
    </FormDialog>
  );
}
