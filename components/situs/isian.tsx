"use client";

/**
 * Isian formulir Pengaturan Situs: teks dengan penghitung karakter dan petunjuk, serta penyunting daftar
 * (tambah, hapus dengan "Urungkan", naik/turun) untuk tonggak sejarah, misi, dan unsur lambang.
 */
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/** Penanda "ada perubahan belum disimpan" untuk perubahan yang tidak memicu event input (tombol daftar, sakelar). */
export const PerubahanContext = createContext<() => void>(() => {});

export const PETUNJUK_PARAGRAF = "Untuk paragraf baru, tekan Enter dua kali sehingga ada satu baris kosong.";

interface IsianTeksProps {
  name: string;
  label: string;
  /** Petunjuk singkat di bawah isian. */
  hint?: React.ReactNode;
  maks: number;
  /** Batas yang disarankan (penghitung berubah warna setelah ini), mis. 160 untuk deskripsi Google. */
  saran?: number;
  nilaiAwal: string;
  galat?: string;
  panjang?: boolean;
  /** Tambahkan petunjuk paragraf. */
  paragraf?: boolean;
  baris?: number;
  wajib?: boolean;
  placeholder?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  type?: string;
  autoComplete?: string;
  id?: string;
  className?: string;
  /** Untuk pratinjau langsung (mis. kartu tautan WhatsApp). */
  onNilai?: (nilai: string) => void;
  /** Isi kendali dari luar (penyunting daftar). */
  nilai?: string;
  /** `false` = tidak ikut dikirim sebagai field sendiri (isi daftar dikirim sebagai JSON). */
  kirim?: boolean;
  /** Penanda untuk memindahkan fokus (penyunting daftar). */
  fokus?: string;
}

/** Penghitung karakter: netral, peringatan mendekati batas, bahaya bila lewat batas. */
function Penghitung({ panjang, maks, saran }: { panjang: number; maks: number; saran?: number }) {
  const lewat = panjang > maks;
  const dekat = saran ? panjang > saran : panjang > maks * 0.9;
  return (
    <span
      aria-hidden="true"
      className={cn("nums shrink-0 text-xs font-medium", lewat ? "text-danger-text" : dekat ? "text-warning-text" : "text-muted-foreground")}
    >
      {panjang}/{maks}
    </span>
  );
}

export function IsianTeks({
  name,
  label,
  hint,
  maks,
  saran,
  nilaiAwal,
  galat,
  panjang,
  paragraf,
  baris = 4,
  wajib,
  placeholder,
  inputMode,
  type,
  autoComplete,
  id,
  className,
  onNilai,
  nilai: nilaiLuar,
  kirim = true,
  fokus,
}: IsianTeksProps) {
  const [nilaiDalam, setNilaiDalam] = useState(nilaiAwal);
  const nilai = nilaiLuar ?? nilaiDalam;
  const autoId = useId();
  const fieldId = id ?? `f-${name}-${autoId}`;
  const hintId = `${fieldId}-ket`;
  const galatId = `${fieldId}-galat`;
  const lebihId = `${fieldId}-lebih`;
  const lebih = nilai.length - maks;
  const describedBy = [galat ? galatId : null, hint || paragraf ? hintId : null, lebih > 0 ? lebihId : null].filter(Boolean).join(" ") || undefined;
  const ubah = (v: string) => {
    setNilaiDalam(v);
    onNilai?.(v);
  };
  const umum = {
    id: fieldId,
    name: kirim ? name : undefined,
    "data-fokus": fokus,
    value: nilai,
    placeholder,
    required: wajib,
    "aria-invalid": galat || lebih > 0 ? true : undefined,
    "aria-describedby": describedBy,
  } as const;

  return (
    <Field data-invalid={galat ? true : undefined} className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <FieldLabel htmlFor={fieldId}>
          {label}
          {wajib ? (
            <span className="text-danger-text" aria-hidden="true">
              *
            </span>
          ) : null}
        </FieldLabel>
        <Penghitung panjang={nilai.length} maks={maks} saran={saran} />
      </div>
      {panjang ? (
        <Textarea {...umum} rows={baris} onChange={(e) => ubah(e.target.value)} className="min-h-24 text-base leading-7 md:text-base" />
      ) : (
        <Input {...umum} type={type} inputMode={inputMode} autoComplete={autoComplete ?? "off"} onChange={(e) => ubah(e.target.value)} />
      )}
      {hint || paragraf ? (
        <FieldDescription id={hintId}>
          {hint}
          {hint && paragraf ? " " : null}
          {paragraf ? PETUNJUK_PARAGRAF : null}
        </FieldDescription>
      ) : null}
      <p id={lebihId} aria-live="polite" className="text-sm font-medium text-danger-text empty:hidden">
        {lebih > 0 ? `Kelebihan ${lebih} karakter. Paling banyak ${maks} karakter.` : ""}
      </p>
      {galat ? <FieldError id={galatId}>{galat}</FieldError> : null}
    </Field>
  );
}

