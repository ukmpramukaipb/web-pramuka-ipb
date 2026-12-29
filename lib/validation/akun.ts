/** Skema Zod akun, penautan Anggota, bidang, jadwal pendaftaran, dan pemasangan awal. Masukan berupa teks FormData. */
import { z } from "zod";
import { PASSWORD_GALAT_KOMPOSISI, PASSWORD_MIN, sandiBerisiHurufDanAngka } from "@/lib/auth/form-state";
import { ROLES } from "@/lib/authz/roles";
import { JENIS_KELAMIN, JENJANG, NIM_REGEX, PESAN } from "@/lib/validation/anggota";

const teks = z.string().trim();
const uuid = teks.uuid("Pilihan tidak valid");
const TANGGAL = /^\d{4}-\d{2}-\d{2}$/;
const email = teks.toLowerCase().max(254, "Alamat email terlalu panjang").email("Tulis email lengkap, mis. nama@apps.ipb.ac.id");
const emailOpsional = teks
  .toLowerCase()
  .transform((v) => (v === "" ? null : v))
  .pipe(z.union([z.null(), z.string().max(254, "Alamat email terlalu panjang").email("Tulis email lengkap, mis. nama@apps.ipb.ac.id")]));
const nama = teks.min(2, "Nama wajib diisi").max(120, "Maksimal 120 karakter");
const tanggalOpsional = teks.transform((v) => (v === "" ? null : v)).pipe(z.union([z.null(), z.string().regex(TANGGAL, "Isi tanggal dengan format YYYY-MM-DD")]));
/** NIM opsional, aturan sama dengan formulir buku induk: huruf besar; kosong atau tidak dikirim → null. */
const nimOpsional = teks
  .optional()
  .transform((v) => (v ? v.toUpperCase() : null))
  .pipe(z.union([z.null(), z.string().regex(NIM_REGEX, PESAN.nim)]));

/** "Tambah pengguna" di Admin: tautkan ke Anggota, catat Anggota baru, atau orang luar buku induk. */
export const tambahPenggunaSchema = z.discriminatedUnion("jenis", [
  z.object({ jenis: z.literal("anggota"), anggotaId: teks.uuid("Pilih anggota dari daftar"), email }),
  z.object({
    jenis: z.literal("baru"),
    nama,
    nim: nimOpsional,
    email,
    jenisKelamin: z.enum(JENIS_KELAMIN, { error: "Pilih jenis kelamin" }),
    jenjang: z.enum(JENJANG, { error: "Pilih jenjang" }),
  }),
  z.object({ jenis: z.literal("luar"), nama, email }),
]);

export const buatAkunAnggotaSchema = z.object({ anggotaId: uuid, email: emailOpsional });

/** Pilihan massal: `pilih` berisi ID dipisah koma; `email_<id>` untuk anggota yang belum punya email. */
export const buatAkunMassalSchema = z.object({
  pilih: teks
    .transform((v) => v.split(",").map((s) => s.trim()).filter(Boolean))
    .pipe(z.array(z.string().uuid()).min(1, "Pilih minimal satu anggota").max(200, "Maksimal 200 anggota sekali kirim")),
});

export const akunSchema = z.object({ userId: uuid });

export const beriPeranLengkapSchema = z
  .object({
    userId: uuid,
    role: z.enum(ROLES, { error: "Pilih Peran" }),
    bidangId: teks.transform((v) => (v === "" ? null : v)).pipe(z.union([z.null(), z.string().uuid("Pilihan tidak valid")])),
  })
  .refine((v) => v.role !== "Kepala_Bidang" || v.bidangId !== null, { path: ["bidangId"], message: "Pilih bidang yang dipimpin" });

const kodeBidang = teks
  .max(30, "Maksimal 30 karakter")
  .transform((v) => v.toLowerCase())
  .pipe(z.string().regex(/^([a-z][a-z0-9_]{1,29})?$/, "Kode hanya huruf kecil, angka, dan garis bawah, mis. rumah_tangga"));

export const bidangBaruSchema = z.object({
  periodeId: uuid,
  nama: teks.min(2, "Nama bidang wajib diisi").max(80, "Maksimal 80 karakter"),
  /** Kosong = dibuat otomatis dari nama. */
  kode: kodeBidang.optional().default(""),
  kepalaAnggotaId: teks.transform((v) => (v === "" ? null : v)).pipe(z.union([z.null(), z.string().uuid("Pilihan tidak valid")])),
});

export const jadwalPendaftaranSchema = z
  .object({ buka: tanggalOpsional, tutup: tanggalOpsional })
  .refine((v) => !v.buka || !v.tutup || v.tutup >= v.buka, { path: ["tutup"], message: "Tanggal terakhir harus sama atau setelah tanggal buka" });

/** Halaman /pasang (Admin pertama). */
export const pasangSchema = z
  .object({
    token: teks.min(1, "Isi kode pemasangan").max(200, "Kode terlalu panjang"),
    nama,
    email,
    cara: z.enum(["sandi", "undangan"], { error: "Pilih cara membuat kata sandi" }),
    password: z.string().max(72, "Kata sandi maksimal 72 karakter").optional().default(""),
    konfirmasi: z.string().optional().default(""),
  })
  .superRefine((v, ctx) => {
    if (v.cara !== "sandi") return;
    if (v.password.length < PASSWORD_MIN) ctx.addIssue({ code: "custom", path: ["password"], message: `Kata sandi minimal ${PASSWORD_MIN} karakter` });
    else if (!sandiBerisiHurufDanAngka(v.password)) ctx.addIssue({ code: "custom", path: ["password"], message: PASSWORD_GALAT_KOMPOSISI });
    else if (v.password !== v.konfirmasi) ctx.addIssue({ code: "custom", path: ["konfirmasi"], message: "Ketik ulang kata sandi yang sama" });
  });
