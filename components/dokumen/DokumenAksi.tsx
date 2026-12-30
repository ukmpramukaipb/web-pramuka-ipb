"use client";

import { FilePlus2, FileUp, Mail, Paperclip, Upload } from "lucide-react";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { FileUploadLangsung } from "@/components/patterns/FileUploadLangsung";
import { Button } from "@/components/ui/button";
import { aksiBuatSuratKeluar, aksiCatatSuratMasuk, aksiLampirkanBerkasSurat, aksiUnggahDokumen, aksiUnggahLpj } from "@/lib/actions/dokumen";
import { acceptAttribute, UPLOAD_RULES } from "@/lib/validation/upload";

interface Opsi {
  value: string;
  label: string;
}

export interface OpsiFormDokumen {
  periode: readonly { id: string; nama: string }[];
  periodeAktifId: string | null;
  /** Bidang yang boleh dipilih pengunggah (Kepala_Bidang hanya bidangnya). */
  bidang: readonly { id: string; nama: string }[];
  kegiatan: readonly { id: string; nama: string }[];
  jenis: readonly Opsi[];
  tingkat: readonly Opsi[];
}

const BERKAS_DOKUMEN = acceptAttribute("dokumen").split(",");

function KolomBerkas({ wajib, galat, label = "Berkas" }: { wajib?: boolean; galat?: string; label?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <FileUploadLangsung kategori="dokumen" name="berkas" label={label} required={wajib} accept={BERKAS_DOKUMEN} maxSizeBytes={UPLOAD_RULES.dokumen.maxBytes} description="PDF, DOCX, XLSX, PPTX, JPG, atau PNG, maksimal 25 MB." />
      {galat ? <p className="text-sm text-danger-text">{galat}</p> : null}
    </div>
  );
}

/** Unggah dokumen arsip: judul, jenis, Periode, dan tingkat akses wajib (Req 26.2). */
export function UnggahDokumenDialog({ opsi }: { opsi: OpsiFormDokumen }) {
  return (
    <FormDialog
      className="sm:max-w-xl"
      trigger={
        <Button>
          <Upload data-icon="inline-start" aria-hidden="true" />
          Unggah dokumen
        </Button>
      }
      title="Unggah dokumen"
      description="Dokumen masuk arsip Periode yang dipilih. Tingkat akses menentukan siapa yang dapat menemukan dan membukanya."
      action={aksiUnggahDokumen}
      submitLabel="Unggah dokumen"
      pendingText="Mengunggah…"
    >
      {(e) => (
        <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto px-1 py-1">
          <TextField name="judul" label="Judul dokumen" required maxLength={200} autoComplete="off" placeholder="Mis. LPJ Bakti Desa Cibanteng" error={e.judul} />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField name="jenis" label="Jenis" required placeholder="Pilih jenis" options={opsi.jenis} error={e.jenis} />
            <SelectField name="tingkatAkses" label="Tingkat akses" required placeholder="Pilih tingkat akses" options={opsi.tingkat} defaultValue="Pengurus" error={e.tingkatAkses} />
          </div>
          <SelectField name="periodeId" label="Periode" required placeholder="Pilih Periode" defaultValue={opsi.periodeAktifId} options={opsi.periode.map((p) => ({ value: p.id, label: `Periode ${p.nama}` }))} error={e.periodeId} />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField name="bidangId" label="Bidang" allowEmpty="Tanpa bidang" options={opsi.bidang.map((b) => ({ value: b.id, label: b.nama }))} error={e.bidangId} />
            <SelectField name="kegiatanId" label="Kegiatan" allowEmpty="Tanpa kegiatan" options={opsi.kegiatan.map((k) => ({ value: k.id, label: k.nama }))} error={e.kegiatanId} />
          </div>
          <TextareaField name="keterangan" label="Keterangan (opsional)" rows={2} maxLength={500} description="Ikut dicari saat pencarian kata kunci." error={e.keterangan} />
          <KolomBerkas wajib galat={e.berkas} />
        </div>
      )}
    </FormDialog>
  );
}

/** Penerima Tugas "Unggah LPJ" mengunggah LPJ; Tugas menunggu verifikasi Sekretaris (Req 26.5). */
export function UnggahLpjDialog({ tugasId, judul }: { tugasId: string; judul: string }) {
  return (
    <FormDialog
      trigger={
        <Button size="sm" aria-label={`Unggah LPJ: ${judul}`}>
          <FileUp data-icon="inline-start" aria-hidden="true" />
          Unggah LPJ
        </Button>
      }
      title="Unggah LPJ"
      description={`${judul}. LPJ diarsipkan khusus pengurus dan tugas menunggu verifikasi Sekretaris.`}
      action={aksiUnggahLpj}
      submitLabel="Unggah LPJ"
      pendingText="Mengunggah…"
      hidden={{ tugasId }}
    >
      {(e) => (
        <>
          <KolomBerkas wajib galat={e.berkas} label="Berkas LPJ" />
          <TextareaField name="keterangan" label="Catatan untuk Sekretaris (opsional)" rows={2} maxLength={500} error={e.keterangan} />
        </>
      )}
    </FormDialog>
  );
}

