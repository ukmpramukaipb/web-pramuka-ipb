"use client";

import { Banknote, CircleCheck, CircleX, HandCoins, Plus, Target, Trash2 } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { FileUploadLangsung } from "@/components/patterns/FileUploadLangsung";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { aksiAjukanDana, aksiCairkanPengajuan, aksiPutusPengajuan, aksiTetapkanAnggaran } from "@/lib/actions/keuangan";
import { fmtRupiah } from "@/lib/format";
import { acceptAttribute, UPLOAD_RULES } from "@/lib/validation/upload";
import { KonfirmasiNegatif } from "./KonfirmasiNegatif";

/** Bendahara menetapkan Anggaran sebuah Kegiatan (dasar label "Melebihi anggaran", Req 18.6). */
export function AnggaranDialog({ kegiatan }: { kegiatan: readonly { id: string; nama: string; anggaran: number | null }[] }) {
  return (
    <FormDialog
      trigger={
        <Button>
          <Target data-icon="inline-start" aria-hidden="true" />
          Tetapkan anggaran
        </Button>
      }
      title="Tetapkan anggaran kegiatan"
      description="Menetapkan ulang menggantikan anggaran sebelumnya; perubahan tercatat di Log Audit."
      action={aksiTetapkanAnggaran}
      submitLabel="Simpan anggaran"
    >
      {(e) => (
        <>
          <SelectField name="kegiatanId" label="Kegiatan" required placeholder="Pilih kegiatan" options={kegiatan.map((k) => ({ value: k.id, label: k.anggaran === null ? k.nama : `${k.nama} (saat ini ${fmtRupiah(k.anggaran)})` }))} error={e.kegiatanId} />
          <TextField name="nominal" label="Anggaran (Rp)" required inputMode="numeric" autoComplete="off" placeholder="5000000" error={e.nominal} />
        </>
      )}
    </FormDialog>
  );
}

interface BarisPos {
  kunci: number;
  pos: string;
  nominal: string;
}

