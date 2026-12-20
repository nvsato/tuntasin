# TUNTASIN — Atur Strategi, Tuntaskan Tugas

Aplikasi Web Progresif (PWA) *mobile-first* untuk membantu siswa kelas VIII SMP mengelola tugas sekolah, menentukan prioritas pengerjaan secara transparan, menyusun jadwal belajar, memantau progres, dan mendapatkan pengingat pintar.

## Fitur Utama

- **Masuk cukup dengan nama panggilan (Firebase Anonymous Authentication)**: tanpa email, tanpa kata sandi, dan tanpa formulir registrasi konvensional. Identitas utama dikelola otomatis melalui `UID` unik Firebase sehingga dua siswa dengan nama sama tidak akan mengalami konflik data. Sesi bertahan di browser/PWA yang sama melalui `browserLocalPersistence` + `onAuthStateChanged()`.
- **Beranda / Dashboard** dengan sapaan personal, ringkasan tugas, area perhatian khusus tugas mendesak/terlambat, jadwal hari ini, dan progres belajar.
- **Manajemen Tugas Lengkap**: tambah, edit, hapus, detail, ubah status, pencarian, filter mata pelajaran/status/kesulitan, dan urutan berdasarkan tenggat atau prioritas.
- **Tepat 4 Tingkat Kesulitan** (tanpa pilihan "Sedang"):
  1. **Sangat Mudah** (`very_easy` = 1)
  2. **Mudah** (`easy` = 2)
  3. **Sulit** (`hard` = 3)
  4. **Sangat Sulit** (`very_hard` = 4)
- **Rekomendasi Prioritas Transparan**:
  - Rumus: `P = (0.5 × D) + (0.3 × K) + (0.2 × E)` (rentang 1,00–4,00)
  - Kategori: **Prioritas Utama** (3,00–4,00), **Prioritas Berikutnya** (2,00–2,99), **Prioritas Rendah** (1,00–1,99)
  - Dilengkapi alasan bahasa Indonesia yang jelas, penanganan status khusus **Terlambat**, pemecahan seri (*tie-break*) tenggat terdekat, dan pengecualian tugas selesai dari daftar aktif.
- **Penyusunan Jadwal Belajar Otomatis**: harian & mingguan, pengaturan hari/jam/durasi sesi (default 45 menit) & istirahat (default 10 menit), pemecahan tugas panjang ke beberapa sesi, deteksi tabrakan jadwal, peringatan jika waktu tidak cukup, serta pengubahan manual.
- **Progres Belajar Aktual**: grafik donat persentase selesai, aktivitas 7 hari terakhir, progres per mata pelajaran, dan progres per 4 tingkat kesulitan.
- **Sistem Notifikasi & Pengingat**:
  - Foreground: toast interaktif + nada pengingat lembut berbasis Web Audio API (dengan tombol pratinjau).
  - Background: terintegrasi ke **satu Service Worker terpadu** (`/service-worker.js`) + Firebase Cloud Messaging (FCM) + Cloud Functions v2 scheduler (`functions/index.js`).
  - Pengaturan lengkap: pengingat tenggat (24 jam / 3 jam / 1 jam), peringatan prioritas utama, pengingat terlambat dengan jeda ulang, pengingat sesi belajar (10 menit sebelumnya), suara, getaran, dan jam tenang (default 22.00–06.00 WIB).
- **Kemampuan PWA & Offline**:
  - Dapat dipasang ke layar utama (*installable*), ikon 192×192, 512×512, dan maskable icon.
  - **Cakupan offline yang diimplementasikan**: caching *application shell* (HTML, CSS, JS, ikon, logo) dan halaman fallback `/offline.html`. Data pribadi Firestore **tidak** dicache di Service Worker demi keamanan & privasi.

---

## Struktur Proyek

```text
tuntasin/
├── index.html                  # Redirect otomatis sesuai sesi
├── manifest.webmanifest        # Konfigurasi PWA
├── service-worker.js           # SATU SW terpadu (PWA cache + FCM push handler)
├── offline.html                # Halaman fallback saat offline
├── firebase.json               # Konfigurasi Hosting, Firestore, Functions
├── firestore.rules             # Aturan keamanan Cloud Firestore
├── firestore.indexes.json      # Indeks komposit Firestore
├── pages/                      # login, register, dashboard, tasks, priority, schedule, progress, profile
├── css/                        # style.css, components.css, responsive.css
├── js/                         # firebase-config, priority, storage, auth, ui, tasks, schedule, progress, notifications, notification-settings, app
├── functions/                  # Cloud Functions v2 backend notification scheduler
└── assets/                     # Logo SVG dan ikon PNG PWA
```

---

## Status Saat Ini & Mode Uji Coba Lokal

Pada komputer ini, Node.js/npm/Firebase CLI belum terpasang sehingga proyek Firebase jarak jauh belum dapat dihubungkan secara otomatis.

- Sebelum `js/firebase-config.js` diisi, aplikasi berjalan jujur dalam **Mode Uji Coba Lokal** (`localStorage` di browser perangkat ini) dengan **banner pemberitahuan** di halaman autentikasi dan dalam aplikasi.
- Tidak ada data dummy yang dimasukkan otomatis.
- Pada mode lokal, semua fitur UI, autentikasi uji coba (kata sandi tetap di-hash SHA-256 dengan salt), tugas, prioritas, jadwal, progres, audio foreground, dan PWA dapat diuji langsung.
- Sinkronisasi cloud antarperangkat, reset kata sandi email, dan push notification saat aplikasi ditutup **baru aktif** setelah Firebase dikonfigurasi dan di-deploy.

