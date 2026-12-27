/**
 * Menu menurut izin sungguhan (lib/navigation-akses.ts): setiap akun demo hanya melihat menu yang bisa dibuka,
 * dan Beranda Pengurus per Peran (components/beranda/definisi.ts) hanya berisi jalan pintas yang boleh dibuka.
 */
import { describe, expect, it } from "vitest";
import { RUANG_KERJA, ruangUntuk, salamWaktu } from "@/components/beranda/definisi";
import { DEMO_USERS, findDemoUserByEmail } from "@/lib/auth/demo-users";
import { canAccessPortal } from "@/lib/authz/portals";
import { demoSessionUser } from "@/lib/authz/session-core";
import { flattenPortalLinks, type PortalKey, portalOrder } from "@/lib/navigation";
import { aturanUntuk, bolehBuka, bolehKelola, sectionsForUser, tautanTerlihat } from "@/lib/navigation-akses";

function akun(email: string) {
  const u = findDemoUserByEmail(email);
  if (!u) throw new Error(`akun demo ${email} tidak ada`);
  return demoSessionUser(u);
}

const judulMenu = (portal: PortalKey, email: string) => sectionsForUser(portal, akun(email)).flatMap((s) => s.items.map((i) => i.title));
const hrefTerlihat = (portal: PortalKey, email: string) => tautanTerlihat(portal, akun(email)).map((l) => l.href);

describe("aturan akses menu", () => {
  it("memakai awalan terpanjang", () => {
    expect(aturanUntuk("/pengurus/admin/status/panduan")?.izin).toEqual(["akun.kelola", "sistem.status"]);
    expect(aturanUntuk("/pengurus/huminfo/konten/baru")?.izin).toEqual(["konten.kelola"]);
    expect(aturanUntuk("/pengurus/huminfo/beban-kerja")?.izin).toEqual(["desain.kelola"]);
    expect(aturanUntuk("/pengurus/anggota/impor-ekspor")?.izin).toEqual(["anggota.csv"]);
    expect(aturanUntuk("/pengurus/anggota/123/ubah")?.izin).toEqual(["anggota.baca"]);
    expect(aturanUntuk("/pengurus/admin/ganti-kepengurusan?langkah=2")?.izin).toEqual(["akun.kelola"]);
  });

  it("beranda portal hanya cocok persis; halaman di luar portal selalu boleh", () => {
    expect(aturanUntuk("/pengurus")?.persis).toBe(true);
    expect(aturanUntuk("/pengurus/tidak-dikenal")).toBeNull();
    expect(bolehBuka(akun("admin@demo.racana-ipb.id"), "/kegiatan")).toBe(true);
    expect(bolehBuka(null, "/pengurus")).toBe(false);
  });

  it("setiap item menu Anggota dan Pengurus punya aturan izin (item baru wajib didaftarkan di ATURAN_AKSES)", () => {
    for (const portal of ["anggota", "pengurus"] as const) {
      for (const link of flattenPortalLinks(portal)) expect(aturanUntuk(link.href), `${portal}: ${link.href}`).not.toBeNull();
    }
  });

  it("menu yang terlihat = halaman yang boleh dibuka, untuk setiap akun demo dan portalnya", () => {
    for (const demo of DEMO_USERS) {
      const user = demoSessionUser(demo);
      for (const portal of portalOrder) {
        if (!canAccessPortal(user.roles, portal)) continue;
        const terlihat = new Set(tautanTerlihat(portal, user).map((l) => l.href));
        expect(terlihat.has(`/${portal}`), `${demo.email} beranda ${portal}`).toBe(true);
        for (const link of flattenPortalLinks(portal)) {
          const aturan = aturanUntuk(link.href);
          if (!aturan) continue;
          expect(terlihat.has(link.href), `${demo.email} ${link.href}`).toBe(bolehBuka(user, link.href));
        }
      }
    }
  });
});

