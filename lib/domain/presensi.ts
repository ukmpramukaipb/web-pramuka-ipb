/**
 * Domain presensi (PURE): Kode_Presensi, status Hadir/Terlambat, idempotensi, tutup sesi, kuorum.
 * Waktu selalu diterima sebagai parameter; tidak ada akses DB maupun jam sistem.
 * Req 6.1–6.7, 8.2, 8.3.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { ValidasiDomainError } from "./errors";

export const STATUS_PRESENSI = ["Hadir", "Terlambat", "Izin", "Sakit", "Alpa"] as const;
export type StatusPresensi = (typeof STATUS_PRESENSI)[number];

/** Masa berlaku satu Kode_Presensi (Req 6.1). */
export const SLOT_KODE_MS = 60_000;
/** Batas keterlambatan: lebih dari 15 menit setelah mulai → Terlambat (Req 6.3). */
export const BATAS_TERLAMBAT_MS = 15 * 60_000;
/** Alfabet kode 6 karakter tanpa karakter mirip (I, O, 0, 1); 32 simbol = 5 bit per karakter. */
export const ALFABET_KODE = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const PANJANG_KODE = 6;
const PREFIX_TOKEN = "p1";

export interface KodePresensi {
  rapatId: string;
  /** Token untuk kode QR; memuat rapatId dan slot sehingga dapat divalidasi tanpa penyimpanan. */
  tokenQr: string;
  /** Kode 6 karakter untuk diketik manual; divalidasi dalam konteks satu Rapat. */
  kode: string;
  berlakuMulai: Date;
  /** Batas eksklusif: kode ditolak mulai saat ini. */
  berlakuSampai: Date;
}

export type AlasanKodeDitolak = "format" | "tanda_tangan" | "kedaluwarsa" | "rapat_lain";
export type HasilValidasiKode =
  | { valid: true; rapatId: string; berlakuSampai: Date }
  | { valid: false; alasan: AlasanKodeDitolak };

/** Pesan tunggal untuk seluruh penolakan kode (Req 6.4). */
export const PESAN_KODE_TIDAK_BERLAKU = "Kode presensi tidak berlaku";

function cekSecret(secret: string): void {
  if (!secret) throw new ValidasiDomainError("secret", "Secret presensi wajib diisi.");
}

function slotDari(waktu: Date): number {
  return Math.floor(waktu.getTime() / SLOT_KODE_MS);
}

function hmac(secret: string, pesan: string): Buffer {
  return createHmac("sha256", secret).update(pesan, "utf8").digest();
}

function tandaTangan(secret: string, rapatId: string, slot: number): string {
  return hmac(secret, `qr|${rapatId}|${slot}`).toString("base64url");
}

function kodePendek(secret: string, rapatId: string, slot: number): string {
  const d = hmac(secret, `kode|${rapatId}|${slot}`);
  // 30 bit pertama → 6 simbol × 5 bit.
  let bits = ((d[0]! << 22) | (d[1]! << 14) | (d[2]! << 6) | (d[3]! >> 2)) >>> 0;
  let out = "";
  for (let i = 0; i < PANJANG_KODE; i++) {
    out = ALFABET_KODE[bits & 31] + out;
    bits >>>= 5;
  }
  return out;
}

