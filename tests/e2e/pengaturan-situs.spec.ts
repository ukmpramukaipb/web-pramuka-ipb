/**
 * E2E Pengaturan Situs (mode demo) di ponsel 390 px: Kepala Bidang Huminfo mengubah judul Beranda, menambah tonggak
 * sejarah, mengisi alamat dan nomor WhatsApp; halaman publik langsung berubah, kotak "Contoh isi" tidak terlihat
 * pengunjung (hanya pengurus, sampai bagian disimpan), dan tautan wa.me benar. Diakhiri dengan "Kembalikan ke teks
 * awal" agar spesifikasi lain (mis. portal-publik) tetap melihat teks bawaan.
 *
 * Jalankan: PLAYWRIGHT_BASE_URL=http://localhost:3402 npx playwright test pengaturan-situs --project=mobile-360 --workers=1
 * (server: NEXT_DIST_DIR=.next-b ALLOW_DEMO_MODE=true npx next dev -p 3402).
 * Tangkapan layar: .verif/situs/*.png
 */
import { type Browser, expect as expectDasar, type Page, test } from "@playwright/test";
import { rasHidrasiHulu } from "./galat";

// Server dev bersama bisa sangat lambat saat berkas lain dikompilasi ulang; beri waktu longgar.
const expect = expectDasar.configure({ timeout: 180_000 });

const SANDI = "pramuka-demo";
const KABID_HUMINFO = "kabid.huminfo@demo.racana-ipb.id";
const FOTO = ".verif/situs";

test.use({ viewport: { width: 390, height: 844 } });
test.describe.configure({ mode: "serial" });

async function masuk(page: Page, email: string) {
  await page.goto("about:blank");
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("textbox", { name: "Kata sandi" }).fill(SANDI);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

async function keluar(page: Page) {
  await page.goto("about:blank");
  await page.context().clearCookies();
}

function pantau(page: Page, galat: string[]) {
  page.on("console", (m) => {
    if (m.type() === "error") galat.push(`[console] ${m.text()}`);
  });
  page.on("pageerror", (e) => rasHidrasiHulu(e.message) || galat.push(`[pageerror] ${e.message}`));
}

async function tanpaGulirSamping(page: Page) {
  const lebih = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(lebih, `gulir horizontal ${page.url()}`).toBeLessThanOrEqual(0);
}

async function simpan(page: Page, judul: string) {
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByText(`${judul} disimpan. Perubahan sudah tampil di situs.`).first()).toBeVisible();
}

/**
 * Kotak "Contoh isi" diperiksa lewat Server Action (POST ke halaman itu) setelah hidrasi. `diperiksa` = bagian masih
 * bawaan sehingga pemeriksaan pasti terjadi; tunggu jawabannya sebelum menilai ada/tidaknya kotak.
 */
async function catatanContoh(page: Page, path: string, diperiksa = true) {
  const jawaban = diperiksa ? page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === path, { timeout: 300_000 }) : null;
  await page.goto(path);
  if (jawaban) await jawaban;
  await page.waitForLoadState("networkidle");
  return page.getByRole("note", { name: "Catatan untuk pengurus" });
}

async function kembalikanSemua(browser: Browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await masuk(page, KABID_HUMINFO);
    for (const slug of ["beranda", "sejarah", "kontak"]) {
      await page.goto(`/pengurus/situs/${slug}`);
      const tombol = page.getByRole("button", { name: "Kembalikan", exact: true });
      await expect(tombol).toBeVisible();
      if (await tombol.isDisabled()) continue;
      await tombol.click();
      await page.getByRole("button", { name: "Ya, kembalikan" }).click();
      await expect(page.getByText(/dikembalikan ke teks awal/).first()).toBeVisible();
    }
  } finally {
    await page.close();
  }
}

