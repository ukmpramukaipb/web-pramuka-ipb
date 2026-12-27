/**
 * Pengaturan Situs: normalisasi WhatsApp dan peta, pemecahan paragraf (`\n` dan `\r\n`), penggabungan simpanan
 * dengan teks bawaan, validasi per bagian, dan service pada mode demo (izin, simpan, cek versi, kembalikan).
 */
import { beforeEach, describe, expect, it } from "vitest";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import { ForbiddenError } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { resetDemoStore } from "@/lib/services/demo/store";
import { AksiDitolakError, InputTidakValidError } from "@/lib/services/errors";
import { organisasiRepo } from "@/lib/services/organisasi/repo";
import { ambilSitus, kembalikanBagianSitus, muatPengaturanSitus, simpanBagianSitus } from "@/lib/services/situs";
import { situsRepo } from "@/lib/services/situs/repo";
import { parseBagianSitus } from "@/lib/services/situs/skema";
import {
  formatNomorTampil,
  koordinatDariTautan,
  normalisasiTautanPeta,
  normalisasiWhatsApp,
  pecahParagraf,
  ringkas,
  tautanBukaPeta,
  tautanSematPeta,
  tautanWhatsApp,
} from "@/lib/services/situs/teks";
import { gabungSitus, IDENTITAS_BAWAAN, isiBawaan } from "@/lib/services/situs/types";

const sesi = (email: string): SessionUser => demoSessionUser(findDemoUserByEmail(email)!);

describe("normalisasi WhatsApp", () => {
  it.each([
    ["0812-3456-7890", "6281234567890"],
    ["0812 3456 7890", "6281234567890"],
    ["+62 812 3456 7890", "6281234567890"],
    ["62812.3456.7890", "6281234567890"],
    ["812 3456 7890", "6281234567890"],
    ["0062 812 3456 7890", "6281234567890"],
    ["+62 (0)812-3456-7890", "6281234567890"],
    ["08123456789", "628123456789"],
    ["0812345678901", "62812345678901"],
  ])("%s → %s", (masukan, hasil) => {
    expect(normalisasiWhatsApp(masukan)).toBe(hasil);
  });

  it("isian kosong menjadi string kosong", () => {
    expect(normalisasiWhatsApp("   ")).toBe("");
  });

  it.each(["0251 862 1234", "021-555-1234", "0812", "08123", "abc", "0812-3456-7890-1234", "+1 415 555 0100", "08x2 3456 7890"])("%s ditolak", (masukan) => {
    expect(normalisasiWhatsApp(masukan)).toBeNull();
  });

  it("format tampil dan tautan wa.me", () => {
    expect(formatNomorTampil("6281234567890")).toBe("0812-3456-7890");
    expect(formatNomorTampil("628123456789")).toBe("0812-3456-789");
    expect(tautanWhatsApp("6281234567890")).toBe("https://wa.me/6281234567890");
    expect(tautanWhatsApp("6281234567890", "Halo Pramuka IPB, saya ingin bertanya.")).toBe(
      "https://wa.me/6281234567890?text=Halo%20Pramuka%20IPB%2C%20saya%20ingin%20bertanya.",
    );
  });
});

describe("pemecahan paragraf", () => {
  it("baris kosong memisahkan paragraf untuk \\n dan \\r\\n", () => {
    expect(pecahParagraf("Satu.\n\nDua.")).toEqual(["Satu.", "Dua."]);
    expect(pecahParagraf("Satu.\r\n\r\nDua.\r\n\r\n\r\nTiga.")).toEqual(["Satu.", "Dua.", "Tiga."]);
    expect(pecahParagraf("Satu.\r\rDua.")).toEqual(["Satu.", "Dua."]);
  });

  it("baris kosong berisi spasi tetap memisahkan; baris baru tunggal tetap di paragraf yang sama", () => {
    expect(pecahParagraf("  Satu\r\n  baris dua  \r\n   \r\nDua  ")).toEqual(["Satu\nbaris dua", "Dua"]);
  });

  it("teks kosong tidak menghasilkan paragraf", () => {
    expect(pecahParagraf("\r\n \n")).toEqual([]);
  });

  it("ringkas memotong pada batas kata", () => {
    expect(ringkas("pendek")).toBe("pendek");
    const r = ringkas("kata ".repeat(60), 50);
    expect(r.length).toBeLessThanOrEqual(50);
    expect(r.endsWith("…")).toBe(true);
  });
});

