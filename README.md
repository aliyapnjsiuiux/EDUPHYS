# EDUPHYS — Pembelajaran Interaktif Fisika

EDUPHYS adalah aplikasi pembelajaran fisika berbasis React, Express, dan MariaDB XAMPP. Antarmuka menggunakan Bahasa Indonesia.

## Teknologi

- Frontend: React 18, Vite, JavaScript, CSS, p5.js, Recharts
- Backend: Node.js, Express REST API, JWT, bcrypt
- Database: MariaDB XAMPP melalui konfigurasi environment; proyek diverifikasi pada MariaDB 10.4.32 dan database `eduphys_db`
- Email: SMTP opsional untuk lingkungan pengembangan; wajib untuk registrasi/verifikasi dan pemulihan kata sandi

## DEMO SETUP — dari clone sampai login

### A. Prasyarat

- Node.js 20 atau lebih baru dan npm.
- XAMPP dengan layanan MariaDB aktif.
- Browser modern.
- Koneksi internet untuk mengunduh dependency.

SMTP tidak diperlukan untuk menjalankan aplikasi atau menggunakan akun demo yang sudah terverifikasi. SMTP diperlukan jika ingin menguji registrasi Student atau reset password yang mengirim email.

### B. Clone repository

```powershell
git clone https://github.com/aliyapnjsiuiux/EDUPHYS.git
cd EDUPHYS
```

### C. Instal dependency

Jalankan dari folder root `EDUPHYS`:

```powershell
npm install
npm install --prefix client
npm install --prefix server
```

Atau gunakan script root `npm run install:all`.

Struktur penting: `client\` berisi React/Vite, `server\` berisi Express API, `shared\` berisi data pembelajaran bersama, dan `database\` berisi schema serta migration.

### D. Konfigurasi environment

Salin template tanpa menimpa file konfigurasi yang sudah ada:

```powershell
if (-not (Test-Path server\.env)) { Copy-Item server\.env.example server\.env } else { Write-Output 'server\.env sudah ada; file tidak diubah.' }
```

Di Windows CMD:

```cmd
if not exist server\.env copy server\.env.example server\.env
```

Isi `server\.env` sesuai XAMPP lokal. Contoh berikut adalah template, bukan secret siap pakai:

```dotenv
PORT=4000
CLIENT_ORIGIN=http://localhost:5173
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=eduphys_db
JWT_SECRET=GANTI_DENGAN_SECRET_ACAK
JWT_EXPIRES_IN=8h
EMAIL_MODE=disabled
```

- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`: alamat dan kredensial MariaDB XAMPP. Sesuaikan port/kata sandi dengan instalasi lokal; jangan membagikan kata sandi database.
- `JWT_SECRET`: buat secret acak sekurangnya 32 karakter. Contoh membuat 48 byte acak dengan Node.js:

  ```powershell
  node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
  ```

  Ganti nilai placeholder dengan hasil lokal tersebut; jangan menaruh secret asli di README, source code, atau chat.
