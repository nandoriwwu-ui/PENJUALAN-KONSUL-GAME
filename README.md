# GameStore — Sistem Informasi Penjualan Konsol Game

Aplikasi web untuk latihan/project Cloud Computing. Dibangun dengan HTML, CSS, JavaScript, Supabase (Auth + PostgreSQL), Git, GitHub, dan GitHub Pages.

## 1. Fitur
- Login administrator menggunakan Supabase Auth (akun dibuat terlebih dahulu melalui dashboard Supabase).
- Dashboard: jumlah produk, stok, transaksi, omzet, transaksi terbaru, dan stok menipis.
- Data barang: tambah, lihat, cari, edit, hapus.
- Transaksi: keranjang belanja, pelanggan, metode pembayaran, hitung total, simpan transaksi, dan pengurangan stok otomatis.
- Riwayat: pencarian transaksi dan detail item.
- Laporan: rekap transaksi, omzet, rata-rata transaksi, dan cetak browser.
- Tampilan responsif untuk desktop dan ponsel.

## 2. Struktur folder
```text
GameStore-Lengkap/
├── index.html       # Struktur halaman dan komponen aplikasi
├── style.css        # Seluruh desain dan tampilan responsif
├── config.js        # URL dan anon/public key Supabase
├── app.js           # Logika login, CRUD, transaksi, laporan
├── supabase.sql     # Tabel, index, RLS, dan fungsi transaksi
└── README.md        # Petunjuk instalasi dan deployment
```
Semua file frontend harus berada dalam satu folder yang sama.

## 3. Menyiapkan Supabase
1. Buka https://supabase.com/ dan login.
2. Klik **New project**. Beri nama `GameStore`, buat database password yang kuat, dan pilih region yang tersedia paling dekat.
3. Tunggu project selesai dibuat.
4. Buka **SQL Editor** > **New query**.
5. Buka file `supabase.sql` pada folder ini, salin semua isinya, tempel ke SQL Editor, lalu klik **Run**.
6. Pastikan tabel `products`, `transactions`, dan `transaction_items` terbentuk melalui menu **Table Editor**.
7. (Opsional) Masukkan contoh barang dengan menghapus tanda komentar pada bagian contoh data di paling bawah `supabase.sql`, kemudian jalankan perintah INSERT satu kali.
8. Buka **Project Settings** > **API** atau **API Keys**. Salin **Project URL** dan **anon/public key**.
9. Jangan pernah memakai `service_role` key atau secret key di frontend.

## 4. Mengisi konfigurasi
1. Buka `config.js` di VS Code.
2. Ganti nilai `GAMESTORE_SUPABASE_URL` dengan Project URL Supabase.
3. Ganti nilai `GAMESTORE_SUPABASE_ANON_KEY` dengan anon/public key.
4. Simpan file dengan Ctrl+S.

Contoh format (hanya contoh, bukan kredensial sungguhan):
```js
window.GAMESTORE_SUPABASE_URL = "https://project-ref.supabase.co";
window.GAMESTORE_SUPABASE_ANON_KEY = "eyJhbGciOi...";
```

## 5. Mengaktifkan autentikasi
1. Di Supabase buka **Authentication** > **Providers** > **Email**.
2. Pastikan Email provider aktif.
3. Atur **Confirm email** sesuai kebutuhan. Jika aktif, pengguna harus mengklik tautan verifikasi email sebelum login. Untuk latihan lokal, pengaturan dapat disesuaikan; jangan mematikan verifikasi untuk aplikasi publik tanpa mempertimbangkan keamanan.
4. Buat akun administrator melalui **Authentication > Users > Add user** di dashboard Supabase.
5. Masukkan email `marioriwu4@gmail.com` dan password pilihan Anda, lalu buat/konfirmasi user.
6. Login dari aplikasi menggunakan akun tersebut.

Catatan: halaman pendaftaran tersedia untuk kebutuhan tugas/demo. Untuk aplikasi produksi, batasi pendaftaran publik setelah administrator resmi dibuat.

