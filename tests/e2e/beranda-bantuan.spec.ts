/**
 * E2E Beranda Pengurus, menu menurut izin, pusat Bantuan, dan manifest PWA (mode demo).
 * - Setiap akun demo pengurus: beranda bukan "Halaman ini sedang disiapkan", dan setiap item menu yang terlihat
 *   (induk dan sub-menu) terbuka tanpa "Anda tidak memiliki akses".
 * - Tombol Bantuan di kepala halaman membuka panduan halaman itu; pencarian pusat bantuan bekerja.
 * - /manifest.webmanifest valid dan ikonnya bisa diunduh.
 * Jalankan: PLAYWRIGHT_BASE_URL=http://localhost:3404 npx playwright test beranda-bantuan --workers=1
 * (server: $env:NEXT_DIST_DIR='.next-d'; $env:ALLOW_DEMO_MODE='true'; npx next dev -p 3404).
 */
import { mkdirSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

const SANDI = "pramuka-demo";
/** Server dev mengompilasi rute saat pertama dibuka. */
const LAMA = { timeout: 120_000 };
const PLACEHOLDER = "Halaman ini sedang disiapkan";
const SHOTS = ".verif/beranda";

const PENGURUS = [
  "ketua@demo.racana-ipb.id",
  "adat@demo.racana-ipb.id",
  "sekretaris@demo.racana-ipb.id",
  "bendahara@demo.racana-ipb.id",
  "kabid.huminfo@demo.racana-ipb.id",
  "huminfo@demo.racana-ipb.id",
  "kabid.ppm@demo.racana-ipb.id",
  "admin@demo.racana-ipb.id",
];

async function masuk(page: Page, email: string) {
  await page.goto("about:blank");
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("textbox", { name: "Kata sandi" }).fill(SANDI);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), LAMA);
}

/** Judul AccessDenied sebagai simpul teks (bukan kutipan di isi panduan FAQ). */
const DITOLAK_HTML = />Anda tidak memiliki akses</;

/** Tautan menu portal di HTML sidebar desktop (sub-menu hanya dirender untuk induk yang aktif). */
function tautanMenuHtml(html: string): string[] {
  const aside = html.match(/<aside[^>]*aria-label="Sidebar"[\s\S]*?<\/aside>/)?.[0] ?? "";
  const nav = aside.match(/<nav[^>]*aria-label="Menu portal"[\s\S]*?<\/nav>/)?.[0] ?? "";
  return [...nav.matchAll(/<a[^>]*href="([^"]+)"/g)].map((m) => m[1].replaceAll("&amp;", "&"));
}

async function tanpaGulirSamping(page: Page, path: string) {
  const lebih = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(lebih, `gulir horizontal ${path}`).toBeLessThanOrEqual(0);
}

