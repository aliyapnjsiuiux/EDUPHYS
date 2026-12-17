# EDUPHYS — Pembelajaran Interaktif Fisika

EDUPHYS adalah aplikasi pembelajaran fisika berbasis React, Express, dan MariaDB XAMPP. Antarmuka menggunakan Bahasa Indonesia.

## Teknologi

- Frontend: React 18, Vite, JavaScript, CSS, p5.js, Recharts
- Backend: Node.js, Express REST API, JWT, bcrypt
- Database: MariaDB XAMPP melalui konfigurasi environment; proyek diverifikasi pada MariaDB 10.4.32 dan database `eduphys_db`
- Email: SMTP opsional untuk lingkungan pengembangan; wajib untuk registrasi/verifikasi dan pemulihan kata sandi

## Prasyarat

- Node.js 20+ dan npm
- XAMPP dengan layanan MariaDB berjalan; versi database aktual dapat diperiksa dengan `SELECT VERSION();`
- Server SMTP yang dapat diakses (untuk fitur akun)

## Instalasi dan konfigurasi

1. Pasang dependency:

   ```powershell
   npm install
   npm install --prefix client
   npm install --prefix server
   ```

2. Salin template environment server:

   ```powershell
   Copy-Item server\.env.example server\.env
   ```

3. Buat nilai `JWT_SECRET` acak yang sekurangnya 32 karakter. Contoh pembangkitannya:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

4. Isi `server\.env`:

   - `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`: koneksi ke MySQL/MariaDB XAMPP. Template memakai `127.0.0.1:3306`; sesuaikan dengan port dan kredensial XAMPP lokal.
   - `JWT_SECRET`: secret acak; nilai contoh akan ditolak saat startup.
   - `JWT_EXPIRES_IN`: durasi token, misalnya `8h`.
   - `CLIENT_ORIGIN`: origin frontend yang diizinkan CORS.
   - `EMAIL_MODE=disabled`: mode lokal aman. Server tetap dapat berjalan, tetapi registrasi dan pemulihan kata sandi tidak mengklaim email terkirim dan mengembalikan status layanan belum tersedia.
   - `EMAIL_MODE=smtp`: aktifkan email dengan mengisi `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, dan `EMAIL_FROM`.

   Jangan masukkan file `server\.env` ke version control atau membagikan secret-nya.

## Struktur folder

- `client\src\pages` — halaman materi, simulasi, kuis, autentikasi, dan dashboard.
- `client\src\physics` — perhitungan GLB, GLBB, parabola, dan contoh soal.
- `client\test` — unit test frontend.
- `server\src\routes` — endpoint autentikasi, konten, dan administrasi.
- `server\src\services` — layanan kuis, email, dashboard, media, dan laporan Excel.
- `server\src\middleware` — autentikasi dan pembatasan akses.
- `database\schema.sql` dan `database\migrations` — schema dasar dan migrasi tambahan.

## Database dan migration

1. Buat/import database awal. `database\schema.sql` membuat tabel jika belum ada dan menambahkan seed awal hanya jika data yang sama belum tersedia:

   ```powershell
   cmd /c "mysql -u root -p < database\schema.sql"
   ```

   Schema memakai nama database `eduphys_db`; jika memakai nama lain, sesuaikan perintah `CREATE DATABASE` dan `USE` di bagian awal schema. Schema tidak menjatuhkan tabel atau mereset data.

2. Jalankan migration tambahan setelah tabel dasar tersedia. `002_material_media.sql` menambahkan metadata materi/media, `003_quiz_lifecycle.sql` menambahkan snapshot dan konfigurasi kuis, `004_class_description.sql` menambahkan deskripsi kelas, dan `005_class_membership_lifecycle.sql` menambahkan penanda keluar anggota agar histori kelas tetap tersimpan:

   ```powershell
   npm run migrate --prefix server
   ```

   Migration dicatat dalam `schema_migrations`, aman dijalankan ulang, dan tidak menghapus data lama. Server juga menjalankan migration saat startup. Perubahan migrasi kuis hanya menambah kolom dan tidak mereset percobaan lama.

## Menjalankan aplikasi

Dari root project:

```powershell
npm run dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:4000/api/health

Untuk production:

```powershell
npm run build --prefix client
npm start --prefix server
```

