import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/AuthCard";
import { TautanFragmen } from "./TautanFragmen";

export const metadata: Metadata = { title: "Membuka tautan", robots: { index: false } };

export default async function TautanPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <AuthCard title="Membuka tautan dari email" description="Sebentar, kami memeriksa tautan Anda.">
      <TautanFragmen next={next === "/reset-sandi" || next === "/buat-sandi" ? next : null} />
    </AuthCard>
  );
}
