"use client";

import { Flag, Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionForm, SelectField, SubmitButton, TextareaField, TextField } from "@/components/forms/fields";
import { FileUploadLangsung } from "@/components/patterns/FileUploadLangsung";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { aksiAjukanRequest } from "@/lib/actions/desain";
import { BATAS_HARI_KERJA_MENDESAK, hariKerjaAntara } from "@/lib/domain/request-desain";
import { JENIS_MATERI, LABEL_JENIS_MATERI } from "@/lib/validation/desain";
import { acceptAttribute, UPLOAD_RULES } from "@/lib/validation/upload";

const CONTOH_UKURAN: Record<string, string> = {
  poster: "Mis. A3 cetak dan Instagram 4:5",
  feed_instagram: "Mis. Instagram 4:5, 6 slide",
  story: "Mis. Story 9:16, 3 slide",
  banner: "Mis. Spanduk 3x1 m",
  sertifikat: "Mis. A4 landscape, PDF",
  video_pendek: "Mis. Reels 9:16, 60 detik",
  lainnya: "Tulis ukuran atau platform tujuan",
};

/** Hari kerja sampai tenggat dari input tanggal; null bila belum diisi atau tidak valid. */
function hariKerja(tanggal: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return null;
  const t = new Date(`${tanggal}T23:59:00+07:00`);
  return Number.isNaN(t.getTime()) ? null : hariKerjaAntara(new Date(), t);
}

/** Formulir pengajuan Request_Desain (Req 22.1–22.3). Label Mendesak muncul otomatis dari tenggat. */
export function FormRequest({ opsiUntuk, hari }: { opsiUntuk: readonly { value: string; label: string }[]; hari: string }) {
  const router = useRouter();
  const [tenggat, setTenggat] = useState("");
  const [jenis, setJenis] = useState("");
  const kerja = hariKerja(tenggat);
  const mendesak = kerja !== null && kerja < BATAS_HARI_KERJA_MENDESAK;

  return (
    <ActionForm action={aksiAjukanRequest} onSuccess={(s) => router.push(s.data?.id ? `/anggota/request-desain/${s.data.id}` : "/anggota/request-desain")}>
      {(state) => {
        const e = state.fieldErrors ?? {};
        return (
          <FieldGroup className="gap-5">
            <div className="grid gap-5 md:grid-cols-2">
              <SelectField name="jenisMateri" label="Jenis materi" required placeholder="Pilih jenis materi" options={JENIS_MATERI.map((j) => ({ value: j, label: LABEL_JENIS_MATERI[j] }))} onValueChange={setJenis} error={e.jenisMateri} />
              <SelectField name="untuk" label="Atas nama Bidang atau Kegiatan" required placeholder="Pilih Bidang atau Kegiatan" options={opsiUntuk} defaultValue={opsiUntuk.length === 1 ? opsiUntuk[0]!.value : undefined} error={e.untuk} />
            </div>
            <TextField name="judul" label="Judul materi" required maxLength={150} autoComplete="off" placeholder="Mis. Poster Bakti Desa Cibanteng" error={e.judul} />
            <TextareaField name="isiTeks" label="Isi teks yang dimuat" required rows={6} maxLength={5000} description="Tulis teks final: judul, tanggal, tempat, kontak, dan hal lain yang harus tampil." error={e.isiTeks} />
            <div className="grid gap-5 md:grid-cols-2">
              <TextField name="ukuranPlatform" label="Ukuran atau platform" required maxLength={120} autoComplete="off" placeholder={CONTOH_UKURAN[jenis] ?? "Mis. Instagram 4:5"} error={e.ukuranPlatform} />
              <TextField
                name="tenggat"
                label="Tenggat"
                type="date"
                required
                min={hari}
                value={tenggat}
                onChange={(ev) => setTenggat(ev.target.value)}
                description={kerja === null ? "Beri waktu minimal 3 hari kerja agar tidak ditandai Mendesak." : `${kerja} hari kerja dari hari ini.`}
                error={e.tenggat}
              />
            </div>

            {mendesak ? (
              <div className="flex flex-col gap-3 rounded-lg border border-warning bg-warning-subtle p-4" role="status">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-warning-text">
                  <Badge variant="warning">
                    <Flag data-icon="inline-start" aria-hidden="true" />
                    Mendesak
                  </Badge>
                  Tenggat kurang dari {BATAS_HARI_KERJA_MENDESAK} hari kerja. Request ini diprioritaskan di papan Huminfo dan membutuhkan alasan.
                </p>
                <TextareaField name="alasanMendesak" label="Alasan mendesak" required rows={3} maxLength={500} error={e.alasanMendesak} />
              </div>
            ) : null}

            <div className="flex flex-col gap-1">
              <FileUploadLangsung kategori="desain" name="lampiran" label="Lampiran referensi (opsional)" accept={acceptAttribute("desain").split(",")} maxSizeBytes={UPLOAD_RULES.desain.maxBytes} description="Contoh gaya, logo, atau naskah. Satu berkas, JPG, PNG, atau PDF." />
              {e.lampiran ? <p className="text-sm text-danger-text">{e.lampiran}</p> : null}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
              <Button asChild variant="outline">
                <Link href="/anggota/request-desain">Batal</Link>
              </Button>
              <SubmitButton pendingText="Mengirim…" icon={<Send data-icon="inline-start" aria-hidden="true" />}>
                Kirim request
              </SubmitButton>
            </div>
          </FieldGroup>
        );
      }}
    </ActionForm>
  );
}
