"use client";

import { Save } from "lucide-react";
import { useMemo, useState } from "react";
import { ActionForm, SubmitButton, TextField } from "@/components/forms/fields";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import { aksiSimpanKeaktifan, aksiSimpanMediaSosial, aksiSimpanNomorSurat } from "@/lib/actions/admin";
import type { Bobot } from "@/lib/domain/keaktifan";
import { nomorSuratBerikut, validasiFormatSurat } from "@/lib/domain/penomoran";
import type { MediaSosial } from "@/lib/services/organisasi/types";
import { cn } from "@/lib/utils";

const KOMPONEN: { key: keyof Bobot; label: string; ket: string }[] = [
  { key: "kehadiran", label: "Kehadiran", ket: "Hadir dan Terlambat pada Rapat wajib" },
  { key: "tugas", label: "Tugas", ket: "Tugas diverifikasi tepat waktu" },
  { key: "rekaKerja", label: "Reka Kerja", ket: "Keterlibatan dalam kepanitiaan" },
  { key: "iuran", label: "Iuran", ket: "Iuran bulanan lunas" },
];

export function KeaktifanForm({ ambang, jendela, bobot }: { ambang: number; jendela: number; bobot: Bobot }) {
  const [nilai, setNilai] = useState<Record<keyof Bobot, string>>({
    kehadiran: String(bobot.kehadiran),
    tugas: String(bobot.tugas),
    rekaKerja: String(bobot.rekaKerja),
    iuran: String(bobot.iuran),
  });
  const total = KOMPONEN.reduce((n, k) => n + (Number(nilai[k.key]) || 0), 0);
  const pas = total === 100;
  return (
    <ActionForm action={aksiSimpanKeaktifan}>
      {(state) => {
        const e = state.fieldErrors ?? {};
        return (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <Card>
              <CardHeader>
                <CardTitle>Deteksi tidak aktif</CardTitle>
                <CardDescription>Anggota dengan Skor Keaktifan di bawah ambang ditandai tidak aktif dan pengurus diberi tahu.</CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup className="gap-4">
                  <TextField name="ambangTidakAktif" label="Ambang tidak aktif (skor 0–100)" inputMode="numeric" required defaultValue={String(ambang)} error={e.ambangTidakAktif} />
                  <TextField
                    name="jendelaPenilaianHari"
                    label="Jendela penilaian (hari)"
                    inputMode="numeric"
                    required
                    defaultValue={String(jendela)}
                    description="Rentang aktivitas yang dihitung, 7–365 hari."
                    error={e.jendelaPenilaianHari}
                  />
                </FieldGroup>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Bobot Skor Keaktifan</CardTitle>
                <CardDescription>Total keempat komponen wajib tepat 100%.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  {KOMPONEN.map((k) => (
                    <TextField
                      key={k.key}
                      name={k.key}
                      label={`${k.label} (%)`}
                      inputMode="numeric"
                      required
                      value={nilai[k.key]}
                      onChange={(ev) => setNilai((v) => ({ ...v, [k.key]: ev.target.value }))}
                      description={k.ket}
                      error={e[k.key]}
                    />
                  ))}
                </div>
                <div className="flex flex-col gap-2" aria-live="polite">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-medium text-label">Total bobot</span>
                    <span className={cn("nums text-lg font-semibold", pas ? "text-success-text" : "text-danger-text")}>{total}%</span>
                  </div>
                  <Progress value={Math.min(total, 100)} aria-label="Total bobot" />
                  {!pas ? <p className="text-sm text-danger-text">{e.bobot ?? `Sesuaikan bobot: ${total > 100 ? "kurangi" : "tambah"} ${Math.abs(100 - total)}%.`}</p> : null}
                </div>
              </CardContent>
              <CardFooter className="justify-end">
                <SubmitButton disabled={!pas} icon={<Save data-icon="inline-start" aria-hidden="true" />}>
                  Simpan pengaturan
                </SubmitButton>
              </CardFooter>
            </Card>
          </div>
        );
      }}
    </ActionForm>
  );
}

const TOKEN = [
  ["{URUT}", "nomor urut tanpa nol di depan"],
  ["{URUT:3}", "nomor urut 3 digit, mis. 007"],
  ["{BULAN_ROMAWI}", "bulan Romawi, mis. XI"],
  ["{BULAN}", "bulan 2 digit, mis. 11"],
  ["{TAHUN}", "tahun 4 digit"],
] as const;

