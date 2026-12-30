import "server-only";

import type { Permission } from "@/lib/authz/permissions";
import type { SessionUser } from "@/lib/authz/types";
import { bolehKelola } from "@/lib/navigation-akses";
import { daftarPendaftar } from "@/lib/services/anggota/pendaftaran";
import { papanAntrean } from "@/lib/services/desain";
import { daftarPeminjaman } from "@/lib/services/inventaris";
import { peringkatKeaktifan } from "@/lib/services/keaktifan";
import { daftarKonten } from "@/lib/services/konten";
import { daftarIuran, daftarPengajuan, daftarTransaksi } from "@/lib/services/keuangan";
import { halamanTagihan } from "@/lib/services/keuangan/tagihan";
import { daftarPengguna } from "@/lib/services/organisasi";
import { daftarSesi } from "@/lib/services/rapat";
import { daftarIzinMasuk } from "@/lib/services/rapat/presensi";
import { ambilStatusSistem, infoCadangan } from "@/lib/services/sistem";
import { daftarTugas } from "@/lib/services/tugas";

import type { KunciRuang } from "./definisi";

/** Satu baris "Yang perlu Anda kerjakan": jumlah nyata dari service modul asal. */
export interface Pekerjaan {
  /** Kunci unik; pekerjaan yang sama hanya tampil di ruang kerja pertama. */
  id: string;
  jumlah: number;
  /** Nama singkat untuk daftar "sudah beres", mis. "Izin rapat". */
  judul: string;
  /** Kalimat lengkap setelah angka, mis. "pengajuan izin menunggu keputusan". */
  kalimat: string;
  href: string;
  /** `perhatian` = perlu ditindaklanjuti; `info` = sekadar pengingat. */
  nada: "perhatian" | "info";
}

type Pemuat = () => Promise<Pekerjaan[]>;

/**
 * Service dipanggil hanya bila pengguna berizin (tanpa izin, `authorize()` akan mencatat penolakan ke Log Audit).
 * Galat satu sumber tidak menggagalkan beranda; barisnya saja yang tidak tampil.
 */
async function aman(izin: Permission | null, user: SessionUser, muat: Pemuat): Promise<Pekerjaan[]> {
  if (izin && !bolehKelola(user, izin)) return [];
  try {
    return await muat();
  } catch (e) {
    console.error("[beranda] gagal memuat hitungan", izin, e);
    return [];
  }
}

function baris(id: string, jumlah: number, judul: string, kalimat: string, href: string, nada: Pekerjaan["nada"] = "perhatian"): Pekerjaan {
  return { id, jumlah, judul, kalimat, href, nada };
}

/** Status konten dari service Konten (bentuknya sedang berkembang): draf = belum terbit. */
function draf(x: unknown): boolean {
  if (!x || typeof x !== "object") return false;
  const k = x as { status?: unknown; terbit?: unknown };
  return typeof k.status === "string" ? k.status === "draf" : k.terbit === false;
}