/** Editor rincian pos biaya; mengirim JSON lewat input tersembunyi `posBiaya` dan menampilkan total berjalan. */
function EditorPosBiaya({ error }: { error?: string }) {
  const id = useId();
  const [baris, setBaris] = useState<BarisPos[]>([{ kunci: 1, pos: "", nominal: "" }]);
  const [berikut, setBerikut] = useState(2);
  const nilai = useMemo(() => baris.map((b) => ({ pos: b.pos.trim(), nominal: Number(b.nominal.replace(/[Rp\s.]/gi, "")) })), [baris]);
  const total = nilai.reduce((s, b) => s + (Number.isFinite(b.nominal) ? b.nominal : 0), 0);
  const ubah = (kunci: number, patch: Partial<BarisPos>) => setBaris((xs) => xs.map((x) => (x.kunci === kunci ? { ...x, ...patch } : x)));
  return (
    <fieldset className="flex flex-col gap-3" aria-describedby={error ? `${id}-galat` : undefined}>
      <legend className="mb-1 text-sm font-medium text-label">
        Rincian pos biaya<span className="text-danger-text" aria-hidden="true">*</span>
      </legend>
      <input type="hidden" name="posBiaya" value={JSON.stringify(nilai)} />
      {baris.map((b, i) => (
        <div key={b.kunci} className="grid grid-cols-[minmax(0,1fr)_7.5rem_auto] items-end gap-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${id}-pos-${b.kunci}`} className={i === 0 ? undefined : "sr-only"}>
              Pos biaya {i + 1}
            </Label>
            <Input id={`${id}-pos-${b.kunci}`} value={b.pos} onChange={(ev) => ubah(b.kunci, { pos: ev.target.value })} placeholder="Mis. Konsumsi" maxLength={120} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${id}-nom-${b.kunci}`} className={i === 0 ? undefined : "sr-only"}>
              Nominal {i + 1}
            </Label>
            <Input id={`${id}-nom-${b.kunci}`} value={b.nominal} onChange={(ev) => ubah(b.kunci, { nominal: ev.target.value })} inputMode="numeric" autoComplete="off" placeholder="250000" className="nums" />
          </div>
          <Button type="button" variant="ghost" size="icon-sm" disabled={baris.length === 1} onClick={() => setBaris((xs) => xs.filter((x) => x.kunci !== b.kunci))} aria-label={`Hapus pos biaya ${i + 1}`}>
            <Trash2 />
          </Button>
        </div>
      ))}
      <div className="flex items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setBaris((xs) => [...xs, { kunci: berikut, pos: "", nominal: "" }]);
            setBerikut((n) => n + 1);
          }}
        >
          <Plus data-icon="inline-start" aria-hidden="true" />
          Tambah pos
        </Button>
        <p className="nums text-sm text-muted-foreground" aria-live="polite">
          Total <span className="font-semibold text-foreground">{fmtRupiah(total)}</span>
        </p>
      </div>
      {error ? (
        <p id={`${id}-galat`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

/** Pengajuan_Dana oleh Kepala_Bidang atau Ketua_Reka_Kerja (Req 18.1). */
export function AjukanDanaDialog({ kegiatan, hari }: { kegiatan: readonly { id: string; nama: string }[]; hari: string }) {
  return (
    <FormDialog
      className="sm:max-w-xl"
      trigger={
        <Button disabled={kegiatan.length === 0}>
          <HandCoins data-icon="inline-start" aria-hidden="true" />
          Ajukan dana
        </Button>
      }
      title="Ajukan dana kegiatan"
      description="Bendahara dan Ketua DR diberi tahu. Pencairan menunggu persetujuan keduanya."
      action={aksiAjukanDana}
      submitLabel="Kirim pengajuan"
    >
      {(e) => (
        <div className="flex max-h-[62vh] flex-col gap-4 overflow-y-auto px-1 py-1">
          <SelectField name="kegiatanId" label="Kegiatan" required placeholder="Pilih kegiatan" options={kegiatan.map((k) => ({ value: k.id, label: k.nama }))} error={e.kegiatanId} />
          <EditorPosBiaya error={e.posBiaya} />
          <TextField name="tanggalDibutuhkan" label="Tanggal dana dibutuhkan" type="date" required min={hari} error={e.tanggalDibutuhkan} />
        </div>
      )}
    </FormDialog>
  );
}

/** Setujui (satu slot persetujuan, dengan konfirmasi) atau tolak dengan alasan wajib (Req 18.3, 18.4). */
export function PutusanPengajuan({ id, judul, total, bolehSetujui, bolehTolak }: { id: string; judul: string; total: number; bolehSetujui: boolean; bolehTolak: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {bolehSetujui ? (
        <FormDialog
          trigger={
            <Button size="sm" aria-label={`Setujui pengajuan ${judul}`}>
              <CircleCheck data-icon="inline-start" aria-hidden="true" />
              Setujui
            </Button>
          }
          title="Setujui pengajuan dana?"
          description={`${judul} · ${fmtRupiah(total)}. Persetujuan Anda tercatat dan tidak bisa ditarik kembali. Dana bisa dicairkan setelah Bendahara dan Ketua DR sama-sama menyetujui.`}
          action={aksiPutusPengajuan}
          submitLabel="Ya, setujui"
          pendingText="Menyetujui…"
          hidden={{ id, keputusan: "setujui" }}
        />
      ) : null}
      {bolehTolak ? (
        <FormDialog
          trigger={
            <Button variant="destructive-subtle" size="sm" aria-label={`Tolak pengajuan ${judul}`}>
              <CircleX data-icon="inline-start" aria-hidden="true" />
              Tolak
            </Button>
          }
          title="Tolak pengajuan dana?"
          description={`${judul}. Alasan penolakan dikirim kepada pengaju.`}
          action={aksiPutusPengajuan}
          submitLabel="Tolak pengajuan"
          submitVariant="destructive"
          hidden={{ id, keputusan: "tolak" }}
        >
          {(e) => <TextareaField name="alasanTolak" label="Alasan penolakan" required rows={3} maxLength={500} error={e.alasanTolak} />}
        </FormDialog>
      ) : null}
    </div>
  );
}

/** Pencairan: Pengeluaran tertaut Pengajuan_Dana pada Buku_Kas pilihan (Req 18.3). */
export function CairkanDialog({ id, judul, total, bukuKas, hari }: { id: string; judul: string; total: number; bukuKas: readonly { id: string; nama: string }[]; hari: string }) {
  return (
    <FormDialog
      trigger={
        <Button size="sm" aria-label={`Cairkan dana ${judul}`}>
          <Banknote data-icon="inline-start" aria-hidden="true" />
          Cairkan
        </Button>
      }
      title="Cairkan dana"
      description={`${judul}: ${fmtRupiah(total)} dicatat sebagai Pengeluaran yang tertaut ke pengajuan ini.`}
      action={aksiCairkanPengajuan}
      submitLabel="Cairkan dana"
      hidden={{ id }}
    >
      {(e) => (
        <>
          <SelectField name="bukuKasId" label="Buku kas sumber" required defaultValue={bukuKas.find((b) => b.nama === "Kas Kegiatan")?.id} placeholder="Pilih buku kas" options={bukuKas.map((b) => ({ value: b.id, label: b.nama }))} error={e.bukuKasId} />
          <TextField name="tanggal" label="Tanggal pencairan" type="date" required defaultValue={hari} error={e.tanggal} />
          <div className="flex flex-col gap-1">
            <FileUploadLangsung kategori="bukti" name="bukti" label="Bukti pencairan (opsional)" accept={acceptAttribute("bukti").split(",")} maxSizeBytes={UPLOAD_RULES.bukti.maxBytes} description="Tanpa bukti, pengeluaran ditandai “Bukti belum lengkap”." />
            {e.bukti ? <p className="text-sm text-danger-text">{e.bukti}</p> : null}
          </div>
          <KonfirmasiNegatif pesan={e.konfirmasiNegatif} />
        </>
      )}
    </FormDialog>
  );
}
