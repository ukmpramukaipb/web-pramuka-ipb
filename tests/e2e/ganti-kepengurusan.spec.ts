/**
 * E2E akun, Peran, dan Ganti Kepengurusan (mode demo), semuanya sebagai Admin Sistem:
 *  - keempat langkah wizard sampai aktif, lalu halaman Struktur publik menampilkan pengurus baru;
 *  - "Buat akun untuk yang belum punya": pratinjau, konfirmasi, ringkasan, lalu akun tampil di Pengguna & Peran
 *    dengan Peran Anggota; dialog Beri Peran menjelaskan Peran dalam bahasa sehari-hari;
 *  - tutup lalu buka pendaftaran dari Admin > Pendaftaran & Keaktifan, jadwal otomatis, halaman Pendaftar.
 * Di ponsel (360 px) wizard, Pengguna & Peran, Buat Akun, dan Tentang Peran diperiksa tanpa mengubah data.
 *
 * Jalankan: PLAYWRIGHT_BASE_URL=http://localhost:3403 npx playwright test ganti-kepengurusan
 * (server: NEXT_DIST_DIR=.next-c ALLOW_DEMO_MODE=true npx next dev -p 3403).
 * Suite ini mengubah data demo; mulai ulang server bila ingin keadaan awal yang bersih.
 */
import { expect as expectDasar, type Page, test } from "@playwright/test";
import { rasHidrasiHulu } from "./galat";

const SANDI = "pramuka-demo";
// Server dev mengompilasi halaman saat pertama dibuka; beri waktu lebih untuk menunggu tampilan.
const expect = expectDasar.configure({ timeout: 60_000 });
const SHOTS = ".verif/c-agent";

async function masuk(page: Page, email: string) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("textbox", { name: "Kata sandi" }).fill(SANDI);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { waitUntil: "domcontentloaded" });
}

/** Buka halaman dan tunggu sampai selesai dimuat (termasuk hidrasi di server dev yang lambat). */
async function buka(page: Page, path: string) {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 120_000 }).catch(() => {});
}

function pantau(page: Page, galat: string[]) {
  page.on("console", (m) => {
    if (m.type() === "error" && !rasHidrasiHulu(m.text())) galat.push(`[console] ${m.text()}`);
  });
  page.on("pageerror", (e) => rasHidrasiHulu(e.message) || galat.push(`[pageerror] ${e.message}`));
}

/**
 * Tangkapan layar tanpa menyembunyikan kursor teks: penyembunyian kursor bawaan Playwright mengubah
 * atribut style input dan memicu peringatan hidrasi palsu bila halaman dev belum selesai dihidrasi.
 */
async function foto(page: Page, path: string, fullPage = true) {
  await page.screenshot({ path, fullPage, caret: "initial" });
}

async function tanpaGulirSamping(page: Page) {
  const lebih = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(lebih, "gulir horizontal").toBeLessThanOrEqual(0);
}

/** Buka pemilih orang (combobox) lalu pilih nama lewat pencarian. */
async function pilihOrang(page: Page, label: RegExp, nama: string) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByPlaceholder("Ketik nama atau NIM").fill(nama.split(" ")[0]!);
  await page.getByRole("option", { name: new RegExp(nama) }).first().click();
  await expect(page.getByRole("combobox", { name: label })).toContainText(nama);
}

/** Tanggal mulai unik per jalan uji agar selalu setelah Periode aktif sebelumnya. */
function tanggalUnik() {
  const jam = Math.floor((Date.now() - Date.UTC(2026, 11, 1)) / 3_600_000);
  const mulai = new Date(Date.UTC(2028, 0, 1) + jam * 86_400_000);
  const selesai = new Date(mulai.getTime() + 364 * 86_400_000);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { mulai: iso(mulai), selesai: iso(selesai), nama: `${mulai.getUTCFullYear()}/${mulai.getUTCFullYear() + 1} E2E ${jam}` };
}

