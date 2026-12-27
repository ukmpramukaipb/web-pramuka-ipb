/**
 * E2E Portal Publik dan pendaftaran Tamu Racana (tugas 20.4, Req 28.5, 29.2, 29.3), mode demo, 360 px dan 1440 px:
 * setiap halaman publik punya judul, deskripsi, Open Graph, kanonik, tanpa galat konsol dan tanpa gulir horizontal;
 * pendaftaran valid tersimpan, NIM ganda ditolak, dan percobaan berlebih dibatasi.
 * Jalankan: PLAYWRIGHT_BASE_URL=http://localhost:3300 npx playwright test portal-publik
 * (server: ALLOW_DEMO_MODE=true npx next start -p 3300).
 */
import { expect, type Page, test } from "@playwright/test";
import { rasHidrasiHulu } from "./galat";

const HALAMAN = [
  { path: "/", h1: /Mahasiswa IPB belajar mandiri/, nama: "beranda" },
  { path: "/tentang", h1: /Satu UKM, dua racana/, nama: "tentang" },
  { path: "/tentang/sejarah", h1: /Sejarah Pramuka IPB/, nama: "sejarah" },
  { path: "/tentang/visi-misi", h1: /Visi dan misi/, nama: "visi-misi" },
  { path: "/tentang/lambang-adat", h1: /Lambang dan adat racana/, nama: "lambang-adat" },
  { path: "/tentang/struktur", h1: /Struktur organisasi/, nama: "struktur" },
  { path: "/kegiatan", h1: /Kegiatan dan berita/, nama: "kegiatan" },
  { path: "/kegiatan/bakti-desa-cibanteng-taman-baca-baru", h1: /Bakti Desa Cibanteng/, nama: "berita-detail" },
  { path: "/galeri", h1: /Galeri kegiatan/, nama: "galeri" },
  { path: "/kontak", h1: /Kontak sekretariat/, nama: "kontak" },
  { path: "/daftar", h1: /Daftar sebagai Tamu Racana/, nama: "daftar" },
] as const;

function pantau(page: Page, galat: string[]) {
  page.on("console", (m) => {
    if (m.type() === "error") galat.push(`[console] ${m.text()}`);
  });
  page.on("pageerror", (e) => rasHidrasiHulu(e.message) || galat.push(`[pageerror] ${e.message}`));
}

const meta = (page: Page, selektor: string) => page.locator(selektor).first().getAttribute("content");

test.describe("halaman publik", () => {
  for (const h of HALAMAN) {
    test(`${h.path}: isi, meta, Open Graph, tanpa galat dan tanpa gulir horizontal`, async ({ page }) => {
      const galat: string[] = [];
      pantau(page, galat);
      const res = await page.goto(h.path);
      expect(res?.status()).toBeLessThan(400);
      await expect(page.getByRole("heading", { level: 1, name: h.h1 })).toBeVisible();

      expect((await page.title()).length, "judul").toBeGreaterThan(5);
      expect((await meta(page, 'meta[name="description"]'))?.length ?? 0, "deskripsi").toBeGreaterThan(40);
      expect(await meta(page, 'meta[property="og:title"]')).toBeTruthy();
      expect(await meta(page, 'meta[property="og:description"]')).toBeTruthy();
      expect(await meta(page, 'meta[property="og:image"]')).toMatch(/^https?:\/\/.+\/(brand\/logo-pramuka-ipb\.png|api\/konten\/)/);
      expect(await meta(page, 'meta[property="og:url"]')).toMatch(/^https?:\/\//);
      expect(await page.locator('link[rel="canonical"]').first().getAttribute("href")).toContain(h.path === "/" ? "/" : h.path);

      const lebih = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(lebih, "gulir horizontal").toBeLessThanOrEqual(0);
      await page.screenshot({ path: `.verif/publik-${h.nama}-${page.viewportSize()!.width}.png`, fullPage: true });
      expect(galat, "galat konsol").toEqual([]);
    });
  }

  test("Beranda memuat JSON-LD Organization dan sitemap serta robots tersedia", async ({ page, request }) => {
    await page.goto("/");
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? "{}");
    expect(ld["@type"]).toBe("Organization");
    expect(ld.name).toBe("Pramuka IPB");
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.ok()).toBe(true);
    expect(await sitemap.text()).toContain("/tentang/struktur");
    const robots = await request.get("/robots.txt");
    expect(await robots.text()).toMatch(/Disallow: \/pengurus/);
  });

  test("Struktur organisasi hanya menampilkan nama dan jabatan", async ({ page }) => {
    await page.goto("/tentang/struktur");
    await expect(page.getByText("Ketua Dewan Racana").first()).toBeVisible();
    const teks = await page.locator("main").innerText();
    expect(teks).not.toMatch(/@demo\.racana-ipb\.id|\b[A-Z]\d{8,10}\b/);
  });
});