## 6. Menjalankan di komputer
Cara yang disarankan:
1. Instal Visual Studio Code: https://code.visualstudio.com/
2. Buka folder project melalui **File > Open Folder**.
3. Instal ekstensi **Live Server**.
4. Klik kanan `index.html` > **Open with Live Server**.
5. Browser membuka aplikasi. Daftarkan akun, login, lalu uji menu.
Jangan membuka HTML dengan alamat `file://`; gunakan server lokal.

## 7. Uji fitur
1. Login.
2. Buka **Data Barang**, isi nama, kategori, harga, stok, lalu simpan.
3. Edit produk dan pastikan data berubah.
4. Gunakan pencarian produk.
5. Buat transaksi dengan memilih produk dan jumlah.
6. Simpan transaksi; aplikasi memanggil fungsi database `create_sale`.
7. Pastikan stok berkurang.
8. Buka **Riwayat Transaksi** dan lihat detail transaksi.
9. Buka **Laporan Penjualan** dan coba tombol Cetak laporan.

## 8. Upload ke GitHub
### A. Siapkan Git
1. Buat/login akun di https://github.com/
2. Instal Git: https://git-scm.com/downloads
3. Buka Git Bash atau terminal VS Code.
4. Atur nama dan email Git:
```bash
git config --global user.name "Nama Anda"
git config --global user.email "email-anda@example.com"
```

### B. Buat repository
1. Di GitHub klik **New repository**.
2. Nama: `gamestore-konsol`.
3. Pilih **Public** untuk memudahkan GitHub Pages pada akun/konfigurasi yang mendukungnya.
4. Jangan centang README, .gitignore, atau license jika sudah ada file lokal.
5. Klik **Create repository**.

### C. Push file aplikasi
Buka terminal pada folder `GameStore-Lengkap`, jalankan satu per satu:
```bash
git init
git add .
git commit -m "Upload aplikasi GameStore"
git branch -M main
git remote add origin https://github.com/USERNAME/gamestore-konsol.git
git push -u origin main
```
Ganti `USERNAME` dengan username GitHub Anda. Jika diminta login, ikuti autentikasi browser/Git Credential Manager. Jika remote `origin` sudah pernah dibuat, gunakan `git remote set-url origin https://github.com/USERNAME/gamestore-konsol.git`.

Setelah push berhasil, refresh halaman repository dan pastikan file `index.html`, `style.css`, `config.js`, `app.js`, dan `supabase.sql` terlihat.

## 9. Hosting dengan GitHub Pages
1. Buka repository di GitHub.
2. Klik **Settings** > **Pages**.
3. Pada **Build and deployment**, pilih **Deploy from a branch**.
4. Branch pilih `main`, folder pilih `/ (root)`.
5. Klik **Save**.
6. Tunggu proses deployment. GitHub menampilkan alamat situs, umumnya:
   `https://USERNAME.github.io/gamestore-konsol/`
7. Buka alamat tersebut. Jika belum tampil, tunggu beberapa menit dan periksa tab **Actions** untuk status deployment.

## 10. Memperbarui aplikasi
Setelah mengubah file lokal:
```bash
git add .
git commit -m "Perbarui aplikasi GameStore"
git push
```
GitHub Pages akan melakukan deployment ulang.

## 11. Keamanan dan batasan penting
- Project URL dan anon/public key digunakan di browser. Ini normal untuk Supabase, tetapi tabel wajib dilindungi RLS.
- Jangan mengunggah `service_role` key, secret key, atau password database ke GitHub.
- Kebijakan produk pada contoh ini mengizinkan semua akun yang sudah login mengelola produk. Jika beberapa admin berbagi satu toko, kebijakan ini membuat produk terlihat bersama. Untuk sistem multi-toko/role produksi, tambahkan tabel organisasi dan aturan RLS berdasarkan peran.
- Transaksi dan pengurangan stok dijalankan dalam satu fungsi database agar konsisten.
- Riwayat pada aplikasi mengambil maksimal 500 transaksi terbaru untuk ringkasan/laporan sederhana.
- GitHub Pages hanya menyajikan frontend statis. Supabase menjalankan autentikasi dan database.
- Aplikasi ini adalah project pembelajaran, bukan sistem kasir produksi yang sudah diaudit. Untuk operasional nyata perlu pengaturan role, backup, audit log, validasi tambahan, dan kebijakan pendaftaran akun yang lebih ketat.


