import { ChevronRight, ShieldCheck } from "lucide-react";
import { Suspense } from "react";
import { FilterSlot } from "@/components/anggota/cells";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { DataTable, type DataTableColumn } from "@/components/patterns/DataTable";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { SessionUser } from "@/lib/authz/types";
import { teksNilai } from "@/lib/domain/audit-diff";
import { fmtWaktu } from "@/lib/format";
import { bacaFilterAudit, type LogAuditItem, listAuditLog, opsiPelakuAudit } from "@/lib/services/audit-log";
import { muatHalaman } from "@/lib/services/guard-page";
import type { PortalKey } from "@/lib/navigation";
import { RentangTanggal } from "./RentangTanggal";

type Params = Record<string, string | string[] | undefined>;

const KOLOM: readonly DataTableColumn[] = [
  { key: "waktu", header: "Waktu (WIB)", hideOnMobile: true },
  { key: "aksi", header: "Aksi", className: "min-w-0 whitespace-normal" },
  { key: "pelaku", header: "Pelaku", hideOnMobile: true },
  { key: "entitas", header: "Entitas", hideOnMobile: true },
  { key: "perubahan", header: "Perubahan", className: "whitespace-normal" },
];

const JENIS_LABEL = { tambah: "Baru", ubah: "Diubah", hapus: "Dihapus" } as const;

function Diff({ item }: { item: LogAuditItem }) {
  if (!item.adaDiff) return <span className="text-xs text-muted-foreground">Tanpa perubahan nilai</span>;
  return (
    <details className="group min-w-0">
      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1 rounded text-sm font-medium text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden="true" />
        <span className="nums">{item.perubahan.length} nilai</span>
        <span className="sr-only">, tampilkan sebelum dan sesudah</span>
      </summary>
      <div className="mt-2 overflow-x-auto rounded-lg ring-1 ring-foreground/10">
        <table className="w-full min-w-72 text-left text-xs">
          <caption className="sr-only">Nilai sebelum dan sesudah untuk {item.aksi}</caption>
          <thead className="bg-muted text-label">
            <tr>
              <th scope="col" className="px-2 py-1.5 font-medium">
                Bidang
              </th>
              <th scope="col" className="px-2 py-1.5 font-medium">
                Sebelum
              </th>
              <th scope="col" className="px-2 py-1.5 font-medium">
                Sesudah
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {item.perubahan.map((p) => (
              <tr key={p.jalur}>
                <th scope="row" className="px-2 py-1.5 align-top font-mono font-medium break-words text-foreground">
                  {p.jalur}
                  <span className="ml-1 font-sans font-normal text-muted-foreground">({JENIS_LABEL[p.jenis]})</span>
                </th>
                <td className="px-2 py-1.5 align-top break-words">{p.jenis === "tambah" ? <span className="text-abu-400">—</span> : <span className="rounded bg-danger-subtle px-1 text-danger-text">{teksNilai(p.sebelum)}</span>}</td>
                <td className="px-2 py-1.5 align-top break-words">{p.jenis === "hapus" ? <span className="text-abu-400">—</span> : <span className="rounded bg-success-subtle px-1 text-success-text">{teksNilai(p.sesudah)}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Isi halaman Log Audit bersama Portal Pengurus dan Portal Pembina (Req 30.1, 30.3). Baca saja: layanan tidak menyediakan ubah atau hapus. */
export async function LogAuditHalaman({ user, portal, href, params }: { user: SessionUser; portal: PortalKey; href: string; params: Params }) {
  const filter = bacaFilterAudit(params);
  const r = await muatHalaman(async () => {
    const [d, pelaku] = await Promise.all([listAuditLog(user, filter), opsiPelakuAudit(user)]);
    return { d, pelaku };
  });
  if (!r.ok) return <AccessDenied what="Log Audit" backHref={`/${portal}`} />;
  const { d, pelaku } = r.data;

  return (
    <>
      <PageHeader
        title="Log audit"
        description="Catatan seluruh aksi tulis beserta nilai sebelum dan sesudahnya. Catatan tidak dapat diubah atau dihapus oleh siapa pun."
        breadcrumbs={crumbsFor(portal, href)}
        actions={
          <Badge variant="info">
            <ShieldCheck data-icon="inline-start" aria-hidden="true" />
            Hanya baca
          </Badge>
        }
      />
      <DataTable
        caption="Log audit"
        columns={KOLOM}
        total={d.total}
        page={d.page}
        pageSize={d.pageSize}
        hasActiveFilters={d.adaFilter}
        searchPlaceholder="Cari aksi atau entitas"
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <FilterSlot
              filters={[
                { param: "pelaku", label: "Pelaku", options: pelaku.map((p) => ({ value: p.id, label: p.nama })) },
                { param: "entitas", label: "Entitas", options: d.entitasOpsi.map((e) => ({ value: e, label: e.replaceAll("_", " ") })) },
              ]}
            />
            <Suspense fallback={<Skeleton className="h-11 w-80" />}>
              <RentangTanggal />
            </Suspense>
          </div>
        }
        emptyTitle="Belum ada catatan audit"
        emptyDescription="Catatan muncul setelah ada aksi tulis, penolakan akses, atau pekerjaan terjadwal."
        rows={d.rows.map((c) => ({
          id: String(c.id),
          cells: {
            waktu: <span className="nums text-sm whitespace-nowrap">{fmtWaktu(c.waktu)}</span>,
            aksi: (
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="font-mono text-sm font-semibold break-words text-foreground">{c.aksi}</span>
                <span className="text-xs text-muted-foreground sm:hidden">
                  {fmtWaktu(c.waktu)} · {c.pelakuNama ?? "Sistem"} · {c.entitas}
                </span>
              </div>
            ),
            pelaku: <span className="text-sm text-label">{c.pelakuNama ?? "Sistem"}</span>,
            entitas: (
              <div className="flex min-w-0 flex-col">
                <span className="text-sm text-label">{c.entitas.replaceAll("_", " ")}</span>
                {c.entitasId ? <span className="max-w-40 truncate font-mono text-xs text-muted-foreground" title={c.entitasId}>{c.entitasId}</span> : null}
              </div>
            ),
            perubahan: <Diff item={c} />,
          },
        }))}
      />
    </>
  );
}
