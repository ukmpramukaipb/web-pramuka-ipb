/**
 * Mengecilkan foto di peramban sebelum diunggah: foto kamera ponsel (2–12 MB) menjadi WebP/JPEG berkualitas ±0,8 dengan
 * sisi terpanjang 1.920 px (umumnya 200–700 KB), ditambah versi kecil 800 px untuk kisi dan kartu. Menggambar ulang
 * ke kanvas juga membuang metadata EXIF, termasuk lokasi GPS. Hanya untuk peramban.
 */
import { hitungUkuran, MAKS_BYTE_ASLI, SISI_BESAR, SISI_KECIL, TARGET_BYTE, tampakHeic } from "./jenis";

export class GambarTidakTerbacaError extends Error {
  constructor(
    message: string,
    readonly heic: boolean,
  ) {
    super(message);
    this.name = "GambarTidakTerbacaError";
  }
}

export interface HasilKompres {
  besar: Blob;
  kecil: Blob;
  lebar: number;
  tinggi: number;
  /** "webp" atau "jpg" (Safari lama belum bisa membuat WebP). */
  ekstensi: "webp" | "jpg";
  ukuranAsli: number;
}

type Sumber = ImageBitmap | HTMLImageElement;

async function bacaGambar(file: File): Promise<Sumber> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // Lanjut ke <img>: Safari membaca HEIC lewat elemen gambar.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    // Ditunda agar Safari selesai memakai sumbernya sebelum URL dicabut.
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

function ukuranSumber(s: Sumber) {
  return s instanceof HTMLImageElement ? { lebar: s.naturalWidth, tinggi: s.naturalHeight } : { lebar: s.width, tinggi: s.height };
}

function keBlob(kanvas: HTMLCanvasElement, mime: string, kualitas: number): Promise<Blob | null> {
  return new Promise((resolve) => kanvas.toBlob((b) => resolve(b), mime, kualitas));
}

function gambarKeKanvas(sumber: Sumber, lebar: number, tinggi: number, latarPutih: boolean): HTMLCanvasElement {
  const kanvas = document.createElement("canvas");
  kanvas.width = lebar;
  kanvas.height = tinggi;
  const ctx = kanvas.getContext("2d");
  if (!ctx) throw new GambarTidakTerbacaError("Peramban ini tidak bisa mengolah foto. Coba peramban lain, misalnya Chrome atau Safari terbaru.", false);
  if (latarPutih) {
    // JPEG tidak punya transparansi: latar putih agar logo PNG tidak menjadi hitam.
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, lebar, tinggi);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(sumber, 0, 0, lebar, tinggi);
  return kanvas;
}

let dukungWebp: boolean | undefined;
async function bisaWebp(): Promise<boolean> {
  if (dukungWebp !== undefined) return dukungWebp;
  const k = document.createElement("canvas");
  k.width = k.height = 2;
  const b = await keBlob(k, "image/webp", 0.8);
  dukungWebp = b?.type === "image/webp";
  return dukungWebp;
}

async function kodekan(sumber: Sumber, maks: number, kualitasAwal: number, target: number, webp: boolean) {
  const asli = ukuranSumber(sumber);
  let { lebar, tinggi } = hitungUkuran(asli.lebar, asli.tinggi, maks);
  const mime = webp ? "image/webp" : "image/jpeg";
  let kanvas = gambarKeKanvas(sumber, lebar, tinggi, !webp);
  let kualitas = kualitasAwal;
  let blob = await keBlob(kanvas, mime, kualitas);
  // Turunkan kualitas lalu ukuran sampai di bawah target (foto penuh detail, mis. dedaunan).
  for (let i = 0; blob && blob.size > target && i < 5; i++) {
    if (kualitas > 0.62) kualitas -= 0.08;
    else {
      ({ lebar, tinggi } = hitungUkuran(lebar, tinggi, Math.round(Math.max(lebar, tinggi) * 0.85)));
      kanvas = gambarKeKanvas(sumber, lebar, tinggi, !webp);
    }
    blob = await keBlob(kanvas, mime, kualitas);
  }
  if (!blob) throw new GambarTidakTerbacaError("Foto gagal diolah. Coba pilih foto lain.", false);
  return { blob, lebar, tinggi };
}

/** Kecilkan satu foto. Melempar `GambarTidakTerbacaError` dengan pesan yang bisa langsung ditampilkan. */
export async function kompresFoto(file: File): Promise<HasilKompres> {
  const heic = tampakHeic(file.name, file.type);
  if (file.size > MAKS_BYTE_ASLI) throw new GambarTidakTerbacaError("Foto ini terlalu besar (lebih dari 40 MB). Pilih foto lain atau kirim lewat WhatsApp ke diri sendiri dulu agar ukurannya mengecil.", false);
  let sumber: Sumber;
  try {
    sumber = await bacaGambar(file);
  } catch {
    throw heic
      ? new GambarTidakTerbacaError(
          "Foto iPhone (HEIC) ini belum bisa dibaca peramban Anda. Buka situs ini di Safari, atau di iPhone pilih Pengaturan > Kamera > Format > Paling Kompatibel, lalu ambil foto lagi. Bisa juga kirim foto ke diri sendiri lewat WhatsApp, simpan, lalu unggah hasilnya.",
          true,
        )
      : new GambarTidakTerbacaError("Berkas ini tidak terbaca sebagai foto. Gunakan foto JPG, PNG, WebP, atau HEIC.", false);
  }
  const { lebar: lebarAsli, tinggi: tinggiAsli } = ukuranSumber(sumber);
  if (!lebarAsli || !tinggiAsli) throw new GambarTidakTerbacaError("Foto ini kosong atau rusak. Pilih foto lain.", heic);
  const webp = await bisaWebp();
  try {
    const besar = await kodekan(sumber, SISI_BESAR, 0.8, TARGET_BYTE, webp);
    const kecil = await kodekan(sumber, SISI_KECIL, 0.75, 150 * 1024, webp);
    return { besar: besar.blob, kecil: kecil.blob, lebar: besar.lebar, tinggi: besar.tinggi, ekstensi: webp ? "webp" : "jpg", ukuranAsli: file.size };
  } finally {
    if ("close" in sumber) sumber.close();
  }
}
