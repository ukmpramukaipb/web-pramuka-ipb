/**
 * Integrasi Log Audit (tugas 21.2, Req 30): tabel append-only (trigger migrasi + tanpa jalur ubah/hapus di lapisan
 * service), akses baca terbatas, saringan, serta aksi keuangan tercatat dengan nilai sebelum dan sesudah.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import { recentDemoAudit } from "@/lib/audit";
import * as auditModul from "@/lib/audit";
import { ForbiddenError } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { bandingkanNilai } from "@/lib/domain/audit-diff";
import { DEMO_BUKU_KAS } from "@/lib/services/demo/seed/keuangan";
import { resetDemoStore } from "@/lib/services/demo/store";
import * as auditLogService from "@/lib/services/audit-log";
import { bacaFilterAudit, listAuditLog, opsiPelakuAudit } from "@/lib/services/audit-log";
import { batalkanTransaksi, catatTransaksi, ubahTransaksi } from "@/lib/services/keuangan";

const sesi = (email: string): SessionUser => demoSessionUser(findDemoUserByEmail(email)!);
const bendahara = sesi("bendahara@demo.racana-ipb.id");
const BOLEH = ["pembina@", "ketua@", "adat@", "admin@"].map((e) => sesi(`${e}demo.racana-ipb.id`));
const DILARANG = ["sekretaris@", "bendahara@", "anggota@", "kabid.huminfo@", "huminfo@", "reka@"].map((e) => sesi(`${e}demo.racana-ipb.id`));

const hariIni = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const transaksiBaru = (over: Record<string, string> = {}) => ({ bukuKasId: DEMO_BUKU_KAS.induk, tanggal: hariIni(), jenis: "Pengeluaran", nominal: "60000", kategori: "Konsumsi", keterangan: "Konsumsi audit uji", kegiatanId: "", ...over });
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
const bukti = () => new File([PNG], "nota.png", { type: "image/png" });

beforeEach(() => resetDemoStore());

function berkasTs(dir: string, hasil: string[] = []): string[] {
  for (const nama of readdirSync(dir)) {
    if (nama === "node_modules" || nama === ".next" || nama.startsWith(".")) continue;
    const p = join(dir, nama);
    if (statSync(p).isDirectory()) berkasTs(p, hasil);
    else if (/\.(ts|tsx)$/.test(nama)) hasil.push(p);
  }
  return hasil;
}

describe("audit_log append-only (Req 30.2)", () => {
  const sql = readFileSync(join(process.cwd(), "lib/db/migrations/0001_rls_audit.sql"), "utf8");

  it("migrasi memasang trigger penolak UPDATE, DELETE, dan TRUNCATE serta mencabut hak ubah", () => {
    expect(sql).toMatch(/CREATE TRIGGER audit_log_no_update_delete\s+BEFORE UPDATE OR DELETE ON public\.audit_log/);
    expect(sql).toMatch(/CREATE TRIGGER audit_log_no_truncate\s+BEFORE TRUNCATE ON public\.audit_log/);
    expect(sql).toMatch(/FUNCTION public\.audit_log_tolak_perubahan\(\)[\s\S]*?RAISE EXCEPTION/);
    expect(sql).toMatch(/REVOKE UPDATE, DELETE, TRUNCATE ON public\.audit_log FROM anon, authenticated/);
  });

  it("tidak ada kebijakan RLS tulis (insert/update/delete) untuk audit_log: hanya SELECT bagi peran pemantau", () => {
    const kebijakan = [...sql.matchAll(/CREATE POLICY \w+ ON public\.audit_log FOR (\w+)/g)].map((m) => m[1]);
    expect(kebijakan).toEqual(["SELECT"]);
  });

  it("service dan penulis audit tidak mengekspor fungsi ubah atau hapus", () => {
    const nama = [...Object.keys(auditLogService), ...Object.keys(auditModul)];
    expect(nama.length).toBeGreaterThan(0);
    expect(nama.filter((n) => /^(update|delete|remove|edit|ubah|hapus|truncate|clear|reset|purge)/i.test(n))).toEqual([]);
  });

  it("tidak ada kode aplikasi yang memanggil update/delete pada tabel audit_log", () => {
    const akar = process.cwd();
    const berkas = [...berkasTs(join(akar, "lib")), ...berkasTs(join(akar, "app"))].filter((p) => !p.includes(`${join("lib", "db", "migrations")}`));
    const pelanggar = berkas.filter((p) => /\.(update|delete)\(\s*auditLog\b|truncate\s+(table\s+)?audit_log|DELETE\s+FROM\s+audit_log|UPDATE\s+audit_log/i.test(readFileSync(p, "utf8")));
    expect(pelanggar).toEqual([]);
  });
});

describe("akses baca Log Audit (Req 30.3)", () => {
  it("Pembina, Ketua_DR, Pemangku_Adat, dan Admin_Sistem dapat membaca; Peran lain ditolak dan dicatat", async () => {
    for (const u of BOLEH) {
      const d = await listAuditLog(u, {});
      expect(d.total, u.email).toBeGreaterThan(0);
      await expect(opsiPelakuAudit(u)).resolves.toBeTruthy();
    }
    for (const u of DILARANG) {
      await expect(listAuditLog(u, {}), u.email).rejects.toBeInstanceOf(ForbiddenError);
      await expect(opsiPelakuAudit(u), u.email).rejects.toBeInstanceOf(ForbiddenError);
    }
    expect(recentDemoAudit().filter((a) => a.aksi === "akses_ditolak").length).toBeGreaterThanOrEqual(DILARANG.length);
  });
});

describe("saringan Log Audit", () => {
  const ketua = BOLEH[1]!;

  it("menyaring menurut pelaku, entitas, dan rentang tanggal; terbaru lebih dulu", async () => {
    const semua = await listAuditLog(ketua, {});
    const waktu = semua.rows.map((r) => r.waktu);
    expect([...waktu].sort().reverse()).toEqual(waktu);

    const bendaharaId = bendahara.id;
    const perPelaku = await listAuditLog(ketua, { pelakuId: bendaharaId });
    expect(perPelaku.total).toBeGreaterThan(0);
    expect(perPelaku.rows.every((r) => r.pelakuId === bendaharaId)).toBe(true);
    expect(perPelaku.adaFilter).toBe(true);

    const perEntitas = await listAuditLog(ketua, { entitas: "transaksi" });
    expect(perEntitas.total).toBeGreaterThan(0);
    expect(perEntitas.rows.every((r) => r.entitas.includes("transaksi"))).toBe(true);

    const hari = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const rentang = await listAuditLog(ketua, { dari: hari(-1), sampai: hari(0) });
    expect(rentang.total).toBeGreaterThan(0);
    expect(rentang.total).toBeLessThan(semua.total);
    expect(rentang.rows.every((r) => r.waktu.slice(0, 10) >= hari(-1) && r.waktu.slice(0, 10) <= hari(0))).toBe(true);
    expect((await listAuditLog(ketua, { dari: hari(30) })).total).toBe(0);
  });

  it("membaca parameter URL dan mengabaikan nilai tidak valid", () => {
    expect(bacaFilterAudit({ pelaku: "abc", entitas: " transaksi ", dari: "2026-01-02", sampai: "bukan-tanggal", page: "0" })).toMatchObject({ pelakuId: "abc", entitas: "transaksi", dari: "2026-01-02", sampai: undefined, page: 1 });
    expect(bacaFilterAudit({ page: "3", q: ["dokumen", "x"] })).toMatchObject({ page: 3, q: "dokumen" });
  });

  it("diff sebelum/sesudah hanya memuat nilai yang berubah", () => {
    expect(bandingkanNilai({ nominal: 50_000, kategori: "Konsumsi" }, { nominal: 80_000, kategori: "Konsumsi" })).toEqual([{ jalur: "nominal", jenis: "ubah", sebelum: 50_000, sesudah: 80_000 }]);
    expect(bandingkanNilai(null, { a: 1 })).toEqual([{ jalur: "a", jenis: "tambah", sebelum: undefined, sesudah: 1 }]);
  });
});

describe("aksi keuangan tercatat dengan nilai sebelum dan sesudah (Req 30.1)", () => {
  const ketua = BOLEH[1]!;
  const entri = async (aksi: string) => (await listAuditLog(ketua, { q: aksi })).rows.find((r) => r.aksi === aksi)!;

  it("catat, ubah, dan batal Transaksi muncul di Log Audit beserta diff", async () => {
    const rec = await catatTransaksi(bendahara, transaksiBaru(), bukti());
    const dicatat = await entri("transaksi_dicatat");
    expect(dicatat).toMatchObject({ entitas: "transaksi", entitasId: rec.id, pelakuId: bendahara.id });
    expect(dicatat.perubahan.find((p) => p.jalur === "nominal")).toMatchObject({ jenis: "tambah", sesudah: 60_000 });

    await ubahTransaksi(bendahara, { id: rec.id, tanggal: rec.tanggal, nominal: "85000", kategori: "Konsumsi", keterangan: "Konsumsi audit uji (revisi)", kegiatanId: "", alasan: "Nominal pada nota berbeda" });
    const diubah = await entri("transaksi_diubah");
    expect(diubah.entitasId).toBe(rec.id);
    expect(diubah.perubahan.find((p) => p.jalur === "nominal")).toMatchObject({ jenis: "ubah", sebelum: 60_000, sesudah: 85_000 });
    expect(diubah.perubahan.some((p) => p.jalur === "alasanUbah")).toBe(true);

    await batalkanTransaksi(bendahara, { id: rec.id, alasan: "Tercatat ganda" });
    const batal = await entri("transaksi_dibatalkan");
    expect(batal.entitasId).toBe(rec.id);
    expect(batal.perubahan.find((p) => p.jalur === "dibatalkan")).toMatchObject({ sebelum: false, sesudah: true });
    expect(batal.adaDiff).toBe(true);
  });

  it("Pembina melihat catatan keuangan yang sama (baca saja)", async () => {
    await catatTransaksi(bendahara, transaksiBaru({ keterangan: "Cetak materi audit uji" }), bukti());
    const pembina = BOLEH[0]!;
    const d = await listAuditLog(pembina, { entitas: "transaksi", pelakuId: bendahara.id });
    expect(d.rows.some((r) => r.aksi === "transaksi_dicatat")).toBe(true);
  });
});
