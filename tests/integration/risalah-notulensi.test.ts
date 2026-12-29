/**
 * Integrasi lampiran notulensi Risalah_Rapat pada mode demo (berkas disimpan di memori proses): aturan "isi atau
 * lampiran", versi baru saat lampiran berubah setelah terbit, pembersihan berkas lama dan berkas dari transaksi gagal,
 * serta otorisasi unduhan `GET /api/rapat/notulensi` (pengelola vs peserta sebelum/sesudah terbit).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import { recentDemoAudit } from "@/lib/audit";
import { ForbiddenError } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { daftarKoleksiDemo, resetDemoStore } from "@/lib/services/demo/store";
import { AksiDitolakError, InputTidakValidError, TidakDitemukanError } from "@/lib/services/errors";
import { buatRapat, detailRapat } from "@/lib/services/rapat";
import { bukaNotulensi, contentDisposition } from "@/lib/services/rapat/notulensi";
import { detailRapatAnggota } from "@/lib/services/rapat/presensi";
import { rapatRepo } from "@/lib/services/rapat/repo";
import { daftarRisalah, risalahRapat, simpanRisalah } from "@/lib/services/rapat/risalah";
import { keInputWaktuWIB, PESAN_RISALAH_KOSONG } from "@/lib/validation/rapat";

// Server Action memanggil revalidatePath; di luar Next.js cukup diganti tiruan.
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const sesi = (email: string): SessionUser => demoSessionUser(findDemoUserByEmail(email)!);
const sekretaris = sesi("sekretaris@demo.racana-ipb.id");
const ketua = sesi("ketua@demo.racana-ipb.id");
const anggota = sesi("anggota@demo.racana-ipb.id"); // Citra: peserta Latihan, bukan peserta Rapat BPH, tanpa rapat.kelola

const MB = 1024 * 1024;
const MENIT = 60_000;
const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
const ZIP = [0x50, 0x4b, 0x03, 0x04, 0x14, 0, 0, 0, 0, 0];
const berkas = (bytes: number[] | Uint8Array, nama: string, type: string) => new File([new Uint8Array(bytes)], nama, { type });
const pdf = (nama = "notulen rapat.pdf") => berkas(PDF, nama, "application/pdf");
const png = (nama = "foto notulen.png") => berkas(PNG, nama, "image/png");
const docx = (nama = "notulen.docx") => berkas(ZIP, nama, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
const ISI = "Rapat dibuka pukul 19.30 WIB. Kuorum tercapai. Keputusan dicatat di notulensi.";

/** Path berkas notulensi yang tersimpan di memori demo. */
const berkasTersimpan = () => [...((daftarKoleksiDemo().get("rapat-notulensi") as Map<string, unknown> | undefined)?.keys() ?? [])];

async function rapatLampau(jenisRapat = "Latihan") {
  const now = new Date();
  const mulai = new Date(now.getTime() - 120 * MENIT);
  const input = { jenisRapat, judul: `${jenisRapat} uji notulensi`, mulai: keInputWaktuWIB(mulai), selesai: keInputWaktuWIB(new Date(mulai.getTime() + 90 * MENIT)), lokasi: "Sekretariat", tautan: "", agenda: "Agenda uji", bidangId: "" };
  return (await buatRapat(sekretaris, input, now)).rapat;
}

const risalahDari = async (rapatId: string) => (await rapatRepo().getRisalah(rapatId))!;
const auditTerakhir = (aksi: string) => recentDemoAudit().find((a) => a.aksi === aksi);

beforeEach(() => resetDemoStore());
afterEach(() => vi.restoreAllMocks());

