# Web Pramuka IPB

Sistem informasi UKM Pramuka IPB (Racana Surya Tirta Kencana – Inggita Puspa Kirana).
Next.js 15 (App Router) · Tailwind CSS v4 · shadcn/ui · Supabase (Postgres, Auth, Storage) · Drizzle ORM · Zod.

Spesifikasi: `../.kiro/specs/web-pramuka-ipb/` (requirements, design, tasks).

## Mulai cepat (mode demo, tanpa Supabase)

```bash
npm install
npm run dev        # http://localhost:3000
```

Tanpa `NEXT_PUBLIC_SUPABASE_URL`, aplikasi otomatis berjalan dalam **mode demo**:

- Halaman `/login` menampilkan daftar **akun demo per Peran**. Klik salah satu untuk masuk,
  atau ketik email-nya dengan kata sandi `pramuka-demo`.
- Sesi demo disimpan dalam cookie httpOnly bertanda tangan HMAC (`rp_demo`) dan cookie
  aktivitas (`rp_aktif`). Batas idle 30 menit tetap berlaku.
- Penguncian login (5 gagal dalam 15 menit → terkunci 15 menit), tautan reset sandi
  (60 menit, sekali pakai), redirect ke portal Peran utama, dan penolakan 403 + audit
  semuanya aktif. Status penguncian, nonce reset, dan Log_Audit disimpan **di memori
  proses** (hilang saat server dimulai ulang). Log_Audit demo dicetak ke konsol server
  dengan awalan `[audit:demo]`.
- Lupa sandi di mode demo tidak mengirim email; tautan reset ditampilkan langsung di layar.
  Kata sandi baru tidak disimpan (akun demo tetap memakai `pramuka-demo`).

| Akun demo | Peran | Portal utama |
|---|---|---|
| `pembina@demo.racana-ipb.id` | Pembina | /pembina |
| `ketua@demo.racana-ipb.id` | Ketua_DR + Anggota | /pengurus |
| `adat@demo.racana-ipb.id` | Pemangku_Adat + Anggota | /pengurus |
| `sekretaris@demo.racana-ipb.id` | Sekretaris + Anggota | /pengurus |
| `bendahara@demo.racana-ipb.id` | Bendahara + Anggota | /pengurus |
| `kabid.huminfo@demo.racana-ipb.id` | Kepala_Bidang (Huminfo) + Anggota | /pengurus |
| `huminfo@demo.racana-ipb.id` | Staf_Huminfo + Anggota | /pengurus |
| `reka@demo.racana-ipb.id` | Ketua_Reka_Kerja + Anggota | /anggota |
| `anggota@demo.racana-ipb.id` | Anggota | /anggota |
| `admin@demo.racana-ipb.id` | Admin_Sistem | /pengurus |
| `hendra@demo.racana-ipb.id` | Anggota (ditandai tidak aktif; penerima pesan Pembina) | /anggota |
| `kabid.ppm@demo.racana-ipb.id` | Kepala_Bidang (PPM) + Anggota; pemohon Request_Desain | /pengurus |

Kata sandi semua akun demo: `pramuka-demo`.

**Keamanan mode demo.** Mode demo hanya aktif bila Supabase belum dikonfigurasi **dan**
`NODE_ENV` bukan `production`. Pada build produksi (`npm run build && npm start`) tanpa
Supabase, login ditolak dengan pesan "Layanan masuk belum dikonfigurasi", kecuali Anda
mengatur `ALLOW_DEMO_MODE=true` — hanya untuk peninjauan lokal, **jangan** di deployment publik.

## Variabel lingkungan

Salin `.env.example` menjadi `.env.local`.

