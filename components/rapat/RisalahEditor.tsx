"use client";

import { ListPlus, Save, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { ActionForm, SelectField, SubmitButton, TextareaField, TextField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { aksiSimpanRisalah } from "@/lib/actions/rapat";

interface Baris {
  kunci: number;
  uraian: string;
  penanggungJawabId: string;
  tenggat: string;
}

interface Props {
  rapatId: string;
  isi: string;
  diterbitkan: boolean;
  versi: number;
  anggota: readonly { id: string; nama: string }[];
  /** `YYYY-MM-DD` hari ini (WIB) sebagai batas minimum tenggat. */
  hariIni: string;
}

/** Editor Risalah_Rapat: isi bebas + butir tindak lanjut (tiap butir → Tugas) + penerbitan (Req 9.1–9.4). */
export function RisalahEditor({ rapatId, isi, diterbitkan, versi, anggota, hariIni }: Props) {
  const idSwitch = useId();
  const [baris, setBaris] = useState<Baris[]>([]);
  const [kunci, setKunci] = useState(0);
  const ubah = (k: number, patch: Partial<Baris>) => setBaris((b) => b.map((x) => (x.kunci === k ? { ...x, ...patch } : x)));
  const terisi = baris.filter((b) => b.uraian.trim() || b.penanggungJawabId || b.tenggat);

  return (
    <ActionForm action={aksiSimpanRisalah} onSuccess={() => setBaris([])} className="flex flex-col gap-6">
      {(state) => {
        const e = state.fieldErrors ?? {};
        return (
          <>
            <input type="hidden" name="rapatId" value={rapatId} />
            <input type="hidden" name="tindakLanjut" value={JSON.stringify(terisi.map(({ uraian, penanggungJawabId, tenggat }) => ({ uraian, penanggungJawabId, tenggat })))} />
            <Card>
              <CardHeader>
                <CardTitle>Isi risalah</CardTitle>
                <CardDescription>
                  {diterbitkan ? `Sudah terbit (versi ${versi}). Setiap perubahan disimpan sebagai versi baru dan riwayat versinya tetap tersimpan.` : "Draf hanya terlihat oleh penyelenggara sampai diterbitkan."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <TextareaField name="isi" label="Risalah" required rows={14} defaultValue={isi} error={e.isi} placeholder={"Pembukaan…\nKeputusan:\n1. …"} className="[&_textarea]:min-h-64" />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Butir tindak lanjut</CardTitle>
                <CardDescription>Setiap butir dengan penanggung jawab dan tenggat otomatis menjadi Tugas dan penerimanya diberi tahu.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {baris.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada butir baru. Tambahkan bila rapat menghasilkan tugas.</p> : null}
                {baris.map((b, i) => (
                  <fieldset key={b.kunci} className="flex flex-col gap-3 rounded-lg border border-border p-3">
                    <legend className="px-1 text-xs font-semibold text-muted-foreground">Butir {i + 1}</legend>
                    <TextField name={`uraian-${b.kunci}`} label="Uraian tugas" value={b.uraian} onChange={(ev) => ubah(b.kunci, { uraian: ev.target.value })} maxLength={200} />
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
                      <SelectField name={`pj-${b.kunci}`} label="Penanggung jawab" placeholder="Pilih anggota" defaultValue={b.penanggungJawabId || undefined} options={anggota.map((a) => ({ value: a.id, label: a.nama }))} onValueChange={(v) => ubah(b.kunci, { penanggungJawabId: v })} />
                      <TextField name={`tenggat-${b.kunci}`} label="Tenggat" type="date" min={hariIni} value={b.tenggat} onChange={(ev) => ubah(b.kunci, { tenggat: ev.target.value })} />
                    </div>
                    <div className="flex justify-end">
                      <Button type="button" variant="ghost" size="sm" onClick={() => setBaris((x) => x.filter((y) => y.kunci !== b.kunci))}>
                        <Trash2 data-icon="inline-start" aria-hidden="true" />
                        Hapus butir {i + 1}
                      </Button>
                    </div>
                  </fieldset>
                ))}
                {e.tindakLanjut ? <p className="text-sm text-danger-text">{e.tindakLanjut}</p> : null}
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setBaris((x) => [...x, { kunci: kunci + 1, uraian: "", penanggungJawabId: "", tenggat: "" }]);
                      setKunci((k) => k + 1);
                    }}
                  >
                    <ListPlus data-icon="inline-start" aria-hidden="true" />
                    Tambah butir tindak lanjut
                  </Button>
                </div>
              </CardContent>
            </Card>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              {diterbitkan ? (
                <p className="text-sm text-muted-foreground">Peserta sudah diberi tahu saat risalah diterbitkan.</p>
              ) : (
                <div className="flex items-center gap-3">
                  <Switch id={idSwitch} name="terbitkan" />
                  <Label htmlFor={idSwitch} className="text-sm font-medium">
                    Terbitkan sekarang dan beri tahu peserta wajib
                  </Label>
                </div>
              )}
              <SubmitButton icon={<Save data-icon="inline-start" aria-hidden="true" />} pendingText="Menyimpan…">
                Simpan risalah
              </SubmitButton>
            </div>
          </>
        );
      }}
    </ActionForm>
  );
}
