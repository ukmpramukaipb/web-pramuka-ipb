/**
 * Pengirim email aplikasi (antrean notifikasi, `kirimEmailLangsung`, undangan akun dari aplikasi).
 * Layanan dipilih dari variabel lingkungan:
 *  - `BREVO_API_KEY` terisi: dikirim lewat API transaksional Brevo (utama, 300 email/hari gratis).
 *  - `RESEND_API_KEY` terisi: dikirim lewat Resend (100 email/hari gratis).
 *  - Keduanya terisi: Brevo dicoba lebih dulu. Bila Brevo tidak bisa dipakai (jaringan putus, batas
 *    waktu, 5xx, 429, 401/402/403, atau 400 karena akun/kuota/pengirim), Resend dicoba sekali.
 *    Galat 400 lain (mis. alamat penerima ditolak) tidak dialihkan karena Resend juga akan menolaknya.
 *  - Keduanya kosong: email TIDAK dikirim; hasilnya gagal permanen "Tidak dikirim: email belum diatur"
 *    (outbox menandainya demikian, bukan "terkirim"). Isi email tetap dicatat di log server dan data
 *    demo agar alur dapat ditinjau tanpa layanan eksternal.
 * Email bawaan Supabase Auth (lupa sandi dari halaman masuk, pemberitahuan sandi diubah) tidak lewat
 * modul ini; Supabase mengirimnya lewat SMTP Resend.
 */
import { Resend } from "resend";
import { siteUrl } from "@/lib/env";
import { demoNotifikasi } from "@/lib/services/demo/seed/notifikasi";
import { type HasilKirim, PESAN_EMAIL_BELUM_DIATUR } from "./outbox";
import type { OutboxPayload, PenyediaEmail } from "./types";

export type { PenyediaEmail } from "./types";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Fungsi pengirim yang dapat diganti (pengujian memakai pengirim tiruan). */
export type EmailSender = (message: EmailMessage) => Promise<HasilKirim>;

/** Pengirim bawaan bila `EMAIL_FROM` kosong. Domainnya harus diverifikasi di Brevo/Resend agar email diterima. */
export const EMAIL_FROM_BAWAAN = "Racana IPB <notifikasi@racana-ipb.id>";

