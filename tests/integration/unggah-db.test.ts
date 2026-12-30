/**
 * Unggah langsung pada mode basis data dengan klien Storage tiruan (tanpa jaringan): tiket memakai URL unggah
 * bertanda tangan Supabase, finalisasi hanya membaca byte awal (Range) lalu `move` ke path akhir tanpa unggah ulang,
 * penolakan membuang berkas sementara, dan pembersihan harian `sementara/` (paginasi, batch, galat per bucket).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { kosongkanBatasMemori } from "@/lib/auth/batas-store";
import { simpanBerkas } from "@/lib/services/dokumen/berkas";
import { AksiDitolakError } from "@/lib/services/errors";
import { simpanBukti } from "@/lib/services/keuangan/berkas";
import { simpanNotulensi } from "@/lib/services/rapat/notulensi";
import { berkasDariForm, bersihkanUnggahanSementara, terbitkanTiketUnggah } from "@/lib/services/unggah";
import { type BerkasSementara, isBerkasSementara, UploadRejectedError, uploadFile } from "@/lib/supabase/storage";
import { buatTiket, UMUR_SEMENTARA_MS } from "@/lib/unggah/tiket";
import type { UploadCategory } from "@/lib/validation/upload";

const storage = vi.hoisted(() => {
  interface Objek {
    bytes: Uint8Array;
    jenis: string;
    dibuat: string;
  }
  const objek = new Map<string, Objek>();
  const panggilan: { op: string; bucket: string; args: unknown[] }[] = [];
  const atur = { abaikanRange: false, gagalList: new Set<string>(), gagalRemoveKe: new Set<number>(), galatSign: null as null | { message: string; statusCode: string } };
  let jumlahRemove = 0;
  const kunci = (bucket: string, path: string) => `${bucket}/${path}`;
  function from(bucket: string) {
    const log = (op: string, ...args: unknown[]) => panggilan.push({ op, bucket, args });
    return {
      async createSignedUploadUrl(path: string) {
        log("createSignedUploadUrl", path);
        return { data: { signedUrl: `https://contoh.supabase.co/storage/v1/object/upload/sign/${bucket}/${path}?token=unggah`, token: "unggah", path }, error: null };
      },
      async createSignedUrl(path: string, detik: number) {
        log("createSignedUrl", path, detik);
        if (atur.galatSign) return { data: null, error: atur.galatSign };
        if (!objek.has(kunci(bucket, path))) return { data: null, error: { message: "Object not found", statusCode: "404" } };
        return { data: { signedUrl: `https://contoh.supabase.co/storage/v1/object/sign/${bucket}/${path}?token=baca` }, error: null };
      },
      async move(dari: string, ke: string) {
        log("move", dari, ke);
        const o = objek.get(kunci(bucket, dari));
        if (!o) return { data: null, error: { message: "Object not found" } };
        objek.delete(kunci(bucket, dari));
        objek.set(kunci(bucket, ke), o);
        return { data: { message: "Successfully moved" }, error: null };
      },
      async remove(paths: string[]) {
        log("remove", [...paths]);
        jumlahRemove++;
        if (atur.gagalRemoveKe.has(jumlahRemove)) return { data: null, error: { message: "gateway timeout" } };
        for (const p of paths) objek.delete(kunci(bucket, p));
        return { data: [], error: null };
      },
      async upload(path: string, bytes: Uint8Array, opsi: { contentType: string }) {
        log("upload", path, opsi);
        objek.set(kunci(bucket, path), { bytes, jenis: opsi.contentType, dibuat: new Date().toISOString() });
        return { data: { path }, error: null };
      },
      async list(prefix: string, opsi: { limit: number; offset: number }) {
        log("list", prefix, opsi);
        if (atur.gagalList.has(bucket)) return { data: null, error: { message: "list gagal" } };
        const awal = `${bucket}/${prefix}/`;
        const entri = new Map<string, { name: string; id: string | null; created_at: string | null; updated_at: string | null }>();
        for (const [k, o] of objek) {
          if (!k.startsWith(awal)) continue;
          const sisa = k.slice(awal.length).split("/");
          const name = sisa[0]!;
          entri.set(name, sisa.length > 1 ? { name, id: null, created_at: null, updated_at: null } : { name, id: `id-${name}`, created_at: o.dibuat, updated_at: o.dibuat });
        }
        const urut = [...entri.values()].sort((a, b) => a.name.localeCompare(b.name));
        return { data: urut.slice(opsi.offset, opsi.offset + opsi.limit), error: null };
      },
    };
  }
  return {
    objek,
    panggilan,
    atur,
    kunci,
    admin: { storage: { from } },
    reset() {
      objek.clear();
      panggilan.length = 0;
      atur.abaikanRange = false;
      atur.gagalList.clear();
      atur.gagalRemoveKe.clear();
      atur.galatSign = null;
      jumlahRemove = 0;
    },
  };
});

vi.mock("@/lib/services/mode", () => ({ usesDatabase: () => true, dataMode: () => "db" }));
vi.mock("@/lib/supabase/admin", () => ({ getSupabaseAdmin: () => storage.admin, isSupabaseAdminConfigured: () => true }));

/** Tiruan GET URL bertanda tangan Storage: hormati Range kecuali `abaikanRange`. */
const fetchPalsu = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(String(input));
  const m = /^\/storage\/v1\/object\/sign\/([^/]+)\/(.+)$/.exec(url.pathname);
  const o = m ? storage.objek.get(storage.kunci(m[1]!, m[2]!)) : undefined;
  if (!o) return new Response(JSON.stringify({ statusCode: "404", error: "not_found", message: "Object not found" }), { status: 400 });
  const range = new Headers(init?.headers).get("range");
  if (range && !storage.atur.abaikanRange) {
    const [, a, b] = /bytes=(\d+)-(\d+)/.exec(range)!;
    const potong = o.bytes.slice(Number(a), Number(b) + 1);
    return new Response(potong, { status: 206, headers: { "content-type": o.jenis, "content-range": `bytes ${a}-${Number(a) + potong.byteLength - 1}/${o.bytes.byteLength}` } });
  }
  return new Response(o.bytes as BodyInit, { status: 200, headers: { "content-type": o.jenis, "content-length": String(o.bytes.byteLength) } });
});

