/**
 * Smoke e2e Dokumen, Surat Keluar, Inventaris, dan Log Audit (mode demo, tugas 19 dan 21): Sekretaris mengunggah dokumen khusus
 * pengurus → Anggota tidak menemukannya → Sekretaris membuat Surat Keluar dan nomor tampil → Anggota meminjam melebihi stok dan
 * ditolak beserta jumlah tersedia → Pembina membuka Log Audit dan melihat diff. Tanpa gulir horizontal halaman dan tanpa galat
 * konsol pada 360 px dan 1440 px.
 * Jalankan: PLAYWRIGHT_BASE_URL=http://localhost:3300 npx playwright test dokumen-inventaris-audit --workers=1
 * (server: ALLOW_DEMO_MODE=true npx next start -p 3300).
 */
import { expect, type Page, test } from "@playwright/test";
import { rasHidrasiHulu } from "./galat";

const SANDI = "pramuka-demo";
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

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
    if (m.type() === "error") galat.push(`[console ${page.url()}] ${m.text()}`);
  });
  page.on("pageerror", (e) => rasHidrasiHulu(e.message) || galat.push(`[pageerror ${page.url()}] ${e.message}`));
}

async function bukaHalaman(page: Page, path: string, judul: RegExp, galat: string[], foto?: string) {
  const res = await page.goto(path);
  expect(res?.status(), `status ${path}`).toBeLessThan(400);
  await expect(page.getByRole("heading", { level: 1, name: judul })).toBeVisible();
  const lebih = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(lebih, `gulir horizontal ${path}`).toBeLessThanOrEqual(0);
  if (foto) await page.screenshot({ path: `.verif/${foto}-${page.viewportSize()!.width}.png`, fullPage: true });
  expect(galat, `galat konsol ${path}`).toEqual([]);
}

async function pilih(page: Page, dalam: ReturnType<Page["locator"]>, label: RegExp, opsi: string) {
  await dalam.getByLabel(label).click();
  await page.getByRole("option", { name: opsi, exact: true }).click();
}