/** Surat Keluar: nomor dibuat sistem dalam transaksi basis data sesuai format Admin Sistem (Req 26.4). */
export function SuratKeluarDialog({ opsi, nomorBerikut, formatNomor }: { opsi: OpsiFormDokumen; nomorBerikut: string | null; formatNomor: string }) {
  return (
    <FormDialog
      className="sm:max-w-xl"
      trigger={
        <Button>
          <FilePlus2 data-icon="inline-start" aria-hidden="true" />
          Buat Surat Keluar
        </Button>
      }
      title="Buat Surat Keluar"
      description={
        nomorBerikut ? (
          <>
            Nomor berikutnya <span className="nums font-mono font-semibold text-foreground">{nomorBerikut}</span>, diberikan otomatis saat disimpan.
          </>
        ) : (
          `Format nomor “${formatNomor}” belum valid. Hubungi Admin Sistem.`
        )
      }
      action={aksiBuatSuratKeluar}
      submitLabel="Terbitkan nomor surat"
      pendingText="Membuat nomor…"
    >
      {(e) => (
        <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto px-1 py-1">
          <TextField name="perihal" label="Perihal" required maxLength={200} autoComplete="off" placeholder="Mis. Permohonan izin penggunaan lapangan" error={e.perihal} />
          <TextField name="tujuan" label="Kepada" required maxLength={160} autoComplete="off" placeholder="Mis. Kepala Desa Cibanteng" error={e.tujuan} />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField name="tingkatAkses" label="Tingkat akses" defaultValue="Pengurus" options={opsi.tingkat} error={e.tingkatAkses} />
            <SelectField name="kegiatanId" label="Kegiatan" allowEmpty="Tanpa kegiatan" options={opsi.kegiatan.map((k) => ({ value: k.id, label: k.nama }))} error={e.kegiatanId} />
          </div>
          <TextareaField name="catatan" label="Catatan (opsional)" rows={2} maxLength={500} error={e.catatan} />
          <KolomBerkas galat={e.berkas} label="Berkas surat (opsional)" />
        </div>
      )}
    </FormDialog>
  );
}

/** Catat Surat Masuk beserta pindaiannya. */
export function SuratMasukDialog({ tingkat }: { tingkat: readonly Opsi[] }) {
  return (
    <FormDialog
      className="sm:max-w-xl"
      trigger={
        <Button variant="outline">
          <Mail data-icon="inline-start" aria-hidden="true" />
          Catat Surat Masuk
        </Button>
      }
      title="Catat Surat Masuk"
      description="Surat dari pihak luar diarsipkan bersama pindaiannya. Surat Masuk tidak diberi nomor otomatis."
      action={aksiCatatSuratMasuk}
      submitLabel="Catat surat"
      pendingText="Mencatat…"
    >
      {(e) => (
        <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto px-1 py-1">
          <TextField name="perihal" label="Perihal" required maxLength={200} autoComplete="off" error={e.perihal} />
          <TextField name="pengirim" label="Pengirim" required maxLength={160} autoComplete="off" placeholder="Mis. Kwartir Cabang Bogor" error={e.pengirim} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="nomorAsal" label="Nomor surat asal (opsional)" maxLength={80} autoComplete="off" error={e.nomorAsal} />
            <SelectField name="tingkatAkses" label="Tingkat akses" defaultValue="Pengurus" options={tingkat} error={e.tingkatAkses} />
          </div>
          <KolomBerkas wajib galat={e.berkas} label="Pindaian surat" />
        </div>
      )}
    </FormDialog>
  );
}

/** Lampirkan berkas pada surat yang sudah bernomor tetapi belum memiliki berkas. */
export function LampirkanBerkasSuratDialog({ id, ringkas }: { id: string; ringkas: string }) {
  return (
    <FormDialog
      trigger={
        <Button variant="outline" size="sm" aria-label={`Lampirkan berkas: ${ringkas}`}>
          <Paperclip data-icon="inline-start" aria-hidden="true" />
          Lampirkan berkas
        </Button>
      }
      title="Lampirkan berkas surat"
      description={ringkas}
      action={aksiLampirkanBerkasSurat}
      submitLabel="Lampirkan"
      pendingText="Mengunggah…"
      hidden={{ id }}
    >
      {(e) => <KolomBerkas wajib galat={e.berkas} />}
    </FormDialog>
  );
}
