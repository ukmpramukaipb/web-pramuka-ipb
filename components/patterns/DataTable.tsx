"use client";

import { ChevronLeft, ChevronRight, CircleAlert, Inbox, RotateCcw, Search, SearchX } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

import { EmptyState } from "./EmptyState";

export interface DataTableColumn {
  key: string;
  header: string;
  align?: "left" | "right" | "center";
  /** Sembunyikan kolom di layar < 640px agar tabel tetap terbaca di ponsel. */
  hideOnMobile?: boolean;
  className?: string;
}

/** Sel dirender di server (ReactNode dapat diserialisasi), sehingga tabel tetap RSC-friendly. */
export interface DataTableRow {
  id: string;
  cells: Record<string, React.ReactNode>;
}

interface DataTableProps {
  /** Judul tabel untuk pembaca layar. */
  caption: string;
  columns: readonly DataTableColumn[];
  rows: readonly DataTableRow[];
  /** Total baris di server (untuk paginasi). */
  total: number;
  page: number;
  pageSize: number;
  state?: "ready" | "loading" | "error";
  errorMessage?: string;
  /** True bila ada pencarian/filter aktif → tampil state "tidak ada hasil", bukan "kosong". */
  hasActiveFilters?: boolean;
  searchPlaceholder?: string;
  /** Nama parameter URL untuk pencarian. */
  searchParam?: string;
  /** Slot filter tambahan (Select, Tabs, dsb.) yang menulis ke URL. */
  filters?: React.ReactNode;
  /** Slot tombol ekspor (CSV/PDF/XLSX). */
  exportSlot?: React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  className?: string;
}

const alignClass = { left: "text-left", right: "text-right", center: "text-center" } as const;

function useHrefWith() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return (updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === "") params.delete(key);
      else params.set(key, value);
    }
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };
}

function SearchBox({ placeholder, param }: { placeholder: string; param: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const hrefWith = useHrefWith();
  const [pending, startTransition] = useTransition();
  return (
    <form
      role="search"
      className="relative w-full sm:max-w-xs"
      onSubmit={(event) => {
        event.preventDefault();
        const value = String(new FormData(event.currentTarget).get(param) ?? "").trim();
        startTransition(() => router.replace(hrefWith({ [param]: value, page: null })));
      }}
    >
      <label htmlFor={`cari-${param}`} className="sr-only">
        {placeholder}
      </label>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        id={`cari-${param}`}
        name={param}
        type="search"
        defaultValue={searchParams.get(param) ?? ""}
        placeholder={placeholder}
        className="pl-9"
        aria-busy={pending || undefined}
      />
    </form>
  );
}

function Pagination({ page, pageSize, total }: { page: number; pageSize: number; total: number }) {
  const hrefWith = useHrefWith();
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pageCount);
  const from = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const to = Math.min(total, current * pageSize);
  const fmt = (n: number) => n.toLocaleString("id-ID");
  return (
    <nav aria-label="Paginasi tabel" className="flex flex-col items-center justify-between gap-3 border-t border-border px-3 py-3 sm:flex-row">
      <p className="nums text-xs text-muted-foreground">
        Menampilkan {fmt(from)}–{fmt(to)} dari {fmt(total)} data
      </p>
      <div className="flex items-center gap-2">
        {current > 1 ? (
          <Button asChild variant="outline" size="sm">
            <Link href={hrefWith({ page: String(current - 1) })} scroll={false}>
              <ChevronLeft data-icon="inline-start" aria-hidden="true" />
              Sebelumnya
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            <ChevronLeft data-icon="inline-start" aria-hidden="true" />
            Sebelumnya
          </Button>
        )}
        <span className="nums px-1 text-xs font-medium text-label" aria-current="page">
          {fmt(current)} / {fmt(pageCount)}
        </span>
        {current < pageCount ? (
          <Button asChild variant="outline" size="sm">
            <Link href={hrefWith({ page: String(current + 1) })} scroll={false}>
              Berikutnya
              <ChevronRight data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            Berikutnya
            <ChevronRight data-icon="inline-end" aria-hidden="true" />
          </Button>
        )}
      </div>
    </nav>
  );
}

function RetryButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button variant="outline" size="sm" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
      <RotateCcw data-icon="inline-start" aria-hidden="true" />
      {pending ? "Memuat ulang…" : "Coba lagi"}
    </Button>
  );
}

/**
 * Tabel data server-paginated. Halaman, pencarian, dan filter disimpan di URL
 * (`?page=`, `?q=`) agar server membaca `searchParams` dan mengembalikan satu halaman data.
 * State wajib: loading, empty, error, no-result.
 */
export function DataTable({
  caption,
  columns,
  rows,
  total,
  page,
  pageSize,
  state = "ready",
  errorMessage = "Data gagal dimuat. Periksa koneksi lalu coba lagi.",
  hasActiveFilters = false,
  searchPlaceholder,
  searchParam = "q",
  filters,
  exportSlot,
  emptyTitle = "Belum ada data",
  emptyDescription = "Data yang ditambahkan akan tampil di sini.",
  emptyAction,
  className,
}: DataTableProps) {
  const hasToolbar = Boolean(searchPlaceholder || filters || exportSlot);
  const cellVisibility = (col: DataTableColumn) => (col.hideOnMobile ? "hidden sm:table-cell" : undefined);

  let body: React.ReactNode;
  if (state === "loading") {
    body = Array.from({ length: Math.min(pageSize, 6) }, (_, i) => (
      <TableRow key={`skeleton-${i}`} className="hover:bg-transparent">
        {columns.map((col) => (
          <TableCell key={col.key} className={cellVisibility(col)}>
            <Skeleton className="h-4 w-full max-w-40" />
          </TableCell>
        ))}
      </TableRow>
    ));
  } else if (state === "error") {
    body = (
      <TableRow className="hover:bg-transparent">
        <TableCell colSpan={columns.length} className="whitespace-normal">
          <div role="alert" className="flex flex-col items-center gap-3 py-10 text-center">
            <CircleAlert className="size-6 text-danger" aria-hidden="true" />
            <p className="text-sm font-medium text-danger-text">{errorMessage}</p>
            <RetryButton />
          </div>
        </TableCell>
      </TableRow>
    );
  } else if (rows.length === 0) {
    body = (
      <TableRow className="hover:bg-transparent">
        <TableCell colSpan={columns.length} className="whitespace-normal">
          {hasActiveFilters ? (
            <EmptyState
              icon={SearchX}
              title="Tidak ada hasil"
              description="Tidak ada data yang cocok dengan pencarian atau filter. Ubah kata kunci atau hapus filter."
            />
          ) : (
            <EmptyState icon={Inbox} title={emptyTitle} description={emptyDescription} action={emptyAction} />
          )}
        </TableCell>
      </TableRow>
    );
  } else {
    body = rows.map((row) => (
      <TableRow key={row.id}>
        {columns.map((col) => (
          <TableCell
            key={col.key}
            className={cn(alignClass[col.align ?? "left"], col.align === "right" && "nums", cellVisibility(col), col.className)}
          >
            {row.cells[col.key] ?? <span className="text-abu-400">—</span>}
          </TableCell>
        ))}
      </TableRow>
    ));
  }

  return (
    <div className={cn("overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10", className)} aria-busy={state === "loading" || undefined}>
      {hasToolbar ? (
        <div className="flex flex-col gap-3 border-b border-border p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            {searchPlaceholder ? (
              <Suspense fallback={<Skeleton className="h-11 w-full sm:max-w-xs" />}>
                <SearchBox placeholder={searchPlaceholder} param={searchParam} />
              </Suspense>
            ) : null}
            {filters}
          </div>
          {exportSlot ? <div className="flex shrink-0 items-center gap-2">{exportSlot}</div> : null}
        </div>
      ) : null}
      <Table>
        <TableCaption className="sr-only">{caption}</TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {columns.map((col) => (
              <TableHead key={col.key} scope="col" className={cn(alignClass[col.align ?? "left"], cellVisibility(col))}>
                {col.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>{body}</TableBody>
      </Table>
      {state === "ready" && total > 0 ? (
        <Suspense fallback={null}>
          <Pagination page={page} pageSize={pageSize} total={total} />
        </Suspense>
      ) : null}
    </div>
  );
}