describe("isi atau lampiran wajib ada", () => {
  it("menolak isi kosong tanpa berkas; berkas saja, teks saja, dan keduanya diterima", async () => {
    const r = await rapatLampau();
    const kosong = simpanRisalah(sekretaris, { rapatId: r.id, isi: "" });
    await expect(kosong).rejects.toBeInstanceOf(InputTidakValidError);
    await expect(simpanRisalah(sekretaris, { rapatId: r.id, isi: "  " })).rejects.toMatchObject({ fieldErrors: { isi: PESAN_RISALAH_KOSONG } });
    expect(await rapatRepo().getRisalah(r.id)).toBeNull();

    // Berkas saja.
    expect(await simpanRisalah(sekretaris, { rapatId: r.id, isi: "" }, pdf())).toMatchObject({ diterbitkan: false, lampiran: "baru" });
    const x = await risalahDari(r.id);
    expect(x).toMatchObject({ isi: "", lampiranNama: "notulen rapat.pdf", lampiranUkuran: PDF.length });
    expect(x.lampiranPath).toMatch(new RegExp(`^demo/notulensi/${r.id}/[0-9a-f-]{36}\\.pdf$`));
    expect(berkasTersimpan()).toEqual([x.lampiranPath]);
    expect(auditTerakhir("risalah_disimpan")).toMatchObject({ entitasId: x.id, sesudah: { lampiranNama: "notulen rapat.pdf" } });

    // Lampiran lama tetap dihitung: menyimpan ulang tanpa teks dan tanpa berkas baru tetap sah.
    expect(await simpanRisalah(sekretaris, { rapatId: r.id, isi: "" })).toMatchObject({ lampiran: "tetap" });
    // Menghapus satu-satunya isi ditolak, lampiran tidak tersentuh.
    await expect(simpanRisalah(sekretaris, { rapatId: r.id, isi: "", hapusLampiran: "on" })).rejects.toMatchObject({ fieldErrors: { isi: PESAN_RISALAH_KOSONG } });
    expect((await risalahDari(r.id)).lampiranPath).toBe(x.lampiranPath);
    expect(berkasTersimpan()).toEqual([x.lampiranPath]);

    // Teks + hapus lampiran → teks saja; berkas dibuang dari penyimpanan.
    expect(await simpanRisalah(sekretaris, { rapatId: r.id, isi: ISI, hapusLampiran: "on" })).toMatchObject({ lampiran: "dihapus" });
    expect(await risalahDari(r.id)).toMatchObject({ isi: ISI, lampiranPath: null, lampiranNama: null, lampiranUkuran: null });
    expect(berkasTersimpan()).toEqual([]);

    // Teks + berkas sekaligus.
    expect(await simpanRisalah(sekretaris, { rapatId: r.id, isi: ISI }, docx())).toMatchObject({ lampiran: "baru" });
    expect(await risalahDari(r.id)).toMatchObject({ isi: ISI, lampiranNama: "notulen.docx" });
  });

  it("menolak berkas di luar aturan notulensi tanpa menyimpan apa pun", async () => {
    const r = await rapatLampau();
    const exe = berkas([0x4d, 0x5a, 0x90, 0, 0, 0, 0, 0, 0, 0], "notulen.pdf", "application/pdf");
    await expect(simpanRisalah(sekretaris, { rapatId: r.id, isi: "" }, exe)).rejects.toMatchObject({ field: "lampiran" });
    await expect(simpanRisalah(sekretaris, { rapatId: r.id, isi: "" }, berkas(ZIP, "rekap.xlsx", "application/octet-stream"))).rejects.toBeInstanceOf(AksiDitolakError);
    const besar = berkas(new Uint8Array([...PDF, ...new Uint8Array(4 * MB)]), "besar.pdf", "application/pdf");
    await expect(simpanRisalah(sekretaris, { rapatId: r.id, isi: "" }, besar)).rejects.toMatchObject({ field: "lampiran", message: "Berkas terlalu besar. Ukuran maksimal 4 MB." });
    expect(await rapatRepo().getRisalah(r.id)).toBeNull();
    expect(berkasTersimpan()).toEqual([]);
  });

  it("tetap memakai otorisasi dan aturan waktu yang sama", async () => {
    const r = await rapatLampau();
    await expect(simpanRisalah(anggota, { rapatId: r.id, isi: "" }, pdf())).rejects.toBeInstanceOf(ForbiddenError);
    const now = new Date();
    const mulai = new Date(now.getTime() + 3 * 24 * 60 * MENIT);
    const depan = (await buatRapat(sekretaris, { jenisRapat: "Latihan", judul: "Latihan depan", mulai: keInputWaktuWIB(mulai), selesai: keInputWaktuWIB(new Date(mulai.getTime() + 60 * MENIT)), lokasi: "Lapangan", tautan: "", agenda: "Agenda", bidangId: "" }, now)).rapat;
    await expect(simpanRisalah(sekretaris, { rapatId: depan.id, isi: "" }, pdf())).rejects.toThrow(/menjelang atau setelah rapat/);
    expect(berkasTersimpan()).toEqual([]);
  });
});

