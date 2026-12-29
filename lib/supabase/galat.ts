/**
 * Terjemahan galat Supabase Auth (dan pengirim email Brevo/Resend) ke kalimat Bahasa Indonesia yang bisa
 * dipahami pengurus. Dipakai di setiap tempat yang mengirim undangan akun atau tautan atur ulang sandi.
 *
 * Modul murni: aman dipakai di server, klien, dan pengujian.
 */

export interface GalatMentah {
  message?: string | null;
  code?: string | null;
  status?: number | null;
  name?: string | null;
}

interface Aturan {
  kode?: readonly string[];
  pola?: RegExp;
  status?: number;
  pesan: string | ((m: string) => string);
}

const TUNGGU = /after (\d+) seconds?/i;

const ATURAN: readonly Aturan[] = [
  {
    kode: ["email_address_not_authorized"],
    pola: /email address not authorized/i,
    pesan:
      "Email tidak bisa dikirim ke alamat ini. Layanan email bawaan Supabase hanya mengirim ke anggota tim proyek. Minta pengelola teknis memasang layanan email sendiri (SMTP) atau mengisi BREVO_API_KEY atau RESEND_API_KEY.",
  },
  {
    kode: ["over_email_send_rate_limit", "over_request_rate_limit", "over_sms_send_rate_limit"],
    pola: /rate limit|too many requests|for security purposes, you can only request this/i,
    status: 429,
    pesan: (m) => {
      const detik = TUNGGU.exec(m)?.[1];
      return detik
        ? `Permintaan terlalu cepat. Tunggu ${detik} detik, lalu coba lagi.`
        : "Terlalu banyak email dikirim dalam waktu singkat. Tunggu sekitar satu jam, lalu coba lagi.";
    },
  },
  {
    kode: ["email_exists", "user_already_exists", "identity_already_exists"],
    pola: /already (been )?registered|already exists|email.*(is )?already (in use|taken)/i,
    pesan: "Email ini sudah dipakai akun lain. Cari akun tersebut di daftar pengguna.",
  },
  {
    kode: ["email_address_invalid", "validation_failed"],
    pola: /invalid (format|email)|unable to validate email address|email address .* is invalid/i,
    pesan: "Alamat email tidak valid. Periksa penulisannya, misalnya nama@apps.ipb.ac.id.",
  },
  {
    kode: ["user_not_found"],
    pola: /user not found|no user found/i,
    pesan: "Akun dengan email ini tidak ditemukan di layanan masuk.",
  },
  {
    kode: ["signup_disabled", "email_provider_disabled"],
    pola: /signups? not allowed|signups? (are )?disabled|email logins are disabled/i,
    pesan: "Pembuatan akun dimatikan di pengaturan Supabase (Authentication → Providers → Email). Minta pengelola teknis menyalakannya.",
  },
  {
    kode: ["otp_expired", "flow_state_expired", "flow_state_not_found", "bad_code_verifier"],
    pola: /expired|invalid or has expired|token has expired|link is invalid/i,
    pesan: "Tautan sudah kedaluwarsa atau sudah pernah dipakai. Minta tautan baru.",
  },
  {
    kode: ["same_password"],
    pola: /should be different from the old password/i,
    pesan: "Kata sandi baru harus berbeda dari kata sandi lama.",
  },
  {
    kode: ["weak_password"],
    pola: /password should (be at least|contain)|weak password/i,
    pesan: "Kata sandi terlalu mudah ditebak. Pakai minimal 8 karakter dan gabungkan beberapa kata.",
  },
  {
    kode: ["user_banned"],
    pola: /user is banned/i,
    pesan: "Akun ini sedang diblokir di layanan masuk. Hubungi pengelola teknis.",
  },
  {
    pola: /error sending (invite|recovery|confirmation|magic link) (email|mail)|smtp|sending email failed/i,
    pesan: "Layanan email menolak mengirim pesan. Minta pengelola teknis memeriksa pengaturan SMTP di Supabase.",
  },
  // Brevo dan Resend (pengirim email aplikasi). Galat gabungan berbentuk "Brevo: ...; Resend: ...".
  {
    pola: /unrecognised IP address/i,
    pesan: "Brevo menolak permintaan dari server situs karena alamat IP-nya belum diizinkan. Minta pengelola teknis mematikan pembatasan IP di Brevo (Security > Authorised IPs).",
  },
  {
    pola: /sender you used .*is not valid|validate your sender/i,
    pesan: "Alamat pengirim email belum diautentikasi di Brevo. Minta pengelola teknis mengautentikasi domain pengirim di Brevo.",
  },
  {
    pola: /domain is not verified|verify a domain|not verified/i,
    pesan: "Alamat pengirim email belum diverifikasi di Resend. Minta pengelola teknis memverifikasi domain pengirim.",
  },
  {
    pola: /api key is invalid|invalid api key|missing api key|key not found/i,
    pesan: "Kunci layanan email (BREVO_API_KEY atau RESEND_API_KEY) tidak valid. Minta pengelola teknis memperbaikinya.",
  },
  {
    pola: /you can only send testing emails to your own email/i,
    pesan: "Akun Resend masih mode uji, jadi hanya bisa mengirim ke email pemilik akun. Minta pengelola teknis memverifikasi domain pengirim.",
  },
  {
    pola: /email belum diatur|RESEND_API_KEY kosong/i,
    pesan: "Email belum bisa dikirim karena layanan email belum diatur. Minta pengelola teknis mengisi BREVO_API_KEY atau RESEND_API_KEY.",
  },
  {
    pola: /fetch failed|network|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|timeout/i,
    pesan: "Tidak dapat terhubung ke layanan akun. Periksa koneksi internet, lalu coba lagi.",
  },
];