/* ---------------- Penyunting daftar ---------------- */

export interface KolomDaftar {
  kunci: string;
  label: string;
  hint?: string;
  maks: number;
  panjang?: boolean;
  paragraf?: boolean;
  wajib?: boolean;
  placeholder?: string;
  /** Lebar kolom pada layar ≥ sm (grid 6 kolom). */
  lebar?: "sempit" | "penuh" | "sisa";
}

interface Butir {
  id: number;
  nilai: Record<string, string>;
}

interface IsianDaftarProps {
  /** Nama field tersembunyi (JSON) dan awalan kunci galat, mis. `tonggak`. */
  nama: string;
  judul: string;
  keterangan?: React.ReactNode;
  kolom: readonly KolomDaftar[];
  awal: readonly Record<string, string>[];
  maks: number;
  /** "Tonggak", "Misi", "Unsur". */
  namaButir: string;
  labelTambah: string;
  kosong: string;
  galat: Record<string, string>;
  /** `state.at` formulir: galat lama disembunyikan setelah daftar diubah. */
  galatKe?: number;
}

export function IsianDaftar({ nama, judul, keterangan, kolom, awal, maks, namaButir, labelTambah, kosong, galat, galatKe }: IsianDaftarProps) {
  const tandai = useContext(PerubahanContext);
  const urut = useRef(0);
  const buat = (nilai: Record<string, string>): Butir => ({ id: ++urut.current, nilai });
  const [butir, setButir] = useState<Butir[]>(() => awal.map((n) => buat({ ...n })));
  const [diubahSetelah, setDiubahSetelah] = useState<number | undefined>(undefined);
  const fokusBerikut = useRef<string | null>(null);
  const akar = useRef<HTMLDivElement>(null);
  const judulId = useId();
  const tampilGalat = galatKe !== undefined && diubahSetelah !== galatKe;

  useEffect(() => {
    if (!fokusBerikut.current) return;
    const el = akar.current?.querySelector<HTMLElement>(`[data-fokus="${fokusBerikut.current}"]`);
    fokusBerikut.current = null;
    el?.focus();
  });

  const ubahDaftar = (fn: (b: Butir[]) => Butir[]) => {
    setButir(fn);
    setDiubahSetelah(galatKe);
    tandai();
  };

  const tambah = () => {
    const baru = buat(Object.fromEntries(kolom.map((k) => [k.kunci, ""])));
    fokusBerikut.current = `${baru.id}-isian`;
    ubahDaftar((b) => [...b, baru]);
  };

  const hapus = (indeks: number) => {
    const dihapus = butir[indeks]!;
    const berikut = butir[indeks + 1] ?? butir[indeks - 1];
    fokusBerikut.current = berikut ? `${berikut.id}-isian` : "tambah";
    ubahDaftar((b) => b.filter((x) => x.id !== dihapus.id));
    const ringkas = Object.values(dihapus.nilai).find((v) => v.trim())?.slice(0, 40);
    toast(`${namaButir} ${indeks + 1} dihapus`, {
      description: ringkas ? `“${ringkas}${ringkas.length >= 40 ? "…" : ""}”. Belum tersimpan sampai Anda menekan Simpan.` : "Belum tersimpan sampai Anda menekan Simpan.",
      action: {
        label: "Urungkan",
        onClick: () => {
          fokusBerikut.current = `${dihapus.id}-isian`;
          ubahDaftar((b) => {
            if (b.some((x) => x.id === dihapus.id)) return b;
            const salin = [...b];
            salin.splice(Math.min(indeks, salin.length), 0, dihapus);
            return salin;
          });
        },
      },
    });
  };

  const geser = (indeks: number, arah: -1 | 1) => {
    const tujuan = indeks + arah;
    if (tujuan < 0 || tujuan >= butir.length) return;
    const b = butir[indeks]!;
    // Fokus tetap pada tombol yang sama; bila sudah di ujung, pindah ke tombol arah sebaliknya.
    const ujung = tujuan === 0 || tujuan === butir.length - 1;
    fokusBerikut.current = `${b.id}-${ujung ? (arah === -1 ? "turun" : "naik") : arah === -1 ? "naik" : "turun"}`;
    ubahDaftar((daftar) => {
      const salin = [...daftar];
      [salin[indeks], salin[tujuan]] = [salin[tujuan]!, salin[indeks]!];
      return salin;
    });
  };

  const isi = (id: number, kunci: string, v: string) => {
    setButir((daftar) => daftar.map((x) => (x.id === id ? { ...x, nilai: { ...x.nilai, [kunci]: v } } : x)));
  };

  const penuh = butir.length >= maks;
  const galatDaftar = tampilGalat ? galat[nama] : undefined;

  return (
    <section ref={akar} aria-labelledby={judulId} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-3">
          <h3 id={judulId} className="text-base font-semibold text-foreground">
            {judul}
          </h3>
          <span className="nums text-xs font-medium text-muted-foreground">
            {butir.length}/{maks}
          </span>
        </div>
        {keterangan ? <p className="text-sm text-muted-foreground">{keterangan}</p> : null}
      </div>
      <input type="hidden" name={nama} value={JSON.stringify(butir.map((b) => b.nilai))} />
      {butir.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">{kosong}</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {butir.map((b, i) => (
            <li key={b.id} className="rounded-xl bg-surface-2 p-3 ring-1 ring-foreground/5 sm:p-4">
              <fieldset className="flex flex-col gap-3">
                <legend className="sr-only">
                  {namaButir} {i + 1}
                </legend>
                <div className="flex items-center justify-between gap-2">
                  <p aria-hidden="true" className="text-sm font-semibold text-foreground">
                    {namaButir} {i + 1}
                  </p>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      data-fokus={`${b.id}-naik`}
                      disabled={i === 0}
                      onClick={() => geser(i, -1)}
                      aria-label={`Naikkan ${namaButir.toLowerCase()} ${i + 1}`}
                      title="Naikkan"
                    >
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      data-fokus={`${b.id}-turun`}
                      disabled={i === butir.length - 1}
                      onClick={() => geser(i, 1)}
                      aria-label={`Turunkan ${namaButir.toLowerCase()} ${i + 1}`}
                      title="Turunkan"
                    >
                      <ArrowDown aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => hapus(i)}
                      aria-label={`Hapus ${namaButir.toLowerCase()} ${i + 1}`}
                      title="Hapus"
                      className="text-danger-text hover:bg-danger-subtle"
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-6">
                  {kolom.map((k, ki) => (
                    <IsianTeks
                      key={k.kunci}
                      name={`${nama}-${b.id}-${k.kunci}`}
                      kirim={false}
                      label={k.label}
                      hint={k.hint}
                      maks={k.maks}
                      panjang={k.panjang}
                      paragraf={k.paragraf}
                      wajib={k.wajib}
                      placeholder={k.placeholder}
                      baris={3}
                      nilaiAwal={b.nilai[k.kunci] ?? ""}
                      nilai={b.nilai[k.kunci] ?? ""}
                      onNilai={(v) => isi(b.id, k.kunci, v)}
                      galat={tampilGalat ? galat[`${nama}.${i}.${k.kunci}`] : undefined}
                      className={cn(k.lebar === "sempit" ? "sm:col-span-2" : k.lebar === "sisa" ? "sm:col-span-4" : "sm:col-span-6")}
                      fokus={ki === 0 ? `${b.id}-isian` : undefined}
                    />
                  ))}
                </div>
              </fieldset>
            </li>
          ))}
        </ol>
      )}
      {galatDaftar ? <p className="text-sm font-medium text-danger-text" role="alert">{galatDaftar}</p> : null}
      <div>
        <Button type="button" variant="outline" data-fokus="tambah" onClick={tambah} disabled={penuh} className="w-full sm:w-auto">
          <Plus data-icon="inline-start" aria-hidden="true" />
          {labelTambah}
        </Button>
        {penuh ? <p className="mt-2 text-sm text-muted-foreground">Sudah mencapai batas {maks} butir.</p> : null}
      </div>
    </section>
  );
}
