/**
 * TUNTASIN — Modul Notifikasi Foreground, Audio, & Registrasi Web Push (FCM)
 * ---------------------------------------------------------------------------
 * Catatan penting:
 * - Pengingat background saat aplikasi ditutup dikirim oleh backend scheduler
 *   (functions/index.js) melalui Firebase Cloud Messaging (FCM) ke Service
 *   Worker tunggal (/service-worker.js).
 * - Modul ini TIDAK menggunakan setTimeout/setInterval sebagai satu-satunya
 *   pengingat deadline agar tidak menyesatkan pengguna.
 */

import {
  APP_TIMEZONE,
  FCM_VAPID_KEY,
  isFirebaseConfigured,
  isVapidConfigured,
  getMessagingModule,
} from './firebase-config.js';
import {
  getNotificationSettings,
  saveDeviceToken,
  removeDeviceToken,
} from './storage.js';
import { registerUnifiedServiceWorker } from './app.js';
import { showToast } from './ui.js';

const DEVICE_ID_KEY = 'tuntasin_device_id_v1';

export function getDeviceId() {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? `dev_${crypto.randomUUID().slice(0, 14)}`
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

export const SOUND_TONES = [
  { code: 'gentle', label: 'Lembut (Dua Nada)' },
  { code: 'chime', label: 'Lonceng Ringan' },
  { code: 'pop', label: 'Ketukan Halus' },
];

let audioCtx = null;

function getAudioContext() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Memutar nada pengingat singkat & ramah telinga di foreground menggunakan Web Audio API.
 * Menghormati kebijakan autoplay browser (harus didahului interaksi pengguna).
 */
export function playReminderTone(toneCode = 'gentle') {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    const now = ctx.currentTime;

    const playNote = (freq, startOffset, duration, peak = 0.12) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peak, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (toneCode === 'chime') {
      playNote(587.33, 0, 0.25, 0.1);
      playNote(880, 0.16, 0.35, 0.09);
      playNote(1174.66, 0.32, 0.45, 0.07);
    } else if (toneCode === 'pop') {
      playNote(523.25, 0, 0.14, 0.12);
      playNote(659.25, 0.11, 0.18, 0.1);
    } else {
      // gentle
      playNote(523.25, 0, 0.24, 0.1);
      playNote(659.25, 0.18, 0.38, 0.09);
    }
    return true;
  } catch {
    return false;
  }
}

export function getNotificationCapability() {
  const supported = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
  const permission = 'Notification' in window ? Notification.permission : 'unsupported';
  return {
    supported,
    permission,
    firebaseReady: isFirebaseConfigured(),
    vapidReady: isVapidConfigured(),
  };
}

/**
 * Mengecek apakah waktu sekarang sedang berada dalam jam tenang (WIB).
 */
export function isInQuietHours(settings, dateObj = new Date()) {
  if (!settings?.quietHoursEnabled) return false;
  const hhmm = new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dateObj);
  const toMin = (str) => {
    const [h, m] = String(str || '00:00').split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const nowMin = toMin(hhmm);
  const startMin = toMin(settings.quietStart || '22:00');
  const endMin = toMin(settings.quietEnd || '06:00');
  if (startMin === endMin) return false;
  if (startMin < endMin) return nowMin >= startMin && nowMin < endMin;
  // Melewati tengah malam (mis. 22:00 -> 06:00)
  return nowMin >= startMin || nowMin < endMin;
}

/**
 * Meminta izin notifikasi dan mendaftarkan token perangkat ke FCM jika siap.
 * Dipanggil hanya dari aksi tombol pengguna.
 */
export async function enablePushNotifications(uid) {
  const cap = getNotificationCapability();
  if (!cap.supported) {
    return { ok: false, reason: 'Perangkat atau browser ini belum mendukung notifikasi push web.' };
  }
  if (cap.permission === 'denied') {
    return {
      ok: false,
      reason:
        'Izin notifikasi sebelumnya ditolak. Kamu bisa mengaktifkannya kembali lewat pengaturan izin situs di browser.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      reason: 'Izin notifikasi belum diaktifkan. Pengingat tetap tampil di dalam Beranda.',
    };
  }

  if (!cap.firebaseReady || !cap.vapidReady) {
    return {
      ok: true,
      mode: 'permission-only',
      message:
        'Izin browser aktif, tetapi Firebase/VAPID Key belum dikonfigurasi sehingga pengingat latar belakang belum dapat dikirim.',
    };
  }

  try {
    const swReg = await registerUnifiedServiceWorker();
    const fcm = await getMessagingModule();
    if (!fcm) {
      return {
        ok: false,
        reason: 'Firebase Cloud Messaging tidak didukung pada browser ini.',
      };
    }
    const token = await fcm.msgMod.getToken(fcm.messaging, {
      vapidKey: FCM_VAPID_KEY,
      serviceWorkerRegistration: swReg || undefined,
    });
    if (!token) {
      return { ok: false, reason: 'Token notifikasi perangkat belum berhasil didapatkan.' };
    }
    const deviceId = getDeviceId();
    await saveDeviceToken(uid, deviceId, {
      token,
      platform: /Android/i.test(navigator.userAgent)
        ? 'Android Web'
        : /iPhone|iPad/i.test(navigator.userAgent)
          ? 'iOS Web'
          : 'Desktop Web',
      userAgentShort: navigator.userAgent.slice(0, 120),
      enabled: true,
    });
    return {
      ok: true,
      mode: 'fcm',
      message: 'Notifikasi perangkat berhasil diaktifkan dan siap menerima pengingat.',
    };
  } catch (err) {
    return {
      ok: false,
      reason: err?.message || 'Gagal menghubungkan perangkat ke layanan pengingat.',
    };
  }
}

export async function disableDevicePush(uid) {
  const deviceId = getDeviceId();
  await removeDeviceToken(uid, deviceId);
  return true;
}

/**
 * Menangani pesan FCM saat aplikasi sedang terbuka (foreground).
 */
export async function attachForegroundMessageListener(uid) {
  if (!isFirebaseConfigured()) return;
  try {
    const fcm = await getMessagingModule();
    if (!fcm) return;
    const settings = await getNotificationSettings(uid);

    fcm.msgMod.onMessage(fcm.messaging, (payload) => {
      if (!settings.enabled) return;
      const urgency = payload.data?.urgency || 'info';
      const inQuiet = isInQuietHours(settings);
      if (inQuiet && !(urgency === 'danger' && settings.allowCriticalInQuietHours)) {
        return;
      }

      const title = payload.notification?.title || payload.data?.title || 'Pengingat Tuntasin';
      const body = payload.notification?.body || payload.data?.body || '';
      const targetUrl = payload.data?.url || '/pages/tasks.html';

      if (settings.foregroundSound) {
        playReminderTone(settings.soundTone || 'gentle');
      }

      showToast({
        title,
        message: body,
        type: urgency === 'danger' ? 'danger' : urgency === 'warning' ? 'warning' : 'info',
        actionLabel: 'Lihat Tugas',
        onAction: () => {
          window.location.href = targetUrl;
        },
        duration: 7000,
      });
    });
  } catch {
    // Abaikan jika browser tidak mendukung FCM
  }
}
