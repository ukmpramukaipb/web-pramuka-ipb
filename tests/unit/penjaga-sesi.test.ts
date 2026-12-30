/**
 * Batas idle 30 menit: detak PenjagaSesi lewat middleware (memperpanjang sesi yang sah, tidak menghidupkan sesi yang
 * kedaluwarsa), request portal setelah 30 menit, dan logika keputusan klien yang murni.
 */
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { DEMO_USERS } from "@/lib/auth/demo-users";
import {
  bacaAktivitasBersama,
  HEADER_ALASAN_SESI,
  JALUR_DETAK,
  type KeadaanPenjaga,
  putuskanPenjaga,
  SELANG_DETAK_MS,
  urlMasukSetelahSesi,
} from "@/lib/auth/penjaga-sesi";
import {
  ACTIVITY_COOKIE,
  checkActivityToken,
  createActivityToken,
  createDemoSessionToken,
  DEMO_SESSION_COOKIE,
  IDLE_TIMEOUT_MS,
  markerCookieOptions,
  sessionCookieOptions,
} from "@/lib/auth/session-tokens";
import { PENANDA_MASUK } from "@/lib/auth/sesi-publik";
import { authMode, authSecret } from "@/lib/env";
import { config, middleware } from "@/middleware";

const MENIT = 60_000;
const SEKARANG = Date.UTC(2026, 11, 1, 4, 0, 0);
const SEKRETARIS = DEMO_USERS.find((u) => u.email === "sekretaris@demo.racana-ipb.id")!;

beforeAll(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(SEKARANG);
});
afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});
afterEach(() => vi.setSystemTime(SEKARANG));

/** Cookie sesi demo + cookie aktivitas dengan aktivitas terakhir `aktifMs`. */
async function cookieSesi(aktifMs: number): Promise<string> {
  const secret = authSecret();
  const demo = await createDemoSessionToken(SEKRETARIS.id, aktifMs, secret);
  const aktif = await createActivityToken(SEKRETARIS.id, aktifMs, secret);
  return `${DEMO_SESSION_COOKIE}=${demo}; ${ACTIVITY_COOKIE}=${aktif}; ${PENANDA_MASUK}=1`;
}

function permintaan(path: string, init: { method?: string; cookie?: string; headers?: Record<string, string> } = {}) {
  const headers = new Headers(init.headers);
  if (init.cookie) headers.set("cookie", init.cookie);
  return new NextRequest(new URL(path, "http://localhost:3000"), { method: init.method ?? "GET", headers });
}

describe("batas idle 30 menit", () => {
  it("berjalan pada mode demo", () => {
    expect(authMode()).toBe("demo");
  });

  it("satu konstanta 30 menit; umur cookie aktivitas dan penanda masuk sama dengan batas", () => {
    expect(IDLE_TIMEOUT_MS).toBe(30 * MENIT);
    expect(sessionCookieOptions().maxAge).toBe(30 * 60);
    expect(markerCookieOptions().maxAge).toBe(30 * 60);
  });

  it("request portal setelah lewat 30 menit diarahkan ke /login?alasan=sesi-berakhir dan cookie sesi dihapus", async () => {
    const res = await middleware(permintaan("/anggota/presensi?tab=riwayat", { cookie: await cookieSesi(SEKARANG - 30 * MENIT - 1) }));
    expect(res.status).toBe(307);
    const tujuan = new URL(res.headers.get("location")!);
    expect(tujuan.pathname).toBe("/login");
    expect(tujuan.searchParams.get("alasan")).toBe("sesi-berakhir");
    expect(tujuan.searchParams.get("next")).toBe("/anggota/presensi?tab=riwayat");
    expect(res.cookies.get(ACTIVITY_COOKIE)?.value).toBe("");
    expect(res.cookies.get(DEMO_SESSION_COOKIE)?.value).toBe("");
  });

  it("tepat 30 menit masih sah; navigasi portal memperpanjang cookie aktivitas dan cookie sesi demo", async () => {
    const res = await middleware(permintaan("/anggota", { cookie: await cookieSesi(SEKARANG - 30 * MENIT) }));
    expect(res.headers.get("location")).toBeNull();
    const aktif = res.cookies.get(ACTIVITY_COOKIE);
    expect(aktif?.maxAge).toBe(30 * 60);
    expect(await checkActivityToken(aktif?.value, SEKRETARIS.id, SEKARANG, authSecret())).toEqual({ status: "valid", lastActiveMs: SEKARANG });
    expect(res.cookies.get(DEMO_SESSION_COOKIE)?.maxAge).toBe(30 * 60);
    expect(res.cookies.get(PENANDA_MASUK)?.value).toBe("1");
  });

  it("panggilan Server Action di latar (header Next-Action) tidak dihitung aktivitas", async () => {
    const res = await middleware(permintaan("/anggota", { method: "POST", cookie: await cookieSesi(SEKARANG - 10 * MENIT), headers: { "next-action": "abc123" } }));
    expect(res.headers.get("location")).toBeNull();
    expect(res.cookies.get(ACTIVITY_COOKIE)).toBeUndefined();
  });
});

