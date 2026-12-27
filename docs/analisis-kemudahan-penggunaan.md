# Analisis Kemudahan Penggunaan dan Pemeliharaan untuk Pengurus Non-IT

Aplikasi: `web-pramuka-ipb` (Next.js 15, Supabase/Drizzle). Situs langsung: https://pramuka-ipb.vercel.app (mode demo).
Tanggal analisis: 27 Desember 2026. Sifat: analisis baca-saja; kode aplikasi tidak diubah.

## Ringkasan temuan utama

1. **Situs langsung berjalan dalam mode demo dan terbuka untuk siapa saja.** Halaman `/login` menampilkan 12 akun demo, termasuk Admin Sistem, beserta kata sandinya. Siapa pun dapat menerbitkan berita ke Beranda, membuka/menutup pendaftaran, dan membaca data pendaftar. Formulir `/daftar` saat ini terbuka dan boleh diindeks Google (`app/robots.ts`, `lib/seo.ts:9`), sehingga mahasiswa sungguhan bisa mengirim NIM, nomor HP, dan email ke sistem yang datanya bisa dibaca orang lain dan hilang saat server dimulai ulang.
2. **Unggah foto dari ponsel gagal di Vercel.** Batas badan permintaan Vercel 4,5 MB, sedangkan formulir menjanjikan "maksimal 25 MB per gambar" (`components/desain/KontenCms.tsx:62`, `next.config.ts:7`). Diuji di situs langsung: satu foto 6 MB menghasilkan respons 413 dan halaman "Galat 500 Terjadi kesalahan"; teks berita yang sudah diketik hilang. Tidak ada kompresi atau pengecilan gambar.
3. **Paragraf berita yang ditulis lewat CMS menyatu menjadi satu paragraf.** Formulir peramban mengirim baris baru sebagai `\r\n`, sedangkan pemecah paragraf hanya mengenali `\n\n` (`components/publik/bagian.tsx:93-95`). Terbukti saat uji: berita 4 paragraf tampil sebagai 1 paragraf; berita bawaan (seed) tetap benar karena ditulis langsung di kode.
4. **Berita hanya menampilkan gambar pertama.** Formulir mengizinkan beberapa gambar, tetapi halaman berita hanya memakai `mediaPaths[0]` (`lib/services/desain/konten.ts:188`). Terbukti saat uji: 2 gambar diunggah, 1 tampil.
5. **Banyak isi halaman publik masih tertulis di kode**, termasuk alamat sekretariat (6 tempat), sejarah, visi-misi, makna lambang, dan tiga kotak "Contoh isi" yang menjanjikan "pengelolaan konten" yang belum ada.
6. **Tidak ada cara membuat Admin pertama tanpa developer.** Seed produksi tidak membuat akun Admin (`lib/db/seed.ts:150-160`), dan pendaftaran mandiri Supabase dimatikan. Langkah membuat Admin pertama tidak tertulis di README.
7. **Anggota lama tidak bisa diberi akun yang tertaut ke buku induk.** Hanya alur "Lantik Tamu Racana" yang menautkan akun ke data Anggota (`lib/services/anggota/pendaftaran.ts:137-188`). Anggota hasil impor CSV atau input manual (`userId: null`) tidak punya tombol "buat akun". "Tambah pengguna" di Admin membuat akun tanpa data Anggota.
8. **Pengingat dan email berjalan sekali sehari.** Antrean notifikasi hanya diproses cron harian 06.00 WIB (`vercel.json:6`, `lib/cron/jobs.ts:41-60`); paket Hobby Vercel tidak mengizinkan cron lebih sering. Janji "pengingat 1 jam sebelum rapat" di formulir rapat tidak bisa terpenuhi.
9. **Beberapa kegagalan terjadi diam-diam**: tanpa `RESEND_API_KEY` email ditandai "terkirim" padahal tidak dikirim (`lib/notif/email.ts:27-30`); tanpa `CRON_SECRET` semua job harian berhenti; berkas yang dihapus tetap memenuhi Storage (`removeFile` tidak pernah dipanggil, `lib/supabase/storage.ts:68`); paket Free Supabase tidak punya cadangan otomatis.
10. **Pengurus selain Ketua langsung disambut halaman "Halaman ini sedang disiapkan"** setelah login (`app/pengurus/page.tsx:30`), sehingga aplikasi terlihat belum selesai. Admin Sistem juga tidak bisa membuka/menutup pendaftaran karena tombolnya ada di halaman yang menolak Admin.

## Metode

- Membaca kode: `lib/navigation.ts`, `lib/services/konten` dan `lib/services/desain/konten.ts`, `app/pengurus/huminfo/**`, `app/(publik)/**`, `app/pengurus/admin/**`, `components/admin/*`, `lib/services/organisasi/*`, `lib/env.ts`, `lib/notif/*`, `lib/cron/jobs.ts`, `lib/db/seed.ts`, `README.md`, dan spesifikasi `.kiro/specs/web-pramuka-ipb/requirements.md`.
- Menjalankan build produksi lokal `npx next start -p 3311` dengan `ALLOW_DEMO_MODE=true` (sudah dihentikan), lalu menelusuri alur dengan Playwright headless di lebar 390 px (ponsel) dan 1366 px (laptop). Skrip: `.verif/usability/jelajah.mjs`; tangkapan layar: `.verif/usability/shots/` (folder `.verif/` tidak di-commit).
- Satu uji di situs langsung: draf berita (tidak diterbitkan) dengan satu berkas JPEG 6 MB (`.verif/usability/uji-413.mjs`). Permintaan ditolak Vercel sebelum sampai ke aplikasi, jadi tidak ada data yang tersimpan.
- Memeriksa batas layanan dari dokumentasi resmi: Vercel Functions (badan permintaan 4,5 MB), Vercel Cron (Hobby: sekali sehari, presisi dalam jam yang dijadwalkan), Supabase (Free: dijeda setelah 1 minggu tidak aktif, tanpa cadangan otomatis, 1 GB Storage, 5 GB egress, SMTP bawaan hanya ke anggota tim dan 2 email/jam), Resend (Free: 100 email/hari, 3.000/bulan).

