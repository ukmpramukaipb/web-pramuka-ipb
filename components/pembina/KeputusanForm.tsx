"use client";

import { Check, X } from "lucide-react";
import { useRef, useState } from "react";
import { ActionForm, TextareaField } from "@/components/forms/fields";
import { KonfirmasiAksi } from "@/components/patterns/KonfirmasiAksi";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { aksiPutuskanPersetujuan } from "@/lib/actions/pembinaan";

type Keputusan = "setujui" | "tolak";

/**
 * Keputusan Pembina: catatan wajib untuk setuju maupun tolak (Req 15.6). Tombol yang ditekan menentukan keputusan.
 * Keputusan tidak bisa diubah dan langsung diberitahukan ke pengaju, jadi ditanyakan dulu. Bila catatan masih
 * kosong, formulir langsung dikirim agar galat isiannya tampil (tidak ada yang diputuskan).
 */
export function KeputusanForm({ id, nama }: { id: string; nama: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const kirim = useRef<Record<Keputusan, HTMLButtonElement | null>>({ setujui: null, tolak: null });
  const [tanya, setTanya] = useState(false);
  /** Keputusan yang terakhir dipilih (teks dialog tetap benar selama animasi menutup). */
  const [dipilih, setDipilih] = useState<Keputusan>("setujui");

  const jalankan = (k: Keputusan) => {
    setDipilih(k);
    formRef.current?.requestSubmit(kirim.current[k]);
  };
  const minta = (k: Keputusan) => {
    setDipilih(k);
    const catatan = formRef.current?.elements.namedItem("catatan");
    if (catatan instanceof HTMLTextAreaElement && !catatan.value.trim()) jalankan(k);
    else setTanya(true);
  };

  return (
    <>
      <ActionForm ref={formRef} action={aksiPutuskanPersetujuan} className="flex flex-col gap-3">
        {(state, pending) => {
          const e = state.fieldErrors ?? {};
          return (
            <>
              <input type="hidden" name="id" value={id} />
              <FieldGroup>
                <TextareaField name="catatan" label={`Catatan keputusan untuk ${nama}`} required rows={3} maxLength={500} placeholder="Alasan atau arahan Pembina untuk Dewan Racana." error={e.catatan ?? e.keputusan} />
              </FieldGroup>
              {/* Pengirim sebenarnya (name/value = keputusan); dipicu setelah konfirmasi. */}
              {(["tolak", "setujui"] as const).map((k) => (
                <button
                  key={k}
                  type="submit"
                  name="keputusan"
                  value={k}
                  hidden
                  tabIndex={-1}
                  ref={(el) => {
                    kirim.current[k] = el;
                  }}
                />
              ))}
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" disabled={pending} onClick={() => minta("tolak")}>
                  {pending && dipilih === "tolak" ? <Spinner data-icon="inline-start" aria-hidden="true" /> : <X data-icon="inline-start" aria-hidden="true" />}
                  {pending && dipilih === "tolak" ? "Menyimpan…" : "Tolak"}
                </Button>
                <Button type="button" disabled={pending} onClick={() => minta("setujui")}>
                  {pending && dipilih === "setujui" ? <Spinner data-icon="inline-start" aria-hidden="true" /> : <Check data-icon="inline-start" aria-hidden="true" />}
                  {pending && dipilih === "setujui" ? "Menyimpan…" : "Setujui"}
                </Button>
              </div>
            </>
          );
        }}
      </ActionForm>
      <KonfirmasiAksi
        open={tanya}
        onOpenChange={setTanya}
        judul={dipilih === "tolak" ? `Tolak pengajuan untuk ${nama}?` : `Setujui pengajuan untuk ${nama}?`}
        deskripsi="Keputusan dan catatan Anda langsung dikirim ke pengurus yang mengajukan dan tidak bisa diubah lagi."
        labelKonfirmasi={dipilih === "tolak" ? "Ya, tolak pengajuan" : "Ya, setujui pengajuan"}
        varian={dipilih === "tolak" ? "destructive" : "default"}
        onKonfirmasi={() => jalankan(dipilih)}
      />
    </>
  );
}