describe("tautan peta", () => {
  it("menerima tautan bagikan dan kode sematan Google Maps", () => {
    expect(normalisasiTautanPeta("https://maps.app.goo.gl/AbC123")).toBe("https://maps.app.goo.gl/AbC123");
    expect(normalisasiTautanPeta('<iframe src="https://www.google.com/maps/embed?pb=!1m18&amp;x=1" width="600"></iframe>')).toBe(
      "https://www.google.com/maps/embed?pb=!1m18&x=1",
    );
    expect(normalisasiTautanPeta("")).toBe("");
  });

  it("menolak tautan non-Google atau http", () => {
    expect(normalisasiTautanPeta("https://contoh.com/maps")).toBeNull();
    expect(normalisasiTautanPeta("http://maps.google.com/?q=Bogor")).toBeNull();
    expect(normalisasiTautanPeta("https://www.google.com/search?q=pramuka")).toBeNull();
    expect(normalisasiTautanPeta("bukan tautan")).toBeNull();
  });

  it("sematan memakai koordinat dari tautan, lalu alamat", () => {
    const k = { alamatJalan: "Jalan Pinus No. 8, Dramaga", kota: "Bogor", provinsi: "Jawa Barat" };
    expect(koordinatDariTautan("https://www.google.com/maps/place/X/@-6.5571,106.7267,17z")).toBe("-6.5571,106.7267");
    expect(tautanSematPeta({ ...k, tautanPeta: "https://www.google.com/maps/place/X/@-6.5571,106.7267,17z" })).toContain("q=-6.5571%2C106.7267");
    expect(tautanSematPeta({ ...k, tautanPeta: "" })).toContain(encodeURIComponent("Jalan Pinus No. 8, Dramaga, Bogor, Jawa Barat"));
    expect(tautanSematPeta({ ...k, tautanPeta: "https://www.google.com/maps/embed?pb=1" })).toBe("https://www.google.com/maps/embed?pb=1");
    expect(tautanBukaPeta({ ...k, tautanPeta: "https://www.google.com/maps/embed?pb=1" })).toContain("maps/search");
    expect(tautanBukaPeta({ ...k, tautanPeta: "https://maps.app.goo.gl/AbC" })).toBe("https://maps.app.goo.gl/AbC");
  });
});

describe("gabungSitus: bawaan dan simpanan", () => {
  it("tanpa simpanan = teks bawaan dengan jejak kosong", () => {
    const s = gabungSitus(undefined);
    expect(s.identitas).toMatchObject({ ...IDENTITAS_BAWAAN, diubahPada: null, diubahOleh: null });
    expect(s.beranda.judulHero).toBe("Mahasiswa IPB belajar mandiri dan kreatif lewat kepanduan");
    expect(s.kontak.alamatJalan).toBe("Jalan Pinus No. 8, Dramaga");
    expect(s.sejarah.tonggak).toHaveLength(3);
    expect(s.sejarah.diubahPada).toBeNull();
    expect(gabungSitus("rusak")).toEqual(s);
    expect(gabungSitus([1, 2])).toEqual(s);
  });

  it("bagian tersimpan menimpa field yang tipenya cocok; field baru atau rusak memakai bawaan", () => {
    const s = gabungSitus({
      beranda: { judulHero: "Judul baru", tombolAjakan: 5, diubahPada: "2027-01-02T03:04:05.000Z", diubahOleh: "Sekar" },
      sejarah: { tonggak: [], diubahPada: "2027-01-02T03:04:05.000Z" },
    });
    expect(s.beranda.judulHero).toBe("Judul baru");
    expect(s.beranda.tombolAjakan).toBe("Daftar Tamu Racana");
    expect(s.beranda.paragrafHero).toBe(isiBawaan().beranda.paragrafHero);
    expect(s.beranda).toMatchObject({ diubahPada: "2027-01-02T03:04:05.000Z", diubahOleh: "Sekar" });
    expect(s.sejarah.tonggak).toEqual([]);
    expect(s.sejarah.pengantar).toBe(isiBawaan().sejarah.pengantar);
    expect(s.tentang.diubahPada).toBeNull();
  });

  it("teks bawaan yang menyebut racana dan Gugusdepan mengikuti Identitas", () => {
    const s = gabungSitus({ identitas: { racanaPutra: "Racana A", gugusdepan: "Kota Bogor 01.001", diubahPada: "2027-01-01T00:00:00.000Z" } });
    expect(s.footer.teks).toBe("Racana Racana A (putra) dan Inggita Puspa Kirana (putri), Gugusdepan Kota Bogor 01.001.");
    expect(s.beranda.paragrafHero).toContain("Racana A untuk putra");
    expect(s.seo.deskripsi).toContain("Racana A");
  });
});