Keterangan tingkat bukti: **[diuji]** = diamati langsung saat penelusuran; **[kode]** = disimpulkan dari membaca kode, belum dijalankan pada mode `db` sungguhan.

---

## 1. Inventaris hal yang masih membutuhkan developer

### 1.1 Teks dan data di halaman publik

| Isi | Lokasi kode | Catatan |
|---|---|---|
| Judul dan paragraf hero Beranda | `app/(publik)/page.tsx:41`, `:44` | Teks tetap. |
| Tiga jenjang (Tamu Racana, Calon Pandega, Pandega) beserta lama masa | `app/(publik)/page.tsx:21-25` | Konstanta `JENJANG`. |
| Nomor Gugusdepan "Kabupaten Bogor 30.091–30.092" | `app/(publik)/page.tsx:57`, `app/(publik)/kontak/page.tsx:75`, `components/patterns/PublicFooter.tsx:29`, `app/(publik)/tentang/page.tsx:8`, `:37` | Tersebar di 5 tempat. |
| Alamat sekretariat "Jalan Pinus No. 8, Dramaga" | `app/(publik)/page.tsx:61`, `app/(publik)/kontak/page.tsx:13`, `:71-73`, `components/patterns/PublicFooter.tsx:31`, `app/(publik)/daftar/page.tsx:46`, `lib/seo.ts:69` | Tersebar di 6 tempat; pindah sekretariat berarti 6 suntingan kode. |
| Teks ajakan bergabung (dibuka/ditutup) | `app/(publik)/page.tsx` bagian "Ajakan bergabung" (baris 129-150) | Hanya status buka/tutup yang dinamis. |
| Tentang Kami: dua racana dan arti nama | `app/(publik)/tentang/page.tsx:12-23`, diulang di `app/(publik)/tentang/lambang-adat/page.tsx:95`, `:99` | Duplikat. |
| Sejarah (3 tonggak) dan kotak "Contoh isi" | `app/(publik)/tentang/sejarah/page.tsx:12-16`, `:40-42` | Kotak menjanjikan "pengelolaan konten" yang belum ada. Pada lebar 390 px, teks "2025/2026" menimpa isi di sebelahnya (`:29`, kolom 6,5rem) **[diuji]**. |
| Visi, 4 butir misi, kotak "Contoh isi" | `app/(publik)/tentang/visi-misi/page.tsx:12-17`, `:28-30`, `:50` | Misi ditandai "disusun sebagai contoh". |
| Unsur logo, 9 warna lambang, paragraf Adat, kotak "Contoh isi" | `app/(publik)/tentang/lambang-adat/page.tsx:13-31`, `:57`, `:69` | Filosofi resmi belum ada. |
| Struktur organisasi | `app/(publik)/tentang/struktur/page.tsx` | Dinamis dari data Peran (baik). Kalimat "Dewan Kehormatan Pandega diketuai Pemangku Adat" tetap (`:57`). |
| Kontak: email dan 4 media sosial | `lib/services/publik/index.ts` (infoKontak) | **Sudah bisa diatur Admin** di Admin Sistem > Media Sosial. Belum ada kolom WhatsApp, telepon, alamat, jam buka, atau peta. |
| Langkah pendaftaran | `app/(publik)/daftar/page.tsx:16` | Konstanta `LANGKAH`. |
| Footer dan hak cipta | `components/patterns/PublicFooter.tsx:28-31`, `:81` | Teks tetap. |
| Menu publik | `lib/navigation.ts:480-503` | Menambah halaman (mis. "Prestasi", "Alumni") butuh developer. |

### 1.2 Daftar pilihan yang berupa konstanta kode

| Daftar | Lokasi | Bisa diubah lewat aplikasi? | Mengubahnya butuh |
|---|---|---|---|
| Bidang bawaan (BPH, Huminfo, PPM, Diklat, Rumah Tangga) | `lib/db/seed.ts:27-33`, `lib/services/demo/seed/organisasi.ts:30` | Ya, Admin > Bidang (tambah/ubah nama). Tidak bisa hapus. | Kode bidang `huminfo` wajib persis; bila salah ketik, hak Kepala Bidang Huminfo atas CMS hilang tanpa peringatan (`lib/authz/can.ts:22-23`). |
| Jenis rapat (11 jenis) dan aturan kuorum/peserta | `lib/domain/rapat-jenis.ts:2-14`, `:32`, `:44-56`; enum DB `lib/db/schema/enums.ts:16` | Tidak | Kode + migrasi DB (enum Postgres). |
| Kategori transaksi (5 pemasukan, 10 pengeluaran) | `lib/validation/keuangan.ts:40-52` | Tidak | Kode saja (kolom DB teks bebas). |
| Nama buku kas (4) | `lib/services/keuangan/types.ts:5`, enum `lib/db/schema/enums.ts:43` | Tidak | Kode + migrasi. |
| Nominal iuran | `lib/services/keuangan/repo.ts:51` (bawaan Rp10.000) | **Ya**, Bendahara di Keuangan > Iuran (`app/pengurus/keuangan/iuran/page.tsx:36`) | – |
| Jenis dokumen (10) dan tingkat akses (4) | `lib/domain/dokumen.ts:8`, `:24`; enum `lib/db/schema/enums.ts:77` | Tidak | Kode + migrasi. |
| Jenis materi desain (7) | `lib/validation/desain.ts:12-24`; enum `lib/db/schema/enums.ts:59` | Tidak | Kode + migrasi. |
| Butir SKU dan SKK | `lib/domain/jenjang.ts:45`, `:61` | Tidak | Kode. Butir SKU mengikuti aturan Kwarnas dan bisa berubah. |
| Daftar fakultas (formulir daftar) | `lib/validation/fakultas.ts:2` | Tidak | Kode. |
| Format nomor surat | `lib/services/organisasi/types.ts:64` | **Ya**, Admin > Format Nomor Surat, dengan pratinjau langsung (baik) | – |
| Bobot keaktifan, ambang, jendela | `lib/services/organisasi/types.ts:62-65` | **Ya**, Admin > Ambang & Bobot, dengan total langsung | Nilai bawaan tidak konsisten: `lib/domain/keaktifan.ts:14` 40/30/15/15, sedangkan seed dan README 50/25/15/10. |
| Batas terlambat presensi 15 menit, tanggal batas rapat bulanan 20, 3 hari kerja "mendesak", maks 12 gambar per konten | `lib/domain/presensi.ts:15`, `lib/domain/rapat.ts:79`, `lib/domain/request-desain.ts:123`, `lib/services/desain/konten.ts:22` | Tidak | Kode. |
| Peran yang bertahan saat ganti periode | `lib/services/organisasi/types.ts:59` | Tidak | Kode. |

