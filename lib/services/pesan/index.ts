/**
 * Service Modul_Pesan (tugas 17.4, Req 16.1–16.3, 16.6): percakapan per Anggota, kirim tunggal atau massal
 * (satu percakapan terpisah per penerima), balasan dengan notifikasi ke lawan bicara, dan akses isi hanya bagi peserta.
 *
 * Pola aksi tulis: `authorize()` → `parseInput()` (Zod) → aturan bisnis → `withTransaction()` berisi perubahan +
 * `u.audit()` + notifikasi.
 */
import "server-only";
import { writeAccessDenied } from "@/lib/audit";
import { ForbiddenError } from "@/lib/authz/can";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import { kirimNotifikasi } from "@/lib/notif";
import { portals } from "@/lib/navigation";
import { balasPesanSchema, kirimPesanSchema } from "@/lib/validation/pesan";
import { anggotaRepo } from "../anggota/repo";
import { AksiDitolakError, parseInput } from "../errors";
import { organisasiRepo } from "../organisasi/repo";
import { hariIni, peranBerlaku } from "../organisasi/types";
import { withTransaction } from "../tx";
import { pesanRepo } from "./repo";
import type { DetailPercakapan, GelembungPesan, RingkasPercakapan } from "./types";

export * from "./types";

type Actor = SessionUser;

async function petaNamaAkun(): Promise<Map<string, string>> {
  return new Map((await organisasiRepo().listAkun()).map((a) => [a.id, a.nama]));
}

/** Halaman Pesan di portal yang paling relevan bagi penerima (Pembina → /pembina, pengurus → /pengurus, selain itu /anggota). */
export async function tautanPesanUntuk(userId: string, percakapanId: string): Promise<string> {
  const tanggal = hariIni();
  const roles = (await organisasiRepo().listPeran(userId)).filter((p) => peranBerlaku(p, tanggal)).map((p) => p.role);
  const dasar = roles.includes("Pembina") ? "/pembina/pesan" : roles.some((r) => (portals.pengurus.roles as readonly string[]).includes(r)) ? "/pengurus/pesan" : "/anggota/pesan";
  return `${dasar}?c=${percakapanId}`;
}

/* ---------------- Kirim (Req 16.1, 16.2) ---------------- */

/**
 * Kirim pesan kepada satu atau beberapa Anggota. Setiap penerima mendapat PERCAKAPAN TERPISAH berisi pesan yang sama
 * (Req 16.2), notifikasi in-app, dan email (Req 16.1).
 */
export async function kirimPesan(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "pesan.kirim");
  const v = parseInput(kirimPesanSchema, input);
  const repoAnggota = anggotaRepo();
  const penerima: { nama: string; userId: string }[] = [];
  const tanpaAkun: string[] = [];
  for (const id of v.anggotaIds) {
    const a = await repoAnggota.get(id);
    if (!a || (a.status !== "aktif" && a.status !== "nonaktif")) throw new AksiDitolakError("Penerima harus Anggota aktif atau nonaktif.", "anggotaIds");
    if (!a.userId) tanpaAkun.push(a.nama);
    else if (a.userId !== user.id) penerima.push({ nama: a.nama, userId: a.userId });
  }
  if (tanpaAkun.length > 0) throw new AksiDitolakError(`${tanpaAkun.join(", ")} belum memiliki akun sehingga pesan tidak dapat dikirim. Hubungi Sekretaris atau Admin Sistem.`, "anggotaIds");
  if (penerima.length === 0) throw new AksiDitolakError("Tidak ada penerima yang valid.", "anggotaIds");

  return withTransaction(async (u) => {
    const repo = pesanRepo(u.db);
    const percakapanIds: string[] = [];
    for (const p of penerima) {
      const c = await repo.insertPercakapan({ judul: v.judul, dibuatOleh: user.id }, [user.id, p.userId], now);
      const m = await repo.insertPesan({ percakapanId: c.id, pengirimId: user.id, isi: v.isi }, now);
      percakapanIds.push(c.id);
      await u.audit({ pelakuId: user.id, aksi: "pesan_dikirim", entitas: "percakapan", entitasId: c.id, sesudah: { judul: v.judul, penerimaId: p.userId, pesanId: m.id, massal: penerima.length > 1 } });
      await kirimNotifikasi(
        { userIds: [p.userId], kategori: "pesan", judul: `Pesan baru dari ${user.nama}`, isi: v.judul, tautan: await tautanPesanUntuk(p.userId, c.id), emailWajib: true },
        { db: u.db, now },
      );
    }
    return { jumlah: penerima.length, percakapanIds };
  });
}

/* ---------------- Balas (Req 16.3) ---------------- */