---

## Langkah Menghubungkan Firebase (Manual)

### 1. Siapkan Prasyarat & Proyek Firebase
1. Pasang **Node.js LTS (v20+)** dari https://nodejs.org.
2. Buat proyek baru di [Firebase Console](https://console.firebase.google.com).
3. Aktifkan layanan berikut:
   - **Authentication** → Sign-in method → aktifkan **Anonymous** (atau deploy blok `auth.providers.anonymous: true` dari `firebase.json`). Jangan aktifkan Email/Password sebagai login utama.
   - **Cloud Firestore** → Create database → pilih lokasi terdekat (mis. `asia-southeast2` Jakarta).
   - **Cloud Messaging** → Project Settings → *Cloud Messaging* → *Web Push certificates* → klik **Generate key pair** (simpan **VAPID Key**).

> **Catatan Billing:**
> - Firebase Hosting, Authentication, Cloud Firestore (kuota gratis Spark), dan FCM Web Push tersedia pada paket gratis **Spark**.
> - **Cloud Functions for Firebase v2** dan **Cloud Scheduler** (untuk menjalankan `checkTuntasinReminders` setiap 5 menit saat aplikasi ditutup) **mewajibkan paket Blaze (Pay-as-you-go)**. Pastikan pemilik proyek menyetujui hal ini dan pasang *budget alert* di Google Cloud Console.

### 2. Isi Konfigurasi Frontend
Buka `js/firebase-config.js` lalu ganti semua nilai `REPLACE_WITH_...`:
- `FIREBASE_CONFIG`: salin dari Firebase Console → Project Settings → Your apps (Web App).
- `FCM_VAPID_KEY`: salin dari *Web Push certificates* yang dibuat di atas.

### 3. Deploy Aturan Keamanan, Indeks, Hosting, dan Functions
Jalankan di dalam folder `tuntasin/`:

```bash
# 1. Login Firebase CLI
npx -y firebase-tools@latest login

# 2. Hubungkan ke proyek Firebase Anda
npx -y firebase-tools@latest use --add

# 3. Pasang dependensi Cloud Functions
cd functions && npm install && cd ..

# 4. Deploy Auth config, Firestore rules, indexes, dan Hosting
npx -y firebase-tools@latest deploy --only auth,firestore,hosting

# 5. Deploy backend scheduler notifikasi (membutuhkan paket Blaze)
npx -y firebase-tools@latest deploy --only functions
```

---

## Batasan Teknis Notifikasi Web Push yang Perlu Diketahui

1. Ketepatan waktu pengingat background dipengaruhi oleh interval pemeriksaan scheduler backend (**setiap 5 menit**) dan ketersediaan jaringan/layanan push perangkat.
2. Audio khusus dari aplikasi hanya diputar di **foreground** (setelah ada interaksi pengguna). Saat aplikasi ditutup, suara mengikuti pengaturan sistem operasi, browser, dan mode *Do Not Disturb*.
3. Untuk menguji notifikasi background secara nyata, lakukan pengujian di perangkat smartphone sungguhan melalui URL **HTTPS** Firebase Hosting (bukan sekadar melihat toast foreground).
4. Pada iOS/Safari, Web Push PWA hanya berjalan jika aplikasi sudah ditambahkan ke layar utama (*Add to Home Screen*) pada iOS 16.4+.

---

## Pemulihan Akun & Keterbatasan Akun Anonim

- Akun anonim Firebase terikat pada sesi perangkat/browser yang digunakan.
- Tombol logout diam-diam dihilangkan; opsi **Akhiri Sesi & Mulai Identitas Baru** pada halaman Profil selalu menampilkan peringatan risiko kehilangan akses data.
- Arsitektur `users/{uid}` sudah disiapkan agar di masa mendatang akun anonim dapat ditautkan (*account linking*) ke metode login permanen tanpa memindahkan data tugas atau jadwal.

## Daftar Pengujian Autentikasi Anonim

1. Pengguna baru memasukkan nama panggilan → akun anonim dibuat (`signInAnonymously()`).
2. Profil tersimpan di `users/{uid}` dengan `uid`, `displayName`, `authType: "anonymous"`, `createdAt`, `updatedAt`, `lastLoginAt`.
3. Membuka kembali aplikasi langsung masuk ke Beranda tanpa meminta nama lagi (`onAuthStateChanged()`).
4. Mengubah nama panggilan di Profil tidak mengubah `uid` maupun kepemilikan tugas.
5. Dua pengguna dengan nama panggilan yang sama tetap terpisah penuh berdasarkan `uid` unik.
6. Data pengguna A tidak dapat dibaca/diubah akun B (`firestore.rules`).
7. Sesi tetap bertahan setelah tab/browser ditutup dan dibuka kembali, termasuk saat dipasang sebagai PWA.
8. Menghapus data/cache browser membuat sesi anonim terputus (pengguna akan membuat identitas baru saat masuk kembali).
