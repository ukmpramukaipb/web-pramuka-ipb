/** Modul_Pesan (Req 16.1–16.3, 16.6): percakapan, peserta, dan pesan (tabel `percakapan`, `peserta_percakapan`, `pesan`). */
export interface PercakapanRecord {
  id: string;
  judul: string | null;
  dibuatOleh: string | null;
  createdAt: Date;
}

export interface PesertaPercakapanRecord {
  percakapanId: string;
  userId: string;
  terakhirDibaca: Date | null;
}

export interface PesanRecord {
  id: string;
  percakapanId: string;
  pengirimId: string;
  isi: string;
  dibaca: boolean;
  createdAt: Date;
}

/** Baris daftar percakapan di kotak pesan. */
export interface RingkasPercakapan {
  id: string;
  judul: string;
  /** Nama peserta selain pengguna. */
  lawan: string[];
  cuplikan: string;
  /** ISO */
  waktuTerakhir: string;
  belumDibaca: number;
  terakhirDariSaya: boolean;
}

export interface GelembungPesan {
  id: string;
  pengirimId: string;
  pengirimNama: string;
  milikSaya: boolean;
  isi: string;
  /** ISO */
  waktu: string;
}

export interface DetailPercakapan {
  id: string;
  judul: string;
  lawan: string[];
  pesan: GelembungPesan[];
}