| Variabel | Wajib | Keterangan |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ya (produksi) | Mengaktifkan mode Supabase. Diinline saat build — atur **sebelum** `npm run build`. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | ya | Service role hanya di server (storage bertanda tangan, seed, cron). |
| `DATABASE_URL` | ya | Connection string Postgres lewat **Session pooler, port 5432**. Dipakai Drizzle, middleware, dan seed. Transaction pooler (6543) menggantung saat kueri serentak, jangan dipakai. |
| `AUTH_SECRET` | ya (mode Supabase) | ≥32 karakter acak; menandatangani cookie aktivitas dan cookie reset. |
| `NEXT_PUBLIC_SITE_URL` | ya | URL publik aplikasi; basis tautan email reset sandi. |
| `ALLOW_DEMO_MODE` | tidak | `true` untuk mengizinkan mode demo pada build produksi. |
| `SEED_DEMO_USERS` | tidak | `true` agar `db:seed` membuat akun demo di Supabase (staging saja). |
| `BREVO_API_KEY` | disarankan | Pengirim email aplikasi utama (Brevo, 300/hari). Bila Brevo gagal (jaringan, 5xx, 429, 401/402/403, kuota/akun), email dicoba sekali lewat Resend. |
| `RESEND_API_KEY`, `PRESENSI_HMAC_SECRET`, `CRON_SECRET` | ya (produksi) | Email (Resend: cadangan Brevo dan SMTP Supabase Auth), kode presensi, dan route cron. Tanpa `BREVO_API_KEY` dan `RESEND_API_KEY` email ditandai "Tidak dikirim: email belum diatur". |
| `EMAIL_FROM` | ya bila email aktif | Alamat pengirim; domainnya harus Verified di Resend dan Authenticated di Brevo. |
| `SETUP_TOKEN` | sekali | Kode untuk halaman `/pasang` (membuat Admin Sistem pertama tanpa SQL). Hapus setelah dipakai. |
| `ADMIN_EMAIL`, `ADMIN_NAMA` | tidak | Alternatif `/pasang`: `npm run db:seed` mengundang email ini sebagai Admin Sistem. |

Semua variabel beserta penjelasannya ada di `.env.example`. Daftar yang sama dalam bahasa awam ada di
`docs/PANDUAN-PENGELOLA.md`.

## Untuk pengelola non-teknis

Aplikasi dirancang agar pengurus tanpa latar belakang IT bisa mengelolanya sendiri:

| Kebutuhan | Tempatnya |
|---|---|
| Menulis dan menerbitkan berita/galeri dari HP (foto dikecilkan otomatis, pratinjau, jadwal terbit) | Portal Pengurus → Huminfo → Konten Publik |
| Mengubah teks website: beranda, sejarah, visi-misi, lambang, alamat, WhatsApp, peta, footer, deskripsi Google | Portal Pengurus → Sistem → Pengaturan Situs |
| Membuat akun anggota (satu per satu atau massal setelah impor CSV), kirim ulang undangan, atur ulang sandi | Anggota → Buat Akun Anggota; Admin Sistem → Pengguna & Peran → Kelola |
| Serah terima pengurus tiap tahun (4 langkah, bisa dijadwalkan) | Admin Sistem → Ganti Kepengurusan |
| Membuka/menutup pendaftaran, termasuk jadwal otomatis | Admin Sistem → Pendaftaran & Keaktifan, atau Anggota → Pendaftar |
| Memeriksa kesehatan situs (email, tugas terjadwal, penyimpanan) dan mengunduh cadangan ZIP | Admin Sistem → Status Sistem dan Cadangan Data |
| Panduan langkah demi langkah per tugas, bisa dicari; tombol **?** di setiap halaman | Menu **Bantuan** di setiap portal, juga `/bantuan` |
| Memasang aplikasi di layar utama HP (PWA) | Petunjuk "Pasang di HP" di beranda Portal Anggota |

Dokumen pendamping:

- `docs/PANDUAN-PENGELOLA.md`: akun yang harus dimiliki organisasi, daftar periksa bulanan, langkah bila situs
  bermasalah, domain sendiri, pembaruan dan rollback, serta serah terima ke organisasi. Juga tampil di aplikasi
  (Admin Sistem → Status Sistem → Panduan pengelola).
- `docs/analisis-kemudahan-penggunaan.md`: analisis kemudahan penggunaan yang menjadi dasar fitur di atas.