describe(`detak ${JALUR_DETAK}`, () => {
  it("terdaftar di matcher middleware", () => {
    expect(config.matcher).toContain(JALUR_DETAK);
  });

  it("memperpanjang sesi yang masih sah: 204 tanpa isi, no-store, cookie aktivitas baru bertanggal sekarang", async () => {
    const res = await middleware(permintaan(JALUR_DETAK, { method: "POST", cookie: await cookieSesi(SEKARANG - 20 * MENIT) }));
    expect(res.status).toBe(204);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toBe("");
    const aktif = res.cookies.get(ACTIVITY_COOKIE);
    expect(aktif?.httpOnly).toBe(true);
    expect(aktif?.maxAge).toBe(30 * 60);
    expect(await checkActivityToken(aktif?.value, SEKRETARIS.id, SEKARANG, authSecret())).toEqual({ status: "valid", lastActiveMs: SEKARANG });
    expect(res.cookies.get(DEMO_SESSION_COOKIE)?.maxAge).toBe(30 * 60);
    // 25 menit kemudian sesi masih sah karena detak tadi.
    expect((await checkActivityToken(aktif?.value, SEKRETARIS.id, SEKARANG + 25 * MENIT, authSecret())).status).toBe("valid");
  });

  it("tidak menghidupkan sesi yang sudah lewat 30 menit: 401, alasan sesi-berakhir, cookie sesi dihapus", async () => {
    const res = await middleware(permintaan(JALUR_DETAK, { method: "POST", cookie: await cookieSesi(SEKARANG - 31 * MENIT) }));
    expect(res.status).toBe(401);
    expect(res.headers.get(HEADER_ALASAN_SESI)).toBe("sesi-berakhir");
    expect(res.cookies.get(ACTIVITY_COOKIE)?.value).toBe("");
    expect(res.cookies.get(DEMO_SESSION_COOKIE)?.value).toBe("");
    expect(res.cookies.get(PENANDA_MASUK)?.value).toBe("");
  });

  it("tanpa sesi: 401 dan tidak ada cookie aktivitas baru", async () => {
    const res = await middleware(permintaan(JALUR_DETAK, { method: "POST" }));
    expect(res.status).toBe(401);
    expect(res.cookies.get(ACTIVITY_COOKIE)).toBeUndefined();
  });

  it("cookie aktivitas milik akun lain atau rusak ditolak", async () => {
    const secret = authSecret();
    const demo = await createDemoSessionToken(SEKRETARIS.id, SEKARANG, secret);
    const asing = await createActivityToken("akun-lain", SEKARANG, secret);
    const res = await middleware(permintaan(JALUR_DETAK, { method: "POST", cookie: `${DEMO_SESSION_COOKIE}=${demo}; ${ACTIVITY_COOKIE}=${asing}` }));
    expect(res.status).toBe(401);
    expect(res.cookies.get(ACTIVITY_COOKIE)?.value).toBe("");
  });

  it("DELETE mengakhiri sesi perangkat ini (204, cookie sesi dihapus)", async () => {
    const res = await middleware(permintaan(JALUR_DETAK, { method: "DELETE", cookie: await cookieSesi(SEKARANG - MENIT) }));
    expect(res.status).toBe(204);
    expect(res.cookies.get(ACTIVITY_COOKIE)?.value).toBe("");
    expect(res.cookies.get(DEMO_SESSION_COOKIE)?.value).toBe("");
  });

  it("metode lain ditolak 405", async () => {
    const res = await middleware(permintaan(JALUR_DETAK, { cookie: await cookieSesi(SEKARANG) }));
    expect(res.status).toBe(405);
    expect(res.cookies.get(ACTIVITY_COOKIE)).toBeUndefined();
  });
});

