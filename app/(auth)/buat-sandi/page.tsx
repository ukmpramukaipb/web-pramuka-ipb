import { cookies } from "next/headers";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/AuthCard";
import { FormNotice } from "@/components/auth/FormNotice";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { Button } from "@/components/ui/button";
import { verifyResetToken } from "@/lib/auth/reset-token";
import { RESET_SESSION_COOKIE } from "@/lib/auth/session-tokens";
import { authMode, authSecret } from "@/lib/env";

export const metadata: Metadata = { title: "Buat kata sandi", robots: { index: false } };

/**
 * Tujuan tautan undangan akun. Sesi undangan dibuat /auth/konfirmasi (atau /tautan) dan ditandai cookie
 * sekali pakai 60 menit; penyimpanan sandi memakai aksi yang sama dengan atur ulang sandi.
 */
export default async function BuatSandiPage({ searchParams }: { searchParams: Promise<{ galat?: string }> }) {
  const { galat } = await searchParams;
  const mode = authMode();

  if (mode !== "supabase") {
    return (
      <AuthCard title="Buat kata sandi" description="Halaman ini dibuka dari email undangan akun.">
        <div className="flex flex-col gap-4">
          <FormNotice tone="info">
            Aplikasi sedang berjalan dalam mode demo, jadi tidak ada email undangan. Masuk memakai salah satu akun demo di halaman Masuk.
          </FormNotice>
          <Button asChild className="w-full">
            <Link href="/login">Ke halaman Masuk</Link>
          </Button>
        </div>
      </AuthCard>
    );
  }

  const jar = await cookies();
  const check = await verifyResetToken(jar.get(RESET_SESSION_COOKIE)?.value, Date.now(), authSecret(), () => false);
  if (galat || !check.ok) {
    return (
      <AuthCard title="Tautan undangan tidak berlaku" description="Tautan undangan hanya berlaku 60 menit dan sekali pakai.">
        <div className="flex flex-col gap-4">
          <FormNotice tone="info">
            {check.ok === false && check.reason === "expired" ? "Tautan ini sudah lebih dari 60 menit." : "Tautan ini sudah kedaluwarsa atau sudah pernah dipakai."} Minta Admin
            Sistem atau Sekretaris menekan Kirim ulang undangan, atau minta tautan baru sendiri lewat Lupa kata sandi.
          </FormNotice>
          <Button asChild className="w-full">
            <Link href="/lupa-sandi">Minta tautan lewat Lupa kata sandi</Link>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link href="/login">Ke halaman Masuk</Link>
          </Button>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Selamat datang! Buat kata sandi"
      description="Akun Pramuka IPB Anda sudah dibuat. Ketik kata sandi yang mudah Anda ingat. Setelah disimpan, masuk dengan email dan kata sandi ini."
    >
      <ResetPasswordForm />
    </AuthCard>
  );
}