test.describe("pengaturan situs", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "mobile-360", "Satu proyek saja: data demo dipakai bersama dan diubah berurutan.");
  });

  // Data demo bertahan selama server hidup: mulai dari teks bawaan walau putaran sebelumnya terhenti.
  test.beforeAll(async ({ browser }, info) => {
    if (info.project.name !== "mobile-360") return;
    test.setTimeout(900_000);
    await kembalikanSemua(browser);
  });

  // Hanya proyek mobile-360 yang mengubah data, jadi hanya ia yang perlu mengembalikan teks. Di proyek lain
  // akun Kepala Bidang Huminfo bisa saja sudah kehilangan Perannya (mis. setelah spesifikasi Ganti Kepengurusan).
  test.afterAll(async ({ browser }, info) => {
    if (info.project.name !== "mobile-360") return;
    test.setTimeout(900_000);
    await kembalikanSemua(browser);
  });

  test("Kepala Bidang Huminfo mengubah Beranda, Sejarah, dan Kontak; situs publik langsung berubah", async ({ page }) => {
    test.setTimeout(1_200_000);
    const galat: string[] = [];
    pantau(page, galat);
    const judul = `Kepanduan untuk mahasiswa IPB ${Date.now().toString().slice(-5)}`;
    const peristiwa = `Uji tonggak E2E ${Date.now().toString().slice(-5)}`;

    // 0. Pengunjung umum tidak melihat kotak "Contoh isi"; tahun "2025/2026" tidak menimpa isi di 390 px.
    await keluar(page);
    await expect(await catatanContoh(page, "/tentang/sejarah")).toHaveCount(0);
    const baris = page.locator("li").filter({ hasText: "2025/2026" });
    const tahun = await baris.getByText("2025/2026", { exact: true }).boundingBox();
    const isi = await baris.getByRole("heading", { level: 3 }).boundingBox();
    expect(tahun && isi && tahun.y + tahun.height <= isi.y + 1, "tahun di atas judul tonggak").toBe(true);
    await tanpaGulirSamping(page);
    await page.screenshot({ path: `${FOTO}/publik-sejarah-awal-390.png`, fullPage: true });

    // 1. Pengurus yang masuk melihat kotak itu, lengkap dengan tautan ke Pengaturan Situs.
    await masuk(page, KABID_HUMINFO);
    const catatan = await catatanContoh(page, "/tentang/sejarah");
    await expect(catatan).toBeVisible();
    await expect(catatan.getByRole("link", { name: "Ubah di Pengaturan Situs" })).toHaveAttribute("href", "/pengurus/situs/sejarah");

    // 2. Menu Pengaturan Situs → daftar bagian.
    await page.goto("/pengurus/situs");
    await expect(page.getByRole("heading", { level: 1, name: "Pengaturan Situs" })).toBeVisible();
    await tanpaGulirSamping(page);
    await page.screenshot({ path: `${FOTO}/pengaturan-daftar-390.png`, fullPage: true });

    // 3. Beranda: ubah judul besar.
    await page.getByRole("link", { name: /^Beranda/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Beranda" })).toBeVisible();
    await page.getByLabel("Judul besar").fill(judul);
    await expect(page.getByText("Ada perubahan yang belum disimpan.")).toBeVisible();
    await page.screenshot({ path: `${FOTO}/pengaturan-beranda-390.png`, fullPage: true });
    await simpan(page, "Beranda");
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(judul);
    await tanpaGulirSamping(page);

    // 4. Sejarah: tambah satu tonggak.
    await page.goto("/pengurus/situs/sejarah");
    await page.getByRole("button", { name: "Tambah tonggak" }).click();
    await expect(page.getByLabel("Tahun").last()).toBeFocused();
    await page.getByLabel("Tahun").last().fill("2027");
    await page.getByLabel("Peristiwa").last().fill(peristiwa);
    await page.getByLabel("Keterangan").last().fill("Paragraf pertama.\n\nParagraf kedua.");
    await tanpaGulirSamping(page);
    await page.screenshot({ path: `${FOTO}/pengaturan-sejarah-390.png`, fullPage: true });
    await simpan(page, "Sejarah");
    await expect(page.getByText("Terakhir disimpan")).toBeVisible();

    await page.goto("/tentang/sejarah");
    const baru = page.locator("li").filter({ hasText: peristiwa });
    await expect(baru).toBeVisible();
    await expect(baru.getByText("2027", { exact: true })).toBeVisible();
    await expect(baru.locator("p")).toHaveText(["Paragraf pertama.", "Paragraf kedua."]);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("note", { name: "Catatan untuk pengurus" }), "kotak contoh hilang setelah disimpan").toHaveCount(0);

    // 5. Kontak: alamat dan WhatsApp.
    await page.goto("/pengurus/situs/kontak");
    await page.getByRole("textbox", { name: "Alamat", exact: true }).fill("Jalan Uji Coba No. 9, Dramaga");
    await page.getByLabel("Nomor WhatsApp sekretariat").fill("0812-3456-7890");
    await expect(page.getByText("wa.me/6281234567890")).toBeVisible();
    await page.screenshot({ path: `${FOTO}/pengaturan-kontak-390.png`, fullPage: true });
    await simpan(page, "Kontak");

    // 6. Pengunjung umum: perubahan terlihat, kotak contoh tidak ada, tautan WhatsApp benar.
    await keluar(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(judul);
    await expect(page.getByText("Jalan Uji Coba No. 9, Dramaga").first()).toBeVisible();
    const waKaki = page.locator("footer").getByRole("link", { name: /WhatsApp 0812-3456-7890/ });
    await expect(waKaki).toHaveAttribute("href", /^https:\/\/wa\.me\/6281234567890\?text=/);
    await page.screenshot({ path: `${FOTO}/publik-beranda-390.png`, fullPage: true });

    await page.goto("/kontak");
    const tombolWa = page.getByRole("link", { name: /Chat lewat WhatsApp/ });
    await expect(tombolWa).toHaveAttribute("href", "https://wa.me/6281234567890?text=Halo%20Pramuka%20IPB%2C%20saya%20ingin%20bertanya.");
    await expect(page.getByText("0812-3456-7890").first()).toBeVisible();
    await expect(page.locator("address")).toContainText("Jalan Uji Coba No. 9, Dramaga");
    await tanpaGulirSamping(page);
    await page.screenshot({ path: `${FOTO}/publik-kontak-390.png`, fullPage: true });

    await expect(await catatanContoh(page, "/tentang/sejarah", false)).toHaveCount(0);
    await expect(page.locator("li").filter({ hasText: peristiwa })).toBeVisible();
    await page.screenshot({ path: `${FOTO}/publik-sejarah-baru-390.png`, fullPage: true });
    await expect(await catatanContoh(page, "/tentang/visi-misi"), "bagian lain tetap tanpa kotak bagi pengunjung").toHaveCount(0);

    expect(galat).toEqual([]);
  });

  test("tampilan desktop pengaturan dan halaman publik", async ({ page }) => {
    test.setTimeout(900_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    // Isian SEO diketik tanpa disimpan: terima peringatan "perubahan belum disimpan" saat pindah halaman.
    page.on("dialog", (d) => void d.accept());
    await masuk(page, KABID_HUMINFO);
    await page.goto("/pengurus/situs");
    await page.screenshot({ path: `${FOTO}/pengaturan-daftar-1440.png`, fullPage: true });
    await page.goto("/pengurus/situs/sejarah");
    await expect(page.getByRole("navigation", { name: "Bagian Pengaturan Situs" })).toBeVisible();
    await page.screenshot({ path: `${FOTO}/pengaturan-sejarah-1440.png`, fullPage: true });
    await page.goto("/pengurus/situs/pratinjau-tautan");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Deskripsi singkat").fill("Racana mahasiswa IPB University. Ikuti kegiatan kepanduan dan daftar sebagai Tamu Racana.");
    await expect(page.getByRole("group", { name: "Pratinjau tautan" })).toContainText("Ikuti kegiatan kepanduan");
    await page.screenshot({ path: `${FOTO}/pengaturan-seo-1440.png`, fullPage: true });
    await page.goto("/pengurus/situs/kontak");
    await page.screenshot({ path: `${FOTO}/pengaturan-kontak-1440.png`, fullPage: true });
    await keluar(page);
    await page.goto("/tentang/sejarah");
    await page.screenshot({ path: `${FOTO}/publik-sejarah-1440.png`, fullPage: true });
    await page.goto("/kontak");
    await page.screenshot({ path: `${FOTO}/publik-kontak-1440.png`, fullPage: true });
  });

  test("peran lain tidak bisa membuka Pengaturan Situs", async ({ page }) => {
    await masuk(page, "bendahara@demo.racana-ipb.id");
    await page.goto("/pengurus/situs");
    await expect(page.getByRole("heading", { level: 1, name: "Anda tidak memiliki akses" })).toBeVisible();
  });
});