### 1.3 Templat email

| Email | Lokasi | Catatan |
|---|---|---|
| Notifikasi umum (undangan rapat, tugas, dll.) | `lib/notif/email.ts:69-78` (`susunEmail`) | Satu templat teks sederhana; judul dan isi tersebar di setiap service (mis. `lib/services/rapat/index.ts:271`). |
| Email langsung ke pendaftar | `lib/notif/email.ts:49-66`, isi di `lib/services/anggota/pendaftaran.ts:182-184` | Tetap di kode. |
| Alamat pengirim | `lib/notif/email.ts:21`: `EMAIL_FROM` atau bawaan `notifikasi@racana-ipb.id` | `EMAIL_FROM` **tidak tercantum** di README maupun `.env.example`. Domain bawaan harus diverifikasi di Resend; bila tidak, email gagal. |
| Undangan akun dan reset sandi | Dasbor Supabase > Authentication > Email Templates | Bawaan Supabase berbahasa Inggris. README hanya menjelaskan templat Reset Password, bukan Invite. |

### 1.4 Gambar, logo, ikon

- Logo dan lambang: `public/brand/logo-pramuka-ipb.png`, `public/brand/lambang-pramuka-ipb.png`, dipakai di `components/publik/bagian.tsx:74-90` dan `lib/seo.ts:6`. Mengganti logo berarti mengganti berkas di repositori lalu deploy ulang.
- Ikon tab: `app/icon.png` (256×256). Tidak ada `apple-icon`, tidak ada `favicon.ico`.
- Warna tema: `lib/design/tokens.ts`, `app/layout.tsx:30`.
- Tidak ada gambar hero, foto kegiatan bawaan, atau gambar Open Graph khusus selain logo.

### 1.5 Teks SEO

- Judul dan deskripsi situs: `app/layout.tsx:19-27`.
- Nama situs dan logo OG: `lib/seo.ts:5-6`; daftar halaman sitemap: `lib/seo.ts:9-20`; data JSON-LD organisasi (alamat, deskripsi): `lib/seo.ts:59-72`.
- Deskripsi meta per halaman di setiap `page.tsx` (`buatMetadata({...})`, mis. `app/(publik)/page.tsx:13-19`).
- Berita: deskripsi diambil otomatis dari 180 karakter awal isi (baik); tidak ada kolom ringkasan atau deskripsi SEO yang bisa diisi Huminfo.

---

## 2. CMS berita dan galeri

Lokasi: Portal Pengurus > Huminfo > Konten Publik (`app/pengurus/huminfo/konten/page.tsx`, `components/desain/KontenCms.tsx`, `lib/services/desain/konten.ts`). Yang boleh mengelola: Staf Huminfo dan Kepala Bidang Huminfo (`lib/authz/permissions.ts:80`). Admin Sistem tidak bisa.

