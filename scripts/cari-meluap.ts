/** Bantu 22.2: cetak elemen yang melewati lebar viewport pada satu halaman. npx tsx scripts/cari-meluap.ts <email> <path> [lebar] */
import { chromium } from "@playwright/test";
import { DEMO_PASSWORD } from "../lib/auth/demo-users";

const [email, path, lebar = "360"] = process.argv.slice(2);
const BASE = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3300";

void (async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: Number(lebar), height: 800 } })).newPage();
  await page.goto(`${BASE}/login`);
  await page.getByRole("textbox", { name: "Email" }).fill(email!);
  await page.getByRole("textbox", { name: "Kata sandi" }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await page.goto(`${BASE}${path}`);
  const hasil = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    return [...document.querySelectorAll("body *")]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.right > w + 1 && r.width > 0)
      .slice(0, 12)
      .map(({ el, r }) => `${el.tagName.toLowerCase()}.${String(el.getAttribute("class") ?? "").slice(0, 80)} right=${Math.round(r.right)} w=${Math.round(r.width)}`);
  });
  console.log(`scrollWidth-clientWidth tidak nol bila meluap; elemen:\n${hasil.join("\n")}`);
  await b.close();
})();