describe("perubahan lampiran setelah terbit", () => {
  it("mengganti atau menghapus lampiran menaikkan versi, menyimpan snapshot, dan mengaudit nama berkas", async () => {
    const r = await rapatLampau();
    expect(await simpanRisalah(sekretaris, { rapatId: r.id, isi: ISI, terbitkan: "on" })).toMatchObject({ versi: 1, barusajaTerbit: true });
    expect(auditTerakhir("risalah_diterbitkan")).toMatchObject({ sesudah: { versi: 1, lampiranNama: null } });
    const risalahId = (await risalahDari(r.id)).id;
    const jumlahVersi = async () => (await rapatRepo().versiRisalah(risalahId)).length;

    // Isi sama, lampiran baru → versi 2.
    expect(await simpanRisalah(sekretaris, { rapatId: r.id, isi: ISI }, pdf("notulen-v2.pdf"))).toMatchObject({ versi: 2, diterbitkan: true, barusajaTerbit: false, lampiran: "baru" });
    expect(await jumlahVersi()).toBe(2);
    expect(auditTerakhir("risalah_diubah")).toMatchObject({ entitasId: risalahId, sebelum: { versi: 1, lampiranNama: null }, sesudah: { versi: 2, isi: ISI, lampiranNama: "notulen-v2.pdf" } });
    const pathPdf = (await risalahDari(r.id)).lampiranPath!;

    // Isi dan lampiran tidak berubah → tidak ada versi baru.
    expect(await simpanRisalah(sekretaris, { rapatId: r.id, isi: ISI })).toMatchObject({ versi: 2, lampiran: "tetap" });
    expect(await jumlahVersi()).toBe(2);

    // Ganti berkas → versi 3, berkas lama dibuang.
    expect(await simpanRisalah(sekretaris, { rapatId: r.id, isi: ISI }, png())).toMatchObject({ versi: 3, lampiran: "baru" });
    const pathPng = (await risalahDari(r.id)).lampiranPath!;
    expect(berkasTersimpan()).toEqual([pathPng]);
    expect(pathPng).not.toBe(pathPdf);
    expect(auditTerakhir("risalah_diubah")).toMatchObject({ sebelum: { versi: 2, lampiranNama: "notulen-v2.pdf" }, sesudah: { versi: 3, lampiranNama: "foto notulen.png" } });

    // Hapus lampiran → versi 4, penyimpanan kosong.
    expect(await simpanRisalah(sekretaris, { rapatId: r.id, isi: ISI, hapusLampiran: "on" })).toMatchObject({ versi: 4, lampiran: "dihapus" });
    expect(await risalahDari(r.id)).toMatchObject({ versi: 4, lampiranPath: null, lampiranNama: null });
    expect(berkasTersimpan()).toEqual([]);
    expect(auditTerakhir("risalah_diubah")).toMatchObject({ sebelum: { lampiranNama: "foto notulen.png" }, sesudah: { versi: 4, lampiranNama: null } });

    // Centang hapus tanpa lampiran dan isi sama → tetap versi 4.
    expect(await simpanRisalah(sekretaris, { rapatId: r.id, isi: ISI, hapusLampiran: "on" })).toMatchObject({ versi: 4, lampiran: "tetap" });
    const versi = await rapatRepo().versiRisalah(risalahId);
    expect(versi.map((v) => v.versi)).toEqual([4, 3, 2, 1]);
    expect(versi.every((v) => v.isi === ISI)).toBe(true);
  });

  it("transaksi gagal: berkas yang baru diunggah dibuang dan lampiran lama tetap", async () => {
    const r = await rapatLampau();
    await simpanRisalah(sekretaris, { rapatId: r.id, isi: "" }, pdf());
    const lama = (await risalahDari(r.id)).lampiranPath!;
    vi.spyOn(rapatRepo(), "updateRisalah").mockRejectedValueOnce(new Error("basis data sibuk"));
    await expect(simpanRisalah(sekretaris, { rapatId: r.id, isi: "" }, png())).rejects.toThrow("basis data sibuk");
    expect((await risalahDari(r.id)).lampiranPath).toBe(lama);
    expect(berkasTersimpan()).toEqual([lama]);
  });
});

