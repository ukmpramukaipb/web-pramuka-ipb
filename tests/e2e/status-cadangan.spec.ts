/**
 * E2E Status Sistem dan Cadangan Data (mode demo): Admin membuka Status Sistem, mengirim email uji (demo: tidak dikirim,
 * dilaporkan jujur), membuka panduan, mengunduh ZIP cadangan dan memeriksa isinya. Juga spanduk situs demonstrasi dan
 * noindex di halaman publik. Tanpa gulir horizontal dan tanpa galat konsol pada 360 px dan 1440 px.
 * Jalankan: PLAYWRIGHT_BASE_URL=http://localhost:3405 npx playwright test status-cadangan --workers=1
 * (server: $env:NEXT_DIST_DIR='.next-e'; $env:ALLOW_DEMO_MODE='true'; npx next dev -p 3405).
 */
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { bacaZip } from "../../lib/services/sistem/zip";
import { rasHidrasiHulu } from "./galat";

const SANDI = "pramuka-demo";
/** Server dev mengompilasi rute saat pertama dibuka; beri waktu lebih untuk elemen pertama setelah navigasi. */
const LAMA = { timeout: 120_000 };
const SPANDUK = /Situs demonstrasi .* data tidak disimpan\. Jangan isi data pribadi asli\./;

async function masuk(page: Page, email: string) {
  await page.goto("about:blank");
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("textbox", { name: "Kata sandi" }).fill(SANDI);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

function pantau(page: Page, galat: string[]) {
  page.on("console", (m) => {
    if (m.type() === "error") galat.push(`[console ${page.url()}] ${m.text()}`);
  });
  page.on("pageerror", (e) => rasHidrasiHulu(e.message) || galat.push(`[pageerror ${page.url()}] ${e.message}`));
}

async function tanpaGulirSamping(page: Page, path: string) {
  const lebih = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(lebih, `gulir horizontal ${path}`).toBeLessThanOrEqual(0);
}

test.describe("Status Sistem dan Cadangan Data", () => {
  test("spanduk situs demonstrasi dan noindex di halaman publik dan halaman masuk", async ({ page, request }) => {
    await page.goto("/");
    await expect(page.getByRole("note").filter({ hasText: SPANDUK })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await page.goto("/login");
    await expect(page.getByRole("note").filter({ hasText: SPANDUK })).toBeVisible();
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toMatch(/Disallow: \/\s*$/m);
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).not.toContain("/daftar</loc>");
  });

  test("Admin memeriksa status, mengirim email uji, dan mengunduh cadangan", async ({ page }, info) => {
    // Longgar untuk server dev yang mengompilasi rute saat pertama dibuka; server produksi selesai dalam < 1 menit.
    test.setTimeout(600_000);
    const galat: string[] = [];
    pantau(page, galat);
    const lebar = page.viewportSize()!.width;
    await masuk(page, "admin@demo.racana-ipb.id");

    // 1. Status Sistem
    const res = await page.goto("/pengurus/admin/status");
    expect(res?.status()).toBeLessThan(400);
    await expect(page.getByRole("heading", { level: 1, name: "Status Sistem" })).toBeVisible(LAMA);
    await expect(page.getByRole("heading", { level: 2, name: /masalah perlu segera ditangani|hal perlu diperhatikan|Semua berjalan baik/ })).toBeVisible();
    const kartuMode = page.locator("#kartu-mode");
    await expect(kartuMode).toContainText("Mode demo");
    await expect(kartuMode.getByRole("link", { name: "Baca langkahnya di panduan" })).toHaveAttribute("href", "/pengurus/admin/status/panduan#situs-masih-mode-demo");
    for (const id of ["kartu-database", "kartu-penyimpanan", "kartu-email", "kartu-antrean", "kartu-harian", "kartu-pemicu", "kartu-cadangan"]) await expect(page.locator(`#${id}`)).toBeVisible();
    await tanpaGulirSamping(page, "/pengurus/admin/status");
    await page.screenshot({ path: `.verif/sistem/status-${lebar}.png`, fullPage: true });

    // 2. Email uji: mode demo tanpa RESEND_API_KEY dilaporkan "tidak dikirim", bukan "terkirim".
    await page.getByRole("button", { name: "Kirim email uji ke saya" }).click();
    await expect(page.locator("#kartu-email").getByRole("status")).toContainText(/tidak dikirim karena email belum diatur/i, LAMA);

    // 3. Panduan terbuka di aplikasi pada bagian yang ditautkan.
    await kartuMode.getByRole("link", { name: "Baca langkahnya di panduan" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Panduan Pengelola" })).toBeVisible(LAMA);
    await expect(page.locator("#situs-masih-mode-demo")).toBeVisible();
    await tanpaGulirSamping(page, "/pengurus/admin/status/panduan");
    if (info.project.name.startsWith("mobile")) await page.screenshot({ path: `.verif/sistem/panduan-${lebar}.png` });

    // 4. Cadangan Data: unduh ZIP dan periksa isinya.
    await page.goto("/pengurus/admin/cadangan");
    await expect(page.getByRole("heading", { level: 1, name: "Cadangan Data" })).toBeVisible(LAMA);
    await tanpaGulirSamping(page, "/pengurus/admin/cadangan");
    await page.screenshot({ path: `.verif/sistem/cadangan-${lebar}.png`, fullPage: true });
    const [unduhan] = await Promise.all([page.waitForEvent("download", LAMA), page.getByRole("button", { name: "Unduh cadangan lengkap" }).click()]);
    expect(unduhan.suggestedFilename()).toMatch(/^cadangan-pramuka-ipb-\d{4}-\d{2}-\d{2}-demo\.zip$/);
    const isi = bacaZip(new Uint8Array(readFileSync(await unduhan.path())));
    const nama = [...isi.keys()];
    expect(nama).toEqual(expect.arrayContaining(["README.txt", "ringkasan.json", "berkas-storage.csv", "csv/organisasi-akun.csv", "json/organisasi-akun.json"]));
    expect(nama.filter((n) => n.startsWith("csv/")).length).toBeGreaterThan(10);
    const dec = new TextDecoder();
    for (const [n, data] of isi) expect(dec.decode(data), n).not.toContain(SANDI);
    await expect(page.getByRole("heading", { level: 2, name: /^Cadangan terakhir:/ })).toBeVisible(LAMA);

    // 5. Status Sistem kini mencatat cadangan terbaru.
    await page.goto("/pengurus/admin/status");
    await expect(page.locator("#kartu-cadangan")).toContainText("Terbaru", LAMA);
    expect(galat, "galat konsol").toEqual([]);
  });

  test("bukan Admin tidak bisa membuka Status Sistem atau mengunduh cadangan", async ({ page }) => {
    await masuk(page, "sekretaris@demo.racana-ipb.id");
    await page.goto("/pengurus/admin/status");
    await expect(page.getByText(/tidak memiliki akses/i).first()).toBeVisible(LAMA);
    const res = await page.request.post("/api/cadangan");
    expect(res.status()).toBe(403);
  });
});
