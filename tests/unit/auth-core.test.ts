import { describe, expect, it } from "vitest";
import { INITIAL_LOCKOUT, isLocked, LOCK_DURATION_MS, recordFailure, recordSuccess } from "@/lib/auth/lockout";
import { createResetToken, RESET_TTL_MS, verifyResetToken } from "@/lib/auth/reset-token";
import { checkActivityToken, createActivityToken, IDLE_TIMEOUT_MS } from "@/lib/auth/session-tokens";
import { signToken, verifyToken } from "@/lib/auth/signed-token";
import { can } from "@/lib/authz/can";
import { postLoginPath, primaryPortal } from "@/lib/authz/portals";
import type { AuthzSubject } from "@/lib/authz/can";
import { validateUpload } from "@/lib/validation/upload";

const SECRET = "rahasia-uji-minimal-tiga-puluh-dua-karakter!!";
const MIN = 60_000;

describe("penguncian login (Req 1.3)", () => {
  it("mengunci setelah 5 gagal dalam 15 menit, selama 15 menit", () => {
    const t0 = new Date("2026-01-01T00:00:00Z");
    let s = INITIAL_LOCKOUT;
    for (let i = 0; i < 4; i++) s = recordFailure(s, new Date(t0.getTime() + i * MIN));
    expect(isLocked(s, new Date(t0.getTime() + 4 * MIN))).toBe(false);
    const t5 = new Date(t0.getTime() + 5 * MIN);
    s = recordFailure(s, t5);
    expect(isLocked(s, t5)).toBe(true);
    expect(isLocked(s, new Date(t5.getTime() + LOCK_DURATION_MS - 1))).toBe(true);
    expect(isLocked(s, new Date(t5.getTime() + LOCK_DURATION_MS))).toBe(false);
  });

  it("jendela dimulai ulang bila kegagalan berjarak > 15 menit", () => {
    const t0 = new Date("2026-01-01T00:00:00Z");
    let s = INITIAL_LOCKOUT;
    for (let i = 0; i < 4; i++) s = recordFailure(s, new Date(t0.getTime() + i * MIN));
    s = recordFailure(s, new Date(t0.getTime() + 16 * MIN));
    expect(s.failCount).toBe(1);
    expect(s.lockedUntil).toBeNull();
  });

  it("login berhasil mengosongkan penghitung", () => {
    expect(recordSuccess()).toEqual(INITIAL_LOCKOUT);
  });
});

describe("token bertanda tangan", () => {
  it("menolak payload yang diubah", async () => {
    const token = await signToken({ sub: "a" }, SECRET);
    const [, sig] = token.split(".");
    const forged = `${Buffer.from(JSON.stringify({ sub: "b" })).toString("base64url")}.${sig}`;
    expect(await verifyToken(token, SECRET)).toEqual({ sub: "a" });
    expect(await verifyToken(forged, SECRET)).toBeNull();
    expect(await verifyToken(token, `${SECRET}x`)).toBeNull();
  });

  it("sesi berakhir setelah 7 hari tanpa aktivitas (Req 1.5)", async () => {
    const now = Date.UTC(2026, 0, 1);
    const token = await createActivityToken("u1", now, SECRET);
    expect((await checkActivityToken(token, "u1", now + IDLE_TIMEOUT_MS, SECRET)).status).toBe("valid");
    expect((await checkActivityToken(token, "u1", now + IDLE_TIMEOUT_MS + 1, SECRET)).status).toBe("expired");
    expect((await checkActivityToken(token, "u2", now, SECRET)).status).toBe("invalid");
    expect((await checkActivityToken(undefined, "u1", now, SECRET)).status).toBe("invalid");
  });

  it("tautan reset berlaku 60 menit dan sekali pakai (Req 1.4)", async () => {
    const now = Date.UTC(2026, 0, 1);
    const token = await createResetToken("u1", now, SECRET, "n1");
    const used = new Set<string>();
    expect(await verifyResetToken(token, now + RESET_TTL_MS, SECRET, (n) => used.has(n))).toEqual({ ok: true, userId: "u1", nonce: "n1" });
    expect(await verifyResetToken(token, now + RESET_TTL_MS + 1, SECRET, (n) => used.has(n))).toEqual({ ok: false, reason: "expired" });
    used.add("n1");
    expect(await verifyResetToken(token, now, SECRET, (n) => used.has(n))).toEqual({ ok: false, reason: "used" });
  });
});

describe("RBAC dasar", () => {
  const kabid: AuthzSubject = { assignments: [{ role: "Kepala_Bidang", bidangId: "b1", bidangKode: "ppm" }], anggotaId: "a1", kegiatanIds: [] };

  it("Kepala_Bidang hanya menulis data bidangnya (Req 2.6)", () => {
    expect(can(kabid, "rapat.kelola", { bidangId: "b1" })).toBe(true);
    expect(can(kabid, "rapat.kelola", { bidangId: "b2" })).toBe(false);
    expect(can(kabid, "rapat.kelola", {})).toBe(false);
    expect(can(kabid, "desain.kelola")).toBe(false);
  });

  it("redirect pasca-login ke portal Peran utama dan menolak next eksternal", () => {
    expect(primaryPortal(["Anggota", "Ketua_DR"])).toBe("pengurus");
    expect(primaryPortal(["Pembina"])).toBe("pembina");
    expect(postLoginPath(["Anggota"], "//evil.example")).toBe("/anggota");
    expect(postLoginPath(["Anggota"], "/pengurus/keuangan")).toBe("/anggota");
    expect(postLoginPath(["Anggota"], "/anggota/presensi")).toBe("/anggota/presensi");
  });
});

describe("validasi unggah (Req 17.7, 26.6)", () => {
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]);
  it("menerima PDF ≤ 5 MB untuk bukti dan menolak yang lebih besar", () => {
    expect(validateUpload("bukti", { name: "nota.pdf", size: 1000 }, pdf).ok).toBe(true);
    expect(validateUpload("bukti", { name: "nota.pdf", size: 5 * 1024 * 1024 + 1 }, pdf).ok).toBe(false);
  });
  it("menolak isi yang tidak cocok dengan ekstensi", () => {
    expect(validateUpload("bukti", { name: "nota.png", size: 1000 }, pdf).ok).toBe(false);
    expect(validateUpload("bukti", { name: "laporan.docx", size: 1000 }, new Uint8Array([0x50, 0x4b, 0x03, 0x04])).ok).toBe(false);
    expect(validateUpload("dokumen", { name: "laporan.docx", size: 1000 }, new Uint8Array([0x50, 0x4b, 0x03, 0x04])).ok).toBe(true);
  });
});
