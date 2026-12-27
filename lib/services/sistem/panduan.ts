/**
 * Pengurai Markdown sederhana (PURE) untuk menampilkan docs/PANDUAN-PENGELOLA.md di dalam aplikasi:
 * judul (#), paragraf, daftar (- dan 1.), tabel, blok kode, kutipan (>), garis (---), serta inline
 * **tebal**, `kode`, dan [tautan](url). Hasilnya struktur data, bukan HTML, sehingga dirender
 * dengan React tanpa `dangerouslySetInnerHTML`.
 */

export type Inline = { t: "teks"; v: string } | { t: "tebal"; v: Inline[] } | { t: "kode"; v: string } | { t: "tautan"; href: string; v: Inline[] };

export type Blok =
  | { t: "judul"; level: 1 | 2 | 3 | 4; id: string; isi: Inline[]; teks: string }
  | { t: "paragraf"; isi: Inline[] }
  | { t: "daftar"; urut: boolean; mulai: number; butir: Inline[][] }
  | { t: "tabel"; kepala: Inline[][]; baris: Inline[][][] }
  | { t: "kode"; v: string }
  | { t: "kutipan"; isi: Blok[] }
  | { t: "garis" };

/** Slug judul gaya GitHub agar jangkar sama di GitHub dan di aplikasi. */
export function slugJudul(teks: string): string {
  return teks
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s/g, "-");
}

function polos(isi: readonly Inline[]): string {
  return isi.map((x) => (x.t === "teks" || x.t === "kode" ? x.v : polos(x.v))).join("");
}

export function uraiInline(s: string): Inline[] {
  const out: Inline[] = [];
  let teks = "";
  const dorong = () => {
    if (teks) out.push({ t: "teks", v: teks });
    teks = "";
  };
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (c === "`") {
      const akhir = s.indexOf("`", i + 1);
      if (akhir > i) {
        dorong();
        out.push({ t: "kode", v: s.slice(i + 1, akhir) });
        i = akhir + 1;
        continue;
      }
    }
    if (c === "*" && s[i + 1] === "*") {
      const akhir = s.indexOf("**", i + 2);
      if (akhir > i + 1) {
        dorong();
        out.push({ t: "tebal", v: uraiInline(s.slice(i + 2, akhir)) });
        i = akhir + 2;
        continue;
      }
    }
    if (c === "[") {
      const m = /^\[([^\]]+)\]\(([^)\s]+)\)/.exec(s.slice(i));
      if (m) {
        dorong();
        out.push({ t: "tautan", href: m[2]!, v: uraiInline(m[1]!) });
        i += m[0].length;
        continue;
      }
    }
    teks += c;
    i++;
  }
  dorong();
  return out;
}

const selTabel = (baris: string) =>
  baris
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((x) => uraiInline(x.trim()));

export function uraiMarkdown(md: string): Blok[] {
  const baris = md.replace(/\r\n?/g, "\n").split("\n");
  const blok: Blok[] = [];
  const idDipakai = new Map<string, number>();
  let i = 0;
  while (i < baris.length) {
    const b = baris[i]!;
    if (!b.trim()) {
      i++;
      continue;
    }
    if (b.startsWith("```")) {
      const isi: string[] = [];
      i++;
      while (i < baris.length && !baris[i]!.startsWith("```")) isi.push(baris[i++]!);
      i++;
      blok.push({ t: "kode", v: isi.join("\n") });
      continue;
    }
    const judul = /^(#{1,4})\s+(.*)$/.exec(b);
    if (judul) {
      const isi = uraiInline(judul[2]!.trim());
      const teks = polos(isi);
      let id = slugJudul(teks);
      const n = idDipakai.get(id) ?? 0;
      idDipakai.set(id, n + 1);
      if (n > 0) id = `${id}-${n}`;
      blok.push({ t: "judul", level: judul[1]!.length as 1 | 2 | 3 | 4, id, isi, teks });
      i++;
      continue;
    }
    if (/^-{3,}\s*$/.test(b)) {
      blok.push({ t: "garis" });
      i++;
      continue;
    }
    if (b.trimStart().startsWith("|") && i + 1 < baris.length && /^\s*\|?\s*:?-{2,}/.test(baris[i + 1]!)) {
      const kepala = selTabel(b);
      i += 2;
      const isi: Inline[][][] = [];
      while (i < baris.length && baris[i]!.trimStart().startsWith("|")) isi.push(selTabel(baris[i++]!));
      blok.push({ t: "tabel", kepala, baris: isi });
      continue;
    }
    if (b.startsWith(">")) {
      const isi: string[] = [];
      while (i < baris.length && baris[i]!.startsWith(">")) isi.push(baris[i++]!.replace(/^>\s?/, ""));
      blok.push({ t: "kutipan", isi: uraiMarkdown(isi.join("\n")) });
      continue;
    }
    const butirPola = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
    const awal = butirPola.exec(b);
    if (awal) {
      const urut = /\d/.test(awal[2]!);
      const butir: string[] = [];
      while (i < baris.length) {
        const m = butirPola.exec(baris[i]!);
        if (m && /\d/.test(m[2]!) === urut) {
          butir.push(m[3]!);
          i++;
        } else if (baris[i]!.trim() && /^\s{2,}/.test(baris[i]!) && butir.length) {
          butir[butir.length - 1] += ` ${baris[i]!.trim()}`;
          i++;
        } else break;
      }
      blok.push({ t: "daftar", urut, mulai: urut ? Number.parseInt(awal[2]!, 10) : 1, butir: butir.map(uraiInline) });
      continue;
    }
    const isi: string[] = [];
    while (i < baris.length && baris[i]!.trim() && !/^(#{1,4}\s|```|>|\s*([-*]|\d+\.)\s|\s*\|)/.test(baris[i]!)) isi.push(baris[i++]!.trim());
    if (isi.length === 0) {
      // Baris yang tidak cocok pola mana pun: jadikan paragraf agar tidak macet.
      isi.push(b.trim());
      i++;
    }
    blok.push({ t: "paragraf", isi: uraiInline(isi.join(" ")) });
  }
  return blok;
}

/** Daftar isi dari judul level 2. */
export function daftarIsi(blok: readonly Blok[]): { id: string; teks: string }[] {
  return blok.filter((b): b is Extract<Blok, { t: "judul" }> => b.t === "judul" && b.level === 2).map((b) => ({ id: b.id, teks: b.teks }));
}
