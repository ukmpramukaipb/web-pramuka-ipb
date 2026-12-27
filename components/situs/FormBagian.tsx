"use client";

import { ExternalLink, RotateCcw, Save } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { ActionForm, SubmitButton } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { Button } from "@/components/ui/button";
import { aksiKembalikanBagianSitus, aksiSimpanBagianSitus } from "@/lib/actions/situs";
import type { BagianSitus } from "@/lib/services/situs/types";

import { PerubahanContext } from "./isian";

const PESAN_TINGGALKAN = "Perubahan di halaman ini belum disimpan. Tinggalkan halaman dan buang perubahan?";

/** Peringatan sebelum menutup tab atau membuka tautan lain saat ada perubahan yang belum disimpan. */
function usePenjagaPerubahan(aktif: boolean) {
  useEffect(() => {
    if (!aktif) return;
    const sebelumTutup = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    // Tautan di dalam aplikasi (menu, breadcrumb) tidak memicu beforeunload; tanyakan dulu sebelum pindah.
    const klik = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || a.target === "_blank" || a.hasAttribute("download")) return;
      if (a.href.split("#")[0] === window.location.href.split("#")[0]) return;
      if (!window.confirm(PESAN_TINGGALKAN)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", sebelumTutup);
    document.addEventListener("click", klik, true);
    return () => {
      window.removeEventListener("beforeunload", sebelumTutup);
      document.removeEventListener("click", klik, true);
    };
  }, [aktif]);
}

interface FormBagianProps {
  kunci: BagianSitus;
  judul: string;
  /** Halaman publik untuk tombol "Lihat di situs". */
  lihat: string;
  /** `diubahPada` saat halaman dimuat ("" bila masih bawaan). */
  versi: string;
  bawaan: boolean;
  /** Catatan tambahan di dialog "Kembalikan ke teks awal". */
  catatanKembalikan?: string;
  children: (galat: Record<string, string>, galatKe?: number) => React.ReactNode;
}

/**
 * Kerangka satu formulir bagian: field tersembunyi (bagian + versi), penanda perubahan belum disimpan,
 * bilah simpan yang menempel di bawah layar ponsel, tombol "Lihat di situs", dan "Kembalikan ke teks awal".
 * Isian tidak dikosongkan bila simpan gagal.
 */
export function FormBagian({ kunci, judul, lihat, versi, bawaan, catatanKembalikan, children }: FormBagianProps) {
  const [berubah, setBerubah] = useState(false);
  const [tersimpan, setTersimpan] = useState(false);
  const tandai = useCallback(() => {
    setBerubah(true);
    setTersimpan(false);
  }, []);
  usePenjagaPerubahan(berubah);

  return (
    <>
      <ActionForm
        action={aksiSimpanBagianSitus}
        onInput={tandai}
        onSuccess={() => {
          setBerubah(false);
          setTersimpan(true);
        }}
        aria-label={`Formulir ${judul}`}
      >
        {(state) => (
          <PerubahanContext.Provider value={tandai}>
            <input type="hidden" name="bagian" value={kunci} />
            <input type="hidden" name="versi" value={versi} />
            {/* Isi dipasang ulang saat versi dari server berganti (setelah simpan/kembalikan), sehingga tampil nilai yang benar-benar tersimpan. */}
            <div key={versi || "bawaan"} className="flex flex-col gap-6">
              {children(state.status === "error" ? (state.fieldErrors ?? {}) : {}, state.at)}
            </div>
            <div className="sticky bottom-0 z-10 mt-6 flex flex-col gap-3 border-t border-border bg-background py-3 sm:flex-row sm:items-center sm:justify-between">
              <p aria-live="polite" className="text-sm text-muted-foreground">
                {berubah ? (
                  <span className="font-medium text-warning-text">Ada perubahan yang belum disimpan.</span>
                ) : tersimpan ? (
                  <span className="font-medium text-success-text">Tersimpan. Perubahan sudah tampil di situs.</span>
                ) : (
                  "Tekan Simpan setelah selesai mengubah. Perubahan langsung tampil di situs."
                )}
              </p>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                <Button asChild variant="outline">
                  <a href={lihat} target="_blank" rel="noopener noreferrer">
                    <ExternalLink data-icon="inline-start" aria-hidden="true" />
                    Lihat di situs
                    <span className="sr-only"> (tab baru)</span>
                  </a>
                </Button>
                <SubmitButton icon={<Save data-icon="inline-start" aria-hidden="true" />}>Simpan</SubmitButton>
              </div>
            </div>
          </PerubahanContext.Provider>
        )}
      </ActionForm>

      {/* Tetap terpasang walau sudah bawaan: dialog harus hidup sampai aksi selesai agar pesan berhasil tampil. */}
      <div className="mt-8 flex flex-col gap-3 rounded-xl border border-dashed border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Kembalikan ke teks awal</h2>
          <p className="mt-1 max-w-[60ch] text-sm text-muted-foreground">
            {bawaan
              ? `Bagian ${judul} sedang memakai teks bawaan.`
              : `Pakai lagi teks bawaan untuk bagian ${judul}. Teks yang sekarang tampil di situs akan diganti.`}
          </p>
        </div>
        <FormDialog
          trigger={
            <Button type="button" variant="destructive-subtle" className="w-full sm:w-auto" disabled={bawaan}>
              <RotateCcw data-icon="inline-start" aria-hidden="true" />
              Kembalikan
            </Button>
          }
          title={`Kembalikan ${judul} ke teks awal?`}
          description={`Teks yang sekarang tampil di situs untuk bagian ini akan diganti dengan teks bawaan dan tidak bisa dipulihkan. ${catatanKembalikan ?? ""}`.trim()}
          action={aksiKembalikanBagianSitus}
          hidden={{ bagian: kunci }}
          submitLabel="Ya, kembalikan"
          pendingText="Mengembalikan…"
          submitVariant="destructive"
        />
      </div>
    </>
  );
}
