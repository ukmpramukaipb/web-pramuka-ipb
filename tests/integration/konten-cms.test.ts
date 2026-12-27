/**
 * Integrasi CMS berita/galeri (mode demo): isi HTML disaring sebelum disimpan, penjadwalan disembunyikan dari publik,
 * slug terkunci dan alamat lama dialihkan, siklus foto (unggah → simpan → buang → berkas terhapus), Admin_Sistem
 * boleh mengelola, rujukan foto asing ditolak, dan suntingan bersamaan terdeteksi.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import { ForbiddenError } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { resetDemoStore } from "@/lib/services/demo/store";
import { desainRepo } from "@/lib/services/desain/repo";
import { AksiDitolakError } from "@/lib/services/errors";
import {
  bukaGambarKonten,
  bukaKontenEditor,
  cariSlugBaru,
  daftarKonten,
  getBeritaBySlug,
  getBeritaTerbit,
  getGaleri,
  getHalamanBerita,
  hapusKonten,
  simpanKonten,
  ubahTerbitKonten,
  unggahGambarKonten,
} from "@/lib/services/konten";
import { dateKeWaktuWib } from "@/lib/services/konten/aturan";

const sesi = (email: string): SessionUser => demoSessionUser(findDemoUserByEmail(email)!);
const staf = sesi("huminfo@demo.racana-ipb.id");
const admin = sesi("admin@demo.racana-ipb.id");
const anggota = sesi("anggota@demo.racana-ipb.id");

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);
const file = (bytes: Uint8Array, nama: string, type: string) => new File([new Uint8Array(bytes)], nama, { type });

async function unggah(user: SessionUser, kontenId: string, nama = "IMG_0001.jpg") {
  return unggahGambarKonten(user, { kontenId, nama, lebar: "1920", tinggi: "1440" }, file(WEBP, "foto.webp", "image/webp"), file(WEBP, "foto-kecil.webp", "image/webp"));
}

const jamWib = (jamDariSekarang: number) => dateKeWaktuWib(new Date(Date.now() + jamDariSekarang * 3_600_000));
const staf_ = async () => true;
const publik_ = async () => false;

beforeEach(() => resetDemoStore());

describe("isi berita", () => {
  it("HTML dari editor disaring sebelum disimpan dan saat dirender; paragraf tetap terpisah", async () => {
    const r = await simpanKonten(staf, {
      jenis: "berita",
      judul: "Kemah Bakti Konservasi",
      formatIsi: "html",
      isi: '<p>Hari <strong>pertama</strong> <script>alert(1)</script>menanam pohon.</p><ul><li><p>Cibodas</p></li><li><p>Gede</p></li></ul><p><a href="javascript:alert(1)">klik</a></p>',
      terbit: "on",
    });
    const simpan = (await desainRepo().getKonten(r.id))!;
    expect(simpan.formatIsi).toBe("html");
    expect(simpan.isi).not.toContain("script");
    expect(simpan.isi).not.toContain("javascript:");
    const b = (await getBeritaBySlug(r.slug))!;
    expect(b.isiHtml).toBe("<p>Hari <strong>pertama</strong> menanam pohon.</p><ul><li><p>Cibodas</p></li><li><p>Gede</p></li></ul><p>klik</p>");
    expect(b.ringkasan).toBe("Hari pertama menanam pohon. Cibodas Gede klik");
  });

  it("isi lama berupa teks polos dengan \\r\\n tetap tampil sebagai beberapa paragraf", async () => {
    const r = await simpanKonten(staf, { jenis: "berita", judul: "Berita Teks Lama", isi: "Paragraf satu.\r\n\r\nParagraf dua.\r\n\r\nParagraf tiga.", terbit: "on" });
    const b = (await getBeritaBySlug(r.slug))!;
    expect(b.isiHtml).toBe("<p>Paragraf satu.</p><p>Paragraf dua.</p><p>Paragraf tiga.</p>");
    // Dibuka di editor sebagai HTML agar format bisa ditambahkan.
    expect((await bukaKontenEditor(staf, r.id)).isi).toBe("<p>Paragraf satu.</p><p>Paragraf dua.</p><p>Paragraf tiga.</p>");
  });

  it("isi yang hanya berisi tag kosong ditolak", async () => {
    await expect(simpanKonten(staf, { jenis: "berita", judul: "Kosong", formatIsi: "html", isi: "<p></p><p><br></p><p>&nbsp;</p>" })).rejects.toMatchObject({ fieldErrors: { isi: expect.any(String) } });
  });
});

describe("penjadwalan dan tanggal terbit", () => {
  it("berita bertanggal mendatang tersembunyi sampai waktunya, lalu tampil", async () => {
    const sebelum = (await getBeritaTerbit()).length;
    const r = await simpanKonten(staf, { jenis: "berita", judul: "Pengumuman Pelantikan", isi: "Pelantikan Pandega diumumkan besok.", terbit: "on", terbitPada: jamWib(48) });
    expect(r.status).toBe("terjadwal");
    expect(await getBeritaBySlug(r.slug)).toBeNull();
    expect(await getBeritaTerbit()).toHaveLength(sebelum);
    expect((await getHalamanBerita(1)).total).toBe(sebelum);
    const nanti = new Date(Date.now() + 49 * 3_600_000);
    expect((await getBeritaBySlug(r.slug, nanti))?.judul).toBe("Pengumuman Pelantikan");
    expect((await getBeritaTerbit({}, nanti))[0]!.slug).toBe(r.slug);
    // Daftar CMS memperlihatkan status yang jelas.
    expect((await daftarKonten(staf)).berita.find((k) => k.id === r.id)?.status).toBe("terjadwal");
  });

  it("laporan kegiatan pekan lalu bisa diberi tanggal lampau dan langsung tampil dengan tanggal itu", async () => {
    const tanggal = jamWib(-24 * 7);
    const r = await simpanKonten(staf, { jenis: "berita", judul: "Laporan Latihan Gabungan", isi: "Latihan gabungan berlangsung lancar.", terbit: "on", terbitPada: tanggal });
    expect(r.status).toBe("terbit");
    const b = (await getBeritaBySlug(r.slug))!;
    expect(dateKeWaktuWib(new Date(b.terbitPada))).toBe(tanggal);
  });

  it("galeri terjadwal juga disembunyikan dari halaman Galeri", async () => {
    const g = await simpanKonten(staf, { jenis: "galeri", judul: "Album Terjadwal", terbit: "on", terbitPada: jamWib(5) }, [file(JPG, "a.jpg", "image/jpeg")]);
    expect((await getGaleri()).some((x) => x.id === g.id)).toBe(false);
    expect((await getGaleri({}, new Date(Date.now() + 6 * 3_600_000))).some((x) => x.id === g.id)).toBe(true);
  });

  it("menyimpan perubahan berita yang sudah tampil tidak mengubah tanggalnya", async () => {
    const r = await simpanKonten(staf, { jenis: "berita", judul: "Berita Tetap Tanggal", isi: "Isi awal berita ini.", terbit: "on", terbitPada: jamWib(-30) });
    const awal = (await getBeritaBySlug(r.slug))!.terbitPada;
    await simpanKonten(staf, { id: r.id, jenis: "berita", judul: "Berita Tetap Tanggal", isi: "Isi yang sudah diperbaiki.", terbit: "on", versi: r.versi });
    expect((await getBeritaBySlug(r.slug))!.terbitPada).toBe(awal);
  });
});

describe("slug terkunci dan pengalihan", () => {
  it("draf mengikuti judul; setelah terbit slug terkunci; diubah manual → alamat lama dialihkan", async () => {
    const d = await simpanKonten(staf, { jenis: "berita", judul: "Judul Sementara", isi: "Isi draf berita uji slug." });
    expect(d.slug).toBe("judul-sementara");
    const d2 = await simpanKonten(staf, { id: d.id, jenis: "berita", judul: "Judul Final Kegiatan", isi: "Isi draf berita uji slug.", versi: d.versi });
    expect(d2.slug).toBe("judul-final-kegiatan");
    expect(d2.slugLama).toEqual([]);

    const t = await simpanKonten(staf, { id: d.id, jenis: "berita", judul: "Judul Final Kegiatan", isi: "Isi draf berita uji slug.", terbit: "on", versi: d2.versi });
    expect(t.slugTerkunci).toBe(true);
    const t2 = await simpanKonten(staf, { id: d.id, jenis: "berita", judul: "Judul Diganti Setelah Terbit", isi: "Isi draf berita uji slug.", terbit: "on", versi: t.versi });
    expect(t2.slug).toBe("judul-final-kegiatan");

    const m = await simpanKonten(staf, { id: d.id, jenis: "berita", judul: "Judul Diganti Setelah Terbit", slug: "alamat-baru-kegiatan", isi: "Isi draf berita uji slug.", terbit: "on", versi: t2.versi });
    expect(m.slug).toBe("alamat-baru-kegiatan");
    expect(m.dialihkan).toBe(true);
    expect(await getBeritaBySlug("judul-final-kegiatan")).toBeNull();
    expect(await cariSlugBaru("judul-final-kegiatan")).toBe("alamat-baru-kegiatan");

    // Alamat lama tidak boleh dipakai berita lain.
    await expect(simpanKonten(staf, { jenis: "berita", judul: "Lain", slug: "judul-final-kegiatan", isi: "Isi berita lain yang bentrok." })).rejects.toMatchObject({ field: "slug" });
    // Slug otomatis berita lain dengan judul yang sama mendapat akhiran.
    const lain = await simpanKonten(staf, { jenis: "berita", judul: "Judul Final Kegiatan", isi: "Isi berita kembar." });
    expect(lain.slug).toBe("judul-final-kegiatan-2");
  });

  it("berita yang ditarik tidak lagi dialihkan", async () => {
    const r = await simpanKonten(staf, { jenis: "berita", judul: "Akan Ditarik", isi: "Isi berita yang akan ditarik.", terbit: "on" });
    const m = await simpanKonten(staf, { id: r.id, jenis: "berita", judul: "Akan Ditarik", slug: "akan-ditarik-baru", isi: "Isi berita yang akan ditarik.", terbit: "on", versi: r.versi });
    expect(await cariSlugBaru("akan-ditarik")).toBe("akan-ditarik-baru");
    await ubahTerbitKonten(staf, { id: m.id });
    expect(await cariSlugBaru("akan-ditarik")).toBeNull();
  });
});

describe("foto", () => {
  it("unggah satu per satu, simpan berurutan dengan keterangan, buang → berkas ikut terhapus", async () => {
    const kontenId = crypto.randomUUID();
    const a = await unggah(staf, kontenId, "IMG_A.HEIC");
    const b = await unggah(staf, kontenId, "IMG_B.jpg");
    // Belum tersimpan: hanya pengurus yang bisa membuka.
    expect(await bukaGambarKonten(kontenId, a.id, { kecil: true, ekstensi: "webp", staf: publik_ })).toBeNull();
    expect((await bukaGambarKonten(kontenId, a.id, { kecil: true, ekstensi: "webp", staf: staf_ }))?.publik).toBe(false);

    const media = JSON.stringify([
      { ...b, keterangan: "Sampul: upacara pembukaan" },
      { ...a, keterangan: "" },
    ]);
    const r = await simpanKonten(staf, { id: kontenId, jenis: "berita", judul: "Berita Berfoto", formatIsi: "html", isi: "<p>Isi berita dengan dua foto.</p>", media, terbit: "on" });
    const pub = (await getBeritaBySlug(r.slug))!;
    expect(pub.gambar).toHaveLength(2);
    expect(pub.gambar[0]).toMatchObject({ keterangan: "Sampul: upacara pembukaan", alt: "Sampul: upacara pembukaan", lebar: 1920, tinggi: 1440 });
    expect(pub.gambar[1]!.alt).toBe("Berita Berfoto, foto ke-2");
    expect(pub.gambarUrl).toBe(`/api/konten/gambar/${kontenId}/${b.id}`);
    expect(pub.gambarKecilUrl).toBe(`/api/konten/gambar/${kontenId}/${b.id}-kecil`);
    expect(a.url).toBe(`/api/konten/gambar/${kontenId}/${a.id}.webp`);
    expect(a.urlKecil).toBe(`/api/konten/gambar/${kontenId}/${a.id}-kecil.webp`);
    // Konten terbit: foto boleh di-cache publik.
    expect((await bukaGambarKonten(kontenId, b.id, { kecil: false, staf: publik_ }))?.publik).toBe(true);

    // Buang foto A dari konten → berkasnya terhapus dari penyimpanan.
    const k = (await desainRepo().getKonten(kontenId))!;
    await simpanKonten(staf, { id: kontenId, jenis: "berita", judul: "Berita Berfoto", formatIsi: "html", isi: "<p>Isi berita dengan satu foto.</p>", media: JSON.stringify([b]), terbit: "on", versi: k.diperbaruiPada.toISOString() });
    expect(await bukaGambarKonten(kontenId, a.id, { kecil: false, ekstensi: "webp", staf: staf_ })).toBeNull();
    expect((await getBeritaBySlug(r.slug))!.gambar).toHaveLength(1);

    // Hapus konten → foto tersisa ikut terhapus.
    await hapusKonten(staf, { id: kontenId });
    expect(await bukaGambarKonten(kontenId, b.id, { kecil: false, ekstensi: "webp", staf: staf_ })).toBeNull();
  });

  it("menolak rujukan foto milik konten lain atau path sembarang di bucket", async () => {
    const lain = crypto.randomUUID();
    const f = await unggah(staf, lain);
    const kontenId = crypto.randomUUID();
    await expect(simpanKonten(staf, { id: kontenId, jenis: "galeri", judul: "Album Curang", media: JSON.stringify([f]) })).rejects.toBeInstanceOf(AksiDitolakError);
    const palsu = { ...f, id: f.id, path: "desain/HMI-2026-0001/final.png" };
    await expect(simpanKonten(staf, { id: kontenId, jenis: "galeri", judul: "Album Curang", media: JSON.stringify([palsu]) })).rejects.toMatchObject({ field: "media" });
  });

  it("unggahan hanya menerima foto JPG/PNG/WebP yang sudah dikecilkan", async () => {
    const kontenId = crypto.randomUUID();
    const svg = file(new TextEncoder().encode("<svg onload=alert(1)></svg>"), "x.webp", "image/webp");
    await expect(unggahGambarKonten(staf, { kontenId, nama: "x", lebar: "10", tinggi: "10" }, svg, null)).rejects.toBeInstanceOf(AksiDitolakError);
    const besar = file(new Uint8Array(4 * 1024 * 1024).fill(0xff), "besar.jpg", "image/jpeg");
    await expect(unggahGambarKonten(staf, { kontenId, nama: "x", lebar: "10", tinggi: "10" }, besar, null)).rejects.toMatchObject({ message: expect.stringContaining("terlalu besar") });
    await expect(unggah(anggota, kontenId)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("hak akses dan suntingan bersamaan", () => {
  it("Admin_Sistem boleh mengelola konten; Anggota tidak", async () => {
    const r = await simpanKonten(admin, { jenis: "berita", judul: "Berita dari Admin", isi: "Admin menerbitkan pengumuman." , terbit: "on" });
    expect((await getBeritaBySlug(r.slug))?.judul).toBe("Berita dari Admin");
    await expect(daftarKonten(anggota)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("menolak simpanan berdasarkan versi lama agar perubahan pengurus lain tidak tertimpa", async () => {
    const t0 = Date.now();
    const r = await simpanKonten(staf, { jenis: "berita", judul: "Disunting Berdua", isi: "Versi pertama berita." }, [], new Date(t0));
    await simpanKonten(staf, { id: r.id, jenis: "berita", judul: "Disunting Berdua", isi: "Versi kedua dari pengurus A.", versi: r.versi }, [], new Date(t0 + 1000));
    await expect(simpanKonten(admin, { id: r.id, jenis: "berita", judul: "Disunting Berdua", isi: "Versi pengurus B.", versi: r.versi }, [], new Date(t0 + 2000))).rejects.toBeInstanceOf(AksiDitolakError);
  });
});
