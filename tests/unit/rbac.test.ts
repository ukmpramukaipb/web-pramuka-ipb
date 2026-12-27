/**
 * Unit test RBAC dan autentikasi (tugas 4.4, Req 1, 2): matriks izin per Peran, scope, gagal tertutup,
 * akses portal (Req 2.4), dan konsistensi akun demo dengan peran utama.
 */
import { describe, expect, it } from "vitest";
import { DEMO_USERS } from "@/lib/auth/demo-users";
import { can, ForbiddenError, guard, type AuthzSubject } from "@/lib/authz/can";
import { PERMISSIONS, type Permission } from "@/lib/authz/permissions";
import { canAccessPortal, portalForPath, portalsFor, postLoginPath, primaryPortal } from "@/lib/authz/portals";
import { isRole, ROLES, type Role } from "@/lib/authz/roles";
import { demoSessionUser } from "@/lib/authz/session-core";

const HUMINFO = "bidang-huminfo";
const PPM = "bidang-ppm";

function subjek(role: Role, opsi: { bidangId?: string; bidangKode?: string; anggotaId?: string; kegiatanIds?: string[] } = {}): AuthzSubject {
  return {
    assignments: [{ role, bidangId: opsi.bidangId ?? null, bidangKode: opsi.bidangKode ?? null }],
    anggotaId: opsi.anggotaId ?? null,
    kegiatanIds: opsi.kegiatanIds ?? [],
  };
}

describe("matriks izin", () => {
  it("setiap entri matriks memakai Peran yang dikenal", () => {
    for (const [izin, grants] of Object.entries(PERMISSIONS)) {
      for (const role of Object.keys(grants)) expect(isRole(role), `${izin}: ${role}`).toBe(true);
    }
  });

  it("pengguna kosong atau tanpa Peran ditolak untuk semua izin (gagal tertutup)", () => {
    for (const izin of Object.keys(PERMISSIONS) as Permission[]) {
      expect(can(null, izin)).toBe(false);
      expect(can(undefined, izin)).toBe(false);
      expect(can({ assignments: [], anggotaId: null, kegiatanIds: [] }, izin)).toBe(false);
    }
  });

  it("hanya Admin_Sistem mengelola akun; hanya Bendahara mengelola keuangan", () => {
    for (const role of ROLES) {
      expect(can(subjek(role), "akun.kelola"), `akun.kelola ${role}`).toBe(role === "Admin_Sistem");
      expect(can(subjek(role), "keuangan.kelola"), `keuangan.kelola ${role}`).toBe(role === "Bendahara");
    }
  });

  it("Pembina tidak menulis data operasional, tetapi memantau dan memutuskan persetujuan", () => {
    const p = subjek("Pembina");
    expect(can(p, "pembina.pantau")).toBe(true);
    expect(can(p, "persetujuan.putuskan")).toBe(true);
    expect(can(p, "keuangan.baca")).toBe(true);
    expect(can(p, "keuangan.kelola")).toBe(false);
    expect(can(p, "anggota.tulis")).toBe(false);
    expect(can(p, "rapat.kelola")).toBe(false);
  });

  it("izin ber-scope bidang: cocok hanya untuk bidang sendiri", () => {
    const kabid = subjek("Kepala_Bidang", { bidangId: PPM, bidangKode: "ppm" });
    expect(can(kabid, "rapat.kelola")).toBe(true);
    expect(can(kabid, "rapat.kelola", { bidangId: PPM })).toBe(true);
    expect(can(kabid, "rapat.kelola", { bidangId: HUMINFO })).toBe(false);
    expect(can(kabid, "rapat.kelola", {})).toBe(false);
  });

  it("izin huminfo: Kepala_Bidang non-Huminfo ditolak, Huminfo lolos, Staf_Huminfo lolos", () => {
    expect(can(subjek("Kepala_Bidang", { bidangId: PPM, bidangKode: "ppm" }), "desain.kelola")).toBe(false);
    expect(can(subjek("Kepala_Bidang", { bidangId: HUMINFO, bidangKode: "huminfo" }), "desain.kelola")).toBe(true);
    expect(can(subjek("Staf_Huminfo"), "desain.kelola")).toBe(true);
  });

  it("izin kegiatan: hanya Kegiatan yang dipimpin; scope kosong ditolak", () => {
    const reka = subjek("Ketua_Reka_Kerja", { kegiatanIds: ["k1"] });
    expect(can(reka, "presensi.sesi", { kegiatanId: "k1" })).toBe(true);
    expect(can(reka, "presensi.sesi", { kegiatanId: "k2" })).toBe(false);
    expect(can(reka, "presensi.sesi", {})).toBe(false);
  });

  it("izin self: hanya data milik sendiri; Anggota tanpa profil tidak lolos dengan scope", () => {
    const a = subjek("Anggota", { anggotaId: "a1" });
    expect(can(a, "anggota.baca", { anggotaId: "a1" })).toBe(true);
    expect(can(a, "anggota.baca", { anggotaId: "a2" })).toBe(false);
    expect(can(subjek("Anggota"), "anggota.baca", { anggotaId: "a1" })).toBe(false);
  });

  it("gabungan Peran: izin dari salah satu Peran cukup", () => {
    const ketuaAnggota: AuthzSubject = {
      assignments: [
        { role: "Ketua_DR", bidangId: null, bidangKode: null },
        { role: "Anggota", bidangId: null, bidangKode: null },
      ],
      anggotaId: "a1",
      kegiatanIds: [],
    };
    expect(can(ketuaAnggota, "proker.sahkan")).toBe(true);
    expect(can(ketuaAnggota, "presensi.diri", { anggotaId: "a1" })).toBe(true);
    expect(can(ketuaAnggota, "akun.kelola")).toBe(false);
  });

  it("guard() melempar ForbiddenError berstatus 403 membawa izin yang ditolak", () => {
    expect(() => guard(subjek("Anggota"), "akun.kelola")).toThrow(ForbiddenError);
    try {
      guard(subjek("Anggota"), "akun.kelola");
    } catch (e) {
      expect((e as ForbiddenError).status).toBe(403);
      expect((e as ForbiddenError).permission).toBe("akun.kelola");
    }
    expect(() => guard(subjek("Admin_Sistem"), "akun.kelola")).not.toThrow();
  });
});