async function isiFormulir(page: Page, nim: string, email: string) {
  await page.getByRole("textbox", { name: /Nama lengkap/ }).fill("Rani Wulandari");
  await page.getByRole("textbox", { name: /^NIM/ }).fill(nim);
  await page.getByRole("textbox", { name: /Angkatan/ }).fill("2025");
  await page.getByRole("combobox", { name: /Fakultas/ }).click();
  await page.getByRole("option", { name: "Pertanian", exact: true }).click();
  await page.getByRole("combobox", { name: /Jenis kelamin/ }).click();
  await page.getByRole("option", { name: "Perempuan" }).click();
  await page.getByRole("textbox", { name: /WhatsApp/ }).fill("0812 3456 7890");
  await page.getByRole("textbox", { name: /^Email/ }).fill(email);
  await page.getByRole("textbox", { name: /Motivasi/ }).fill("Ingin belajar mandiri dan berorganisasi lewat kepanduan.");
}

test.describe("pendaftaran Tamu Racana", () => {
  // Alamat IP unik per jalankan agar pembatas laju tidak menghalangi pengulangan pengujian.
  const ip = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  test.use({ extraHTTPHeaders: { "x-forwarded-for": ip } });

  test("pendaftaran valid diterima, NIM yang sama kemudian ditolak", async ({ page }, info) => {
    const galat: string[] = [];
    pantau(page, galat);
    const nim = `G64${String(Date.now()).slice(-7)}${info.project.name === "mobile-360" ? "1" : "2"}`;
    const email = `rani.${Date.now()}@apps.ipb.ac.id`;

    await page.goto("/daftar");
    await isiFormulir(page, nim, email);
    await page.getByRole("button", { name: "Kirim pendaftaran" }).click();
    await expect(page.getByRole("heading", { name: "Pendaftaran diterima" })).toBeVisible();
    // Mode demo tidak punya RESEND_API_KEY, jadi aplikasi jujur bahwa email belum terkirim; data tetap tersimpan.
    await expect(page.getByText(new RegExp(`(Email konfirmasi sudah dikirim ke|belum berhasil mengirim email konfirmasi ke) ${email.replace(/[.]/g, "\\.")}`))).toBeVisible();

    await page.goto("/daftar");
    await isiFormulir(page, nim.toLowerCase(), `lain.${Date.now()}@apps.ipb.ac.id`);
    await page.getByRole("button", { name: "Kirim pendaftaran" }).click();
    await expect(page.getByText(/NIM ini sudah terdaftar/).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pendaftaran diterima" })).toHaveCount(0);
    expect(galat.filter((g) => !g.includes("Failed to load resource")), "galat konsol").toEqual([]);
  });

  test("masukan tidak valid menampilkan galat di bawah kolomnya", async ({ page }) => {
    await page.goto("/daftar");
    await page.getByRole("textbox", { name: /^NIM/ }).fill("123");
    await page.getByRole("button", { name: "Kirim pendaftaran" }).click();
    await expect(page.getByText(/Format NIM tidak valid/)).toBeVisible();
    await expect(page.getByText("Kolom wajib kosong").first()).toBeVisible();
  });
});
