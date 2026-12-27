"use client";

import { CircleAlert, CircleCheck, Database, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { FileUpload } from "@/components/patterns/FileUpload";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { aksiPratinjauImpor, aksiSimpanImpor } from "@/lib/actions/anggota";
import { LABEL_JENJANG } from "@/lib/domain/jenjang";
import type { PratinjauImpor } from "@/lib/services/anggota/types";

/** Sama dengan CSV_MAKS_BYTE di lib/validation/anggota-form (tidak diimpor agar Zod tidak ikut ke bundel klien). */
const CSV_MAKS_BYTE = 1_000_000;
const IDLE = { status: "idle" as const };
const PRATINJAU_MAKS = 50;

function fd(csv: string): FormData {
  const f = new FormData();
  f.set("csv", csv);
  return f;
}

/**
 * Impor CSV dua langkah (Req 4.1–4.3): unggah → pratinjau baris valid + tabel galat per baris →
 * konfirmasi Sekretaris → simpan. Server mengurai ulang CSV saat menyimpan (klien tidak dipercaya).
 */
export function ImporCsv() {
  const [csv, setCsv] = useState<string | null>(null);
  const [hasil, setHasil] = useState<PratinjauImpor | null>(null);
  const [kunci, setKunci] = useState(0);
  const [selesai, setSelesai] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const ulang = () => {
    setCsv(null);
    setHasil(null);
    setKunci((k) => k + 1);
  };

  const pratinjau = async (file: File, onProgress: (p: number) => void) => {
    setSelesai(null);
    onProgress(20);
    const text = await file.text();
    onProgress(50);
    const res = await aksiPratinjauImpor(IDLE, fd(text));
    if (res.status === "error" || !res.data) throw new Error(res.fieldErrors?.csv ?? res.message ?? "Berkas gagal diperiksa.");
    setCsv(text);
    setHasil(res.data);
    onProgress(100);
  };

  const simpan = () => {
    if (!csv) return;
    startTransition(async () => {
      const res = await aksiSimpanImpor(IDLE, fd(csv));
      if (res.status === "error") {
        toast.error(res.message ?? "Impor gagal disimpan.");
        return;
      }
      toast.success(res.message ?? "Impor tersimpan.");
      setSelesai(res.message ?? null);
      ulang();
    });
  };

  const barisGalat = hasil ? new Set(hasil.errors.map((e) => e.baris)).size : 0;

  return (
    <div className="flex flex-col gap-5">
      {selesai ? (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg bg-success-subtle px-4 py-3 text-sm text-success-text">
          <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">{selesai} Langkah berikutnya: kirim undangan akun agar mereka bisa masuk.</span>
          <Button asChild size="sm">
            <Link href="/pengurus/anggota/buat-akun">Buat akun untuk anggota baru</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/pengurus/anggota">Lihat buku induk</Link>
          </Button>
        </div>
      ) : null}

      <FileUpload
        key={kunci}
        label="Berkas CSV anggota"
        description="UTF-8 dengan baris header sesuai templat. Maksimal 1 MB. Belum ada data yang disimpan sampai Anda mengonfirmasi."
        accept={[".csv", "text/csv"]}
        maxSizeBytes={CSV_MAKS_BYTE}
        onUpload={pratinjau}
      />

      {hasil ? (
        <section aria-labelledby="judul-pratinjau" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h3 id="judul-pratinjau" className="text-base font-semibold text-foreground">
                Pratinjau impor
              </h3>
              <p className="nums text-sm text-muted-foreground">
                {hasil.totalBaris} baris data · <span className="font-semibold text-success-text">{hasil.valid.length} valid</span> ·{" "}
                <span className={barisGalat ? "font-semibold text-danger-text" : undefined}>{barisGalat} bermasalah</span>
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={ulang} disabled={pending}>
                <RotateCcw data-icon="inline-start" aria-hidden="true" />
                Unggah ulang
              </Button>
              <Button onClick={simpan} disabled={pending || hasil.valid.length === 0}>
                {pending ? <Spinner data-icon="inline-start" aria-hidden="true" /> : <Database data-icon="inline-start" aria-hidden="true" />}
                {pending ? "Menyimpan…" : `Simpan ${hasil.valid.length} baris valid`}
              </Button>
            </div>
          </div>

          {hasil.errors.length > 0 ? (
            <div className="overflow-hidden rounded-xl ring-1 ring-tunas-200">
              <div className="flex items-center gap-2 bg-danger-subtle px-4 py-2.5 text-sm font-semibold text-danger-text">
                <CircleAlert className="size-4" aria-hidden="true" />
                Galat per baris — baris ini tidak akan disimpan
              </div>
              <Table>
                <TableCaption className="sr-only">Galat impor per baris</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col" className="w-20">Baris</TableHead>
                    <TableHead scope="col">Kolom</TableHead>
                    <TableHead scope="col">Alasan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {hasil.errors.map((e, i) => (
                    <TableRow key={`${e.baris}-${e.kolom}-${i}`}>
                      <TableCell className="nums font-semibold">{e.baris}</TableCell>
                      <TableCell>
                        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-label">{e.kolom}</code>
                      </TableCell>
                      <TableCell className="whitespace-normal text-label">{e.alasan}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : null}

          {hasil.valid.length > 0 ? (
            <div className="overflow-hidden rounded-xl ring-1 ring-foreground/10">
              <Table>
                <TableCaption className="px-4 pb-3 text-left text-xs">
                  {hasil.valid.length > PRATINJAU_MAKS ? `Menampilkan ${PRATINJAU_MAKS} dari ${hasil.valid.length} baris valid.` : `${hasil.valid.length} baris valid siap disimpan.`}
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col" className="w-20">Baris</TableHead>
                    <TableHead scope="col">Nama</TableHead>
                    <TableHead scope="col" className="hidden sm:table-cell">NIM</TableHead>
                    <TableHead scope="col">Racana</TableHead>
                    <TableHead scope="col">Jenjang</TableHead>
                    <TableHead scope="col" className="hidden md:table-cell">Bidang</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {hasil.valid.slice(0, PRATINJAU_MAKS).map((d) => (
                    <TableRow key={d.baris}>
                      <TableCell className="nums text-muted-foreground">{d.baris}</TableCell>
                      <TableCell className="font-medium">{d.nama}</TableCell>
                      <TableCell className="nums hidden font-mono text-xs sm:table-cell">{d.nim ?? "—"}</TableCell>
                      <TableCell>{d.racana.toUpperCase()}</TableCell>
                      <TableCell>
                        <Badge variant="neutral">{LABEL_JENJANG[d.jenjang]}</Badge>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">{d.bidang ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