test.describe("Ganti Kepengurusan", () => {
  test("Admin menjalankan seluruh wizard dan Struktur publik menampilkan pengurus baru", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop-1440", "Aktivasi hanya dijalankan sekali (desktop) karena mengubah data demo.");
    test.setTimeout(420_000);
    const galat: string[] = [];
    pantau(page, galat);
    const w = page.viewportSize()!.width;
    const p = tanggalUnik();

    await masuk(page, "admin@demo.racana-ipb.id");
    await buka(page, "/pengurus/admin/ganti-kepengurusan");
    await expect(page.getByRole("heading", { level: 1, name: "Ganti Kepengurusan" })).toBeVisible();

    // Langkah 1: periode.
    await page.getByLabel("Nama periode").fill(p.nama);
    await page.getByLabel("Tanggal mulai").fill(p.mulai);
    await page.getByLabel("Tanggal selesai").fill(p.selesai);
    await foto(page, `${SHOTS}/wizard-1-${w}.png`);
    await page.getByRole("button", { name: "Lanjut" }).click();

    // Langkah 2: susunan pengurus dalam satu halaman.
    await pilihOrang(page, /^Ketua Dewan Racana/, "Citra Anindya");
    await pilihOrang(page, /^Pemangku Adat/, "Laras Kinanti");
    await pilihOrang(page, /^Sekretaris/, "Fajar Nugroho");
    await pilihOrang(page, /^Bendahara/, "Nadia Putri Maharani");
    await page.getByRole("button", { name: /Salin bidang & staf dari periode lalu/ }).click();
    await page.getByRole("button", { name: "Ya, salin" }).click();
    await pilihOrang(page, /^Kepala Hubungan Masyarakat dan Informasi/, "Bima Satria");
    await foto(page, `${SHOTS}/wizard-2-${w}.png`);
    await page.getByRole("button", { name: "Periksa perubahan", exact: true }).click();

    // Langkah 3: tinjau.
    await expect(page.getByText("Susunan lengkap dan siap diaktifkan.")).toBeVisible();
    await expect(page.getByRole("heading", { name: /Selesai menjabat/ })).toBeVisible();
    await expect(page.getByText("Raka Aditya Pratama")).toBeVisible();
    await foto(page, `${SHOTS}/wizard-3-${w}.png`);
    await page.getByRole("button", { name: "Lanjut" }).click();

    // Langkah 4: aktifkan sekarang.
    await page.getByRole("radio", { name: /Aktifkan sekarang/ }).click();
    await page.getByRole("checkbox", { name: /sudah memeriksa/ }).click();
    await foto(page, `${SHOTS}/wizard-4-${w}.png`);
    await page.getByRole("button", { name: "Aktifkan kepengurusan baru" }).click();
    await page.getByRole("button", { name: "Ya, aktifkan sekarang" }).click();
    await expect(page.getByText("Serah terima selesai")).toBeVisible();
    await foto(page, `${SHOTS}/wizard-selesai-${w}.png`);

    // Struktur publik.
    await buka(page, "/tentang/struktur");
    const isi = page.locator("main");
    await expect(isi).toContainText(p.nama);
    await expect(isi).toContainText("Citra Anindya");
    await expect(isi).toContainText("Bima Satria");
    await expect(isi).not.toContainText("Raka Aditya Pratama");
    await foto(page, `${SHOTS}/struktur-baru-${w}.png`);
    expect(galat).toEqual([]);
  });

  test("Admin membuat akun massal untuk anggota yang belum punya, lalu memberi Peran", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop-1440", "Mengubah data demo; cukup sekali di desktop.");
    test.setTimeout(300_000);
    const galat: string[] = [];
    pantau(page, galat);
    await masuk(page, "admin@demo.racana-ipb.id");

    await buka(page, "/pengurus/admin");
    await expect(page.getByRole("heading", { level: 1, name: "Pengguna & Peran" })).toBeVisible();
    await foto(page, `${SHOTS}/pengguna-1440.png`);
    await page.getByRole("link", { name: /Buat akun untuk \d+ anggota yang belum punya/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Buat akun untuk anggota" })).toBeVisible();

    // Pratinjau: kosongkan pilihan, lalu centang dua orang pertama.
    await page.getByRole("button", { name: "Kosongkan pilihan" }).click();
    const kotak = page.getByRole("checkbox", { name: /^Pilih / });
    const nama: string[] = [];
    for (let i = 0; i < 2; i++) {
      const k = kotak.nth(i);
      nama.push((await k.getAttribute("aria-label"))!.replace(/^Pilih /, ""));
      await k.click();
    }
    await expect(page.getByText(/^2 dari \d+ dipilih/)).toBeVisible();
    await page.getByRole("button", { name: "Lanjut: periksa 2 orang" }).click();
    const dialog = page.getByRole("dialog", { name: "Buat 2 akun?" });
    await expect(dialog).toBeVisible();
    for (const n of nama) await expect(dialog).toContainText(n);
    await foto(page, `${SHOTS}/buat-akun-konfirmasi-1440.png`, false);
    await dialog.getByRole("button", { name: /Ya, buat akun & kirim undangan/ }).click();

    // Ringkasan tetap tampil setelah daftar diperbarui.
    await expect(page.getByText(/Akun dibuat \(mode demo, tanpa email\) \(2\)/)).toBeVisible();
    for (const n of nama) await expect(page.getByRole("checkbox", { name: `Pilih ${n}`, exact: true })).toHaveCount(0);
    await foto(page, `${SHOTS}/buat-akun-hasil-1440.png`);

    // Akun baru tampil di Pengguna & Peran dengan Peran Anggota.
    await buka(page, `/pengurus/admin?q=${encodeURIComponent(nama[0]!)}`);
    await expect(page.getByRole("button", { name: `Cabut Peran Anggota dari ${nama[0]}` }).first()).toBeVisible();

    // Beri Peran: penjelasan Peran tampil; Kepala Bidang meminta bidang sekaligus (satu tindakan).
    await page.getByRole("button", { name: "Beri Peran" }).first().click();
    const beri = page.getByRole("dialog", { name: `Beri Peran kepada ${nama[0]}` });
    await expect(beri).toBeVisible();
    await beri.getByRole("combobox", { name: /^Peran/ }).click();
    await page.getByRole("option", { name: "Kepala Bidang", exact: true }).click();
    await expect(beri).toContainText("Pemimpin satu bidang");
    await expect(beri.getByRole("combobox", { name: /^Bidang yang dipimpin/ })).toBeVisible();
    await foto(page, `${SHOTS}/beri-peran-1440.png`, false);
    await page.keyboard.press("Escape");

    await buka(page, "/pengurus/admin/peran");
    await expect(page.getByRole("heading", { level: 1, name: "Tentang Peran" })).toBeVisible();
    await expect(page.getByText("Pengelola akun dan pengaturan aplikasi.")).toBeVisible();
    expect(galat).toEqual([]);
  });

  test("Admin menutup lalu membuka pendaftaran dari Admin > Pendaftaran & Keaktifan", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop-1440", "Mengubah data demo; cukup sekali di desktop.");
    test.setTimeout(300_000);
    const galat: string[] = [];
    pantau(page, galat);
    await masuk(page, "admin@demo.racana-ipb.id");

    await buka(page, "/pengurus/admin/pengaturan");
    await expect(page.getByRole("heading", { level: 1, name: "Pendaftaran & keaktifan" })).toBeVisible();
    // Keadaan bawaan demo: dibuka. Tutup dulu agar tombol Buka bisa diuji.
    const tutup = page.getByRole("button", { name: "Tutup pendaftaran sekarang" });
    if (await tutup.isVisible()) {
      await tutup.click();
      await expect(page.getByText("Pendaftaran anggota baru: ditutup")).toBeVisible();
    }
    await buka(page, "/daftar");
    await expect(page.getByRole("heading", { level: 1, name: "Pendaftaran sedang ditutup" })).toBeVisible();

    await buka(page, "/pengurus/admin/pengaturan");
    await page.getByRole("button", { name: "Buka pendaftaran sekarang" }).click();
    await expect(page.getByText("Pendaftaran anggota baru: dibuka")).toBeVisible();

    // Jadwal otomatis (tidak wajib): hari terakhir 30 hari lagi, lalu dihapus kembali.
    const nanti = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
    await page.getByLabel("Hari terakhir pendaftaran").fill(nanti);
    await page.getByRole("button", { name: "Simpan jadwal" }).click();
    await expect(page.getByText(/Jadwal disimpan: pendaftaran ditutup setelah/)).toBeVisible();
    await expect(page.getByText(/Terjadwal ditutup setelah/)).toBeVisible();
    await foto(page, `${SHOTS}/pengaturan-pendaftaran-1440.png`);
    await page.getByLabel("Hari terakhir pendaftaran").fill("");
    await page.getByRole("button", { name: "Simpan jadwal" }).click();
    await expect(page.getByText("Jadwal otomatis dihapus. Pendaftaran mengikuti tombol Buka/Tutup.")).toBeVisible();

    await buka(page, "/daftar");
    await expect(page.getByRole("heading", { level: 1, name: "Daftar sebagai Tamu Racana" })).toBeVisible();

    // Halaman Pendaftar tidak menolak Admin Sistem.
    await buka(page, "/pengurus/anggota/pendaftar");
    await expect(page.getByRole("heading", { level: 1, name: "Pendaftar" })).toBeVisible();
    await expect(page.getByText("Pendaftaran anggota baru: dibuka")).toBeVisible();
    await expect(page.getByText("Anda tidak memiliki akses")).toHaveCount(0);
    expect(galat).toEqual([]);
  });

  test("wizard, Pengguna & Peran, Buat Akun, dan Tentang Peran nyaman di ponsel (tanpa mengubah data)", async ({ page }, info) => {
    test.skip(info.project.name !== "mobile-360", "Pemeriksaan tampilan ponsel.");
    test.setTimeout(420_000);
    const galat: string[] = [];
    pantau(page, galat);
    await masuk(page, "admin@demo.racana-ipb.id");

    await buka(page, "/pengurus/admin");
    await expect(page.getByRole("heading", { level: 1, name: "Pengguna & Peran" })).toBeVisible();
    await tanpaGulirSamping(page);
    await foto(page, `${SHOTS}/pengguna-360.png`);
    await page.getByRole("button", { name: /Kelola akun Citra Anindya/ }).click();
    await expect(page.getByRole("dialog", { name: /Kelola akun Citra Anindya/ })).toBeVisible();
    await foto(page, `${SHOTS}/pengguna-kelola-360.png`, false);
    await page.keyboard.press("Escape");

    await buka(page, "/pengurus/admin/ganti-kepengurusan");
    await expect(page.getByRole("heading", { level: 1, name: "Ganti Kepengurusan" })).toBeVisible();
    await tanpaGulirSamping(page);
    await foto(page, `${SHOTS}/wizard-1-360.png`);
    await page.getByRole("button", { name: "Lanjut" }).click();
    await expect(page.getByRole("combobox", { name: /^Ketua Dewan Racana/ })).toBeVisible();
    await tanpaGulirSamping(page);
    await foto(page, `${SHOTS}/wizard-2-360.png`);
    // Tanpa Ketua: tinjauan menolak dan menunjuk langkah yang perlu diperbaiki.
    await page.getByRole("button", { name: "Periksa perubahan", exact: true }).click();
    await expect(page.getByText("Pilih Ketua Dewan Racana.")).toBeVisible();
    await tanpaGulirSamping(page);
    await foto(page, `${SHOTS}/wizard-3-360.png`);

    await buka(page, "/pengurus/anggota/buat-akun");
    await expect(page.getByRole("heading", { level: 1, name: "Buat akun untuk anggota" })).toBeVisible();
    await tanpaGulirSamping(page);
    await foto(page, `${SHOTS}/buat-akun-360.png`);

    await buka(page, "/pengurus/admin/peran");
    await expect(page.getByRole("heading", { level: 1, name: "Tentang Peran" })).toBeVisible();
    await tanpaGulirSamping(page);
    await foto(page, `${SHOTS}/tentang-peran-360.png`);
    expect(galat).toEqual([]);
  });
});