const EMAIL_POLOS = /^[^\s@<>()",;:]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;
const DENGAN_NAMA = /^([^<>"\r\n]{1,80})\s<([^<>\s]+)>$/;

/**
 * Urai `EMAIL_FROM` (`alamat@domain.id` atau `Nama Pengirim <alamat@domain.id>`) menjadi nama dan
 * alamat. Nama null bila hanya alamat. Mengembalikan null bila formatnya tidak valid.
 */
export function uraiEmailFrom(nilai: string): { nama: string | null; email: string } | null {
  const v = nilai.trim();
  if (EMAIL_POLOS.test(v)) return { nama: null, email: v };
  const m = DENGAN_NAMA.exec(v);
  const nama = m?.[1]?.trim();
  return m && nama && EMAIL_POLOS.test(m[2]!) ? { nama, email: m[2]! } : null;
}

/** Alamat email (tanpa nama) dari `EMAIL_FROM` bila formatnya valid, atau null. */
export function alamatEmailFrom(nilai: string): string | null {
  return uraiEmailFrom(nilai)?.email ?? null;
}

export interface KonfigurasiEmail {
  /** Paling sedikit satu kunci layanan email (`BREVO_API_KEY` atau `RESEND_API_KEY`) terisi. */
  kunciTerisi: boolean;
  /** Layanan yang kuncinya terisi, urut prioritas: Brevo (utama) lalu Resend (cadangan). */
  penyedia: PenyediaEmail[];
  /** Nilai pengirim yang dipakai (EMAIL_FROM atau bawaan). */
  pengirim: string;
  /** true bila EMAIL_FROM kosong sehingga memakai pengirim bawaan. */
  pengirimBawaan: boolean;
  /** Format pengirim valid. */
  pengirimValid: boolean;
  /** Email benar-benar akan dicoba dikirim. */
  siap: boolean;
}

const URUTAN_PENYEDIA: readonly PenyediaEmail[] = ["brevo", "resend"];
const VARIABEL_KUNCI: Record<PenyediaEmail, "BREVO_API_KEY" | "RESEND_API_KEY"> = { brevo: "BREVO_API_KEY", resend: "RESEND_API_KEY" };
const kunciApi = (p: PenyediaEmail): string => process.env[VARIABEL_KUNCI[p]]?.trim() ?? "";

/** Baca konfigurasi email dari variabel lingkungan (tanpa memperlihatkan nilai kunci). */
export function konfigurasiEmail(): KonfigurasiEmail {
  const env = process.env.EMAIL_FROM?.trim();
  const pengirim = env || EMAIL_FROM_BAWAAN;
  const pengirimValid = alamatEmailFrom(pengirim) !== null;
  const penyedia = URUTAN_PENYEDIA.filter((p) => kunciApi(p) !== "");
  const kunciTerisi = penyedia.length > 0;
  return { kunciTerisi, penyedia, pengirim, pengirimBawaan: !env, pengirimValid, siap: kunciTerisi && pengirimValid };
}

/* ---------------- Layanan pengirim ---------------- */

export const URL_BREVO = "https://api.brevo.com/v3/smtp/email";
/** Batas waktu satu permintaan ke Brevo. */
export const BATAS_WAKTU_BREVO_MS = 15_000;
/** Panjang maksimum pesan galat dari layanan email yang disimpan/ditampilkan. */
const BATAS_PESAN = 200;

/**
 * Kode galat Brevo yang berarti masalah akun, kuota, atau kunci (bukan isi email atau penerima).
 * Brevo kadang mengirimnya dengan status 400, jadi email tetap dialihkan ke Resend.
 */
const KODE_AKUN_BREVO = new Set([
  "unauthorized",
  "permission_denied",
  "not_enough_credits",
  "insufficient credits",
  "account_under_validation",
  "api-key not found",
  "authentication failed",
  "dmarc policy requires domain authentication",
  "dns records not properly configured",
]);

/** Hasil satu layanan. `alihkan` = boleh dicoba lewat layanan berikutnya. */
type HasilPenyedia = { ok: true } | { ok: false; error: string; permanen: boolean; alihkan: boolean };

/** Bagian klien Resend yang dipakai (pengujian memberi klien tiruan). */
export interface KlienResend {
  emails: {
    send(payload: { from: string; to: string; subject: string; text: string; html: string }): Promise<{ error: { message: string } | null }>;
  };
}

export interface OpsiPengirimEmail {
  /** Pengganti `fetch` untuk Brevo. Bawaan: `fetch` global saat email dikirim. */
  fetch?: typeof fetch;
  /** Pembuat klien Resend dari kunci API. Bawaan: klien paket `resend` (disimpan per kunci). */
  resend?: (kunciApi: string) => KlienResend;
}

function potong(s: string, n = BATAS_PESAN): string {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

async function bacaJson(res: Response): Promise<Record<string, unknown> | null> {
  try {
    const v: unknown = await res.json();
    return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function kirimBrevo(kunci: string, dari: { nama: string | null; email: string }, m: EmailMessage, f: typeof fetch): Promise<HasilPenyedia> {
  let res: Response;
  try {
    res = await f(URL_BREVO, {
      method: "POST",
      headers: { "api-key": kunci, accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({
        // Brevo membatasi nama pengirim 70 karakter.
        sender: dari.nama ? { name: dari.nama.slice(0, 70), email: dari.email } : { email: dari.email },
        to: [{ email: m.to }],
        subject: m.subject,
        htmlContent: m.html,
        textContent: m.text,
      }),
      signal: AbortSignal.timeout(BATAS_WAKTU_BREVO_MS),
    });
  } catch (error) {
    const habis = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    const sebab = habis ? `tidak menjawab dalam ${BATAS_WAKTU_BREVO_MS / 1000} detik (timeout)` : `tidak dapat terhubung (${potong(error instanceof Error ? error.message : String(error))})`;
    return { ok: false, error: `Brevo: ${sebab}`, permanen: false, alihkan: true };
  }
  const badan = await bacaJson(res);
  // Sukses = 201 dengan messageId. Semua 2xx dianggap diterima agar email tidak terkirim dua kali.
  if (res.ok) return { ok: true };
  const kode = typeof badan?.code === "string" ? badan.code : "";
  const pesan = typeof badan?.message === "string" ? badan.message : "";
  const error = `Brevo: ${potong(pesan || kode || res.statusText || "galat tanpa keterangan")} (HTTP ${res.status})`;
  // 400 karena isi email atau alamat penerima: Resend juga akan menolak, jadi berhenti di sini.
  const salahIsi = res.status === 400 && !KODE_AKUN_BREVO.has(kode.toLowerCase()) && !/\bsender\b/i.test(pesan);
  return salahIsi ? { ok: false, error, permanen: true, alihkan: false } : { ok: false, error, permanen: false, alihkan: true };
}

let resend: Resend | undefined;
let resendKey: string | undefined;

function klienResendBawaan(kunci: string): KlienResend {
  if (!resend || resendKey !== kunci) {
    resend = new Resend(kunci);
    resendKey = kunci;
  }
  return resend;
}

async function kirimResend(klien: KlienResend, dari: string, m: EmailMessage): Promise<HasilPenyedia> {
  try {
    const { error } = await klien.emails.send({ from: dari, to: m.to, subject: m.subject, text: m.text, html: m.html });
    return error ? { ok: false, error: `Resend: ${potong(error.message)}`, permanen: false, alihkan: false } : { ok: true };
  } catch (error) {
    return { ok: false, error: `Resend: ${potong(error instanceof Error ? error.message : String(error))}`, permanen: false, alihkan: false };
  }
}

/**
 * Buat pengirim email sesuai variabel lingkungan saat email dikirim. Pengujian memberi `fetch` dan
 * klien Resend tiruan agar tidak ada permintaan jaringan.
 */
export function buatPengirimEmail(opsi: OpsiPengirimEmail = {}): EmailSender {
  return async (message) => {
    const konfig = konfigurasiEmail();
    if (!konfig.kunciTerisi) {
      // Jujur: tidak ada email yang keluar. Dicatat agar peninjau mode demo tetap bisa melihat isinya.
      console.info("[email:tidak-dikirim]", JSON.stringify({ to: message.to, subject: message.subject, alasan: "BREVO_API_KEY dan RESEND_API_KEY kosong" }));
      demoNotifikasi().emailTerkirim.push({ ke: message.to, subjek: message.subject, waktu: new Date() });
      return { ok: false, error: `${PESAN_EMAIL_BELUM_DIATUR} (BREVO_API_KEY dan RESEND_API_KEY kosong)`, permanen: true };
    }
    const dari = uraiEmailFrom(konfig.pengirim);
    if (!dari) {
      return { ok: false, error: `${PESAN_EMAIL_BELUM_DIATUR} (format EMAIL_FROM tidak valid)`, permanen: true };
    }
    const galat: string[] = [];
    for (const penyedia of konfig.penyedia) {
      const hasil =
        penyedia === "brevo"
          ? await kirimBrevo(kunciApi("brevo"), dari, message, opsi.fetch ?? globalThis.fetch)
          : await kirimResend((opsi.resend ?? klienResendBawaan)(kunciApi("resend")), konfig.pengirim, message);
      if (hasil.ok) {
        if (galat.length === 0) return { ok: true, penyedia };
        const galatUtama = galat.join("; ");
        console.warn("[email:cadangan]", JSON.stringify({ terkirimLewat: penyedia, galatUtama }));
        return { ok: true, penyedia, galatUtama };
      }
      galat.push(hasil.error);
      if (!hasil.alihkan) return { ok: false, error: galat.join("; "), ...(hasil.permanen ? { permanen: true } : {}) };
    }
    return { ok: false, error: galat.join("; ") };
  };
}

/** Pengirim bawaan aplikasi (Brevo utama, Resend cadangan). */
export const pengirimEmail: EmailSender = buatPengirimEmail();

/** Nama lama `pengirimEmail`, tetap tersedia untuk modul dan pengujian yang sudah memakainya. */
export const resendSender: EmailSender = pengirimEmail;

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/**
 * Kirim email langsung ke alamat luar sistem (mis. pendaftar yang belum punya akun, Req 29.2).
 * Galat pengiriman tidak dilempar; pemanggil memutuskan tindak lanjutnya.
 */
export async function kirimEmailLangsung(
  to: string,
  payload: { judul: string; isi: string; tautan?: string | null },
  sender: EmailSender = pengirimEmail,
): Promise<HasilKirim> {
  const url = payload.tautan ? (/^https?:\/\//.test(payload.tautan) ? payload.tautan : `${siteUrl()}${payload.tautan.startsWith("/") ? "" : "/"}${payload.tautan}`) : null;
  const paragraf = payload.isi.split(/\n{2,}/).map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`);
  try {
    return await sender({
      to,
      subject: `[Pramuka IPB] ${payload.judul}`,
      text: `${payload.judul}\n\n${payload.isi}${url ? `\n\n${url}` : ""}\n\nPramuka IPB`,
      html: `<p><strong>${escapeHtml(payload.judul)}</strong></p>${paragraf.join("")}${url ? `<p><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></p>` : ""}<p><small>Pramuka IPB</small></p>`,
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Susun email notifikasi dari payload outbox. */
export function susunEmail(to: string, payload: OutboxPayload): EmailMessage {
  const url = payload.tautan ? `${siteUrl()}${payload.tautan.startsWith("/") ? payload.tautan : `/${payload.tautan}`}` : siteUrl();
  const isi = payload.isi ?? "";
  return {
    to,
    subject: `[Pramuka IPB] ${payload.judul}`,
    text: `${payload.judul}\n\n${isi}\n\nBuka: ${url}\n\nAtur notifikasi email di Profil & Notifikasi.`,
    html: `<p><strong>${escapeHtml(payload.judul)}</strong></p>${isi ? `<p>${escapeHtml(isi)}</p>` : ""}<p><a href="${escapeHtml(url)}">Buka di Web Pramuka IPB</a></p><p><small>Atur notifikasi email di Profil &amp; Notifikasi.</small></p>`,
  };
}
