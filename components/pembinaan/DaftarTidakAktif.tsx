"use client";

import { ClipboardPen, UserRoundX } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/patterns/EmptyState";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { KirimPesanDialog } from "@/components/pesan/KirimPesanDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { LABEL_BENTUK, LABEL_HASIL } from "@/lib/validation/pembinaan";

export interface BarisTidakAktifView {
  anggotaId: string;
  nama: string;
  bidangNama: string | null;
  skor: number;
  alasan: string[];
  aktivitasTerakhir: string;
  mendekatiSetahun: boolean;
  punyaAkun: boolean;
  jumlahSp: number;
  terakhir: { tanggal: string; bentuk: keyof typeof LABEL_BENTUK; hasil: keyof typeof LABEL_HASIL; olehNama: string | null; relatif: string } | null;
}

interface DaftarTidakAktifProps {
  baris: readonly BarisTidakAktifView[];
  ambang: number;
  bolehPesan: boolean;
  /** Awalan tautan detail Anggota, mis. `/pembina/anggota`. */
  detailHref: string;
  /** Tautan halaman catat tindak lanjut; `{id}` diganti ID Anggota. Kosong = tanpa tombol. */
  pembinaanHref?: string;
}

/**
 * Daftar Anggota_Tidak_Aktif dengan pilihan ganda: kirim pesan massal (percakapan terpisah per penerima, Req 16.2)
 * atau satu per satu (Req 16.1). Anggota tanpa akun tidak dapat dipilih.
 */
export function DaftarTidakAktif({ baris, ambang, bolehPesan, detailHref, pembinaanHref }: DaftarTidakAktifProps) {
  const [dipilih, setDipilih] = useState<ReadonlySet<string>>(new Set());
  const bisaDipilih = useMemo(() => baris.filter((b) => b.punyaAkun), [baris]);
  const semua = bisaDipilih.length > 0 && bisaDipilih.every((b) => dipilih.has(b.anggotaId));
  const penerima = baris.filter((b) => dipilih.has(b.anggotaId)).map((b) => ({ id: b.anggotaId, nama: b.nama }));

  if (baris.length === 0) {
    return <EmptyState icon={UserRoundX} title="Tidak ada Anggota tidak aktif" description="Semua Anggota berada di atas ambang dan tidak memiliki 3 Alpa berturut-turut." />;
  }

  const ubah = (id: string, nilai: boolean) =>
    setDipilih((s) => {
      const n = new Set(s);
      if (nilai) n.add(id);
      else n.delete(id);
      return n;
    });

  return (
    <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
      {bolehPesan ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-2 px-4 py-3">
          <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
            <Checkbox checked={semua} onCheckedChange={(v) => setDipilih(v === true ? new Set(bisaDipilih.map((b) => b.anggotaId)) : new Set())} aria-label="Pilih semua Anggota yang memiliki akun" disabled={bisaDipilih.length === 0} />
            <span>Pilih semua</span>
            <span className="nums text-xs font-normal text-muted-foreground" aria-live="polite">
              {penerima.length} dipilih
            </span>
          </label>
          <KirimPesanDialog penerima={penerima} label={penerima.length > 1 ? `Kirim pesan ke ${penerima.length} anggota` : "Kirim pesan"} variant="default" judulAwal="Kami menunggumu kembali" />
        </div>
      ) : null}
      <ul className="divide-y divide-border">
        {baris.map((b) => (
          <li key={b.anggotaId} className="grid gap-3 px-4 py-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-start">
            {bolehPesan ? (
              <Checkbox checked={dipilih.has(b.anggotaId)} onCheckedChange={(v) => ubah(b.anggotaId, v === true)} disabled={!b.punyaAkun} aria-label={b.punyaAkun ? `Pilih ${b.nama}` : `${b.nama} belum punya akun`} className="mt-1" />
            ) : null}
            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Link href={`${detailHref}/${b.anggotaId}`} className="rounded font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                  {b.nama}
                </Link>
                <StatusBadge domain="keaktifan" status="tidak_aktif" />
                {b.mendekatiSetahun ? <StatusBadge domain="keaktifan" status="mendekati_batas" label="Mendekati batas 1 tahun" /> : null}
                {b.jumlahSp > 0 ? <Badge variant={b.jumlahSp >= 3 ? "danger" : "warning"}>{b.jumlahSp} SP</Badge> : null}
                {!b.punyaAkun ? <Badge variant="neutral">Belum punya akun</Badge> : null}
              </div>
              <p className="text-sm text-muted-foreground">
                {b.bidangNama ?? "Tanpa bidang"} · skor <span className="nums font-semibold text-foreground">{b.skor}</span> <span className="nums">(ambang {ambang})</span> · aktivitas terakhir {b.aktivitasTerakhir}
              </p>
              <p className="text-xs text-muted-foreground">{b.alasan.join(" · ")}</p>
              <p className="text-sm text-label">
                {b.terakhir ? (
                  <>
                    <span className="font-medium text-foreground">Tindak lanjut terakhir:</span> {LABEL_BENTUK[b.terakhir.bentuk]}, {b.terakhir.relatif} · {LABEL_HASIL[b.terakhir.hasil]}
                    {b.terakhir.olehNama ? ` (${b.terakhir.olehNama})` : ""}
                  </>
                ) : (
                  <span className="text-warning-text">Belum ada tindak lanjut pembinaan.</span>
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 sm:justify-end">
              {bolehPesan ? <KirimPesanDialog penerima={[{ id: b.anggotaId, nama: b.nama }]} disabled={!b.punyaAkun} judulAwal="Kami menunggumu kembali" /> : null}
              {pembinaanHref ? (
                <Button asChild variant="ghost" size="sm">
                  <Link href={pembinaanHref.replace("{id}", b.anggotaId)}>
                    <ClipboardPen data-icon="inline-start" aria-hidden="true" />
                    Catat
                  </Link>
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
