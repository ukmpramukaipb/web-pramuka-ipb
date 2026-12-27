import type { Metadata } from "next";
import { DokumenHalaman } from "@/components/dokumen/DokumenHalaman";
import { requirePortalUser } from "@/lib/authz/session";

export const metadata: Metadata = { title: "Dokumen" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePortalUser("anggota");
  return <DokumenHalaman user={user} portal="anggota" href="/anggota/dokumen" params={await searchParams} />;
}