const USER = { id: "00000000-0000-4000-8000-0000000000d1" };
const LAIN = { id: "00000000-0000-4000-8000-0000000000d2" };
const MB = 1024 * 1024;
const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const isi = (awal: number[], ukuran: number) => {
  const b = new Uint8Array(ukuran);
  b.set(awal.slice(0, ukuran));
  return b;
};

beforeEach(() => {
  storage.reset();
  fetchPalsu.mockClear();
  kosongkanBatasMemori();
  vi.stubGlobal("fetch", fetchPalsu);
});
afterEach(() => vi.unstubAllGlobals());

/** Minta tiket lalu tiru PUT peramban: objek muncul di path sementara dengan Content-Type kiriman. */
async function unggah(kategori: UploadCategory, nama: string, bytes: Uint8Array, jenis?: string, user = USER) {
  const r = await terbitkanTiketUnggah(user, { kategori, nama, ukuran: bytes.byteLength });
  if (!r.ok) throw new Error(r.pesan);
  const path = decodeURIComponent(new URL(r.unggah.url).pathname.split(`/upload/sign/`)[1]!).split("/").slice(1).join("/");
  const bucket = new URL(r.unggah.url).pathname.split(`/upload/sign/`)[1]!.split("/")[0]!;
  storage.objek.set(storage.kunci(bucket, path), { bytes, jenis: jenis ?? r.unggah.jenis, dibuat: new Date().toISOString() });
  return { ...r, bucket, path };
}

const formTiket = (field: string, tiket: string) => {
  const fd = new FormData();
  fd.set(field, tiket);
  return fd;
};

