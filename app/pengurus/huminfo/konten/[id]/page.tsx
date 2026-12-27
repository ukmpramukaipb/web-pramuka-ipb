import type { Metadata } from "next";
import { EditorKonten } from "@/components/konten/EditorKonten";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { requirePortalUser } from "@/lib/authz/session";
import { muatDetail } from "@/lib/services/guard-page";
import { bukaKontenEditor, MAKS_MEDIA } from "@/lib/services/konten";

export const metadata: Metadata = { title: "Ubah konten" };

type Props = { params: Promise<{ id: string }> };

export default async function Page({ params }: Props) {
  const user = await requirePortalUser("pengurus");
  const { id } = await params;
  const r = await muatDetail(() => bukaKontenEditor(user, id));
  if (!r.ok) return <AccessDenied what="pengelolaan konten publik" />;
  const judul = r.data.jenis === "berita" ? "Ubah berita" : "Ubah album";
  return <EditorKonten key={r.data.id} awal={r.data} maksFoto={MAKS_MEDIA} breadcrumbs={crumbsFor("pengurus", "/pengurus/huminfo/konten", [{ title: judul }])} />;
}
