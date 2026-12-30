"use client";

import { CircleCheck, DoorClosed, DoorOpen, Maximize2, Minimize2, Radio, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { useLayarTetapAktif } from "@/components/patterns/PenjagaSesi";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { aksiBukaSesi, aksiTutupSesi } from "@/lib/actions/rapat";
import type { StatusSesi } from "@/lib/services/rapat";
import { cn } from "@/lib/utils";
import { jamWIB } from "./format";

interface Props {
  awal: StatusSesi;
  /** Selang polling hitungan real-time (ms); 3–5 detik memenuhi Req 8.1. */
  pollMs?: number;
}

type Koneksi = "ok" | "terputus";

/** Masa berlaku satu kode (sama dengan `SLOT_KODE_MS` di domain; domain memuat `node:crypto` sehingga tidak diimpor ke klien). */
const SLOT_KODE_MS = 60_000;

/**
 * Layar penyelenggara: QR + kode 6 karakter yang berganti tiap 60 detik, hitung mundur, dan hitungan
 * Hadir/Terlambat/Izin/Sakit/Belum dengan polling (Supabase Realtime tidak dipakai agar mode demo tetap
 * sama dengan produksi). Waktu mundur dihitung dari jam server supaya tidak bergantung jam perangkat.
 */
export function QrPanel({ awal, pollMs = 4000 }: Props) {
  const router = useRouter();
  const [data, setData] = useState<StatusSesi>(awal);
  const [koneksi, setKoneksi] = useState<Koneksi>("ok");
  const [sisaMs, setSisaMs] = useState<number>(() => (awal.kode ? Math.max(0, new Date(awal.kode.berlakuSampai).getTime() - awal.waktuServer) : 0));
  const [gambar, setGambar] = useState<string | null>(null);
  const [penuh, setPenuh] = useState(false);
  const offset = useRef(awal.waktuServer - Date.now());
  const panel = useRef<HTMLDivElement>(null);
  const sedangMuat = useRef(false);

  // Layar ini dipasang di proyektor sepanjang rapat tanpa disentuh: selama terlihat, sesi masuk tidak berakhir
  // (batas idle 30 menit) dan polling di bawah tetap berjalan. Setelah sesi presensi ditutup, batas berlaku lagi.
  useLayarTetapAktif(data.sesi !== "ditutup");

  const muat = useCallback(async () => {
    if (sedangMuat.current) return;
    sedangMuat.current = true;
    try {
      const res = await fetch(`/api/presensi/sesi/${awal.rapat.id}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const baru = (await res.json()) as StatusSesi;
      offset.current = baru.waktuServer - Date.now();
      setData(baru);
      setKoneksi("ok");
    } catch {
      setKoneksi("terputus");
    } finally {
      sedangMuat.current = false;
    }
  }, [awal.rapat.id]);

  // Polling hitungan + kode.
  useEffect(() => {
    if (data.sesi === "ditutup") return;
    const t = setInterval(() => void muat(), pollMs);
    return () => clearInterval(t);
  }, [data.sesi, muat, pollMs]);

  // Hitung mundur 4×/detik; saat habis, ambil kode baru segera.
  useEffect(() => {
    if (!data.kode) return;
    const berakhir = new Date(data.kode.berlakuSampai).getTime();
    const tik = () => {
      const sisa = Math.max(0, berakhir - (Date.now() + offset.current));
      setSisaMs(sisa);
      if (sisa === 0) void muat();
    };
    tik();
    const t = setInterval(tik, 250);
    return () => clearInterval(t);
  }, [data.kode, muat]);

  // Gambar QR dibuat di klien dari token berlaku; token tidak pernah dikirim ke pihak ketiga.
  const token = data.kode?.tokenQr ?? null;
  useEffect(() => {
    let batal = false;
    if (!token) {
      setGambar(null);
      return;
    }
    QRCode.toDataURL(token, { width: 480, margin: 2, errorCorrectionLevel: "M" })
      .then((url) => {
        if (!batal) setGambar(url);
      })
      .catch(() => {
        if (!batal) setGambar(null);
      });
    return () => {
      batal = true;
    };
  }, [token]);

  useEffect(() => {
    const onChange = () => setPenuh(document.fullscreenElement === panel.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const r = data.rekap;
  const hadirTotal = r.hadir + r.terlambat;
  const butuh = Math.floor(r.pesertaWajib / 2) + 1;
  const detik = Math.ceil(sisaMs / 1000);
  const persenSisa = Math.min(100, (sisaMs / SLOT_KODE_MS) * 100);

  const hitungan: { label: string; nilai: number; tone: string }[] = [
    { label: "Hadir", nilai: r.hadir, tone: "text-success-text" },
    { label: "Terlambat", nilai: r.terlambat, tone: "text-warning-text" },
    { label: "Izin", nilai: r.izin, tone: "text-info-text" },
    { label: "Sakit", nilai: r.sakit, tone: "text-info-text" },
    { label: "Belum presensi", nilai: r.belumPresensi, tone: "text-foreground" },
  ];

  return (
    <div ref={panel} className={cn("flex flex-col gap-6 bg-background", penuh && "min-h-dvh overflow-auto p-6")}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        {/* QR + kode */}
        <section aria-labelledby="judul-qr" className="flex flex-col items-center gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-6">
          <div className="flex w-full items-center justify-between gap-2">
            <h2 id="judul-qr" className="text-base font-semibold text-foreground">
              Kode presensi
            </h2>
            {data.sesi === "terbuka" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success-subtle px-2.5 py-1 text-xs font-semibold text-success-text">
                <Radio className="size-3.5" aria-hidden="true" />
                Sesi terbuka
              </span>
            ) : data.sesi === "ditutup" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-label">
                <DoorClosed className="size-3.5" aria-hidden="true" />
                Sesi ditutup
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-info-subtle px-2.5 py-1 text-xs font-semibold text-info-text">
                <DoorOpen className="size-3.5" aria-hidden="true" />
                Sesi belum dibuka
              </span>
            )}
          </div>

          {data.sesi === "terbuka" && data.kode ? (
            <>
              <div className="relative aspect-square w-full max-w-[min(100%,22rem)] rounded-lg bg-white p-1 ring-2 ring-primary/30">
                {gambar ? (
                  // eslint-disable-next-line @next/next/no-img-element -- data URL dibuat di klien; next/image tidak berlaku
                  <img src={gambar} alt={`Kode QR presensi ${data.rapat.judul}. Pindai dengan aplikasi Pramuka IPB atau ketik kode di bawahnya.`} className="size-full" width={480} height={480} />
                ) : (
                  <Skeleton className="size-full" />
                )}
              </div>
              <div className="flex flex-col items-center gap-1">
                <p className="text-xs font-medium text-muted-foreground">Atau ketik kode ini di halaman Presensi</p>
                <output data-testid="kode-presensi" aria-label={`Kode presensi ${data.kode.kode.split("").join(" ")}`} className="nums font-mono text-4xl font-bold tracking-[0.18em] text-anggrek-800 sm:text-5xl">
                  {data.kode.kode}
                </output>
              </div>
              <div className="flex w-full flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Berganti otomatis</span>
                  <span className="nums font-semibold text-foreground" data-testid="hitung-mundur">
                    {detik} dtk
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted" role="presentation">
                  <div className={cn("h-full rounded-full transition-[width] duration-200 ease-linear", detik <= 10 ? "bg-danger" : "bg-accent")} style={{ width: `${persenSisa}%` }} />
                </div>
              </div>
            </>
          ) : data.sesi === "belum" ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Buka sesi presensi saat rapat dimulai. Kode QR akan tampil di sini dan berganti tiap 60 detik.</p>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">Sesi presensi sudah ditutup. Peserta wajib tanpa keterangan dicatat Alpa.</p>
          )}

          <div className="flex w-full flex-wrap items-center justify-center gap-2">
            {data.sesi === "belum" && data.rapat.status === "terjadwal" ? (
              <ActionForm action={aksiBukaSesi} onSuccess={() => { void muat(); router.refresh(); }} errorDisplay="toast">
                <input type="hidden" name="rapatId" value={awal.rapat.id} />
                <SubmitButton icon={<DoorOpen data-icon="inline-start" aria-hidden="true" />} pendingText="Membuka…">
                  Buka sesi presensi
                </SubmitButton>
              </ActionForm>
            ) : null}
            {data.sesi === "terbuka" ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (document.fullscreenElement) void document.exitFullscreen();
                    else void panel.current?.requestFullscreen?.();
                  }}
                >
                  {penuh ? <Minimize2 data-icon="inline-start" aria-hidden="true" /> : <Maximize2 data-icon="inline-start" aria-hidden="true" />}
                  {penuh ? "Keluar layar penuh" : "Layar penuh"}
                </Button>
                <FormDialog
                  trigger={
                    <Button
                      type="button"
                      variant="destructive-subtle"
                      // Dialog tampil di luar panel; keluar dari layar penuh dulu agar dialog terlihat.
                      onClick={() => {
                        if (document.fullscreenElement) void document.exitFullscreen();
                      }}
                    >
                      <DoorClosed data-icon="inline-start" aria-hidden="true" />
                      Tutup sesi
                    </Button>
                  }
                  title="Tutup sesi presensi?"
                  description="Kode QR berhenti berlaku dan peserta wajib yang belum presensi tanpa izin dicatat Alpa. Sesi yang sudah ditutup tidak bisa dibuka lagi; perbaikan hanya lewat koreksi presensi satu per satu."
                  action={aksiTutupSesi}
                  submitLabel="Ya, tutup sesi"
                  submitVariant="destructive"
                  pendingText="Menutup…"
                  hidden={{ rapatId: awal.rapat.id }}
                  onSuccess={() => {
                    void muat();
                    router.refresh();
                  }}
                />
              </>
            ) : null}
          </div>
        </section>

        {/* Hitungan real-time */}
        <section aria-labelledby="judul-hitungan" className="flex min-w-0 flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 id="judul-hitungan" className="text-base font-semibold text-foreground">
              Kehadiran saat ini
            </h2>
            <span className={cn("text-xs", koneksi === "ok" ? "text-muted-foreground" : "font-semibold text-danger-text")} role="status">
              {koneksi === "ok" ? `Diperbarui otomatis tiap ${Math.round(pollMs / 1000)} detik` : "Koneksi terputus, mencoba lagi…"}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {hitungan.map((h) => (
              <div key={h.label} className="flex flex-col gap-1 rounded-xl bg-card p-3 ring-1 ring-foreground/10">
                <dt className="text-xs font-medium text-muted-foreground">{h.label}</dt>
                <dd className={cn("nums text-3xl font-semibold", h.tone)} data-testid={`hitung-${h.label.toLowerCase().replace(/\s+/g, "-")}`}>
                  {h.nilai}
                </dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <div className="flex items-center gap-2 text-sm text-foreground">
              <Users className="size-4 text-primary" aria-hidden="true" />
              <span className="nums">
                <strong className="font-semibold">{hadirTotal}</strong> dari {r.pesertaWajib} peserta wajib hadir
              </span>
            </div>
            {data.wajibKuorum ? (
              r.kuorumTercapai ? (
                <p className="inline-flex w-fit items-center gap-1.5 rounded-full bg-success-subtle px-3 py-1 text-sm font-semibold text-success-text" data-testid="status-kuorum">
                  <CircleCheck className="size-4" aria-hidden="true" />
                  Kuorum tercapai
                </p>
              ) : (
                <p className="nums text-sm text-muted-foreground" data-testid="status-kuorum">
                  Kuorum belum tercapai: butuh {Math.max(0, butuh - hadirTotal)} peserta lagi (lebih dari 50%).
                </p>
              )
            ) : (
              <p className="text-sm text-muted-foreground">Jenis rapat ini tidak mensyaratkan kuorum.</p>
            )}
          </div>
          <div className="flex flex-col gap-2 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <h3 className="text-sm font-semibold text-foreground">Baru saja presensi</h3>
            {data.terbaru.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada yang presensi. Peserta memindai QR atau mengetik kode di halaman Presensi.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {data.terbaru.map((t) => (
                  <li key={t.anggotaId} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 truncate text-sm font-medium text-foreground">{t.nama}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      {t.waktu ? <span className="nums text-xs text-muted-foreground">{jamWIB(t.waktu).replace(" WIB", "")}</span> : null}
                      <StatusBadge domain="presensi" status={t.status} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
