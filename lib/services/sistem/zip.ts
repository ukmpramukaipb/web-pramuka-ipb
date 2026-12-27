/**
 * Penulis dan pembaca ZIP minimal (format PKZIP 2.0, kompresi deflate, nama berkas UTF-8) untuk
 * berkas cadangan. Tanpa dependensi tambahan; cukup untuk puluhan ribu baris CSV/JSON.
 * Pembaca hanya untuk berkas buatan `buatZip` (dipakai pengujian dan pemeriksaan isi).
 */
import { deflateRawSync, inflateRawSync } from "node:zlib";

export interface EntriZip {
  nama: string;
  isi: string | Uint8Array;
}

const TABEL_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = TABEL_CRC[(c ^ data[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function waktuDos(d: Date): { waktu: number; tanggal: number } {
  const tahun = Math.max(d.getFullYear(), 1980);
  return {
    waktu: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    tanggal: ((tahun - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

const enc = new TextEncoder();

/** Susun arsip ZIP dari daftar berkas. Nama memakai `/` sebagai pemisah folder. */
export function buatZip(entri: readonly EntriZip[], waktu = new Date()): Uint8Array {
  const { waktu: jam, tanggal } = waktuDos(waktu);
  const lokal: Buffer[] = [];
  const pusat: Buffer[] = [];
  let offset = 0;
  for (const e of entri) {
    const nama = Buffer.from(enc.encode(e.nama.replace(/\\/g, "/")));
    const data = typeof e.isi === "string" ? enc.encode(e.isi) : e.isi;
    const crc = crc32(data);
    const padat = deflateRawSync(data, { level: 6 });
    const pakaiDeflate = padat.length < data.length;
    const simpan = pakaiDeflate ? padat : Buffer.from(data);
    const metode = pakaiDeflate ? 8 : 0;

    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(20, 4); // versi minimum
    h.writeUInt16LE(0x0800, 6); // bit 11: nama UTF-8
    h.writeUInt16LE(metode, 8);
    h.writeUInt16LE(jam, 10);
    h.writeUInt16LE(tanggal, 12);
    h.writeUInt32LE(crc, 14);
    h.writeUInt32LE(simpan.length, 18);
    h.writeUInt32LE(data.length, 22);
    h.writeUInt16LE(nama.length, 26);
    h.writeUInt16LE(0, 28);
    lokal.push(h, nama, simpan);

    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(metode, 10);
    c.writeUInt16LE(jam, 12);
    c.writeUInt16LE(tanggal, 14);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(simpan.length, 20);
    c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(nama.length, 28);
    c.writeUInt16LE(0, 30); // extra
    c.writeUInt16LE(0, 32); // komentar
    c.writeUInt16LE(0, 34); // disk
    c.writeUInt16LE(0, 36); // atribut internal
    c.writeUInt32LE(0, 38); // atribut eksternal
    c.writeUInt32LE(offset, 42);
    pusat.push(c, nama);

    offset += h.length + nama.length + simpan.length;
  }
  const ukuranPusat = pusat.reduce((n, b) => n + b.length, 0);
  const akhir = Buffer.alloc(22);
  akhir.writeUInt32LE(0x06054b50, 0);
  akhir.writeUInt16LE(entri.length, 8);
  akhir.writeUInt16LE(entri.length, 10);
  akhir.writeUInt32LE(ukuranPusat, 12);
  akhir.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...lokal, ...pusat, akhir]));
}

/** Baca arsip buatan `buatZip`: nama berkas → isi. Melempar bila CRC tidak cocok. */
export function bacaZip(zip: Uint8Array): Map<string, Uint8Array> {
  const b = Buffer.from(zip.buffer, zip.byteOffset, zip.byteLength);
  let akhir = b.length - 22;
  while (akhir >= 0 && b.readUInt32LE(akhir) !== 0x06054b50) akhir--;
  if (akhir < 0) throw new Error("Bukan berkas ZIP");
  const jumlah = b.readUInt16LE(akhir + 10);
  let p = b.readUInt32LE(akhir + 16);
  const out = new Map<string, Uint8Array>();
  for (let i = 0; i < jumlah; i++) {
    if (b.readUInt32LE(p) !== 0x02014b50) throw new Error("Direktori pusat ZIP rusak");
    const metode = b.readUInt16LE(p + 10);
    const crc = b.readUInt32LE(p + 16);
    const ukuranPadat = b.readUInt32LE(p + 20);
    const panjangNama = b.readUInt16LE(p + 28);
    const panjangExtra = b.readUInt16LE(p + 30);
    const panjangKomentar = b.readUInt16LE(p + 32);
    const offsetLokal = b.readUInt32LE(p + 42);
    const nama = b.subarray(p + 46, p + 46 + panjangNama).toString("utf8");
    const awalData = offsetLokal + 30 + b.readUInt16LE(offsetLokal + 26) + b.readUInt16LE(offsetLokal + 28);
    const mentah = b.subarray(awalData, awalData + ukuranPadat);
    const data = metode === 8 ? inflateRawSync(mentah) : Buffer.from(mentah);
    if (crc32(data) !== crc) throw new Error(`CRC tidak cocok: ${nama}`);
    out.set(nama, new Uint8Array(data));
    p += 46 + panjangNama + panjangExtra + panjangKomentar;
  }
  return out;
}