describe("menu per Peran", () => {
  it("Admin Sistem tidak melihat Anggota, Rapat, Keuangan, atau Program yang akan menolaknya", () => {
    const menu = judulMenu("pengurus", "admin@demo.racana-ipb.id");
    expect(menu).toEqual(expect.arrayContaining(["Beranda", "Admin Sistem", "Pengaturan Situs", "Log Audit", "Pesan", "Dokumen & Arsip"]));
    for (const t of ["Dasbor Ketua", "Rapat", "Keuangan", "Program Kerja & Kegiatan"]) expect(menu).not.toContain(t);
    const href = hrefTerlihat("pengurus", "admin@demo.racana-ipb.id");
    // Buku Induk butuh anggota.baca (Admin tidak punya); menu Anggota hanya berisi Buat Akun Anggota.
    expect(href).not.toContain("/pengurus/anggota");
    expect(href.filter((h) => h.startsWith("/pengurus/anggota"))).toEqual(["/pengurus/anggota/buat-akun"]);
    expect(href).toEqual(expect.arrayContaining(["/pengurus/admin/status", "/pengurus/admin/cadangan"]));
    // Antrean desain butuh desain.kelola; Admin hanya boleh Konten Publik bila diberi konten.kelola.
    expect(href).not.toContain("/pengurus/huminfo");
    expect(href).not.toContain("/pengurus/huminfo/beban-kerja");
  });

  it("induk menu yang tidak boleh dibuka diarahkan ke anak pertama yang boleh", () => {
    const admin = akun("admin@demo.racana-ipb.id");
    const huminfo = sectionsForUser("pengurus", admin)
      .flatMap((s) => s.items)
      .find((i) => i.icon === "huminfo" && i.children?.length);
    if (huminfo) {
      expect(bolehBuka(admin, huminfo.href)).toBe(true);
      expect(huminfo.children?.every((c) => bolehBuka(admin, c.href))).toBe(true);
    }
  });

  it("Ketua DR tetap melihat Dasbor Ketua; Peran lain melihat Beranda", () => {
    expect(judulMenu("pengurus", "ketua@demo.racana-ipb.id")[0]).toBe("Dasbor Ketua");
    for (const email of ["sekretaris@demo.racana-ipb.id", "bendahara@demo.racana-ipb.id", "huminfo@demo.racana-ipb.id", "adat@demo.racana-ipb.id"]) {
      expect(judulMenu("pengurus", email)[0], email).toBe("Beranda");
    }
  });

  it("Staf Huminfo yang juga Anggota tidak melihat Buku Induk (grant self diabaikan di Portal Pengurus)", () => {
    const menu = judulMenu("pengurus", "huminfo@demo.racana-ipb.id");
    expect(menu).toEqual(expect.arrayContaining(["Huminfo", "Pengaturan Situs"]));
    expect(menu).not.toContain("Anggota");
    expect(menu).not.toContain("Rapat");
    expect(menu).not.toContain("Keuangan");
    expect(bolehKelola(akun("huminfo@demo.racana-ipb.id"), "anggota.baca")).toBe(false);
  });

  it("Sekretaris melihat Impor CSV; Bendahara melihat Buku Induk tanpa Impor CSV", () => {
    expect(hrefTerlihat("pengurus", "sekretaris@demo.racana-ipb.id")).toEqual(expect.arrayContaining(["/pengurus/anggota/impor-ekspor", "/pengurus/rapat/sesi-presensi", "/pengurus/sekretariat"]));
    expect(judulMenu("pengurus", "sekretaris@demo.racana-ipb.id")).not.toContain("Keuangan");
    const bendahara = hrefTerlihat("pengurus", "bendahara@demo.racana-ipb.id");
    expect(bendahara).toEqual(expect.arrayContaining(["/pengurus/keuangan", "/pengurus/anggota"]));
    expect(bendahara).not.toContain("/pengurus/anggota/impor-ekspor");
    expect(bendahara).not.toContain("/pengurus/huminfo");
  });

  it("Buat Akun Anggota: Admin Sistem atau Sekretaris, bukan Ketua DR (aturan salah satu izin)", () => {
    expect(hrefTerlihat("pengurus", "admin@demo.racana-ipb.id")).toContain("/pengurus/anggota/buat-akun");
    expect(hrefTerlihat("pengurus", "sekretaris@demo.racana-ipb.id")).toContain("/pengurus/anggota/buat-akun");
    expect(bolehBuka(akun("ketua@demo.racana-ipb.id"), "/pengurus/anggota/buat-akun")).toBe(false);
    expect(bolehBuka(akun("bendahara@demo.racana-ipb.id"), "/pengurus/anggota/buat-akun")).toBe(false);
  });

  it("Kepala Bidang hanya melihat Huminfo bila bidangnya Huminfo", () => {
    expect(judulMenu("pengurus", "kabid.huminfo@demo.racana-ipb.id")).toEqual(expect.arrayContaining(["Huminfo", "Rapat"]));
    expect(judulMenu("pengurus", "kabid.ppm@demo.racana-ipb.id")).not.toContain("Huminfo");
  });

  it("Portal Anggota: Pengajuan Dana dan Request Desain hanya untuk pemimpin bidang atau kegiatan", () => {
    const anggota = hrefTerlihat("anggota", "anggota@demo.racana-ipb.id");
    expect(anggota).toEqual(expect.arrayContaining(["/anggota/presensi", "/anggota/iuran", "/anggota/transparansi", "/anggota/tugas"]));
    expect(anggota).not.toContain("/anggota/pengajuan-dana");
    expect(anggota).not.toContain("/anggota/request-desain");
    expect(hrefTerlihat("anggota", "reka@demo.racana-ipb.id")).toEqual(expect.arrayContaining(["/anggota/pengajuan-dana", "/anggota/request-desain"]));
  });
});

