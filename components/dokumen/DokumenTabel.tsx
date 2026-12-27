import { FileDown } from "lucide-react";
import Link from "next/link";
import { FilterSlot } from "@/components/anggota/cells";
import { DataTable, type DataTableColumn } from "@/components/patterns/DataTable";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { JENIS_DOKUMEN, LABEL_JENIS_DOKUMEN } from "@/lib/domain/dokumen";
import { kunciTanggalWIB } from "@/lib/domain/waktu";
import { fmtTanggal } from "@/lib/format";
import type { DokumenItem } from "@/lib/services/dokumen";
import { cn } from "@/lib/utils";
import { LampirkanBerkasSuratDialog } from "./DokumenAksi";

export function TautanBerkas({ item }: { item: Pick<DokumenItem, "id" | "judul" | "adaBerkas"> }) {
  if (!item.adaBerkas) return <span className="text-xs text-muted-foreground">Belum ada berkas</span>;
  return (
    <Button asChild variant="outline" size="sm">
      <a href={`/api/dokumen/berkas?id=${item.id}`} target="_blank" rel="noopener noreferrer" aria-label={`Buka berkas: ${item.judul}`}>
        <FileDown data-icon="inline-start" aria-hidden="true" />
        Buka
      </a>
    </Button>
  );
}

const KOLOM_DOKUMEN: readonly DataTableColumn[] = [
  { key: "judul", header: "Dokumen", className: "min-w-0 whitespace-normal" },
  { key: "jenis", header: "Jenis", hideOnMobile: true },
  { key: "akses", header: "Akses", hideOnMobile: true },
  { key: "konteks", header: "Periode / Bidang", hideOnMobile: true, className: "whitespace-normal" },
  { key: "tanggal", header: "Diunggah", hideOnMobile: true },
  { key: "berkas", header: "Berkas" },
];

const tanggalItem = (d: Date) => fmtTanggal(kunciTanggalWIB(d), "pendek");

/** Pengelompokan dokumen per jenis sebagai tautan saringan; angka hanya dari dokumen yang boleh dibaca pemanggil. */
export function KelompokJenis({ basePath, kelompok, aktif, params }: { basePath: string; kelompok: readonly { jenis: string; label: string; jumlah: number }[]; aktif?: string; params: Record<string, string | undefined> }) {
  const href = (jenis?: string) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, jenis, page: undefined })) if (v) qs.set(k, v);
    return qs.size ? `${basePath}?${qs}` : basePath;
  };
  const total = kelompok.reduce((s, k) => s + k.jumlah, 0);
  const chip = (aktifChip: boolean) =>
    cn(
      "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
      aktifChip ? "bg-primary text-primary-foreground" : "bg-muted text-label hover:bg-primary-subtle hover:text-primary-hover",
    );
  return (
    <nav aria-label="Kelompok jenis dokumen" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
      <Link href={href()} aria-current={!aktif ? "page" : undefined} className={chip(!aktif)}>
        Semua jenis <span className="nums text-xs">{total}</span>
      </Link>
      {kelompok.map((k) => (
        <Link key={k.jenis} href={href(k.jenis)} aria-current={aktif === k.jenis ? "page" : undefined} className={chip(aktif === k.jenis)}>
          {k.label} <span className="nums text-xs">{k.jumlah}</span>
        </Link>
      ))}
    </nav>
  );
}

interface DokumenTabelProps {
  caption: string;
  rows: readonly DokumenItem[];
  total: number;
  page: number;
  pageSize: number;
  adaFilter: boolean;
  opsi: { periode: readonly { id: string; nama: string }[]; bidangSemua: readonly { id: string; nama: string }[]; kegiatan: readonly { id: string; nama: string }[] };
  tombolKosong?: React.ReactNode;
  /** Halaman surat: saringan hanya jenis Surat Masuk/Keluar. */
  hanyaSurat?: boolean;
}

/** Daftar dokumen dengan pencarian kata kunci dan saringan Periode, Bidang, Kegiatan, dan jenis (Req 26.1, 26.3). */
export function DokumenTabel({ caption, rows, total, page, pageSize, adaFilter, opsi, tombolKosong, hanyaSurat }: DokumenTabelProps) {
  return (
    <DataTable
      caption={caption}
      columns={KOLOM_DOKUMEN}
      total={total}
      page={page}
      pageSize={pageSize}
      hasActiveFilters={adaFilter}
      searchPlaceholder="Cari judul, nomor, atau keterangan"
      filters={
        <FilterSlot
          filters={
            hanyaSurat
              ? [{ param: "jenis", label: "Jenis", options: [{ value: "Surat_Masuk", label: "Surat Masuk" }, { value: "Surat_Keluar", label: "Surat Keluar" }] }]
              : [
                  { param: "periodeId", label: "Periode", options: opsi.periode.map((p) => ({ value: p.id, label: `Periode ${p.nama}` })) },
                  { param: "bidangId", label: "Bidang", options: opsi.bidangSemua.map((b) => ({ value: b.id, label: b.nama })) },
                  { param: "kegiatanId", label: "Kegiatan", options: opsi.kegiatan.map((k) => ({ value: k.id, label: k.nama })) },
                  { param: "jenis", label: "Jenis", options: JENIS_DOKUMEN.map((j) => ({ value: j, label: LABEL_JENIS_DOKUMEN[j] })) },
                ]
          }
        />
      }
      emptyTitle="Belum ada dokumen"
      emptyDescription="Dokumen yang diarsipkan dan boleh Anda baca akan tampil di sini."
      emptyAction={tombolKosong}
      rows={rows.map((d) => ({
        id: d.id,
        cells: {
          judul: (
            <div className="flex min-w-0 flex-col gap-1">
              <span className="font-semibold text-foreground">{d.judul}</span>
              {d.nomorSurat ? <span className="nums font-mono text-xs text-label">{d.nomorSurat}</span> : null}
              {d.keterangan ? <span className="line-clamp-2 text-xs text-muted-foreground">{d.keterangan}</span> : null}
              <span className="flex flex-wrap items-center gap-1.5 sm:hidden">
                <Badge variant="neutral">{LABEL_JENIS_DOKUMEN[d.jenis]}</Badge>
                <StatusBadge domain="akses_dokumen" status={d.tingkatAkses} />
              </span>
            </div>
          ),
          jenis: <span className="text-sm text-label">{LABEL_JENIS_DOKUMEN[d.jenis]}</span>,
          akses: <StatusBadge domain="akses_dokumen" status={d.tingkatAkses} />,
          konteks: (
            <div className="flex flex-col text-sm text-label">
              <span>Periode {d.periodeNama}</span>
              <span className="text-xs text-muted-foreground">{[d.bidangNama, d.kegiatanNama].filter(Boolean).join(" · ") || "Umum"}</span>
            </div>
          ),
          tanggal: (
            <div className="flex flex-col">
              <span className="nums text-sm whitespace-nowrap">{tanggalItem(d.createdAt)}</span>
              {d.pengunggahNama ? <span className="text-xs text-muted-foreground">{d.pengunggahNama}</span> : null}
            </div>
          ),
          berkas: d.bolehLampirkan ? <LampirkanBerkasSuratDialog id={d.id} ringkas={d.nomorSurat ? `${d.nomorSurat}, ${d.judul}` : d.judul} /> : <TautanBerkas item={d} />,
        },
      }))}
    />
  );
}
