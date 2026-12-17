# Laporan Final EDUPHYS — Tahap 7

## Ringkasan

EDUPHYS tetap menggunakan React/Vite, Node.js/Express, dan MariaDB XAMPP. Pekerjaan final memusatkan route frontend secara lazy, memperbaiki status navigasi/autentikasi pada header, memperbaiki overflow simulasi pada layar kecil, menambah tes konsistensi grafik fisika, serta memvalidasi konfigurasi lokal, migrasi, role, kuis, laporan, dan keamanan.

Database yang diuji adalah `eduphys_db` pada MariaDB XAMPP 10.4.32. Tidak ada database yang direset dan tidak ada migration baru pada Tahap 7.

## Fitur dan perubahan kode

- Halaman React dimuat per route agar bundle awal lebih kecil.
- Header mengikuti navigasi setelah login/logout dan menutup menu ketika berpindah halaman.
- Grid halaman simulasi membatasi lebar kolom dengan benar pada perangkat kecil.
- Unit test memeriksa hasil grafik GLB, GLBB (termasuk berbalik arah), dan gerak parabola terhadap perhitungan yang sama dengan simulator.
- `CLIENT_ORIGIN` pada template environment disamakan dengan origin frontend lokal.
- Fitur tahap sebelumnya—autentikasi, materi, kuis, dashboard, kelas, laporan Excel, dan administrasi—dipertahankan.

### File yang dibuat atau diubah

- `client/src/App.jsx`
- `client/src/components/Layout.jsx`
- `client/src/pages/simulation.css`
- `client/test/physics.test.js`
- `server/.env.example`
- `README.md`
- `FINAL_REPORT.md`
- `server/.env` dibuat untuk lingkungan lokal saja, dengan secret acak; jangan dibagikan atau dipublikasikan.

Tidak ada perubahan pada berkas migrasi atau schema di Tahap 7.

## Database dan migration

Schema utama berada di `database/schema.sql`. Migration tambahan yang sudah tersedia:

1. `001_auth_security.sql`
2. `002_material_media.sql`
3. `003_quiz_lifecycle.sql`
4. `004_class_description.sql`
5. `005_class_membership_lifecycle.sql`

`npm run migrate --prefix server` dijalankan kembali terhadap MariaDB lokal dan berhasil menyelesaikan migration tanpa menghapus data. Database tetap `eduphys_db`; tidak ada perintah reset atau penghapusan data lama.

## Endpoint utama