- `JWT_EXPIRES_IN`: masa berlaku token, misalnya `8h`.
- `CLIENT_ORIGIN`: origin frontend yang diizinkan, biasanya `http://localhost:5173`.
- `EMAIL_MODE=disabled`: aplikasi tetap dapat dijalankan dan akun demo dapat login; fitur yang memerlukan email akan menyatakan layanan email belum tersedia.
- `EMAIL_MODE=smtp`: untuk mengirim email, lengkapi `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, dan `EMAIL_FROM`.

`server\.env` diabaikan Git. Jangan mengunggahnya atau membagikan secret yang tersimpan di dalamnya. `.env.example` hanya berisi nilai contoh dan kolom password demo kosong.

### E. Siapkan database

1. Buka XAMPP Control Panel dan jalankan MariaDB/MySQL. Port default project adalah `3306`; samakan dengan `DB_PORT`.
2. `database\schema.sql` membuat `eduphys_db` dan tabel dasar dengan `CREATE DATABASE/TABLE IF NOT EXISTS`. Jika database belum ada, impor schema dari root project:

   ```powershell
   cmd /c "C:\xampp\mysql\bin\mysql.exe -u root -p < database\schema.sql"
   ```

   Sesuaikan path XAMPP jika terpasang di lokasi lain. Alternatifnya, impor `database\schema.sql` melalui phpMyAdmin. Jika database sudah berisi data, jangan menghapus database; schema ini tidak menjalankan `DROP` atau reset data.
3. Setelah schema dasar tersedia dan `server\.env` sudah benar, jalankan migration tambahan:

   ```powershell
   npm run migrate
   ```

   Urutannya adalah schema dasar dahulu, lalu migration. Migration dicatat di `schema_migrations`, aman dijalankan ulang, dan tidak menghapus data lama. Server juga memeriksa migration saat startup.
4. Setelah server berjalan, koneksi dapat diperiksa melalui [http://localhost:4000/api/health](http://localhost:4000/api/health).

### F. Buat akun demo

Seeder yang sudah ada memakai bcrypt 12 rounds, satu transaksi dengan rollback saat gagal, dan hanya berjalan jika `NODE_ENV=development`. Seeder membuat akun dalam status aktif dan terverifikasi tanpa SMTP. Akun tidak dibuat otomatis saat server dimulai.

Contoh berikut menjalankan seeder dari root. Nilai Student berisi spasi; tanda kutip PowerShell dan sintaks `set "NAMA=nilai"` CMD menjaga spasi itu tetap menjadi bagian password.

**PowerShell:**

```powershell
$env:NODE_ENV = 'development'
$env:DEMO_STUDENT_PASSWORD = 'aliya 123'
$env:DEMO_TEACHER_PASSWORD = 'TeacherDemo123!'
$env:DEMO_ADMIN_PASSWORD = 'AdminDemo123!'

npm run seed:demo

Remove-Item Env:NODE_ENV, Env:DEMO_STUDENT_PASSWORD, Env:DEMO_TEACHER_PASSWORD, Env:DEMO_ADMIN_PASSWORD -ErrorAction SilentlyContinue
```

**Windows CMD:**

```cmd
set "NODE_ENV=development"
set "DEMO_STUDENT_PASSWORD=aliya 123"
set "DEMO_TEACHER_PASSWORD=TeacherDemo123!"
set "DEMO_ADMIN_PASSWORD=AdminDemo123!"

npm run seed:demo

