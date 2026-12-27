import { UserRoundX } from "lucide-react";
import type { Metadata } from "next";
import { JenjangRail } from "@/components/anggota/JenjangRail";
import { SkuSkkPanel } from "@/components/anggota/SkuSkkPanel";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { progresSaya } from "@/lib/services/anggota";

export const metadata: Metadata = { title: "Progres SKU/SKK" };

export default async function Page() {
  const user = await requirePortalUser("anggota");
  const data = await progresSaya(user);
  return (
    <>
      <PageHeader
        title="Progres SKU/SKK"
        description="Butir yang sudah dan belum disahkan. Pengesahan dilakukan Sekretaris atau Pemangku Adat setelah Anda menempuh butir tersebut."
        breadcrumbs={crumbsFor("anggota", "/anggota/sku-skk")}
      />
      {data ? (
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Tangga jenjang</CardTitle>
              <CardDescription>SKU Pandega lengkap adalah syarat pelantikan Pandega.</CardDescription>
            </CardHeader>
            <CardContent>
              <JenjangRail jenjang={data.anggota.jenjang} tanggal={{ tamu: data.anggota.tglPelantikanTamu, calon_pandega: data.anggota.tglPelantikanCalon, pandega: data.anggota.tglPelantikanPandega }} />
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <SkuSkkPanel progres={data.progres} />
            </CardContent>
          </Card>
        </div>
      ) : (
        <EmptyState variant="page" icon={UserRoundX} title="Profil Anggota belum tertaut" description="Akun ini belum terhubung ke data buku induk. Hubungi Sekretaris." />
      )}
    </>
  );
}
