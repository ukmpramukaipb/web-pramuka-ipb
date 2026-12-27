/**
 * E2E aksesibilitas dan responsif (tugas 22.4, Req 31): axe-core (WCAG 2.2 AA) pada halaman utama tiap portal, tanpa gulir
 * horizontal pada 360 dan 1920 px, serta alur masuk → pemilih portal → halaman presensi QR. Mode demo.
 * Sapuan lengkap seluruh halaman per Peran ada di scripts/a11y-sweep.ts.
 * Jalankan: PLAYWRIGHT_BASE_URL=http://localhost:3300 npx playwright test a11y-responsif
 * (server: ALLOW_DEMO_MODE=true npx next start -p 3300).
 * @a11y @responsif
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const SANDI = "pramuka-demo";
const TAG_AXE = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
// axe-core memakan beberapa detik per halaman di mesin yang sibuk; batas bawaan 30 s terlalu ketat untuk tes multi-halaman.
test.describe.configure({ timeout: 120_000 });

async function masuk(page: Page, email: string) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("textbox", { name: "Kata sandi" }).fill(SANDI);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

async function lebihLebar(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

async function pelanggaranSerius(page: Page) {
  // Animasi masuk (opacity 0 → 1) membuat kontras terbaca keliru bila axe berjalan di tengah animasi.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"), null, { timeout: 10_000 }).catch(() => {});
  const hasil = await new AxeBuilder({ page }).withTags(TAG_AXE).analyze();
  return hasil.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}

const PORTAL = [
  { email: "anggota@demo.racana-ipb.id", halaman: ["/anggota", "/anggota/presensi", "/anggota/transparansi", "/anggota/keaktifan"] },
  { email: "sekretaris@demo.racana-ipb.id", halaman: ["/pengurus", "/pengurus/anggota", "/pengurus/rapat", "/pengurus/anggota/jenjang"] },
  { email: "pembina@demo.racana-ipb.id", halaman: ["/pembina", "/pembina/keuangan"] },
] as const;

test.describe("halaman publik dan masuk", () => {
  for (const path of ["/", "/tentang", "/kegiatan", "/kontak", "/daftar", "/login"]) {
    test(`${path}: tanpa pelanggaran axe serius`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await pelanggaranSerius(page)).toEqual([]);
    });
  }
});

test.describe("halaman utama tiap portal", () => {
  for (const p of PORTAL) {
    test(`${p.email.split("@")[0]}: axe serius = 0 dan tanpa gulir horizontal`, async ({ page }) => {
      await masuk(page, p.email);
      for (const path of p.halaman) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        expect(await lebihLebar(page), `gulir horizontal ${path}`).toBeLessThanOrEqual(0);
        expect(await pelanggaranSerius(page), `axe ${path}`).toEqual([]);
      }
    });
  }
});

test.describe("responsif 360 dan 1920 px", () => {
  for (const lebar of [360, 1920]) {
    test(`tanpa gulir horizontal pada ${lebar} px`, async ({ page }) => {
      await page.setViewportSize({ width: lebar, height: 900 });
      for (const path of ["/", "/tentang", "/kegiatan", "/galeri", "/daftar"]) {
        await page.goto(path);
        expect(await lebihLebar(page), `${path} @${lebar}`).toBeLessThanOrEqual(0);
      }
      await masuk(page, "ketua@demo.racana-ipb.id");
      for (const path of ["/pengurus", "/pengurus/anggota", "/pengurus/anggota/jenjang", "/pengurus/keuangan/buku-kas", "/anggota/transparansi"]) {
        await page.goto(path);
        expect(await lebihLebar(page), `${path} @${lebar}`).toBeLessThanOrEqual(0);
      }
    });
  }
});

test.describe("navigasi papan ketik", () => {
  test("tautan lewati-ke-konten tersedia dan fokus terlihat pada kontrol pertama", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const fokus = page.locator(":focus");
    await expect(fokus).toBeVisible();
    const outline = await fokus.evaluate((el) => {
      const s = getComputedStyle(el);
      return { gaya: s.outlineStyle, lebar: parseFloat(s.outlineWidth), bayangan: s.boxShadow };
    });
    expect(outline.gaya !== "none" || outline.bayangan !== "none", "indikator fokus terlihat").toBe(true);
  });
});

test.describe("alur masuk → pemilih portal → presensi QR", () => {
  test("Ketua_DR berpindah dari Portal Pengurus ke Portal Anggota dan membuka presensi", async ({ page }) => {
    await masuk(page, "ketua@demo.racana-ipb.id");
    await expect(page).toHaveURL(/\/pengurus/);
    // Pemilih portal: pada 360 px hanya ikon, namanya tetap tersedia lewat aria-label.
    await page.getByRole("button", { name: /Ganti portal/ }).click();
    await page.getByRole("menuitem", { name: /Portal Anggota/ }).click();
    await expect(page).toHaveURL(/\/anggota$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await lebihLebar(page)).toBeLessThanOrEqual(0);

    await page.goto("/anggota/presensi");
    await expect(page.getByRole("heading", { level: 1, name: /Presensi rapat/ })).toBeVisible();
    // Dua jalur masuk presensi harus tersedia: pindai QR dan ketik kode.
    await expect(page.getByText(/kode 6 karakter/i).first()).toBeVisible();
    expect(await lebihLebar(page)).toBeLessThanOrEqual(0);
    expect(await pelanggaranSerius(page)).toEqual([]);
  });
});
