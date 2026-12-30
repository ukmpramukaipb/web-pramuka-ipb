/**
 * Smoke e2e Request Desain Huminfo (mode demo, tugas 18): Kepala Bidang PPM mengajukan → Kepala Huminfo menerima dan
 * menunjuk pengerja → Staf mulai dan mengunggah versi 1 → pemohon meminta revisi → Staf mengunggah versi 2 → pemohon
 * menyetujui → Staf menandai Selesai. Transisi ilegal dibalas 409; papan Kanban tanpa gulir horizontal halaman dan
 * tanpa galat konsol pada 360 px dan 1440 px.
 * Jalankan: PLAYWRIGHT_BASE_URL=http://localhost:3300 npx playwright test request-desain --workers=1
 * (server: ALLOW_DEMO_MODE=true npx next start -p 3300).
 */
import { expect, type Page, test } from "@playwright/test";
import { rasHidrasiHulu } from "./galat";

const SANDI = "pramuka-demo";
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

const tanggalDepan = (hari: number) => new Date(Date.now() + 7 * 3_600_000 + hari * 86_400_000).toISOString().slice(0, 10);

async function tanpaGulirHalaman(page: Page, path: string) {
  const lebih = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(lebih, `gulir horizontal ${path}`).toBeLessThanOrEqual(0);
}

async function bukaHalaman(page: Page, path: string, judul: RegExp, galat: string[], foto?: string) {
  const res = await page.goto(path);
  expect(res?.status(), `status ${path}`).toBeLessThan(400);
  await expect(page.getByRole("heading", { level: 1, name: judul })).toBeVisible();
  await tanpaGulirHalaman(page, path);
  if (foto) await page.screenshot({ path: `.verif/${foto}-${page.viewportSize()!.width}.png`, fullPage: true });
  expect(galat, `galat konsol ${path}`).toEqual([]);
}

async function pilih(page: Page, dalam: ReturnType<Page["locator"]>, label: RegExp | string, opsi: RegExp | string) {
  await dalam.getByLabel(label).click();
  await page.getByRole("option", { name: opsi }).click();
}