Admin Sistem pertama dibuat lewat `<SITE_URL>/pasang` dengan `SETUP_TOKEN`, atau lewat `ADMIN_EMAIL` saat seed.
Tugas terjadwal yang lebih sering dari sekali sehari (pengingat, antrean email) dipicu tiap 15 menit oleh
`.github/workflows/cron.yml` atau cron-job.org; cadangan basis data mingguan oleh `.github/workflows/backup.yml`.
Kedua workflow hanya berjalan bila folder `.github/` berada di akar repositori.

## Menyiapkan Supabase

1. Buat proyek di [supabase.com](https://supabase.com) (region Singapura disarankan).
2. **Project Settings → API**: salin URL, `anon` key, dan `service_role` key ke `.env.local`.
3. **Connect → Session pooler** (port 5432): salin ke `DATABASE_URL`. Jangan memakai Transaction pooler (6543).
4. **Authentication → Providers → Email**: aktifkan Email; matikan "Allow new users to sign up"
   (akun dibuat Admin_Sistem). Pastikan **Email OTP Expiration = 3600** detik (tautan reset 60 menit;
   token Supabase memang sekali pakai).
5. **Authentication → URL Configuration**: Site URL = `NEXT_PUBLIC_SITE_URL`; tambahkan Redirect URL
   `<SITE_URL>/auth/konfirmasi`.
6. **Authentication → Email Templates → Reset Password**: ganti tautan menjadi
   `{{ .SiteURL }}/auth/konfirmasi?token_hash={{ .TokenHash }}&type=recovery`
   (alur `code` PKCE juga didukung).
7. Jalankan migrasi dan seed (bagian berikut).

Batas idle 30 menit (`IDLE_TIMEOUT_MS` di `lib/auth/session-tokens.ts`) ditegakkan aplikasi (cookie
aktivitas bertanda tangan yang diperiksa middleware), karena "inactivity timeout" Supabase hanya ada di paket
berbayar. Aktivitas dihitung dari request halaman portal dan dari detak `components/patterns/PenjagaSesi.tsx`
(`POST /api/sesi/aktif`, paling sering tiap 4 menit selama pengguna mengetuk/mengetik/menggulir). Layar QR presensi
memakai `useLayarTetapAktif` agar tidak berakhir saat tampil di proyektor.

## Basis data: migrasi dan seed

```bash
npm run db:generate   # buat migrasi baru dari lib/db/schema/*.ts (offline)
npm run db:migrate    # terapkan lib/db/migrations ke DATABASE_URL
npm run db:seed       # data bawaan (idempoten)
```

- `0000_init.sql` — 47 tabel, enum Postgres untuk seluruh status, CHECK
  (`transaksi.nominal > 0`, `skor BETWEEN 0 AND 100`, `nilai_kualitas BETWEEN 1 AND 5`, dll.),
  UNIQUE (`presensi(rapat_id, anggota_id)`, `iuran(anggota_id, bulan)`, dll.).
- `0001_rls_audit.sql` (khusus Supabase) — FK `app_user → auth.users`, trigger pembuatan
  `app_user` otomatis, fungsi bantu RLS, RLS aktif di semua tabel dengan kebijakan per matriks
  RBAC, trigger yang menolak UPDATE/DELETE/TRUNCATE pada `audit_log`, dan bucket Storage privat
  (`bukti`, `dokumen`, `desain`) + `publik`.
- Seed: 4 Buku_Kas, Periode aktif, Bidang bawaan (BPH, Huminfo, PPM, Diklat, Rumah Tangga),
  bobot keaktifan 50/25/15/10, Ambang_Tidak_Aktif 40, Jendela_Penilaian 90 hari, format nomor surat.
  Dengan `SEED_DEMO_USERS=true`, akun demo pada tabel di atas dibuat di Supabase Auth.

**Model keamanan.** Server Next.js mengakses DB lewat `DATABASE_URL` (peran pemilik tabel,
melewati RLS); otorisasi utama adalah `lib/authz` (`authorize()` sebelum setiap aksi tulis).
RLS adalah lapisan kedua untuk akses langsung via Supabase API (peramban, Realtime).

## Struktur autentikasi & otorisasi

| Berkas | Isi |
|---|---|
| `middleware.ts` | Runtime Node.js. Sesi idle > 30 menit → diakhiri (hanya perangkat itu); `/api/sesi/aktif` = detak PenjagaSesi (POST memperpanjang sesi yang masih sah, DELETE mengakhiri); portal tanpa sesi → `/login?next=`; Peran tak diizinkan → 403 (`/akses-ditolak`) + Log_Audit; `/login` saat sudah masuk → portal Peran utama. |
| `lib/authz/roles.ts`, `permissions.ts`, `can.ts`, `portals.ts` | Murni: 10 Peran, matriks kapabilitas ber-scope (bidang/kegiatan/huminfo/self), `can()`, `guard()`, `portalsFor()`, `postLoginPath()`. |
| `lib/authz/session.ts` | `getSessionUser()` — Peran dibaca dari `peran_assignment` di setiap request. |
| `lib/authz/guard.ts` | `authorize()` — tolak + catat Log_Audit + `ForbiddenError`. |
| `lib/audit/index.ts` | `writeAudit()` (opsi `tx` agar atomik), `writeAccessDenied()`. |
| `lib/auth/*` | Logika penguncian (murni), token bertanda tangan, Server Actions login/keluar/reset. |
| `lib/supabase/*` | Klien server/browser/admin/middleware, `storage.ts` (validasi magic bytes + ukuran, URL bertanda tangan). |

## Perintah lain

| Skrip | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan (Turbopack), http://localhost:3000 |
| `npm run build` / `npm start` | Build dan jalankan produksi; build aman tanpa variabel lingkungan |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Vitest: unit, property-based (fast-check), dan integrasi mode demo |
| `npm run test:e2e` | Playwright pada 360 px dan 1440 px (butuh server berjalan, lihat di bawah) |
| `npm run db:generate` / `db:migrate` / `db:seed` | Drizzle: buat migrasi, terapkan, isi data bawaan |

```bash
# E2E: jalankan server produksi mode demo, lalu uji terhadapnya
npm run build
ALLOW_DEMO_MODE=true npx next start -p 3300          # PowerShell: $env:ALLOW_DEMO_MODE='true'; npx next start -p 3300
PLAYWRIGHT_BASE_URL=http://localhost:3300 npx playwright test
```

Beberapa suite mengubah data demo di memori (mis. rapat-presensi, request-desain). Mulai ulang server
di antara suite bila ingin keadaan awal yang bersih.

### Audit aksesibilitas, responsif, dan kinerja

```bash
npx tsx scripts/a11y-sweep.ts "--widths=360,1440"                # axe-core (WCAG 2.2 AA) atas seluruh halaman tiap akun demo
npx tsx scripts/a11y-sweep.ts "--widths=360,768,1280,1920" --noaxe   # hanya cek gulir horizontal
npx tsx scripts/lighthouse-portal.ts anggota@demo.racana-ipb.id /anggota mobile   # Lighthouse untuk halaman bersesi
npx @lhci/cli autorun                                             # Lighthouse CI (lighthouserc.json): anggaran LCP 2,5 detik
```

Hasil sapuan ditulis ke `.verif/` (tidak di-commit). `tests/e2e/a11y-responsif.spec.ts` adalah versi ringkasnya
untuk CI.

## Deploy ke Vercel

1. Impor repositori di Vercel, **Root Directory** = `web-pramuka-ipb`, Framework = Next.js.
2. Isi variabel lingkungan (tabel di atas) di Project Settings, wajib sebelum build karena
   `NEXT_PUBLIC_*` diinline saat build: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_SITE_URL`,
   `BREVO_API_KEY`, `RESEND_API_KEY`, `PRESENSI_HMAC_SECRET`, `CRON_SECRET`. **Jangan** set `ALLOW_DEMO_MODE`.
3. Jalankan `npm run db:migrate` dan `npm run db:seed` terhadap basis data produksi dari mesin lokal
   (atau CI) sebelum deploy pertama.
4. Cron harian (`vercel.json`, 23:00 UTC = 06:00 WIB) memanggil `/api/cron/harian` dengan header
   `Authorization: Bearer <CRON_SECRET>`: rekalkulasi keaktifan, pengingat, dan pemrosesan outbox email.
5. Daftarkan domain produksi sebagai Site URL dan Redirect URL `<SITE_URL>/auth/konfirmasi` di Supabase.

## Keterbatasan yang diketahui

- **Mode `db` (Drizzle + Supabase) belum diuji terhadap Postgres sungguhan.** Seluruh unit, property, integrasi,
  dan E2E berjalan pada mode demo (repositori memori). Implementasi Drizzle dan migrasi SQL sudah lolos
  typecheck dan dihasilkan oleh `drizzle-kit`, tetapi kebijakan RLS, trigger audit, dan transaksi belum
  dijalankan end-to-end. Uji di proyek Supabase staging sebelum dipakai nyata.
- Mode demo menyimpan data, status penguncian login, dan Log_Audit di memori proses: hilang saat server
  dimulai ulang dan tidak dibagi antar instance (tidak cocok untuk serverless multi-instance).
- Pengiriman email aplikasi memakai Brevo (utama) dan Resend (cadangan); tanpa kedua kunci email ditandai "Tidak dikirim: email belum diatur"
  dan terlihat di Status Sistem (mode demo tidak mengirim).
- Fitur kemudahan pengelolaan (editor berita, Pengaturan Situs, akun & undangan, Ganti Kepengurusan, Status Sistem,
  Cadangan Data) diuji di mode demo. Jalur Supabase-nya (undangan, tautan `/auth/konfirmasi`, unggah foto ke
  Storage, `/pasang`, pemakaian Storage) baru lolos typecheck dan perlu diuji di proyek Supabase staging.
- Pembacaan kode QR memakai kamera peramban; peramban tanpa dukungan kamera memakai input kode 6 karakter.
- Audit aksesibilitas otomatis (axe-core) tidak menggantikan uji manual dengan pembaca layar.
- Di bawah beban paralel, React kadang memulai hidrasi sebelum parser HTML selesai (galat palsu #418 "HTML" diikuti
  "reading 'parentNode'", [react/react#37321](https://github.com/react/react/issues/37321)). Halaman pulih dengan render
  klien. E2E menyaring pola persis ini (`tests/e2e/galat.ts`); `scripts/cari-hidrasi.ts` (serial) dipakai untuk
  memastikan tidak ada ketidakcocokan hidrasi sungguhan.
- Lighthouse mobile (simulasi 4G + CPU 4x) di mesin pengembangan: Performa 0,68–0,89, LCP 2,5–3,6 detik (beranda dan
  `/anggota`), belum konsisten di bawah anggaran 2,5 detik; desktop 0,99 dengan LCP < 1 detik. Ukur ulang di Vercel.

## Pola data demo (lapisan service)

Halaman dan Server Action tidak pernah memanggil Drizzle langsung. Semuanya lewat `lib/services/*`:

- `lib/services/mode.ts` memilih sumber data. Mode `db` (Drizzle) aktif bila Supabase aktif **dan**
  `DATABASE_URL` terisi. Selain itu mode `demo`: repositori memori di `lib/services/demo/store.ts`,
  diisi data contoh realistis dari `lib/services/demo/seed/*` dan bertahan selama proses server hidup.
- Setiap modul punya `repo.ts` (akses data, satu implementasi demo dan satu Drizzle) serta `index.ts`
  (aturan bisnis). Menambah modul baru: tambahkan seed demo, repositori, lalu service.
- Setiap aksi tulis mengikuti urutan `authorize()` (penolakan dicatat) → `parseInput()` (Zod) →
  aturan bisnis → `withTransaction()` berisi perubahan + `writeAudit` + notifikasi.
  Server Action dibungkus `runAction()` yang memetakan galat menjadi pesan Bahasa Indonesia.
- Notifikasi (`lib/notif`) menyimpan pesan in-app dan antrean email (outbox) dengan percobaan ulang;
  job cron (`app/api/cron/[job]`, dijadwalkan harian 23:00 UTC di `vercel.json`) memproses outbox.
  Set `CRON_SECRET` di produksi; tanpa itu rute cron hanya terbuka pada mode demo.
