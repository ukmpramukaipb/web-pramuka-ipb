import type { Metadata } from "next";
import { DokumenHalaman } from "@/components/dokumen/DokumenHalaman";
import { requirePortalUser } from "@/lib/authz/session";

export const metadata: Metadata = { title: "Dokumen & Arsip" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePortalUser("pengurus");
  return <DokumenHalaman user={user} portal="pengurus" href="/pengurus/dokumen" params={await searchParams} />;
}
