/**
 * Pintu masuk Modul_Konten untuk Portal_Publik (tugas 20) dan CMS Huminfo. Implementasi ada di
 * `lib/services/desain/konten.ts` karena berbagi repositori dan penyimpanan berkas dengan Request Desain.
 */
export {
  type BeritaPublik,
  type FotoKonten,
  type FotoPublik,
  type GaleriPublik,
  type HasilSimpanKonten,
  type KontenEditor,
  type KontenItem,
  bukaGambarKonten,
  bukaKontenEditor,
  bukaMediaKontenIndeks,
  buangGambarKonten,
  cariSlugBaru,
  daftarKonten,
  getBeritaBySlug,
  getBeritaTerbit,
  getGaleri,
  getHalamanBerita,
  getPratinjauKonten,
  hapusKonten,
  hapusMediaKonten,
  hitungBeritaTerbit,
  kontenBaruEditor,
  MAKS_MEDIA,
  simpanKonten,
  ubahTerbitKonten,
  unggahGambarKonten,
} from "../desain/konten";
export { LABEL_STATUS_KONTEN, type StatusKonten } from "./aturan";
