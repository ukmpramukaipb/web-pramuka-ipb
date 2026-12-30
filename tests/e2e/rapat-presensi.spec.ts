/**
 * Smoke e2e Rapat & Presensi (mode demo): Sekretaris menjadwalkan rapat, membuka sesi dan membaca kode;
 * Anggota (konteks lain, 360 px) mengirim kode; status Hadir muncul di layar penyelenggara dan di rincian rapat.
 * Jalankan: PLAYWRIGHT_BASE_URL=http://localhost:3300 npx playwright test rapat-presensi --workers=1
 * (server: ALLOW_DEMO_MODE=true npx next start -p 3300).
 */
import { type Browser, type BrowserContext, expect, type Page, test } from "@playwright/test";
import { rasHidrasiHulu } from "./galat";

const SANDI = "pramuka-demo";

async function masuk(page: Page, email: string, tujuan: RegExp) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("textbox", { name: "Kata sandi" }).fill(SANDI);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL(tujuan);
}

function pantauKonsol(page: Page, galat: string[]) {
  page.on("console", (m) => {
    // 400 dari kode presensi salah yang sengaja dikirim uji ini bukan galat aplikasi.
    if (m.type() === "error" && !/status of 400/.test(m.text())) galat.push(`[console] ${m.text()}`);
  });
  page.on("pageerror", (e) => rasHidrasiHulu(e.message) || galat.push(`[pageerror] ${e.message}`));
}

async function tanpaGulirHorizontal(page: Page) {
  const lebih = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(lebih, `gulir horizontal ${page.url()}`).toBeLessThanOrEqual(0);
}

/** `YYYY-MM-DDTHH:mm` WIB untuk nilai input datetime-local. */
function wib(offsetMenit: number): string {
  return new Date(Date.now() + 7 * 3_600_000 + offsetMenit * 60_000).toISOString().slice(0, 16);
}

async function konteks(browser: Browser, lebar: number, tinggi: number): Promise<BrowserContext> {
  return browser.newContext({ viewport: { width: lebar, height: tinggi }, locale: "id-ID", timezoneId: "Asia/Jakarta" });
}

test.describe("alur presensi QR end-to-end", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "Alur lintas konteks dijalankan sekali (proyek desktop).");

  test("Sekretaris membuka sesi → Anggota mengirim kode → status Hadir tampil", async ({ browser }) => {
    test.setTimeout(120_000);
    const galat: string[] = [];
    const judul = `Latihan smoke ${Date.now()}`;

    const ctxSek = await konteks(browser, 1440, 900);
    const sek = await ctxSek.newPage();
    pantauKonsol(sek, galat);
    await masuk(sek, "sekretaris@demo.racana-ipb.id", /\/pengurus/);

    // 1) Jadwalkan rapat (jenis Latihan → seluruh Anggota aktif).
    await sek.goto("/pengurus/rapat/baru");
    await sek.getByRole("combobox", { name: /Jenis rapat/ }).click();
    await sek.getByRole("option", { name: "Latihan" }).click();
    await sek.getByLabel(/Judul rapat/).fill(judul);
    await sek.getByLabel(/Waktu mulai/).fill(wib(-3));
    await sek.getByLabel(/Waktu selesai/).fill(wib(87));
    await sek.getByLabel("Lokasi", { exact: true }).fill("Lapangan Rektorat IPB");
    await sek.getByLabel(/Agenda/).fill("Uji presensi QR end-to-end");
    await tanpaGulirHorizontal(sek);
    await sek.getByRole("button", { name: "Jadwalkan rapat" }).click();
    await sek.waitForURL(/\/pengurus\/rapat\/[0-9a-f-]{36}\?baru=1/);
    const rapatId = /rapat\/([0-9a-f-]{36})/.exec(sek.url())![1]!;
    await expect(sek.getByRole("heading", { name: judul, level: 1 })).toBeVisible();

    // 2) Buka sesi, baca kode.
    await sek.goto(`/pengurus/rapat/${rapatId}/sesi`);
    await sek.getByRole("button", { name: "Buka sesi presensi" }).click();
    const kodeEl = sek.getByTestId("kode-presensi");
    await expect(kodeEl).toHaveText(/^[A-Z2-9]{6}$/, { timeout: 15_000 });
    const kode = (await kodeEl.textContent())!.trim();
    await expect(sek.getByRole("img", { name: /Kode QR presensi/ })).toBeVisible();
    await tanpaGulirHorizontal(sek);
    await expect(sek.getByTestId("hitung-hadir")).toHaveText("0");

    // 3) Anggota (360 px): kode salah ditolak, kode benar dicatat.
    const ctxAng = await konteks(browser, 360, 780);
    const ang = await ctxAng.newPage();
    pantauKonsol(ang, galat);
    await masuk(ang, "anggota@demo.racana-ipb.id", /\/anggota/);
    await ang.goto("/anggota/presensi");
    await expect(ang.getByText(judul)).toBeVisible();
    await tanpaGulirHorizontal(ang);
    await ang.screenshot({ path: ".verif/presensi-360.png", fullPage: true });

    const input = ang.getByLabel("Atau ketik kode presensi");
    await input.fill("ZZZZZZ");
    await ang.getByRole("button", { name: "Catat kehadiran" }).click();
    await expect(ang.getByTestId("galat-presensi")).toContainText("Kode presensi tidak berlaku");

    await input.fill(kode);
    await ang.getByRole("button", { name: "Catat kehadiran" }).click();
    await expect(ang.getByTestId("hasil-presensi")).toContainText("Hadir", { timeout: 15_000 });
    await tanpaGulirHorizontal(ang);

    // 4) Hitungan real-time di layar penyelenggara (polling ≤ 5 dtk).
    await expect(sek.getByTestId("hitung-hadir")).toHaveText("1", { timeout: 12_000 });
    await expect(sek.getByText("Citra Anindya")).toBeVisible();
    await sek.screenshot({ path: ".verif/sesi-qr-1440.png", fullPage: true });

    // 5) Rincian rapat: status Hadir; tutup sesi → peserta lain Alpa, jumlah status = peserta wajib.
    await sek.getByRole("button", { name: "Tutup sesi" }).click();
    await sek.getByRole("dialog", { name: "Tutup sesi presensi?" }).getByRole("button", { name: "Ya, tutup sesi" }).click();
    await expect(sek.getByText("Sesi presensi sudah ditutup")).toBeVisible({ timeout: 15_000 });
    await sek.goto(`/pengurus/rapat/${rapatId}`);
    const baris = sek.getByRole("row", { name: /Citra Anindya/ });
    await expect(baris).toContainText("Hadir");
    await expect(sek.getByRole("cell", { name: "Belum presensi", exact: true })).toHaveCount(0);
    await tanpaGulirHorizontal(sek);
    await sek.screenshot({ path: ".verif/rapat-detail-1440.png", fullPage: true });

    // Riwayat anggota memuat status Hadir.
    await ang.goto("/anggota/presensi/riwayat");
    await expect(ang.getByRole("listitem").filter({ hasText: judul })).toContainText("Hadir");
    await tanpaGulirHorizontal(ang);

    expect(galat, galat.join("\n")).toEqual([]);
    await ctxSek.close();
    await ctxAng.close();
  });

  test("Sekretaris mengekspor rekap CSV dan PDF", async ({ browser }) => {
    const ctx = await konteks(browser, 1440, 900);
    const page = await ctx.newPage();
    await masuk(page, "sekretaris@demo.racana-ipb.id", /\/pengurus/);
    const csv = await page.request.get("/api/export/rekap-presensi?format=csv");
    expect(csv.status()).toBe(200);
    expect(csv.headers()["content-type"]).toContain("text/csv");
    expect(await csv.text()).toContain("Nama,NIM,Bidang");
    const pdf = await page.request.get("/api/export/rekap-presensi?format=pdf&grup=bidang");
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toContain("application/pdf");
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
    // Anggota tidak berwenang.
    const ctxAng = await konteks(browser, 360, 780);
    const ang = await ctxAng.newPage();
    await masuk(ang, "anggota@demo.racana-ipb.id", /\/anggota/);
    expect((await ang.request.get("/api/export/rekap-presensi?format=csv")).status()).toBe(403);
    await ctx.close();
    await ctxAng.close();
  });
});

