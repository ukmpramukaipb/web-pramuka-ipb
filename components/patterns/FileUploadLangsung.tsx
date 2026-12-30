"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { FileUpload } from "@/components/patterns/FileUpload";
import { unggahLangsung } from "@/lib/unggah/klien";
import { PENANDA_BERJALAN, PENANDA_GAGAL } from "@/lib/unggah/tiket";
import type { UploadCategory } from "@/lib/validation/upload";

interface FileUploadLangsungProps {
  /** Aturan unggah di `lib/validation/upload.ts`; harus sama dengan kategori yang diperiksa Server Action. */
  kategori: UploadCategory;
  /** Nama field formulir. Nilainya tiket unggah, bukan isi berkas. */
  name: string;
  label: string;
  accept: readonly string[];
  maxSizeBytes: number;
  description?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

type Tahap = { tahap: "kosong" } | { tahap: "berjalan" } | { tahap: "selesai"; tiket: string } | { tahap: "gagal" };

/**
 * `FileUpload` untuk formulir Server Action yang mengunggah berkas langsung ke penyimpanan begitu dipilih, sehingga
 * formulir hanya mengirim tiket kecil (batas badan permintaan Vercel ~4,5 MB tidak berlaku untuk berkasnya).
 * Selama unggahan berjalan atau setelah gagal, penanda tersembunyi membuat server menolak kiriman dengan pesan jelas.
 * Formulir yang dikosongkan setelah sukses (dialog ditutup atau `resetOnSuccess`) memasang ulang komponen ini,
 * jadi tiket ikut hilang.
 */
export function FileUploadLangsung({ kategori, name, ...props }: FileUploadLangsungProps) {
  const [status, setStatus] = useState<Tahap>({ tahap: "kosong" });
  const urutan = useRef(0);
  const pengendali = useRef<AbortController | null>(null);

  const batalkan = useCallback(() => {
    urutan.current++;
    pengendali.current?.abort();
    pengendali.current = null;
  }, []);

  useEffect(() => batalkan, [batalkan]);

  const onUpload = useCallback(
    async (file: File, onProgress: (percent: number) => void) => {
      batalkan();
      const ke = urutan.current;
      const ac = new AbortController();
      pengendali.current = ac;
      setStatus({ tahap: "berjalan" });
      try {
        const tiket = await unggahLangsung(kategori, file, onProgress, { signal: ac.signal });
        if (ke === urutan.current) setStatus({ tahap: "selesai", tiket });
      } catch (error) {
        if (ke === urutan.current) setStatus({ tahap: "gagal" });
        throw error;
      } finally {
        if (pengendali.current === ac) pengendali.current = null;
      }
    },
    [kategori, batalkan],
  );

  const onClear = useCallback(() => {
    batalkan();
    setStatus({ tahap: "kosong" });
  }, [batalkan]);

  return (
    <>
      <FileUpload {...props} onUpload={onUpload} onClear={onClear} successText="Berkas sudah terunggah. Simpan formulir ini untuk menyelesaikan." />
      {status.tahap === "selesai" ? <input type="hidden" name={name} value={status.tiket} /> : null}
      {status.tahap === "berjalan" ? <input type="hidden" name={PENANDA_BERJALAN} value="1" /> : null}
      {status.tahap === "gagal" ? <input type="hidden" name={PENANDA_GAGAL} value="1" /> : null}
    </>
  );
}
