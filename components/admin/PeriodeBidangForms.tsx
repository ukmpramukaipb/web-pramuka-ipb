"use client";

import { CalendarPlus, Lock, Pencil, Plus, TriangleAlert } from "lucide-react";
import { SelectField, TextField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { aksiBuatPeriode, aksiTambahBidang, aksiUbahBidang } from "@/lib/actions/admin";

/** Cara lanjutan (tanpa menyusun pengurus). Cara utama: wizard Ganti Kepengurusan. */
export function BuatPeriodeDialog({ saran, periodeAktif }: { saran: { nama: string; mulai: string; selesai: string }; periodeAktif: string | null }) {
  return (
    <FormDialog
      trigger={
        <Button variant="outline" size="sm">
          <CalendarPlus data-icon="inline-start" aria-hidden="true" />
          Buat periode kosong
        </Button>
      }
      title="Buat periode kosong (cara lanjutan)"
      action={aksiBuatPeriode}
      submitLabel="Ya, buat dan aktifkan sekarang"
      submitVariant="destructive"
      pendingText="Membuat Periode…"
      className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
    >
      {(e) => (
        <>
          <Alert>
            <TriangleAlert aria-hidden="true" />
            <AlertTitle>Biasanya Anda tidak memerlukan ini</AlertTitle>
            <AlertDescription>
              <p>Pakai Ganti Kepengurusan agar pengurus baru langsung tersusun. Cara ini tidak bisa dibatalkan:</p>
              <ul className="mt-1 ml-4 list-disc">
                <li>Periode baru langsung aktif{periodeAktif ? ` menggantikan ${periodeAktif}` : ""}.</li>
                <li>Semua Peran kepengurusan berakhir hari ini. Peran Anggota, Pembina, dan Admin Sistem tetap.</li>
                <li>Bidang disalin tanpa kepala, jadi halaman Struktur kosong sampai pengurus diisi satu per satu.</li>
              </ul>
            </AlertDescription>
          </Alert>
          <TextField name="nama" label="Nama periode" required defaultValue={saran.nama} description="Format tahun kepengurusan, mis. 2026/2027." error={e.nama} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="mulai" label="Mulai" type="date" required defaultValue={saran.mulai} error={e.mulai} />
            <TextField name="selesai" label="Selesai" type="date" required defaultValue={saran.selesai} error={e.selesai} />
          </div>
        </>
      )}
    </FormDialog>
  );
}

type Opsi = { value: string; label: string };

export function TambahBidangDialog({ periodeId, periodeNama, kandidat }: { periodeId: string; periodeNama: string; kandidat: Opsi[] }) {
  return (
    <FormDialog
      trigger={
        <Button>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Tambah Bidang
        </Button>
      }
      title={`Tambah Bidang · Periode ${periodeNama}`}
      description="Kepala bidang yang dipilih langsung mendapat hak Kepala Bidang bila sudah punya akun."
      action={aksiTambahBidang}
      submitLabel="Tambah Bidang"
      hidden={{ periodeId }}
    >
      {(e) => (
        <>
          <TextField name="nama" label="Nama bidang" required placeholder="Pengabdian pada Masyarakat" error={e.nama} />
          <SelectField name="kepalaAnggotaId" label="Kepala bidang" options={kandidat} allowEmpty="Belum ditentukan" error={e.kepalaAnggotaId} />
          <details className="rounded-lg bg-surface-2 px-4 py-3 text-sm" open={e.kode ? true : undefined}>
            <summary className="min-h-6 cursor-pointer font-medium text-label">Pengaturan lanjutan</summary>
            <div className="mt-3">
              <TextField
                name="kode"
                label="Kode sistem (boleh dikosongkan)"
                placeholder="dibuat otomatis dari nama"
                spellCheck={false}
                autoComplete="off"
                description="Kosongkan saja. Kode dipakai aplikasi di belakang layar dan tidak bisa diubah setelah disimpan."
                error={e.kode}
              />
            </div>
          </details>
        </>
      )}
    </FormDialog>
  );
}

export function UbahBidangDialog({
  bidang,
  kandidat,
  periodeAktif,
}: {
  bidang: { id: string; nama: string; kode: string; kepalaAnggotaId: string | null; kodeSistem: boolean };
  kandidat: Opsi[];
  periodeAktif: boolean;
}) {
  return (
    <FormDialog
      trigger={
        <Button variant="outline" size="sm" aria-label={`Ubah ${bidang.nama}`}>
          <Pencil data-icon="inline-start" aria-hidden="true" />
          Ubah
        </Button>
      }
      title={`Ubah ${bidang.nama}`}
      description={
        periodeAktif
          ? "Mengganti kepala bidang di sini sekaligus memindahkan hak Kepala Bidang ke orang yang baru."
          : "Periode ini tidak aktif, jadi hanya struktur yang berubah; hak akses tidak ikut berubah."
      }
      action={aksiUbahBidang}
      submitLabel="Simpan"
      hidden={{ id: bidang.id }}
    >
      {(e) => (
        <>
          <TextField name="nama" label="Nama bidang" required defaultValue={bidang.nama} error={e.nama} />
          <SelectField name="kepalaAnggotaId" label="Kepala bidang" options={kandidat} defaultValue={bidang.kepalaAnggotaId} allowEmpty="Belum ditentukan" error={e.kepalaAnggotaId} />
          {bidang.kodeSistem ? (
            <p className="flex gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-sm text-label">
              <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              Bidang ini dipakai untuk hak kelola berita, galeri, dan permintaan desain. Kodenya terkunci agar hak itu tidak hilang.
            </p>
          ) : null}
        </>
      )}
    </FormDialog>
  );
}
