/**
 * Smoke e2e Kegiatan, Tugas, dan Keaktifan (mode demo): halaman baru dibuka sebagai Ketua_DR, Kepala_Bidang, dan Anggota
 * pada 360 px dan 1440 px tanpa galat konsol dan tanpa gulir horizontal; Anggota menandai tugas selesai.
 * Jalankan: PLAYWRIGHT_BASE_URL=http://localhost:3300 npx playwright test kegiatan-keaktifan
 * (server: ALLOW_DEMO_MODE=true npx next start -p 3300).
 */
import { expect, type Page, test } from "@playwright/test";
import { rasHidrasiHulu } from "./galat";

const SANDI = "pramuka-demo";

async function masuk(page: Page, email: string) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("textbox", { name: "Kata sandi" }).fill(SANDI);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

function pantau(page: Page, galat: string[]) {
  page.on("console", (m) => {
    if (m.type() === "error") galat.push(`[console] ${m.text()}`);
  });
  page.on("pageerror", (e) => rasHidrasiHulu(e.message) || galat.push(`[pageerror] ${e.message}`));
}

async function periksaHalaman(page: Page, path: string, judul: RegExp, galat: string[], nama: string) {
  const res = await page.goto(path);
  expect(res?.status(), `status ${path}`).toBeLessThan(400);
  await expect(page.getByRole("heading", { level: 1, name: judul })).toBeVisible();
  const lebih = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(lebih, `gulir horizontal ${path}`).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `.verif/${nama}-${page.viewportSize()!.width}.png`, fullPage: true });
  expect(galat, `galat konsol ${path}`).toEqual([]);
}

test.describe("halaman Kegiatan, Tugas, dan Keaktifan", () => {
  test("Ketua_DR membuka halaman pengurus", async ({ page }) => {
    const galat: string[] = [];
    pantau(page, galat);
    await masuk(page, "ketua@demo.racana-ipb.id");
    await periksaHalaman(page, "/pengurus/program", /Program kerja/i, galat, "program");
    await periksaHalaman(page, "/pengurus/program/kegiatan", /Linimasa kegiatan/i, galat, "kegiatan");
    await periksaHalaman(page, "/pengurus/program/kegiatan/baru", /Kegiatan baru/i, galat, "kegiatan-baru");
    await periksaHalaman(page, "/pengurus/program/reka-kerja", /Reka kerja/i, galat, "reka-kerja");
    await periksaHalaman(page, "/pengurus/program/delegasi", /Delegasi Racana/i, galat, "delegasi");
    await periksaHalaman(page, "/pengurus/program/tugas", /^Tugas$/, galat, "tugas-pengurus");
    await periksaHalaman(page, "/pengurus/kinerja", /Kinerja & keaktifan/i, galat, "kinerja");
    await periksaHalaman(page, "/pengurus/kinerja/tidak-aktif", /Anggota tidak aktif/i, galat, "tidak-aktif");
    await periksaHalaman(page, "/pengurus/kinerja/bobot", /Pengaturan bobot/i, galat, "bobot");
  });

  test("Kepala_Bidang melihat cakupan bidangnya", async ({ page }) => {
    const galat: string[] = [];
    pantau(page, galat);
    await masuk(page, "kabid.huminfo@demo.racana-ipb.id");
    await periksaHalaman(page, "/pengurus/program", /Program kerja/i, galat, "kabid-program");
    await periksaHalaman(page, "/pengurus/program/tugas", /^Tugas$/, galat, "kabid-tugas");
    await periksaHalaman(page, "/pengurus/kinerja", /Kinerja & keaktifan/i, galat, "kabid-kinerja");
    await periksaHalaman(page, "/pengurus/kinerja/tidak-aktif", /Anggota tidak aktif/i, galat, "kabid-tidak-aktif");
  });

  test("Anggota membuka Tugas Saya dan Keaktifan Saya, lalu menandai tugas selesai", async ({ page }) => {
    const galat: string[] = [];
    pantau(page, galat);
    await masuk(page, "anggota@demo.racana-ipb.id");
    await periksaHalaman(page, "/anggota/keaktifan", /Keaktifan saya/i, galat, "keaktifan-saya");
    await expect(page.getByText("Skor Keaktifan", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("img", { name: /Tren skor keaktifan/ })).toBeVisible();
    await periksaHalaman(page, "/anggota/tugas", /Tugas saya/i, galat, "tugas-saya");

    const tombol = page.getByRole("button", { name: /^Tandai selesai:/ }).first();
    await expect(tombol).toBeVisible();
    const sebelum = await page.getByRole("button", { name: /^Tandai selesai:/ }).count();
    await tombol.click();
    await expect(page.getByRole("button", { name: /^Tandai selesai:/ })).toHaveCount(sebelum - 1);
    await expect(page.getByText("Menunggu verifikasi").first()).toBeVisible();
    expect(galat, "galat konsol setelah menandai selesai").toEqual([]);
  });

  test("Anggota tidak dapat membuka halaman keaktifan pengurus", async ({ page }) => {
    await masuk(page, "anggota@demo.racana-ipb.id");
    await page.goto("/pengurus/kinerja");
    await expect(page.getByText("Anda tidak punya akses ke halaman ini")).toBeVisible();
  });

  test("Pembina melihat linimasa kegiatan berlangsung", async ({ page }) => {
    const galat: string[] = [];
    pantau(page, galat);
    await masuk(page, "pembina@demo.racana-ipb.id");
    await periksaHalaman(page, "/pembina/kegiatan", /Kegiatan berlangsung/i, galat, "pembina-kegiatan");
  });
});