Server memvalidasi konfigurasi wajib, menguji koneksi MySQL, lalu menjalankan migration. Jika environment atau database belum siap, startup gagal dengan pesan yang menyebut konfigurasi yang perlu diperiksa tanpa mencetak nilai secret.

## Materi, media, dan progres belajar

- Materi GLB, GLBB, dan gerak parabola tersedia untuk tamu. Struktur kurikulum disimpan pada `materials.learning_data`; backend mengisi materi inti yang belum memiliki data tanpa menimpa isi yang sudah ada.
- Konten guru disimpan di `materials`, dimulai sebagai draf. Hanya materi berstatus `terbit` yang muncul pada API publik dan sebagai kartu yang dapat dibuka di halaman Materi. Detail menggunakan `/api/materials/:id`; perubahan dan penghapusan dibatasi pada materi milik guru.
- Unggahan JPG/JPEG, PNG, MP3, dan MP4 dibatasi maksimal 50 MB per file, divalidasi tipe dan signature-nya di backend, lalu disimpan di `server\private-media` (bukan direktori statis publik). Cadangkan direktori tersebut bersama database. Gambar wajib mempunyai teks alternatif; MP4 wajib mempunyai takarir.
- Pemutar audio/video tidak autoplay dan menyediakan kontrol native, termasuk volume. Jika media belum diunggah, halaman menampilkan placeholder; animasi p5.js buatan EDUPHYS tetap tersedia.
- Progres menggunakan tabel `material_progress` yang sudah ada. Bagian terakhir, status selesai, dan waktu terakhir dibuka tersimpan per siswa. Progres tamu tidak disimpan.
- Tautan contoh ke simulasi mengirim parameter melalui query string, misalnya `mode=glbb&v0=0&a=2.5&t=4`; halaman simulasi memakai modul perhitungan fisika yang sama dengan Tahap 3.

## Alur akun dan role

- Pendaftaran publik hanya membuat akun siswa; verifikasi email diperlukan sebelum login.
- Kata sandi minimal 8 karakter dan dibatasi 72 byte UTF-8 untuk mencegah pemotongan diam-diam oleh bcrypt.
- Tautan verifikasi dan reset password disimpan sebagai hash di database dan kedaluwarsa setelah 60 menit.
- Form login meminta pilihan Student, Teacher, atau Admin. Backend memetakan pilihan itu ke role database (`siswa`, `guru`, `admin`) dan menolak ketidakcocokan setelah memverifikasi password; middleware tetap membaca role dan status akun terkini dari database.
- Akun guru dibuat oleh admin melalui `POST /api/admin/users/teachers`; akun tersebut juga perlu verifikasi email.
- Akun admin awal perlu disiapkan operator berwenang secara terkontrol.
- Login gagal kelima pada akun aktif memulai penguncian 15 menit. Login berhasil mereset penghitung kegagalan.
- Logout mencabut sesi JWT pada server.
- Endpoint terproteksi membaca role dan status akun terkini dari database; nilai role di browser bukan otoritas akses.
- Dashboard siswa membaca progres materi, nilai, aktivitas, dan kelas milik akun aktif. Dashboard guru membatasi agregasi ke kelas, materi, kuis, serta siswa yang terkait dengan guru tersebut.
- Guru dapat membuat kelas dengan kode unik, mengubah deskripsi/status, melihat anggota dan laporan, serta mengeluarkan anggota tanpa menghapus riwayat kuis atau progres. Siswa dapat bergabung dengan kode aktif atau keluar kelas; penanda keluar disimpan dan rejoin mengaktifkan kembali keanggotaan yang sama tanpa mengganti waktu bergabung awal atau membuat baris duplikat.
- Laporan guru dapat diunduh sebagai workbook `.xlsx` berisi ringkasan, siswa, percobaan kuis, perbandingan kuis, analisis soal, dan progres materi. Endpoint memeriksa kepemilikan kelas di backend.
- Dashboard admin menyediakan ringkasan pengguna, pencarian/filter role dan status, pembuatan akun guru, perubahan status/role, serta log aktivitas. Backend mencegah admin aktif terakhir dinonaktifkan atau diturunkan rolenya.

### Akun dummy lokal Teacher dan Admin

Seeder hanya berjalan dengan `NODE_ENV=development`, memerlukan kata sandi melalui environment, meng-hash kata sandi menggunakan bcrypt, dan melewati email yang sudah ada tanpa mengubah role, password, atau kolom lain. Seeder tidak membuat akun Student dan tidak dijalankan saat server mulai.

