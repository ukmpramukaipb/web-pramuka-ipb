import { Archive, CalendarClock, ExternalLink, FileImage, FileText, Flag, Paperclip, RotateCcw } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { StatusBadge, statusIcon } from "@/components/patterns/StatusBadge";
import { Timeline, type TimelineItem } from "@/components/patterns/Timeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getStatusMeta } from "@/lib/design/status";
import { fmtTanggal, fmtWaktu } from "@/lib/format";
import type { DetailRequest as Detail } from "@/lib/services/desain";
import { cn } from "@/lib/utils";
import { MintaRevisiDialog, MulaiButton, SelesaikanDialog, SetujuiDialog, TerimaDialog, TolakDialog, UnggahVersiDialog } from "./AksiRequest";
import { labelSisa, warnaTeks } from "./tenggat";

function Baris({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-3 py-2">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm font-medium break-words text-foreground">{children}</dd>
    </div>
  );
}

/** Petunjuk langkah berikutnya sesuai status dan sisi pandang pengguna. */
function langkahBerikut(d: Detail): string {
  const { item, sebagai } = d;
  switch (item.status) {
    case "Diajukan":
      return sebagai === "pemohon" ? "Menunggu Kepala Bidang Huminfo menerima atau menolak request." : "Terima dan tunjuk pengerja, atau tolak dengan alasan.";
    case "Dalam_Antrean":
      return sebagai === "pemohon" ? `Request masuk antrean${item.pengerjaNama ? `, akan dikerjakan ${item.pengerjaNama}` : ""}.` : "Pengerja memulai pengerjaan agar pemohon diberi tahu.";
    case "Dikerjakan":
      return sebagai === "pemohon" ? `${item.pengerjaNama ?? "Huminfo"} sedang mengerjakan desain Anda.` : "Unggah versi desain setelah selesai dikerjakan.";
    case "Menunggu_Review":
      return sebagai === "pemohon" ? "Tinjau versi terbaru, lalu setujui atau minta revisi dengan catatan." : "Menunggu pemohon menyetujui atau meminta revisi.";
    case "Revisi":
      return sebagai === "pemohon" ? "Permintaan revisi Anda sedang dikerjakan." : "Perbaiki sesuai catatan revisi, lalu unggah versi berikutnya.";
    case "Disetujui":
      return sebagai === "pemohon" ? "Desain disetujui. Huminfo akan menandai selesai setelah dipublikasikan atau diserahkan." : "Tandai selesai setelah desain dipublikasikan atau diserahkan.";
    case "Selesai":
      return "Request selesai. Versi final tersimpan di arsip dokumen.";
    case "Ditolak":
      return "Request ditolak. Ajukan ulang dengan perbaikan bila masih diperlukan.";
  }
}

const ikonBerkas = (ext: string) => (ext === "pdf" ? FileText : FileImage);

