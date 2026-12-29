"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { akhiriSesiDiHalamanPublik } from "@/lib/auth/actions";
import { adaTandaSesiDiPeramban, halamanPublikMengakhiriSesi } from "@/lib/auth/sesi-publik";

/**
 * Dipasang di tata letak publik. Saat halaman publik benar-benar ditampilkan dan pengguna masih masuk,
 * sesi portal diakhiri (lihat `lib/auth/sesi-publik.ts`), lalu cache router dikosongkan agar tombol
 * Kembali tidak menampilkan halaman portal yang tersimpan di peramban. Tidak merender apa pun.
 */
export function BersihkanSesiPortal() {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (!halamanPublikMengakhiriSesi(pathname, new URLSearchParams(window.location.search))) return;
    if (!adaTandaSesiDiPeramban(document.cookie)) return;
    let batal = false;
    akhiriSesiDiHalamanPublik()
      .then((diakhiri) => {
        if (diakhiri && !batal) router.refresh();
      })
      .catch((e) => console.error("[sesi] gagal mengakhiri sesi di halaman publik", e));
    return () => {
      batal = true;
    };
  }, [pathname, router]);
  return null;
}
