/**
 * TUNTASIN — Bootstrap Aplikasi & Registrasi Satu Service Worker Terpadu
 */

let swRegistrationPromise = null;
let deferredInstallPrompt = null;

/**
 * Mendaftarkan SATU Service Worker (/service-worker.js) untuk caching PWA
 * sekaligus penanganan notifikasi background (FCM Web Push).
 * Tidak mendaftarkan firebase-messaging-sw.js terpisah agar tidak bentrok.
 */
export function registerUnifiedServiceWorker() {
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);
  if (swRegistrationPromise) return swRegistrationPromise;

  swRegistrationPromise = navigator.serviceWorker
    .register('/service-worker.js', { scope: '/' })
    .then((reg) => reg)
    .catch((err) => {
      console.warn('Service Worker gagal didaftarkan:', err);
      return null;
    });

  return swRegistrationPromise;
}

/**
 * Menangkap event pemasangan PWA (beforeinstallprompt) agar pengguna
 * dapat memasang Tuntasin langsung dari tombol di halaman Profil / Beranda.
 */
export function setupInstallPrompt(onAvailable) {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (typeof onAvailable === 'function') onAvailable(true);
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (typeof onAvailable === 'function') onAvailable(false);
  });
}

export async function triggerInstallPrompt() {
  if (!deferredInstallPrompt) return { outcome: 'unavailable' };
  deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  return choice;
}

export function isStandalonePwa() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

// Daftarkan Service Worker secara otomatis saat halaman dimuat
if (typeof window !== 'undefined') {
  window.addEventListener('load', () => {
    registerUnifiedServiceWorker();
  });
}