export function NomorSuratForm({ format, urutTerakhir }: { format: string; urutTerakhir: number }) {
  const [nilai, setNilai] = useState(format);
  const pratinjau = useMemo(() => {
    try {
      validasiFormatSurat(nilai);
      return { ok: true as const, nomor: nomorSuratBerikut(nilai, urutTerakhir, new Date()).nomor };
    } catch (error) {
      return { ok: false as const, pesan: error instanceof Error ? error.message : "Format tidak valid" };
    }
  }, [nilai, urutTerakhir]);
  return (
    <ActionForm action={aksiSimpanNomorSurat}>
      {(state) => (
        <Card>
          <CardHeader>
            <CardTitle>Format nomor Surat Keluar</CardTitle>
            <CardDescription>Nomor diberikan otomatis dan berurutan saat Sekretaris membuat Surat Keluar.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <TextField
              name="formatNomorSurat"
              label="Format"
              required
              value={nilai}
              onChange={(e) => setNilai(e.target.value)}
              spellCheck={false}
              autoComplete="off"
              error={state.fieldErrors?.formatNomorSurat ?? (pratinjau.ok ? undefined : pratinjau.pesan)}
            />
            <div className="rounded-lg bg-surface-2 px-4 py-3" aria-live="polite">
              <p className="text-xs font-medium text-muted-foreground">Nomor surat berikutnya</p>
              <p className={cn("nums mt-1 font-mono text-xl font-semibold break-all", pratinjau.ok ? "text-anggrek-700" : "text-abu-400")}>{pratinjau.ok ? pratinjau.nomor : "—"}</p>
            </div>
            <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
              {TOKEN.map(([t, ket]) => (
                <div key={t} className="flex items-baseline gap-2">
                  <dt>
                    <button
                      type="button"
                      onClick={() => setNilai((v) => v + t)}
                      className="min-h-8 rounded bg-muted px-1.5 font-mono text-xs text-label transition-colors hover:bg-primary-subtle hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      aria-label={`Sisipkan ${t}`}
                    >
                      {t}
                    </button>
                  </dt>
                  <dd className="text-muted-foreground">{ket}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
          <CardFooter className="justify-end">
            <SubmitButton disabled={!pratinjau.ok} icon={<Save data-icon="inline-start" aria-hidden="true" />}>
              Simpan format
            </SubmitButton>
          </CardFooter>
        </Card>
      )}
    </ActionForm>
  );
}

const MEDIA: { key: keyof MediaSosial; label: string; ph: string; type?: string }[] = [
  { key: "instagram", label: "Instagram", ph: "https://instagram.com/pramukaipb" },
  { key: "youtube", label: "YouTube", ph: "https://youtube.com/@pramukaipb" },
  { key: "tiktok", label: "TikTok", ph: "https://tiktok.com/@pramukaipb" },
  { key: "facebook", label: "Facebook", ph: "https://facebook.com/pramukaipb" },
];

export function MediaSosialForm({ nilai }: { nilai: MediaSosial }) {
  return (
    <ActionForm action={aksiSimpanMediaSosial}>
      {(state) => {
        const e = state.fieldErrors ?? {};
        return (
          <Card>
            <CardHeader>
              <CardTitle>Kontak publik</CardTitle>
              <CardDescription>Ditampilkan di kaki halaman dan halaman Kontak Portal Publik. Kosongkan tautan yang tidak dipakai.</CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup className="gap-4">
                <TextField name="emailPublik" label="Email publik" type="email" inputMode="email" required defaultValue={nilai.emailPublik} error={e.emailPublik} />
                <div className="grid gap-4 sm:grid-cols-2">
                  {MEDIA.map((m) => (
                    <TextField key={m.key} name={m.key} label={m.label} type="url" inputMode="url" placeholder={m.ph} defaultValue={nilai[m.key]} error={e[m.key]} />
                  ))}
                </div>
              </FieldGroup>
            </CardContent>
            <CardFooter className="justify-end">
              <SubmitButton icon={<Save data-icon="inline-start" aria-hidden="true" />}>Simpan</SubmitButton>
            </CardFooter>
          </Card>
        );
      }}
    </ActionForm>
  );
}
