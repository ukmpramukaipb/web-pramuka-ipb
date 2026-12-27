import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DokumenLaporan } from "@/lib/domain/laporan-keuangan";
import { cn } from "@/lib/utils";

/** Menampilkan `DokumenLaporan`; dokumen yang sama dipakai ekspor PDF dan XLSX sehingga angkanya identik (Req 21.2). */
export function TabelLaporan({ dokumen }: { dokumen: DokumenLaporan }) {
  return (
    <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/10">
      <Table>
        <TableCaption className="sr-only">
          {dokumen.judul}. {dokumen.subjudul}
        </TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {dokumen.kolom.map((k) => (
              <TableHead key={k.judul} scope="col" className={cn(k.rata === "kanan" && "text-right")}>
                {k.judul}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {dokumen.baris.map((b, i) => (
            <TableRow key={i} className={cn(b.gaya === "bagian" && "bg-muted/60 hover:bg-muted/60", b.gaya === "total" && "bg-primary-subtle/40")}>
              {b.sel.map((s, j) => (
                <TableCell key={j} className={cn("whitespace-normal", dokumen.kolom[j]?.rata === "kanan" && "nums text-right", b.gaya !== "biasa" ? "font-semibold text-foreground" : "text-label")}>
                  {s.teks}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
