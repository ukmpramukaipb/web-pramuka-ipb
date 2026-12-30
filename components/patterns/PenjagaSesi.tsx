"use client";

import { useEffect, useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import {
  bacaAktivitasBersama,
  HEADER_ALASAN_SESI,
  JALUR_DETAK,
  KUNCI_AKTIVITAS,
  MENIT_BATAS_IDLE,
  putuskanPenjaga,
  SELANG_PERIKSA_MS,
  SELANG_TULIS_BERSAMA_MS,
  urlMasukSetelahSesi,
} from "@/lib/auth/penjaga-sesi";

/** Layar yang sedang ditandai "tetap aktif" (lihat `useLayarTetapAktif`). Satu daftar untuk seluruh halaman. */
const penahan = new Set<symbol>();

/**
 * Tandai layar yang memang ditampilkan lama tanpa disentuh, mis. layar QR presensi di proyektor. Selama komponen
 * terpasang, `aktif` bernilai true, dan halaman terlihat, layar dihitung sebagai aktivitas sehingga sesi tidak
 * berakhir di tengah rapat. Begitu halaman tersembunyi (pindah tab/aplikasi), batas idle berlaku seperti biasa.
 */
export function useLayarTetapAktif(aktif = true) {
  useEffect(() => {
    if (!aktif) return;
    const kunci = Symbol("layar-tetap-aktif");
    penahan.add(kunci);
    return () => {
      penahan.delete(kunci);
    };
  }, [aktif]);
}

const INTERAKSI = ["pointerdown", "keydown", "input", "scroll", "touchstart"] as const;
/** Interaksi beruntun (gulir, ketik) cukup dicatat sekali per detik. */
const JEDA_INTERAKSI_MS = 1000;
/** Detak gagal (jaringan putus/galat server) dicoba lagi setelah selang ini. */
const JEDA_ULANG_MS = 60_000;

function bacaBersama(sekarang: number): number {
  try {
    return bacaAktivitasBersama(window.localStorage.getItem(KUNCI_AKTIVITAS), sekarang) ?? 0;
  } catch {
    return 0; // mode privat Safari dapat menolak localStorage
  }
}

function tulisBersama(ms: number) {
  try {
    window.localStorage.setItem(KUNCI_AKTIVITAS, String(ms));
  } catch {
    // penyimpanan penuh atau ditolak: tab lain hanya tidak tahu aktivitas tab ini
  }
}

/**
 * Dipasang sekali di kerangka portal (AppShell). Sesi berakhir setelah 30 menit tanpa aktivitas, dan "aktivitas"
 * dihitung dari pemakaian sungguhan, bukan hanya pindah halaman:
 * - Ketuk, ketik, isian, gulir dicatat; selama halaman terlihat, detak dikirim paling sering tiap 4 menit bila ada
 *   interaksi sejak detak terakhir. Orang yang mengetik risalah 40 menit tidak kehilangan tulisannya.
 * - Aktivitas dibagikan antartab (localStorage + event `storage`): satu tab yang dipakai menjaga tab lain.
 * - Saat halaman kembali terlihat (`visibilitychange`, `pageshow` termasuk bfcache, `focus`) dan juga berkala,
 *   bila aktivitas terakhir sudah lewat batas, layar lama langsung ditutup, sesi diakhiri, lalu pindah ke halaman masuk.
 * Logika keputusan murni ada di lib/auth/penjaga-sesi.ts. Tidak merender apa pun kecuali saat sesi berakhir.
 */
export function PenjagaSesi() {
  const [berakhir, setBerakhir] = useState<string | null | false>(false);

  useEffect(() => {
    const muat = Date.now();
    // Request halaman ini sudah dihitung aktivitas oleh middleware.
    let interaksi = muat;
    let bersama = Math.max(muat, bacaBersama(muat));
    let detak = muat;
    let jedaSampai = 0;
    let tulisTerakhir = muat;
    let mengirim = false;
    let selesai = false;
    tulisBersama(muat);

    const terlihat = () => document.visibilityState === "visible";
    const keadaan = (sekarang: number) => ({ sekarang, aktivitasTerakhir: Math.max(interaksi, bersama), interaksiTerakhir: interaksi, detakTerakhir: detak, terlihat: terlihat() });

    const akhiri = async (alasan: string | null, akhiriDiServer: boolean) => {
      if (selesai) return;
      selesai = true;
      setBerakhir(alasan); // tutup layar lama segera, sebelum jaringan selesai
      if (akhiriDiServer) {
        try {
          await fetch(JALUR_DETAK, { method: "DELETE", cache: "no-store", credentials: "same-origin" });
        } catch {
          // Gagal tersambung: middleware tetap menolak sesi yang lewat batas pada request berikutnya.
        }
      }
      window.location.replace(urlMasukSetelahSesi(alasan, window.location.pathname + window.location.search));
    };

    const kirimDetak = async (sekarang: number) => {
      if (mengirim || sekarang < jedaSampai) return;
      mengirim = true;
      const sebelumnya = detak;
      detak = sekarang;
      try {
        const res = await fetch(JALUR_DETAK, { method: "POST", cache: "no-store", credentials: "same-origin" });
        if (res.status === 401) {
          // Sesi sudah tidak sah (lewat batas, keluar di tab lain, atau akun dinonaktifkan); server sudah mengakhirinya.
          void akhiri(res.headers.get(HEADER_ALASAN_SESI), false);
        } else if (!res.ok) {
          detak = sebelumnya;
          jedaSampai = sekarang + JEDA_ULANG_MS;
        }
      } catch {
        detak = sebelumnya;
        jedaSampai = sekarang + JEDA_ULANG_MS;
      } finally {
        mengirim = false;
      }
    };

    const catat = (sekarang: number) => {
      interaksi = sekarang;
      if (sekarang > bersama) bersama = sekarang;
      if (sekarang - tulisTerakhir >= SELANG_TULIS_BERSAMA_MS) {
        tulisTerakhir = sekarang;
        tulisBersama(sekarang);
      }
    };

    /** Periksa batas idle lebih dulu, baru hitung layar tetap aktif dan kirim detak bila perlu. */
    const periksa = (): boolean => {
      if (selesai) return false;
      const sekarang = Date.now();
      bersama = Math.max(bersama, bacaBersama(sekarang));
      if (putuskanPenjaga(keadaan(sekarang)) === "akhiri") {
        void akhiri("sesi-berakhir", true);
        return false;
      }
      if (penahan.size > 0 && terlihat()) catat(sekarang);
      if (putuskanPenjaga(keadaan(sekarang)) === "detak") void kirimDetak(sekarang);
      return true;
    };

    const onInteraksi = () => {
      if (selesai) return;
      const sekarang = Date.now();
      if (sekarang - interaksi < JEDA_INTERAKSI_MS) return;
      // Ketukan pertama setelah layar lama ditinggal tidak boleh menghidupkan sesi lagi.
      if (!periksa()) return;
      catat(sekarang);
      if (putuskanPenjaga(keadaan(sekarang)) === "detak") void kirimDetak(sekarang);
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key !== KUNCI_AKTIVITAS) return;
      const ms = bacaAktivitasBersama(e.newValue, Date.now());
      if (ms && ms > bersama) bersama = ms;
    };
    const onTampil = () => void periksa();

    const opsi = { capture: true, passive: true } as const;
    for (const jenis of INTERAKSI) window.addEventListener(jenis, onInteraksi, opsi);
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onTampil);
    window.addEventListener("focus", onTampil);
    document.addEventListener("visibilitychange", onTampil);
    const t = window.setInterval(onTampil, SELANG_PERIKSA_MS);
    return () => {
      for (const jenis of INTERAKSI) window.removeEventListener(jenis, onInteraksi, opsi);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", onTampil);
      window.removeEventListener("focus", onTampil);
      document.removeEventListener("visibilitychange", onTampil);
      window.clearInterval(t);
    };
  }, []);

  if (berakhir === false) return null;
  return (
    <div role="alert" className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-background px-6 text-center" data-testid="sesi-berakhir">
      <Spinner aria-hidden="true" className="size-6 text-primary" />
      <p className="text-base font-semibold text-foreground">Sesi berakhir</p>
      <p className="max-w-[40ch] text-sm text-muted-foreground">
        {berakhir === "sesi-berakhir" ? `Portal tidak dipakai selama ${MENIT_BATAS_IDLE} menit. ` : ""}Membuka halaman masuk…
      </p>
    </div>
  );
}