describe("validasi bagian", () => {
  it("sejarah: baris kosong dilewati, galat memakai indeks baris di layar, \\r\\n dinormalkan", () => {
    const tonggak = JSON.stringify([
      { tahun: "1998", judul: "Lambang disahkan", keterangan: "Satu.\r\n\r\nDua." },
      { tahun: "", judul: "", keterangan: "" },
      { tahun: "", judul: "Tanpa tahun", keterangan: "" },
    ]);
    try {
      parseBagianSitus("sejarah", { pengantar: "", kisah: "", tonggak });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(InputTidakValidError);
      expect((e as InputTidakValidError).fieldErrors).toEqual({ "tonggak.2.tahun": "Tahun wajib diisi." });
    }
    const ok = parseBagianSitus("sejarah", {
      pengantar: " Pengantar ",
      kisah: "A\r\n\r\nB",
      tonggak: JSON.stringify([{ tahun: "1998", judul: "Lambang  disahkan", keterangan: "Satu.\r\n\r\nDua." }, { tahun: "", judul: "", keterangan: "" }]),
    });
    expect(ok.data).toEqual({ pengantar: "Pengantar", kisah: "A\n\nB", tonggak: [{ tahun: "1998", judul: "Lambang disahkan", keterangan: "Satu.\n\nDua." }] });
  });

  it("daftar rusak dan teks terlalu panjang ditolak dengan pesan jelas", () => {
    expect(() => parseBagianSitus("visiMisi", { pengantar: "", visi: "Visi", misi: "{bukan json" })).toThrow(InputTidakValidError);
    try {
      parseBagianSitus("beranda", { ...isiBawaan().beranda, judulHero: "x".repeat(200) } as unknown as Record<string, string>);
      expect.unreachable();
    } catch (e) {
      expect((e as InputTidakValidError).fieldErrors.judulHero).toMatch(/terlalu panjang/);
    }
  });

  const kontakDasar = {
    alamatJalan: "Jalan Pinus No. 8, Dramaga",
    kota: "Bogor",
    provinsi: "Jawa Barat",
    whatsapp: "0812-3456-7890",
    telepon: "(0251) 862-1234",
    jamLayanan: "Senin–Jumat, 16.00–20.00 WIB",
    tautanPeta: "",
    tampilkanPeta: "ya",
    emailPublik: "Racana@Apps.IPB.ac.id",
    instagram: "https://instagram.com/pramukaipb",
    youtube: "",
    tiktok: "",
    facebook: "",
  };

  it("kontak: WhatsApp dinormalkan, media sosial ikut divalidasi", () => {
    const r = parseBagianSitus("kontak", kontakDasar);
    expect(r.data).toMatchObject({ whatsapp: "6281234567890", telepon: "(0251) 862-1234", tampilkanPeta: true });
    expect(r.mediaSosial).toMatchObject({ emailPublik: "racana@apps.ipb.ac.id", instagram: "https://instagram.com/pramukaipb" });
  });

  it("kontak: nomor salah, tautan peta asing, dan peta tanpa alamat ditolak", () => {
    try {
      parseBagianSitus("kontak", { ...kontakDasar, whatsapp: "0251 862 1234", tautanPeta: "https://contoh.com", instagram: "https://contoh.com/x" });
      expect.unreachable();
    } catch (e) {
      const g = (e as InputTidakValidError).fieldErrors;
      expect(g.whatsapp).toMatch(/WhatsApp/);
      expect(g.tautanPeta).toMatch(/Google Maps/);
      expect(g.instagram).toBeDefined();
    }
    expect(() => parseBagianSitus("kontak", { ...kontakDasar, alamatJalan: "", kota: "", provinsi: "" })).toThrow(InputTidakValidError);
  });
});

