/**
 * Lighthouse untuk halaman yang butuh sesi (Portal Anggota), tugas 22.3.
 * Masuk lewat Playwright (akun demo), lalu menjalankan Lighthouse CLI dengan cookie sesi.
 *   ALLOW_DEMO_MODE=true npx next start -p 3300
 *   npx tsx scripts/lighthouse-portal.ts anggota@demo.racana-ipb.id /anggota [desktop|mobile]
 */
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { DEMO_PASSWORD } from "../lib/auth/demo-users";

const [email = "anggota@demo.racana-ipb.id", path = "/anggota", faktor = "mobile"] = process.argv.slice(2);
const BASE = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3300";

void (async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("textbox", { name: "Kata sandi" }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  const cookie = (await ctx.cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
  const chrome = chromium.executablePath();
  await b.close();
  mkdirSync(".verif/lighthouse", { recursive: true });
  const out = `.verif/lighthouse/portal-${path.replace(/\W+/g, "_")}-${faktor}.json`;
  const headerFile = ".verif/lighthouse/headers.json";
  writeFileSync(headerFile, JSON.stringify({ Cookie: cookie }));
  const args = ["lighthouse", `${BASE}${path}`, "--output=json", `--output-path=${out}`, "--quiet", "--chrome-flags=--headless=new --no-sandbox", `--extra-headers=${headerFile}`, "--only-categories=performance", "--only-categories=accessibility", "--only-categories=best-practices"];
  if (faktor === "desktop") args.push("--preset=desktop");
  execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", args, { stdio: "inherit", env: { ...process.env, CHROME_PATH: chrome }, shell: process.platform === "win32" });
  console.log(`laporan: ${out}`);
})();
