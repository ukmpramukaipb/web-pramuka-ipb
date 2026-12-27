/**
 * Isi berita sebagai HTML yang aman (modul murni; dipakai server sebelum menyimpan dan sebelum merender, serta peramban
 * untuk pratinjau di editor).
 *
 * Penyaring memakai allow-list ketat yang sama dengan tombol editor: paragraf, baris baru, tebal, miring, subjudul
 * (h2/h3), daftar berpoin/bernomor, kutipan, dan tautan http(s)/mailto/tel/relatif. Tag lain dibuang tetapi teksnya
 * dipertahankan; isi `script`, `style`, `iframe`, dan sejenisnya dibuang seluruhnya. Semua atribut dibuang kecuali
 * `href` pada tautan. Keluaran selalu tertutup rapi (tag yang terbuka ditutup di akhir).
 */
import { Parser } from "htmlparser2";
import { paragrafTeks } from "./teks";

const TAG_BOLEH = new Set(["p", "br", "strong", "em", "h2", "h3", "ul", "ol", "li", "blockquote", "a"]);
const ALIAS: Record<string, string> = { b: "strong", i: "em", h1: "h2", h4: "h3", h5: "h3", h6: "h3" };
const TAG_BUANG_ISI = new Set([
  "script",
  "style",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "noscript",
  "noembed",
  "noframes",
  "template",
  "svg",
  "math",
  "textarea",
  "select",
  "option",
  "head",
  "title",
  "xmp",
  "plaintext",
  "canvas",
  "video",
  "audio",
]);
const KEDALAMAN_MAKS = 24;

function escapeTeks(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeAtribut(s: string): string {
  return escapeTeks(s).replace(/"/g, "&quot;");
}

/** Tautan yang diizinkan; null bila skema berbahaya (javascript:, data:, vbscript:, dll.). */
export function hrefAman(href: string | undefined): string | null {
  if (!href) return null;
  // Buang spasi dan karakter kendali yang bisa dipakai menyamarkan skema ("java\tscript:").
  const t = href.replace(/[\u0000-\u0020\u007f-\u009f]/g, "");
  if (!t || t.length > 2000) return null;
  if (t.startsWith("/") && !t.startsWith("//")) return t;
  if (t.startsWith("#")) return t;
  if (/^(https?:\/\/|mailto:|tel:)/i.test(t)) return t;
  return null;
}

const tautanLuar = (href: string) => /^https?:\/\//i.test(href);

/** Saring HTML dari editor (atau tempelan) menjadi HTML aman sesuai allow-list. */
export function bersihkanHtml(html: string): string {
  const keluar: string[] = [];
  /** Tumpukan tag keluaran yang sedang terbuka (nama setelah alias). */
  const terbuka: string[] = [];
  /** Tumpukan tag masukan: nama keluaran bila tag itu dipertahankan, null bila dibuang. */
  const masukan: (string | null)[] = [];
  let buangIsi = 0;

  const parser = new Parser(
    {
      onopentag(nama, atribut) {
        if (buangIsi > 0 || TAG_BUANG_ISI.has(nama)) {
          if (TAG_BUANG_ISI.has(nama)) buangIsi++;
          masukan.push(null);
          return;
        }
        const tag = ALIAS[nama] ?? nama;
        if (!TAG_BOLEH.has(tag) || terbuka.length >= KEDALAMAN_MAKS) {
          masukan.push(null);
          return;
        }
        if (tag === "br") {
          keluar.push("<br>");
          masukan.push(null);
          return;
        }
        if (tag === "a") {
          const href = hrefAman(atribut.href);
          // Tautan di dalam tautan atau tanpa alamat aman: teksnya saja.
          if (!href || terbuka.includes("a")) {
            masukan.push(null);
            return;
          }
          keluar.push(tautanLuar(href) ? `<a href="${escapeAtribut(href)}" rel="noopener noreferrer nofollow">` : `<a href="${escapeAtribut(href)}">`);
        } else {
          keluar.push(`<${tag}>`);
        }
        terbuka.push(tag);
        masukan.push(tag);
      },
      ontext(teks) {
        if (buangIsi > 0) return;
        keluar.push(escapeTeks(teks));
      },
      onclosetag(nama) {
        const tag = masukan.pop();
        if (TAG_BUANG_ISI.has(nama) && buangIsi > 0) {
          buangIsi--;
          return;
        }
        if (!tag) return;
        const i = terbuka.lastIndexOf(tag);
        if (i < 0) return;
        while (terbuka.length > i) keluar.push(`</${terbuka.pop()}>`);
      },
    },
    { decodeEntities: true, lowerCaseTags: true, lowerCaseAttributeNames: true, recognizeSelfClosing: true },
  );
  parser.write(html);
  parser.end();
  while (terbuka.length > 0) keluar.push(`</${terbuka.pop()}>`);
  return rapikan(keluar.join(""));
}

/** Buang paragraf/subjudul/butir kosong yang dihasilkan baris kosong di editor. */
function rapikan(html: string): string {
  let hasil = html;
  for (let i = 0; i < 3; i++) hasil = hasil.replace(/<(p|h2|h3|li|blockquote|strong|em)>(?:\s|&nbsp;|\u00a0|<br>)*<\/\1>/g, "");
  return hasil.replace(/<(ul|ol)>\s*<\/\1>/g, "").trim();
}

export { paragrafTeks };

/** Teks polos (isi berita lama) → HTML: satu paragraf per blok, baris tunggal menjadi `<br>`. */
export function teksKeHtml(teks: string): string {
  return paragrafTeks(teks)
    .map((p) =>
      `<p>${p
        .split("\n")
        .map((baris) => escapeTeks(baris.trim()))
        .join("<br>")}</p>`,
    )
    .join("");
}

const BLOK = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "blockquote", "ul", "ol", "div"]);

/** HTML → teks polos (ringkasan, deskripsi SEO, hitung panjang). Blok dipisah baris kosong. */
export function htmlKeTeks(html: string): string {
  const out: string[] = [];
  let buangIsi = 0;
  const parser = new Parser(
    {
      onopentag(nama) {
        if (TAG_BUANG_ISI.has(nama)) buangIsi++;
        else if (nama === "br") out.push("\n");
        else if (BLOK.has(nama)) out.push("\n\n");
      },
      ontext(teks) {
        if (buangIsi === 0) out.push(teks);
      },
      onclosetag(nama) {
        if (TAG_BUANG_ISI.has(nama)) buangIsi = Math.max(0, buangIsi - 1);
        else if (BLOK.has(nama)) out.push("\n\n");
      },
    },
    { decodeEntities: true, lowerCaseTags: true },
  );
  parser.write(html);
  parser.end();
  return out
    .join("")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Isi tersimpan → HTML siap render (selalu disaring ulang; isi lama dikonversi dari teks polos). */
export function isiKeHtml(isi: string | null | undefined, format: "teks" | "html"): string {
  if (!isi) return "";
  return format === "html" ? bersihkanHtml(isi) : teksKeHtml(isi);
}

/** Ringkasan ±`maks` karakter dipotong di batas kata. */
export function ringkasTeks(teks: string, maks = 180): string {
  const datar = teks.replace(/\s+/g, " ").trim();
  if (datar.length <= maks) return datar;
  const potong = datar.slice(0, maks);
  return `${potong.slice(0, Math.max(potong.lastIndexOf(" "), 40))}…`;
}