Jalankan di PowerShell setelah MariaDB XAMPP dan tabel `users` siap:

```powershell
$env:NODE_ENV = 'development'
$env:DEMO_TEACHER_PASSWORD = 'TeacherDemo123!'
$env:DEMO_ADMIN_PASSWORD = 'AdminDemo123!'
npm run seed:demo --prefix server
Remove-Item Env:NODE_ENV
Remove-Item Env:DEMO_TEACHER_PASSWORD
Remove-Item Env:DEMO_ADMIN_PASSWORD
```

Kredensial khusus database lokal:
1. Guru: Guru Demo EDUPHYS | `teacher@eduphys.local` | `TeacherDemo123!`
2. Admin: Admin EDUPHYS | `admin@eduphys.local` | `AdminDemo123!`

Gunakan akun tersebut hanya untuk demo lokal. Seeder tidak mereset akun yang telah ada; jika email sudah terdaftar, password dan role akun itu mungkin tidak sama dengan kredensial demo. Untuk menonaktifkan akun, masuk sebagai Admin ke **Pengguna**, ubah status akun demo menjadi nonaktif, lalu simpan. Sistem menolak penonaktifan jika itu akan menonaktifkan satu-satunya Admin aktif; aktifkan Admin lain melalui prosedur operator berwenang terlebih dahulu. Seeder berikutnya akan melewati akun nonaktif tanpa mengaktifkan atau mengubahnya kembali.

Akun Student tetap dibuat melalui **Daftar** (`/register`) dan harus memverifikasi email sebelum login. Mode `EMAIL_MODE=disabled` menolak registrasi; aktifkan SMTP lokal terlebih dahulu untuk menjalankan alur registrasi end-to-end.

## Kuis dan evaluasi

- Siswa melihat kuis terbit, detail durasi/jumlah soal/nilai minimum/percobaan tersisa, lalu memulai atau melanjutkan percobaan aktif.
- Jawaban tersimpan otomatis ke `answers`. Waktu berlaku dihitung dari deadline database dan percobaan yang kedaluwarsa dikumpulkan otomatis oleh proses backend.
- Nilai pilihan ganda dan numerik dihitung di backend. Jawaban numerik menerima koma atau titik desimal dan memakai toleransi soal (default 1%); kunci dan pembahasan hanya dikirim setelah pengumpulan.
- Setiap percobaan menyimpan snapshot soal, kunci, pembahasan, dan konfigurasi kuis sehingga perubahan soal atau kuis berikutnya tidak mengubah hasil lama.
- Guru mengelola bank soal dan kuis melalui Dashboard Guru > Bank soal / Kelola kuis. Kuis baru selalu draf; penghapusan kuis dan soal bersifat nonaktif/soft-delete agar nilai dan histori tetap ada. Kuis yang berisi soal yang dinonaktifkan otomatis kembali menjadi draf.
- Batas default kuis adalah nilai minimum 75 dan maksimal 3 percobaan. Guru dapat mengatur durasi, nilai minimum, jumlah percobaan, pengacakan, dan status terbit.

## Endpoint utama tahap fondasi