describe("akses portal (Req 2.4)", () => {
  it("Anggota hanya Portal_Anggota; Pembina hanya Portal_Pembina", () => {
    expect(portalsFor({ roles: ["Anggota"] })).toEqual(["anggota"]);
    expect(portalsFor({ roles: ["Pembina"] })).toEqual(["pembina"]);
    expect(canAccessPortal(["Anggota"], "pengurus")).toBe(false);
    expect(canAccessPortal(["Anggota"], "pembina")).toBe(false);
  });

  it("Ketua_DR + Anggota memiliki pemilih portal Anggota dan Pengurus", () => {
    const p = portalsFor({ roles: ["Ketua_DR", "Anggota"] });
    expect(p).toContain("anggota");
    expect(p).toContain("pengurus");
    expect(p).not.toContain("pembina");
  });

  it("portalForPath memetakan prefiks dan mengabaikan halaman publik", () => {
    expect(portalForPath("/pengurus/keuangan")).toBe("pengurus");
    expect(portalForPath("/anggota")).toBe("anggota");
    expect(portalForPath("/pembina/audit")).toBe("pembina");
    expect(portalForPath("/anggotax")).toBeNull();
    expect(portalForPath("/login")).toBeNull();
  });

  it("postLoginPath: next aman dipakai bila portalnya diizinkan, selain itu portal utama", () => {
    expect(postLoginPath(["Bendahara", "Anggota"], "/pengurus/keuangan")).toBe("/pengurus/keuangan");
    expect(postLoginPath(["Anggota"], "/pengurus/keuangan")).toBe("/anggota");
    expect(postLoginPath(["Anggota"], "//evil.example")).toBe("/anggota");
    expect(postLoginPath(["Anggota"], "https://evil.example")).toBe("/anggota");
    expect(postLoginPath(["Anggota"], "/\\evil.example")).toBe("/anggota");
    expect(postLoginPath([], "/anggota")).toBe("/akses-ditolak");
  });
});

describe("akun demo", () => {
  it("setiap akun demo punya portal utama yang diizinkan perannya dan email unik", () => {
    const emails = new Set<string>();
    for (const u of DEMO_USERS) {
      expect(emails.has(u.email)).toBe(false);
      emails.add(u.email);
      const s = demoSessionUser(u);
      const portal = primaryPortal(s.roles);
      expect(portal, u.email).not.toBeNull();
      expect(canAccessPortal(s.roles, portal!), u.email).toBe(true);
    }
  });

  it("portal utama sesuai README: pembina, pengurus, anggota", () => {
    const utama = (email: string) => primaryPortal(demoSessionUser(DEMO_USERS.find((u) => u.email.startsWith(email))!).roles);
    expect(utama("pembina@")).toBe("pembina");
    expect(utama("ketua@")).toBe("pengurus");
    expect(utama("admin@")).toBe("pengurus");
    expect(utama("anggota@")).toBe("anggota");
    expect(utama("reka@")).toBe("anggota");
  });

  it("Kepala_Bidang Huminfo mendapat bidangId Huminfo; Kepala_Bidang PPM tidak", () => {
    const hum = demoSessionUser(DEMO_USERS.find((u) => u.email.startsWith("kabid.huminfo@"))!);
    const ppm = demoSessionUser(DEMO_USERS.find((u) => u.email.startsWith("kabid.ppm@"))!);
    expect(can(hum, "desain.kelola")).toBe(true);
    expect(can(ppm, "desain.kelola")).toBe(false);
    expect(can(ppm, "desain.ajukan")).toBe(true);
  });
});
