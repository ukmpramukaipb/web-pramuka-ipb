/**
 * Sapuan axe-core (tugas 22.1) dan gulir horizontal (22.2) atas seluruh halaman yang dapat dicapai per Peran demo.
 * Jalankan: ALLOW_DEMO_MODE=true npx next start -p 3300  lalu
 *   npx tsx scripts/a11y-sweep.ts [--widths=360,1440] [--users=ketua,anggota] [--shots]
 * Keluaran: .verif/a11y-sweep-<lebar>.json (pelanggaran axe unik + halaman yang meluap).
 */
import { AxeBuilder } from "@axe-core/playwright";
import { chromium, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { DEMO_PASSWORD, DEMO_USERS } from "../lib/auth/demo-users";
import { builtRoutes, portals, portalsForRoles, type PortalKey } from "../lib/navigation";

const BASE = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3300";
const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1];
const WIDTHS = (arg("widths") ?? "360,1440").split(",").map(Number);
const ONLY = arg("users")?.split(",");
const SHOTS = process.argv.includes("--shots");
const NOAXE = process.argv.includes("--noaxe");
/** Halaman representatif untuk tangkapan layar (22.2). */
const SHOT_ROUTES = new Set(["/", "/anggota", "/anggota/presensi", "/anggota/transparansi", "/anggota/keaktifan", "/pengurus", "/pengurus/anggota", "/pengurus/anggota/jenjang", "/pengurus/keuangan/buku-kas", "/pengurus/keuangan/iuran", "/pengurus/rapat", "/pengurus/program/tugas", "/pembina", "/pembina/keuangan", "/login", "/daftar"]);
const PUBLIK = ["/", "/tentang", "/tentang/sejarah", "/tentang/visi-misi", "/tentang/lambang-adat", "/tentang/struktur", "/kegiatan", "/kegiatan/bakti-desa-cibanteng-taman-baca-baru", "/galeri", "/kontak", "/daftar", "/login", "/lupa-sandi", "/reset-sandi", "/akses-ditolak"];
const polaId = (p: string) => p.split("/").map((s) => (/^[0-9a-f-]{8,}$/i.test(s) ? ":id" : s)).join("/");

interface Temuan { rule: string; impact: string; route: string; users: Set<string>; target: string; html: string; summary: string }

async function masuk(page: Page, email: string) {
  await page.goto(`${BASE}/login`);
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("textbox", { name: "Kata sandi" }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

async function sapu(width: number) {
  const browser = await chromium.launch();
  const temuan = new Map<string, Temuan>();
  const meluap: { route: string; user: string; lebih: number }[] = [];
  const galat: { route: string; user: string; info: string }[] = [];
  const dikunjungi = new Set<string>();
  let n = 0;

  async function periksa(page: Page, path: string, user: string) {
    const res = await page.goto(`${BASE}${path}`, { waitUntil: "load" }).catch((e) => { galat.push({ route: path, user, info: String(e) }); return null; });
    if (!res) return [] as string[];
    if (res.status() >= 400 && res.status() !== 403) galat.push({ route: path, user, info: `status ${res.status()}` });
    // Tunggu hidrasi: atribut yang dipasang efek klien (mis. tabIndex wilayah tabel yang meluap) baru ada setelahnya.
    await page.waitForFunction(() => document.readyState === "complete").catch(() => undefined);
    await page.waitForTimeout(500);
    const final = new URL(page.url()).pathname;
    const kunci = `${user}|${final}`;
    if (dikunjungi.has(kunci)) return [];
    dikunjungi.add(kunci);
    n++;
    const lebih = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (lebih > 0) meluap.push({ route: final, user, lebih });
    const hasil = NOAXE ? { violations: [] } : await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
    for (const v of hasil.violations) {
      for (const node of v.nodes) {
        const target = node.target.join(" ");
        const k = `${v.id}|${polaId(final)}|${target}`;
        const t = temuan.get(k) ?? { rule: v.id, impact: v.impact ?? "", route: final, users: new Set(), target, html: node.html.slice(0, 200), summary: (node.failureSummary ?? "").split("\n").slice(0, 3).join(" ").slice(0, 300) };
        t.users.add(user);
        temuan.set(k, t);
      }
    }
    if (SHOTS && SHOT_ROUTES.has(final)) {
      mkdirSync(".verif/sweep", { recursive: true });
      await page.screenshot({ path: `.verif/sweep/${width}-${user}-${final.replace(/\W+/g, "_")}.png`, fullPage: true });
    }
    return await page.$$eval("a[href^='/']", (as) => as.map((a) => (a as HTMLAnchorElement).pathname));
  }

  // Halaman tanpa sesi
  {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: "id-ID" });
    const page = await ctx.newPage();
    for (const p of PUBLIK) await periksa(page, p, "tamu");
    await ctx.close();
  }

  const pola = new Set<string>();
  for (const u of DEMO_USERS) {
    const nama = u.email.split("@")[0];
    if (ONLY && !ONLY.includes(nama)) continue;
    const roles = u.roles.map((r) => r.role);
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: "id-ID" });
    const page = await ctx.newPage();
    await masuk(page, u.email);
    const boleh = portalsForRoles(roles) as PortalKey[];
    const daftar = new Set<string>();
    for (const p of boleh) {
      daftar.add(portals[p].basePath);
      for (const r of builtRoutes) if (r.startsWith(portals[p].basePath)) daftar.add(r);
    }
    const antre = [...daftar];
    for (const r of antre) pola.add(`${nama}|${polaId(r)}`);
    while (antre.length) {
      const path = antre.shift()!;
      const links = await periksa(page, path, nama);
      for (const l of links) {
        if (!boleh.some((p) => l.startsWith(portals[p].basePath))) continue;
        const k = `${nama}|${polaId(l)}`;
        if (pola.has(k) || builtRoutes.has(l)) continue;
        pola.add(k);
        antre.push(l);
      }
    }
    await ctx.close();
    console.log(`[${width}] ${nama}: selesai (${n} halaman sejauh ini)`);
  }
  await browser.close();
  mkdirSync(".verif", { recursive: true });
  const keluar = { lebar: width, halaman: n, meluap, galat, pelanggaran: [...temuan.values()].map((t) => ({ ...t, users: [...t.users] })) };
  writeFileSync(`.verif/a11y-sweep-${width}.json`, JSON.stringify(keluar, null, 1));
  console.log(`[${width}] ${n} halaman, ${keluar.pelanggaran.length} pelanggaran unik, ${meluap.length} meluap, ${galat.length} galat`);
}

void Promise.all(WIDTHS.map(sapu)).catch((e) => {
  console.error(e);
  process.exit(1);
});
