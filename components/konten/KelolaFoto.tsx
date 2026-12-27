"use client";

/**
 * Kelola foto berita/galeri: tambah dari galeri atau kamera ponsel, dikecilkan di peramban, diunggah satu per satu
 * dengan progres, lalu bisa diberi keterangan, diurutkan (Naik/Turun), dijadikan sampul, atau dihapus. Unggahan yang
 * gagal bisa diulang tanpa memilih foto lagi; tulisan di editor tidak terpengaruh.
 */
import { ArrowDown, ArrowUp, CircleAlert, CircleCheck, ImagePlus, LoaderCircle, RotateCcw, Star, Trash2 } from "lucide-react";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ACCEPT_FOTO, formatByte } from "@/lib/gambar/jenis";
import { GambarTidakTerbacaError, type HasilKompres, kompresFoto } from "@/lib/gambar/kompres";
import type { FotoKonten } from "@/lib/services/konten";
import { cn } from "@/lib/utils";

export interface FotoEditor {
  kunci: string;
  status: "memproses" | "mengunggah" | "siap" | "gagal";
  persen: number;
  pesan?: string;
  /** Gagal karena jaringan/server (bisa diulang), bukan karena berkas tak terbaca. */
  bisaUlang?: boolean;
  /** Sumber thumbnail: URL objek lokal atau URL server. */
  pratinjau: string;
  nama: string;
  keterangan: string;
  ukuranAsli?: number;
  ukuranHasil?: number;
  /** Sudah menjadi bagian konten di server (dihapus dari penyimpanan hanya saat konten disimpan tanpanya). */
  tersimpan: boolean;
  file?: File;
  hasil?: HasilKompres;
  data?: FotoKonten;
}

export const fotoDariServer = (f: FotoKonten, tersimpan: boolean): FotoEditor => ({
  kunci: f.id,
  status: "siap",
  persen: 100,
  pratinjau: f.urlKecil,
  nama: f.nama,
  keterangan: f.keterangan,
  tersimpan,
  data: f,
});

/** Kirim satu foto dengan progres unggah (fetch belum menyediakan progres unggah). */
function kirimFoto(fd: FormData, onPersen: (p: number) => void): Promise<FotoKonten> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/konten/gambar");
    xhr.timeout = 120_000;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onPersen(Math.min(99, (e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let body: { foto?: FotoKonten; pesan?: string } = {};
      try {
        body = JSON.parse(xhr.responseText) as typeof body;
      } catch {
        // respons bukan JSON (mis. 413 dari server perantara)
      }
      if (xhr.status >= 200 && xhr.status < 300 && body.foto) resolve(body.foto);
      else if (xhr.status === 413) reject(new Error("Foto terlalu besar untuk dikirim. Pilih foto lain."));
      else reject(new Error(body.pesan ?? "Unggahan gagal. Tekan Coba lagi."));
    };
    xhr.onerror = () => reject(new Error("Koneksi terputus. Periksa sinyal, lalu tekan Coba lagi."));
    xhr.ontimeout = () => reject(new Error("Unggahan terlalu lama. Periksa sinyal, lalu tekan Coba lagi."));
    xhr.send(fd);
  });
}

/** Hapus unggahan yang belum tersimpan di konten (abaikan galat: paling buruk berkas tertinggal). */
export function buangUnggahan(kontenId: string, id: string) {
  void fetch("/api/konten/gambar", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kontenId, id }), keepalive: true }).catch(() => undefined);
}

let urut = 0;
const kunciBaru = () => `lokal-${Date.now().toString(36)}-${(urut++).toString(36)}`;