describe("unduhan lampiran notulensi", () => {
  async function siapkanRoute() {
    const sessionModul = await import("@/lib/authz/session");
    const spy = vi.spyOn(sessionModul, "getSessionUser");
    const { GET } = await import("@/app/api/rapat/notulensi/route");
    const unduh = (user: SessionUser | null, rapatId: string) => {
      spy.mockResolvedValue(user);
      return GET(new Request(`http://localhost/api/rapat/notulensi?rapat=${rapatId}`));
    };
    return unduh;
  }

  it("401 tanpa sesi, 404 tanpa lampiran; pengelola kapan pun, peserta hanya setelah terbit", async () => {
    const unduh = await siapkanRoute();
    const r = await rapatLampau("Latihan");
    expect((await unduh(null, r.id)).status).toBe(401);
    expect((await unduh(sekretaris, "bukan-uuid")).status).toBe(404);
    expect((await unduh(sekretaris, r.id)).status).toBe(404); // belum ada risalah
    await simpanRisalah(sekretaris, { rapatId: r.id, isi: ISI });
    expect((await unduh(sekretaris, r.id)).status).toBe(404); // risalah tanpa lampiran

    await simpanRisalah(sekretaris, { rapatId: r.id, isi: ISI }, pdf("Notulen Évaluasi (final).pdf"));
    const ok = await unduh(sekretaris, r.id);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe("application/pdf");
    expect(ok.headers.get("cache-control")).toBe("no-store");
    expect(ok.headers.get("x-content-type-options")).toBe("nosniff");
    expect(ok.headers.get("content-disposition")).toBe(`inline; filename="Notulen _valuasi (final).pdf"; filename*=UTF-8''Notulen%20%C3%89valuasi%20%28final%29.pdf`);
    expect([...new Uint8Array(await ok.arrayBuffer())]).toEqual(PDF);

    // Draf: peserta wajib belum boleh membuka; penolakan dicatat.
    const tolak = await unduh(anggota, r.id);
    expect(tolak.status).toBe(403);
    expect(recentDemoAudit().some((a) => a.aksi === "akses_ditolak" && a.pelakuId === anggota.id)).toBe(true);
    expect((await detailRapatAnggota(anggota, r.id)).risalah).toBeNull();

    // Setelah terbit: peserta boleh.
    await simpanRisalah(sekretaris, { rapatId: r.id, isi: ISI, terbitkan: "on" });
    expect((await unduh(anggota, r.id)).status).toBe(200);
    expect((await detailRapatAnggota(anggota, r.id)).risalah?.lampiran).toEqual({ nama: "Notulen Évaluasi (final).pdf", ukuran: PDF.length });

    // DOCX diunduh sebagai lampiran dengan Content-Type Word.
    await simpanRisalah(sekretaris, { rapatId: r.id, isi: ISI }, docx("notulen.docx"));
    const word = await unduh(anggota, r.id);
    expect(word.status).toBe(200);
    expect(word.headers.get("content-type")).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    expect(word.headers.get("content-disposition")).toBe('attachment; filename="notulen.docx"');
  });

  it("anggota yang bukan peserta wajib ditolak walau risalah sudah terbit; pengelola diberi tautan", async () => {
    const r = await rapatLampau("Rapat_BPH");
    await simpanRisalah(sekretaris, { rapatId: r.id, isi: "", terbitkan: "on" }, png());
    await expect(bukaNotulensi(anggota, r.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(bukaNotulensi(ketua, r.id)).resolves.toMatchObject({ mime: "image/png", disposisi: "inline", nama: "foto notulen.png" });
    await expect(bukaNotulensi(sekretaris, "00000000-0000-4000-8fff-000000000000")).rejects.toBeInstanceOf(TidakDitemukanError);

    expect((await detailRapat(sekretaris, r.id)).risalah?.lampiran).toEqual({ nama: "foto notulen.png", ukuran: PNG.length });
    expect((await risalahRapat(sekretaris, r.id)).lampiran).toEqual({ nama: "foto notulen.png", ukuran: PNG.length });
    expect((await daftarRisalah(sekretaris)).find((x) => x.id === r.id)?.adaLampiran).toBe(true);
  });

  it("Server Action meneruskan berkas dari FormData (formToObject membuang File)", async () => {
    const sessionModul = await import("@/lib/authz/session");
    vi.spyOn(sessionModul, "getSessionUser").mockResolvedValue(sekretaris);
    const { aksiSimpanRisalah } = await import("@/lib/actions/rapat");
    const r = await rapatLampau();

    const fd = new FormData();
    fd.set("rapatId", r.id);
    fd.set("isi", "");
    fd.set("tindakLanjut", "[]");
    fd.set("lampiran", pdf());
    expect(await aksiSimpanRisalah({ status: "idle" }, fd)).toMatchObject({ status: "success", message: "Draf risalah disimpan. Lampiran notulensi tersimpan." });
    expect((await risalahDari(r.id)).lampiranNama).toBe("notulen rapat.pdf");

    // Input file tanpa pilihan terkirim sebagai File kosong; bersama centang hapus, isi menjadi kosong → ditolak.
    const kosong = new FormData();
    kosong.set("rapatId", r.id);
    kosong.set("isi", "");
    kosong.set("hapusLampiran", "on");
    kosong.set("lampiran", new File([], ""));
    expect(await aksiSimpanRisalah({ status: "idle" }, kosong)).toMatchObject({ status: "error", fieldErrors: { isi: PESAN_RISALAH_KOSONG } });
    expect((await risalahDari(r.id)).lampiranNama).toBe("notulen rapat.pdf");
  });

  it("Content-Disposition aman untuk nama berisi kutip, baris baru, garis miring terbalik, dan non-ASCII", () => {
    expect(contentDisposition("inline", 'a"b\r\nc\\d.pdf')).toBe('inline; filename="a_b__c_d.pdf"');
    expect(contentDisposition("attachment", "rapat's notulen*.docx")).toBe(`attachment; filename="rapat's notulen*.docx"`);
    expect(contentDisposition("inline", "提要.pdf")).toBe(`inline; filename="__.pdf"; filename*=UTF-8''%E6%8F%90%E8%A6%81.pdf`);
  });
});