describe("tiket mode basis data", () => {
  it("URL unggah bertanda tangan Supabase ke sementara/<userId>/<uuid>.<ext> pada bucket kategori", async () => {
    const r = await terbitkanTiketUnggah(USER, { kategori: "dokumen", nama: "Proposal.pdf", ukuran: 6 * MB });
    expect(r).toMatchObject({ ok: true, unggah: { metode: "PUT", jenis: "application/pdf" } });
    const panggil = storage.panggilan.find((p) => p.op === "createSignedUploadUrl")!;
    expect(panggil.bucket).toBe("dokumen");
    expect(panggil.args[0]).toMatch(new RegExp(`^sementara/${USER.id}/[0-9a-f-]{36}\\.pdf$`));
    if (r.ok) expect(r.unggah.url).toBe(`https://contoh.supabase.co/storage/v1/object/upload/sign/dokumen/${String(panggil.args[0])}?token=unggah`);
    const inv = await terbitkanTiketUnggah(USER, { kategori: "inventaris", nama: "tenda.jpeg", ukuran: 100 });
    expect(inv).toMatchObject({ ok: true, unggah: { jenis: "image/jpeg" } });
    expect(storage.panggilan.filter((p) => p.op === "createSignedUploadUrl").map((p) => p.bucket)).toEqual(["dokumen", "dokumen"]);
  });

  it("galat Storage saat membuat URL → pesan ramah, bukan galat", async () => {
    const asli = storage.admin.storage.from;
    storage.admin.storage.from = ((b: string) => ({ ...asli(b), createSignedUploadUrl: async () => ({ data: null, error: { message: "bucket tidak ada" } }) })) as unknown as typeof asli;
    try {
      expect(await terbitkanTiketUnggah(USER, { kategori: "bukti", nama: "a.png", ukuran: 10 })).toEqual({ ok: false, pesan: "Penyimpanan berkas sedang bermasalah. Coba lagi beberapa saat lagi." });
    } finally {
      storage.admin.storage.from = asli;
    }
  });
});