set "NODE_ENV="
set "DEMO_STUDENT_PASSWORD="
set "DEMO_TEACHER_PASSWORD="
set "DEMO_ADMIN_PASSWORD="
```

Password harus minimal 8 karakter dan maksimal 72 byte UTF-8. Jika email sudah ada, seeder melewatinya tanpa mengubah nama, password, role, status, maupun data lainnya; kredensial akun lama tetap berlaku. Karena itu, hasil pada database yang sudah berisi akun dapat berbeda dari tabel kredensial di bawah. Untuk menjalankan langsung dari folder server, script yang sama tersedia sebagai `npm run seed:demo --prefix server`.

### G. Kredensial akun demo lokal

| Student | Dwi Aliyah | [aliya@gmail.com](aliya@gmail.com) | `aliya123` |
| Guru | Guru Demo EDUPHYS | [teacher@eduphys.local](teacher@eduphys.local) | `TeacherDemo123!` |
| Admin | Admin EDUPHYS | [admin@eduphys.local](admin@eduphys.local) | `AdminDemo123!` |

Nama role yang terlihat di aplikasi adalah **Student**, **Guru**, dan **Admin**. Backend/database tetap menggunakan nilai `siswa`, `guru`, dan `admin`. Pilih role yang sesuai saat login. Student masuk ke dashboard Student, Guru ke dashboard Guru, dan Admin ke dashboard Admin. Admin dapat menonaktifkan akun demo melalui menu Pengguna; pembatasan RBAC tetap diperiksa backend.

### H. Jalankan aplikasi

Dari root project, dengan XAMPP aktif dan `server\.env` sudah diisi:

```powershell
npm run dev
```

Script root menjalankan backend dan frontend bersama-sama:

- Frontend: [http://localhost:5173](http://localhost:5173)
- Backend health check: [http://localhost:4000/api/health](http://localhost:4000/api/health)

Server memvalidasi environment, menguji koneksi database, lalu menjalankan migration yang belum tercatat. Untuk production build frontend: `npm run build --prefix client`; untuk backend production: `npm start --prefix server`.

### I. Pengujian

Jalankan dari root:

```powershell
npm test --prefix client
npm test --prefix server
npm run build --prefix client
```

Database yang digunakan aplikasi tetap MariaDB XAMPP dan nama default-nya `eduphys_db`.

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
- Form login meminta pilihan Student, Guru, atau Admin. Backend memetakan pilihan itu ke role database (`siswa`, `guru`, `admin`) dan menolak ketidakcocokan setelah memverifikasi password; middleware tetap membaca role dan status akun terkini dari database.
- Akun guru dibuat oleh admin melalui `POST /api/admin/users/teachers`; akun tersebut juga perlu verifikasi email.
- Akun admin awal perlu disiapkan operator berwenang secara terkontrol.
- Login gagal kelima pada akun aktif memulai penguncian 15 menit. Login berhasil mereset penghitung kegagalan.
- Logout mencabut sesi JWT pada server.
- Endpoint terproteksi membaca role dan status akun terkini dari database; nilai role di browser bukan otoritas akses.
- Dashboard siswa membaca progres materi, nilai, aktivitas, dan kelas milik akun aktif. Dashboard guru membatasi agregasi ke kelas, materi, kuis, serta siswa yang terkait dengan guru tersebut.
- Guru dapat membuat kelas dengan kode unik, mengubah deskripsi/status, melihat anggota dan laporan, serta mengeluarkan anggota tanpa menghapus riwayat kuis atau progres. Siswa dapat bergabung dengan kode aktif atau keluar kelas; penanda keluar disimpan dan rejoin mengaktifkan kembali keanggotaan yang sama tanpa mengganti waktu bergabung awal atau membuat baris duplikat.
- Laporan guru dapat diunduh sebagai workbook `.xlsx` berisi ringkasan, siswa, percobaan kuis, perbandingan kuis, analisis soal, dan progres materi. Endpoint memeriksa kepemilikan kelas di backend.
- Dashboard admin menyediakan ringkasan pengguna, pencarian/filter role dan status, pembuatan akun guru, perubahan status/role, serta log aktivitas. Backend mencegah admin aktif terakhir dinonaktifkan atau diturunkan rolenya.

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

Akun demo Student, Guru, dan Admin hanya disediakan melalui seeder development yang dijelaskan di atas. Konfigurasikan email melalui SMTP sebelum menguji registrasi/verifikasi Student end-to-end. Jangan mengaktifkan atau memakai akun Admin produksi untuk demonstrasi tanpa prosedur operasional yang aman.

## Batasan yang diketahui

- Belum ada konfigurasi SMTP bawaan; mode `disabled` sengaja menolak alur yang membutuhkan email.
- Endpoint dan migrasi diverifikasi pada MariaDB XAMPP 10.4.32; database selain instalasi lokal ini belum diverifikasi.
- Pengujian integrasi live memakai akun uji lokal; skenario tersebut belum disimpan sebagai test suite yang dapat diulang otomatis.
- Aset audio/video tidak disertakan. Guru perlu menyiapkan aset berlisensi dan takarir yang sesuai sebelum mengunggahnya.
- Hasil kuis belum menyediakan ekspor nilai massal bagi guru.
- Bundle p5.js untuk simulasi tetap besar dan memicu peringatan ukuran chunk Vite; halaman lain sudah memakai pemuatan route secara lazy.