| Aspek | Keadaan sekarang | Bukti |
|---|---|---|
| Cara menulis isi | Kotak teks polos 7 baris di dalam dialog, maks 10.000 karakter. Tidak ada huruf tebal, subjudul, daftar, tautan, atau gambar di tengah tulisan. Teks seperti `**tebal**` dan `## Subjudul` tampil apa adanya. | `KontenCms.tsx:60`; **[diuji]** `shots/06-berita-publik-mobile.png` |
| Paragraf | Rusak: semua paragraf menyatu karena `\r\n` tidak dikenali. | `components/publik/bagian.tsx:93-95`; **[diuji]** 1 elemen `<p>` untuk 4 paragraf |
| Gambar | Hanya JPG/PNG (`konten.ts:69`), tidak ada HEIC/WebP. Tidak ada pengecilan atau kompresi; berkas asli disimpan dan disajikan dengan `unoptimized` (`KontenCms.tsx:73`, `app/(publik)/kegiatan/[slug]/page.tsx`, `components/publik/kartu.tsx:103-111`). Batas tertulis 25 MB per gambar, tetapi di Vercel total satu kiriman maksimal 4,5 MB. Tidak ada pemeriksaan ukuran di peramban, tidak ada pratinjau gambar terpilih, tidak ada progres unggah. | **[diuji]** 413 di situs langsung, `shots/50-live-unggah-6mb.png` |
| Gambar di berita | Hanya gambar pertama yang tampil, dipotong rasio 16:10 tanpa bisa memilih titik fokus (logo uji terpotong). | `konten.ts:188`; **[diuji]** `shots/06-berita-publik-mobile.png` |
| Galeri | Banyak foto per album (maks 12), tampil sebagai kisi. Teks alternatif = judul album + nama berkas (mis. `IMG_20261226_1234.jpg`). Tidak ada keterangan per foto, urutan, pilih sampul, atau tampilan foto besar. | `components/publik/kartu.tsx:85-119` |
| Slug | Dibuat otomatis dari judul; kolom "Slug (alamat URL)" tetap terlihat dan bisa diubah. Mengubah slug berita yang sudah terbit mematahkan tautan yang sudah dibagikan di media sosial, tanpa peringatan dan tanpa pengalihan. | `KontenCms.tsx:59`, `lib/validation/desain.ts:74-97` |
| Ubah, hapus, tarik | Ada tombol Ubah, Terbitkan/Tarik, Hapus (dengan konfirmasi "dihapus permanen"). Hapus gambar satu per satu lewat tombol × kecil berisi nama berkas. Berkas di Storage tidak ikut dihapus. | `KontenCms.tsx:97-160`, `konten.ts:128-155` |
| Pratinjau | Tidak ada tombol "Lihat seperti di situs". Draf hanya bisa dilihat sebagai baris daftar. | – |
| Penjadwalan | Tidak ada. Tanggal terbit = saat pertama kali dicentang terbit dan tidak bisa diubah, jadi berita kegiatan minggu lalu tampil bertanggal hari ini. | `konten.ts:95` |
| Kategori, penulis, tautan ke Kegiatan | Tidak ada. Halaman `/kegiatan` publik hanya berisi berita, tanpa agenda kegiatan; semua berita di satu halaman tanpa paginasi. | `app/(publik)/kegiatan/page.tsx` |
| Kecepatan tampil | Segera: aksi memanggil `revalidatePath` untuk `/`, `/kegiatan`, `/galeri` (`lib/actions/desain.ts:16-21`). Halaman detail `/kegiatan/[slug]` tidak ikut disegarkan, jadi suntingan berita lama baru terlihat hingga 60 detik kemudian. | kode |
| Dari ponsel | Dialog bisa dipakai di lebar 390 px (`shots/04-cms-dialog-terisi-mobile.png`), tetapi isi berita hanya 7 baris di dalam area gulir 60% tinggi layar. Input berkas tidak memakai `capture`, jadi tetap bisa memilih kamera atau galeri. Foto kamera ponsel umumnya 2-8 MB, jadi satu atau dua foto sudah melewati 4,5 MB. Perilaku foto HEIC di iPhone perlu diuji pada perangkat. | **[diuji]** + kode |
| Data di mode demo | Konten dan gambar disimpan di memori proses (`lib/services/demo/store.ts`, `lib/services/desain/berkas.ts:20`). Di Vercel, setiap instans serverless punya salinan sendiri dan salinan hilang saat instans dimatikan, jadi berita yang diterbitkan bisa muncul di satu kunjungan dan hilang di kunjungan berikutnya. | kode + README "Keterbatasan" |
| Gambar di mode db | Disimpan di bucket privat `desain`; setiap tampilan gambar memanggil fungsi `/api/konten/media/[id]/[n]` yang membuat URL bertanda tangan 5 menit (`lib/supabase/storage.ts:60-63`) lalu mengalihkan. URL berganti setiap kali, sehingga peramban dan CDN tidak bisa menyimpan cache. Contoh perkiraan: album 12 foto × 4 MB = 48 MB per kunjungan; kuota egress Free 5 GB habis setelah sekitar 100 kunjungan galeri per bulan. | kode **[kode]** |

---

## 3. Alur Admin Sistem

Tangkapan layar: `shots/10-…` sampai `shots/19-…`.

### 3.1 Halaman pertama setelah login

Semua pengurus selain Ketua DR (Admin, Sekretaris, Bendahara, Huminfo, Pemangku Adat, Kepala Bidang) diarahkan ke `/pengurus` yang berjudul "Dasbor Ketua" dan berisi "Halaman ini sedang disiapkan. Fitur Dasbor Ketua sedang dibangun…" dengan satu tombol "Ke beranda publik" (`app/pengurus/page.tsx:30`). **[diuji]** `shots/01-huminfo-landing-mobile.png`, `shots/10-admin-landing.png`. Bagi orang awam ini terlihat seperti aplikasi rusak, dan tombolnya mengeluarkan mereka dari portal.

### 3.2 Menambah pengguna dan memberi Peran

Langkah untuk satu pengurus baru (mis. Bendahara periode baru):

1. Menu Admin Sistem > Pengguna & Peran.
2. Klik "Tambah pengguna", isi nama lengkap dan email, klik "Buat akun".
3. Cari nama di tabel (tabel menampilkan semua akun sekaligus tanpa paginasi).
4. Klik "Beri Peran", pilih "Bendahara", klik "Beri Peran".
5. Ulangi langkah 4 untuk Peran "Anggota" (akun baru tidak otomatis punya Peran Anggota).
6. Untuk Kepala Bidang: pilih juga bidangnya, lalu buka Admin > Bidang dan pilih kepala bidang lagi di sana (dua data terpisah, lihat 3.4).

Sekitar 10-14 klik per orang, dan satu kepengurusan berisi 15-25 orang. Hasil akhirnya pun belum lengkap:

- Akun yang dibuat lewat "Tambah pengguna" **tidak tertaut ke buku induk Anggota**. Fitur Anggota (presensi, iuran, keaktifan) bergantung pada data Anggota yang tertaut. Tidak ada tombol untuk menautkan akun ke data Anggota yang sudah ada (`lib/services/anggota/index.ts:261`, `:496` membuat Anggota dengan `userId: null`). **[kode]**
- Di mode db, nama yang diketik Admin tidak disimpan di tabel aplikasi; nama diambil dari data Anggota, dan bila tidak ada, sistem memakai bagian depan email (`lib/services/organisasi/repo.ts:160`). Akibatnya halaman Struktur publik bisa menampilkan "pembina.gudep" sebagai nama Pembina. **[kode]**
- Daftar Peran sudah memakai label manusiawi ("Ketua Dewan Racana", bukan `Ketua_DR`) (`shots/13-admin-beri-peran-opsi.png`), tetapi tidak ada penjelasan apa yang bisa dilakukan tiap Peran.

### 3.3 Reset kata sandi

Tidak ada tombol "kirim tautan reset" atau "kirim ulang undangan" untuk Admin; Admin hanya bisa Nonaktifkan/Aktifkan (`components/admin/PenggunaActions.tsx:107-125`). Pengguna harus memakai "Lupa sandi" sendiri. Pesan di `lib/actions/pendaftaran.ts:29` menyuruh "Kirim ulang dari Admin Sistem", padahal fitur itu tidak ada.

