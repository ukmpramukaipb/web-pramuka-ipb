import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/AuthCard";
import { FormNotice } from "@/components/auth/FormNotice";
import { Button } from "@/components/ui/button";
import { keadaanPemasangan, PANJANG_MIN_TOKEN } from "@/lib/services/organisasi/pasang";
import { PasangForm } from "./PasangForm";

export const metadata: Metadata = { title: "Pemasangan awal", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Halaman sekali pakai untuk membuat Admin Sistem pertama (tanpa SQL). Terkunci setelah Admin ada. */
export default async function PasangPage() {
  const k = await keadaanPemasangan();

  if (k.keadaan === "demo") {
    return (
      <AuthCard title="Pemasangan awal" description="Halaman ini dipakai sekali saat aplikasi pertama kali disambungkan ke basis data.">
        <div className="flex flex-col gap-4">
          <FormNotice tone="info">
            Aplikasi sedang berjalan dalam mode demo, jadi pemasangan tidak diperlukan. Masuk dengan akun demo Admin Sistem di halaman Masuk.
          </FormNotice>
          <Button asChild className="w-full">
            <Link href="/login">Ke halaman Masuk</Link>
          </Button>
        </div>
      </AuthCard>
    );
  }

  if (k.keadaan === "selesai") {
    return (
      <AuthCard title="Pemasangan sudah selesai" description="Admin Sistem sudah ada, jadi halaman ini terkunci.">
        <div className="flex flex-col gap-4">
          <FormNotice tone="success">
            Sudah ada {k.jumlahAdmin} Admin Sistem. Akun berikutnya dibuat dari Admin Sistem → Pengguna &amp; Peran. Bila semua Admin lupa sandi, pakai Lupa kata sandi di halaman
            Masuk.
          </FormNotice>
          <Button asChild className="w-full">
            <Link href="/login">Ke halaman Masuk</Link>
          </Button>
        </div>
      </AuthCard>
    );
  }

  if (k.keadaan === "belum-siap" || k.keadaan === "terkunci-token") {
    return (
      <AuthCard title="Pemasangan awal masih terkunci" description="Satu langkah lagi oleh pengelola teknis sebelum Admin pertama bisa dibuat.">
        <div className="flex flex-col gap-4">
          <FormNotice tone="info">
            {k.keadaan === "belum-siap" ? k.alasan : "Kode pemasangan belum diatur di server."}
          </FormNotice>
          <ol className="ml-5 flex list-decimal flex-col gap-2 text-sm text-label">
            <li>
              Buka Vercel → proyek ini → <strong className="font-semibold text-foreground">Settings → Environment Variables</strong>.
            </li>
            <li>
              Tambahkan <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">SETUP_TOKEN</code> berisi kata rahasia minimal {PANJANG_MIN_TOKEN} karakter.
            </li>
            <li>Deploy ulang, lalu buka halaman ini lagi dan ketik kata rahasia tersebut.</li>
            <li>Setelah Admin pertama dibuat, hapus SETUP_TOKEN dari Vercel.</li>
          </ol>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Buat Admin Sistem pertama"
      description="Admin Sistem membuat akun pengurus lain dan mengganti kepengurusan setiap tahun. Halaman ini terkunci otomatis setelah Admin pertama dibuat."
    >
      <PasangForm />
    </AuthCard>
  );
}
