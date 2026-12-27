/**
 * Kelengkapan isi pusat bantuan (lib/bantuan): setiap panduan punya langkah dan Peran, tautan antar-panduan
 * dan peta halaman → panduan tidak patah, dan topik wajib tersedia.
 */
import { describe, expect, it } from "vitest";
import { isRole } from "@/lib/authz/roles";
import { cocokKueri, KATEGORI_BANTUAN, PANDUAN, panduanBySlug, pecahTebal, ringkasPanduan } from "@/lib/bantuan";
import { panduanUntukRute, RUTE_PANDUAN, tujuanBantuan } from "@/lib/bantuan/rute";

const WAJIB = [
  "masuk-dan-lupa-sandi",
  "presensi-rapat",
  "mengajukan-izin",
  "tugas-dan-keaktifan",
  "bayar-iuran",
  "transparansi-keuangan",
  "request-desain",
  "membuat-rapat-dan-presensi",
  "mencatat-transaksi",
  "mengelola-anggota",
  "menulis-berita",
  "unggah-galeri",
  "pengaturan-situs",
  "menambah-akun",
  "atur-ulang-sandi-orang-lain",
  "ganti-kepengurusan",
  "membuka-pendaftaran",
  "status-sistem",
  "cadangan-data",
  "kalau-ada-masalah",
];

/** Panduan untuk fitur yang sudah selesai dibangun dan sudah dicocokkan dengan layar (Agent B dan E). */
const SUDAH_DICEK = ["pengaturan-situs", "status-sistem", "cadangan-data"];

function semuaTeks(p: (typeof PANDUAN)[number]): string[] {
  return [p.judul, p.ringkasan, ...p.langkah.flatMap((l) => [l.teks, l.catatan ?? ""]), ...(p.tips ?? []), ...(p.tanyaJawab ?? []).flatMap((t) => [t.tanya, t.jawab])];
}