function samaKonstan(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Bangkitkan Kode_Presensi untuk slot 60 detik yang memuat `now` (Req 6.1). */
export function buatKodePresensi(rapatId: string, now: Date, secret: string): KodePresensi {
  cekSecret(secret);
  if (!rapatId) throw new ValidasiDomainError("rapatId", "Identitas Rapat wajib diisi.");
  const slot = slotDari(now);
  const idEnc = Buffer.from(rapatId, "utf8").toString("base64url");
  return {
    rapatId,
    tokenQr: `${PREFIX_TOKEN}.${idEnc}.${slot}.${tandaTangan(secret, rapatId, slot)}`,
    kode: kodePendek(secret, rapatId, slot),
    berlakuMulai: new Date(slot * SLOT_KODE_MS),
    berlakuSampai: new Date((slot + 1) * SLOT_KODE_MS),
  };
}

/** Normalisasi masukan kode manual: huruf besar, buang spasi dan tanda hubung. */
export function normalisasiKode(input: string): string {
  return input.trim().toUpperCase().replace(/[\s-]/g, "");
}

/**
 * Validasi token QR atau kode 6 karakter (Req 6.4, 6.6).
 * - Token QR: rapatId dibaca dari token; bila `rapatIdDiharapkan` diberikan, harus sama.
 * - Kode 6 karakter: tidak memuat rapatId, sehingga `rapatIdDiharapkan` wajib.
 * Kode hanya berlaku pada slot 60 detik pembuatannya.
 */
export function validasiKode(token: string, now: Date, secret: string, rapatIdDiharapkan?: string): HasilValidasiKode {
  cekSecret(secret);
  const slotSekarang = slotDari(now);
  const berlakuSampai = new Date((slotSekarang + 1) * SLOT_KODE_MS);

  if (token.startsWith(`${PREFIX_TOKEN}.`)) {
    const bagian = token.split(".");
    if (bagian.length !== 4) return { valid: false, alasan: "format" };
    const [, idEnc, slotStr, sig] = bagian as [string, string, string, string];
    if (!/^[A-Za-z0-9_-]+$/.test(idEnc) || !/^\d+$/.test(slotStr)) return { valid: false, alasan: "format" };
    const rapatId = Buffer.from(idEnc, "base64url").toString("utf8");
    const slot = Number(slotStr);
    if (!rapatId || !Number.isSafeInteger(slot)) return { valid: false, alasan: "format" };
    if (!samaKonstan(sig, tandaTangan(secret, rapatId, slot))) return { valid: false, alasan: "tanda_tangan" };
    if (slot !== slotSekarang) return { valid: false, alasan: "kedaluwarsa" };
    if (rapatIdDiharapkan !== undefined && rapatIdDiharapkan !== rapatId) return { valid: false, alasan: "rapat_lain" };
    return { valid: true, rapatId, berlakuSampai };
  }

  const kode = normalisasiKode(token);
  if (kode.length !== PANJANG_KODE || [...kode].some((c) => !ALFABET_KODE.includes(c)) || !rapatIdDiharapkan) {
    return { valid: false, alasan: "format" };
  }
  // Kode pendek tidak membawa slot; kode dari slot lain atau rapat lain tidak akan cocok.
  if (!samaKonstan(kode, kodePendek(secret, rapatIdDiharapkan, slotSekarang))) return { valid: false, alasan: "kedaluwarsa" };
  return { valid: true, rapatId: rapatIdDiharapkan, berlakuSampai };
}

/** Terlambat jika dan hanya jika presensi lebih dari 15 menit setelah waktu mulai (Req 6.2, 6.3). */
export function tentukanStatus(waktuPresensi: Date, waktuMulai: Date): "Hadir" | "Terlambat" {
  return waktuPresensi.getTime() - waktuMulai.getTime() > BATAS_TERLAMBAT_MS ? "Terlambat" : "Hadir";
}

export interface CatatanPresensi {
  rapatId: string;
  anggotaId: string;
  status: StatusPresensi;
  waktuPresensi: Date | null;
}

export interface InputPresensi {
  rapatId: string;
  anggotaId: string;
  waktuPresensi: Date;
  waktuMulai: Date;
}

export type HasilTerapkanPresensi = {
  catatan: CatatanPresensi[];
  hasil: "dicatat" | "diperbarui" | "sudah_tercatat";
  /** Catatan presensi anggota ini pada Rapat setelah diterapkan. */
  terkini: CatatanPresensi;
};

/**
 * Terapkan presensi valid (kode sudah divalidasi). Idempoten (Req 6.5): bila sudah Hadir/Terlambat,
 * catatan pertama dipertahankan tanpa catatan baru. Catatan Izin/Sakit/Alpa diganti status kehadiran
 * karena anggota terbukti hadir (sesi yang ditutup sudah tidak menerima kode yang berlaku).
 */
export function terapkanPresensi(catatan: readonly CatatanPresensi[], input: InputPresensi): HasilTerapkanPresensi {
  const idx = catatan.findIndex((c) => c.rapatId === input.rapatId && c.anggotaId === input.anggotaId);
  const lama = idx >= 0 ? catatan[idx]! : undefined;
  if (lama && (lama.status === "Hadir" || lama.status === "Terlambat")) {
    return { catatan: [...catatan], hasil: "sudah_tercatat", terkini: lama };
  }
  const baru: CatatanPresensi = {
    rapatId: input.rapatId,
    anggotaId: input.anggotaId,
    status: tentukanStatus(input.waktuPresensi, input.waktuMulai),
    waktuPresensi: input.waktuPresensi,
  };
  if (lama) {
    const salinan = [...catatan];
    salinan[idx] = baru;
    return { catatan: salinan, hasil: "diperbarui", terkini: baru };
  }
  return { catatan: [...catatan, baru], hasil: "dicatat", terkini: baru };
}

export interface HasilTutupSesi {
  /** Catatan Rapat lain (tidak disentuh) ditambah tepat satu catatan per Peserta_Wajib Rapat ini. */
  catatan: CatatanPresensi[];
  /** Anggota yang baru diberi status Alpa. */
  alpa: string[];
  /** Catatan Rapat ini milik non-Peserta_Wajib; dipisahkan agar invarian Req 8.3 terjaga. */
  diluarPeserta: CatatanPresensi[];
}

/**
 * Tutup sesi presensi (Req 6.7, 8.3): setiap Peserta_Wajib tanpa status menjadi Alpa sehingga
 * jumlah Status_Presensi Rapat = jumlah Peserta_Wajib unik.
 */
export function tutupSesi(rapatId: string, pesertaWajib: readonly string[], catatan: readonly CatatanPresensi[]): HasilTutupSesi {
  const peserta = [...new Set(pesertaWajib)];
  const wajib = new Set(peserta);
  const lain: CatatanPresensi[] = [];
  const diluarPeserta: CatatanPresensi[] = [];
  const perAnggota = new Map<string, CatatanPresensi>();
  for (const c of catatan) {
    if (c.rapatId !== rapatId) lain.push(c);
    else if (!wajib.has(c.anggotaId)) diluarPeserta.push(c);
    else if (!perAnggota.has(c.anggotaId)) perAnggota.set(c.anggotaId, c); // catatan pertama menang
  }
  const alpa: string[] = [];
  const rapatIni = peserta.map((anggotaId) => {
    const ada = perAnggota.get(anggotaId);
    if (ada) return ada;
    alpa.push(anggotaId);
    return { rapatId, anggotaId, status: "Alpa" as const, waktuPresensi: null };
  });
  return { catatan: [...lain, ...rapatIni], alpa, diluarPeserta };
}

export interface RekapKuorum {
  pesertaWajib: number;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  alpa: number;
  belumPresensi: number;
  /** Hadir + Terlambat > 50% Peserta_Wajib (Req 8.2; glosarium: 50% + 1). */
  kuorumTercapai: boolean;
}

/** Rekap status dan kuorum satu Rapat (Req 8.1, 8.2). Hanya Peserta_Wajib yang dihitung. */
export function hitungKuorum(rapatId: string, pesertaWajib: readonly string[], catatan: readonly CatatanPresensi[]): RekapKuorum {
  const peserta = new Set(pesertaWajib);
  const status = new Map<string, StatusPresensi>();
  for (const c of catatan) {
    if (c.rapatId === rapatId && peserta.has(c.anggotaId) && !status.has(c.anggotaId)) status.set(c.anggotaId, c.status);
  }
  const hitung = (s: StatusPresensi) => [...status.values()].filter((v) => v === s).length;
  const hadir = hitung("Hadir");
  const terlambat = hitung("Terlambat");
  return {
    pesertaWajib: peserta.size,
    hadir,
    terlambat,
    izin: hitung("Izin"),
    sakit: hitung("Sakit"),
    alpa: hitung("Alpa"),
    belumPresensi: peserta.size - status.size,
    kuorumTercapai: peserta.size > 0 && 2 * (hadir + terlambat) > peserta.size,
  };
}