Risiko di mode db **[kode]**:
- Undangan akun memakai `inviteUserByEmail` dengan tujuan `/auth/konfirmasi` (`lib/services/organisasi/index.ts:123-127`), tetapi rute itu hanya menerima `token_hash` bertipe `recovery` atau `code` (`app/auth/konfirmasi/route.ts:24-28`). Tautan undangan bawaan Supabase tidak membawa keduanya, sehingga pengguna yang diundang kemungkinan besar mendarat di `/lupa-sandi?galat=tautan`. Perlu diuji di proyek Supabase staging.
- Tanpa SMTP kustom, Supabase hanya mengirim email ke anggota tim proyek Supabase dan maksimal 2 email per jam. Undangan ke anggota racana akan gagal dengan pesan Inggris "Email address not authorized" yang diteruskan apa adanya ("Undangan gagal dikirim: …", `lib/services/organisasi/index.ts:127`, `lib/services/anggota/pendaftaran.ts:156`).

### 3.4 Serah terima periode kepengurusan

Admin > Periode > "Buat Periode baru" (`components/admin/PeriodeBidangForms.tsx:10-49`, `lib/services/organisasi/index.ts:203-236`). Dialognya menjelaskan akibatnya dengan jelas (`shots/14-admin-buat-periode.png`), tetapi:

- Periode baru **langsung aktif saat tombol ditekan**, meskipun tanggal mulai di masa depan (`index.ts:216`). Semua Peran kepengurusan diakhiri hari itu juga (`:218`). Tidak ada mode "siapkan dulu, aktifkan pada tanggal mulai" dan tidak ada tombol batal.
- Setelah itu, struktur publik langsung kosong ("Kepala bidang belum ditetapkan") sampai Admin memberi Peran satu per satu kepada seluruh pengurus baru (langkah 3.2 diulang 15-25 kali).
- Bidang disalin tanpa kepala (`:217`). Kepala bidang di halaman Bidang (`bidang.kepala_anggota_id`) dan Peran Kepala Bidang adalah dua data terpisah; halaman Struktur publik hanya membaca Peran (`lib/services/publik/index.ts:49`), dan dialog Ubah Bidang sendiri menyatakan "Hak akses Kepala Bidang tetap diberikan lewat Pengguna & Peran" (`PeriodeBidangForms.tsx:87`).
- Peran Admin Sistem bertahan lintas periode (`lib/services/organisasi/types.ts:59`). Admin lama tetap punya akses penuh sampai dicabut manual, dan Admin tidak bisa mencabut Peran Admin miliknya sendiri.

### 3.5 Membuka dan menutup pendaftaran

Tombol "Buka/Tutup pendaftaran" hanya ada di Anggota > Pendaftar (`components/anggota/PendaftarPanel.tsx:41-63`). Halaman itu memanggil `authorize(user, "anggota.baca")` (`lib/services/anggota/pendaftaran.ts:113`) yang tidak dimiliki Admin, sehingga Admin melihat "Anda tidak memiliki akses … Hubungi Admin Sistem" **[diuji]** `shots/18-admin-pendaftar-toggle.png`, meskipun kodenya bermaksud mengizinkan Admin (`:119`). Bagi Sekretaris: 3 klik, tanpa jadwal buka/tutup otomatis dan tanpa kuota.

### 3.6 Istilah teknis yang terlihat pengguna

- "Slug (alamat URL)" di CMS (`KontenCms.tsx:59`).
- "Kode … dipakai sistem (mis. huminfo untuk scope Request Desain)" saat menambah Bidang (`PeriodeBidangForms.tsx:69`).
- "Jendela penilaian (hari)", "Ambang tidak aktif", token `{URUT:3}` dan `{BULAN_ROMAWI}` (ada tombol sisip dan pratinjau, jadi masih bisa dipahami).
- Pesan galat Supabase berbahasa Inggris yang diteruskan apa adanya (lihat 3.3).
- Halaman galat meminta "kode referensi", tetapi untuk galat di peramban (mis. unggahan 413) kode tidak ditampilkan (`components/patterns/SegmentError.tsx:29-30`), dan orang awam tidak bisa memakai kode itu tanpa akses log Vercel.
- Menu samping menampilkan menu yang tidak bisa dibuka Peran tersebut (mis. Admin melihat menu Anggota, Rapat, Kinerja), karena `roles` di `lib/navigation.ts` hanya petunjuk tampilan.
- Nama Peran berformat `Ketua_DR` hanya muncul di README dan dokumen, bukan di antarmuka.

### 3.7 Sekretaris dan Bendahara

- Formulir rapat (`shots/21-sekretaris-rapat-baru.png`) memberi bantuan kontekstual yang baik: setelah memilih jenis rapat, muncul siapa peserta wajib dan apakah butuh kuorum. Namun teks "Pengingat dikirim 24 jam dan 1 jam sebelum mulai" tidak tercapai karena cron hanya sekali sehari (bagian 5).
- Formulir transaksi Bendahara jelas (`shots/32-bendahara-dialog-transaksi.png`); nominal menerima "Rp 150.000" maupun "150000" (`lib/validation/keuangan.ts:13-20`). Kategori terkunci pada daftar kode.
- Impor CSV anggota tersedia, tetapi hasil impor tidak bisa langsung dibuatkan akun (bagian 3.2).

---

## 4. Bantuan di dalam aplikasi

- **Tidak ada panduan, halaman bantuan, FAQ, tur pengenalan, atau video.** Pencarian kata "panduan", "bantuan", "tutorial" di `app/` dan `components/` hanya menemukan teks bantuan kolom kata sandi.
- Tooltip hanya ada di grafik (`components/charts/*`), tidak di tombol atau istilah.
- Yang sudah baik: keadaan kosong (empty state) dipakai luas (sekitar 150 tempat) dengan kalimat ajakan, deskripsi singkat di bawah judul setiap halaman (`PageHeader`), deskripsi kolom formulir, peringatan sebelum Buat Periode, pratinjau nomor surat, dan total bobot langsung.
- Yang kurang: tidak ada penjelasan Peran, tidak ada "apa yang harus saya lakukan dulu" untuk pengurus baru, dan beranda pengurus berisi pesan "sedang disiapkan".