- `POST /api/auth/register`
- `POST /api/auth/verification/resend`
- `GET /api/auth/verify-email?token=...`
- `POST /api/auth/password/forgot`
- `POST /api/auth/password/reset`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/materials` (publik)
- `GET /api/materials/:id` (detail materi terbit; draf hanya dapat diakses guru pemilik)
- `GET /api/materials/:id/media/:mediaId` (media materi terbit; draf hanya dapat diakses guru pemilik)
- `GET /api/student/progress` dan `PUT /api/student/materials/:id/progress` (siswa; data dibatasi pada akun yang login)
- `GET /api/student/dashboard` (ringkasan progres, nilai, aktivitas, dan kelas siswa yang login)
- `GET /api/student/classes`, `GET /api/student/classes/:id`, `DELETE /api/student/classes/:id`, `POST /api/classes/join`
- `GET /api/teacher/dashboard` (statistik agregat untuk kelas yang dikelola guru)
- `GET|POST /api/teacher/classes`, `PATCH /api/teacher/classes/:id`, `GET /api/teacher/classes/:id/members`
- `DELETE /api/teacher/classes/:id/members/:studentId`, `GET /api/teacher/classes/:id/report`, `GET /api/teacher/classes/:id/report.xlsx`
- `GET /api/quizzes` dan `GET /api/quizzes/:id` (daftar/detail kuis terbit bagi siswa)
- `POST /api/quizzes/:id/start` (mulai atau lanjutkan percobaan siswa)
- `PUT /api/quizzes/:id/attempts/:attemptId/answers` (autosave milik siswa)
- `POST /api/quizzes/:id/attempts/:attemptId/submit` (penilaian dan pengumpulan di server)
- `GET /api/student/attempts` dan `GET /api/student/attempts/:attemptId` (riwayat/hasil pribadi siswa)
- `GET|POST /api/teacher/questions`, `PATCH|DELETE /api/teacher/questions/:id` (bank soal milik guru)
- `GET|POST /api/teacher/quizzes`, `PATCH|DELETE /api/teacher/quizzes/:id` (kuis milik guru)
- Endpoint materi/kelas guru tetap berada di `/api/teacher/*` dan dibatasi pada konten atau kelas milik guru tersebut.
- `POST /api/teacher/materials/:id/media` dan `DELETE /api/teacher/materials/:id/media/:mediaId` mengelola media pada materi milik guru.
- `POST /api/classes/join` dan `GET /api/student/classes` (siswa)
- Endpoint pengguna/log admin berada di `/api/admin/*`.
- Dashboard admin: `GET /api/admin/dashboard`; pengguna: `GET /api/admin/users?search=&role=&status=`, `POST /api/admin/users/teachers`, `PATCH /api/admin/users/:id`; log: `GET /api/admin/logs`.

Kunci jawaban soal tidak dikirim saat kuis dimulai. Endpoint autosave/submit hanya menerima soal dan percobaan milik siswa yang sedang login; pembahasan dikirim setelah penilaian selesai.

## Pengujian

```powershell
npm test --prefix client
npm test --prefix server
npm run build --prefix client
```

Test otomatis backend mencakup penilaian numerik (koma/titik, toleransi, input kosong dan nilai nol), kerahasiaan kunci, validasi token, signature dan metadata file media. Pengujian integrasi database harus menggunakan akun siswa/guru khusus; pengujian otomatis tidak mengirim email atau mengunggah aset ke layanan eksternal.

Untuk memverifikasi tahap dashboard/kelas/laporan setelah menyiapkan MariaDB XAMPP, jalankan migration di atas, kemudian uji dashboard sebagai siswa, guru, dan admin. Uji join kelas dengan kode valid/nonaktif dan kode duplikat; uji pengubahan kelas hanya sebagai guru pemilik; unduh laporan `.xlsx` untuk kelas milik guru dan pastikan guru lain menerima 404. Jangan menggunakan atau membersihkan data akun asli untuk pengujian.

## Finalisasi Tahap 7

Tahap final mencakup audit dan smoke test alur guest/siswa/guru/admin, pengujian rumus dan grafik fisika, perbaikan overflow simulasi pada layar kecil, pembaruan status autentikasi pada navigasi, dan pemisahan bundle berdasarkan route. Ringkasan skenario, hasil pengujian, keterbatasan, endpoint, dan langkah menjalankan ada di [FINAL_REPORT.md](./FINAL_REPORT.md).

Akun demo Teacher dan Admin hanya disediakan melalui seeder development yang dijelaskan di atas. Konfigurasikan email melalui SMTP sebelum menguji registrasi/verifikasi Student end-to-end. Jangan mengaktifkan atau memakai akun admin produksi untuk demonstrasi tanpa prosedur operasional yang aman.

## Batasan yang diketahui

- Belum ada konfigurasi SMTP bawaan; mode `disabled` sengaja menolak alur yang membutuhkan email.
- Endpoint dan migrasi diverifikasi pada MariaDB XAMPP 10.4.32; database selain instalasi lokal ini belum diverifikasi.
- Pengujian integrasi live memakai akun uji lokal; skenario tersebut belum disimpan sebagai test suite yang dapat diulang otomatis.
- Aset audio/video tidak disertakan. Guru perlu menyiapkan aset berlisensi dan takarir yang sesuai sebelum mengunggahnya.
- Hasil kuis belum menyediakan ekspor nilai massal bagi guru.
- Bundle p5.js untuk simulasi tetap besar dan memicu peringatan ukuran chunk Vite; halaman lain sudah memakai pemuatan route secara lazy.
