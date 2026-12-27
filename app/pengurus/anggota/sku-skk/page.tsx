import type { Metadata } from "next";
import { FilterSlot, filterAnggota, JenjangCell, NamaCell, paramDaftar, type SearchParams } from "@/components/anggota/cells";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { DataTable } from "@/components/patterns/DataTable";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Progress } from "@/components/ui/progress";
import { requirePortalUser } from "@/lib/authz/session";
import { BUTIR_SKK, BUTIR_SKU } from "@/lib/domain/jenjang";
import { fmtTanggal } from "@/lib/format";
import { ringkasanSkuSkk } from "@/lib/services/anggota";
import { muatHalaman } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "SKU/SKK" };

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(async () => ringkasanSkuSkk(user, paramDaftar(await searchParams)));
  if (!r.ok) return <AccessDenied what="progres SKU/SKK" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Progres SKU/SKK"
        description="Ringkasan butir yang sudah disahkan per Anggota. Buka nama Anggota untuk mengesahkan butir beserta tanggalnya."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/anggota/sku-skk")}
      />
      <DataTable
        caption="Progres SKU dan SKK anggota"
        columns={[
          { key: "nama", header: "Nama & NIM" },
          { key: "jenjang", header: "Jenjang", hideOnMobile: true },
          { key: "sku", header: `SKU (${BUTIR_SKU.length} butir)` },
          { key: "skk", header: "SKK", align: "right" },
          { key: "terakhir", header: "Pengesahan terakhir", hideOnMobile: true },
        ]}
        total={d.total}
        page={d.page}
        pageSize={d.pageSize}
        hasActiveFilters={d.adaFilter}
        searchPlaceholder="Cari nama atau NIM"
        filters={<FilterSlot filters={filterAnggota(d.bidangAktif)} />}
        rows={d.rows.map((a) => {
          const p = d.progres[a.id] ?? { sku: 0, skk: 0, terakhir: null };
          return {
            id: a.id,
            cells: {
              nama: <NamaCell a={a} />,
              jenjang: <JenjangCell a={a} />,
              sku: (
                <div className="flex min-w-36 items-center gap-3">
                  <Progress value={(p.sku / BUTIR_SKU.length) * 100} className="w-24" aria-label={`${p.sku} dari ${BUTIR_SKU.length} butir SKU`} />
                  <span className="nums text-sm font-semibold text-label">
                    {p.sku}/{BUTIR_SKU.length}
                  </span>
                </div>
              ),
              skk: (
                <span className="nums">
                  {p.skk}
                  <span className="text-muted-foreground">/{BUTIR_SKK.length}</span>
                </span>
              ),
              terakhir: <span className="nums text-sm text-label">{fmtTanggal(p.terakhir, "pendek")}</span>,
            },
          };
        })}
      />
    </>
  );
}
