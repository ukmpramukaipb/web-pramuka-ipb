/** Aturan murni Modul_Konten: status dan penjadwalan, kunci slug dan pengalihan, serta ukuran foto. */
import { describe, expect, it } from "vitest";
import { hitungUkuran, kenaliGambar, tampakHeic } from "@/lib/gambar/jenis";
import { dateKeWaktuWib, hitungPertamaTerbit, jumlahHalaman, rencanakanSlug, SlugBentrokError, slugTerkunci, slugUnik, statusKonten, tampilPublik, waktuWibKeDate } from "@/lib/services/konten/aturan";

const now = new Date("2027-01-10T03:00:00Z");
const jam = (h: number) => new Date(now.getTime() + h * 3_600_000);

describe("status dan penjadwalan", () => {
  it("Draf, Terjadwal, Terbit", () => {
    expect(statusKonten({ terbit: false, terbitPada: jam(-5) }, now)).toBe("draf");
    expect(statusKonten({ terbit: true, terbitPada: jam(5) }, now)).toBe("terjadwal");
    expect(statusKonten({ terbit: true, terbitPada: jam(-5) }, now)).toBe("terbit");
    expect(statusKonten({ terbit: true, terbitPada: now }, now)).toBe("terbit");
    expect(statusKonten({ terbit: true, terbitPada: null }, now)).toBe("terbit");
  });

  it("publik hanya melihat konten terbit yang tanggalnya sudah lewat", () => {
    expect(tampilPublik({ terbit: true, terbitPada: jam(1) }, now)).toBe(false);
    expect(tampilPublik({ terbit: true, terbitPada: jam(1) }, jam(1))).toBe(true);
    expect(tampilPublik({ terbit: false, terbitPada: jam(-1) }, now)).toBe(false);
  });

  it("jam dinding WIB dari input datetime-local", () => {
    expect(waktuWibKeDate("2027-01-10T10:00")?.toISOString()).toBe("2027-01-10T03:00:00.000Z");
    expect(dateKeWaktuWib(new Date("2027-01-10T03:00:00Z"))).toBe("2027-01-10T10:00");
    expect(waktuWibKeDate("10/01/2027")).toBeNull();
  });

  it("pertama tampil: saat terbit atau saat jadwal tiba; dikosongkan bila ditarik sebelum sempat tampil", () => {
    expect(hitungPertamaTerbit({ sebelum: null, terbit: true, terbitPada: jam(-48), now })).toEqual(now);
    expect(hitungPertamaTerbit({ sebelum: null, terbit: true, terbitPada: jam(24), now })).toEqual(jam(24));
    expect(hitungPertamaTerbit({ sebelum: jam(24), terbit: false, terbitPada: jam(24), now })).toBeNull();
    expect(hitungPertamaTerbit({ sebelum: jam(-24), terbit: false, terbitPada: jam(-24), now })).toEqual(jam(-24));
    expect(hitungPertamaTerbit({ sebelum: null, terbit: false, terbitPada: null, now })).toBeNull();
  });

  it("slug terkunci hanya setelah benar-benar tampil", () => {
    expect(slugTerkunci(null, now)).toBe(false);
    expect(slugTerkunci(jam(2), now)).toBe(false);
    expect(slugTerkunci(jam(-2), now)).toBe(true);
  });

  it("jumlah halaman daftar berita", () => {
    expect(jumlahHalaman(0)).toBe(1);
    expect(jumlahHalaman(12)).toBe(1);
    expect(jumlahHalaman(13)).toBe(2);
  });
});

describe("slug otomatis, kunci, dan pengalihan", () => {
  const tidakAda = () => false;

  it("draf mengikuti judul, dengan akhiran bila bentrok, dan menghindari segmen cadangan", () => {
    expect(rencanakanSlug({ judul: "Bakti Desa Cibanteng", slugManual: null, sebelum: null, dipakai: tidakAda }).slug).toBe("bakti-desa-cibanteng");
    const dipakai = new Set(["bakti-desa", "bakti-desa-2"]);
    expect(slugUnik("bakti-desa", (s) => dipakai.has(s))).toBe("bakti-desa-3");
    expect(slugUnik("halaman", tidakAda)).toBe("halaman-2");
    expect(slugUnik("", tidakAda)).toBe("konten");
    const draf = rencanakanSlug({ judul: "Judul Baru", slugManual: null, sebelum: { slug: "judul-lama", slugLama: [], terkunci: false }, dipakai: tidakAda });
    expect(draf).toEqual({ slug: "judul-baru", slugLama: [], dialihkan: false });
  });

  it("setelah tampil, slug tidak mengikuti perubahan judul", () => {
    const r = rencanakanSlug({ judul: "Judul Diganti Total", slugManual: null, sebelum: { slug: "judul-asli", slugLama: [], terkunci: true }, dipakai: tidakAda });
    expect(r).toEqual({ slug: "judul-asli", slugLama: [], dialihkan: false });
  });

  it("slug terkunci yang diubah manual menyimpan slug lama untuk dialihkan", () => {
    const r = rencanakanSlug({ judul: "x", slugManual: "alamat-baru", sebelum: { slug: "alamat-asli", slugLama: ["lebih-lama"], terkunci: true }, dipakai: tidakAda });
    expect(r.slug).toBe("alamat-baru");
    expect(new Set(r.slugLama)).toEqual(new Set(["lebih-lama", "alamat-asli"]));
    expect(r.dialihkan).toBe(true);
    // Kembali ke alamat lama: alamat itu keluar dari daftar pengalihan.
    const balik = rencanakanSlug({ judul: "x", slugManual: "alamat-asli", sebelum: { slug: "alamat-baru", slugLama: r.slugLama, terkunci: true }, dipakai: tidakAda });
    expect(balik.slug).toBe("alamat-asli");
    expect(new Set(balik.slugLama)).toEqual(new Set(["lebih-lama", "alamat-baru"]));
  });

  it("slug manual ditolak bila bentrok, tidak sah, atau cadangan", () => {
    expect(() => rencanakanSlug({ judul: "x", slugManual: "dipakai", sebelum: null, dipakai: (s) => s === "dipakai" })).toThrow(SlugBentrokError);
    expect(() => rencanakanSlug({ judul: "x", slugManual: "Ada Spasi", sebelum: null, dipakai: tidakAda })).toThrow(SlugBentrokError);
    expect(() => rencanakanSlug({ judul: "x", slugManual: "pratinjau", sebelum: null, dipakai: tidakAda })).toThrow(SlugBentrokError);
  });
});

describe("foto", () => {
  it("mengenali JPG, PNG, WebP, dan HEIC dari byte awal", () => {
    expect(kenaliGambar(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpg");
    expect(kenaliGambar(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("png");
    expect(kenaliGambar(new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]))).toBe("webp");
    expect(kenaliGambar(new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]))).toBe("heic");
    expect(kenaliGambar(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(tampakHeic("IMG_0001.HEIC", "")).toBe(true);
    expect(tampakHeic("foto.jpg", "image/jpeg")).toBe(false);
  });

  it("mengecilkan sisi terpanjang tanpa memperbesar foto kecil", () => {
    expect(hitungUkuran(4000, 3000, 1920)).toEqual({ lebar: 1920, tinggi: 1440 });
    expect(hitungUkuran(3000, 4000, 1920)).toEqual({ lebar: 1440, tinggi: 1920 });
    expect(hitungUkuran(800, 600, 1920)).toEqual({ lebar: 800, tinggi: 600 });
  });
});
