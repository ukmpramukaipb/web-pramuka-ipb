import type { Metadata } from "next";
import { DokumenHalaman } from "@/components/dokumen/DokumenHalaman";
import { requirePortalUser } from "@/lib/authz/session";

export const metadata: Metadata = { title: "Dokumen & Arsip" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePortalUser("pembina");
  return <DokumenHalaman user={user} portal="pembina" href="/pembina/dokumen" params={await searchParams} />;
}
