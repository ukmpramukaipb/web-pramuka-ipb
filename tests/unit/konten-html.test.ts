/** Penyaring HTML isi berita dan pemecah paragraf teks polos (CMS ramah orang awam). */
import { describe, expect, it } from "vitest";
import { bersihkanHtml, hrefAman, htmlKeTeks, isiKeHtml, paragrafTeks, ringkasTeks, teksKeHtml } from "@/lib/services/konten/html";

describe("bersihkanHtml (allow-list)", () => {
  it("mempertahankan format dari toolbar editor", () => {
    const html = "<h2>Subjudul</h2><p>Ada <strong>tebal</strong> dan <em>miring</em>.</p><ul><li><p>satu</p></li><li><p>dua</p></li></ul><ol><li><p>pertama</p></li></ol><blockquote><p>kutipan</p></blockquote><p>baris<br>baru</p>";
    expect(bersihkanHtml(html)).toBe(html);
  });

  it("menyamakan tag setara: b→strong, i→em, h1→h2, h4→h3", () => {
    expect(bersihkanHtml("<h1>A</h1><h4>B</h4><p><b>c</b><i>d</i></p>")).toBe("<h2>A</h2><h3>B</h3><p><strong>c</strong><em>d</em></p>");
  });

  it("membuang skrip, gaya, iframe, dan isinya", () => {
    const html = '<p>aman</p><script>alert(1)</script><style>p{color:red}</style><iframe src="https://evil.test"></iframe><svg><script>alert(2)</script></svg><noscript><p>x</p></noscript>';
    expect(bersihkanHtml(html)).toBe("<p>aman</p>");
  });

  it("membuang atribut berbahaya dan atribut lain", () => {
    expect(bersihkanHtml('<p onclick="alert(1)" style="color:red" class="x" id="y">teks</p>')).toBe("<p>teks</p>");
    expect(bersihkanHtml('<img src=x onerror="alert(1)"><p>teks</p>')).toBe("<p>teks</p>");
  });

  it("hanya mengizinkan tautan http(s), mailto, tel, dan relatif", () => {
    expect(bersihkanHtml('<p><a href="https://ipb.ac.id" target="_blank" onclick="x()">IPB</a></p>')).toBe('<p><a href="https://ipb.ac.id" rel="noopener noreferrer nofollow">IPB</a></p>');
    expect(bersihkanHtml('<p><a href="/daftar">Daftar</a></p>')).toBe('<p><a href="/daftar">Daftar</a></p>');
    expect(bersihkanHtml('<p><a href="mailto:huminfo@ipb.ac.id">surel</a></p>')).toBe('<p><a href="mailto:huminfo@ipb.ac.id">surel</a></p>');
    for (const jahat of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "java\tscript:alert(1)", " javascript:alert(1)", "javascript&#58;alert(1)", "data:text/html;base64,PHNjcmlwdD4=", "vbscript:msgbox", "//evil.test/x"]) {
      expect(bersihkanHtml(`<p><a href="${jahat}">klik</a></p>`), jahat).toBe("<p>klik</p>");
    }
  });

  it("meng-escape teks dan atribut sehingga tidak bisa keluar dari tag", () => {
    expect(bersihkanHtml("<p>1 &lt; 2 &amp; &quot;x&quot;</p>")).toBe('<p>1 &lt; 2 &amp; "x"</p>');
    expect(bersihkanHtml('<p><a href="https://a.test/?q=&quot;&gt;&lt;script&gt;">x</a></p>')).toBe('<p><a href="https://a.test/?q=&quot;&gt;&lt;script&gt;" rel="noopener noreferrer nofollow">x</a></p>');
    expect(bersihkanHtml("<p>teks <unknown>tetap</unknown> ada</p>")).toBe("<p>teks tetap ada</p>");
  });

  it("menutup tag yang terbuka dan mengabaikan tag tutup liar", () => {
    expect(bersihkanHtml("<p><strong>tebal")).toBe("<p><strong>tebal</strong></p>");
    expect(bersihkanHtml("<p>a</em></strong>b</p>")).toBe("<p>ab</p>");
  });

  it("membuang paragraf kosong dari baris kosong editor", () => {
    expect(bersihkanHtml("<p></p><p>isi</p><p><br></p><p> </p>")).toBe("<p>isi</p>");
  });

  it("tautan bersarang menjadi dua tautan bersebelahan (tidak pernah bersarang)", () => {
    const hasil = bersihkanHtml('<p><a href="https://a.test">x <a href="https://b.test">y</a></a></p>');
    expect(hasil).toBe('<p><a href="https://a.test" rel="noopener noreferrer nofollow">x </a><a href="https://b.test" rel="noopener noreferrer nofollow">y</a></p>');
    expect(hasil).not.toMatch(/<a [^>]*>[^<]*<a /);
  });

  it("idempoten: menyaring hasil saringan tidak mengubah apa pun", () => {
    const sekali = bersihkanHtml('<h1>J</h1><p onclick="x">a <b>b</b> <a href="https://c.test">c</a></p><script>x</script>');
    expect(bersihkanHtml(sekali)).toBe(sekali);
  });

  it("hrefAman menolak tautan protokol-relatif dan kosong", () => {
    expect(hrefAman("//evil.test")).toBeNull();
    expect(hrefAman("")).toBeNull();
    expect(hrefAman("#bagian")).toBe("#bagian");
    expect(hrefAman("tel:+6281234")).toBe("tel:+6281234");
  });
});

describe("paragraf teks polos (\\r\\n dari formulir peramban)", () => {
  it("memecah paragraf yang dipisah baris kosong Windows", () => {
    expect(paragrafTeks("Satu.\r\n\r\nDua.\r\n\r\nTiga.\r\n\r\nEmpat.")).toEqual(["Satu.", "Dua.", "Tiga.", "Empat."]);
  });

  it("mengenali \\n, \\r, dan baris kosong berisi spasi", () => {
    expect(paragrafTeks("A\n\nB\r\rC\n  \nD")).toEqual(["A", "B", "C", "D"]);
  });

  it("baris tunggal tetap dalam paragraf yang sama dan menjadi <br>", () => {
    expect(paragrafTeks("Baris 1\r\nBaris 2")).toEqual(["Baris 1\nBaris 2"]);
    expect(teksKeHtml("Baris 1\r\nBaris 2\r\n\r\nParagraf <dua> & tiga")).toBe("<p>Baris 1<br>Baris 2</p><p>Paragraf &lt;dua&gt; &amp; tiga</p>");
  });

  it("isi lama berformat teks tampil sebagai paragraf yang benar", () => {
    expect(isiKeHtml("Satu.\r\n\r\nDua.", "teks")).toBe("<p>Satu.</p><p>Dua.</p>");
    expect(isiKeHtml('<p>x</p><script>y</script>', "html")).toBe("<p>x</p>");
    expect(isiKeHtml(null, "html")).toBe("");
  });
});

describe("htmlKeTeks dan ringkasan", () => {
  it("menjadikan blok sebagai paragraf teks dan membuang skrip", () => {
    expect(htmlKeTeks("<h2>Judul</h2><p>Satu <strong>dua</strong>.</p><ul><li>a</li><li>b</li></ul><script>x</script>")).toBe("Judul\n\nSatu dua.\n\na\n\nb");
  });

  it("ringkasan dipotong di batas kata", () => {
    const r = ringkasTeks("kata ".repeat(100), 50);
    expect(r.length).toBeLessThanOrEqual(51);
    expect(r.endsWith("…")).toBe(true);
  });
});
