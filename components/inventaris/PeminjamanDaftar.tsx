import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { fmtTanggal } from "@/lib/format";
import type { PeminjamanItem } from "@/lib/services/inventaris";
import { KembalikanButton, PutusanPinjamAksi } from "./InventarisAksi";

/** Satu baris peminjaman: barang, peminjam, rentang tanggal, status, dan aksi sesuai hak pemanggil. */
export function PeminjamanBaris({ p, tampilPeminjam = true }: { p: PeminjamanItem; tampilPeminjam?: boolean }) {
  const ringkas = `${p.barangNama} oleh ${p.peminjamNama}`;
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-semibold text-foreground">
          {p.barangNama} <span className="nums font-normal text-muted-foreground">×{p.jumlah}</span>
        </p>
        <p className="text-sm text-label">{p.keperluan}</p>
        <p className="nums text-xs text-muted-foreground">
          {tampilPeminjam ? `${p.peminjamNama} · ` : ""}
          {fmtTanggal(p.tglPinjam, "pendek")} sampai {fmtTanggal(p.tglKembali, "pendek")}
          {p.tglDikembalikan ? ` · kembali ${fmtTanggal(p.tglDikembalikan, "pendek")}` : ""}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
        <div className="flex flex-wrap items-center gap-2">
          {p.hariTerlambat > 0 ? <Badge variant="danger">Lewat {p.hariTerlambat} hari</Badge> : null}
          <StatusBadge domain="peminjaman" status={p.status} />
        </div>
        {p.bolehPutuskan ? <PutusanPinjamAksi id={p.id} ringkas={ringkas} /> : null}
        {p.bolehKembalikan ? <KembalikanButton id={p.id} ringkas={ringkas} /> : null}
      </div>
    </li>
  );
}

export function PeminjamanKelompok({ judul, id, daftar, kosong, tampilPeminjam }: { judul: string; id: string; daftar: readonly PeminjamanItem[]; kosong: string; tampilPeminjam?: boolean }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-base font-semibold text-foreground">
        {judul}
        <span className="nums ml-2 text-sm font-normal text-muted-foreground">{daftar.length}</span>
      </h2>
      {daftar.length === 0 ? (
        <p className="rounded-xl bg-card px-4 py-6 text-sm text-muted-foreground ring-1 ring-foreground/10">{kosong}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-xl bg-card ring-1 ring-foreground/10">
          {daftar.map((p) => (
            <PeminjamanBaris key={p.id} p={p} tampilPeminjam={tampilPeminjam} />
          ))}
        </ul>
      )}
    </section>
  );
}