export function KelolaFoto({
  kontenId,
  foto,
  setFoto,
  maks,
  jenis,
  galat,
}: {
  kontenId: string;
  foto: readonly FotoEditor[];
  setFoto: React.Dispatch<React.SetStateAction<FotoEditor[]>>;
  maks: number;
  jenis: "berita" | "galeri";
  galat?: string;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const antrean = useRef<Promise<void>>(Promise.resolve());
  const dibuang = useRef(new Set<string>());
  const [seret, setSeret] = useState(false);
  const [umumkan, setUmumkan] = useState("");
  const daftarRef = useRef<HTMLOListElement>(null);

  const ubah = (kunci: string, patch: Partial<FotoEditor>) => setFoto((xs) => xs.map((x) => (x.kunci === kunci ? { ...x, ...patch } : x)));

  // Cabut URL objek lokal saat komponen dilepas.
  const fotoRef = useRef(foto);
  fotoRef.current = foto;
  useEffect(
    () => () => {
      for (const f of fotoRef.current) if (f.pratinjau.startsWith("blob:")) URL.revokeObjectURL(f.pratinjau);
    },
    [],
  );

  async function jalankan(kunci: string, file: File, hasilAda?: HasilKompres) {
    try {
      let hasil = hasilAda;
      if (!hasil) {
        ubah(kunci, { status: "memproses", persen: 0, pesan: undefined });
        hasil = await kompresFoto(file);
        ubah(kunci, { hasil, ukuranHasil: hasil.besar.size, pratinjau: URL.createObjectURL(hasil.kecil) });
      }
      if (dibuang.current.has(kunci)) return;
      ubah(kunci, { status: "mengunggah", persen: 0, pesan: undefined });
      const fd = new FormData();
      fd.set("kontenId", kontenId);
      fd.set("nama", file.name.slice(0, 200));
      fd.set("lebar", String(hasil.lebar));
      fd.set("tinggi", String(hasil.tinggi));
      fd.set("besar", hasil.besar, `foto.${hasil.ekstensi}`);
      fd.set("kecil", hasil.kecil, `foto-kecil.${hasil.ekstensi}`);
      const data = await kirimFoto(fd, (p) => ubah(kunci, { persen: p }));
      if (dibuang.current.has(kunci)) {
        buangUnggahan(kontenId, data.id);
        return;
      }
      ubah(kunci, { status: "siap", persen: 100, data, file: undefined, hasil: undefined });
      setUmumkan(`Foto ${file.name} siap.`);
    } catch (e) {
      const pesan = e instanceof Error && e.message ? e.message : "Foto gagal diproses. Coba lagi.";
      ubah(kunci, { status: "gagal", pesan, bisaUlang: !(e instanceof GambarTidakTerbacaError) });
      setUmumkan(`Foto ${file.name} gagal: ${pesan}`);
    }
  }

  const antrekan = (kunci: string, file: File, hasil?: HasilKompres) => {
    antrean.current = antrean.current.then(() => jalankan(kunci, file, hasil));
  };

  function tambah(files: FileList | File[]) {
    const daftar = Array.from(files).filter((f) => f.size > 0);
    if (daftar.length === 0) return;
    const sisa = maks - foto.length;
    if (sisa <= 0) {
      toast.error(`Sudah ada ${maks} foto, batas maksimal. Hapus sebagian foto dulu.`);
      return;
    }
    const dipakai = daftar.slice(0, sisa);
    if (daftar.length > sisa) toast.warning(`Hanya ${sisa} foto pertama yang ditambahkan. Batas ${maks} foto per ${jenis === "berita" ? "berita" : "album"}.`);
    const baru: FotoEditor[] = dipakai.map((file) => ({ kunci: kunciBaru(), status: "memproses", persen: 0, pratinjau: "", nama: file.name, keterangan: "", ukuranAsli: file.size, tersimpan: false, file }));
    setFoto((xs) => [...xs, ...baru]);
    for (const f of baru) antrekan(f.kunci, f.file!);
  }

  function ulang(f: FotoEditor) {
    if (!f.file) return;
    antrekan(f.kunci, f.file, f.hasil);
  }

  function pindah(i: number, ke: number) {
    if (ke < 0 || ke >= foto.length) return;
    setFoto((xs) => {
      const salin = [...xs];
      const [x] = salin.splice(i, 1);
      salin.splice(ke, 0, x!);
      return salin;
    });
    setUmumkan(ke === 0 ? "Foto dijadikan sampul." : `Foto dipindah ke urutan ${ke + 1}.`);
  }

  function hapus(i: number) {
    const f = foto[i];
    if (!f) return;
    dibuang.current.add(f.kunci);
    setFoto((xs) => xs.filter((x) => x.kunci !== f.kunci));
    let diurungkan = false;
    const selesai = () => {
      if (diurungkan) return;
      if (f.pratinjau.startsWith("blob:")) URL.revokeObjectURL(f.pratinjau);
      if (!f.tersimpan && f.data) buangUnggahan(kontenId, f.data.id);
    };
    toast("Foto dihapus dari daftar.", {
      description: f.tersimpan ? "Foto benar-benar terhapus setelah Anda menyimpan." : undefined,
      duration: 8000,
      action: {
        label: "Urungkan",
        onClick: () => {
          diurungkan = true;
          dibuang.current.delete(f.kunci);
          setFoto((xs) => {
            const salin = [...xs];
            salin.splice(Math.min(i, salin.length), 0, f);
            return salin;
          });
        },
      },
      onAutoClose: selesai,
      onDismiss: selesai,
    });
  }

  const siap = foto.filter((f) => f.status === "siap").length;
  return (
    <section aria-labelledby={`${id}-judul`} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`${id}-judul`} className="text-base font-semibold text-foreground">
          {jenis === "berita" ? "Foto" : "Foto album"}
          {jenis === "galeri" ? <span className="text-danger-text" aria-hidden="true"> *</span> : null}
        </h2>
        <p className="nums text-sm text-muted-foreground">
          {foto.length} dari {maks} foto
        </p>
      </div>
      <p id={`${id}-ket`} className="text-sm leading-6 text-muted-foreground">
        {jenis === "berita" ? "Foto pertama menjadi sampul berita. " : "Foto pertama menjadi sampul album. "}
        Foto langsung dari kamera ponsel boleh dipakai: ukurannya dikecilkan otomatis sebelum dikirim.
      </p>
      <label
        htmlFor={`${id}-input`}
        onDragOver={(e) => {
          e.preventDefault();
          setSeret(true);
        }}
        onDragLeave={() => setSeret(false)}
        onDrop={(e) => {
          e.preventDefault();
          setSeret(false);
          tambah(e.dataTransfer.files);
        }}
        data-dragging={seret || undefined}
        data-invalid={galat ? true : undefined}
        className={cn(
          "flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-input bg-input-bg px-4 py-5 text-center transition-colors",
          "hover:border-primary hover:bg-primary-subtle has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2",
          "data-dragging:border-primary data-dragging:bg-primary-subtle data-invalid:border-danger",
          foto.length >= maks && "pointer-events-none opacity-60",
        )}
      >
        <ImagePlus className="size-7 text-primary" aria-hidden="true" />
        <span className="text-base font-semibold text-primary">Tambah foto</span>
        <span className="text-sm text-muted-foreground">Pilih dari galeri atau ambil dengan kamera. Bisa beberapa sekaligus.</span>
        <span className="text-xs text-muted-foreground">JPG, PNG, WebP, atau HEIC (iPhone)</span>
        <input
          ref={inputRef}
          id={`${id}-input`}
          type="file"
          multiple
          accept={ACCEPT_FOTO}
          disabled={foto.length >= maks}
          aria-describedby={[`${id}-ket`, galat ? `${id}-galat` : null].filter(Boolean).join(" ")}
          aria-invalid={galat ? true : undefined}
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) tambah(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      {galat ? (
        <p id={`${id}-galat`} className="text-sm font-medium text-danger-text">
          {galat}
        </p>
      ) : null}
      <p className="sr-only" aria-live="polite">
        {umumkan}
      </p>
      {foto.length > 0 ? (
        <ol ref={daftarRef} className="flex flex-col gap-3" aria-label={`Daftar foto, ${siap} siap`}>
          {foto.map((f, i) => {
            const sibuk = f.status === "memproses" || f.status === "mengunggah";
            return (
              <li key={f.kunci} className={cn("rounded-xl border bg-surface p-3", f.status === "gagal" ? "border-danger" : "border-border")} data-status={f.status}>
                <div className="flex gap-3">
                  <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-muted sm:size-24">
                    {f.pratinjau ? (
                      <Image src={f.pratinjau} alt="" fill unoptimized sizes="96px" className="object-cover" />
                    ) : (
                      <span className="flex size-full items-center justify-center text-muted-foreground">
                        <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
                      </span>
                    )}
                    {i === 0 ? (
                      <Badge variant="accent" className="absolute top-1 left-1">
                        Sampul
                      </Badge>
                    ) : null}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <p className="nums flex items-center gap-1.5 text-sm font-medium text-foreground">
                      <span className="text-muted-foreground">{i + 1}.</span>
                      <span className="truncate">{f.nama || "Foto"}</span>
                    </p>
                    {f.status === "memproses" ? (
                      <p className="flex items-center gap-1.5 text-sm text-label">
                        <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden="true" />
                        Mengecilkan foto…
                      </p>
                    ) : null}
                    {f.status === "mengunggah" ? (
                      <div className="flex items-center gap-2">
                        <Progress value={f.persen} className="h-2" aria-label={`Unggahan ${f.nama}`} />
                        <span className="nums w-10 shrink-0 text-right text-xs text-muted-foreground">{Math.round(f.persen)}%</span>
                      </div>
                    ) : null}
                    {f.status === "siap" ? (
                      <p className="flex items-center gap-1.5 text-xs text-success-text">
                        <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
                        {f.ukuranAsli && f.ukuranHasil ? `Siap. ${formatByte(f.ukuranAsli)} dikecilkan menjadi ${formatByte(f.ukuranHasil)}.` : "Siap."}
                      </p>
                    ) : null}
                    {f.status === "gagal" ? (
                      <div className="flex flex-col items-start gap-2">
                        <p className="flex items-start gap-1.5 text-sm text-danger-text">
                          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                          {f.pesan}
                        </p>
                        {f.bisaUlang && f.file ? (
                          <Button type="button" size="sm" variant="outline" onClick={() => ulang(f)}>
                            <RotateCcw data-icon="inline-start" aria-hidden="true" />
                            Coba lagi
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
                {f.status === "siap" ? (
                  <div className="mt-3">
                    <label htmlFor={`${id}-ket-${f.kunci}`} className="text-sm font-medium text-label">
                      Keterangan foto <span className="font-normal text-muted-foreground">(boleh dikosongkan)</span>
                    </label>
                    <Input
                      id={`${id}-ket-${f.kunci}`}
                      className="mt-1"
                      value={f.keterangan}
                      maxLength={300}
                      placeholder="Contoh: Peserta mendirikan tenda di Cibodas"
                      onChange={(e) => ubah(f.kunci, { keterangan: e.target.value })}
                    />
                  </div>
                ) : null}
                <div className="mt-3 grid grid-cols-4 gap-1.5">
                  <Button type="button" variant="ghost" size="sm" className="h-11 flex-col gap-0 px-1 text-xs" disabled={i === 0 || sibuk} onClick={() => pindah(i, i - 1)} aria-label={`Naik: foto ${i + 1}`}>
                    <ArrowUp aria-hidden="true" />
                    Naik
                  </Button>
                  <Button type="button" variant="ghost" size="sm" className="h-11 flex-col gap-0 px-1 text-xs" disabled={i === foto.length - 1 || sibuk} onClick={() => pindah(i, i + 1)} aria-label={`Turun: foto ${i + 1}`}>
                    <ArrowDown aria-hidden="true" />
                    Turun
                  </Button>
                  <Button type="button" variant="ghost" size="sm" className="h-11 flex-col gap-0 px-1 text-xs" disabled={i === 0 || f.status !== "siap"} onClick={() => pindah(i, 0)} aria-label={`Jadikan sampul: foto ${i + 1}`}>
                    <Star aria-hidden="true" />
                    <span className="sm:hidden">Sampul</span>
                    <span className="hidden sm:inline">Jadikan sampul</span>
                  </Button>
                  <Button type="button" variant="ghost" size="sm" className="h-11 flex-col gap-0 px-1 text-xs text-danger-text hover:bg-danger-subtle" onClick={() => hapus(i)} aria-label={`Hapus: foto ${i + 1}`}>
                    <Trash2 aria-hidden="true" />
                    Hapus
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}
    </section>
  );
}
