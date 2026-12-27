/**
 * Smoke e2e Keuangan dan Transparansi (mode demo): Bendahara mencatat Transaksi dengan bukti; Anggota melihatnya di
 * Transparansi Keuangan dengan total ikut berubah dan identitas pembayar Iuran tersembunyi; tanpa gulir horizontal
 * dan tanpa galat konsol pada 360 px dan 1440 px.
 * Jalankan: PLAYWRIGHT_BASE_URL=http://localhost:3300 npx playwright test keuangan-transparansi --workers=1
 * (server: ALLOW_DEMO_MODE=true npx next start -p 3300).
 */
import { expect, type Page, test } from "@playwright/test";
import { rasHidrasiHulu } from "./galat";

const SANDI = "pramuka-demo";
// PNG 1x1 valid; server memeriksa magic bytes.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

async function masuk(page: Page, email: string) {
  // Tinggalkan halaman dulu agar permintaan latar (gambar, polling notifikasi) tidak terkirim tanpa cookie (401 palsu).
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

const angka = (teks: string | null) => Number((teks ?? "").replace(/[^\d-]/g, "").replace(/^-$/, "0"));
const TANDA_MINUS = /[−–]/g;
const rupiah = (teks: string | null) => angka((teks ?? "").replace(TANDA_MINUS, "-"));

test.describe("keuangan dan transparansi", () => {
  test("Bendahara mencatat transaksi berbukti; Anggota melihatnya di Transparansi", async ({ page }, info) => {
    const galat: string[] = [];
    pantau(page, galat);
    const keterangan = `Konsumsi uji e2e ${info.project.name} ${Date.now()}`;
    const NOMINAL = 123_456;

    // Anggota: kondisi awal.
    await masuk(page, "anggota@demo.racana-ipb.id");
    await periksaHalaman(page, "/anggota/transparansi", /Transparansi keuangan/i, galat, "transparansi-awal");
    const saldoAwal = rupiah(await page.getByTestId("total-saldo").textContent());
    expect(Number.isFinite(saldoAwal)).toBe(true);
    await expect(page.getByRole("img", { name: /Grafik cashflow 12 bulan/ })).toBeVisible();
    await expect(page.getByTestId("tabel-bulanan").getByRole("row")).toHaveCount(12);

    // Bendahara: catat Pengeluaran dengan bukti.
    await masuk(page, "bendahara@demo.racana-ipb.id");
    await periksaHalaman(page, "/pengurus/keuangan", /^Transaksi$/, galat, "keuangan-transaksi");
    await page.getByRole("button", { name: "Catat transaksi" }).click();
    const dialog = page.getByRole("dialog", { name: "Catat transaksi" });
    await dialog.getByRole("combobox", { name: /Buku kas/ }).click();
    await page.getByRole("option", { name: "Kas Induk" }).click();
    await dialog.getByLabel("Nominal (Rp)").fill(String(NOMINAL));
    await dialog.getByRole("combobox", { name: /Kategori/ }).click();
    await page.getByRole("option", { name: "Konsumsi" }).click();
    await dialog.getByLabel("Keterangan").fill(keterangan);
    await dialog.locator('input[type="file"]').setInputFiles({ name: "nota.png", mimeType: "image/png", buffer: PNG });
    await dialog.getByRole("button", { name: "Simpan transaksi" }).click();
    await expect(page.getByText("Transaksi disimpan.", { exact: true })).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByRole("table").getByText(keterangan)).toBeVisible();

    // Anggota: transaksi tampil, total berubah, bukti dapat dibuka.
    await masuk(page, "anggota@demo.racana-ipb.id");
    await periksaHalaman(page, "/anggota/transparansi", /Transparansi keuangan/i, galat, "transparansi-baru");
    const baris = page.getByRole("row").filter({ hasText: keterangan });
    await expect(baris).toHaveCount(1);
    await expect(baris.getByText("Pengeluaran")).toBeVisible();
    if ((page.viewportSize()?.width ?? 0) >= 640) await expect(baris.getByRole("link", { name: "Lihat bukti" })).toBeVisible();
    // Paling sedikit turun NOMINAL: tes lain (proyek lain / saldo negatif) dapat mencatat pengeluaran secara paralel
    // pada server demo yang sama. Kesetaraan persis diperiksa lewat rekonsiliasi di bawah.
    expect(rupiah(await page.getByTestId("total-saldo").textContent())).toBeLessThanOrEqual(saldoAwal - NOMINAL);
    const rekon = page.getByTestId("rekonsiliasi");
    const [awal, masuk_, keluar, akhir] = (await rekon.locator("dd").allTextContents()).map(rupiah);
    expect(awal! + masuk_! - keluar!).toBe(akhir!);

    // Identitas pembayar iuran tersembunyi: hanya agregat bulanan.
    await periksaHalaman(page, "/anggota/transparansi?kategori=Iuran", /Transparansi keuangan/i, galat, "transparansi-iuran");
    const tabel = page.getByRole("table").last();
    await expect(tabel.getByText(/Total iuran anggota/).first()).toBeVisible();
    const isi = (await page.locator("main").innerText()) ?? "";
    expect(isi).not.toContain("Pembayaran iuran bulanan");
    for (const nama of ["Bima Satria", "Ayu Wulandari", "Dewi Kartika Sari", "Bayu Anggara"]) expect(isi).not.toContain(nama);

    // Saringan kategori menulis ke URL dan membatasi daftar.
    await page.goto("/anggota/transparansi");
    await page.getByRole("combobox", { name: "Kategori" }).click();
    await page.getByRole("option", { name: "Konsumsi" }).click();
    await expect(page).toHaveURL(/kategori=Konsumsi/);
    await expect(page.getByRole("row").filter({ hasText: keterangan })).toHaveCount(1);
    await expect(page.getByRole("row").filter({ hasText: "Total iuran anggota" })).toHaveCount(0);

    expect(galat, "galat konsol").toEqual([]);
  });

  test("saldo negatif meminta konfirmasi sebelum disimpan", async ({ page }, info) => {
    const galat: string[] = [];
    pantau(page, galat);
    const keterangan = `Pembelian besar uji ${info.project.name} ${Date.now()}`;
    await masuk(page, "bendahara@demo.racana-ipb.id");
    await page.goto("/pengurus/keuangan");
    await page.getByRole("button", { name: "Catat transaksi" }).click();
    const dialog = page.getByRole("dialog", { name: "Catat transaksi" });
    await dialog.getByRole("combobox", { name: /Buku kas/ }).click();
    await page.getByRole("option", { name: "Sponsorship" }).click();
    await dialog.getByLabel("Nominal (Rp)").fill("999999999");
    await dialog.getByRole("combobox", { name: /Kategori/ }).click();
    await page.getByRole("option", { name: "Perlengkapan" }).click();
    await dialog.getByLabel("Keterangan").fill(keterangan);
    await dialog.getByRole("button", { name: "Simpan transaksi" }).click();
    await expect(dialog.getByTestId("konfirmasi-negatif")).toContainText("Saldo Sponsorship akan menjadi");
    await dialog.getByRole("checkbox", { name: /Saya sudah memeriksa/ }).click();
    await dialog.getByRole("button", { name: "Simpan transaksi" }).click();
    await expect(page.getByText(/Transaksi disimpan/).first()).toBeVisible();
    await expect(page.getByRole("table").getByText(keterangan)).toBeVisible();
    expect(galat, "galat konsol").toEqual([]);
  });

  test("halaman Keuangan Bendahara dan Iuran Saya terbuka tanpa galat; ekspor laporan PDF dan XLSX tersedia", async ({ page }) => {
    const galat: string[] = [];
    pantau(page, galat);
    await masuk(page, "bendahara@demo.racana-ipb.id");
    await periksaHalaman(page, "/pengurus/keuangan/buku-kas", /Buku kas/i, galat, "keuangan-buku-kas");
    await periksaHalaman(page, "/pengurus/keuangan/anggaran", /Anggaran kegiatan/i, galat, "keuangan-anggaran");
    await expect(page.getByText("Melebihi anggaran").first()).toBeVisible();
    await periksaHalaman(page, "/pengurus/keuangan/pengajuan-dana", /Pengajuan dana/i, galat, "keuangan-pengajuan");
    await periksaHalaman(page, "/pengurus/keuangan/iuran", /^Iuran$/, galat, "keuangan-iuran");
    await periksaHalaman(page, "/pengurus/keuangan/laporan", /Laporan keuangan/i, galat, "keuangan-laporan");
    const pdf = await page.request.get(`/api/export/laporan-keuangan?dari=2020-01-01&sampai=2099-12-31&format=pdf`);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toContain("application/pdf");
    const xlsx = await page.request.get(`/api/export/laporan-keuangan?dari=2020-01-01&sampai=2099-12-31&format=xlsx`);
    expect(xlsx.status()).toBe(200);
    expect(xlsx.headers()["content-type"]).toContain("spreadsheetml");

    await masuk(page, "anggota@demo.racana-ipb.id");
    await periksaHalaman(page, "/anggota/iuran", /Iuran saya/i, galat, "iuran-saya");
    await expect(page.getByText("Total tunggakan")).toBeVisible();
  });

  test("Ketua Reka Kerja mengajukan dana dan Bendahara melihatnya", async ({ page }, info) => {
    const galat: string[] = [];
    pantau(page, galat);
    await masuk(page, "reka@demo.racana-ipb.id");
    await periksaHalaman(page, "/anggota/pengajuan-dana", /Pengajuan dana/i, galat, "pengajuan-saya");
    await page.getByRole("button", { name: "Ajukan dana" }).click();
    const dialog = page.getByRole("dialog", { name: "Ajukan dana kegiatan" });
    await dialog.getByRole("combobox", { name: /Kegiatan/ }).click();
    await page.getByRole("option", { name: /Bakti Desa Cibanteng/ }).click();
    const pos = `Pos uji ${info.project.name} ${Date.now()}`;
    await dialog.getByRole("textbox", { name: "Pos biaya 1" }).fill(pos);
    await dialog.getByRole("textbox", { name: "Nominal 1" }).fill("250000");
    await dialog.getByLabel("Tanggal dana dibutuhkan").fill("2099-01-01");
    await dialog.getByRole("button", { name: "Kirim pengajuan" }).click();
    await expect(page.getByText(/Pengajuan dana dikirim/)).toBeVisible();
    await expect(page.getByText(pos)).toBeVisible();

    await masuk(page, "bendahara@demo.racana-ipb.id");
    await page.goto("/pengurus/keuangan/pengajuan-dana");
    await expect(page.getByText(pos)).toBeVisible();
    expect(galat, "galat konsol").toEqual([]);
  });
});