describe("finalisasi: periksa byte awal lalu pindahkan", () => {
  it("ukuran asli dari Content-Range, hanya 16 byte dibaca, lalu move ke path akhir tanpa unggah ulang", async () => {
    const bytes = isi(PDF, 6 * MB);
    const u = await unggah("dokumen", "Laporan Akhir.pdf", bytes);
    const b = await berkasDariForm(formTiket("berkas", u.tiket), "berkas", "dokumen", USER);
    expect(b && isBerkasSementara(b)).toBe(true);
    expect(b).toEqual({ sementara: true, kategori: "dokumen", bucket: "dokumen", path: u.path, name: "Laporan Akhir.pdf", size: 6 * MB, type: "application/pdf", kind: "pdf" } satisfies BerkasSementara);
    expect(fetchPalsu).toHaveBeenCalledTimes(1);
    expect(new Headers(fetchPalsu.mock.calls[0]![1]?.headers).get("range")).toBe("bytes=0-15");
    expect(storage.panggilan.find((p) => p.op === "createSignedUrl")?.args).toEqual([u.path, 60]);

    const periode = "00000000-0000-4000-8000-00000000e001";
    const s = await uploadFile("dokumen", b!, ["arsip", periode]);
    expect(s).toMatchObject({ bucket: "dokumen", mime: "application/pdf", size: 6 * MB });
    expect(s.path).toMatch(new RegExp(`^arsip/${periode}/[0-9a-f-]{36}\\.pdf$`));
    expect(storage.panggilan.filter((p) => p.op === "move").map((p) => [p.bucket, ...p.args])).toEqual([["dokumen", u.path, s.path]]);
    expect(storage.panggilan.some((p) => p.op === "upload")).toBe(false);
    expect(storage.objek.has(storage.kunci("dokumen", u.path))).toBe(false);
    expect(storage.objek.get(storage.kunci("dokumen", s.path))?.bytes).toBe(bytes);
  });

  it("service memakai berkas sementara: bukti, dokumen, dan notulensi", async () => {
    const bukti = await unggah("bukti", "nota.png", isi(PNG, 4 * MB));
    const b = await berkasDariForm(formTiket("bukti", bukti.tiket), "bukti", "bukti", USER);
    const pathBukti = await simpanBukti(b, ["transaksi", "kas-induk"]);
    expect(pathBukti).toMatch(/^transaksi\/kas-induk\/[0-9a-f-]{36}\.png$/);

    const dok = await unggah("dokumen", "Surat.pdf", isi(PDF, 100));
    const d = (await berkasDariForm(formTiket("berkas", dok.tiket), "berkas", "dokumen", USER))!;
    expect(await simpanBerkas("dokumen", d, ["surat-masuk", "p1"])).toMatchObject({ path: expect.stringMatching(/^surat-masuk\/p1\/.+\.pdf$/), nama: "Surat.pdf" });

    const rapatId = "00000000-0000-4000-8400-0000000000aa";
    const not = await unggah("notulensi", "Notulen Rapat.pdf", isi(PDF, 3 * MB));
    const n = await berkasDariForm(formTiket("lampiran", not.tiket), "lampiran", "notulensi", USER);
    expect(await simpanNotulensi(rapatId, n)).toEqual({ path: expect.stringMatching(new RegExp(`^notulensi/${rapatId}/.+\\.pdf$`)), nama: "Notulen Rapat.pdf", ukuran: 3 * MB });
    expect(storage.panggilan.filter((p) => p.op === "move")).toHaveLength(3);
    expect(storage.panggilan.some((p) => p.op === "upload")).toBe(false);
  });

  it("Storage mengabaikan Range (200): ukuran dari Content-Length, aliran dihentikan setelah byte awal", async () => {
    storage.atur.abaikanRange = true;
    const u = await unggah("desain", "poster.png", isi(PNG, 20 * MB));
    const b = await berkasDariForm(formTiket("berkas", u.tiket), "berkas", "desain", USER);
    expect(b).toMatchObject({ sementara: true, size: 20 * MB, kind: "png" });
  });

  it("menolak magic bytes salah, ukuran asli di atas batas, dan Content-Type lain; berkas sementara dihapus", async () => {
    const kasus: [string, Uint8Array, string | undefined, string][] = [
      ["nota.png", isi([0x4d, 0x5a, 0x90, 0], 100), undefined, "Tipe berkas tidak didukung. Gunakan JPG, PNG, PDF."],
      ["nota.png", isi(PNG, 5 * MB + 1), undefined, "Berkas terlalu besar. Ukuran maksimal 5 MB."],
      ["nota.png", isi(PNG, 100), "text/html", "Tipe berkas tidak didukung. Gunakan JPG, PNG, PDF."],
      ["nota.pdf", isi(PNG, 100), undefined, "Tipe berkas tidak didukung. Gunakan JPG, PNG, PDF."],
      ["nota.png", new Uint8Array(0), undefined, "Berkas kosong. Pilih berkas lain."],
    ];
    for (const [nama, bytes, jenis, pesan] of kasus) {
      storage.panggilan.length = 0;
      // Tiket diminta dengan ukuran wajar; isi sebenarnya yang menentukan.
      const r = await terbitkanTiketUnggah(USER, { kategori: "bukti", nama, ukuran: 10 });
      if (!r.ok) throw new Error(r.pesan);
      const path = String(storage.panggilan.find((p) => p.op === "createSignedUploadUrl")!.args[0]);
      storage.objek.set(storage.kunci("bukti", path), { bytes, jenis: jenis ?? r.unggah.jenis, dibuat: new Date().toISOString() });
      await expect(berkasDariForm(formTiket("bukti", r.tiket), "bukti", "bukti", USER), nama).rejects.toMatchObject({ name: "AksiDitolakError", field: "bukti", message: pesan });
      expect(storage.panggilan.filter((p) => p.op === "remove").map((p) => p.args[0])).toEqual([[path]]);
      expect(storage.objek.has(storage.kunci("bukti", path))).toBe(false);
      expect(storage.panggilan.some((p) => p.op === "move")).toBe(false);
    }
  });

  it("berkas sementara hilang → minta unggah ulang; galat Storage lain → galat server", async () => {
    const u = await unggah("bukti", "nota.png", isi(PNG, 100));
    storage.objek.clear();
    await expect(berkasDariForm(formTiket("bukti", u.tiket), "bukti", "bukti", USER)).rejects.toMatchObject({ field: "bukti", message: expect.stringContaining("tidak ditemukan lagi") });
    storage.atur.galatSign = { message: "service unavailable", statusCode: "503" };
    const err = await berkasDariForm(formTiket("bukti", u.tiket), "bukti", "bukti", USER).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(AksiDitolakError);
  });

  it("tiket akun lain atau kategori lain ditolak sebelum Storage disentuh", async () => {
    const u = await unggah("bukti", "nota.png", isi(PNG, 100));
    storage.panggilan.length = 0;
    await expect(berkasDariForm(formTiket("bukti", u.tiket), "bukti", "bukti", LAIN)).rejects.toMatchObject({ message: expect.stringContaining("akun lain") });
    await expect(berkasDariForm(formTiket("foto", u.tiket), "foto", "inventaris", USER)).rejects.toMatchObject({ field: "foto", message: expect.stringContaining("formulir lain") });
    expect(storage.panggilan).toEqual([]);
  });

  it("uploadFile menolak berkas sementara untuk kategori lain; File langsung tetap diunggah", async () => {
    const t = await buatTiket({ kategori: "bukti", kind: "png", nama: "a.png", userId: USER.id, uuid: "u1" }, Date.now(), "x".repeat(40));
    const sementara: BerkasSementara = { sementara: true, kategori: "bukti", bucket: "bukti", path: t.payload.path, name: "a.png", size: 100, type: "image/png", kind: "png" };
    await expect(uploadFile("inventaris", sementara, ["inventaris"])).rejects.toBeInstanceOf(UploadRejectedError);
    await expect(uploadFile("bukti", { ...sementara, size: 5 * MB + 1 }, ["transaksi", "k"])).rejects.toThrow("Berkas terlalu besar. Ukuran maksimal 5 MB.");
    expect(storage.panggilan.some((p) => p.op === "move")).toBe(false);

    const file = new File([isi(PNG, 64)], "langsung.png", { type: "image/png" });
    const s = await uploadFile("bukti", file, ["izin", "r1"]);
    expect(storage.panggilan.filter((p) => p.op === "upload").map((p) => [p.bucket, p.args[0]])).toEqual([["bukti", s.path]]);
  });
});