describe("Beranda Pengurus per Peran", () => {
  const kunci = (email: string) => ruangUntuk(akun(email)).map((r) => r.kunci);

  it("setiap Peran pengurus mendapat ruang kerja yang sesuai; beberapa Peran = beberapa bagian", () => {
    expect(kunci("sekretaris@demo.racana-ipb.id")).toEqual(["sekretaris"]);
    expect(kunci("bendahara@demo.racana-ipb.id")).toEqual(["bendahara"]);
    expect(kunci("adat@demo.racana-ipb.id")).toEqual(["adat"]);
    expect(kunci("huminfo@demo.racana-ipb.id")).toEqual(["huminfo"]);
    expect(kunci("admin@demo.racana-ipb.id")).toEqual(["admin"]);
    expect(kunci("kabid.huminfo@demo.racana-ipb.id")).toEqual(["kabid", "huminfo"]);
    expect(kunci("kabid.ppm@demo.racana-ipb.id")).toEqual(["kabid"]);
  });

  it("jalan pintas hanya menuju halaman yang boleh dibuka, 4-8 kotak untuk Peran utama", () => {
    for (const email of ["sekretaris", "bendahara", "adat", "huminfo", "admin", "kabid.huminfo"].map((n) => `${n}@demo.racana-ipb.id`)) {
      const user = akun(email);
      for (const r of ruangUntuk(user)) {
        for (const p of r.pintas) expect(bolehBuka(user, p.href), `${email} ${p.href}`).toBe(true);
        expect(r.pintas.length, `${email} ${r.kunci}`).toBeGreaterThanOrEqual(4);
        expect(r.pintas.length, `${email} ${r.kunci}`).toBeLessThanOrEqual(8);
      }
    }
  });

  it("definisi jalan pintas tidak berisi href ganda di satu ruang", () => {
    for (const r of RUANG_KERJA) expect(new Set(r.pintas.map((p) => p.href)).size, r.kunci).toBe(r.pintas.length);
  });

  it("salam mengikuti jam WIB", () => {
    expect(salamWaktu(new Date("2026-12-27T00:30:00Z"))).toBe("Selamat pagi"); // 07.30 WIB
    expect(salamWaktu(new Date("2026-12-27T05:00:00Z"))).toBe("Selamat siang"); // 12.00 WIB
    expect(salamWaktu(new Date("2026-12-27T09:00:00Z"))).toBe("Selamat sore"); // 16.00 WIB
    expect(salamWaktu(new Date("2026-12-27T14:00:00Z"))).toBe("Selamat malam"); // 21.00 WIB
  });
});
