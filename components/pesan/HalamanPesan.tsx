import { ArrowLeft, MessageSquareText } from "lucide-react";
import Link from "next/link";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtWaktu } from "@/lib/format";
import { muatHalaman } from "@/lib/services/guard-page";
import type { PortalKey } from "@/lib/navigation";
import { bukaPercakapan, percakapanSaya } from "@/lib/services/pesan";
import { cn } from "@/lib/utils";
import { BalasForm } from "./BalasForm";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const waktuRingkas = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Jakarta" });

/**
 * Halaman Pesan untuk seluruh portal (Req 16.3, 16.6): daftar percakapan milik pengguna di kiri, isi percakapan terbuka
 * di kanan. Di layar sempit hanya satu panel yang tampil. Percakapan milik orang lain ditolak dan dicatat di Log Audit.
 */
export async function HalamanPesan({ portal, percakapanId }: { portal: PortalKey; percakapanId?: string }) {
  const user = await requirePortalUser(portal);
  const dasar = `/${portal}/pesan`;
  const crumbs = crumbsFor(portal, dasar);

  // Buka percakapan lebih dulu agar daftar sudah memuat status terbacanya.
  let detail = null;
  if (percakapanId && UUID.test(percakapanId)) {
    const buka = await muatHalaman(() => bukaPercakapan(user, percakapanId));
    if (!buka.ok) return <AccessDenied what="percakapan ini" backHref={dasar} />;
    detail = buka.data;
  }
  const daftar = await muatHalaman(() => percakapanSaya(user));
  if (!daftar.ok) return <AccessDenied what="kotak pesan" backHref={`/${portal}`} />;
  const { items, belumDibaca } = daftar.data;

  return (
    <>
      <PageHeader title="Pesan" description={belumDibaca ? `${belumDibaca} pesan belum dibaca. Hanya peserta percakapan yang dapat membaca isinya.` : "Percakapan Anda dengan pengurus, Pembina, dan anggota. Hanya peserta percakapan yang dapat membaca isinya."} breadcrumbs={crumbs} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
        <nav aria-label="Daftar percakapan" className={cn(detail ? "hidden lg:block" : "block")}>
          {items.length === 0 ? (
            <EmptyState icon={MessageSquareText} title="Belum ada percakapan" description="Pesan dari Pembina atau pengurus akan muncul di sini dan memberi notifikasi kepada Anda." />
          ) : (
            <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
              {items.map((c) => {
                const aktif = detail?.id === c.id;
                return (
                  <li key={c.id}>
                    <Link
                      href={`${dasar}?c=${c.id}`}
                      aria-current={aktif ? "page" : undefined}
                      className={cn("flex flex-col gap-1 px-4 py-3.5 transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset", aktif && "bg-primary-subtle")}
                    >
                      <span className="flex items-baseline justify-between gap-3">
                        <span className={cn("min-w-0 truncate text-sm", c.belumDibaca ? "font-semibold text-foreground" : "font-medium text-foreground")}>{c.lawan.join(", ") || "Percakapan"}</span>
                        <time dateTime={c.waktuTerakhir} className="nums shrink-0 text-xs text-muted-foreground">
                          {waktuRingkas.format(new Date(c.waktuTerakhir))}
                        </time>
                      </span>
                      <span className="truncate text-sm font-medium text-label">{c.judul}</span>
                      <span className="flex items-center justify-between gap-2">
                        <span className="line-clamp-2 min-w-0 text-xs text-muted-foreground">
                          {c.terakhirDariSaya ? "Anda: " : ""}
                          {c.cuplikan}
                        </span>
                        {c.belumDibaca ? <Badge className="nums">{c.belumDibaca} baru</Badge> : null}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </nav>

        <div className={cn(detail ? "block" : "hidden lg:block")}>
          {detail ? (
            <Card>
              <CardHeader>
                <Button asChild variant="ghost" size="sm" className="mb-1 w-fit lg:hidden">
                  <Link href={dasar}>
                    <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                    Semua percakapan
                  </Link>
                </Button>
                <CardTitle className="text-lg">{detail.judul}</CardTitle>
                <CardDescription>Bersama {detail.lawan.join(", ") || "—"}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-6">
                <ol className="flex flex-col gap-3" aria-label="Isi percakapan">
                  {detail.pesan.map((m) => (
                    <li key={m.id} className={cn("flex flex-col gap-1", m.milikSaya ? "items-end" : "items-start")}>
                      <div className={cn("max-w-[min(100%,36rem)] rounded-xl px-4 py-3 text-sm", m.milikSaya ? "rounded-br-sm bg-primary-subtle text-foreground ring-1 ring-anggrek-200" : "rounded-bl-sm bg-surface-2 text-foreground")}>
                        <p className="whitespace-pre-line">{m.isi}</p>
                      </div>
                      <p className="nums text-xs text-muted-foreground">
                        {m.milikSaya ? "Anda" : m.pengirimNama} · <time dateTime={m.waktu}>{fmtWaktu(m.waktu)}</time>
                      </p>
                    </li>
                  ))}
                </ol>
                <div className="border-t border-border pt-4">
                  <BalasForm percakapanId={detail.id} />
                </div>
              </CardContent>
            </Card>
          ) : items.length ? (
            <EmptyState icon={MessageSquareText} title="Pilih percakapan" description="Buka satu percakapan di daftar untuk membaca dan membalas pesan." />
          ) : null}
        </div>
      </div>
    </>
  );
}
