# Panduan Pengelola Web Pramuka IPB

Panduan ini untuk pengurus yang merawat Web Pramuka IPB tanpa latar belakang IT. Isinya: akun yang harus dimiliki organisasi, daftar periksa bulanan, dan langkah yang dilakukan saat ada masalah. Panduan ini juga bisa dibuka di dalam aplikasi: Portal Pengurus > Admin Sistem > Status Sistem > Panduan pengelola.

Istilah yang sering muncul:

- **Vercel**: tempat situs dijalankan (hosting).
- **Supabase**: tempat data disimpan (basis data, akun login, dan berkas foto/dokumen).
- **Brevo**: layanan pengirim email utama untuk email dari aplikasi (notifikasi, pengingat, undangan).
- **Resend**: layanan pengirim email cadangan, sekaligus pengirim email login dari Supabase.
- **GitHub**: tempat kode situs disimpan, juga menjalankan tugas otomatis (pemicu 15 menit dan cadangan mingguan).
- **Variabel lingkungan**: pengaturan rahasia situs yang diisi di Vercel, misalnya kunci email.
- **Deploy**: memasang versi situs terbaru di Vercel.

## Ringkasan untuk pengelola baru

1. Pastikan organisasi memiliki akun-akun di bagian [Akun yang harus dimiliki organisasi](#akun-yang-harus-dimiliki-organisasi), bukan akun pribadi.
2. Setiap bulan, jalankan [Daftar periksa bulanan](#daftar-periksa-bulanan). Butuh sekitar 15 menit.
3. Bila ada yang aneh, buka **Status Sistem** lebih dulu. Setiap peringatan di sana menyebutkan langkahnya dan menautkan ke bagian panduan ini.
4. Simpan panduan ini bersama catatan login akun organisasi.

## Akun yang harus dimiliki organisasi

Semua akun layanan harus dimiliki organisasi, bukan pribadi mahasiswa. Bila pembuat situs lulus dan akunnya pribadi, organisasi bisa kehilangan situs dan datanya.

| Akun | Dipakai untuk | Siapa yang memegang |
|---|---|---|
| Akun Google organisasi (mis. `web.pramukaipb@gmail.com`) | Login ke semua layanan di bawah, Google Drive untuk cadangan | Ketua Dewan Racana dan Admin Sistem |
| GitHub (akun atau organization milik akun Google di atas) | Menyimpan kode, menjalankan pemicu 15 menit dan cadangan mingguan | Admin Sistem, developer sebagai anggota |
| Vercel | Menjalankan situs, mengatur domain dan variabel lingkungan | Admin Sistem |
| Supabase | Basis data, akun login anggota, penyimpanan berkas | Admin Sistem |
| Brevo | Mengirim email undangan, pengingat, dan notifikasi (pengirim utama) | Admin Sistem |
| Resend | Cadangan bila Brevo gagal, dan email login Supabase (lupa sandi, sandi diubah) | Admin Sistem |
| cron-job.org (pilihan) | Pemicu 15 menit tanpa GitHub | Admin Sistem |
| Pengelola domain (bila memakai domain sendiri) | Mengarahkan alamat situs ke Vercel | Sesuai pemilik domain |

Aturan sederhana:

1. Daftarkan semua layanan dengan akun Google organisasi (tombol "Continue with Google" atau email organisasi).
2. Aktifkan verifikasi dua langkah di akun Google organisasi. Simpan kode cadangan (backup codes) di tempat aman.
3. Paling sedikit dua orang pengurus tahu cara masuk ke akun Google organisasi.
4. Simpan kata sandi di pengelola kata sandi bersama (mis. Bitwarden) atau amplop tersegel di sekretariat. Jangan di grup WhatsApp.
5. Developer cukup diundang sebagai anggota (member) di GitHub, Vercel, dan Supabase. Hapus aksesnya saat pekerjaannya selesai.

## Layanan yang dipakai dan batas gratisnya

Angka di bawah adalah batas paket gratis saat panduan ini ditulis. Periksa ulang di halaman harga masing-masing layanan bila ragu.

| Layanan | Fungsi | Batas paket gratis yang penting |
|---|---|---|
| Vercel Hobby | Menjalankan situs | Cron hanya sekali sehari. Unggahan per kiriman maksimal 4,5 MB. Instant Rollback hanya ke deploy produksi sebelumnya. Paket Hobby ditujukan untuk penggunaan non-komersial. |
| Supabase Free | Data, login, berkas | Basis data 500 MB, Storage 1 GB, lalu lintas keluar 5 GB per bulan. Proyek dijeda setelah 1 minggu tanpa aktivitas. Tidak ada cadangan otomatis. Email login bawaan hanya untuk anggota tim proyek dan sekitar 2 email per jam. |
| Brevo Free | Email aplikasi (utama) | 300 email per hari. Domain pengirim harus diautentikasi. Akun bisa ditangguhkan bila banyak penerima melaporkan spam. |
| Resend Free | Email cadangan dan email login Supabase | 100 email per hari dan 3.000 per bulan. Domain pengirim harus diverifikasi. |
| GitHub Free | Kode dan tugas otomatis | Repositori publik: menit Actions tidak dihitung. Repositori privat: 2.000 menit per bulan dan 500 MB penyimpanan artifact. Artifact disimpan paling lama 90 hari. Jadwal di repositori publik dimatikan otomatis setelah 60 hari tanpa aktivitas. |
| cron-job.org | Pemicu 15 menit | Gratis. Setiap panggilan diputus setelah 30 detik. |

Bila data dan foto bertambah banyak, opsi tanpa koding adalah naik ke Supabase Pro (sekitar USD 25 per bulan): proyek tidak pernah dijeda dan ada cadangan harian.

## Daftar periksa bulanan

Lakukan setiap awal bulan. Catat tanggalnya di buku kegiatan Admin.

1. Masuk ke situs sebagai Admin Sistem, buka **Portal Pengurus > Admin Sistem > Status Sistem**.
2. Baca kalimat besar di bagian atas. Bila tertulis "Semua berjalan baik", lanjut ke langkah 4.
3. Untuk setiap baris kuning atau merah, ikuti "Yang perlu dilakukan" dan tautan "Baca langkahnya di panduan".
4. Tekan **Kirim email uji ke saya** di kartu Email. Pastikan email sampai (periksa juga folder Spam).
5. Buka **Admin Sistem > Cadangan Data**, tekan **Unduh cadangan lengkap**, lalu simpan ZIP di Google Drive organisasi (lihat [Mengunduh cadangan data](#mengunduh-cadangan-data)).
6. Buka GitHub > repositori > tab **Actions**. Pastikan "Cadangan basis data mingguan" terakhir berwarna hijau dan "Pemicu 15 menit" masih berjalan.
7. Buka Supabase > proyek > **Settings > Usage** (atau Billing > Usage). Pastikan Database dan Storage belum mendekati batas.
8. Buka Brevo > **Transactional** > **Logs** dan Resend > **Emails**. Lihat apakah banyak email berstatus Bounced (alamat salah), ditandai spam, atau kuota hampir habis.
9. Setiap semester: buka satu cadangan lama untuk memastikan berkasnya bisa dibuka (ZIP dari aplikasi bisa dibuka biasa; arsip mingguan dibuka dengan 7-Zip dan kata sandi BACKUP_PASSPHRASE).

## Membaca halaman Status Sistem

Status Sistem ada di **Portal Pengurus > Admin Sistem > Status Sistem** dan hanya bisa dibuka Admin Sistem. Setiap baris punya lampu:

- **Hijau (Baik)**: tidak perlu tindakan.
- **Kuning (Perlu perhatian)**: belum rusak, tetapi perlu ditangani dalam minggu ini.
- **Merah (Bermasalah)**: tangani hari ini.
- **Abu-abu (Keterangan)**: informasi saja, biasanya karena situs masih mode demo.

Arti setiap baris:

| Baris | Yang diperiksa |
|---|---|
| Mode situs | Mode demo (data contoh, hilang saat server dimulai ulang) atau mode sungguhan (data di Supabase). |
| Basis data | Apakah Supabase menjawab, dan berapa lama. |
| Penyimpanan berkas | Perkiraan pemakaian Storage per bucket dibanding batas 1 GB. |
| Jeda Supabase Free | Apakah proyek terancam dijeda karena sepi. |
| Email | Layanan email yang terpasang (mis. "Brevo (utama), Resend (cadangan)") dan alamat pengirim, plus tombol email uji. |
| Antrean email | Email yang gagal atau tertahan, dengan tombol "Coba kirim ulang". |
| Tugas harian 06.00 WIB | Kapan tugas harian terakhir berjalan (tagihan iuran, skor keaktifan, pengingat). Merah bila lebih dari 26 jam. |
| Pemicu 15 menit | Kapan pemicu luar terakhir memanggil situs. Merah bila lebih dari 1 jam setelah pernah dipasang. |
| Cadangan data | Kapan cadangan terakhir diunduh. Kuning bila lebih dari 30 hari. |
| Versi aplikasi | Versi kode yang sedang berjalan. Sebutkan ini saat melapor ke developer. |

Email yang berstatus **"Tidak dikirim: email belum diatur"** berarti saat itu kunci Brevo dan kunci Resend sama-sama kosong. Email tersebut memang tidak pernah keluar. Notifikasi di dalam aplikasi (ikon lonceng) tetap terkirim.

## Mengunduh cadangan data

Cadangan dari aplikasi berisi semua tabel dalam bentuk yang bisa dibuka di Excel.

1. Masuk sebagai Admin Sistem, buka **Portal Pengurus > Admin Sistem > Cadangan Data**.
2. Tekan **Unduh cadangan lengkap**. Tunggu beberapa detik sampai berkas `cadangan-pramuka-ipb-TANGGAL.zip` tersimpan.
3. Buka Google Drive organisasi, masuk folder **Cadangan Web** (buat bila belum ada).
4. Unggah ZIP tanpa mengganti namanya. Simpan paling sedikit 3 cadangan terakhir.
5. Hapus ZIP dari laptop atau ponsel pribadi setelah terunggah. ZIP berisi data pribadi anggota, termasuk data diri yang mereka isi sendiri di Profil (tanggal lahir, alamat, kontak darurat, golongan darah, dan catatan kesehatan). Di dalam aplikasi, golongan darah dan catatan kesehatan hanya terlihat oleh Sekretaris, Ketua Dewan Racana, Pemangku Adat, Pembina, dan anggota itu sendiri, jadi jangan bagikan isi ZIP ke pengurus lain.

Isi ZIP:

- `csv/`: satu berkas per tabel, bisa dibuka langsung di Excel atau Google Sheets.
- `json/`: data yang sama persis, dipakai developer untuk memulihkan.
- `berkas-storage.csv`: daftar foto dan dokumen beserta lokasinya. Berkasnya sendiri tidak ikut.
- `README.txt`: penjelasan singkat isi ZIP.

Yang tidak ikut: kata sandi akun (dikelola Supabase dan tidak pernah tersimpan di tabel aplikasi), kode presensi, dan kunci rahasia. Untuk menyimpan foto dan dokumen juga, buka Supabase > **Storage**, pilih bucket (`bukti`, `dokumen`, `desain`, `publik`), pilih berkas, lalu **Download**.

Waktu di dalam CSV memakai format UTC (contoh `2026-12-27T01:00:00.000Z`). Tambahkan 7 jam untuk WIB.

## Cadangan otomatis mingguan

Selain unduhan bulanan, GitHub Actions membuat salinan basis data lengkap (pg_dump) setiap Minggu pukul 02.00 WIB dan menyimpannya 90 hari. Berkasnya dikunci kata sandi karena berisi data pribadi. Workflow ada di `.github/workflows/backup.yml`.

Pengaturan sekali saja:

1. Di Supabase, buka proyek > tombol **Connect** > pilih **Session pooler**. Salin connection string (port 5432) dan ganti `[YOUR-PASSWORD]` dengan kata sandi basis data.
2. Di GitHub, buka repositori > **Settings > Secrets and variables > Actions > New repository secret**.
3. Buat secret `DATABASE_URL` berisi connection string dari langkah 1.
4. Buat secret `BACKUP_PASSPHRASE` berisi kata sandi baru minimal 12 karakter. Simpan kata sandi ini di pengelola kata sandi organisasi. Tanpa kata sandi ini cadangan tidak bisa dibuka.
5. Buka tab **Actions** > **Cadangan basis data mingguan** > **Run workflow** untuk mencoba sekarang. Tunggu sampai berwarna hijau.

Mengambil cadangan:

1. GitHub > tab **Actions** > **Cadangan basis data mingguan** > pilih jalannya yang hijau.
2. Di bagian **Artifacts**, unduh `cadangan-db-TANGGAL`. Hasilnya ZIP berisi berkas `.7z`.
3. Buka berkas `.7z` dengan 7-Zip (Windows) atau Keka (Mac), lalu masukkan BACKUP_PASSPHRASE.

Pemulihan dilakukan developer dengan `pg_restore` (pg_dump versi 17). Ringkasnya: buat proyek Supabase baru, pulihkan akun dari `auth-TANGGAL.dump` lebih dulu, lalu skema dan data aplikasi dari `public-TANGGAL.dump`. Perhatikan trigger migrasi 0001 yang membuat baris `app_user` otomatis dari `auth.users`, agar baris tidak dobel. Selalu uji di proyek percobaan lebih dulu, jangan langsung di proyek utama.

Catatan: GitHub hanya menjalankan workflow yang ada di folder `.github/workflows` pada akar repositori. Bila kode situs berada di subfolder repositori lain, pindahkan folder `.github` ke akar repositori itu.

## Pemicu 15 menit untuk pengingat dan email

Vercel paket Hobby hanya menjalankan tugas terjadwal sekali sehari (06.00 WIB). Tanpa pemicu tambahan, pengingat "1 jam sebelum rapat" dan email baru diproses keesokan paginya. Pemicu 15 menit memanggil alamat `/api/cron/tick` dari luar. Pemanggilan ini aman diulang: email dan pengingat tidak terkirim dua kali. Pemicu ini juga menjaga Supabase Free tetap aktif.

Yang dibutuhkan dari Vercel: nilai `CRON_SECRET` (Vercel > proyek > **Settings > Environment Variables**). Bila belum ada, buat teks acak minimal 32 karakter, simpan sebagai `CRON_SECRET`, lalu deploy ulang (lihat [Memperbarui situs dengan aman](#memperbarui-situs-dengan-aman)).

Pilih satu cara saja. Untuk repositori GitHub privat, pakai Pilihan A agar kuota menit GitHub tidak habis.

### Pilihan A cron-job.org tanpa kode

1. Buka https://cron-job.org, daftar dengan email organisasi, lalu masuk.
2. Tekan **Create cronjob**.
3. Title: `Pramuka IPB tick`.
4. URL: alamat situs ditambah `/api/cron/tick`, yaitu `https://pramukaipb.or.id/api/cron/tick`.
5. Execution schedule: pilih **Every 15 minutes**.
6. Buka tab **Advanced**. Di bagian **Headers**, tambahkan header dengan Key `Authorization` dan Value `Bearer ` diikuti nilai CRON_SECRET (ada satu spasi setelah kata Bearer).
7. Request method: **POST** (GET juga diterima).
8. Aktifkan notifikasi kegagalan ke email organisasi bila tersedia, lalu tekan **Create** atau **Save**.
9. Tekan **Test run**. Hasil yang benar: HTTP 200. HTTP 401 berarti nilai CRON_SECRET salah ketik.
10. Setelah 15 menit, buka Status Sistem. Baris "Pemicu 15 menit" harus hijau dengan keterangan "cron-job.org".

### Pilihan B GitHub Actions

Workflow sudah ada di `.github/workflows/cron.yml`.

1. GitHub > repositori > **Settings > Secrets and variables > Actions > New repository secret**.
2. Buat secret `SITE_URL` berisi alamat situs, yaitu `https://pramukaipb.or.id` (tanpa garis miring di akhir).
3. Buat secret `CRON_SECRET` berisi nilai yang sama persis dengan di Vercel.
4. Buka tab **Actions**. Bila diminta, tekan **I understand my workflows, go ahead and enable them**.
5. Pilih **Pemicu 15 menit** > **Run workflow** untuk mencoba. Hasilnya harus hijau.
6. Repositori publik: GitHub mematikan jadwal setelah 60 hari tanpa aktivitas di repositori. Bila Status Sistem menunjukkan pemicu berhenti, buka tab Actions > Pemicu 15 menit > **Enable workflow**.

## Tagihan dan QRIS

Bendahara bisa menagih anggota untuk kaos, biaya kegiatan, dan sejenisnya di **Portal Pengurus > Keuangan > Tagihan**. Anggota membayar lewat satu QRIS statis milik racana, lalu menekan **Saya sudah bayar**. Bendahara mencocokkan dengan mutasi di aplikasi merchant QRIS, lalu menekan **Verifikasi lunas**. Langkah lengkapnya ada di Pusat Bantuan, panduan "Membuat tagihan dan memverifikasi pembayaran QRIS".

Yang perlu diketahui pengelola:

1. **Satu QRIS untuk semua.** Gambar QRIS dipasang Bendahara di halaman Tagihan dan juga tampil di **Iuran Saya**. Bila racana mengganti akun merchant, Bendahara cukup menekan **Ganti QRIS**. Gambar lama langsung dihapus dari penyimpanan.
2. **Tidak ada pengecekan otomatis.** QRIS statis tidak mengirim kabar pembayaran ke aplikasi. Status Lunas hanya berubah setelah Bendahara memverifikasi, jadi akses ke aplikasi merchant QRIS harus dipegang Bendahara yang sedang menjabat dan diserahkan saat ganti kepengurusan.
3. **Pemasukan tercatat otomatis.** Setiap verifikasi membuat Pemasukan berkategori "Tagihan" di buku kas yang dipilih. Pemasukan ini tidak bisa diubah atau dibatalkan dari halaman Transaksi. Bila terjadi salah verifikasi, catat koreksinya sebagai Pengeluaran biasa dengan keterangan yang jelas.
4. **Penyimpanan.** Gambar QRIS dan bukti bayar anggota disimpan di bucket `bukti` Supabase (privat). Bukti dari klaim yang dibatalkan atau ditolak dihapus otomatis.
5. **Email.** Tagihan untuk semua anggota mengirim notifikasi ke setiap anggota. Email hanya dikirim kepada anggota yang menyalakan email kategori Keuangan, lewat antrean yang diproses setiap 15 menit. Perhatikan batas Brevo 300 email per hari bila membuat beberapa tagihan besar di hari yang sama.

## Bila terjadi masalah

### Situs tidak bisa dibuka

1. Coba buka dari jaringan lain (mis. data seluler) untuk memastikan bukan masalah Wi-Fi.
2. Buka https://www.vercel-status.com dan https://status.supabase.com. Bila ada gangguan di sana, tunggu sampai pulih.
3. Bila halaman depan terbuka tetapi login atau halaman berisi data gagal, kemungkinan Supabase dijeda. Lihat [Proyek Supabase dijeda](#proyek-supabase-dijeda).
4. Buka Vercel > proyek > **Deployments**. Bila deploy teratas berstatus **Error** atau situs rusak setelah deploy terbaru, lakukan Instant Rollback (lihat [Memperbarui situs dengan aman](#memperbarui-situs-dengan-aman)).
5. Bila memakai domain sendiri, buka Vercel > **Settings > Domains**. Tanda merah "Invalid Configuration" berarti pengaturan DNS berubah atau domain kedaluwarsa. Hubungi pengelola domain.
6. Bila semua langkah di atas tidak membantu, catat jam kejadian dan Versi aplikasi dari Status Sistem, lalu hubungi developer.

### Proyek Supabase dijeda

Supabase Free menjeda proyek setelah 1 minggu tanpa aktivitas, misalnya saat libur semester. Saat dijeda, login dan semua data tidak bisa dibuka.

1. Masuk ke https://supabase.com/dashboard dengan akun organisasi.
2. Pilih proyek. Bila berstatus **Paused**, tekan **Restore project**.
3. Tunggu sampai status kembali aktif. Bisa beberapa menit.
4. Buka situs dan Status Sistem. Baris "Basis data" harus hijau.
5. Pulihkan secepatnya. Supabase hanya memberi waktu terbatas untuk memulihkan proyek yang dijeda (dokumentasi Supabase saat ini menyebut 1 tahun; aturan lama 90 hari).
6. Agar tidak terulang, pasang [Pemicu 15 menit](#pemicu-15-menit-untuk-pengingat-dan-email). Pemicu ini menyentuh basis data setiap 15 menit.

### Email tidak sampai

1. Buka Status Sistem, lihat kartu **Email**.
2. "Belum diatur": isi `BREVO_API_KEY` (lihat [Layanan email Brevo dan Resend](#layanan-email-brevo-dan-resend)) dan `RESEND_API_KEY` (dari Resend > **API Keys** > Create API Key, izin Sending access) di Vercel, lalu deploy ulang. Satu kunci saja sudah cukup agar email terkirim, tetapi isi keduanya agar ada cadangan.
3. "Pengirim bawaan" atau email ditolak: domain pengirim harus berstatus **Authenticated** di Brevo dan **Verified** di Resend > **Domains** (pasang catatan DNS yang diminta). Lalu isi `EMAIL_FROM` di Vercel, contoh `Pramuka IPB <notifikasi@domain-anda.id>`, dan deploy ulang.
4. Tekan **Kirim email uji ke saya**. Periksa kotak masuk dan folder Spam. Pesannya menyebut layanan yang mengirim ("lewat Brevo" atau "lewat Resend").
5. "Memakai cadangan": Brevo gagal dan email dikirim lewat Resend. Baca pesan galat Brevo di kartu Email, lalu ikuti [Layanan email Brevo dan Resend](#layanan-email-brevo-dan-resend).
6. Bila email uji sampai tetapi anggota tidak menerima email, cari alamat anggota di Brevo > **Transactional** > **Logs** dan di Resend > **Emails**. Status **Bounced** berarti alamat salah; perbaiki email di data anggota.
7. Email yang gagal tampil di kartu **Antrean email**. Setelah penyebabnya diperbaiki, tekan **Coba kirim ulang**.
8. Email lupa sandi yang diminta dari halaman masuk dan pemberitahuan "kata sandi diubah" dikirim oleh Supabase, bukan oleh aplikasi, dan tidak lewat Brevo. Agar email itu sampai ke semua anggota, pasang SMTP Resend di Supabase > **Authentication > Emails > SMTP Settings**: host `smtp.resend.com`, port `465`, username `resend`, password = API key Resend, alamat pengirim sama dengan EMAIL_FROM.
9. Batas paket gratis: Brevo 300 email per hari, Resend 100 email per hari. Bila kuota Brevo habis, email aplikasi dikirim lewat Resend. Bila keduanya habis, email baru gagal sampai besok.

### Penyimpanan berkas penuh

Storage Supabase Free 1 GB. Foto dari kamera ponsel bisa 2 sampai 8 MB per foto.

1. Lihat kartu **Penyimpanan berkas** di Status Sistem untuk mengetahui bucket mana yang paling besar.
2. Hapus berita atau album lama yang tidak diperlukan lewat menu Huminfo > Konten Publik. Catatan: menghapus berita belum tentu menghapus berkas fotonya dari Storage.
3. Untuk membersihkan berkas langsung, buka Supabase > **Storage** > pilih bucket. Sebelum menghapus, pastikan berkas tidak lagi dirujuk (cek `berkas-storage.csv` di cadangan terbaru). Bila ragu, minta bantuan developer.
4. Unduh cadangan lebih dulu sebelum menghapus apa pun.
5. Bila pemakaian terus naik, pertimbangkan Supabase Pro.

### Admin lupa kata sandi

1. Buka halaman masuk situs, tekan **Lupa sandi**, masukkan email Admin.
2. Bila email tidak datang dalam 10 menit (periksa Spam), pemilik akun organisasi masuk ke Supabase > **Authentication > Users**, cari email Admin, buka menu titik tiga, pilih **Send password recovery**.
3. Bila email tetap tidak datang, kemungkinan SMTP belum dipasang. Ikuti langkah 8 di [Email tidak sampai](#email-tidak-sampai), lalu ulangi langkah 2.
4. Bila ada Admin lain yang masih bisa masuk, ia juga bisa memberi Peran Admin ke akun pengurus lain (lihat bagian berikut).
### Akun terkunci atau diminta masuk lagi
Aturan keamanan masuk yang berlaku sejak 30 Desember 2026:
- **Salah kata sandi 5 kali dalam 15 menit**: akun dikunci 15 menit, termasuk bila sesudahnya kata sandi benar. Kunci langsung terbuka bila pemilik akun menyimpan kata sandi baru lewat **Lupa kata sandi?**. Admin tidak perlu (dan tidak bisa) membuka kunci secara manual.
- **Satu jaringan** (mis. Wi-Fi kampus) dibatasi 30 percobaan gagal per 15 menit agar orang tidak bisa menebak banyak akun sekaligus.
- **Tautan atur ulang sandi**: paling banyak 3 kali per jam untuk satu email dan 10 kali per jam dari satu jaringan.
- **Membuka situs umum mengakhiri sesi**: Beranda, Tentang, Kegiatan, Galeri, Kontak, dan Daftar membuat pengguna keluar dari portal di perangkat itu. Pusat Bantuan dan tombol **Lihat di situs** dari alat pengurus tidak membuat keluar.
- **Tidak dipakai 30 menit mengakhiri sesi**: bila portal tidak dipakai selama 30 menit (misalnya pengguna pindah ke aplikasi lain), ia perlu masuk lagi dengan kata sandi. Yang dihitung pemakaian: membuka halaman, mengetuk, mengetik, dan menggulir, di tab portal mana pun pada peramban itu. Orang yang terus mengetik risalah panjang tidak dikeluarkan. Pengecualian: layar QR presensi yang sedang tampil (sebelum sesi presensi ditutup) tetap dihitung dipakai selama terlihat di layar, jadi aman dipasang di proyektor sepanjang rapat. Batas ini hanya untuk perangkat itu; sesi di HP atau laptop lain tidak ikut berakhir.
- **Kata sandi baru** minimal 8 karakter dan berisi huruf dan angka. Aturan yang sama dipasang di Supabase > **Authentication > Sign In / Providers > Email** (Minimum password length 8, Password requirements "Letters and digits"). Jangan dilonggarkan.
- **Email pemberitahuan** "Kata sandi akun Pramuka IPB Anda telah diubah" dikirim setiap kali kata sandi diubah, termasuk saat anggota baru pertama kali membuat kata sandi. Pengaturannya di Supabase > **Authentication > Emails**, bagian pemberitahuan keamanan **Password changed**.
- **CAPTCHA Cloudflare Turnstile** dipasang di halaman Masuk dan Lupa kata sandi. Biasanya pengguna cukup menunggu sebentar sampai kotak pemeriksaan menampilkan centang, tanpa mengeklik apa pun. Tokennya diperiksa Supabase, jadi tebakan kata sandi langsung ke API Supabase (tanpa lewat situs) juga ditolak.
  - Akun Cloudflare: masuk lewat GitHub organisasi (ukm.pramuka.ipb@gmail.com) > **Turnstile** > widget "Web Pramuka IPB (masuk & lupa sandi)", mode Managed, hostname `pramukaipb.or.id`.
  - *Site key* ada di Vercel `NEXT_PUBLIC_TURNSTILE_SITE_KEY`. *Secret key* ada di Supabase > **Authentication > Attack Protection** (penyedia Turnstile).
  - Bila domain situs berganti, tambahkan domain baru di hostname widget lebih dulu. Tanpa itu, kotak pemeriksaan gagal dan tidak ada yang bisa masuk.
  - Darurat (kotak pemeriksaan gagal untuk semua orang): matikan **Enable CAPTCHA protection** di Supabase. Login langsung jalan lagi tanpa CAPTCHA, lalu periksa widget di Cloudflare.
- Pemeriksaan kata sandi bocor (HaveIBeenPwned) belum dipasang karena butuh Supabase Pro.

### Mengganti Admin Sistem

Saat pergantian kepengurusan, Admin lama menyerahkan perannya kepada Admin baru.

1. Admin lama masuk, buka **Admin Sistem > Pengguna & Peran**.
2. Bila Admin baru belum punya akun, tekan **Tambah pengguna**, isi nama dan email, lalu **Buat akun**.
3. Cari Admin baru di tabel, tekan **Beri Peran**, pilih **Admin Sistem**.
4. Admin baru masuk dan memastikan menu Admin Sistem terlihat.
5. Admin baru mencabut Peran Admin Sistem milik Admin lama di **Pengguna & Peran**. (Admin tidak bisa mencabut perannya sendiri, jadi langkah ini dilakukan Admin baru.)
6. Serahkan juga akses akun organisasi (Google, GitHub, Vercel, Supabase, Brevo, Resend) dan ganti kata sandinya.

Bila tidak ada satu pun Admin yang bisa masuk, pemilik akun Supabase dapat memberi Peran Admin lewat Supabase > **SQL Editor**. Ganti alamat email lalu jalankan:

```
insert into peran_assignment (user_id, role)
select id, 'Admin_Sistem' from app_user where lower(email) = lower('email-admin-baru@contoh.id');
```

Akun dengan email tersebut harus sudah ada (pernah dibuat di aplikasi atau di Supabase > Authentication > Users > Add user).

### Tugas terjadwal tidak berjalan

1. Buka Status Sistem, lihat baris **Tugas harian 06.00 WIB** dan **Pemicu 15 menit**.
2. "CRON_SECRET belum diisi": isi `CRON_SECRET` di Vercel (teks acak minimal 32 karakter), lalu deploy ulang.
3. Tugas harian terlambat: buka Vercel > proyek > **Settings > Cron Jobs**. Pastikan `/api/cron/harian` terdaftar dan aktif. Tekan **Run** untuk menjalankan sekarang, lalu periksa Status Sistem.
4. Pemicu 15 menit berhenti: periksa cron-job.org (apakah job dinonaktifkan atau gagal) atau GitHub > Actions > Pemicu 15 menit (apakah dinonaktifkan atau merah).
5. Pesan 401 di cron-job.org atau GitHub berarti CRON_SECRET di sana berbeda dengan di Vercel. Samakan nilainya.
6. "Sebagian gagal" sekali saja biasanya tidak apa-apa. Bila terulang dua hari, catat pesan galatnya dan hubungi developer.

### Situs masih mode demo

Mode demo dipakai untuk mencoba aplikasi. Di mode ini akun demo dan kata sandinya terlihat di halaman masuk, siapa pun bisa masuk sebagai Admin, dan data hilang setiap kali server dimulai ulang. Situs demo ditandai spanduk "Situs demonstrasi" dan tidak diindeks mesin pencari.

Jangan memakai situs mode demo untuk data anggota sungguhan. Untuk beralih ke mode sungguhan, developer perlu:

1. Membuat proyek Supabase milik organisasi dan menjalankan migrasi basis data.
2. Mengisi variabel lingkungan Supabase, `DATABASE_URL`, `AUTH_SECRET`, `PRESENSI_HMAC_SECRET`, `CRON_SECRET`, `BREVO_API_KEY`, `RESEND_API_KEY`, dan `EMAIL_FROM` di Vercel (lihat [Variabel lingkungan](#variabel-lingkungan)).
3. Menghapus `ALLOW_DEMO_MODE` dari Vercel, lalu deploy ulang.
4. Membuat akun Admin Sistem pertama.

Setelah itu, baris "Mode situs" di Status Sistem berwarna hijau "Sungguhan".

## Memakai domain sendiri

Contoh: memakai `pramuka.ipb.ac.id` alih-alih `pramuka-ipb.vercel.app`.

1. Vercel > proyek > **Settings > Domains** > **Add**, ketik domain, lalu simpan.
2. Vercel menampilkan catatan DNS yang harus dipasang (biasanya CNAME untuk subdomain). Kirim catatan itu ke pengelola domain (untuk domain kampus, unit IT kampus) dan minta dipasang persis.
3. Tunggu sampai Vercel menandai domain **Valid Configuration**. Bisa beberapa menit sampai 1 hari.
4. Ubah variabel `NEXT_PUBLIC_SITE_URL` di Vercel menjadi alamat baru (mis. `https://pramuka.ipb.ac.id`), lalu deploy ulang. Tanpa langkah ini, tautan di email masih menunjuk alamat lama.
5. Supabase > **Authentication > URL Configuration**: ganti **Site URL** dengan alamat baru dan tambahkan Redirect URL `https://alamat-baru/auth/konfirmasi`.
6. Ganti alamat di pemicu 15 menit: secret `SITE_URL` di GitHub atau URL job di cron-job.org.
7. Bila alamat pengirim email juga pindah domain, autentikasi domain baru di Brevo, verifikasi di Resend, dan ubah `EMAIL_FROM`.

## Domain dan email yang terpasang

Susunan yang berjalan sejak 29 Desember 2026:

- **Domain** `pramukaipb.or.id` dibeli di Jagoan Hosting (registrar resmi PANDI) dengan akun Google organisasi. Masa aktif sampai **29 Desember 2027**. Perpanjangan Rp49.000 + PPN per tahun dan perpanjangan otomatis aktif. Bayar tagihannya sebelum jatuh tempo: domain yang terlanjur kedaluwarsa dikenai biaya pemulihan Rp500.000.
- **DNS** diatur di Jagoan Hosting > **Domains** > `pramukaipb.or.id` > **DNS Management**. Jangan hapus empat catatan milik Resend: TXT `resend._domainkey`, TXT `_dmarc`, CNAME `send`, dan CNAME `rsend`. Tanpa catatan itu email berhenti terkirim.
- **Resend**: domain `pramukaipb.or.id` berstatus **Verified** (wilayah Tokyo). Kunci API bernama "situs-pramuka-ipb (produksi)" dengan izin Sending access dipakai di Vercel dan di SMTP Supabase.
- **Pengirim**: `EMAIL_FROM` = `Pramuka IPB <notifikasi@pramukaipb.or.id>`. Alamat ini hanya untuk mengirim. Balasan ke alamat itu tidak diterima siapa pun.
- **Supabase** > Authentication > SMTP memakai `smtp.resend.com` port 465, username `resend`, pengirim `notifikasi@pramukaipb.or.id`, batas 60 email per jam. Template undangan, atur ulang sandi, dan tautan masuk sudah berbahasa Indonesia.
- Bila kunci Resend diganti, perbarui di **dua tempat**: Vercel `RESEND_API_KEY` (lalu deploy ulang) dan password SMTP di Supabase.

**Alamat situs** sejak 29 Desember 2026 adalah `https://pramukaipb.or.id`. Situs tetap dijalankan Vercel (gratis); yang berubah hanya alamatnya.

- Catatan DNS untuk situs di DNS Management Jagoan Hosting: A `@` = `216.198.79.1` dan CNAME `www` = `2d6f48d018beca99.vercel-dns-017.com`. Nilainya dari Vercel > proyek > **Settings > Domains**; bila Vercel menampilkan nilai lain, ikuti nilai Vercel.
- `www.pramukaipb.or.id` dan alamat lama `pramuka-ipb.vercel.app` dialihkan ke `pramukaipb.or.id`.
- `NEXT_PUBLIC_SITE_URL` di Vercel dan **Site URL** di Supabase sudah memakai `https://pramukaipb.or.id`. Redirect URL Supabase masih mengizinkan alamat vercel.app agar tautan email lama tetap bisa dipakai.

## Layanan email Brevo dan Resend

Situs memakai dua layanan pengirim email:

| Layanan | Dipakai untuk | Batas gratis |
|---|---|---|
| Brevo (utama) | Email dari aplikasi: notifikasi, pengingat, email uji, undangan akun, dan tautan atur ulang sandi yang dikirim Admin | 300 email per hari |
| Resend (cadangan) | Email aplikasi bila Brevo gagal, dan email login Supabase lewat SMTP (lupa sandi dari halaman masuk, pemberitahuan kata sandi diubah) | 100 email per hari |

Cara kerjanya:

- Bila `BREVO_API_KEY` terisi, email aplikasi dikirim lewat Brevo.
- Bila Brevo menolak karena kuota harian habis, kunci dicabut, akun ditangguhkan, atau Brevo sedang gangguan, email yang sama langsung dicoba sekali lewat Resend.
- Bila Brevo menolak alamat penerima (mis. salah ketik), email tidak dicoba lewat Resend karena Resend juga akan menolaknya. Perbaiki alamatnya, lalu tekan **Coba kirim ulang**.
- Bila hanya `RESEND_API_KEY` yang terisi, semua email aplikasi dikirim lewat Resend.
- Kartu **Email** di Status Sistem menampilkan layanan yang terpasang, misalnya "Brevo (utama), Resend (cadangan)". Bila email uji terakhir terkirim lewat Resend karena Brevo gagal, lampunya kuning "Memakai cadangan".

Yang terpasang sejak 30 Desember 2026:

- **Akun** Brevo atas nama ukm.pramuka.ipb@gmail.com, nomor HP pengurus sudah diverifikasi (wajib sebelum membuat kunci API).
- **Domain** `pramukaipb.or.id` berstatus **Authenticated**. Catatan DNS di Jagoan Hosting: TXT `@` berisi `brevo-code:…`, CNAME `brevo1._domainkey` dan `brevo2._domainkey` ke `b1`/`b2.pramukaipb-or-id.dkim.brevo.com`. TXT `_dmarc` kini `v=DMARC1; p=none; rua=mailto:rua@dmarc.brevo.com` (dipakai bersama Resend).
- **Pengirim** `Pramuka IPB <notifikasi@pramukaipb.or.id>` berstatus **Verified**, sama dengan `EMAIL_FROM`.
- **Kunci API** "situs-pramuka-ipb (produksi - kirim email)" berakses **Restricted**, hanya *Transactional email*. Kunci ini tidak bisa membaca kontak atau mengubah akun. Tersimpan di Vercel sebagai `BREVO_API_KEY`.
- **Authorized IPs**: pemblokiran IP tidak dikenal **tidak aktif**, dan biarkan begitu. Server Vercel tidak punya alamat IP tetap, jadi bila pemblokiran dinyalakan, Brevo menolak email dari situs dan semua email diam-diam pindah ke Resend.
- Email uji lewat Brevo sampai di Kotak Masuk Gmail (bukan Spam), ditandatangani oleh `pramukaipb.or.id`.

**Kunci API Brevo kedaluwarsa** pada **30 Desember 2027**, atau lebih cepat bila 90 hari tidak dipakai (mis. libur panjang tanpa email). Setelah itu email otomatis pindah ke Resend (100 per hari) dan Status Sistem menampilkan "Memakai cadangan". Cara memperbarui:

1. Brevo > **Settings > SMTP & API > API keys & MCP** > **Generate API key**. Nama bebas (tanpa tanda koma), Access **Restricted**, Transactional email **All**. Brevo meminta kode verifikasi yang dikirim ke Gmail organisasi.
2. Salin kuncinya (Brevo hanya menampilkannya sekali), lalu hapus kunci lama.
3. Vercel > **Environment Variables**: hapus `BREVO_API_KEY` lama lalu tambahkan lagi dengan nilai baru (tipe Secret), kemudian deploy ulang.
4. Status Sistem > **Kirim email uji ke saya**; pesannya harus menyebut "lewat Brevo".

Bila domain pengirim pindah, ulangi autentikasi domain di Brevo > **Settings > Senders, domains, IPs > Domains** > **Add a domain** (pilih Manual, lewati subdomain bermerek), lalu tambahkan pengirim baru di tab **Senders**.

Hal yang perlu diingat:

- Akun Brevo gratis bisa ditangguhkan bila banyak penerima menandai email sebagai spam. Karena itu `RESEND_API_KEY` tetap diisi sebagai cadangan. Jangan memakai Brevo untuk mengirim email promosi ke alamat yang tidak terdaftar di situs.
- Jangan hapus catatan DNS Brevo (`brevo-code`, `brevo1._domainkey`, `brevo2._domainkey`) maupun catatan Resend. Tanpa catatan itu email dari layanan tersebut ditolak.
- Email login Supabase tidak ikut pindah ke Brevo. SMTP Supabase tetap memakai Resend (lihat [Domain dan email yang terpasang](#domain-dan-email-yang-terpasang)).
- Bila kunci Brevo bocor atau diganti: buat kunci baru di Brevo > **SMTP & API** > **API Keys**, hapus kunci lama, perbarui `BREVO_API_KEY` di Vercel, lalu deploy ulang.

## Memperbarui situs dengan aman

Perubahan kode dibuat developer dan dikirim ke GitHub. Vercel membangun dan memasangnya otomatis. Pengelola biasanya hanya perlu dua hal berikut.

Deploy ulang (wajib setelah mengubah variabel lingkungan, karena perubahan hanya berlaku untuk deploy baru):

1. Vercel > proyek > **Deployments**.
2. Pada baris teratas yang berlabel **Production** dan **Current**, tekan menu titik tiga > **Redeploy**.
3. Tunggu sampai status **Ready**, lalu buka Status Sistem untuk memastikan semuanya hijau.

Membatalkan versi yang rusak (Instant Rollback):

1. Vercel > proyek > halaman **Overview**, di kotak Production Deployment tekan **Instant Rollback**. Atau Deployments > deploy sebelumnya > menu titik tiga > **Instant Rollback**.
2. Pilih deploy sebelumnya yang dulu berjalan baik, lalu konfirmasi. Situs kembali ke versi itu dalam hitungan detik, tanpa membangun ulang.
3. Paket Hobby hanya bisa kembali ke deploy produksi sebelumnya (satu langkah ke belakang).
4. Setelah rollback, deploy baru tidak otomatis tayang sampai developer memperbaikinya dan mempromosikan versi baru. Beri tahu developer apa yang rusak dan jam kejadiannya.

Hal yang tetap butuh developer: perubahan struktur basis data (migrasi), pembaruan keamanan pustaka, dan fitur baru. Jangan mengubah kode langsung di GitHub tanpa developer.

## Variabel lingkungan

Variabel lingkungan ada di Vercel > proyek > **Settings > Environment Variables**. Nilai bertanda **Rahasia** tidak boleh dibagikan, ditulis di grup, atau dimasukkan ke kode. Setelah mengubah nilai apa pun, lakukan deploy ulang.

| Nama | Arti | Rahasia? | Diambil dari |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Alamat proyek Supabase untuk peramban | Tidak | Supabase > Project Settings > API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Kunci publik Supabase untuk peramban | Tidak (publik) | Supabase > Project Settings > API |
| `SUPABASE_URL` | Alamat proyek Supabase untuk server | Tidak | Sama dengan di atas |
| `SUPABASE_ANON_KEY` | Kunci publik Supabase untuk server | Tidak (publik) | Sama dengan di atas |
| `SUPABASE_SERVICE_ROLE_KEY` | Kunci penuh Supabase (bisa membaca semua data) | **Rahasia** | Supabase > Project Settings > API |
| `DATABASE_URL` | Alamat dan kata sandi basis data (Transaction pooler, port 6543) | **Rahasia** | Supabase > Connect > Transaction pooler |
| `AUTH_SECRET` | Kunci penanda sesi login, minimal 32 karakter acak | **Rahasia** | Dibuat sendiri |
| `PRESENSI_HMAC_SECRET` | Kunci kode presensi QR | **Rahasia** | Dibuat sendiri |
| `CRON_SECRET` | Kata kunci untuk tugas terjadwal dan pemicu 15 menit | **Rahasia** | Dibuat sendiri, sama dengan di GitHub atau cron-job.org |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Site key CAPTCHA Turnstile di halaman Masuk dan Lupa sandi | Tidak (publik) | Cloudflare > Turnstile > widget Web Pramuka IPB |
| `BREVO_API_KEY` | Kunci pengiriman email aplikasi lewat Brevo (utama, 300 email per hari) | **Rahasia** | Brevo > SMTP & API > API Keys |
| `RESEND_API_KEY` | Kunci pengiriman email lewat Resend (cadangan bila Brevo gagal, 100 email per hari). Juga dipakai sebagai password SMTP di Supabase | **Rahasia** | Resend > API Keys |
| `EMAIL_FROM` | Alamat pengirim email, mis. `Pramuka IPB <notifikasi@domain-anda.id>` | Tidak | Domain yang Authenticated di Brevo dan Verified di Resend |
| `NEXT_PUBLIC_SITE_URL` | Alamat situs, dipakai di tautan email | Tidak | Alamat situs |
| `ALLOW_DEMO_MODE` | `true` = izinkan mode demo. Kosongkan untuk situs sungguhan | Tidak | Hapus saat mode sungguhan |
| `SEED_DEMO_USERS` | Membuat akun demo saat pengisian awal. Hanya untuk percobaan | Tidak | Biarkan kosong |

Secret di GitHub (Settings > Secrets and variables > Actions):

| Nama | Arti | Rahasia? |
|---|---|---|
| `SITE_URL` | Alamat situs untuk pemicu 15 menit | Tidak |
| `CRON_SECRET` | Sama dengan `CRON_SECRET` di Vercel | **Rahasia** |
| `DATABASE_URL` | Connection string Session pooler (port 5432) untuk cadangan mingguan | **Rahasia** |
| `BACKUP_PASSPHRASE` | Kata sandi pengunci arsip cadangan mingguan | **Rahasia** |

Membuat teks acak untuk nilai "Dibuat sendiri": pakai pengelola kata sandi (fitur generate password, 40 karakter, huruf dan angka). Jangan memakai kata yang mudah ditebak.

Bila kunci rahasia bocor (mis. terkirim ke grup): buat kunci baru di layanan asalnya, ganti nilainya di Vercel (dan GitHub bila ada), lalu deploy ulang. Untuk `SUPABASE_SERVICE_ROLE_KEY` dan kata sandi basis data, minta bantuan developer.

## Serah terima ke organisasi

Bagian ini untuk developer dan pengurus saat memindahkan kepemilikan dari akun developer ke akun organisasi.

Susunan yang dipakai sekarang (semua milik akun Google organisasi `ukm.pramuka.ipb@gmail.com`):

| Layanan | Akun organisasi | Akses developer |
|---|---|---|
| GitHub | Repositori **publik** `ukmpramukaipb/web-pramuka-ipb` | `bagirshahab` sebagai *collaborator* (hak tulis) |
| Vercel | Tim **pramuka ipb** (paket Hobby), proyek `pramuka-ipb`, tersambung ke repositori di atas | Tidak ada (Hobby tidak punya anggota tim) |
| Supabase | Organisasi milik akun organisasi | Diundang sebagai *Developer* atau *Administrator* saat database dibuat |
| Brevo | Akun organisasi (masuk lewat Google organisasi) | Tidak perlu |
| Resend | Akun organisasi (masuk lewat GitHub `ukmpramukaipb`) | Tidak perlu |
| Jagoan Hosting | Domain `pramukaipb.or.id` dan DNS-nya (masuk lewat Google organisasi) | Tidak perlu |

Kenapa repositori publik: di paket Hobby, Vercel hanya men-deploy commit dari repositori privat bila penulis commit adalah pemilik tim Vercel. Pada repositori publik aturan itu tidak berlaku, jadi perubahan yang dikirim developer ke cabang `main` langsung tayang. Kata sandi dan kunci tidak ada di kode; semuanya di Vercel > Settings > Environment Variables. Bila repositori dijadikan privat, developer perlu Vercel Pro (US$20 per developer per bulan).

Cara kerja pembaruan: developer mengirim perubahan ke `main` di GitHub, lalu Vercel membangun dan menayangkannya sendiri dalam beberapa menit. Bila hasilnya bermasalah, pemegang akun Vercel organisasi menekan **Instant Rollback** di halaman proyek. Mengubah variabel lingkungan dan membaca log Vercel tetap harus dilakukan dengan akun Vercel organisasi.

Mencabut akses developer kapan saja: GitHub > repositori > **Settings > Collaborators** > hapus namanya; Supabase > organisasi > **Team** > hapus anggota. Setelah itu ganti rahasia yang pernah ia pegang (`CRON_SECRET`, `AUTH_SECRET`, kunci Brevo dan Resend, kata sandi database) dan deploy ulang. Situs tetap berjalan selama proses ini.

Urutan serah terima yang disarankan:

1. Buat dulu akun-akun organisasi (Google, GitHub, Vercel, Supabase, Brevo, Resend) dengan akun Google organisasi.
2. Undang developer sebagai collaborator di GitHub dan anggota di Supabase.
3. Pindahkan proyek Vercel, proyek Supabase, dan repositori GitHub ke akun organisasi (langkah di bawah).
4. Pastikan situs masih berjalan: buka Status Sistem, kirim email uji, unduh cadangan.
5. Bila developer tidak lagi membantu, cabut aksesnya seperti di atas.

Memindahkan proyek Vercel:

1. Di proyek Vercel lama, buka **Project Settings > General > Transfer Project**.
2. Bila tim tujuan milik akun yang sama: Anda harus Owner tim asal dan anggota tim tujuan. Pilih tim tujuan lalu konfirmasi.
3. Bila tim tujuan milik akun lain: buat permintaan transfer. Vercel memberi kode yang berlaku 24 jam. Pemilik tim tujuan membuka tautan klaim `https://vercel.com/claim-deployment?code=...` lalu memilih tim penerima.
4. Yang ikut pindah: variabel lingkungan, domain, cron jobs, dan sambungan Git. Integrasi (integrations) tidak ikut dan harus dipasang ulang.

Memindahkan proyek Supabase:

1. Di proyek Supabase, buka **Project Settings > General > Transfer project**.
2. Syaratnya: Anda Owner di organisasi asal dan anggota organisasi tujuan dengan akun yang sama.
3. Data, alamat (URL), dan kunci API tetap sama, jadi variabel lingkungan di Vercel tidak perlu diganti.
4. Sambungan GitHub di Supabase (bila ada) menghalangi transfer. Putuskan dulu sambungannya.
5. Bila organisasi tujuan berpaket Free, add-on berbayar di proyek akan dilepas.

Memindahkan repositori GitHub:

1. Repositori > **Settings > General > Danger Zone > Transfer ownership**, pilih akun atau organization milik organisasi.
2. Setelah pindah, periksa Vercel > proyek > **Settings > Git** masih tersambung ke repositori yang benar.
3. Isi ulang secret Actions bila hilang (lihat [Variabel lingkungan](#variabel-lingkungan)) dan aktifkan workflow di tab Actions.

## Catatan untuk developer

- Status job tersimpan di tabel `pengaturan_sistem` kunci `status_sistem` (tanpa migrasi). Pemicu luar memanggil `POST /api/cron/tick` dengan `Authorization: Bearer <CRON_SECRET>`; entri outbox diklaim dengan `FOR UPDATE SKIP LOCKED` sehingga aman tumpang tindih.
- Cadangan aplikasi dibuat `lib/services/sistem/cadangan.ts` dari seluruh tabel di `lib/db/schema` (tabel baru otomatis ikut). Kolom bernama seperti kata sandi, token, nonce, hash, atau kunci API dibuang.
- Batas percobaan masuk dan permintaan tautan ada di `lib/auth/batas.ts` (`ATURAN`) dan disimpan di tabel `batas_percobaan` (kunci = HMAC email/IP dengan `AUTH_SECRET`, tanpa email mentah). Percobaan dicatat dulu baru dihitung, jadi permintaan serentak tidak bisa menembus batas. Baris lama dibersihkan tugas harian `bersihkan_batas_percobaan`. Bila basis data gagal, batas sementara memakai memori proses.
- Keluar otomatis di situs umum dijalankan komponen klien `components/situs/BersihkanSesiPortal.tsx` (bukan middleware, karena Next.js membuang header prefetch sebelum middleware sehingga prefetch `<Link>` ikut mengeluarkan pengguna). Daftar halaman dan pengecualian ada di `lib/auth/sesi-publik.ts`. Cookie `rp_masuk` hanya penanda yang terbaca peramban; isinya "1".
- Formulir berkas (dokumen, desain, bukti, foto inventaris dan laporan, lampiran notulensi) mengunggah langsung dari peramban ke Supabase Storage karena Vercel menolak badan permintaan di atas sekitar 4,5 MB. Peramban meminta tiket bertanda tangan (`lib/actions/unggah.ts`, batas 60 per akun per jam), mengirim berkas ke URL unggah bertanda tangan pada path `sementara/<userId>/<uuid>.<ext>` di bucket kategorinya, lalu formulir hanya mengirim tiketnya. Server Action memeriksa tiket, ukuran asli, dan magic bytes (`lib/services/unggah.ts`), kemudian memindahkan (`move`) berkas ke path akhir; tugas harian `bersihkan_unggahan_sementara` menghapus sisa `sementara/` yang berumur lebih dari 24 jam. Pada mode demo URL unggahnya `/api/unggah/lokal` dan isinya disimpan di memori proses.
- `/tautan` hanya menerima sesi dari tautan email (klaim JWT `amr` recovery/invite/otp). Sesi hasil login kata sandi langsung ke API Supabase ditolak agar batas login aplikasi tidak bisa dilewati.
- Tagihan: tabel `tagihan` dan `tagihan_anggota` (`lib/db/schema/keuangan.ts`), service `lib/services/keuangan/tagihan.ts`. QRIS tersimpan di `pengaturan_sistem` kunci `qris_pembayaran` (path di bucket `bukti`, awalan `qris/`) dan disajikan oleh `GET /api/keuangan/qris` untuk setiap anggota yang masuk (`Cache-Control: private, max-age=300`, alamat memuat `?v=<waktu ubah>`). Perubahan status baris memakai `UPDATE ... WHERE status IN (...)` sehingga dua Bendahara tidak bisa memverifikasi klaim yang sama dua kali.
- Panduan ini dibaca aplikasi dari `docs/PANDUAN-PENGELOLA.md`. Bila judul bagian diubah, perbarui juga jangkar di `lib/services/sistem/types.ts` (`PANDUAN`).