## 12. Akun login administrator yang diminta
Aplikasi sudah mengisi otomatis kolom email `marioriwu4@gmail.com` dan menyembunyikan pendaftaran publik. Demi keamanan, password **tidak ditanam di HTML/JavaScript dan tidak disimpan di GitHub**.

Akun Supabase Auth harus dibuat pada project Supabase milik Anda:
1. Buka **Supabase > Authentication > Users**.
2. Klik **Add user** / **Create new user**.
3. Masukkan email `marioriwu4@gmail.com`.
4. Masukkan password yang Anda tentukan sendiri (gunakan password kuat dan jangan bagikan ke orang lain).
5. Jika tersedia, aktifkan **Auto Confirm User** / tandai email sebagai terverifikasi untuk akun administrator yang Anda buat sendiri.
6. Simpan user.
7. Pastikan `config.js` sudah berisi Project URL dan anon/public key project yang sama.
8. Buka aplikasi, masukkan email yang sudah terisi dan password akun yang dibuat, lalu klik **Masuk ke aplikasi**.

**Penting:** file ZIP ini tidak dapat membuat akun di Supabase secara otomatis karena akun berada di project Supabase milik Anda. Saya juga tidak memiliki akses ke project tersebut. Jangan mengirim password, service_role key, atau database password kepada siapa pun. Jika password yang tadi Anda tulis dipakai juga di layanan lain, segera ganti.


## 13. Jika repository GitHub Anda SUDAH ADA
Tidak perlu membuat repository baru. Setelah ZIP diekstrak:
1. Buka folder `GameStore-Lengkap` di VS Code.
2. Buka **Terminal > New Terminal**.
3. Periksa apakah folder sudah terhubung ke remote:
   ```bash
   git remote -v
   ```
4. Jika belum ada remote, tambahkan URL repository Anda:
   ```bash
   git remote add origin https://github.com/USERNAME/NAMA-REPOSITORY.git
   ```
   Ganti URL tersebut dengan URL repository yang sudah Anda miliki.
5. Jika remote `origin` sudah ada tetapi salah:
   ```bash
   git remote set-url origin https://github.com/USERNAME/NAMA-REPOSITORY.git
   ```
6. Simpan dan kirim file:
   ```bash
   git add .
   git commit -m "Pasang aplikasi GameStore"
   git branch -M main
   git push -u origin main
   ```
   Jika repository GitHub sudah memiliki commit/file berbeda, Git dapat menolak push. Jangan gunakan `--force` sembarangan; sinkronkan dulu dengan `git pull --rebase origin main`, selesaikan konflik jika ada, lalu push.

## 14. Pengaturan URL GitHub Pages di Supabase
Setelah GitHub Pages aktif, catat alamat situs yang diberikan GitHub, misalnya `https://USERNAME.github.io/NAMA-REPOSITORY/`. Di Supabase buka **Authentication > URL Configuration**:
- **Site URL**: isi alamat GitHub Pages.
- **Redirect URLs**: tambahkan alamat GitHub Pages tersebut.
Simpan perubahan. Jika aplikasi tidak menggunakan alur email confirmation/redirect, pengaturan ini tetap berguna untuk konfigurasi autentikasi.

## 15. Hal yang belum dapat diisi otomatis dari file ZIP
File ZIP tidak bisa terhubung ke akun GitHub atau project Supabase sebelum URL repository dan kredensial project milik Anda tersedia. Di `config.js`, ganti:
- `https://GANTI-PROJECT-REF.supabase.co` dengan Project URL.
- `GANTI-DENGAN-ANON-PUBLIC-KEY` dengan anon/public key.
Jangan pernah menaruh password akun, database password, `service_role` key, atau secret key di file frontend/GitHub.
