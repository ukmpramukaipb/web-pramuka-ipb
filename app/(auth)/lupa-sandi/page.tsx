import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/AuthCard";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { FormNotice } from "@/components/auth/FormNotice";
import { turnstileSiteKey } from "@/lib/env";

export const metadata: Metadata = { title: "Lupa kata sandi", robots: { index: false } };

export default async function LupaSandiPage({ searchParams }: { searchParams: Promise<{ galat?: string }> }) {
  const { galat } = await searchParams;
  return (
    <AuthCard title="Atur ulang kata sandi" description="Tulis email akun Racana Anda. Kami akan mengirim tautan untuk membuat kata sandi baru.">
      <div className="flex flex-col gap-4">
        {galat === "tautan" ? (
          <FormNotice tone="info">Tautan pengaturan ulang tidak berlaku lagi (kedaluwarsa atau sudah dipakai). Minta tautan baru di bawah.</FormNotice>
        ) : null}
        <ForgotPasswordForm captchaSiteKey={turnstileSiteKey()} />
      </div>
    </AuthCard>
  );
}