/** Peserta atau `null`. Non-peserta ditolak, dicatat di Log_Audit, dan tidak dibedakan dari percakapan yang tidak ada (Req 16.6). */
async function pastikanPeserta(user: Actor, percakapanId: string) {
  const repo = pesanRepo();
  const [c, peserta] = await Promise.all([repo.get(percakapanId), repo.peserta([percakapanId])]);
  if (!c || !peserta.some((p) => p.userId === user.id)) {
    await writeAccessDenied({ pelakuId: user.id, permission: "pesan.diri", scope: { percakapanId } });
    throw new ForbiddenError("pesan.diri", { anggotaId: null });
  }
  return { c, peserta };
}

/** Tambahkan balasan pada percakapan yang sama dan beri tahu peserta lain (Req 16.3). */
export async function balasPesan(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "pesan.diri");
  const v = parseInput(balasPesanSchema, input);
  const { c, peserta } = await pastikanPeserta(user, v.percakapanId);
  const lain = peserta.filter((p) => p.userId !== user.id).map((p) => p.userId);
  const tautan = new Map(await Promise.all(lain.map(async (id) => [id, await tautanPesanUntuk(id, c.id)] as const)));
  return withTransaction(async (u) => {
    const repo = pesanRepo(u.db);
    const m = await repo.insertPesan({ percakapanId: c.id, pengirimId: user.id, isi: v.isi }, now);
    await repo.tandaiDibaca(c.id, user.id, now);
    await u.audit({ pelakuId: user.id, aksi: "pesan_dibalas", entitas: "percakapan", entitasId: c.id, sesudah: { pesanId: m.id } });
    for (const id of lain) {
      await kirimNotifikasi({ userIds: [id], kategori: "pesan", judul: `Balasan dari ${user.nama}`, isi: c.judul ?? "Percakapan", tautan: tautan.get(id) }, { db: u.db, now });
    }
    return { percakapanId: c.id, pesanId: m.id };
  });
}

/* ---------------- Baca (Req 16.6) ---------------- */

/** Kotak pesan pengguna: hanya percakapan yang diikutinya, terbaru di atas. */
export async function percakapanSaya(user: Actor): Promise<{ items: RingkasPercakapan[]; belumDibaca: number }> {
  await authorize(user, "pesan.diri");
  const repo = pesanRepo();
  const daftar = await repo.percakapanUntuk(user.id);
  const ids = daftar.map((c) => c.id);
  const [peserta, pesan, nama] = await Promise.all([repo.peserta(ids), repo.pesanDi(ids), petaNamaAkun()]);
  const items = daftar
    .map((c): RingkasPercakapan | null => {
      const milik = pesan.filter((m) => m.percakapanId === c.id);
      const terakhir = milik.at(-1);
      if (!terakhir) return null;
      const sayaPeserta = peserta.find((p) => p.percakapanId === c.id && p.userId === user.id);
      const dibacaSampai = sayaPeserta?.terakhirDibaca?.getTime() ?? 0;
      return {
        id: c.id,
        judul: c.judul ?? "Percakapan",
        lawan: peserta.filter((p) => p.percakapanId === c.id && p.userId !== user.id).map((p) => nama.get(p.userId) ?? "Pengguna"),
        cuplikan: terakhir.isi.length > 110 ? `${terakhir.isi.slice(0, 107)}…` : terakhir.isi,
        waktuTerakhir: terakhir.createdAt.toISOString(),
        belumDibaca: milik.filter((m) => m.pengirimId !== user.id && m.createdAt.getTime() > dibacaSampai).length,
        terakhirDariSaya: terakhir.pengirimId === user.id,
      };
    })
    .filter((x): x is RingkasPercakapan => x !== null)
    .sort((a, b) => b.waktuTerakhir.localeCompare(a.waktuTerakhir));
  return { items, belumDibaca: items.reduce((s, i) => s + i.belumDibaca, 0) };
}

/** Isi percakapan; hanya untuk peserta. Membuka percakapan menandainya terbaca. */
export async function bukaPercakapan(user: Actor, id: string, now = new Date()): Promise<DetailPercakapan> {
  await authorize(user, "pesan.diri");
  const { c, peserta } = await pastikanPeserta(user, id);
  const repo = pesanRepo();
  const [pesan, nama] = await Promise.all([repo.pesanDi([c.id]), petaNamaAkun()]);
  await repo.tandaiDibaca(c.id, user.id, now);
  const gelembung: GelembungPesan[] = pesan.map((m) => ({ id: m.id, pengirimId: m.pengirimId, pengirimNama: nama.get(m.pengirimId) ?? "Pengguna", milikSaya: m.pengirimId === user.id, isi: m.isi, waktu: m.createdAt.toISOString() }));
  return {
    id: c.id,
    judul: c.judul ?? "Percakapan",
    lawan: peserta.filter((p) => p.userId !== user.id).map((p) => nama.get(p.userId) ?? "Pengguna"),
    pesan: gelembung,
  };
}
