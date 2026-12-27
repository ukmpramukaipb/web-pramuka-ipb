import { cookies } from "next/headers";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/AuthCard";
import { FormNotice } from "@/components/auth/FormNotice";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { Button } from "@/components/ui/button";
import { usedResetNonces } from "@/lib/auth/reset-nonces";
import { type ResetCheck, verifyResetToken } from "@/lib/auth/reset-token";
import { RESET_SESSION_COOKIE } from "@/lib/auth/session-tokens";
import { authMode, authSecret } from "@/lib/env";

export const metadata: Metadata = { title: "Buat kata sandi baru", robots: { index: false } };

const REASON_TEXT: Record<"invalid" | "expired" | "used", string> = {
  invalid: "Tautan ini tidak valid.",
  expired: "Tautan ini sudah kedaluwarsa karena lebih dari 60 menit.",
  used: "Tautan ini sudah pernah dipakai.",
};

export default async function ResetSandiPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const mode = authMode();
  let check: ResetCheck = { ok: false, reason: "invalid" };
  if (mode === "demo") {
    const used = usedResetNonces();
    check = await verifyResetToken(token, Date.now(), authSecret(), (n) => used.has(n));
  } else if (mode === "supabase") {
    const jar = await cookies();
    check = await verifyResetToken(jar.get(RESET_SESSION_COOKIE)?.value, Date.now(), authSecret(), () => false);
  }

  if (!check.ok) {
    return (
      <AuthCard title="Tautan tidak berlaku" description="Tautan pengaturan ulang hanya berlaku 60 menit dan sekali pakai.">
        <div className="flex flex-col gap-4">
          <FormNotice tone="info">{REASON_TEXT[check.reason]} Minta tautan baru untuk melanjutkan.</FormNotice>
          <Button asChild className="w-full">
            <Link href="/lupa-sandi">Minta tautan baru</Link>
          </Button>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Buat kata sandi baru" description="Kata sandi baru langsung berlaku. Setelah disimpan, Anda diminta masuk kembali.">
      <ResetPasswordForm token={mode === "demo" ? token : undefined} />
    </AuthCard>
  );
}
