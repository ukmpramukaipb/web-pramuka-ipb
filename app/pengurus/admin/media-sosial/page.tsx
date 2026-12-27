import type { Metadata } from "next";
import { MediaSosialForm } from "@/components/admin/PengaturanForms";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { ambilPengaturan } from "@/lib/services/organisasi";

export const metadata: Metadata = { title: "Media Sosial" };

export default async function Page() {
  const p = await ambilPengaturan();
  return (
    <>
      <PageHeader
        title="Media sosial & email publik"
        description="Tautan resmi yang tampil di Portal Publik."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/admin/media-sosial")}
      />
      <div className="max-w-2xl">
        <MediaSosialForm nilai={p.mediaSosial} />
      </div>
    </>
  );
}