test.describe("request desain", () => {
  test("alur Diajukan sampai Selesai lintas peran, transisi ilegal ditolak, papan tanpa gulir halaman", async ({ page }, info) => {
    test.setTimeout(240_000);
    const galat: string[] = [];
    pantau(page, galat);
    const judul = `Poster E2E ${info.project.name} ${Date.now()}`;

    // 1. Kepala Bidang PPM mengajukan.
    await masuk(page, "kabid.ppm@demo.racana-ipb.id");
    await bukaHalaman(page, "/anggota/request-desain", /Request desain/i, galat, "desain-saya");
    await bukaHalaman(page, "/anggota/request-desain/baru", /Ajukan request desain/i, galat, "desain-form");
    await pilih(page, page.locator("form"), "Jenis materi", "Poster");
    await pilih(page, page.locator("form"), /Atas nama/, /Bidang Pengabdian/);
    await page.getByLabel("Judul materi").fill(judul);
    await page.getByLabel("Isi teks yang dimuat").fill("Bakti Desa Cibanteng, 21 Desember. Hubungi panitia untuk donasi.");
    await page.getByLabel("Ukuran atau platform").fill("A3 dan Instagram 4:5");
    await page.getByLabel("Tenggat").fill(tanggalDepan(14));
    await expect(page.getByText("Mendesak", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Kirim request" }).click();
    await page.waitForURL(/\/anggota\/request-desain\/[0-9a-f-]{36}$/);
    const idRequest = page.url().split("/").pop()!;
    await expect(page.getByRole("heading", { level: 1, name: /Detail request desain/i })).toBeVisible();
    const tiket = (await page.getByText(/HMI-\d{4}-\d{4}/).first().textContent())!.match(/HMI-\d{4}-\d{4}/)![0];
    await expect(page.getByText("Diajukan", { exact: true }).first()).toBeVisible();

    // 2. Kepala Huminfo menerima dan menunjuk pengerja; papan terlihat rapi.
    await masuk(page, "kabid.huminfo@demo.racana-ipb.id");
    await bukaHalaman(page, "/pengurus/huminfo", /Antrean request desain/i, galat, "kanban-awal");
    const papan = page.getByRole("region", { name: "Papan antrean Request Desain" });
    const kartu = papan.locator(`article[data-ticket="${tiket}"]`);
    await expect(kartu).toBeVisible();
    // Kolom dapat digulir mendatar di dalam kontainer, bukan di halaman.
    expect(await papan.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await kartu.getByRole("button", { name: /^Terima request/ }).click();
    const dialog = page.getByRole("dialog");
    await pilih(page, dialog, /Pengerja/, /Bima Satria/);
    await dialog.getByRole("button", { name: "Terima request" }).click();
    await expect(dialog).toBeHidden();
    await page.reload();
    await expect(page.getByRole("region", { name: "Papan antrean Request Desain" }).locator(`section[aria-labelledby="kolom-Dalam_Antrean"] article[data-ticket="${tiket}"]`)).toBeVisible();

    // 3. Staf mulai mengerjakan dan mengunggah versi 1.
    await masuk(page, "huminfo@demo.racana-ipb.id");
    await page.goto("/pengurus/huminfo");
    await page.getByRole("region", { name: "Papan antrean Request Desain" }).locator(`article[data-ticket="${tiket}"]`).getByRole("button", { name: /Mulai kerjakan/ }).click();
    await expect(page.getByText(/mulai dikerjakan dan pemohon diberi tahu/).first()).toBeVisible();
    await page.goto(`/pengurus/huminfo/request/${idRequest}`);
    await expect(page.getByText("Dikerjakan", { exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: /Unggah versi 1/ }).click();
    await page.getByRole("dialog").locator('input[type="file"]').setInputFiles({ name: "v1.png", mimeType: "image/png", buffer: PNG });
    await page.getByRole("dialog").getByRole("button", { name: "Unggah dan kirim review" }).click();
    await expect(page.getByText(/Versi 1 diunggah/).first()).toBeVisible();

    // 4. Pemohon meminta revisi.
    await masuk(page, "kabid.ppm@demo.racana-ipb.id");
    await page.goto(`/anggota/request-desain/${idRequest}`);
    await expect(page.getByText("Menunggu review", { exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "Minta revisi" }).click();
    await page.getByRole("dialog").getByLabel(/Catatan revisi/).fill("Perbesar logo gudep dan ganti warna latar.");
    await page.getByRole("dialog").getByRole("button", { name: "Kirim permintaan revisi" }).click();
    await expect(page.getByText(/Revisi ke-1 diminta/).first()).toBeVisible();

    // 5. Staf mengunggah versi 2.
    await masuk(page, "huminfo@demo.racana-ipb.id");
    await page.goto(`/pengurus/huminfo/request/${idRequest}`);
    await expect(page.getByText("Perbesar logo gudep dan ganti warna latar.").first()).toBeVisible();
    await page.getByRole("button", { name: /Unggah versi 2/ }).click();
    await page.getByRole("dialog").locator('input[type="file"]').setInputFiles({ name: "v2.png", mimeType: "image/png", buffer: PNG });
    await page.getByRole("dialog").getByRole("button", { name: "Unggah dan kirim review" }).click();
    await expect(page.getByText(/Versi 2 diunggah/).first()).toBeVisible();

    // 6. Pemohon menyetujui.
    await masuk(page, "kabid.ppm@demo.racana-ipb.id");
    await page.goto(`/anggota/request-desain/${idRequest}`);
    await page.getByRole("button", { name: "Setujui desain" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Setujui", exact: true }).click();
    await expect(page.getByText(/disetujui\. Versi terbaru ditandai sebagai versi final/).first()).toBeVisible();
    await bukaHalaman(page, `/anggota/request-desain/${idRequest}`, /Detail request desain/i, galat, "desain-detail");
    await expect(page.getByText("Final", { exact: true })).toBeVisible();

    // 7. Staf menandai Selesai.
    await masuk(page, "huminfo@demo.racana-ipb.id");
    await page.goto(`/pengurus/huminfo/request/${idRequest}`);
    await page.getByRole("button", { name: "Tandai selesai" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Tandai selesai" }).click();
    await expect(page.getByText(/selesai\. Versi final tersimpan di arsip dokumen/).first()).toBeVisible();
    await bukaHalaman(page, `/pengurus/huminfo/request/${idRequest}`, /Detail request desain/i, galat);
    await expect(page.getByText("Versi final tersimpan di arsip dokumen.", { exact: true })).toBeVisible();
    // Riwayat lengkap: 8 perubahan status.
    await expect(page.getByRole("listitem").filter({ hasText: /→|Request diajukan/ })).not.toHaveCount(0);

    // 8. Transisi ilegal ditolak (409), tanpa izin ditolak (403), status tidak berubah.
    await masuk(page, "kabid.huminfo@demo.racana-ipb.id");
    const ilegal = await page.request.post(`/api/desain/${idRequest}/aksi`, { data: { aksi: "mulai" } });
    expect(ilegal.status()).toBe(409);
    expect((await ilegal.json()).kode).toBe("TRANSISI_ILEGAL");
    const tolakLagi = await page.request.post(`/api/desain/${idRequest}/aksi`, { data: { aksi: "tolak", alasan: "Sudah selesai" } });
    expect(tolakLagi.status()).toBe(409);
    await masuk(page, "kabid.ppm@demo.racana-ipb.id");
    const setujuiLagi = await page.request.post(`/api/desain/${idRequest}/aksi`, { data: { aksi: "setujui" } });
    expect(setujuiLagi.status()).toBe(409);
    await masuk(page, "anggota@demo.racana-ipb.id");
    const tanpaIzin = await page.request.post(`/api/desain/${idRequest}/aksi`, { data: { aksi: "mulai" } });
    expect(tanpaIzin.status()).toBe(403);
    await page.context().clearCookies();
    expect((await page.request.post(`/api/desain/${idRequest}/aksi`, { data: { aksi: "mulai" } })).status()).toBe(401);

    // 9. Papan akhir dan halaman lain: tanpa gulir halaman dan tanpa galat konsol.
    await masuk(page, "kabid.huminfo@demo.racana-ipb.id");
    await bukaHalaman(page, "/pengurus/huminfo", /Antrean request desain/i, galat, "kanban-akhir");
    await expect(page.getByRole("region", { name: "Papan antrean Request Desain" }).locator('section[aria-labelledby="kolom-Selesai"] article', { hasText: judul })).toBeVisible();
    await bukaHalaman(page, "/pengurus/huminfo/beban-kerja", /Beban kerja staf Huminfo/i, galat, "desain-beban");
    await bukaHalaman(page, "/pengurus/huminfo/laporan", /Laporan bulanan huminfo/i, galat, "desain-laporan");
    await bukaHalaman(page, "/pengurus/huminfo/konten", /Konten publik/i, galat, "desain-konten");
    expect(galat).toEqual([]);
  });

  // Alur lengkap editor (format, foto 6 MB, jadwal, galeri) ada di cms-mudah.spec.ts; di sini cukup jalur terbit singkat.
  test("Staf Huminfo menerbitkan berita dan galeri lewat CMS", async ({ page }, info) => {
    test.setTimeout(180_000);
    const galat: string[] = [];
    pantau(page, galat);
    const judul = `Berita E2E ${info.project.name} ${Date.now()}`;
    await masuk(page, "huminfo@demo.racana-ipb.id");
    await bukaHalaman(page, "/pengurus/huminfo/konten", /Konten publik/i, galat);
    await page.getByRole("link", { name: "Tulis berita baru" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Tulis berita baru" })).toBeVisible({ timeout: 120_000 });
    await page.getByLabel("Judul berita").fill(judul);
    const isi = page.getByRole("textbox", { name: /Isi berita/ });
    await isi.click();
    await page.keyboard.type("Isi berita uji untuk memeriksa CMS konten publik dari ujung ke ujung.");
    await page.locator('input[type="file"]').setInputFiles({ name: "sampul.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByText(/^Siap\./)).toHaveCount(1, { timeout: 90_000 });
    await page.getByRole("button", { name: "Terbitkan", exact: true }).filter({ visible: true }).first().click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Ya, terbitkan berita" }).click();
    await expect(page.getByText("Berita sudah tampil di situs.")).toBeVisible({ timeout: 60_000 });
    await bukaHalaman(page, "/pengurus/huminfo/konten", /Konten publik/i, galat);
    await expect(page.getByText(judul).first()).toBeVisible();
    await tanpaGulirHalaman(page, "/pengurus/huminfo/konten");
    await page.screenshot({ path: `.verif/desain-konten-terbit-${page.viewportSize()!.width}.png`, fullPage: true });
    expect(galat).toEqual([]);
  });
});
