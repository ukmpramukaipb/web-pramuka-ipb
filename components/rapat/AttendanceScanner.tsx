"use client";

import { Camera, CameraOff, CircleAlert, CircleCheck, Clock, Keyboard, ScanLine } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { jamWIB } from "./format";

/** Subset API BarcodeDetector (belum ada di lib.dom TypeScript). */
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => BarcodeDetectorLike;

function ambilDetektor(): BarcodeDetectorCtor | null {
  const ctor = (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  return typeof ctor === "function" ? ctor : null;
}

export interface SesiTerbuka {
  id: string;
  judul: string;
  /** ISO */
  mulai: string;
  sudahTercatat: "Hadir" | "Terlambat" | null;
}

type Hasil =
  | { fase: "idle" }
  | { fase: "memproses" }
  | { fase: "sukses"; status: "Hadir" | "Terlambat"; ulang: boolean; judul: string; waktu: string | null }
  | { fase: "gagal"; pesan: string };

interface Respons {
  ok: boolean;
  hasil?: "dicatat" | "sudah_tercatat" | "diperbarui";
  status?: "Hadir" | "Terlambat" | "Izin" | "Sakit" | "Alpa";
  waktu?: string | null;
  rapat?: { id: string; judul: string };
  pesan?: string;
}

/**
 * Pemindai presensi untuk ponsel (≥ 360 px): kamera QR bila peramban punya BarcodeDetector, selain itu
 * (atau bila kamera ditolak) ketik kode 6 karakter. Kontrol ≥ 44 px, input 16 px agar iOS tidak memperbesar halaman.
 */
export function AttendanceScanner({ sesi }: { sesi: readonly SesiTerbuka[] }) {
  const router = useRouter();
  const idKode = useId();
  const [hasil, setHasil] = useState<Hasil>({ fase: "idle" });
  const [kode, setKode] = useState("");
  const [kamera, setKamera] = useState<"belum" | "mendukung" | "tidak" | "aktif" | "ditolak">("belum");
  const video = useRef<HTMLVideoElement>(null);
  const aliran = useRef<MediaStream | null>(null);
  const sibuk = useRef(false);

  useEffect(() => {
    const adaKamera = typeof navigator !== "undefined" && Boolean(navigator.mediaDevices) && typeof navigator.mediaDevices.getUserMedia === "function";
    setKamera(ambilDetektor() && adaKamera ? "mendukung" : "tidak");
  }, []);

  const hentikanKamera = useCallback(() => {
    aliran.current?.getTracks().forEach((t) => t.stop());
    aliran.current = null;
    if (video.current) video.current.srcObject = null;
    setKamera((k) => (k === "aktif" ? "mendukung" : k));
  }, []);

  useEffect(() => hentikanKamera, [hentikanKamera]);

  const kirim = useCallback(
    async (nilai: string) => {
      const teks = nilai.trim();
      if (!teks || sibuk.current) return;
      sibuk.current = true;
      setHasil({ fase: "memproses" });
      try {
        const res = await fetch("/api/presensi/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kode: teks }),
        });
        const json = (await res.json().catch(() => ({}))) as Respons;
        if (res.ok && json.ok && (json.status === "Hadir" || json.status === "Terlambat")) {
          setHasil({ fase: "sukses", status: json.status, ulang: json.hasil === "sudah_tercatat", judul: json.rapat?.judul ?? "rapat", waktu: json.waktu ?? null });
          setKode("");
          router.refresh();
        } else if (res.ok && json.ok) {
          setHasil({ fase: "sukses", status: "Hadir", ulang: true, judul: json.rapat?.judul ?? "rapat", waktu: json.waktu ?? null });
        } else {
          setHasil({ fase: "gagal", pesan: json.pesan ?? "Presensi gagal. Coba lagi." });
        }
      } catch {
        setHasil({ fase: "gagal", pesan: "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi." });
      } finally {
        sibuk.current = false;
      }
    },
    [router],
  );

  async function mulaiKamera() {
    const Detektor = ambilDetektor();
    if (!Detektor) return;
    setHasil({ fase: "idle" });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      aliran.current = stream;
      setKamera("aktif");
      const el = video.current;
      if (!el) return;
      el.srcObject = stream;
      await el.play().catch(() => undefined);
      const detektor = new Detektor({ formats: ["qr_code"] });
      const tik = async () => {
        if (!aliran.current || !video.current) return;
        try {
          const temuan = await detektor.detect(video.current);
          const nilai = temuan[0]?.rawValue;
          if (nilai) {
            hentikanKamera();
            await kirim(nilai);
            return;
          }
        } catch {
          /* bingkai belum siap; coba lagi */
        }
        setTimeout(() => void tik(), 250);
      };
      void tik();
    } catch {
      hentikanKamera();
      setKamera("ditolak");
    }
  }

  const memproses = hasil.fase === "memproses";
  const bisaKamera = kamera === "mendukung" || kamera === "aktif";

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5">
      {/* Sesi yang sedang terbuka */}
      <section aria-labelledby="judul-sesi" className="flex flex-col gap-2">
        <h2 id="judul-sesi" className="text-sm font-semibold text-foreground">
          Sesi presensi terbuka
        </h2>
        {sesi.length === 0 ? (
          <p className="rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground">Belum ada sesi presensi yang dibuka untuk Anda. Tunggu penyelenggara membuka sesi, lalu masukkan kode.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {sesi.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 rounded-lg bg-success-subtle px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-success-text">{s.judul}</span>
                  <span className="nums block text-xs text-success-text">Mulai {jamWIB(s.mulai)}</span>
                </span>
                {s.sudahTercatat ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-success-text">
                    <CircleCheck className="size-4" aria-hidden="true" />
                    {s.sudahTercatat}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Hasil (aria-live agar terbaca pembaca layar) */}
      <div aria-live="polite" className="empty:hidden">
        {hasil.fase === "sukses" ? (
          <div role="status" data-testid="hasil-presensi" className={cn("flex items-start gap-3 rounded-xl p-4", hasil.status === "Hadir" ? "bg-success-subtle text-success-text" : "bg-warning-subtle text-warning-text")}>
            {hasil.status === "Hadir" ? <CircleCheck className="mt-0.5 size-6 shrink-0" aria-hidden="true" /> : <Clock className="mt-0.5 size-6 shrink-0" aria-hidden="true" />}
            <div className="flex flex-col gap-0.5">
              <p className="text-lg font-bold">{hasil.ulang ? `Sudah tercatat: ${hasil.status}` : `Presensi tercatat: ${hasil.status}`}</p>
              <p className="text-sm">
                {hasil.judul}
                {hasil.waktu ? <span className="nums"> · {jamWIB(hasil.waktu)}</span> : null}
              </p>
              {hasil.ulang ? <p className="text-xs">Catatan presensi pertama Anda dipertahankan.</p> : null}
            </div>
          </div>
        ) : null}
        {hasil.fase === "gagal" ? (
          <div role="alert" data-testid="galat-presensi" className="flex items-start gap-3 rounded-xl bg-danger-subtle p-4 text-danger-text">
            <CircleAlert className="mt-0.5 size-6 shrink-0" aria-hidden="true" />
            <p className="text-base font-semibold">{hasil.pesan}</p>
          </div>
        ) : null}
      </div>

      {/* Kamera */}
      <section aria-labelledby="judul-kamera" className="flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <h2 id="judul-kamera" className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <ScanLine className="size-4 text-primary" aria-hidden="true" />
          Pindai kode QR
        </h2>
        {kamera === "aktif" ? (
          <>
            <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-gudep-950 ring-2 ring-primary/40">
              <video ref={video} playsInline muted className="size-full object-cover" aria-label="Pratinjau kamera untuk memindai kode QR" />
              <div className="pointer-events-none absolute inset-8 rounded-lg border-2 border-accent" aria-hidden="true" />
            </div>
            <Button type="button" variant="outline" onClick={hentikanKamera}>
              <CameraOff data-icon="inline-start" aria-hidden="true" />
              Matikan kamera
            </Button>
          </>
        ) : bisaKamera ? (
          <Button type="button" onClick={() => void mulaiKamera()} disabled={memproses} className="touch-manipulation">
            <Camera data-icon="inline-start" aria-hidden="true" />
            Buka kamera
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">
            {kamera === "ditolak" ? "Izin kamera ditolak atau kamera tidak tersedia. " : kamera === "tidak" ? "Peramban ini belum mendukung pemindaian QR dari kamera. " : ""}
            Ketik kode 6 karakter yang tampil di layar penyelenggara.
          </p>
        )}
      </section>

      {/* Kode manual: selalu tersedia sebagai cadangan */}
      <form
        className="flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void kirim(kode);
        }}
      >
        <label htmlFor={idKode} className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Keyboard className="size-4 text-primary" aria-hidden="true" />
          Atau ketik kode presensi
        </label>
        <Input
          id={idKode}
          name="kode"
          value={kode}
          onChange={(e) => setKode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
          inputMode="text"
          autoCapitalize="characters"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="send"
          maxLength={6}
          placeholder="ABC123"
          className="h-14 text-center font-mono text-2xl font-bold tracking-[0.3em] uppercase md:text-2xl"
          aria-describedby={`${idKode}-ket`}
        />
        <p id={`${idKode}-ket`} className="text-xs text-muted-foreground">
          6 huruf dan angka. Kode berganti tiap 60 detik, jadi ketik kode yang sedang tampil.
        </p>
        <Button type="submit" size="lg" disabled={memproses || kode.length < 6} className="touch-manipulation">
          {memproses ? <Spinner data-icon="inline-start" aria-hidden="true" /> : <CircleCheck data-icon="inline-start" aria-hidden="true" />}
          {memproses ? "Memeriksa kode…" : "Catat kehadiran"}
        </Button>
      </form>
    </div>
  );
}
