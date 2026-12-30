/**
 * CMS ramah orang awam (mode demo): Staf Huminfo di ponsel 390 px menulis berita dengan teks tebal dan daftar,
 * melampirkan foto kamera 6 MB (dikecilkan di peramban lalu diunggah per foto), menerbitkan, lalu halaman publik
 * menampilkan format, paragraf terpisah, dan semua foto. Berita kedua dijadwalkan besok dan tidak tampil publik.
 *
 * Jalankan: PLAYWRIGHT_BASE_URL=http://localhost:3401 npx playwright test cms-mudah --project=mobile-360 --project=desktop-1440
 * (server: ALLOW_DEMO_MODE=true npx next dev -p 3401, atau build produksi).
 */
import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { rasHidrasiHulu } from "./galat";

const SANDI = "pramuka-demo";
const FOLDER = ".verif/agent-a";
const TAG_AXE = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

type Pelanggaran = { id: string; impact?: string | null; nodes: { target: unknown[] }[] };
const seriusSaja = (v: Pelanggaran[]) =>
  v.filter((x) => x.impact === "serious" || x.impact === "critical").map((x) => `${x.id} (${x.impact}): ${x.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);

async function masuk(page: Page, email: string) {
  await page.goto("about:blank");
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("textbox", { name: "Kata sandi" }).fill(SANDI);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 180_000 });
}

/** Buat JPEG "foto kamera" (4000×3000, bergradien + derau) berukuran ±6 MB langsung di peramban. */
async function buatJpeg(page: Page, targetMb: number, lebar = 4000, tinggi = 3000): Promise<Buffer> {
  const base64 = await page.evaluate(
    async ({ targetMb, lebar, tinggi }) => {
      const k = document.createElement("canvas");
      k.width = lebar;
      k.height = tinggi;
      const ctx = k.getContext("2d")!;
      const g = ctx.createLinearGradient(0, 0, lebar, tinggi);
      g.addColorStop(0, "#2e6418");
      g.addColorStop(0.5, "#f9be12");
      g.addColorStop(1, "#6a2d51");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, lebar, tinggi);
      const data = ctx.getImageData(0, 0, lebar, tinggi);
      let s = 1234567;
      for (let i = 0; i < data.data.length; i += 4) {
        s = (s * 1103515245 + 12345) & 0x7fffffff;
        const d = (s % 90) - 45;
        data.data[i] = Math.max(0, Math.min(255, data.data[i]! + d));
        data.data[i + 1] = Math.max(0, Math.min(255, data.data[i + 1]! + ((d * 7) % 45)));
        data.data[i + 2] = Math.max(0, Math.min(255, data.data[i + 2]! - d));
      }
      ctx.putImageData(data, 0, 0);
      let pilihan: Blob | null = null;
      for (const q of [0.98, 0.95, 0.92, 0.9, 0.86, 0.82, 0.78, 0.74, 0.7, 0.65, 0.6]) {
        const b = await new Promise<Blob | null>((r) => k.toBlob(r, "image/jpeg", q));
        if (!b) continue;
        pilihan = b;
        if (b.size <= targetMb * 1.25 * 1024 * 1024) break;
      }
      const buf = new Uint8Array(await pilihan!.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return btoa(bin);
    },
    { targetMb, lebar, tinggi },
  );
  return Buffer.from(base64, "base64");
}

function pantau(page: Page, galat: string[]) {
  page.on("pageerror", (e) => rasHidrasiHulu(e.message) || galat.push(`[pageerror] ${e.message}`));
}

const slugDari = (judul: string) =>
  judul
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

async function halamanPublik(browser: Browser, path: string) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "id-ID", timezoneId: "Asia/Jakarta" });
  const page = await ctx.newPage();
  const res = await page.goto(path);
  return { ctx, page, status: res?.status() ?? 0 };
}

test.describe("CMS berita dari ponsel", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("tulis berita berformat + foto 6 MB → terbit; berita terjadwal tersembunyi", async ({ page, browser }, info) => {
    test.skip(info.project.name !== "mobile-360", "Alur ponsel cukup sekali (viewport 390 px diatur di berkas ini).");
    test.setTimeout(600_000);
    const galat: string[] = [];
    pantau(page, galat);
    const stempel = Date.now().toString(36);
    const judul = `Bakti Desa Uji CMS ${stempel}`;

    await masuk(page, "huminfo@demo.racana-ipb.id");
    await page.goto("/pengurus/huminfo/konten");
    await expect(page.getByRole("heading", { level: 1, name: /Konten publik/i })).toBeVisible();
    await page.getByRole("link", { name: "Tulis berita baru" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Tulis berita baru" })).toBeVisible({ timeout: 120_000 });

    await page.getByLabel("Judul berita").fill(judul);
    const isi = page.getByRole("textbox", { name: /Isi berita/ });
    await expect(isi).toBeVisible({ timeout: 120_000 });
    await isi.click();
    await page.keyboard.type("Paragraf pertama berita uji dari ponsel. ");
    await page.getByRole("button", { name: "Tebal" }).click();
    await page.keyboard.type("Teks yang ditebalkan");
    await page.getByRole("button", { name: "Tebal" }).click();
    await page.keyboard.press("Enter");
    await page.keyboard.type("Paragraf kedua yang terpisah.");
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Poin" }).click();
    await page.keyboard.type("Butir satu");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Butir dua");

    // Foto kamera 6 MB + foto kedua.
    const besar = await buatJpeg(page, 6);
    expect(besar.byteLength, "foto uji ≥ 5,5 MB").toBeGreaterThan(5.5 * 1024 * 1024);
    const kedua = await buatJpeg(page, 1, 1600, 1200);
    const input = page.locator('input[type="file"]');
    await input.setInputFiles([
      { name: "IMG_20270110_0800.jpg", mimeType: "image/jpeg", buffer: besar },
      { name: "IMG_20270110_0815.jpg", mimeType: "image/jpeg", buffer: kedua },
    ]);
    const siap = page.getByText(/^Siap\. .+ dikecilkan menjadi .+\.$/);
    await expect(siap).toHaveCount(2, { timeout: 90_000 });
    const teksSiap = await siap.first().innerText();
    const kb = /menjadi ([\d.,]+) (KB|MB)/.exec(teksSiap);
    expect(kb, teksSiap).not.toBeNull();
    const hasilByte = Number(kb![1]!.replace(/\./g, "").replace(",", ".")) * (kb![2] === "MB" ? 1024 * 1024 : 1024);
    expect(hasilByte, "hasil kompresi di bawah 1 MB").toBeLessThan(1024 * 1024);
    await page.getByLabel("Keterangan foto").first().fill("Warga dan relawan mengecat ruang kelas");
    await page.waitForTimeout(900); // simpan otomatis di perangkat
    await expect(page.getByText(/Tersimpan di perangkat ini pukul/).filter({ visible: true })).toBeVisible();

    const axeEditor = await new AxeBuilder({ page }).withTags(TAG_AXE).analyze();
    expect(seriusSaja(axeEditor.violations), "axe editor berita").toEqual([]);
    await page.screenshot({ path: `${FOLDER}/editor-390.png`, fullPage: false });
    await page.screenshot({ path: `${FOLDER}/editor-390-penuh.png`, fullPage: true });

    // Pratinjau seperti di situs, sebelum disimpan.
    await page.getByRole("button", { name: "Pratinjau" }).click();
    const pratinjau = page.getByRole("dialog", { name: /Pratinjau/ });
    await expect(pratinjau.locator("strong", { hasText: "Teks yang ditebalkan" })).toBeVisible();
    await pratinjau.locator("img").first().evaluate((i) => (i as HTMLImageElement).decode());
    await page.waitForTimeout(600); // animasi judul selesai
    await page.screenshot({ path: `${FOLDER}/pratinjau-390.png` });
    await pratinjau.getByRole("button", { name: "Tutup" }).click();

    await page.getByRole("button", { name: "Terbitkan", exact: true }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Ya, terbitkan berita" }).click();
    await expect(page.getByText("Berita sudah tampil di situs.")).toBeVisible({ timeout: 60_000 });
    await page.waitForURL(/\/pengurus\/huminfo\/konten\/[0-9a-f-]{36}$/, { timeout: 60_000 });

    // Halaman publik: format, paragraf, semua foto, lightbox.
    const slug = slugDari(judul);
    const pub = await halamanPublik(browser, `/kegiatan/${slug}`);
    expect(pub.status).toBe(200);
    const artikel = pub.page.locator("article");
    await expect(artikel.getByRole("heading", { level: 1, name: judul })).toBeVisible();
    await expect(artikel.locator("strong", { hasText: "Teks yang ditebalkan" })).toBeVisible();
    await expect(artikel.locator("p", { hasText: "Paragraf pertama berita uji" })).toHaveCount(1);
    await expect(artikel.locator("p", { hasText: "Paragraf kedua yang terpisah." })).toHaveCount(1);
    await expect(artikel.locator("ul li").filter({ hasText: /^Butir/ })).toHaveText(["Butir satu", "Butir dua"]);
    await expect(artikel.getByRole("button", { name: /Buka foto \d dari 2/ })).toHaveCount(2);
    const gambarTerisi = await artikel.locator("button img").evaluateAll((imgs) => Promise.all(imgs.map((i) => (i as HTMLImageElement).decode().then(() => (i as HTMLImageElement).naturalWidth).catch(() => 0))));
    expect(gambarTerisi.every((w) => w > 0), `foto termuat: ${gambarTerisi.join(",")}`).toBe(true);
    const sampul = await pub.page.request.get(`/api/konten/gambar/${(await artikel.locator("button img").first().getAttribute("src"))!.split("/api/konten/gambar/")[1]}`);
    expect(sampul.headers()["cache-control"]).toContain("public");
    expect(sampul.headers()["content-type"]).toMatch(/image\/(webp|jpeg)/);
    await pub.page.waitForTimeout(600);
    const axeArtikel = await new AxeBuilder({ page: pub.page }).withTags(TAG_AXE).analyze();
    expect(seriusSaja(axeArtikel.violations), "axe artikel").toEqual([]);
    await pub.page.screenshot({ path: `${FOLDER}/publik-390.png`, fullPage: true });
    await artikel.getByRole("button", { name: /Buka foto 2 dari 2/ }).click();
    const lb = pub.page.getByRole("dialog");
    await expect(lb.getByText("Foto 2 dari 2")).toBeVisible();
    await pub.page.keyboard.press("ArrowLeft");
    await expect(lb.getByText("Foto 1 dari 2")).toBeVisible();
    await expect(lb.getByText("Warga dan relawan mengecat ruang kelas")).toBeVisible();
    await pub.page.screenshot({ path: `${FOLDER}/lightbox-390.png` });
    await pub.page.keyboard.press("Escape");
    await expect(lb).toBeHidden();
    await pub.ctx.close();

    // Berita kedua dijadwalkan besok: tidak tampil publik, tetapi bisa dipratinjau pengurus.
    const judul2 = `Pengumuman Terjadwal ${stempel}`;
    await page.goto("/pengurus/huminfo/konten/baru");
    await page.getByLabel("Judul berita").fill(judul2);
    await page.getByRole("textbox", { name: /Isi berita/ }).click();
    await page.keyboard.type("Pengumuman ini baru boleh tampil besok pagi.");
    await page.getByText("Pilih tanggal dan jam").click();
    const besok = new Date(Date.now() + 7 * 3_600_000 + 24 * 3_600_000).toISOString().slice(0, 10);
    await page.getByLabel("Tanggal dan jam (WIB)").fill(`${besok}T08:00`);
    await expect(page.getByText(/disembunyikan dan tampil otomatis/)).toBeVisible();
    await page.getByRole("button", { name: "Jadwalkan terbit" }).click();
    await expect(page.getByText(/dijadwalkan\. Tampil di situs mulai/i)).toBeVisible({ timeout: 60_000 });
    await page.waitForURL(/\/pengurus\/huminfo\/konten\/[0-9a-f-]{36}$/, { timeout: 60_000 });
    await expect(page.getByText("Terjadwal", { exact: true }).filter({ visible: true }).first()).toBeVisible();
    const id2 = page.url().split("/").pop()!;

    const tersembunyi = await halamanPublik(browser, `/kegiatan/${slugDari(judul2)}`);
    expect(tersembunyi.status, "berita terjadwal tidak boleh terbuka publik").toBe(404);
    await tersembunyi.page.goto("/kegiatan");
    await expect(tersembunyi.page.getByText(judul)).toBeVisible();
    await expect(tersembunyi.page.getByText(judul2)).toHaveCount(0);
    const pratinjauPublik = await tersembunyi.page.goto(`/kegiatan/pratinjau/${id2}`);
    expect(pratinjauPublik?.status(), "pratinjau tertutup untuk pengunjung").toBe(404);
    await tersembunyi.ctx.close();

    const p = await page.goto(`/kegiatan/pratinjau/${id2}`);
    expect(p?.status()).toBe(200);
    await expect(page.getByText(/Dijadwalkan tampil mulai/)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: judul2 })).toBeVisible();

    expect(galat, "galat halaman").toEqual([]);
  });
});

test.describe("Album galeri dari ponsel", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("tiga foto, urutkan, jadikan sampul, terbitkan; galeri publik dengan lightbox papan ketik; tanpa pelanggaran axe serius", async ({ page, browser }, info) => {
    test.skip(info.project.name !== "mobile-360", "Alur ponsel cukup sekali.");
    test.setTimeout(600_000);
    const galat: string[] = [];
    pantau(page, galat);
    const judul = `Album Uji ${Date.now().toString(36)}`;
    // Admin_Sistem boleh membuka CMS dan menulis konten.
    await masuk(page, "admin@demo.racana-ipb.id");
    await page.goto("/pengurus/huminfo/konten");
    await expect(page.getByRole("heading", { level: 1, name: /Konten publik/i })).toBeVisible({ timeout: 120_000 });
    await expect(page.getByRole("link", { name: "Tulis berita baru" }).first()).toBeVisible();
    await page.goto("/pengurus/huminfo/konten/baru?jenis=galeri");
    await expect(page.getByRole("heading", { level: 1, name: "Buat album galeri" })).toBeVisible({ timeout: 120_000 });
    await page.getByLabel("Judul album").fill(judul);
    await page.getByLabel("Deskripsi album").fill("Baris pertama deskripsi.\nBaris kedua.");
    const foto = await Promise.all([buatJpeg(page, 1, 1200, 900), buatJpeg(page, 1, 900, 1200), buatJpeg(page, 1, 1000, 1000)]);
    await page.locator('input[type="file"]').setInputFiles(foto.map((buffer, i) => ({ name: `ALBUM_${i + 1}.jpg`, mimeType: "image/jpeg", buffer })));
    await expect(page.getByText(/^Siap\./)).toHaveCount(3, { timeout: 120_000 });
    // Foto ke-3 dijadikan sampul, lalu foto ke-1 (kini ke-2) diturunkan.
    await page.getByRole("button", { name: "Jadikan sampul: foto 3" }).click();
    await page.getByRole("button", { name: "Turun: foto 2" }).click();
    const urutan = await page.locator('ol[aria-label^="Daftar foto"] > li').evaluateAll((li) => li.map((x) => x.textContent?.match(/ALBUM_\d/)?.[0]));
    expect(urutan).toEqual(["ALBUM_3", "ALBUM_2", "ALBUM_1"]);
    await page.getByLabel("Keterangan foto").first().fill("Sampul album: api unggun");

    const axeEditor = await new AxeBuilder({ page }).withTags(TAG_AXE).analyze();
    expect(seriusSaja(axeEditor.violations), "axe editor").toEqual([]);

    await page.getByRole("button", { name: "Terbitkan", exact: true }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Ya, terbitkan album" }).click();
    await expect(page.getByText("Album sudah tampil di situs.")).toBeVisible({ timeout: 60_000 });
    await page.waitForURL(/\/pengurus\/huminfo\/konten\/[0-9a-f-]{36}$/, { timeout: 60_000 });

    const pub = await halamanPublik(browser, "/galeri");
    const album = pub.page.getByRole("region", { name: judul });
    await expect(album).toBeVisible();
    await expect(album.getByRole("button", { name: /Buka foto \d dari 3/ })).toHaveCount(3);
    await expect(album.getByRole("button", { name: "Buka foto 1 dari 3: Sampul album: api unggun" })).toBeVisible();
    // Papan ketik: Tab ke foto pertama, Enter membuka, panah kanan pindah, Esc menutup dan fokus kembali.
    const pertama = album.getByRole("button", { name: /Buka foto 1 dari 3/ });
    await pertama.focus();
    await pub.page.keyboard.press("Enter");
    const lb = pub.page.getByRole("dialog", { name: judul });
    await expect(lb.getByText("Foto 1 dari 3")).toBeVisible();
    await expect(lb.getByText("Sampul album: api unggun")).toBeVisible();
    await pub.page.keyboard.press("ArrowRight");
    await expect(lb.getByText("Foto 2 dari 3")).toBeVisible();
    const axeLightbox = await new AxeBuilder({ page: pub.page }).withTags(TAG_AXE).analyze();
    expect(seriusSaja(axeLightbox.violations), "axe lightbox").toEqual([]);
    await pub.page.keyboard.press("Escape");
    await expect(lb).toBeHidden();
    await expect(pertama).toBeFocused();
    const axeGaleri = await new AxeBuilder({ page: pub.page }).withTags(TAG_AXE).analyze();
    expect(seriusSaja(axeGaleri.violations), "axe galeri").toEqual([]);
    await pub.page.screenshot({ path: `${FOLDER}/galeri-390.png`, fullPage: false });
    await pub.ctx.close();
    expect(galat, "galat halaman").toEqual([]);
  });
});

test.describe("CMS berita di laptop", () => {
  test("editor di desktop", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop-1440", "Tangkapan layar desktop.");
    test.setTimeout(400_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await masuk(page, "kabid.huminfo@demo.racana-ipb.id");
    await page.goto("/pengurus/huminfo/konten/baru");
    await expect(page.getByRole("heading", { level: 1, name: "Tulis berita baru" })).toBeVisible({ timeout: 120_000 });
    await page.getByLabel("Judul berita").fill("Contoh tampilan editor di laptop");
    await page.getByRole("textbox", { name: /Isi berita/ }).click();
    await page.keyboard.type("Isi contoh untuk tangkapan layar.");
    await page.screenshot({ path: `${FOLDER}/editor-1440.png` });
    page.once("dialog", (d) => void d.accept()); // peringatan perubahan belum disimpan
    await page.getByRole("link", { name: "Konten Publik" }).first().click();
    await page.waitForURL(/\/pengurus\/huminfo\/konten$/);
    const thumb = await page.locator("main ul li img").evaluateAll((imgs) => Promise.all(imgs.map((i) => (i as HTMLImageElement).decode().then(() => (i as HTMLImageElement).naturalWidth).catch(() => 0))));
    expect(thumb.every((w) => w > 0), `thumbnail termuat: ${thumb.join(",")}`).toBe(true);
    await page.screenshot({ path: `${FOLDER}/daftar-1440.png` });
  });
});
