/**
 * Membuat ikon PWA dan favicon dari lambang racana (public/brand/lambang-pramuka-ipb.png).
 * Jalankan ulang bila lambang berganti: `node scripts/buat-ikon-pwa.mjs`.
 *
 * Hasil:
 *  - public/icons/icon-192.png, icon-512.png   (purpose "any", latar transparan)
 *  - public/icons/maskable-512.png             (purpose "maskable", lambang di zona aman 80%)
 *  - public/icons/pintas-{presensi,tugas,berita}.png (ikon pintasan aplikasi 96 px)
 *  - app/apple-icon.png (180 px, latar penuh: iOS tidak mendukung transparansi)
 *  - app/favicon.ico (16, 32, 48 px)
 * Warna latar diambil dari lib/design/tokens.ts (anggrek-800, kencana-300).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CalendarCheck, ListChecks, Newspaper } from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";

const akar = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LAMBANG = path.join(akar, "public/brand/lambang-pramuka-ipb.png");

// Cermin lib/design/tokens.ts (racanaPalette); skrip Node tidak memuat TypeScript.
const ANGGREK_800 = "#6A2D51";
const KENCANA_300 = "#FBD871";

async function lambangUkuran(sisi) {
  return sharp(LAMBANG).resize(sisi, sisi, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
}

/** Lambang di tengah kanvas `ukuran` dengan skala `porsi` (0-1) di atas latar. */
async function komposisi(ukuran, porsi, latar) {
  const sisi = Math.round(ukuran * porsi);
  const isi = await lambangUkuran(sisi);
  return sharp({ create: { width: ukuran, height: ukuran, channels: 4, background: latar } })
    .composite([{ input: isi, gravity: "center" }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

const TRANSPARAN = { r: 0, g: 0, b: 0, alpha: 0 };

async function ikonPintas(Ikon) {
  const glyph = renderToStaticMarkup(createElement(Ikon, { size: 56, color: KENCANA_300, strokeWidth: 2 }));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
    <rect width="96" height="96" rx="22" fill="${ANGGREK_800}"/>
    <g transform="translate(20 20)">${glyph.replace("<svg", '<svg x="0" y="0"')}</g>
  </svg>`;
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}

/** Berkas ICO berisi PNG (didukung peramban modern dan Windows Vista+). */
function ico(daftarPng) {
  const kepala = Buffer.alloc(6);
  kepala.writeUInt16LE(0, 0);
  kepala.writeUInt16LE(1, 2);
  kepala.writeUInt16LE(daftarPng.length, 4);
  const entri = [];
  let offset = 6 + 16 * daftarPng.length;
  for (const { sisi, data } of daftarPng) {
    const e = Buffer.alloc(16);
    e.writeUInt8(sisi >= 256 ? 0 : sisi, 0);
    e.writeUInt8(sisi >= 256 ? 0 : sisi, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    entri.push(e);
  }
  return Buffer.concat([kepala, ...entri, ...daftarPng.map((d) => d.data)]);
}

async function main() {
  await readFile(LAMBANG);
  const ikon = path.join(akar, "public/icons");
  await mkdir(ikon, { recursive: true });

  const tulis = async (rel, data) => {
    await writeFile(path.join(akar, rel), data);
    const m = await sharp(data).metadata().catch(() => null);
    console.log(`${rel} ${m ? `${m.width}x${m.height}` : ""} ${data.length} B`);
  };

  await tulis("public/icons/icon-192.png", await komposisi(192, 0.92, TRANSPARAN));
  await tulis("public/icons/icon-512.png", await komposisi(512, 0.92, TRANSPARAN));
  // Zona aman maskable: lingkaran berdiameter 80% kanvas. Lambang berbentuk roda gigi bulat, 66% cukup longgar.
  await tulis("public/icons/maskable-512.png", await komposisi(512, 0.66, ANGGREK_800));
  await tulis("app/apple-icon.png", await komposisi(180, 0.78, ANGGREK_800));
  await tulis("public/icons/pintas-presensi.png", await ikonPintas(CalendarCheck));
  await tulis("public/icons/pintas-tugas.png", await ikonPintas(ListChecks));
  await tulis("public/icons/pintas-berita.png", await ikonPintas(Newspaper));

  const kecil = await Promise.all([16, 32, 48].map(async (sisi) => ({ sisi, data: await komposisi(sisi, 1, TRANSPARAN) })));
  await tulis("app/favicon.ico", ico(kecil));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