describe("pembersihan harian sementara/", () => {
  const lalu = (ms: number) => new Date(Date.now() - ms).toISOString();
  const taruh = (bucket: string, path: string, dibuat: string) => storage.objek.set(storage.kunci(bucket, path), { bytes: new Uint8Array(1), jenis: "application/pdf", dibuat });

  it("menghapus berkas > 24 jam di setiap bucket UPLOAD_RULES, berhalaman dan per batch, tanpa menyentuh path lain", async () => {
    const tua = lalu(UMUR_SEMENTARA_MS + 60_000);
    for (let i = 0; i < 150; i++) taruh("dokumen", `sementara/u1/${String(i).padStart(3, "0")}.pdf`, tua);
    taruh("dokumen", "sementara/u1/baru.pdf", lalu(60_000));
    taruh("dokumen", "sementara/u2/lama.docx", tua);
    taruh("dokumen", "arsip/p1/lama.pdf", tua);
    taruh("bukti", "sementara/u3/nota.png", tua);
    taruh("bukti", "transaksi/k/nota.png", tua);

    const r = await bersihkanUnggahanSementara(new Date());
    expect(r).toEqual({ dihapus: 152, gagal: 0, perBucket: { bukti: 1, dokumen: 151, desain: 0 } });
    expect([...storage.objek.keys()].sort()).toEqual(["bukti/transaksi/k/nota.png", "dokumen/arsip/p1/lama.pdf", "dokumen/sementara/u1/baru.pdf"]);
    // Folder u1 berisi 151 entri → dua halaman list; 151 path dihapus dalam batch ≤ 100.
    const listU1 = storage.panggilan.filter((p) => p.op === "list" && p.bucket === "dokumen" && p.args[0] === "sementara/u1");
    expect(listU1.map((p) => (p.args[1] as { offset: number }).offset)).toEqual([0, 100]);
    const batch = storage.panggilan.filter((p) => p.op === "remove" && p.bucket === "dokumen").map((p) => (p.args[0] as string[]).length);
    expect(batch).toEqual([100, 51]);
  });

  it("galat satu bucket atau satu batch dihitung dan dicatat, bucket lain tetap dibersihkan", async () => {
    const tua = lalu(2 * UMUR_SEMENTARA_MS);
    taruh("desain", "sementara/u1/a.png", tua);
    taruh("bukti", "sementara/u2/b.png", tua);
    taruh("dokumen", "sementara/u3/c.pdf", tua);
    storage.atur.gagalList.add("desain");
    // Urutan bucket mengikuti UPLOAD_RULES: bukti, dokumen, desain. Hapus pertama (bukti) gagal.
    storage.atur.gagalRemoveKe.add(1);
    const galat = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    const r = await bersihkanUnggahanSementara(new Date());
    expect(r).toEqual({ dihapus: 1, gagal: 2, perBucket: { bukti: 0, dokumen: 1, desain: 0 } });
    expect(galat).toHaveBeenCalledTimes(2);
    expect(storage.objek.has(storage.kunci("dokumen", "sementara/u3/c.pdf"))).toBe(false);
    vi.restoreAllMocks();
  });
});
