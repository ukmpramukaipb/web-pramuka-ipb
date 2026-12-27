/**
 * Pengirim email (Resend). Tanpa `RESEND_API_KEY`, email TIDAK dikirim: hasilnya gagal permanen
 * "Tidak dikirim: email belum diatur" (outbox menandainya demikian, bukan "terkirim"). Isi email
 * tetap dicatat di log server dan data demo agar alur dapat ditinjau tanpa layanan eksternal.
 */
import { Resend } from "resend";
import { siteUrl } from "@/lib/env";
import { demoNotifikasi } from "@/lib/services/demo/seed/notifikasi";
import { type HasilKirim, PESAN_EMAIL_BELUM_DIATUR } from "./outbox";
import type { OutboxPayload } from "./types";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Fungsi pengirim yang dapat diganti (pengujian memakai pengirim tiruan). */
export type EmailSender = (message: EmailMessage) => Promise<HasilKirim>;

/** Pengirim bawaan bila `EMAIL_FROM` kosong. Domainnya harus diverifikasi di Resend agar email diterima. */
export const EMAIL_FROM_BAWAAN = "Racana IPB <notifikasi@racana-ipb.id>";

const EMAIL_POLOS = /^[^\s@<>()",;:]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;
const DENGAN_NAMA = /^([^<>"\r\n]{1,80})\s<([^<>\s]+)>$/;

/**
 * Validasi format `EMAIL_FROM` yang diterima Resend: `alamat@domain.id` atau `Nama Pengirim <alamat@domain.id>`.
 * Mengembalikan alamat email (tanpa nama) bila valid, atau null.
 */
export function alamatEmailFrom(nilai: string): string | null {
  const v = nilai.trim();
  if (EMAIL_POLOS.test(v)) return v;
  const m = DENGAN_NAMA.exec(v);
  return m && m[1]!.trim() && EMAIL_POLOS.test(m[2]!) ? m[2]! : null;
}

export interface KonfigurasiEmail {
  /** `RESEND_API_KEY` terisi. */
  kunciTerisi: boolean;
  /** Nilai pengirim yang dipakai (EMAIL_FROM atau bawaan). */
  pengirim: string;
  /** true bila EMAIL_FROM kosong sehingga memakai pengirim bawaan. */
  pengirimBawaan: boolean;
  /** Format pengirim valid. */
  pengirimValid: boolean;
  /** Email benar-benar akan dicoba dikirim lewat Resend. */
  siap: boolean;
}

/** Baca konfigurasi email dari variabel lingkungan (tanpa memperlihatkan nilai kunci). */
export function konfigurasiEmail(): KonfigurasiEmail {
  const env = process.env.EMAIL_FROM?.trim();
  const pengirim = env || EMAIL_FROM_BAWAAN;
  const pengirimValid = alamatEmailFrom(pengirim) !== null;
  const kunciTerisi = Boolean(process.env.RESEND_API_KEY?.trim());
  return { kunciTerisi, pengirim, pengirimBawaan: !env, pengirimValid, siap: kunciTerisi && pengirimValid };
}

let resend: Resend | undefined;
let resendKey: string | undefined;

export const resendSender: EmailSender = async (message) => {
  const konfig = konfigurasiEmail();
  if (!konfig.kunciTerisi) {
    // Jujur: tidak ada email yang keluar. Dicatat agar peninjau mode demo tetap bisa melihat isinya.
    console.info("[email:tidak-dikirim]", JSON.stringify({ to: message.to, subject: message.subject, alasan: "RESEND_API_KEY kosong" }));
    demoNotifikasi().emailTerkirim.push({ ke: message.to, subjek: message.subject, waktu: new Date() });
    return { ok: false, error: `${PESAN_EMAIL_BELUM_DIATUR} (RESEND_API_KEY kosong)`, permanen: true };
  }
  if (!konfig.pengirimValid) {
    return { ok: false, error: `${PESAN_EMAIL_BELUM_DIATUR} (format EMAIL_FROM tidak valid)`, permanen: true };
  }
  try {
    const key = process.env.RESEND_API_KEY!.trim();
    if (!resend || resendKey !== key) {
      resend = new Resend(key);
      resendKey = key;
    }
    const { error } = await resend.emails.send({ from: konfig.pengirim, to: message.to, subject: message.subject, text: message.text, html: message.html });
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
};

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
  sender: EmailSender = resendSender,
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
