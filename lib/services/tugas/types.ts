/** Tugas (tabel `tugas`): Req 11; Tugas otomatis Req 10.5, 10.7; tindak lanjut Risalah_Rapat Req 9.2. */
export type StatusTugas = "Baru" | "Selesai_menunggu_verifikasi" | "Diverifikasi" | "Terlambat";

export interface TugasRecord {
  id: string;
  judul: string;
  deskripsi: string | null;
  penerimaId: string;
  pemberiId: string | null;
  tenggat: Date;
  kegiatanId: string | null;
  bidangId: string | null;
  /** Rapat asal bila berasal dari butir tindak lanjut Risalah_Rapat (Req 9.2). */
  rapatId: string | null;
  status: StatusTugas;
  waktuSelesai: Date | null;
  nilaiKualitas: number | null;
  catatan: string | null;
  createdAt: Date;
}

export type TugasBaru = Omit<TugasRecord, "id" | "createdAt" | "status" | "waktuSelesai" | "nilaiKualitas" | "catatan">;

export interface TugasFilter {
  penerimaId?: string;
  kegiatanId?: string;
  bidangId?: string;
  status?: readonly StatusTugas[];
  /** Tenggat sebelum waktu ini (eksklusif). */
  tenggatSebelum?: Date;
}
