/** Seperti cari-hidrasi.ts tetapi dengan jaringan diperlambat (CDP) untuk memicu hidrasi saat stream belum selesai.
 * npx tsx scripts/cari-hidrasi-lambat.ts <email> <path...> */
import { chromium } from "@playwright/test";
import { DEMO_PASSWORD } from "../lib/auth/demo-users";

const [email, ...paths] = process.argv.slice(2);
const BASE = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3300";
void (async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: Number(process.env.LEBAR ?? 360), height: 900 } })).newPage();
  const galat: string[] = [];
  page.on("pageerror", (e) => galat.push(`${e.message.slice(0, 3000)}\n${e.stack?.slice(0, 800) ?? ""}`));
  page.on("console", (m) => m.type() === "error" && galat.push(`console: ${m.text().slice(0, 3000)}`));
  await page.goto(`${BASE}/login`);
  await page.getByRole("textbox", { name: "Email" }).fill(email!);
  await page.getByRole("textbox", { name: "Kata sandi" }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.CPU ?? 1) });
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: Number(process.env.LATENSI ?? 300), downloadThroughput: Number(process.env.KBPS ?? 40) * 1024, uploadThroughput: 40 * 1024 });
  for (const p of paths) {
    galat.length = 0;
    await page.goto(`${BASE}${p}`, { timeout: 120_000 });
    await page.waitForTimeout(1500);
    console.log(p, galat.length ? galat : "bersih");
  }
  await b.close();
})();