describe("isi panduan", () => {
  it("memuat semua topik wajib", () => {
    for (const slug of WAJIB) expect(panduanBySlug(slug), slug).toBeDefined();
  });

  it("slug unik dan berformat huruf kecil-tanda hubung", () => {
    const slugs = PANDUAN.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("setiap panduan punya judul, ringkasan, kategori, Peran, dan minimal 3 langkah", () => {
    for (const p of PANDUAN) {
      expect(p.judul.trim().length, p.slug).toBeGreaterThan(5);
      expect(p.ringkasan.trim().length, p.slug).toBeGreaterThan(20);
      expect(KATEGORI_BANTUAN, p.slug).toContain(p.kategori);
      expect(p.peran.length, `${p.slug}: peran`).toBeGreaterThan(0);
      for (const r of p.peran) expect(isRole(r), `${p.slug}: ${r}`).toBe(true);
      expect(p.langkah.length, `${p.slug}: langkah`).toBeGreaterThanOrEqual(3);
      for (const l of p.langkah) expect(l.teks.trim().length, p.slug).toBeGreaterThan(5);
    }
  });

  it("penanda tebal ** selalu berpasangan dan tidak ada tanda pisah panjang", () => {
    for (const p of PANDUAN) {
      for (const t of semuaTeks(p)) {
        expect((t.match(/\*\*/g) ?? []).length % 2, `${p.slug}: ${t}`).toBe(0);
        expect(t, `${p.slug}: ${t}`).not.toMatch(/[\u2014\u2013]/);
      }
    }
    expect(pecahTebal("Tekan **Simpan** lalu tunggu")).toEqual([
      { teks: "Tekan ", tebal: false },
      { teks: "Simpan", tebal: true },
      { teks: " lalu tunggu", tebal: false },
    ]);
  });

  it("tautan terkait dan tombol mulai valid", () => {
    for (const p of PANDUAN) {
      for (const s of p.terkait ?? []) expect(panduanBySlug(s), `${p.slug} → ${s}`).toBeDefined();
      if (p.mulai) {
        expect(p.mulai.href, p.slug).toMatch(/^\//);
        expect(p.mulai.label.trim().length, p.slug).toBeGreaterThan(3);
      }
    }
  });

  it("panduan bertanda perluDicek menyebutkan apa yang harus dicocokkan", () => {
    for (const p of PANDUAN.filter((x) => x.perluDicek)) expect(p.catatanPemeriksa?.trim().length, p.slug).toBeGreaterThan(10);
    for (const slug of SUDAH_DICEK) expect(panduanBySlug(slug)?.perluDicek, slug).toBeFalsy();
  });

  it("semua panduan sudah dicocokkan dengan tampilan aplikasi (siap serah terima)", () => {
    expect(PANDUAN.filter((p) => p.perluDicek).map((p) => p.slug)).toEqual([]);
  });

  it("bacaan lanjutan menuju halaman portal dengan keterangan", () => {
    const ada = PANDUAN.filter((p) => p.lanjutan);
    expect(ada.map((p) => p.slug)).toEqual(expect.arrayContaining(["status-sistem", "cadangan-data"]));
    for (const p of ada) {
      expect(p.lanjutan?.href, p.slug).toMatch(/^\/(anggota|pengurus|pembina)\//);
      expect(p.lanjutan?.keterangan.trim().length, p.slug).toBeGreaterThan(10);
    }
  });

  it("FAQ Kalau ada masalah berisi tanya jawab", () => {
    expect(panduanBySlug("kalau-ada-masalah")?.tanyaJawab?.length).toBeGreaterThanOrEqual(5);
  });
});

describe("peta halaman → panduan", () => {
  it("setiap slug di RUTE_PANDUAN ada dan judulnya sama", () => {
    for (const r of RUTE_PANDUAN) expect(panduanBySlug(r.slug)?.judul, r.awalan).toBe(r.judul);
  });

  it("memilih awalan terpanjang dan jatuh ke pusat bantuan portal", () => {
    expect(panduanUntukRute("/anggota/presensi/izin")?.slug).toBe("mengajukan-izin");
    expect(panduanUntukRute("/anggota/presensi/riwayat")?.slug).toBe("presensi-rapat");
    expect(panduanUntukRute("/pengurus/admin/status/panduan")?.slug).toBe("status-sistem");
    expect(panduanUntukRute("/pengurus/admin/cadangan")?.slug).toBe("cadangan-data");
    expect(panduanUntukRute("/pengurus/situs/kontak")?.slug).toBe("pengaturan-situs");
    expect(panduanUntukRute("/pengurus/keuangan/iuran")?.slug).toBe("mencatat-transaksi");
    expect(tujuanBantuan("/pengurus/keuangan")).toEqual({ href: "/pengurus/bantuan/mencatat-transaksi", judul: "Mencatat transaksi dan melampirkan bukti" });
    expect(tujuanBantuan("/pengurus/kinerja")).toEqual({ href: "/pengurus/bantuan", judul: null });
    expect(tujuanBantuan("/kontak").href).toBe("/bantuan");
  });
});

describe("pencarian", () => {
  it("menemukan panduan dari kata sehari-hari", () => {
    const daftar = ringkasPanduan(null);
    const cari = (q: string) => daftar.filter((p) => cocokKueri(p.cari, q)).map((p) => p.slug);
    expect(cari("lupa sandi")).toContain("masuk-dan-lupa-sandi");
    expect(cari("absen")).toContain("presensi-rapat");
    expect(cari("WhatsApp")).toContain("pengaturan-situs");
    expect(cari("backup")).toContain("cadangan-data");
    expect(cari("email uji")).toContain("status-sistem");
    expect(cari("google maps")).toContain("pengaturan-situs");
    expect(cari("kata-yang-tidak-ada-di-mana-pun")).toEqual([]);
  });

  it("menandai panduan untuk Peran pengguna", () => {
    const bendahara = ringkasPanduan(["Bendahara", "Anggota"]);
    expect(bendahara.find((p) => p.slug === "mencatat-transaksi")?.untukAnda).toBe(true);
    expect(bendahara.find((p) => p.slug === "ganti-kepengurusan")?.untukAnda).toBe(false);
  });
});
