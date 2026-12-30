"use client";

import { Banknote, CircleCheck, CircleX, HandHeart, Lock, LockOpen, Paperclip, Pencil, Plus, QrCode, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { PilihanKartu } from "@/components/admin/PilihanKartu";
import { PilihBanyakOrang } from "@/components/admin/PilihOrang";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { FileUploadLangsung } from "@/components/patterns/FileUploadLangsung";
import { Button } from "@/components/ui/button";
import { FieldDescription, FieldError } from "@/components/ui/field";
import {
  aksiAturStatusTagihan,
  aksiBebaskanTagihan,
  aksiBuatTagihan,
  aksiHapusQris,
  aksiHapusTagihan,
  aksiLunasTanpaKlaim,
  aksiSimpanQris,
  aksiUbahTagihan,
  aksiVerifikasiTagihan,
} from "@/lib/actions/keuangan";
import { LABEL_JENJANG } from "@/lib/domain/jenjang";
import { fmtRupiah } from "@/lib/format";
import type { InfoQris, OpsiAnggotaTagihan, TagihanItem } from "@/lib/services/keuangan/tagihan";
import { JENJANG_TAGIHAN } from "@/lib/validation/keuangan-tagihan";
import { acceptAttribute, UPLOAD_RULES } from "@/lib/validation/upload";

type BukuKas = readonly { id: string; nama: string }[];
const opsiBuku = (b: BukuKas) => b.map((x) => ({ value: x.id, label: x.nama }));

/* ---------------- QRIS ---------------- */

/** Pasang atau ganti QRIS statis (gambar + nama penerima + catatan). Gambar wajib saat pertama dipasang. */
export function QrisFormDialog({ qris }: { qris: InfoQris | null }) {
  return (
    <FormDialog
      trigger={
        <Button variant={qris ? "outline" : "default"}>
          <QrCode data-icon="inline-start" aria-hidden="true" />
          {qris ? "Ganti QRIS" : "Pasang QRIS"}
        </Button>
      }
      title={qris ? "Ganti QRIS" : "Pasang QRIS"}
      description="Satu QRIS statis untuk semua tagihan dan iuran. Anggota memindai QRIS ini lalu mengetik nominal sendiri."
      action={aksiSimpanQris}
      submitLabel="Simpan QRIS"
    >
      {(e) => (
        <>
          <div className="flex flex-col gap-1">
            <FileUploadLangsung
              kategori="qris"
              name="qris"
              label={qris ? "Gambar QRIS baru (kosongkan bila hanya mengubah teks)" : "Gambar QRIS"}
              required={!qris}
              accept={acceptAttribute("qris").split(",")}
              maxSizeBytes={UPLOAD_RULES.qris.maxBytes}
              description="JPG atau PNG, maksimal 2 MB. Unduh gambar QRIS statis dari aplikasi merchant Anda, lalu potong agar hanya kodenya yang terlihat."
            />
            {e.qris ? <p className="text-sm text-danger-text">{e.qris}</p> : null}
          </div>
          <TextField name="namaPenerima" label="Nama penerima (boleh dikosongkan)" maxLength={80} defaultValue={qris?.namaPenerima ?? ""} error={e.namaPenerima} description="Ditampilkan di bawah kode, mis. nama merchant di aplikasi pembayaran." placeholder="Mis. RACANA IPB" />
          <TextareaField name="catatan" label="Catatan pembayaran (boleh dikosongkan)" rows={2} maxLength={300} defaultValue={qris?.catatan ?? ""} error={e.catatan} placeholder="Mis. Tulis nama dan judul tagihan di kolom catatan saat membayar." />
        </>
      )}
    </FormDialog>
  );
}

export function HapusQrisDialog() {
  return (
    <FormDialog
      trigger={
        <Button variant="ghost">
          <Trash2 data-icon="inline-start" aria-hidden="true" />
          Hapus QRIS
        </Button>
      }
      title="Hapus QRIS?"
      description="Anggota tidak bisa membayar lewat QRIS sampai Anda memasang QRIS baru. Tagihan dan klaim yang ada tidak berubah."
      action={aksiHapusQris}
      submitLabel="Hapus QRIS"
      submitVariant="destructive"
      pendingText="Menghapus…"
    />
  );
}

/* ---------------- Buat dan ubah tagihan ---------------- */

function IsiTagihanBaru({ e, bukuKas, opsiAnggota, hari }: { e: Record<string, string>; bukuKas: BukuKas; opsiAnggota: readonly OpsiAnggotaTagihan[]; hari: string }) {
  const [sasaran, setSasaran] = useState<"semua" | "jenjang" | "pilihan">("semua");
  const [jenjang, setJenjang] = useState("");
  const [pilihan, setPilihan] = useState<string[]>([]);
  const perJenjang = useMemo(() => Object.fromEntries(JENJANG_TAGIHAN.map((j) => [j, opsiAnggota.filter((a) => a.jenjang === j).length])) as Record<(typeof JENJANG_TAGIHAN)[number], number>, [opsiAnggota]);
  const jumlah = sasaran === "semua" ? opsiAnggota.length : sasaran === "jenjang" ? (perJenjang[jenjang as keyof typeof perJenjang] ?? 0) : pilihan.length;
  return (
    <div className="flex max-h-[62vh] flex-col gap-4 overflow-y-auto px-1 py-1">
      <TextField name="judul" label="Judul tagihan" required maxLength={100} error={e.judul} placeholder="Mis. Kaos angkatan 2026" />
      <TextareaField name="keterangan" label="Keterangan (boleh dikosongkan)" rows={2} maxLength={500} error={e.keterangan} placeholder="Untuk apa uangnya, kapan barang dibagikan, dan lainnya." />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="nominal" label="Nominal per anggota (Rp)" required inputMode="numeric" autoComplete="off" placeholder="85000" error={e.nominal} description="Minimal Rp1.000." />
        <TextField name="tenggat" label="Bayar paling lambat" type="date" required min={hari} error={e.tenggat} />
      </div>
      <SelectField name="bukuKasId" label="Masuk ke buku kas" required defaultValue={bukuKas.find((b) => b.nama === "Kas Induk")?.id ?? bukuKas[0]?.id} options={opsiBuku(bukuKas)} error={e.bukuKasId} description="Bisa dipilih ulang saat memverifikasi pembayaran." />
      <PilihanKartu
        name="sasaran"
        legend="Siapa yang ditagih"
        value={sasaran}
        onChange={setSasaran}
        opsi={[
          { value: "semua", judul: "Semua anggota aktif", keterangan: `${opsiAnggota.length} orang` },
          { value: "jenjang", judul: "Satu jenjang", keterangan: "Tamu Racana, Calon Pandega, atau Pandega yang aktif" },
          { value: "pilihan", judul: "Pilih anggota", keterangan: "Cari dan pilih nama satu per satu" },
        ]}
      />
      {e.sasaran ? <FieldError>{e.sasaran}</FieldError> : null}
      {sasaran === "jenjang" ? (
        <SelectField
          name="jenjang"
          label="Jenjang"
          required
          placeholder="Pilih jenjang"
          onValueChange={setJenjang}
          options={JENJANG_TAGIHAN.map((j) => ({ value: j, label: `${LABEL_JENJANG[j]} (${perJenjang[j]} orang)` }))}
          error={e.jenjang}
        />
      ) : null}
      {sasaran === "pilihan" ? (
        <div className="flex flex-col gap-2" data-invalid={e.anggotaIds ? true : undefined}>
          <p className="text-sm font-medium text-label">
            Anggota yang ditagih<span className="text-danger-text" aria-hidden="true">*</span>
          </p>
          <input type="hidden" name="anggotaIds" value={JSON.stringify(pilihan)} />
          <PilihBanyakOrang opsi={opsiAnggota} value={pilihan} onChange={setPilihan} labelAria="penerima tagihan" tombol="Tambah anggota" />
          {e.anggotaIds ? <FieldError>{e.anggotaIds}</FieldError> : <FieldDescription>Hanya anggota berstatus aktif yang bisa dipilih.</FieldDescription>}
        </div>
      ) : null}
      <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm text-label" aria-live="polite">
        Tagihan akan dikirim ke <span className="nums font-semibold text-foreground">{jumlah}</span> anggota. Mereka mendapat notifikasi, dan email bila mengaktifkan email keuangan.
      </p>
    </div>
  );
}

export function BuatTagihanDialog({ bukuKas, opsiAnggota, hari }: { bukuKas: BukuKas; opsiAnggota: readonly OpsiAnggotaTagihan[]; hari: string }) {
  return (
    <FormDialog
      className="sm:max-w-xl"
      trigger={
        <Button>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Buat tagihan
        </Button>
      }
      title="Buat tagihan"
      description="Anggota membayar lewat QRIS lalu menekan Saya sudah bayar. Anda memverifikasi setiap pembayaran."
      action={aksiBuatTagihan}
      submitLabel="Buat dan kirim tagihan"
      pendingText="Mengirim…"
    >
      {(e) => <IsiTagihanBaru e={e} bukuKas={bukuKas} opsiAnggota={opsiAnggota} hari={hari} />}
    </FormDialog>
  );
}

export function UbahTagihanDialog({ item, bukuKas }: { item: TagihanItem; bukuKas: BukuKas }) {
  return (
    <FormDialog
      className="sm:max-w-xl"
      trigger={
        <Button variant="outline">
          <Pencil data-icon="inline-start" aria-hidden="true" />
          Ubah
        </Button>
      }
      title="Ubah tagihan"
      description="Anggota yang belum membayar diberi tahu bila nominal atau tenggat berubah. Perubahan tercatat di Log Audit."
      action={aksiUbahTagihan}
      submitLabel="Simpan perubahan"
      hidden={{ id: item.id, ...(item.bolehUbahNominal ? {} : { nominal: String(item.nominal) }) }}
    >
      {(e) => (
        <div className="flex max-h-[62vh] flex-col gap-4 overflow-y-auto px-1 py-1">
          <TextField name="judul" label="Judul tagihan" required maxLength={100} defaultValue={item.judul} error={e.judul} />
          <TextareaField name="keterangan" label="Keterangan (boleh dikosongkan)" rows={2} maxLength={500} defaultValue={item.keterangan ?? ""} error={e.keterangan} />
          <div className="grid gap-4 sm:grid-cols-2">
            {item.bolehUbahNominal ? (
              <TextField name="nominal" label="Nominal per anggota (Rp)" required inputMode="numeric" autoComplete="off" defaultValue={String(item.nominal)} error={e.nominal} />
            ) : (
              <TextField
                name="nominalTampil"
                label="Nominal per anggota (Rp)"
                disabled
                defaultValue={String(item.nominal)}
                error={e.nominal}
                description="Tidak bisa diubah karena sudah ada yang membayar atau mengirim klaim."
              />
            )}
            <TextField name="tenggat" label="Bayar paling lambat" type="date" required defaultValue={item.tenggat} error={e.tenggat} />
          </div>
          <SelectField name="bukuKasId" label="Buku kas bawaan" required defaultValue={item.bukuKasId} options={opsiBuku(bukuKas)} error={e.bukuKasId} description="Pembayaran yang sudah diverifikasi tetap di buku kas lamanya." />
        </div>
      )}
    </FormDialog>
  );
}

/** Tutup (tidak menerima klaim baru) atau buka kembali tagihan. */
export function StatusTagihanDialog({ id, judul, ditutup }: { id: string; judul: string; ditutup: boolean }) {
  return ditutup ? (
    <FormDialog
      trigger={
        <Button variant="outline">
          <LockOpen data-icon="inline-start" aria-hidden="true" />
          Buka kembali
        </Button>
      }
      title="Buka kembali tagihan?"
      description={`${judul}. Anggota yang belum membayar bisa mengirim klaim bayar lagi.`}
      action={aksiAturStatusTagihan}
      submitLabel="Buka kembali"
      hidden={{ id, aksi: "buka" }}
    />
  ) : (
    <FormDialog
      trigger={
        <Button variant="outline">
          <Lock data-icon="inline-start" aria-hidden="true" />
          Tutup tagihan
        </Button>
      }
      title="Tutup tagihan?"
      description={`${judul}. Anggota tidak bisa lagi mengirim klaim bayar. Klaim yang sudah masuk tetap bisa Anda verifikasi, dan tagihan bisa dibuka kembali.`}
      action={aksiAturStatusTagihan}
      submitLabel="Tutup tagihan"
      hidden={{ id, aksi: "tutup" }}
    />
  );
}

/** Hapus tagihan yang belum punya pembayaran terverifikasi; setelah terhapus kembali ke daftar. */
export function HapusTagihanDialog({ id, judul }: { id: string; judul: string }) {
  const router = useRouter();
  return (
    <FormDialog
      trigger={
        <Button variant="destructive-subtle">
          <Trash2 data-icon="inline-start" aria-hidden="true" />
          Hapus
        </Button>
      }
      title="Hapus tagihan ini?"
      description={`${judul}. Semua baris anggota dan bukti klaim ikut terhapus dan tidak bisa dikembalikan. Anggota yang sudah mengirim klaim diberi tahu.`}
      action={aksiHapusTagihan}
      submitLabel="Hapus tagihan"
      submitVariant="destructive"
      pendingText="Menghapus…"
      hidden={{ id }}
      onSuccess={() => router.push("/pengurus/keuangan/tagihan")}
    />
  );
}

/* ---------------- Verifikasi per anggota ---------------- */

interface BarisAksi {
  /** ID baris tagihan_anggota. */
  id: string;
  nama: string;
  judul: string;
  nominal: number;
  bukuKasId: string;
  bukuKas: BukuKas;
}

/** Klaim yang menunggu: lihat bukti, verifikasi lunas (pilih buku kas), atau tolak dengan alasan. */
export function VerifikasiKlaimAksi({ id, nama, judul, nominal, bukuKasId, bukuKas, adaBukti }: BarisAksi & { adaBukti: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {adaBukti ? (
        <Button asChild variant="ghost" size="sm">
          <a href={`/api/export/bukti-tagihan?id=${id}`} target="_blank" rel="noopener noreferrer" aria-label={`Lihat bukti bayar ${nama}`}>
            <Paperclip data-icon="inline-start" aria-hidden="true" />
            Lihat bukti
          </a>
        </Button>
      ) : null}
      <FormDialog
        trigger={
          <Button size="sm" aria-label={`Verifikasi lunas ${nama}`}>
            <CircleCheck data-icon="inline-start" aria-hidden="true" />
            Verifikasi lunas
          </Button>
        }
        title="Verifikasi pembayaran?"
        description={`${nama} · ${judul} · ${fmtRupiah(nominal)}. Pastikan uangnya sudah masuk. Status menjadi Lunas dan Pemasukan dicatat di buku kas yang dipilih.`}
        action={aksiVerifikasiTagihan}
        submitLabel="Ya, sudah masuk"
        pendingText="Memverifikasi…"
        hidden={{ id, keputusan: "terima" }}
      >
        {(e) => <SelectField name="bukuKasId" label="Masuk ke buku kas" required defaultValue={bukuKasId} options={opsiBuku(bukuKas)} error={e.bukuKasId} />}
      </FormDialog>
      <FormDialog
        trigger={
          <Button variant="destructive-subtle" size="sm" aria-label={`Tolak klaim ${nama}`}>
            <CircleX data-icon="inline-start" aria-hidden="true" />
            Tolak
          </Button>
        }
        title="Tolak klaim bayar?"
        description={`${nama} · ${judul}. Status kembali Belum bayar dan anggota diberi tahu alasannya.`}
        action={aksiVerifikasiTagihan}
        submitLabel="Tolak klaim"
        submitVariant="destructive"
        hidden={{ id, keputusan: "tolak" }}
      >
        {(e) => <TextareaField name="alasanTolak" label="Alasan penolakan" required rows={3} maxLength={500} error={e.alasanTolak} placeholder="Mis. belum ada uang masuk atas nama ini" />}
      </FormDialog>
    </div>
  );
}

/** Belum bayar: catat lunas tanpa klaim (mis. tunai) atau bebaskan dengan alasan. */
export function BelumBayarAksi({ id, nama, judul, nominal, bukuKasId, bukuKas }: BarisAksi) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <FormDialog
        trigger={
          <Button variant="outline" size="sm" aria-label={`Tandai lunas ${nama}`}>
            <Banknote data-icon="inline-start" aria-hidden="true" />
            Tandai lunas
          </Button>
        }
        title="Tandai lunas tanpa klaim?"
        description={`${nama} · ${judul} · ${fmtRupiah(nominal)}. Untuk pembayaran tunai atau transfer yang sudah Anda cek sendiri. Pemasukan dicatat di buku kas yang dipilih.`}
        action={aksiLunasTanpaKlaim}
        submitLabel="Tandai lunas"
        hidden={{ id }}
      >
        {(e) => (
          <>
            <SelectField name="bukuKasId" label="Masuk ke buku kas" required defaultValue={bukuKasId} options={opsiBuku(bukuKas)} error={e.bukuKasId} />
            <TextField name="catatan" label="Catatan (boleh dikosongkan)" maxLength={300} error={e.catatan} placeholder="Mis. dibayar tunai saat latihan Sabtu" />
          </>
        )}
      </FormDialog>
      <FormDialog
        trigger={
          <Button variant="ghost" size="sm" aria-label={`Bebaskan ${nama}`}>
            <HandHeart data-icon="inline-start" aria-hidden="true" />
            Bebaskan
          </Button>
        }
        title="Bebaskan dari tagihan?"
        description={`${nama} · ${judul}. Anggota tidak perlu membayar dan tidak ada pemasukan yang dicatat.`}
        action={aksiBebaskanTagihan}
        submitLabel="Bebaskan"
        hidden={{ id }}
      >
        {(e) => <TextareaField name="alasan" label="Alasan" required rows={2} maxLength={300} error={e.alasan} placeholder="Mis. sudah menerima kaos dari panitia" />}
      </FormDialog>
    </div>
  );
}
