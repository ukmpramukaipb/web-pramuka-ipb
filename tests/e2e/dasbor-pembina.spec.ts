/**
 * Smoke e2e Dasbor Ketua, Portal Pembina, dan Modul Pesan (mode demo): dasbor dibuka sebagai Ketua_DR dan Pembina,
 * Pembina mengirim pesan ke Anggota tidak aktif, lalu Anggota itu melihat notifikasi dan membalas. 360 px dan 1440 px
 * tanpa galat konsol dan tanpa gulir horizontal.
 * Jalankan: PLAYWRIGHT_BASE_URL=http://localhost:3300 npx playwright test dasbor-pembina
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

async function periksa(page: Page, path: string, judul: RegExp, galat: string[], nama: string) {
  const res = await page.goto(path);
  expect(res?.status(), `status ${path}`).toBeLessThan(400);
  await expect(page.getByRole("heading", { level: 1, name: judul })).toBeVisible();
  const lebih = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(lebih, `gulir horizontal ${path}`).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `.verif/${nama}-${page.viewportSize()!.width}.png`, fullPage: true });
  expect(galat, `galat konsol ${path}`).toEqual([]);
}

test.describe("dasbor Ketua dan Portal Pembina", () => {
  test("Ketua_DR membuka dasbor dan halaman pembinaan", async ({ page }) => {
    const galat: string[] = [];
    pantau(page, galat);
    await masuk(page, "ketua@demo.racana-ipb.id");
    await periksa(page, "/pengurus", /Dasbor Ketua/, galat, "dasbor-ketua");
    await expect(page.getByRole("heading", { name: "Kinerja per bidang" })).toBeVisible();
    await expect(page.getByText("Pengajuan dana menunggu").first()).toBeVisible();
    await expect(page.getByText("LPJ lewat tenggat").first()).toBeVisible();
    await expect(page.getByText("Melebihi anggaran").first()).toBeVisible();
    await periksa(page, "/pengurus/kinerja/pembinaan", /Tindak lanjut pembinaan/, galat, "pembinaan");
    await periksa(page, "/pengurus/pesan", /^Pesan$/, galat, "pesan-ketua");
  });

  test("Pembina membuka dasbor, detail Anggota tidak aktif, dan mengirim pesan", async ({ page }, info) => {
    const galat: string[] = [];
    pantau(page, galat);
    await masuk(page, "pembina@demo.racana-ipb.id");
    await periksa(page, "/pembina", /Dasbor Pemantauan/, galat, "dasbor-pembina");
    await expect(page.getByRole("img", { name: /Tren kehadiran rapat 6 bulan/ })).toBeVisible();
    await periksa(page, "/pembina/program", /Program kerja per bidang/, galat, "pembina-program");
    await periksa(page, "/pembina/keuangan", /Ringkasan keuangan/, galat, "pembina-keuangan");
    await periksa(page, "/pembina/persetujuan", /^Persetujuan$/, galat, "pembina-persetujuan");
    await expect(page.getByText("Menunggu keputusan").first()).toBeVisible();
    await periksa(page, "/pembina/tidak-aktif", /Anggota tidak aktif/, galat, "pembina-tidak-aktif");

    await page.getByRole("link", { name: "Hendra Gunawan" }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Hendra Gunawan" })).toBeVisible();
    await expect(page.getByText("Riwayat tindak lanjut pembinaan")).toBeVisible();

    const subjek = `Apa kabar ${info.project.name} ${Date.now()}`;
    await page.getByRole("button", { name: "Kirim pesan" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: /Subjek/ }).fill(subjek);
    await dialog.getByRole("textbox", { name: /Pesan/ }).fill("Halo Hendra, kami menunggumu kembali. Kabari kalau ada kendala.");
    await dialog.getByRole("button", { name: "Kirim pesan" }).click();
    await expect(page.getByText(/Pesan terkirim/)).toBeVisible();
    expect(galat, "galat konsol").toEqual([]);

    // Anggota menerima notifikasi lalu membalas.
    await page.goto("about:blank");
    await page.context().clearCookies();
    await masuk(page, "hendra@demo.racana-ipb.id");
    await page.goto("/anggota");
    await page.getByRole("button", { name: /Notifikasi/ }).first().click();
    await page.getByText(/Pesan baru dari Dr\. Hendra Wiratama/).first().click();
    await page.waitForURL(/\/anggota\/pesan\?c=/);
    // Daftar percakapan tersembunyi di layar sempit; panel isi percakapan ada setelahnya.
    await expect(page.getByText(subjek).last()).toBeVisible();
    await page.getByRole("textbox", { name: /Balasan/ }).fill("Terima kasih, Pak. Saya akan hadir latihan Sabtu ini.");
    await page.getByRole("button", { name: "Kirim balasan" }).click();
    await expect(page.getByText("Terima kasih, Pak. Saya akan hadir latihan Sabtu ini.").last()).toBeVisible();
    await periksa(page, "/anggota/pesan", /^Pesan$/, galat, "pesan-anggota");
  });
});