export function DetailRequest({ d, kembali }: { d: Detail; kembali?: string }) {
  const { item, aksi } = d;
  const sisa = labelSisa(item.sisaHari, item.status);
  const terakhir = d.versi.at(-1) ?? null;
  const versiBerikut = (terakhir?.nomorVersi ?? 0) + 1;
  const ada = Object.values(aksi).some(Boolean);
  const timeline: TimelineItem[] = d.riwayat
    .map((h) => {
      const meta = getStatusMeta("request_desain", h.keStatus);
      return {
        id: h.id,
        title: h.dariStatus === null ? "Request diajukan" : `${getStatusMeta("request_desain", h.dariStatus).label} → ${meta.label}`,
        time: h.waktu,
        actor: h.pelaku,
        tone: meta.tone,
        icon: statusIcon(meta.icon),
        description: h.catatan ? (
          <span className={cn(h.keStatus === "Revisi" && "font-medium text-warning-text", h.keStatus === "Ditolak" && "font-medium text-danger-text")}>
            {h.keStatus === "Revisi" ? "Catatan revisi: " : h.keStatus === "Ditolak" ? "Alasan: " : ""}
            {h.catatan}
          </span>
        ) : undefined,
      };
    })
    .reverse();

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="nums text-sm font-semibold text-muted-foreground">{item.nomorTiket}</span>
                <StatusBadge domain="request_desain" status={item.status} />
                {item.mendesak ? (
                  <Badge variant="warning">
                    <Flag data-icon="inline-start" aria-hidden="true" />
                    Mendesak
                  </Badge>
                ) : null}
                {item.jumlahRevisi > 0 ? (
                  <Badge variant={item.jumlahRevisi >= 3 ? "warning" : "neutral"} className="nums">
                    <RotateCcw data-icon="inline-start" aria-hidden="true" />
                    Revisi {item.jumlahRevisi}
                  </Badge>
                ) : null}
              </div>
              <p className="text-sm text-label" role="status">
                {langkahBerikut(d)}
              </p>
            </div>
            {ada ? (
              <div className="flex flex-wrap items-center gap-2" aria-label="Aksi request">
                {aksi.terima ? <TerimaDialog id={item.id} judul={item.judul} ukuran="default" pengerja={d.pengerjaOpsi.map((p) => ({ id: p.id, nama: p.nama, aktif: 0 }))} /> : null}
                {aksi.tolak ? <TolakDialog id={item.id} judul={item.judul} ukuran="default" /> : null}
                {aksi.mulai ? <MulaiButton id={item.id} judul={item.judul} ukuran="default" /> : null}
                {aksi.unggah ? <UnggahVersiDialog id={item.id} judul={item.judul} versiBerikut={versiBerikut} ukuran="default" /> : null}
                {aksi.mintaRevisi ? <MintaRevisiDialog id={item.id} judul={item.judul} revisiKe={item.jumlahRevisi + 1} /> : null}
                {aksi.setujui ? <SetujuiDialog id={item.id} judul={item.judul} versi={terakhir?.nomorVersi ?? null} /> : null}
                {aksi.selesaikan ? <SelesaikanDialog id={item.id} judul={item.judul} /> : null}
              </div>
            ) : kembali ? (
              <Button asChild variant="outline">
                <Link href={kembali}>Kembali</Link>
              </Button>
            ) : null}
          </div>
          {item.jumlahRevisi >= 3 && item.status !== "Selesai" && item.status !== "Disetujui" ? (
            <p className="rounded-lg bg-warning-subtle px-3 py-2 text-sm text-warning-text">
              <span className="font-semibold">Sudah direvisi {item.jumlahRevisi} kali. </span>
              Kepala Bidang Huminfo diberi tahu untuk meninjau ruang lingkup permintaan bersama pemohon.
            </p>
          ) : null}
          {d.diarsipkan ? (
            <p className="flex items-center gap-2 text-sm text-success-text">
              <Archive className="size-4" aria-hidden="true" />
              Versi final tersimpan di arsip dokumen.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>{item.judul}</CardTitle>
              <CardDescription>
                {item.jenisLabel} · {d.ukuranPlatform}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">{d.isiTeks}</p>
              {item.alasanMendesak ? (
                <p className="rounded-lg bg-warning-subtle px-3 py-2 text-sm text-warning-text">
                  <span className="font-semibold">Alasan mendesak: </span>
                  {item.alasanMendesak}
                </p>
              ) : null}
              {d.lampiran.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-medium text-label">Lampiran referensi</p>
                  <ul className="flex flex-wrap gap-2">
                    {d.lampiran.map((l) => (
                      <li key={l.n}>
                        <Button asChild variant="outline" size="sm">
                          <a href={`/api/desain/berkas?request=${item.id}&n=${l.n}`} target="_blank" rel="noreferrer">
                            <Paperclip data-icon="inline-start" aria-hidden="true" />
                            {l.nama}
                          </a>
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Versi desain</CardTitle>
              <CardDescription>{d.versi.length === 0 ? "Belum ada versi yang diunggah." : `${d.versi.length} versi. Versi terbaru ada di kiri atas.`}</CardDescription>
            </CardHeader>
            {d.versi.length > 0 ? (
              <CardContent>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {[...d.versi].reverse().map((v) => {
                    const Ikon = ikonBerkas(v.ekstensi);
                    const href = `/api/desain/berkas?versi=${v.id}`;
                    return (
                      <li key={v.id} className={cn("flex flex-col overflow-hidden rounded-lg border bg-card", v.isFinal ? "border-success" : "border-border")}>
                        <div className="relative aspect-4/3 bg-muted">
                          {v.ekstensi === "pdf" ? (
                            <div className="flex size-full items-center justify-center">
                              <Ikon className="size-10 text-muted-foreground" aria-hidden="true" />
                            </div>
                          ) : (
                            <Image src={href} alt={`Pratinjau versi ${v.nomorVersi}`} fill unoptimized sizes="(min-width: 640px) 240px, 90vw" className="object-cover" />
                          )}
                        </div>
                        <div className="flex flex-col gap-1.5 p-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-foreground">Versi {v.nomorVersi}</span>
                            {v.isFinal ? <Badge variant="success">Final</Badge> : null}
                          </div>
                          <p className="nums text-xs text-muted-foreground">
                            {v.diunggahOleh} · {fmtWaktu(v.waktu)}
                          </p>
                          <Button asChild variant="outline" size="sm" className="w-fit">
                            <a href={href} target="_blank" rel="noreferrer" aria-label={`Buka versi ${v.nomorVersi}`}>
                              <ExternalLink data-icon="inline-start" aria-hidden="true" />
                              Buka berkas
                            </a>
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            ) : null}
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Rincian</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-border">
                <Baris label="Pemohon">{item.pemohonNama}</Baris>
                <Baris label="Atas nama">{item.untukLabel}</Baris>
                <Baris label="Pengerja">{item.pengerjaNama ?? <span className="font-normal text-muted-foreground">Belum ditunjuk</span>}</Baris>
                <Baris label="Diajukan">
                  <span className="nums">{fmtWaktu(item.diajukan)}</span>
                </Baris>
                <Baris label="Tenggat">
                  <span className="flex flex-wrap items-center gap-x-2">
                    <CalendarClock className="size-4 text-muted-foreground" aria-hidden="true" />
                    <span className="nums">{fmtTanggal(item.tenggatTanggal)}</span>
                    {sisa.teks ? <span className={cn("nums text-xs font-medium", warnaTeks[sisa.tone])}>{sisa.teks}</span> : null}
                  </span>
                </Baris>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Riwayat</CardTitle>
              <CardDescription>Perubahan status, catatan revisi, pelaku, dan waktu.</CardDescription>
            </CardHeader>
            <CardContent>
              <Timeline items={timeline} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