---

## 5. Pemeliharaan: tugas yang masih butuh developer dan kegagalan diam-diam

| Tugas | Cara sekarang | Bila terlewat atau salah |
|---|---|---|
| Membuat proyek Supabase dan mengisi 10 variabel lingkungan di Vercel | Manual, sesuai README. `NEXT_PUBLIC_*` dan `NEXT_PUBLIC_SITE_URL` ditanam saat build, jadi setiap perubahan butuh deploy ulang. | Tanpa Supabase pada build produksi: login ditolak ("Layanan masuk belum dikonfigurasi"). Dengan `ALLOW_DEMO_MODE=true`: mode demo terbuka (keadaan sekarang). |
| `EMAIL_FROM` | Tidak didokumentasikan (`lib/notif/email.ts:21`). | Pengirim bawaan `notifikasi@racana-ipb.id` ditolak Resend bila domain belum diverifikasi; email berstatus gagal setelah 3 percobaan, hanya tercatat di log server. |
| `RESEND_API_KEY` | Manual. | **Diam-diam**: tanpa kunci, pengirim mengembalikan "berhasil" dan email ditandai terkirim padahal tidak dikirim (`lib/notif/email.ts:27-30`). |
| SMTP kustom untuk Supabase Auth | Tidak disebut di README. | Undangan akun dan reset sandi hanya sampai ke anggota tim Supabase, 2 email/jam. |
| Templat email Invite di Supabase | Tidak disebut di README (hanya Reset Password). | Tautan undangan kemungkinan gagal (bagian 3.3). |
| Migrasi basis data | `npm run db:migrate` dari laptop dengan Node.js dan `DATABASE_URL`. | Setiap pembaruan skema di masa depan butuh orang yang bisa menjalankan terminal. |
| Admin pertama | Tidak ada mekanismenya. Harus membuat pengguna di dasbor Supabase lalu menambah baris `peran_assignment` lewat SQL. | Tidak ada yang bisa masuk sebagai Admin. |
| Cron harian | `vercel.json:6` (23.00 UTC = 06.00 WIB), butuh `CRON_SECRET`. | Tanpa `CRON_SECRET`: rute membalas 503 (`app/api/cron/[job]/route.ts:20-25`), dan tagihan iuran bulanan, rekalkulasi keaktifan, pengingat, serta antrean email **berhenti tanpa pemberitahuan di aplikasi**. Dengan `CRON_SECRET`: tetap hanya sekali sehari (Hobby), maks 100 entri antrean per hari (`lib/notif/index.ts:125`); percobaan ulang yang dirancang 1/5/15 menit (`lib/notif/outbox.ts:10`) praktis menjadi sehari sekali. |
| Cadangan data | Tidak ada. Persyaratan 30.5 (cadangan harian, simpan 30 hari) dianggap dipenuhi "konfigurasi Vercel dan Supabase" (`tasks.md:503`), tetapi paket Free Supabase tidak punya cadangan otomatis dan cadangan basis data tidak mencakup berkas Storage. | Bila data terhapus atau proyek rusak, tidak bisa dipulihkan. Ekspor di aplikasi hanya CSV buku induk, rekap presensi, laporan keuangan (`app/api/export/[kind]/route.ts`). |
| Supabase Free dijeda setelah 1 minggu tidak aktif | Tidak ditangani. | Saat libur semester, login dan halaman dinamis gagal sampai pemilik akun Supabase menekan "Restore" di dasbor. Cron harian yang menyentuh basis data kemungkinan menjaga aktivitas, tetapi tidak dijamin, dan tidak berjalan sama sekali bila `CRON_SECRET` kosong. |
| Kapasitas Storage (1 GB Free) dan egress (5 GB/bulan) | Tidak dipantau. | Foto asli tanpa kompresi, berkas yang dihapus tidak dibuang (`lib/supabase/storage.ts:68` tidak pernah dipanggil), dan gambar publik tidak bisa di-cache (bagian 2). Kuota bisa habis tanpa peringatan; unggahan lalu gagal dengan pesan umum. |
| Domain sendiri (mis. pramuka.ipb.ac.id) | Manual: DNS di Vercel, ubah `NEXT_PUBLIC_SITE_URL` lalu deploy ulang, ubah Site URL dan Redirect URL di Supabase. | Tautan reset sandi dan email tetap menunjuk domain lama. |
| Kepemilikan akun Vercel, Supabase, Resend, GitHub | Tidak didokumentasikan. | Bila akun pribadi mahasiswa pembuat aplikasi, organisasi kehilangan akses saat ia lulus. |
| Pembaruan keamanan (Next.js, dependensi) | Manual oleh developer. | Celah keamanan tidak tertambal. |
| Pemantauan galat | Hanya log Vercel (`console.error`). | Tidak ada yang tahu bila email, cron, atau unggahan gagal. |

---

## 6. Ponsel dan PWA

- **Tidak bisa dipasang sebagai aplikasi (PWA).** `/manifest.webmanifest` dan `/manifest.json` membalas 404, tidak ada service worker, tidak ada `apple-touch-icon`. Yang ada hanya `app/icon.png` 256×256 dan `theme-color` `#6A2D51` **[diuji]** (lokal dan situs langsung). Pengguna masih bisa "Tambahkan ke Layar Utama" sebagai pintasan peramban biasa, tetapi tanpa ikon yang layak di iPhone dan tanpa jendela mandiri.
- Tata letak responsif sudah baik di 390 px untuk halaman yang diuji. Satu cacat: tahun "2025/2026" pada halaman Sejarah menimpa teks di sampingnya (`app/(publik)/tentang/sejarah/page.tsx:29`).
- Presensi QR memakai kamera peramban (README), cocok untuk ponsel.
- CMS dari ponsel: bisa dibuka, tetapi unggahan foto kamera gagal karena batas 4,5 MB (bagian 2).

---

## 7. Risiko serah terima

