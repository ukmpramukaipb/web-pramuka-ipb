"use client";

/**
 * Versi grafik yang dimuat malas (tugas 22.3): Recharts (~100 kB gzip) tidak ikut bundel awal halaman.
 * Placeholder Skeleton punya tinggi sama dengan grafik sehingga tidak menggeser tata letak (CLS).
 * Halaman Server Component mengimpor dari sini, bukan langsung dari berkas grafik.
 */
import dynamic from "next/dynamic";

import { Skeleton } from "@/components/ui/skeleton";

const placeholder = (tinggi: string) =>
  function Placeholder() {
    return <Skeleton className={`${tinggi} w-full rounded-lg`} role="status" aria-label="Memuat grafik" />;
  };

export const CashflowChart = dynamic(() => import("./CashflowChart").then((m) => m.CashflowChart), { ssr: false, loading: placeholder("h-72") });
export const LaporanDesainChart = dynamic(() => import("./LaporanDesainChart").then((m) => m.LaporanDesainChart), { ssr: false, loading: placeholder("h-64") });
export const TrenKehadiranChart = dynamic(() => import("./TrenKehadiranChart").then((m) => m.TrenKehadiranChart), { ssr: false, loading: placeholder("h-56") });
export const TrenSkorChart = dynamic(() => import("./TrenSkorChart").then((m) => m.TrenSkorChart), { ssr: false, loading: placeholder("h-60") });
