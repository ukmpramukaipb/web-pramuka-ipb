/**
 * Pintu masuk Modul_Dokumen untuk modul lain (Req 24.5): Request_Desain mengarsipkan versi finalnya
 * dengan `simpanKeArsip`. Service dokumen lengkap (unggah, pengelompokan, pencarian, akses) ada di `./index.ts`.
 *
 * Berkas versi final tetap berada di bucket `desain`; baris arsip mencatat `berkas_bucket = "desain"`
 * sehingga unduhan membuat URL bertanda tangan dari bucket yang benar tanpa menyalin objek.
 */
import { BUCKET_DESAIN } from "./berkas";
import { dokumenRepo, type DokumenRecord } from "./repo";
import { organisasiRepo } from "../organisasi/repo";
import type { DbExecutor } from "../tx";
import { TidakDitemukanError } from "../errors";

export type { DokumenRecord };

export interface DokumenArsipBaru {
  judul: string;
  bidangId: string | null;
  kegiatanId: string | null;
  berkasPath: string;
  diunggahOleh: string | null;
  /** Asal dokumen untuk penelusuran, mis. `request_desain:<id>`. */
  sumber: string;
}

/** Simpan satu dokumen (jenis "Lainnya", akses "Pengurus") pada Periode aktif; mengembalikan ID dokumen. */
export async function simpanKeArsip(v: DokumenArsipBaru, db?: DbExecutor | null): Promise<string> {
  const periode = await organisasiRepo().periodeAktif();
  if (!periode) throw new TidakDitemukanError("Periode aktif belum ditetapkan, dokumen tidak dapat diarsipkan.");
  const rec = await dokumenRepo(db).insert({
    judul: v.judul,
    jenis: "Lainnya",
    periodeId: periode.id,
    bidangId: v.bidangId,
    kegiatanId: v.kegiatanId,
    tingkatAkses: "Pengurus",
    berkasPath: v.berkasPath,
    berkasBucket: BUCKET_DESAIN,
    berkasNama: null,
    keterangan: null,
    nomorSurat: null,
    nomorUrut: null,
    tahunSurat: null,
    tugasId: null,
    diunggahOleh: v.diunggahOleh,
    sumber: v.sumber,
  });
  return rec.id;
}

/** Dokumen yang berasal dari sumber tertentu (dipakai uji dan halaman riwayat request). Tanpa penyaringan akses: hanya pemanggil internal. */
export async function dokumenDariSumber(sumber: string): Promise<DokumenRecord[]> {
  return dokumenRepo().list({ tingkat: ["Publik", "Anggota", "Pengurus", "BPH_Pembina"], sumber });
}