export const PESAN_GALAT_UMUM = "Layanan akun sedang bermasalah. Coba lagi beberapa saat lagi.";

function normalisasi(galat: unknown): GalatMentah {
  if (galat == null) return {};
  if (typeof galat === "string") return { message: galat };
  if (typeof galat === "object") {
    const g = galat as Record<string, unknown>;
    return {
      message: typeof g.message === "string" ? g.message : null,
      code: typeof g.code === "string" ? g.code : typeof g.error_code === "string" ? g.error_code : null,
      status: typeof g.status === "number" ? g.status : null,
      name: typeof g.name === "string" ? g.name : null,
    };
  }
  return { message: String(galat) };
}

/**
 * Pesan Bahasa Indonesia untuk galat Supabase Auth, Brevo, atau Resend. Galat yang tidak dikenal
 * menjadi pesan umum, ditambah kode teknis bila ada agar pengelola teknis bisa menelusurinya.
 */
export function terjemahkanGalatAuth(galat: unknown): string {
  const g = normalisasi(galat);
  const pesan = g.message ?? "";
  const kode = g.code?.toLowerCase() ?? "";
  for (const a of ATURAN) {
    const cocok = (kode && a.kode?.includes(kode)) || (pesan && a.pola?.test(pesan)) || (a.status !== undefined && g.status === a.status);
    if (cocok) return typeof a.pesan === "function" ? a.pesan(pesan) : a.pesan;
  }
  return kode ? `${PESAN_GALAT_UMUM} Kode untuk pengelola teknis: ${kode}.` : PESAN_GALAT_UMUM;
}

/** true bila galat berarti batas kirim email tercapai (berhenti mengirim sisa antrean). */
export function galatBatasKirim(galat: unknown): boolean {
  const g = normalisasi(galat);
  const kode = g.code?.toLowerCase() ?? "";
  return g.status === 429 || kode.startsWith("over_") || /rate limit|too many requests/i.test(g.message ?? "");
}

/** true bila galat berarti email sudah dipakai akun lain. */
export function galatEmailTerdaftar(galat: unknown): boolean {
  const g = normalisasi(galat);
  const kode = g.code?.toLowerCase() ?? "";
  return ["email_exists", "user_already_exists"].includes(kode) || /already (been )?registered|already exists/i.test(g.message ?? "");
}