1. **Mode demo di domain publik** (`lib/env.ts:27`, `ALLOW_DEMO_MODE=true` di Vercel). Daftar akun demo dan kata sandi tampil di `/login`. Rahasia tanda tangan cookie demo tertulis di kode (`lib/env.ts:32`). Siapa pun bisa menerbitkan berita di Beranda atas nama Pramuka IPB, mengubah media sosial, membuka pendaftaran, dan membaca data pribadi pendaftar. Formulir `/daftar` sedang terbuka dan masuk sitemap dengan prioritas 0,9, sehingga data mahasiswa sungguhan bisa masuk ke sistem yang tidak aman dan tidak permanen. Ini juga menyangkut UU Pelindungan Data Pribadi.
2. **Mode db belum pernah diuji pada Postgres sungguhan** (README "Keterbatasan yang diketahui"). Dari pembacaan kode, sudah terlihat beberapa masalah yang baru akan muncul di mode db: tautan undangan (3.3), nama akun (3.2), email "terkirim" palsu (5), dan gambar publik tanpa cache (2). RLS, trigger audit, dan transaksi juga belum dijalankan end-to-end.
3. **Tidak ada Admin pertama dan tidak ada penautan akun ke Anggota**, sehingga peluncuran nyata (impor 100+ anggota lama, beri mereka akun) tidak bisa dilakukan tanpa developer atau SQL manual.
4. **Satu titik kegagalan pada Admin.** Hanya Admin yang bisa mengelola akun; jika Admin lupa sandi dan email gagal terkirim, tidak ada jalan pemulihan selain dasbor Supabase.
5. **Ganti periode tidak bisa dibatalkan** dan langsung mengosongkan struktur publik (3.4).
6. **Konten publik bergantung pada developer** (bagian 1). Kotak "Contoh isi" akan tetap tampil di situs resmi sampai developer mengubah kode.
7. **Biaya dan batas paket gratis** (Vercel Hobby, Supabase Free, Resend Free) belum diperhitungkan. Opsi tanpa koding: Supabase Pro (USD 25/bulan) menghapus jeda dan memberi cadangan harian 7 hari.

---

## 8. Usulan fitur, diurutkan menurut prioritas

Dampak = seberapa besar fitur mengurangi ketergantungan pada developer atau mencegah kegagalan bagi pengguna awam. Usaha: S = kurang dari 1 hari, M = 2-5 hari, L = lebih dari 1 minggu (perkiraan kasar untuk satu developer yang mengenal kode ini).

### P0: perlu selesai sebelum serah terima

| # | Fitur | Untuk | Dampak | Usaha | Alasan / tautan temuan |
|---|---|---|---|---|---|
| 1 | Matikan mode demo di domain utama; pindahkan demo ke URL terpisah dengan `noindex`, pendaftaran tertutup, dan peringatan "data contoh" | Semua | Tinggi | S | Temuan 1, bagian 7.1 |
| 2 | Pemasangan awal tanpa SQL: variabel `ADMIN_EMAIL` di seed atau halaman `/pasang` sekali pakai yang membuat Admin pertama | Pemelihara | Tinggi | S | Temuan 6 |
| 3 | Perbaiki alur undangan (terima `type=invite`), dokumentasikan templat Invite dan SMTP kustom, tambah tombol "Kirim ulang undangan" dan "Kirim tautan atur ulang sandi" di Pengguna & Peran; terjemahkan galat Supabase | Admin | Tinggi | M | Bagian 3.3 |
| 4 | Tautkan Anggota dengan akun: tombol "Buat akun dan undang" di detail Anggota, dan versi massal untuk hasil impor CSV; "Tambah pengguna" membuat atau memilih data Anggota sekaligus | Admin, Sekretaris | Tinggi | M | Temuan 7 |
| 5 | Unggah foto yang ramah ponsel: kecilkan dan kompres di peramban (mis. sisi terpanjang 1600 px, sekitar 300-500 KB), unggah langsung ke Supabase Storage dengan URL unggah bertanda tangan (melewati batas 4,5 MB), terima HEIC/WebP, tampilkan pratinjau dan progres, cek ukuran sebelum kirim, jangan hilangkan teks bila gagal | Huminfo | Tinggi | M | Temuan 2 |
| 6 | Perbaikan cepat CMS: normalisasi `\r\n`, tampilkan semua gambar berita, segarkan juga halaman detail berita | Huminfo, pengunjung | Tinggi | S | Temuan 3 dan 4 |
| 7 | Ganti beranda `/pengurus` untuk Peran selain Ketua dengan "Beranda Pengurus" berisi pintasan sesuai Peran (Huminfo: "Tulis berita", Sekretaris: "Jadwalkan rapat", Bendahara: "Catat transaksi", Admin: daftar periksa) | Semua pengurus | Tinggi | S | Temuan 10 |
| 8 | Pemicu cron dari luar (GitHub Actions atau cron-job.org tiap 10-15 menit ke `/api/cron/tick`) agar pengingat dan email tepat waktu, sekaligus menjaga Supabase tetap aktif | Semua | Tinggi | S | Temuan 8 |
| 9 | Halaman "Status Sistem" untuk Admin: mode (demo/db), email terkonfigurasi atau tidak, kapan cron terakhir berjalan, jumlah email gagal, pemakaian Storage, tombol "Kirim email uji" | Admin, pemelihara | Tinggi | M | Bagian 5 (kegagalan diam-diam); juga perbaiki email "terkirim" palsu |
| 10 | Cadangan yang bisa dipakai orang awam: tombol "Unduh cadangan lengkap" (ZIP berisi CSV/JSON tiap tabel dan berkas) plus cadangan otomatis terjadwal (GitHub Actions `pg_dump` ke Google Drive organisasi) | Admin | Tinggi | M | Bagian 5, Persyaratan 30.5 |
| 11 | Buka/tutup pendaftaran juga dari Admin > Pengaturan; perbaiki izin halaman Pendaftar untuk Admin | Admin | Sedang | S | Bagian 3.5 |

### P1: membuat konfigurasi mandiri