test.describe("dokumen, surat, inventaris, log audit", () => {
  test("alur lintas peran tanpa gulir horizontal dan tanpa galat konsol", async ({ page }, info) => {
    test.setTimeout(240_000);
    const galat: string[] = [];
    pantau(page, galat);
    const judul = `Rencana Rahasia E2E ${info.project.name} ${Date.now()}`;
    const perihal = `Permohonan Izin E2E ${info.project.name} ${Date.now()}`;

    // 1. Sekretaris mengunggah dokumen khusus Pengurus.
    await masuk(page, "sekretaris@demo.racana-ipb.id");
    await bukaHalaman(page, "/pengurus/dokumen", /Dokumen & arsip/i, galat, "dokumen");
    await page.getByRole("button", { name: "Unggah dokumen" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/Judul dokumen/).fill(judul);
    await pilih(page, dialog, /^Jenis/, "Lainnya");
    await dialog.locator('input[type="file"]').setInputFiles({ name: "rencana.pdf", mimeType: "application/pdf", buffer: PDF });
    await dialog.getByRole("button", { name: "Unggah dokumen" }).click();
    await expect(page.getByText(/diarsipkan\./).first()).toBeVisible();
    await page.goto(`/pengurus/dokumen?q=${encodeURIComponent(judul)}`);
    await expect(page.getByRole("row", { name: new RegExp(judul) })).toBeVisible();

    // 2. Anggota tidak menemukannya, tetapi dokumen tingkat Anggota tetap terlihat.
    await masuk(page, "anggota@demo.racana-ipb.id");
    await bukaHalaman(page, `/anggota/dokumen?q=${encodeURIComponent(judul)}`, /Dokumen & arsip/i, galat);
    await expect(page.getByText("Tidak ada hasil")).toBeVisible();
    await expect(page.getByText(judul)).toHaveCount(0);
    await page.goto("/anggota/dokumen?q=Anggaran%20Internal");
    await expect(page.getByText("Tidak ada hasil")).toBeVisible();
    await page.goto("/anggota/dokumen?q=Adat%20Racana");
    await expect(page.getByText(/Tata Upacara/).first()).toBeVisible();
    await bukaHalaman(page, "/anggota/dokumen", /Dokumen & arsip/i, galat, "dokumen-anggota");

    // 3. Sekretaris membuat Surat Keluar: nomor otomatis tampil.
    await masuk(page, "sekretaris@demo.racana-ipb.id");
    await bukaHalaman(page, "/pengurus/sekretariat", /Surat masuk dan keluar/i, galat, "surat");
    await page.getByRole("button", { name: "Buat Surat Keluar" }).click();
    const surat = page.getByRole("dialog");
    await surat.getByLabel(/Perihal/).fill(perihal);
    await surat.getByLabel(/Kepada/).fill("Kepala Desa Cibanteng");
    await surat.getByRole("button", { name: "Terbitkan nomor surat" }).click();
    await expect(page.getByText(/Surat Keluar dibuat dengan nomor \d{3}\/RSTK-IPK\/[IVX]+\/\d{4}/).first()).toBeVisible();
    await page.goto(`/pengurus/sekretariat?q=${encodeURIComponent(perihal)}`);
    await expect(page.getByRole("row", { name: new RegExp(`\\d{3}/RSTK-IPK/[IVX]+/\\d{4}.*${perihal}|${perihal}.*\\d{3}/RSTK-IPK/[IVX]+/\\d{4}`) })).toBeVisible();

    // 4. Anggota meminjam melebihi stok: ditolak dengan jumlah tersedia.
    await masuk(page, "anggota@demo.racana-ipb.id");
    await bukaHalaman(page, "/anggota/inventaris", /Inventaris/i, galat, "inventaris");
    await page.getByRole("button", { name: "Pinjam Kompas bidik" }).click();
    const pinjam = page.getByRole("dialog");
    await pinjam.getByLabel("Jumlah").fill("99");
    await pinjam.getByLabel(/Keperluan/).fill("Uji stok berlebih");
    await pinjam.getByRole("button", { name: "Ajukan pinjam" }).click();
    await expect(page.getByText(/Stok tidak cukup: Kompas bidik .* hanya \d+ dari 99/).first()).toBeVisible();
    await page.keyboard.press("Escape");

    // 5. Halaman Sekretariat lain dan Log Audit (Pembina dan Pemangku Adat).
    await masuk(page, "sekretaris@demo.racana-ipb.id");
    await bukaHalaman(page, "/pengurus/sekretariat/inventaris", /Inventaris/i, galat, "inventaris-pengurus");
    await bukaHalaman(page, "/pengurus/sekretariat/peminjaman", /Peminjaman barang/i, galat, "peminjaman");

    await masuk(page, "pembina@demo.racana-ipb.id");
    await bukaHalaman(page, "/pembina/audit", /Log audit/i, galat, "audit-pembina");
    await page.goto("/pembina/audit?q=surat_keluar_dibuat");
    await expect(page.getByRole("heading", { level: 1, name: /Log audit/i })).toBeVisible();
    const baris = page.getByRole("row").filter({ hasText: "surat_keluar_dibuat" }).first();
    await expect(baris).toBeVisible();
    await baris.locator("summary").click();
    await expect(baris.getByRole("columnheader", { name: "Sesudah" })).toBeVisible();
    await bukaHalaman(page, "/pembina/audit?entitas=transaksi&dari=2020-01-01", /Log audit/i, galat);
    await expect(page.getByRole("row").filter({ hasText: "transaksi_" }).first()).toBeVisible();

    await masuk(page, "adat@demo.racana-ipb.id");
    await bukaHalaman(page, "/pengurus/audit", /Log audit/i, galat, "audit-pengurus");

    // Peran tanpa izin tidak melihat Log Audit.
    await masuk(page, "anggota@demo.racana-ipb.id");
    const res = await page.goto("/pengurus/audit");
    expect([403, 404]).toContain(res?.status() ?? 0);
  });
});
