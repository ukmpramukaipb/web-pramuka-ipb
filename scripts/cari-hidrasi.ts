/** Cari halaman yang melempar galat konsol/pageerror (mis. hidrasi #418). npx tsx scripts/cari-hidrasi.ts <email> <path...> */
import { chromium } from "@playwright/test";
import { DEMO_PASSWORD } from "../lib/auth/demo-users";

const [email, ...paths] = process.argv.slice(2);
const BASE = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3300";
void (async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: Number(process.env.LEBAR ?? 1440), height: 900 } })).newPage();
  const galat: string[] = [];
  const PANJANG = Number(process.env.PANJANG ?? 120);
  page.on("pageerror", (e) => galat.push(e.message.slice(0, PANJANG)));
  page.on("console", (m) => m.type() === "error" && galat.push(`console: ${m.text().slice(0, PANJANG)}`));
  await page.goto(`${BASE}/login`);
  await page.getByRole("textbox", { name: "Email" }).fill(email!);
  await page.getByRole("textbox", { name: "Kata sandi" }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  const SIMPAN = process.env.SIMPAN_HTML;
  for (const [i, p] of paths.entries()) {
    galat.length = 0;
    const res = await page.goto(`${BASE}${p}`);
    await page.waitForTimeout(800);
    console.log(p, galat.length ? galat : "bersih");
    if (SIMPAN && res) {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(`.verif/hidrasi-${SIMPAN}-${i}-${galat.length ? "galat" : "ok"}.html`, await res.text());
    }
  }
  await b.close();
})();