| # | Fitur | Untuk | Dampak | Usaha | Alasan |
|---|---|---|---|---|---|
| 12 | "Pengaturan Situs": formulir untuk hero Beranda, Tentang Kami, linimasa sejarah, visi-misi, makna lambang, alamat sekretariat, nomor gugusdepan, WhatsApp/telepon, tautan Google Maps, teks footer, deskripsi SEO; disimpan di `pengaturan_sistem` atau tabel `halaman`; menghapus kotak "Contoh isi" | Admin, Huminfo | Tinggi | M-L | Bagian 1.1, 1.5 |
| 13 | Editor berita sederhana: tombol Tebal, Miring, Subjudul, Daftar, Tautan (Markdown terbatas atau TipTap), gambar di tengah tulisan, tombol "Pratinjau seperti di situs", simpan draf otomatis | Huminfo | Tinggi | M | Bagian 2 |
| 14 | Wizard "Ganti Kepengurusan": (1) isi periode, (2) susun pengurus baru dalam satu tabel jabatan → anggota, (3) tinjau, (4) aktif otomatis pada tanggal mulai; menyatukan kepala bidang dan Peran Kepala Bidang; termasuk serah terima Admin | Admin | Tinggi | M-L | Bagian 3.4 |
| 15 | Galeri yang nyaman: unggah banyak foto dengan progres per foto, urutkan dengan seret, keterangan per foto (sekaligus teks alternatif), pilih sampul, tampilan foto besar | Huminfo, pengunjung | Sedang | M | Bagian 2 |
| 16 | Tanggal terbit bisa diatur (termasuk jadwal terbit di masa depan), tautkan berita ke Kegiatan, kategori, ringkasan SEO opsional; kunci slug setelah terbit atau buat pengalihan otomatis | Huminfo | Sedang | S-M | Bagian 2 |
| 17 | Halaman "Daftar Pilihan" untuk kategori transaksi, jenis dokumen, jenis materi desain, butir SKU/SKK, fakultas (sebagian perlu mengubah enum menjadi tabel) | Admin, Bendahara, Sekretaris | Sedang | M-L | Bagian 1.2 |
| 18 | Ganti logo, lambang, dan ikon dari Admin (unggah, simpan di bucket `publik`) | Admin | Sedang | S-M | Bagian 1.4 |
| 19 | Penjelasan Peran di dialog Beri Peran ("Bendahara bisa: mencatat transaksi, …"); ganti istilah "Slug", "Kode", "scope"; sembunyikan menu yang tidak bisa dibuka Peran tersebut | Admin | Sedang | S | Bagian 3.6 |
| 20 | Templat email yang bisa diubah (judul, pembuka, tanda tangan) dengan tombol kirim uji | Admin | Rendah-Sedang | M | Bagian 1.3 |
| 21 | Jadwal buka/tutup pendaftaran otomatis dan kuota | Sekretaris | Sedang | S | Bagian 3.5 |

### P2: bantuan dan kenyamanan

| # | Fitur | Untuk | Dampak | Usaha | Alasan |
|---|---|---|---|---|---|
| 22 | Pusat bantuan `/bantuan` per Peran: langkah bergambar ("Cara menerbitkan berita dari ponsel", "Cara ganti periode"), tombol "?" di kepala setiap halaman yang membuka bagian panduan terkait, tur singkat saat pertama login | Semua | Tinggi | M | Bagian 4 |
| 23 | Buku panduan operasional berbahasa Indonesia untuk orang awam (`RUNBOOK.md`): daftar akun layanan dan pemiliknya, cara memulihkan Supabase yang dijeda, cara ganti domain, cara mengunduh cadangan, siapa yang dihubungi | Pemelihara | Tinggi | S | Bagian 5 |
| 24 | PWA: `manifest.webmanifest`, ikon 192 dan 512 px, `apple-touch-icon`, pintasan "Tulis berita" dan "Presensi" | Semua | Sedang | S | Bagian 6 |
| 25 | Agenda kegiatan publik otomatis dari modul Kegiatan, paginasi dan arsip berita per tahun | Pengunjung, Huminfo | Sedang | M | Bagian 2 |
| 26 | Peringatan otomatis ke Admin (in-app dan email) bila email gagal, cron tidak berjalan 2 hari, atau Storage di atas 80% | Admin | Sedang | S (setelah #9) | Bagian 5 |

### Matriks ringkas Dampak × Usaha

| | Usaha S | Usaha M | Usaha L |
|---|---|---|---|
| **Dampak tinggi** | #1, #2, #6, #7, #8, #23 | #3, #4, #5, #9, #10, #13, #22 | #12, #14 |
| **Dampak sedang** | #11, #16, #19, #21, #24, #26 | #15, #18, #20, #25 | #17 |

Urutan kerja yang disarankan: #1 → #6 → #7 → #2 → #8 → #5 → #3 → #4 → #9 → #10 (P0 lengkap), lalu uji mode db di Supabase staging dengan alur nyata (buat Admin, impor anggota, undang, terbitkan berita dari ponsel, ganti periode) sebelum P1.

---

## Lampiran: tangkapan layar yang dirujuk

Semua di `web-pramuka-ipb/.verif/usability/shots/` (tidak di-commit):

- `01-huminfo-landing-mobile.png`, `10-admin-landing.png`: beranda pengurus "Halaman ini sedang disiapkan".
- `03-cms-dialog-berita-mobile.png`, `04-cms-dialog-terisi-mobile.png`: dialog berita di ponsel.
- `06-berita-publik-mobile.png`: hasil terbit (paragraf menyatu, Markdown tampil mentah, 1 dari 2 gambar, gambar terpotong).
- `13-admin-beri-peran-opsi.png`, `14-admin-buat-periode.png`, `18-admin-pendaftar-toggle.png`: alur Admin.
- `21-sekretaris-rapat-baru.png`, `32-bendahara-dialog-transaksi.png`: alur Sekretaris dan Bendahara.
- `41-publik-sejarah.png`: kotak "Contoh isi" dan tahun yang menimpa teks.
- `50-live-unggah-6mb.png`: situs langsung setelah unggah foto 6 MB (413 → "Galat 500").
