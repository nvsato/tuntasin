/**
 * TUNTASIN — Konfigurasi Firebase Modular SDK
 * ---------------------------------------------------------------------------
 * Ganti nilai placeholder di bawah dengan konfigurasi proyek Firebase Web Anda
 * dari Firebase Console > Project Settings > General > Your apps (Web).
 *
 * Catatan keamanan:
 * - Konfigurasi web Firebase (apiKey, authDomain, projectId, dll.) aman
 *   berada di sisi klien dan bukan secret backend.
 * - JANGAN PERNAH meletakkan Service Account Key / private key di folder ini.
 * - Keamanan data dijaga oleh Cloud Firestore Security Rules (firestore.rules).
 */

export const FIREBASE_CONFIG = {
  apiKey: 'REPLACE_WITH_FIREBASE_API_KEY',
  authDomain: 'REPLACE_WITH_PROJECT_ID.firebaseapp.com',
  projectId: 'REPLACE_WITH_PROJECT_ID',
  storageBucket: 'REPLACE_WITH_PROJECT_ID.firebasestorage.app',
  messagingSenderId: 'REPLACE_WITH_MESSAGING_SENDER_ID',
  appId: 'REPLACE_WITH_APP_ID',
};

/**
 * Web Push Certificate (VAPID Key) untuk Firebase Cloud Messaging.
 * Didapat dari: Firebase Console > Project Settings > Cloud Messaging >
 * Web configuration > Web Push certificates > Generate key pair.
 */
export const FCM_VAPID_KEY = 'REPLACE_WITH_FCM_VAPID_KEY';

export const APP_TIMEZONE = 'Asia/Jakarta';
export const FIREBASE_SDK_VERSION = '11.0.2';

/**
 * Mengecek apakah proyek Firebase sudah dikonfigurasi dengan nilai nyata.
 */
export function isFirebaseConfigured() {
  const values = [
    FIREBASE_CONFIG.apiKey,
    FIREBASE_CONFIG.projectId,
    FIREBASE_CONFIG.appId,
    FIREBASE_CONFIG.messagingSenderId,
  ];
  return values.every((v) => typeof v === 'string' && v.trim() !== '' && !v.includes('REPLACE_WITH_'));
}

export function isVapidConfigured() {
  return (
    typeof FCM_VAPID_KEY === 'string' &&
    FCM_VAPID_KEY.trim() !== '' &&
    !FCM_VAPID_KEY.includes('REPLACE_WITH_')
  );
}

let firebaseServicesPromise = null;

/**
 * Memuat Firebase Modular SDK secara lazy dari CDN resmi Google hanya ketika
 * konfigurasi proyek sudah tersedia.
 */
export async function getFirebaseServices() {
  if (!isFirebaseConfigured()) return null;
  if (firebaseServicesPromise) return firebaseServicesPromise;

  firebaseServicesPromise = (async () => {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
    const [appMod, authMod, dbMod] = await Promise.all([
      import(`${base}/firebase-app.js`),
      import(`${base}/firebase-auth.js`),
      import(`${base}/firebase-firestore.js`),
    ]);

    const app = appMod.getApps().length
      ? appMod.getApp()
      : appMod.initializeApp(FIREBASE_CONFIG);
    const auth = authMod.getAuth(app);
    // Pastikan sesi autentikasi anonim bertahan di browser/PWA yang sama
    if (typeof authMod.setPersistence === 'function' && authMod.browserLocalPersistence) {
      await authMod.setPersistence(auth, authMod.browserLocalPersistence).catch(() => {});
    }
    const db = dbMod.getFirestore(app);

    return {
      app,
      auth,
      db,
      sdk: {
        auth: authMod,
        firestore: dbMod,
      },
    };
  })();

  return firebaseServicesPromise;
}

/**
 * Memuat modul Firebase Cloud Messaging hanya ketika dibutuhkan dan didukung browser.
 */
export async function getMessagingModule() {
  const services = await getFirebaseServices();
  if (!services) return null;
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
  const msgMod = await import(`${base}/firebase-messaging.js`);
  const supported = await msgMod.isSupported().catch(() => false);
  if (!supported) return null;
  const messaging = msgMod.getMessaging(services.app);
  return { messaging, msgMod };
}
