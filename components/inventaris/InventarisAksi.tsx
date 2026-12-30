"use client";

import { CircleCheck, CircleX, HandHelping, PackagePlus, Pencil, Undo2 } from "lucide-react";
import { ActionForm, SelectField, SubmitButton, TextareaField, TextField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { FileUploadLangsung } from "@/components/patterns/FileUploadLangsung";
import { Button } from "@/components/ui/button";
import { aksiAjukanPinjam, aksiKembalikanBarang, aksiPutuskanPinjam, aksiTambahBarang, aksiUbahBarang } from "@/lib/actions/inventaris";
import { KONDISI_BARANG, LABEL_KONDISI_BARANG } from "@/lib/domain/inventaris";
import { acceptAttribute, UPLOAD_RULES } from "@/lib/validation/upload";

export interface BarangForm {
  id: string;
  kode: string;
  nama: string;
  kategori: string;
  jumlahTotal: number;
  kondisi: (typeof KONDISI_BARANG)[number];
  lokasi: string | null;
}

const OPSI_KONDISI = KONDISI_BARANG.map((k) => ({ value: k, label: LABEL_KONDISI_BARANG[k] }));
const FOTO = acceptAttribute("inventaris").split(",");

/** Tambah atau ubah data barang: kode, nama, kategori, jumlah, kondisi, lokasi, dan foto (Req 27.1). */
export function BarangDialog({ barang, kategori }: { barang?: BarangForm; kategori: readonly string[] }) {
  const ubah = Boolean(barang);
  return (
    <FormDialog
      className="sm:max-w-xl"
      trigger={
        ubah ? (
          <Button variant="outline" size="sm" aria-label={`Ubah barang ${barang!.nama}`}>
            <Pencil data-icon="inline-start" aria-hidden="true" />
            Ubah
          </Button>
        ) : (
          <Button>
            <PackagePlus data-icon="inline-start" aria-hidden="true" />
            Tambah barang
          </Button>
        )
      }
      title={ubah ? "Ubah data barang" : "Tambah barang"}
      description={ubah ? "Jumlah tidak boleh lebih kecil dari yang sedang dipinjam atau diajukan." : "Barang baru langsung tersedia untuk dipinjam Anggota."}
      action={ubah ? aksiUbahBarang : aksiTambahBarang}
      submitLabel={ubah ? "Simpan perubahan" : "Tambah barang"}
      hidden={barang ? { id: barang.id } : undefined}
    >
      {(e) => (
        <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto px-1 py-1">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="kode" label="Kode" required maxLength={30} autoComplete="off" defaultValue={barang?.kode} placeholder="Mis. TND-004" error={e.kode} />
            <TextField name="jumlahTotal" label="Jumlah total" required inputMode="numeric" autoComplete="off" defaultValue={barang ? String(barang.jumlahTotal) : undefined} error={e.jumlahTotal} />
          </div>
          <TextField name="nama" label="Nama barang" required maxLength={120} autoComplete="off" defaultValue={barang?.nama} error={e.nama} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="kategori" label="Kategori" required maxLength={60} autoComplete="off" defaultValue={barang?.kategori} list="kategori-barang" placeholder="Mis. Perkemahan" error={e.kategori} />
            <SelectField name="kondisi" label="Kondisi" required defaultValue={barang?.kondisi ?? "Baik"} options={OPSI_KONDISI} error={e.kondisi} />
          </div>
          <datalist id="kategori-barang">
            {kategori.map((k) => (
              <option key={k} value={k} />
            ))}
          </datalist>
          <TextField name="lokasi" label="Lokasi simpan (opsional)" maxLength={120} autoComplete="off" defaultValue={barang?.lokasi ?? undefined} error={e.lokasi} />
          <div className="flex flex-col gap-1">
            <FileUploadLangsung kategori="inventaris" name="foto" label="Foto barang (opsional)" accept={FOTO} maxSizeBytes={UPLOAD_RULES.inventaris.maxBytes} description="JPG atau PNG, maksimal 5 MB." />
            {e.foto ? <p className="text-sm text-danger-text">{e.foto}</p> : null}
          </div>
        </div>
      )}
    </FormDialog>
  );
}

/** Anggota mengajukan pinjam; melebihi jumlah tersedia ditolak beserta jumlah tersedianya (Req 27.2, 27.3). */
export function AjukanPinjamDialog({ barangId, nama, tersedia, hari }: { barangId: string; nama: string; tersedia: number; hari: string }) {
  return (
    <FormDialog
      trigger={
        <Button size="sm" aria-label={`Pinjam ${nama}`}>
          <HandHelping data-icon="inline-start" aria-hidden="true" />
          Pinjam
        </Button>
      }
      title={`Pinjam ${nama}`}
      description={`Tersedia hari ini: ${tersedia}. Sekretaris memutuskan setelah pengajuan masuk.`}
      action={aksiAjukanPinjam}
      submitLabel="Ajukan pinjam"
      pendingText="Mengajukan…"
      hidden={{ barangId }}
    >
      {(e) => (
        <>
          <TextField name="jumlah" label="Jumlah" required inputMode="numeric" autoComplete="off" defaultValue="1" error={e.jumlah} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="tglPinjam" label="Tanggal pinjam" type="date" required min={hari} defaultValue={hari} error={e.tglPinjam} />
            <TextField name="tglKembali" label="Tanggal kembali" type="date" required min={hari} defaultValue={hari} error={e.tglKembali} />
          </div>
          <TextareaField name="keperluan" label="Keperluan" required rows={2} maxLength={300} placeholder="Mis. Latihan navigasi darat angkatan 2025" error={e.keperluan} />
        </>
      )}
    </FormDialog>
  );
}

/** Sekretaris menyetujui (langsung) atau menolak (dengan konfirmasi) pengajuan pinjam. */
export function PutusanPinjamAksi({ id, ringkas }: { id: string; ringkas: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ActionForm action={aksiPutuskanPinjam} errorDisplay="toast">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="keputusan" value="setujui" />
        <SubmitButton size="sm" pendingText="Menyetujui…" icon={<CircleCheck data-icon="inline-start" aria-hidden="true" />} aria-label={`Setujui peminjaman ${ringkas}`}>
          Setujui
        </SubmitButton>
      </ActionForm>
      <FormDialog
        trigger={
          <Button size="sm" variant="destructive-subtle" aria-label={`Tolak peminjaman ${ringkas}`}>
            <CircleX data-icon="inline-start" aria-hidden="true" />
            Tolak
          </Button>
        }
        title="Tolak peminjaman ini?"
        description={`Pengajuan pinjam ${ringkas} ditolak dan peminjam diberi tahu. Keputusan ini tidak bisa diubah; peminjam perlu mengajukan lagi bila masih perlu.`}
        action={aksiPutuskanPinjam}
        submitLabel="Ya, tolak peminjaman"
        submitVariant="destructive"
        pendingText="Menolak…"
        hidden={{ id, keputusan: "tolak" }}
      />
    </div>
  );
}

/** Catat pengembalian barang (Req 27.5). Tidak bisa dibatalkan, jadi ditanyakan dulu. */
export function KembalikanButton({ id, ringkas }: { id: string; ringkas: string }) {
  return (
    <FormDialog
      trigger={
        <Button size="sm" variant="outline" aria-label={`Catat kembali ${ringkas}`}>
          <Undo2 data-icon="inline-start" aria-hidden="true" />
          Catat kembali
        </Button>
      }
      title="Catat barang sudah kembali?"
      description={`Pinjaman ${ringkas} dicatat selesai hari ini: stoknya tersedia lagi untuk dipinjam dan peminjam diberi tahu. Catatan ini tidak bisa dibatalkan.`}
      action={aksiKembalikanBarang}
      submitLabel="Ya, catat sudah kembali"
      pendingText="Mencatat…"
      hidden={{ id }}
    />
  );
}