const HALAMAN_PENGURUS = ["/pengurus/rapat", "/pengurus/rapat/baru", "/pengurus/rapat/sesi-presensi", "/pengurus/rapat/izin", "/pengurus/rapat/risalah", "/pengurus/rapat/rekap"];
const HALAMAN_ANGGOTA = ["/anggota/presensi", "/anggota/presensi/izin", "/anggota/presensi/riwayat", "/anggota/kalender"];

test.describe("sapuan halaman: tanpa gulir horizontal dan tanpa galat konsol", () => {
  test("Portal Pengurus (Sekretaris)", async ({ page }) => {
    const galat: string[] = [];
    pantauKonsol(page, galat);
    await masuk(page, "sekretaris@demo.racana-ipb.id", /\/pengurus/);
    for (const url of HALAMAN_PENGURUS) {
      const res = await page.goto(url);
      expect(res?.status(), url).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await tanpaGulirHorizontal(page);
    }
    // Detail rapat seed + risalah + layar sesi.
    // Rapat seed (21 hari lalu) bisa jatuh di bulan sebelumnya, jadi dibuka lewat daftar risalah.
    await page.goto("/pengurus/rapat/risalah");
    const barisSeed = page.getByRole("listitem").filter({ hasText: "Rapat BPH bulanan" });
    await barisSeed.getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await tanpaGulirHorizontal(page);
    await expect(page.getByText("Riwayat versi", { exact: true })).toBeVisible();
    await tanpaGulirHorizontal(page);
    await page.screenshot({ path: `.verif/risalah-${page.viewportSize()!.width}.png`, fullPage: true });
    expect(galat, galat.join("\n")).toEqual([]);
  });

  test("Portal Anggota", async ({ page }) => {
    const galat: string[] = [];
    pantauKonsol(page, galat);
    await masuk(page, "anggota@demo.racana-ipb.id", /\/anggota/);
    for (const url of HALAMAN_ANGGOTA) {
      const res = await page.goto(url);
      expect(res?.status(), url).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await tanpaGulirHorizontal(page);
      await page.screenshot({ path: `.verif/${url.replaceAll("/", "_")}-${page.viewportSize()!.width}.png`, fullPage: true });
    }
    expect(galat, galat.join("\n")).toEqual([]);
  });
});
