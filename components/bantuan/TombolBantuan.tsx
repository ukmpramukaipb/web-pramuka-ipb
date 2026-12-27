"use client";

import { CircleHelp } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Button } from "@/components/ui/button";
import { tujuanBantuan } from "@/lib/bantuan/rute";

/**
 * Tombol "?" di kepala halaman: membuka panduan untuk halaman yang sedang dibuka, atau pusat bantuan
 * portal bila halaman belum punya panduan khusus. Disembunyikan di halaman bantuan itu sendiri.
 */
export function TombolBantuan() {
  const pathname = usePathname() ?? "";
  if (/^\/(anggota|pengurus|pembina)\/bantuan(\/|$)/.test(pathname) || pathname.startsWith("/bantuan")) return null;
  const { href, judul } = tujuanBantuan(pathname);
  return (
    <Button asChild variant="outline" size="sm" data-bantuan="halaman">
      <Link href={href} aria-label={judul ? `Bantuan: ${judul}` : "Bantuan untuk halaman ini"} title={judul ?? "Buka pusat bantuan"}>
        <CircleHelp data-icon="inline-start" aria-hidden="true" />
        Bantuan
      </Link>
    </Button>
  );
}