function pemuatRuang(kunci: KunciRuang, user: SessionUser, now: Date): Promise<Pekerjaan[]>[] {
  // Satu panggilan per sumber per permintaan, walau dipakai beberapa baris.
  const sesi = () => daftarSesi(user, now);
  const izin = () =>
    aman("presensi.sesi", user, async () => [
      baris("izin", (await daftarIzinMasuk(user)).menunggu.length, "Izin rapat", "pengajuan izin rapat menunggu keputusan", "/pengurus/rapat/izin"),
    ]);
  const rapat = () =>
    aman("presensi.sesi", user, async () => {
      const r = await sesi();
      return [
        baris("sesi-terbuka", r.filter((x) => x.sesi === "terbuka").length, "Sesi presensi", "sesi presensi masih terbuka. Tutup setelah rapat selesai", "/pengurus/rapat/sesi-presensi"),
        baris("rapat-dekat", r.filter((x) => x.sesi !== "terbuka").length, "Rapat 3 hari ke depan", "rapat berlangsung dalam 3 hari ke depan", "/pengurus/rapat/sesi-presensi", "info"),
      ];
    });

  switch (kunci) {
    case "adat":
      return [
        aman("keaktifan.baca", user, async () => {
          const { ringkas } = await peringkatKeaktifan(user, now);
          return [
            baris("tidak-aktif", ringkas.tidakAktif, "Anggota tidak aktif", "anggota ditandai tidak aktif dan perlu dibina", "/pengurus/kinerja/tidak-aktif"),
            baris("batas-setahun", ringkas.mendekatiBatas, "Batas satu tahun", "anggota mendekati batas satu tahun tidak aktif", "/pengurus/kinerja/tidak-aktif"),
          ];
        }),
        izin(),
      ];
    case "sekretaris":
      return [
        izin(),
        rapat(),
        aman("anggota.baca", user, async () => [
          baris("pendaftar", (await daftarPendaftar(user)).pendaftar.length, "Pendaftar baru", "pendaftar baru menunggu dilantik", "/pengurus/anggota/pendaftar"),
        ]),
        aman("inventaris.kelola", user, async () => [
          baris("pinjam", (await daftarPeminjaman(user, now)).menunggu.length, "Peminjaman barang", "pengajuan pinjam barang menunggu keputusan", "/pengurus/sekretariat/peminjaman"),
        ]),
      ];
    case "bendahara":
      return [
        aman("keuangan.kelola", user, async () => [
          baris("tanpa-bukti", (await daftarTransaksi(user)).tunggakan.length, "Bukti pengeluaran", "pengeluaran belum dilampiri nota atau kuitansi", "/pengurus/keuangan"),
        ]),
        aman("keuangan.kelola", user, async () => [
          baris("bukti-iuran", (await daftarIuran(user, undefined, now)).ringkasan.menunggu.jumlah, "Bukti iuran", "bukti iuran bulan ini menunggu diperiksa", "/pengurus/keuangan/iuran"),
        ]),
        aman("keuangan.kelola", user, async () => [
          baris("klaim-tagihan", (await halamanTagihan(user, now)).antrean.length, "Klaim tagihan", "klaim bayar tagihan menunggu diverifikasi", "/pengurus/keuangan/tagihan#menunggu"),
        ]),
        aman("keuangan.baca", user, async () => [
          baris(
            "pengajuan-dana",
            (await daftarPengajuan(user)).items.filter((p) => p.bolehSetujui || p.bolehCairkan).length,
            "Pengajuan dana",
            "pengajuan dana menunggu persetujuan atau pencairan",
            "/pengurus/keuangan/pengajuan-dana",
          ),
        ]),
      ];
    case "kabid":
      return [
        aman("proker.kelola", user, async () => {
          const { items } = await daftarTugas(user, now);
          return [
            baris("tugas-terlambat", items.filter((t) => t.status === "Terlambat").length, "Tugas terlambat", "tugas anggota lewat tenggat", "/pengurus/program/tugas"),
            baris("tugas-periksa", items.filter((t) => t.status === "Selesai_menunggu_verifikasi").length, "Tugas selesai", "tugas selesai menunggu Anda periksa", "/pengurus/program/tugas"),
          ];
        }),
        izin(),
        rapat(),
      ];
    case "huminfo":
      return [
        aman("desain.kelola", user, async () => {
          const { ringkasan } = await papanAntrean(user, now);
          return [
            baris("request-baru", ringkasan.menungguKeputusan, "Request desain baru", "request desain baru menunggu diterima", "/pengurus/huminfo"),
            baris("request-terlambat", ringkasan.terlambat, "Request lewat tenggat", "request desain lewat tenggat", "/pengurus/huminfo"),
          ];
        }),
        aman("konten.kelola", user, async () => {
          const d = await daftarKonten(user);
          const berita: readonly unknown[] = Array.isArray(d.berita) ? d.berita : [];
          return [baris("berita-draf", berita.filter(draf).length, "Draf berita", "berita masih berupa draf dan belum tampil di situs", "/pengurus/huminfo/konten", "info")];
        }),
      ];
    case "admin":
      return [
        aman("sistem.status", user, async () => {
          const { ringkasan } = await ambilStatusSistem(user, now);
          return [
            baris("sistem-masalah", ringkasan.masalah, "Masalah sistem", "masalah di Status Sistem perlu segera ditangani", "/pengurus/admin/status"),
            baris("sistem-perhatian", ringkasan.perhatian, "Peringatan sistem", "hal di Status Sistem perlu diperhatikan", "/pengurus/admin/status", "info"),
          ];
        }),
        aman("sistem.cadangan", user, async () => {
          const { penilaian } = await infoCadangan(user, now);
          const perlu = penilaian.tingkat === "masalah" || penilaian.tingkat === "perhatian" ? 1 : 0;
          return [baris("cadangan", perlu, "Cadangan data", "cadangan data perlu diunduh ulang", "/pengurus/admin/cadangan")];
        }),
        aman("akun.kelola", user, async () => {
          const d = await daftarPengguna(user);
          const pengguna: readonly { peran?: readonly unknown[] }[] = Array.isArray(d.pengguna) ? d.pengguna : [];
          return [baris("tanpa-peran", pengguna.filter((p) => Array.isArray(p.peran) && p.peran.length === 0).length, "Akun tanpa Peran", "akun belum diberi Peran", "/pengurus/admin")];
        }),
      ];
  }
}

/** Hitungan per ruang kerja; pekerjaan yang sama (mis. izin rapat) hanya muncul di ruang pertama. */
export async function muatPekerjaan(kunci: readonly KunciRuang[], user: SessionUser, now = new Date()): Promise<Record<KunciRuang, Pekerjaan[]>> {
  const hasil = await Promise.all(kunci.map(async (k) => [k, (await Promise.all(pemuatRuang(k, user, now))).flat()] as const));
  const sudah = new Set<string>();
  const out = {} as Record<KunciRuang, Pekerjaan[]>;
  for (const [k, daftar] of hasil) {
    out[k] = daftar.filter((p) => {
      if (sudah.has(p.id)) return false;
      sudah.add(p.id);
      return true;
    });
  }
  return out;
}
