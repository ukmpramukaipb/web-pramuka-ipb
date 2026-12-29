"use client";

import { useEffect, useRef, useState } from "react";
import { FIELD_CAPTCHA } from "@/lib/auth/captcha";

/** Bagian API `window.turnstile` yang dipakai (https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/). */
interface TurnstileApi {
  render(el: HTMLElement, opsi: Record<string, unknown>): string | undefined;
  reset(id: string): void;
  remove(id: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SKRIP = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let muatSkrip: Promise<TurnstileApi> | null = null;

/** Muat skrip Turnstile sekali per halaman. */
function skripTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  muatSkrip ??= new Promise<TurnstileApi>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = SKRIP;
    el.async = true;
    el.defer = true;
    el.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile tidak tersedia")));
    el.onerror = () => {
      muatSkrip = null;
      el.remove();
      reject(new Error("Skrip Turnstile gagal dimuat"));
    };
    document.head.appendChild(el);
  });
  return muatSkrip;
}

interface TurnstileProps {
  siteKey: string;
  /** Label aksi yang tampil di analitik Turnstile, mis. "masuk". */
  aksi: string;
  /** Berubah setiap kali formulir selesai dikirim: token lama sudah terpakai, widget diminta token baru. */
  ulang: number;
  onToken: (token: string | null) => void;
}

/**
 * Kotak pemeriksaan keamanan Cloudflare Turnstile (mode Managed: kebanyakan pengunjung cukup menunggu sebentar
 * tanpa mengeklik apa pun). Token dikirim lewat input tersembunyi `captchaToken` dan diperiksa Supabase Auth.
 */
export function Turnstile({ siteKey, aksi, ulang, onToken }: TurnstileProps) {
  const wadah = useRef<HTMLDivElement>(null);
  const idWidget = useRef<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [gagal, setGagal] = useState(false);
  const laporToken = useRef(onToken);
  useEffect(() => {
    laporToken.current = onToken;
  });

  useEffect(() => {
    let batal = false;
    const set = (t: string | null) => {
      setToken(t);
      laporToken.current(t);
    };
    skripTurnstile()
      .then((api) => {
        if (batal || !wadah.current) return;
        idWidget.current =
          api.render(wadah.current, {
            sitekey: siteKey,
            action: aksi,
            language: "id",
            theme: "light",
            size: "flexible",
            "response-field": false,
            "refresh-expired": "auto",
            callback: (t: string) => {
              setGagal(false);
              set(t);
            },
            "expired-callback": () => set(null),
            "timeout-callback": () => set(null),
            "error-callback": () => {
              setGagal(true);
              set(null);
              // Kembalikan false agar Turnstile tetap mencoba ulang sendiri.
              return false;
            },
          }) ?? null;
      })
      .catch(() => {
        if (!batal) setGagal(true);
      });
    return () => {
      batal = true;
      if (idWidget.current && window.turnstile) window.turnstile.remove(idWidget.current);
      idWidget.current = null;
    };
  }, [siteKey, aksi]);

  useEffect(() => {
    if (ulang === 0 || !idWidget.current || !window.turnstile) return;
    setToken(null);
    laporToken.current(null);
    window.turnstile.reset(idWidget.current);
  }, [ulang]);

  return (
    <div className="flex flex-col gap-1.5">
      <input type="hidden" name={FIELD_CAPTCHA} value={token ?? ""} />
      {/* Tinggi widget "flexible" 65 px: ruang dipesan agar tata letak tidak bergeser saat widget muncul. */}
      <div ref={wadah} className="min-h-[65px] w-full" />
      <p id="captcha-status" className="text-xs text-muted-foreground" aria-live="polite">
        {gagal
          ? "Pemeriksaan keamanan gagal dimuat. Periksa koneksi internet, matikan pemblokir iklan untuk situs ini, lalu muat ulang halaman."
          : token
            ? "Pemeriksaan keamanan selesai."
            : "Memeriksa keamanan, tunggu sebentar…"}
      </p>
    </div>
  );
}
