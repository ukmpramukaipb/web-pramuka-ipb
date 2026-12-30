import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/AuthCard";
import { FormNotice } from "@/components/auth/FormNotice";
import { LoginForm } from "@/components/auth/LoginForm";
import { BannerDemo } from "@/components/sistem/BannerDemo";
import { modeDemoPublik } from "@/lib/services/sistem/demo-publik";
import { DEMO_PASSWORD, DEMO_USERS } from "@/lib/auth/demo-users";
import { MENIT_BATAS_IDLE } from "@/lib/auth/penjaga-sesi";
import { authMode, turnstileSiteKey } from "@/lib/env";

export const metadata: Metadata = { title: "Masuk", robots: { index: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const NOTICES: Record<string, { tone: "info" | "success"; text: string }> = {
  "sesi-berakhir": {
    tone: "info",
    text: `Sesi Anda berakhir karena portal tidak dipakai selama ${MENIT_BATAS_IDLE} menit (misalnya Anda pindah ke aplikasi lain). Demi keamanan akun, silakan masuk kembali.`,
  },
  "akun-nonaktif": { tone: "info", text: "Akun ini belum aktif atau sudah dinonaktifkan. Hubungi Sekretaris atau Admin Sistem." },
  keluar: { tone: "success", text: "Anda sudah keluar. Sampai jumpa di kegiatan berikutnya." },
  "sandi-diubah": { tone: "success", text: "Kata sandi baru tersimpan. Masuk dengan kata sandi tersebut." },
};

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = first(params.next);
  const key = first(params.alasan) ?? (first(params.keluar) ? "keluar" : first(params.sandi) === "diubah" ? "sandi-diubah" : undefined);
  const notice = key ? NOTICES[key] : undefined;
  const mode = authMode();

  return (
    <AuthCard
      title="Masuk ke Pramuka IPB"
      description="Gunakan email dan kata sandi akun Racana Anda untuk membuka portal sesuai Peran."
    >
      <div className="flex flex-col gap-4">
        {modeDemoPublik() ? <BannerDemo varian="kotak" /> : null}
        {notice ? <FormNotice tone={notice.tone}>{notice.text}</FormNotice> : null}
        {mode === "unconfigured" ? (
          <FormNotice tone="info">Layanan masuk belum dikonfigurasi pada server ini. Hubungi Admin Sistem.</FormNotice>
        ) : null}
        <LoginForm
          next={next}
          demo={mode === "demo" ? { password: DEMO_PASSWORD, accounts: DEMO_USERS.map(({ email, nama, label }) => ({ email, nama, label })) } : undefined}
          captchaSiteKey={turnstileSiteKey()}
        />
      </div>
    </AuthCard>
  );
}