| Area | Endpoint utama |
|---|---|
| Autentikasi | `/api/auth/register`, `/api/auth/verify-email`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/password/*`, `/api/auth/me` |
| Materi dan progres | `/api/materials`, `/api/student/progress`, `/api/student/materials/:id/progress` |
| Dashboard | `/api/student/dashboard`, `/api/teacher/dashboard`, `/api/admin/dashboard` |
| Kelas | `/api/teacher/classes`, `/api/teacher/classes/:id`, `/api/student/classes`, `/api/classes/join` |
| Laporan | `/api/teacher/classes/:id/report`, `/api/teacher/classes/:id/report.xlsx` |
| Kuis siswa | `/api/quizzes`, `/api/quizzes/:id/start`, `/api/quizzes/:id/attempts/:attemptId/answers`, `/api/quizzes/:id/attempts/:attemptId/submit`, `/api/student/attempts` |
| Pengelolaan kuis guru | `/api/teacher/questions`, `/api/teacher/quizzes` |
| Administrasi | `/api/admin/users`, `/api/admin/users/teachers`, `/api/admin/logs` |
| Kesehatan | `/api/health` |

Endpoint terproteksi memeriksa autentikasi, role, dan/atau kepemilikan data pada backend sesuai fungsinya.

## Pengujian dan hasil

| Pemeriksaan | Hasil |
|---|---|
| Unit test frontend | Lulus: 19/19 |
| Unit test backend | Lulus: 10/10 |
| Production build frontend | Lulus |
| Audit dependency production client dan server | 0 vulnerability ditemukan |
| Migration terhadap MariaDB XAMPP | Lulus; dapat dijalankan ulang tanpa menghapus data |
| API health dan frontend lokal | API `200`/status `ok`; halaman frontend `200` |
| Alur role dan API | Guest, siswa, guru, dan admin diuji; termasuk akses kuis, dashboard, kelas, administrasi, dan batas kepemilikan |
| Kuis di browser | Pembuatan/penerbitan kuis oleh guru, pengerjaan siswa, penyembunyian kunci sebelum submit, serta nilai dan pembahasan sesudah submit terverifikasi |
| XLSX | HTTP `200`, MIME Excel, struktur ZIP/workbook valid, dan data laporan ditemukan pada worksheet |
| Responsivitas browser | Halaman publik dan dashboard role diuji pada lebar 360, 768, dan 1366 px; overflow horizontal simulasi diperbaiki |
| Contoh soal | Penyelesaian contoh GLB ditampilkan ketika diminta; substitusi menghasilkan 12 m |
| Perhitungan fisika | GLB 5 m/s = 18 km/jam; GLBB berbalik arah memberi perpindahan 30 m, jarak 50 m, dan waktu kecepatan nol 4 s; unit test juga mencakup GLB, GLBB, parabola, dan sampel grafik |

Harness integrasi API sebelumnya melaporkan 30/31 assertion karena assertion XLSX membaca respons biner sebagai teks. Pemeriksaan susulan yang menggunakan byte/ZIP memverifikasi respons XLSX dan isi worksheet. Harness awal tidak dijalankan ulang secara keseluruhan setelah koreksi, sehingga angka 30/31 tetap dicatat di sini alih-alih mengklaim hasil 31/31.

## Build dan optimasi

Build Vite selesai dengan sukses. Bundle entry utama berukuran sekitar 255.90 kB (86.39 kB gzip); pemuatan per route membatasi JavaScript awal. Chunk simulasi p5.js masih 1,071.31 kB (271.10 kB gzip), sehingga Vite mengeluarkan peringatan chunk besar. Ada juga peringatan bundler bahwa directive `use client` dari React Router diabaikan. Keduanya bukan kegagalan build dan belum dihilangkan.

## Keamanan

- Security review terhadap perubahan yang ditinjau tidak menemukan kerentanan yang dapat dilaporkan.
- Audit dependency production client dan server tidak menemukan vulnerability.
- Secret tidak dicantumkan dalam laporan. `server/.env` lokal memakai JWT secret acak dan mode email disabled.
- Endpoint health, migrasi, alur autentikasi/role, kepemilikan data, kerahasiaan kunci kuis, validasi media, dan respons ekspor diuji melalui unit, API, atau browser sesuai skenario.

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| — | — | — | — | Tidak ada kerentanan yang ditemukan pada perubahan yang ditinjau | — |

## Kendala dan langkah manual

- SMTP belum dikonfigurasi. `EMAIL_MODE=disabled` sengaja tidak berpura-pura mengirim email; registrasi/verifikasi, reset password, dan pembuatan akun guru yang membutuhkan email perlu SMTP untuk demonstrasi end-to-end.
- Akun demo Teacher/Admin kini tersedia hanya melalui seeder lokal development yang ditambahkan setelah laporan Tahap 7; lihat bagian akun demo pada `README.md`. Tidak ada seeding otomatis di produksi.
- Verifikasi dilakukan pada MariaDB XAMPP lokal 10.4.32. SMTP nyata, deployment produksi, dan versi database lain belum diuji.
- Uji integrasi live memakai fixture lokal yang sudah dibersihkan setelah pengujian. Skenario live tersebut belum dikemas sebagai satu test suite yang dapat diulang otomatis.
- Bundle p5.js besar dan menghasilkan peringatan ukuran; pertimbangkan optimasi terpisah bila waktu muat simulasi menjadi kendala.
- Workspace ini tidak memiliki metadata Git, sehingga ringkasan file perubahan disusun dari file yang diedit langsung, bukan dari `git diff`.

## Menjalankan aplikasi

1. Jalankan layanan MariaDB dari XAMPP dan pastikan database `eduphys_db` tersedia. Periksa versi dengan `SELECT VERSION();`.
2. Pastikan `server/.env` tersedia. Jika belum, salin `server/.env.example`, lalu isi kredensial lokal, secret JWT acak minimal 32 karakter, serta origin frontend. Jangan mengganti `.env` pengguna yang sudah ada.
3. Atur SMTP sesuai panduan pada `README.md` jika ingin menguji alur email; tanpa SMTP, gunakan mode `disabled`.
4. Jika membuat database baru, impor `database/schema.sql`. Jalankan migration tambahan:

   ```powershell
   npm run migrate --prefix server
   ```

5. Dari root proyek jalankan:

   ```powershell
   npm run dev
   ```

6. Buka frontend di `http://localhost:5173`; backend tersedia di `http://localhost:4000/api/health`.
7. Jalankan test dan build:

   ```powershell
   npm test --prefix client
   npm test --prefix server
   npm run build --prefix client
   ```

Proses backend dan Vite yang digunakan untuk verifikasi final telah dihentikan setelah pemeriksaan.

## Addendum — Login multi-role dan akun demo lokal

Perubahan berikutnya menambahkan pilihan role Student/Teacher/Admin sebelum form login. API login memerlukan nilai role yang dipilih, memvalidasi kredensial bcrypt terlebih dahulu, lalu membandingkan pilihan dengan role pengguna dari database. Guard frontend memeriksa `/api/auth/me` sebelum merender dashboard dan kuis yang dilindungi; otorisasi endpoint tetap menggunakan role terkini dari database.

Seeder `server/src/seedDemoAccounts.js` hanya berjalan saat `NODE_ENV=development`, mengambil kata sandi dari environment, membuat hash bcrypt, membuat akun Teacher/Admin jika email belum ada, serta melewati akun lama tanpa mengubahnya. Tidak ada perubahan schema/migration atau akun Student permanen.

File tambahan yang diubah/dibuat: `client/src/pages/OtherPages.jsx`, `client/src/pages/auth.css`, `client/src/components/Layout.jsx`, `client/src/components/layout.css`, `client/src/App.jsx`, `server/src/routes/auth.js`, `server/src/security/loginRole.js`, `server/src/security/loginRole.test.js`, `server/src/seedDemoAccounts.js`, dan `server/package.json`; dokumentasi login/seeder diperbarui pada `README.md`.

Verifikasi setelah addendum: frontend 19/19, backend 12/12, build produksi berhasil; 22/22 skenario API live mencakup login seluruh role (Student memakai fixture sementara), password/role salah, akun nonaktif, dashboard lintas role, sesi tanpa login, logout, dan status SMTP. Audit dependency production client/server menemukan 0 vulnerability. Seeder diuji berhasil membuat dua akun demo, melewati keduanya saat dijalankan ulang, dan menolak mode produksi. Browser menguji pilihan role, menu role, login Teacher/Admin/Student, akses publik guest, redirect role lintas dashboard, serta login mobile tanpa overflow pada 360 px. Fixture Student sementara dihapus setelah tes.

Entry bundle final sekitar 258.26 kB (87.07 kB gzip); chunk p5.js simulasi tetap 1,071.31 kB dan Vite masih memberi peringatan ukuran chunk. Build sukses; peringatan chunk besar dan directive React Router `use client` tetap menjadi catatan.

Kredensial login demo ada di `README.md` untuk pengujian lokal saja. Registrasi Student tetap memerlukan layanan SMTP aktif; dalam lingkungan ini mode email nonaktif sehingga endpoint registrasi menolak pembuatan akun dengan status `503`.