describe("keputusan PenjagaSesi (murni)", () => {
  const t0 = SEKARANG;
  const dasar = (ubah: Partial<KeadaanPenjaga>): KeadaanPenjaga => ({ sekarang: t0, aktivitasTerakhir: t0, interaksiTerakhir: t0, detakTerakhir: t0, terlihat: true, ...ubah });

  it("kembali setelah 31 menit tanpa aktivitas → akhiri, juga bila halaman tersembunyi", () => {
    expect(putuskanPenjaga(dasar({ sekarang: t0 + 31 * MENIT }))).toBe("akhiri");
    expect(putuskanPenjaga(dasar({ sekarang: t0 + 31 * MENIT, terlihat: false }))).toBe("akhiri");
    expect(putuskanPenjaga(dasar({ sekarang: t0 + 30 * MENIT }))).not.toBe("akhiri");
  });

  it("aktivitas di tab lain menjaga tab ini", () => {
    expect(putuskanPenjaga(dasar({ sekarang: t0 + 31 * MENIT, aktivitasTerakhir: t0 + 20 * MENIT }))).toBe("diam");
  });

  it("detak hanya bila terlihat, ada interaksi sejak detak terakhir, dan sudah 4 menit", () => {
    const interaksi = { interaksiTerakhir: t0 + MENIT, aktivitasTerakhir: t0 + MENIT };
    expect(putuskanPenjaga(dasar({ ...interaksi, sekarang: t0 + SELANG_DETAK_MS }))).toBe("detak");
    expect(putuskanPenjaga(dasar({ ...interaksi, sekarang: t0 + SELANG_DETAK_MS - 1 }))).toBe("diam");
    expect(putuskanPenjaga(dasar({ ...interaksi, sekarang: t0 + SELANG_DETAK_MS, terlihat: false }))).toBe("diam");
    // Tanpa interaksi baru (detak sendiri tidak dihitung interaksi) → tidak ada detak lagi.
    expect(putuskanPenjaga(dasar({ sekarang: t0 + 10 * MENIT, aktivitasTerakhir: t0 + 9 * MENIT, interaksiTerakhir: t0, detakTerakhir: t0 }))).toBe("diam");
  });

  it("mengetik risalah 40 menit: detak tiap 4 menit menjaga sesi tetap hidup", () => {
    let detak = t0;
    let jumlah = 0;
    for (let menit = 1; menit <= 40; menit++) {
      const sekarang = t0 + menit * MENIT;
      const k = putuskanPenjaga({ sekarang, aktivitasTerakhir: sekarang, interaksiTerakhir: sekarang, detakTerakhir: detak, terlihat: true });
      expect(k).not.toBe("akhiri");
      if (k === "detak") {
        detak = sekarang;
        jumlah++;
      }
    }
    expect(jumlah).toBe(10);
  });

  it("nilai localStorage dibaca aman", () => {
    expect(bacaAktivitasBersama(String(t0), t0)).toBe(t0);
    expect(bacaAktivitasBersama(null, t0)).toBeNull();
    expect(bacaAktivitasBersama("bukan-angka", t0)).toBeNull();
    expect(bacaAktivitasBersama(String(t0 + 10 * MENIT), t0)).toBeNull();
  });

  it("alamat halaman masuk membawa alasan dan jalur kembali di situs ini saja", () => {
    expect(urlMasukSetelahSesi("sesi-berakhir", "/pengurus/rapat/1/risalah?x=1")).toBe("/login?next=%2Fpengurus%2Frapat%2F1%2Frisalah%3Fx%3D1&alasan=sesi-berakhir");
    expect(urlMasukSetelahSesi(null, "//evil.example")).toBe("/login");
  });
});