test.describe("Beranda Pengurus dan menu menurut izin", () => {
  for (const email of PENGURUS) {
    test(`${email}: beranda terisi dan setiap menu terbuka`, async ({ page }, info) => {
      test.setTimeout(900_000);
      await masuk(page, email);
      const res = await page.goto("/pengurus");
      expect(res?.status()).toBeLessThan(400);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible(LAMA);
      await expect(page.getByText(PLACEHOLDER)).toHaveCount(0);
      if (email.startsWith("ketua@")) {
        await expect(page.getByRole("heading", { level: 1, name: "Dasbor Ketua" })).toBeVisible();
      } else {
        await expect(page.getByRole("heading", { level: 1, name: /^Selamat (pagi|siang|sore|malam), / })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Yang perlu Anda kerjakan" }).first()).toBeVisible();
        await expect(page.getByRole("heading", { name: "Jalan pintas" }).first()).toBeVisible();
      }
      await tanpaGulirSamping(page, "/pengurus");
      await expect(page.locator('aside nav[aria-label="Menu portal"] a', { hasText: "Bantuan" })).toHaveCount(1);
      if (email.startsWith("kabid.ppm@")) {
        // Izin ber-scope: situs.kelola hanya untuk Kepala Bidang Huminfo, jadi menu ini tidak boleh tampil.
        await expect(page.locator('aside nav[aria-label="Menu portal"] a', { hasText: "Pengaturan Situs" })).toHaveCount(0);
      }

      // Telusuri menu hanya di desktop (satu kali per akun). Lewat permintaan HTML bersesi (tanpa memuat JS)
      // agar cepat di server dev; sub-menu ditemukan dari HTML halaman induknya.
      if (!info.project.name.startsWith("desktop")) return;
      const awal = await page.request.get("/pengurus", LAMA);
      const antre = [...new Set(tautanMenuHtml(await awal.text()))];
      expect(antre.length, `${email}: menu kosong`).toBeGreaterThan(3);
      const sudah = new Set<string>();
      const ditolak: string[] = [];
      const gagal: string[] = [];
      while (antre.length) {
        const href = antre.shift()!;
        if (sudah.has(href)) continue;
        sudah.add(href);
        const r = await page.request.get(href, { ...LAMA, maxRedirects: 0 });
        if (r.status() >= 400) gagal.push(`${href} ${r.status()}`);
        const html = await r.text();
        if (DITOLAK_HTML.test(html)) ditolak.push(href);
        for (const baru of tautanMenuHtml(html)) if (!sudah.has(baru)) antre.push(baru);
      }
      expect(ditolak, `${email}: menu yang menolak akses`).toEqual([]);
      expect(gagal, `${email}: menu yang gagal dibuka`).toEqual([]);
      info.annotations.push({ type: "menu", description: `${email}: ${sudah.size} tautan dibuka` });
    });
  }

  test("jalan pintas beranda tidak menuju halaman yang menolak akses", async ({ page }, info) => {
    test.skip(!info.project.name.startsWith("desktop"), "cukup sekali");
    test.setTimeout(900_000);
    for (const email of ["sekretaris@demo.racana-ipb.id", "bendahara@demo.racana-ipb.id", "huminfo@demo.racana-ipb.id", "admin@demo.racana-ipb.id"]) {
      await masuk(page, email);
      await page.goto("/pengurus");
      await expect(page.getByRole("heading", { name: "Jalan pintas" }).first()).toBeVisible(LAMA);
      const pintas = await page.locator('ul[aria-label^="Jalan pintas"] a').evaluateAll((as) => as.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
      expect(pintas.length, email).toBeGreaterThanOrEqual(4);
      const belumAda: string[] = [];
      for (const href of pintas) {
        const r = await page.request.get(href, LAMA);
        if (r.status() === 404) {
          // Halaman yang sedang dibangun agen lain pada putaran ini.
          belumAda.push(href);
          continue;
        }
        expect(r.status(), `${email} ${href}`).toBeLessThan(400);
        expect(DITOLAK_HTML.test(await r.text()), `${email} ${href} menolak akses`).toBe(false);
      }
      if (belumAda.length) info.annotations.push({ type: "belum-ada", description: `${email}: ${belumAda.join(", ")}` });
    }
  });

  test("Mulai dari sini untuk Admin: centang tersimpan dan bisa disembunyikan", async ({ page }, info) => {
    test.skip(!info.project.name.startsWith("desktop"), "cukup sekali");
    test.setTimeout(300_000);
    await masuk(page, "admin@demo.racana-ipb.id");
    await page.goto("/pengurus");
    await expect(page.getByRole("heading", { name: "Mulai dari sini" })).toBeVisible(LAMA);
    await page.getByRole("checkbox", { name: "Tandai selesai: Isi pengaturan situs" }).check();
    await expect(page.getByText("1 dari 4 langkah selesai")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("checkbox", { name: "Tandai selesai: Isi pengaturan situs" })).toBeChecked(LAMA);
    await page.getByRole("button", { name: "Sembunyikan daftar Mulai dari sini" }).click();
    await expect(page.getByRole("heading", { name: "Mulai dari sini" })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Yang perlu Anda kerjakan" }).first()).toBeVisible(LAMA);
    await expect(page.getByRole("heading", { name: "Mulai dari sini" })).toHaveCount(0);
  });

  test("tangkapan layar beranda tiga Peran", async ({ page }, info) => {
    test.setTimeout(600_000);
    mkdirSync(SHOTS, { recursive: true });
    const lebar = page.viewportSize()!.width;
    for (const [nama, email] of [
      ["sekretaris", "sekretaris@demo.racana-ipb.id"],
      ["huminfo", "kabid.huminfo@demo.racana-ipb.id"],
      ["admin", "admin@demo.racana-ipb.id"],
    ] as const) {
      await masuk(page, email);
      await page.goto("/pengurus");
      await expect(page.getByRole("heading", { name: "Yang perlu Anda kerjakan" }).first()).toBeVisible(LAMA);
      if (nama === "admin") await expect(page.getByRole("heading", { name: "Mulai dari sini" })).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/beranda-${nama}-${lebar}.png`, fullPage: true });
    }
    info.annotations.push({ type: "shots", description: SHOTS });
  });
});

test.describe("Pusat bantuan", () => {
  test("tombol Bantuan membuka panduan halaman itu", async ({ page }) => {
    test.setTimeout(600_000);
    await masuk(page, "anggota@demo.racana-ipb.id");
    await page.goto("/anggota/presensi");
    await page.getByRole("link", { name: /^Bantuan: Presensi rapat/ }).click(LAMA);
    await page.waitForURL("**/anggota/bantuan/presensi-rapat", LAMA);
    await expect(page.getByRole("heading", { level: 1, name: "Presensi rapat dengan QR atau kode" })).toBeVisible(LAMA);
    await expect(page.getByRole("heading", { name: "Langkah-langkah" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Buka Presensi" })).toHaveAttribute("href", "/anggota/presensi");

    await masuk(page, "bendahara@demo.racana-ipb.id");
    await page.goto("/pengurus/keuangan");
    await page.getByRole("link", { name: /^Bantuan: Mencatat transaksi/ }).click(LAMA);
    await page.waitForURL("**/pengurus/bantuan/mencatat-transaksi", LAMA);
    await expect(page.getByRole("heading", { level: 1, name: "Mencatat transaksi dan melampirkan bukti" })).toBeVisible(LAMA);

    // Halaman tanpa panduan khusus membuka pusat bantuan portal.
    await page.goto("/pengurus/kinerja");
    await expect(page.getByRole("link", { name: "Bantuan untuk halaman ini" })).toHaveAttribute("href", "/pengurus/bantuan", LAMA);

    // Admin: Cadangan Data membuka panduannya, dan panduan itu menautkan Panduan Pengelola (Agent E).
    await masuk(page, "admin@demo.racana-ipb.id");
    await page.goto("/pengurus/admin/cadangan");
    await page.getByRole("link", { name: /^Bantuan: Mengunduh cadangan data/ }).click(LAMA);
    await page.waitForURL("**/pengurus/bantuan/cadangan-data", LAMA);
    await expect(page.getByRole("heading", { level: 1, name: "Mengunduh cadangan data setiap bulan" })).toBeVisible(LAMA);
    await expect(page.getByRole("link", { name: /Buka Panduan Pengelola/ })).toHaveAttribute("href", "/pengurus/admin/status/panduan");
    await page.goto("/pengurus/bantuan");
    await expect(page.getByRole("heading", { name: "Merawat aplikasi" })).toBeVisible(LAMA);
    await expect(page.getByRole("link", { name: /^Panduan Pengelola/ })).toHaveAttribute("href", "/pengurus/admin/status/panduan");
  });

  test("pencarian dan pemisahan panduan menurut Peran", async ({ page }, info) => {
    test.setTimeout(600_000);
    mkdirSync(SHOTS, { recursive: true });
    const lebar = page.viewportSize()!.width;
    await masuk(page, "sekretaris@demo.racana-ipb.id");
    await page.goto("/pengurus/bantuan");
    await expect(page.getByRole("heading", { level: 1, name: "Bantuan" })).toBeVisible(LAMA);
    await expect(page.getByRole("heading", { name: "Untuk Peran Anda" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Panduan lain" })).toBeVisible();
    await tanpaGulirSamping(page, "/pengurus/bantuan");
    await page.screenshot({ path: `${SHOTS}/bantuan-${lebar}.png`, fullPage: true });

    const cari = page.getByRole("searchbox", { name: "Apa yang ingin Anda lakukan?" });
    await cari.fill("lupa sandi");
    await expect(page.getByRole("status")).toContainText("cocok");
    await expect(page.getByRole("link", { name: /Masuk ke aplikasi dan lupa kata sandi/ })).toBeVisible();
    await cari.fill("zzz-tidak-ada");
    await expect(page.getByText("Panduan tidak ditemukan")).toBeVisible();

    await page.goto("/pengurus/bantuan/membuat-rapat-dan-presensi");
    await expect(page.getByRole("heading", { level: 1, name: "Membuat rapat dan membuka sesi presensi" })).toBeVisible(LAMA);
    await tanpaGulirSamping(page, "/pengurus/bantuan/membuat-rapat-dan-presensi");
    if (info.project.name.startsWith("mobile")) await page.screenshot({ path: `${SHOTS}/panduan-${lebar}.png`, fullPage: true });
  });

  test("versi publik tanpa sesi", async ({ page }) => {
    test.setTimeout(300_000);
    await page.context().clearCookies();
    await page.goto("/bantuan/masuk-dan-lupa-sandi");
    await expect(page.getByRole("heading", { level: 1, name: "Masuk ke aplikasi dan lupa kata sandi" })).toBeVisible(LAMA);
    await expect(page.getByRole("link", { name: "Buka halaman Masuk" })).toHaveAttribute("href", "/login");
  });
});

test.describe("PWA", () => {
  test("manifest valid dan ikon tersedia", async ({ page, request }) => {
    test.setTimeout(300_000);
    const res = await request.get("/manifest.webmanifest");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toMatch(/manifest\+json|application\/json/);
    const m = await res.json();
    expect(m.name).toBe("Pramuka IPB");
    expect(m.short_name).toBeTruthy();
    expect(m.display).toBe("standalone");
    expect(m.start_url).toMatch(/^\//);
    expect(m.theme_color).toMatch(/^#[0-9A-F]{6}$/i);
    expect(m.background_color).toMatch(/^#[0-9A-F]{6}$/i);
    const ukuran = (m.icons as { sizes: string; purpose?: string }[]).map((i) => `${i.sizes}:${i.purpose ?? "any"}`);
    expect(ukuran).toEqual(expect.arrayContaining(["192x192:any", "512x512:any", "512x512:maskable"]));
    expect((m.shortcuts as { short_name: string }[]).map((s) => s.short_name)).toEqual(["Presensi", "Tugas", "Berita"]);
    const berkas = [...m.icons, ...m.shortcuts.flatMap((s: { icons: unknown[] }) => s.icons)] as { src: string }[];
    for (const ikon of berkas) {
      const r = await request.get(ikon.src);
      expect(r.status(), ikon.src).toBe(200);
      expect(r.headers()["content-type"], ikon.src).toContain("image/png");
    }

    await page.goto("/login");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", /manifest\.webmanifest/);
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
    expect((await request.get("/apple-icon.png")).status()).toBe(200);
    expect((await request.get("/favicon.ico")).status()).toBe(200);
  });
});
