"use client";

import { LifeBuoy, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { keluar } from "@/lib/auth/actions";
import { KonfirmasiAksi } from "./KonfirmasiAksi";

export interface ShellUser {
  nama: string;
  /** Label peran yang dibaca manusia, mis. "Ketua Dewan Racana". */
  peran: string;
}

function initials(nama: string): string {
  const parts = nama.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase() || "?";
}

export function UserMenu({ user, profileHref, helpHref }: { user: ShellUser; profileHref?: string; helpHref?: string }) {
  const [tanyaKeluar, setTanyaKeluar] = useState(false);
  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full">
          <span className="sr-only">Menu akun {user.nama}</span>
          <Avatar aria-hidden="true">
            <AvatarFallback className="bg-primary-subtle text-xs font-semibold text-primary">{initials(user.nama)}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="flex flex-col gap-0.5 py-2">
          <span className="truncate text-sm font-semibold text-foreground">{user.nama}</span>
          <span className="truncate text-xs font-normal text-muted-foreground">{user.peran}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {profileHref ? (
            <DropdownMenuItem asChild className="min-h-11">
              <Link href={profileHref}>
                <UserRound aria-hidden="true" />
                Profil & notifikasi
              </Link>
            </DropdownMenuItem>
          ) : null}
          {helpHref ? (
            <DropdownMenuItem asChild className="min-h-11">
              <Link href={helpHref}>
                <LifeBuoy aria-hidden="true" />
                Bantuan & panduan
              </Link>
            </DropdownMenuItem>
          ) : null}
          {/* Menu tertutup saat item dipilih, jadi dialog konfirmasi dikendalikan dari luar DropdownMenu. */}
          <DropdownMenuItem className="min-h-11" onSelect={() => setTanyaKeluar(true)}>
            <LogOut aria-hidden="true" />
            Keluar
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
    {/* Server Action `keluar`: mengakhiri sesi Supabase/demo dan menghapus cookie sesi. */}
    <KonfirmasiAksi
      open={tanyaKeluar}
      onOpenChange={setTanyaKeluar}
      judul="Keluar dari akun?"
      deskripsi="Anda perlu memasukkan email dan kata sandi lagi untuk membuka portal."
      labelKonfirmasi="Ya, keluar"
      teksProses="Keluar…"
      aksiForm={keluar}
    />
    </>
  );
}
