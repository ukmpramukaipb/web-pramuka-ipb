import type { Metadata } from "next";
import Link from "next/link";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { PERAN_INFO } from "@/lib/authz/peran-info";
import { ROLE_LABELS, type Role } from "@/lib/authz/roles";
import { requirePortalUser } from "@/lib/authz/session";
import { pemegangPeran } from "@/lib/services/organisasi";

export const metadata: Metadata = { title: "Tentang Peran" };

/** Urutan tampil: dari yang paling sering diberikan. */
const URUTAN: readonly Role[] = ["Anggota", "Ketua_DR", "Pemangku_Adat", "Sekretaris", "Bendahara", "Kepala_Bidang", "Staf_Huminfo", "Ketua_Reka_Kerja", "Pembina", "Admin_Sistem"];

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const pemegang = await pemegangPeran(user);
  return (
    <>
      <PageHeader
        title="Tentang Peran"
        description="Peran menentukan halaman dan tombol yang bisa dipakai seseorang. Satu orang boleh punya beberapa Peran, misalnya Anggota dan Bendahara."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/admin/peran")}
        actions={
          <Button asChild variant="outline">
            <Link href="/pengurus/admin">Ke Pengguna &amp; Peran</Link>
          </Button>
        }
      />
      <div className="grid gap-4 md:grid-cols-2">
        {URUTAN.map((r) => {
          const info = PERAN_INFO[r];
          const orang = pemegang[r] ?? [];
          const terlihat = orang.slice(0, 6);
          return (
            <Card key={r} id={r.toLowerCase()}>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  {ROLE_LABELS[r]}
                  <Badge variant={info.lintasPeriode ? "info" : "neutral"}>{info.lintasPeriode ? "Tetap saat ganti pengurus" : "Berakhir saat ganti pengurus"}</Badge>
                </CardTitle>
                <CardDescription>{info.ringkas}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div>
                  <p className="text-sm font-medium text-foreground">Bisa:</p>
                  <ul className="mt-1 ml-4 flex list-disc flex-col gap-1 text-sm text-label">
                    {info.bisa.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </div>
                {info.catatan ? <p className="text-sm text-muted-foreground">{info.catatan}</p> : null}
              </CardContent>
              <CardFooter className="flex-col items-start gap-1">
                <p className="nums text-xs font-medium text-muted-foreground">
                  {orang.length === 0 ? "Belum ada yang memegang Peran ini." : `Dipegang ${orang.length} orang`}
                </p>
                {terlihat.length ? (
                  <p className="text-sm text-foreground">
                    {terlihat.join(", ")}
                    {orang.length > terlihat.length ? `, dan ${orang.length - terlihat.length} lainnya` : ""}
                  </p>
                ) : null}
              </CardFooter>
            </Card>
          );
        })}
      </div>
    </>
  );
}
