import type { Metadata } from "next";
import { EditorKonten } from "@/components/konten/EditorKonten";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { kontenBaruEditor, MAKS_MEDIA } from "@/lib/services/konten";

export const metadata: Metadata = { title: "Tulis konten baru" };

type Props = { searchParams: Promise<{ jenis?: string }> };

export default async function Page({ searchParams }: Props) {
  const user = await requirePortalUser("pengurus");
  const { jenis: j } = await searchParams;
  const jenis = j === "galeri" ? "galeri" : "berita";
  const r = await muatHalaman(() => kontenBaruEditor(user, jenis));
  if (!r.ok) return <AccessDenied what="pengelolaan konten publik" />;
  const judul = jenis === "berita" ? "Tulis berita baru" : "Buat album galeri";
  // Tanpa `key`: render ulang setelah menyimpan (ID baru) tidak boleh mengosongkan editor.
  return <EditorKonten awal={r.data} maksFoto={MAKS_MEDIA} breadcrumbs={crumbsFor("pengurus", "/pengurus/huminfo/konten", [{ title: judul }])} />;
}
