/**
 * TUNTASIN — Modul Autentikasi Anonim (Name-Only Entry) & Proteksi Halaman
 * ---------------------------------------------------------------------------
 * Siswa cukup memasukkan nama panggilan sekali tanpa email/password.
 * Identitas utama pengguna dikelola otomatis melalui UID unik Firebase
 * Anonymous Authentication (bukan nama panggilan).
 *
 * Kesiapan masa depan (Account Linking):
 * Arsitektur UID-first memungkinkan akun anonim ditautkan ke Google / metode
 * lain melalui linkWithPopup() atau linkWithCredential() tanpa memindahkan data.
 */

import {
  getCurrentUser,
  startWithDisplayName,
  clearCurrentSession,
} from './storage.js';
import { confirmDialog, showToast } from './ui.js';

export const ACCOUNT_LINKING_AVAILABLE = false;

/**
 * Wajibkan pengguna sudah memiliki sesi (UID valid) sebelum mengakses halaman pribadi.
 */
export async function requireAuth() {
  const user = await getCurrentUser();
  if (!user || !user.uid) {
    window.location.replace('/pages/login.html');
    return null;
  }
  return user;
}

/**
 * Jika pengguna yang kembali masih memiliki sesi valid, langsung ke Beranda
 * tanpa meminta nama panggilan lagi.
 */
export async function redirectIfAuthenticated() {
  const user = await getCurrentUser();
  if (user && user.uid) {
    window.location.replace('/pages/dashboard.html');
    return true;
  }
  return false;
}

export function mapAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/operation-not-allowed') {
    return 'Anonymous Sign-In belum diaktifkan di Firebase Console (Authentication > Sign-in method > Anonymous).';
  }
  if (code === 'auth/admin-restricted-operation') {
    return 'Pembuatan akun anonim sedang dibatasi oleh pengaturan proyek Firebase.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Koneksi internet bermasalah. Periksa jaringan kamu lalu coba lagi.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Terlalu banyak percobaan dalam waktu singkat. Tunggu sebentar lalu coba lagi.';
  }
  return err?.message || 'Terjadi kendala saat menyiapkan akun belajarmu.';
}

/**
 * Mengakhiri sesi akun anonim HANYA setelah konfirmasi peringatan yang jelas
 * karena akun anonim yang belum ditautkan dapat kehilangan akses ke data lama.
 */
export async function handleStartNewIdentity(userMode = 'firebase') {
  const isLocal = userMode === 'local';
  const confirmed = await confirmDialog({
    title: 'Mulai sesi baru?',
    message: isLocal
      ? 'Pada Mode Uji Coba Lokal, berpindah ke sesi baru akan memutuskan akses cepat ke profil simulasi saat ini di browser ini. Lanjutkan?'
      : 'Akun kamu saat ini menggunakan akses anonim yang terikat pada perangkat/browser ini dan belum ditautkan. Jika sesi diakhiri, kamu dapat kehilangan akses ke tugas dan jadwal lamamu. Tetap lanjutkan?',
    confirmLabel: 'Ya, Mulai Sesi Baru',
    cancelLabel: 'Tetap Gunakan Akun Ini',
    danger: true,
  });

  if (!confirmed) return false;
  await clearCurrentSession();
  showToast({ title: 'Sesi diakhiri', message: 'Silakan masukkan nama untuk memulai sesi baru.', type: 'info' });
  setTimeout(() => {
    window.location.replace('/pages/login.html');
  }, 300);
  return true;
}

export { startWithDisplayName };
