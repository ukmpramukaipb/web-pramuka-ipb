import type { Metadata } from "next";
import Link from "next/link";
import { paramString, type SearchParams } from "@/components/anggota/cells";
import { SuratPeringatanForm } from "@/components/anggota/SuratPeringatanForm";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { DataTable } from "@/components/patterns/DataTable";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Badge } from "@/components/ui/badge";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtTanggal } from "@/lib/format";
import { daftarSuratPeringatan } from "@/lib/services/anggota";
import { muatHalaman } from "@/lib/services/guard-page";
import { hariIni } from "@/lib/services/organisasi/types";

export const metadata: Metadata = { title: "Surat Peringatan" };

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePortalUser("pengurus");
  const sp = await searchParams;
  const r = await muatHalaman(() => daftarSuratPeringatan(user));
  if (!r.ok) return <AccessDenied what="surat peringatan" />;
  const { surat, calon, bolehTerbitkan } = r.data;

  const tabel = (
    <DataTable
      caption="Surat peringatan yang diterbitkan"
      columns={[
        { key: "nomor", header: "SP" },
        { key: "anggota", header: "Anggota" },
        { key: "tanggal", header: "Tanggal", hideOnMobile: true },
        { key: "alasan", header: "Alasan", hideOnMobile: true },
      ]}
      total={surat.length}
      page={1}
      pageSize={Math.max(1, surat.length)}
      emptyTitle="Belum ada surat peringatan"
      emptyDescription="Surat peringatan yang diterbitkan Pemangku Adat tercatat di sini."
      rows={surat.map((s) => ({
        id: s.id,
        cells: {
          nomor: (
            <Badge variant={s.nomorUrut >= 3 ? "danger" : "warning"} className="nums">
              SP{s.nomorUrut}
            </Badge>
          ),
          anggota: (
            <Link href={`/pengurus/anggota/${s.anggotaId}`} className="font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline">
              {s.anggotaNama}
            </Link>
          ),
          tanggal: <span className="nums text-sm text-label">{fmtTanggal(s.tanggal, "pendek")}</span>,
          alasan: <span className="line-clamp-2 block max-w-md text-sm whitespace-normal text-label">{s.alasan ?? "—"}</span>,
        },
      }))}
    />
  );

  return (
    <>
      <PageHeader
        title="Surat peringatan"
        description="Diterbitkan Pemangku Adat dengan nomor urut per Anggota sesuai Adat Racana."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/anggota/surat-peringatan")}
      />
      {bolehTerbitkan ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
          <SuratPeringatanForm calon={calon} defaultAnggota={paramString(sp, "anggota")} hariIni={hariIni()} />
          {tabel}
        </div>
      ) : (
        tabel
      )}
    </>
  );
}