describe("service Pengaturan Situs (mode demo)", () => {
  beforeEach(() => resetDemoStore());

  const huminfo = () => sesi("huminfo@demo.racana-ipb.id");
  const kabidHuminfo = () => sesi("kabid.huminfo@demo.racana-ipb.id");

  it("hanya Admin Sistem, Kepala Bidang Huminfo, dan Staf Huminfo yang boleh mengelola", async () => {
    await expect(muatPengaturanSitus(sesi("admin@demo.racana-ipb.id"))).resolves.toBeDefined();
    await expect(muatPengaturanSitus(kabidHuminfo())).resolves.toBeDefined();
    await expect(muatPengaturanSitus(huminfo())).resolves.toBeDefined();
    for (const email of ["kabid.ppm@demo.racana-ipb.id", "bendahara@demo.racana-ipb.id", "anggota@demo.racana-ipb.id", "ketua@demo.racana-ipb.id"]) {
      await expect(muatPengaturanSitus(sesi(email)), email).rejects.toBeInstanceOf(ForbiddenError);
    }
    await expect(simpanBagianSitus(sesi("bendahara@demo.racana-ipb.id"), { bagian: "footer", versi: "", teks: "x" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("menyimpan satu bagian tanpa menyentuh bagian lain, mencatat jejak, lalu menolak simpan dengan versi lama", async () => {
    const u = kabidHuminfo();
    const r = await simpanBagianSitus(u, { bagian: "footer", versi: "", teks: "Teks kaki baru." });
    const s = await ambilSitus();
    expect(s.footer).toMatchObject({ teks: "Teks kaki baru.", diubahPada: r.diubahPada, diubahOleh: u.nama });
    expect(s.beranda.diubahPada).toBeNull();
    expect(Object.keys(await situsRepo().baca())).toEqual(["footer"]);

    await expect(simpanBagianSitus(huminfo(), { bagian: "footer", versi: "", teks: "Tertimpa?" })).rejects.toBeInstanceOf(AksiDitolakError);
    await simpanBagianSitus(huminfo(), { bagian: "footer", versi: r.diubahPada, teks: "Versi kedua." });
    expect((await situsRepo().baca()).footer).toMatchObject({ teks: "Versi kedua." });
  });

  it("Kontak menyimpan WhatsApp ternormalkan dan media sosial di kunci yang sama dengan Admin Sistem", async () => {
    await simpanBagianSitus(huminfo(), {
      bagian: "kontak",
      versi: "",
      alamatJalan: "Jalan Baru No. 1",
      kota: "Bogor",
      provinsi: "Jawa Barat",
      whatsapp: "+62 812-1111-2222",
      telepon: "",
      jamLayanan: "",
      tautanPeta: "",
      emailPublik: "humas@contoh.ac.id",
      instagram: "",
      youtube: "",
      tiktok: "",
      facebook: "",
    });
    const s = (await situsRepo().baca()).kontak as Record<string, unknown>;
    expect(s).toMatchObject({ alamatJalan: "Jalan Baru No. 1", whatsapp: "6281211112222", tampilkanPeta: false });
    expect((await organisasiRepo().pengaturan()).mediaSosial).toMatchObject({ emailPublik: "humas@contoh.ac.id", instagram: "" });
  });

  it("kembalikan ke teks awal menghapus simpanan bagian itu saja", async () => {
    const r = await simpanBagianSitus(huminfo(), { bagian: "seo", versi: "", deskripsi: "Deskripsi uji." });
    await simpanBagianSitus(huminfo(), { bagian: "footer", versi: "", teks: "Kaki." });
    expect(r.kunci).toBe("seo");
    await kembalikanBagianSitus(huminfo(), { bagian: "seo" });
    const mentah = await situsRepo().baca();
    expect(Object.keys(mentah)).toEqual(["footer"]);
    expect(gabungSitus(mentah).seo.diubahPada).toBeNull();
  });

  it("bagian tak dikenal ditolak", async () => {
    await expect(simpanBagianSitus(huminfo(), { bagian: "rahasia", versi: "" })).rejects.toBeInstanceOf(AksiDitolakError);
  });
});
