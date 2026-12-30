"use client";

import { Ban, Paperclip, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { FileUploadLangsung } from "@/components/patterns/FileUploadLangsung";
import { Button } from "@/components/ui/button";
import { aksiBatalkanTransaksi, aksiCatatTransaksi, aksiLampirkanBukti, aksiUbahTransaksi } from "@/lib/actions/keuangan";
import { KATEGORI_PEMASUKAN, KATEGORI_PENGELUARAN } from "@/lib/validation/keuangan";
import { acceptAttribute, UPLOAD_RULES } from "@/lib/validation/upload";
import { KonfirmasiNegatif } from "./KonfirmasiNegatif";

const AKSEPTASI = acceptAttribute("bukti").split(",");
const opsiKategori = (jenis: string) => (jenis === "Pemasukan" ? KATEGORI_PEMASUKAN : KATEGORI_PENGELUARAN).map((k) => ({ value: k, label: k }));

export interface OpsiTransaksi {
  bukuKas: readonly { id: string; nama: string }[];
  kegiatan: readonly { id: string; nama: string }[];
  /** Tanggal hari ini (WIB) `YYYY-MM-DD`, dihitung server agar tidak berbeda saat hidrasi. */
  hari: string;
}

function BuktiField({ error, deskripsi }: { error?: string; deskripsi: string }) {
  return (
    <div className="flex flex-col gap-1">
      <FileUploadLangsung kategori="bukti" name="bukti" label="Bukti transaksi" accept={AKSEPTASI} maxSizeBytes={UPLOAD_RULES.bukti.maxBytes} description={deskripsi} />
      {error ? <p className="text-sm text-danger-text">{error}</p> : null}
    </div>
  );
}

function IsiFormTransaksi({ opsi, e }: { opsi: OpsiTransaksi; e: Record<string, string> }) {
  const [jenis, setJenis] = useState("Pengeluaran");
  return (
    <div className="flex max-h-[62vh] flex-col gap-4 overflow-y-auto px-1 py-1">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField name="jenis" label="Jenis" required defaultValue="Pengeluaran" onValueChange={setJenis} options={[{ value: "Pengeluaran", label: "Pengeluaran" }, { value: "Pemasukan", label: "Pemasukan" }]} error={e.jenis} />
        <SelectField name="bukuKasId" label="Buku kas" required placeholder="Pilih buku kas" options={opsi.bukuKas.map((b) => ({ value: b.id, label: b.nama }))} error={e.bukuKasId} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="tanggal" label="Tanggal" type="date" required defaultValue={opsi.hari} error={e.tanggal} />
        <TextField name="nominal" label="Nominal (Rp)" required inputMode="numeric" autoComplete="off" placeholder="150000" error={e.nominal} description="Bilangan bulat rupiah, mis. 150000." />
      </div>
      <SelectField key={jenis} name="kategori" label="Kategori" required placeholder="Pilih kategori" options={opsiKategori(jenis)} error={e.kategori} />
      <TextareaField name="keterangan" label="Keterangan" required rows={2} maxLength={300} error={e.keterangan} placeholder="Mis. Konsumsi latihan rutin Sabtu" />
      <SelectField name="kegiatanId" label="Kegiatan terkait" allowEmpty="Tanpa kegiatan" options={opsi.kegiatan.map((k) => ({ value: k.id, label: k.nama }))} error={e.kegiatanId} />
      <BuktiField error={e.bukti} deskripsi={jenis === "Pengeluaran" ? "Pengeluaran tanpa bukti ditandai “Bukti belum lengkap” dan masuk daftar tunggakan." : "Opsional untuk pemasukan."} />
      <KonfirmasiNegatif pesan={e.konfirmasiNegatif} />
    </div>
  );
}

/** Dialog pencatatan Transaksi baru (Req 17.1, 17.2, 17.5, 17.7). */
export function CatatTransaksiDialog({ opsi }: { opsi: OpsiTransaksi }) {
  return (
    <FormDialog
      className="sm:max-w-xl"
      trigger={
        <Button>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Catat transaksi
        </Button>
      }
      title="Catat transaksi"
      description="Saldo buku kas dihitung otomatis dari seluruh transaksi."
      action={aksiCatatTransaksi}
      submitLabel="Simpan transaksi"
    >
      {(e) => <IsiFormTransaksi opsi={opsi} e={e} />}
    </FormDialog>
  );
}

export interface TransaksiUbah {
  id: string;
  jenis: string;
  tanggal: string;
  nominal: number;
  kategori: string;
  keterangan: string;
  kegiatanId: string | null;
}

/** Ubah Transaksi: alasan wajib, nilai sebelum dan sesudah masuk Log Audit (Req 17.4). */
export function UbahTransaksiDialog({ nilai, kegiatan }: { nilai: TransaksiUbah; kegiatan: OpsiTransaksi["kegiatan"] }) {
  return (
    <FormDialog
      className="sm:max-w-xl"
      trigger={
        <Button variant="ghost" size="sm" aria-label={`Ubah transaksi ${nilai.keterangan}`}>
          <Pencil data-icon="inline-start" aria-hidden="true" />
          Ubah
        </Button>
      }
      title="Ubah transaksi"
      description="Perubahan tercatat di Log Audit beserta nilai sebelum dan sesudahnya."
      action={aksiUbahTransaksi}
      submitLabel="Simpan perubahan"
      hidden={{ id: nilai.id }}
    >
      {(e) => (
        <div className="flex max-h-[62vh] flex-col gap-4 overflow-y-auto px-1 py-1">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="tanggal" label="Tanggal" type="date" required defaultValue={nilai.tanggal} error={e.tanggal} />
            <TextField name="nominal" label="Nominal (Rp)" required inputMode="numeric" autoComplete="off" defaultValue={String(nilai.nominal)} error={e.nominal} />
          </div>
          <SelectField name="kategori" label="Kategori" required defaultValue={nilai.kategori} options={opsiKategori(nilai.jenis)} error={e.kategori} />
          <TextareaField name="keterangan" label="Keterangan" required rows={2} maxLength={300} defaultValue={nilai.keterangan} error={e.keterangan} />
          <SelectField name="kegiatanId" label="Kegiatan terkait" allowEmpty="Tanpa kegiatan" defaultValue={nilai.kegiatanId} options={kegiatan.map((k) => ({ value: k.id, label: k.nama }))} error={e.kegiatanId} />
          <TextareaField name="alasan" label="Alasan perubahan" required rows={2} maxLength={500} error={e.alasan} placeholder="Mis. salah ketik nominal" />
          <KonfirmasiNegatif pesan={e.konfirmasiNegatif} />
        </div>
      )}
    </FormDialog>
  );
}

/** Batalkan Transaksi dengan alasan wajib; saldo dihitung ulang tanpa transaksi ini (Req 17.4, 17.6). */
export function BatalkanTransaksiDialog({ id, ringkas }: { id: string; ringkas: string }) {
  return (
    <FormDialog
      trigger={
        <Button variant="ghost" size="sm" aria-label={`Batalkan transaksi ${ringkas}`}>
          <Ban data-icon="inline-start" aria-hidden="true" />
          Batalkan
        </Button>
      }
      title="Batalkan transaksi ini?"
      description={`${ringkas}. Transaksi tidak dihapus; ia ditandai batal dan tidak lagi dihitung dalam saldo.`}
      action={aksiBatalkanTransaksi}
      submitLabel="Batalkan transaksi"
      submitVariant="destructive"
      hidden={{ id }}
    >
      {(e) => <TextareaField name="alasan" label="Alasan pembatalan" required rows={3} maxLength={500} error={e.alasan} placeholder="Mis. transaksi tercatat dua kali" />}
    </FormDialog>
  );
}

/** Lampirkan bukti pada Pengeluaran yang bukti belum lengkap (Req 17.2, 17.7). */
export function LampirkanBuktiDialog({ id, ringkas }: { id: string; ringkas: string }) {
  return (
    <FormDialog
      trigger={
        <Button variant="outline" size="sm" aria-label={`Lampirkan bukti ${ringkas}`}>
          <Paperclip data-icon="inline-start" aria-hidden="true" />
          Lampirkan bukti
        </Button>
      }
      title="Lampirkan bukti"
      description={ringkas}
      action={aksiLampirkanBukti}
      submitLabel="Simpan bukti"
      hidden={{ id }}
    >
      {(e) => <BuktiField error={e.bukti} deskripsi="JPG, PNG, atau PDF, maksimal 5 MB." />}
    </FormDialog>
  );
}
