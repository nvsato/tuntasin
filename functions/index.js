/**
 * TUNTASIN — Cloud Functions v2 Backend Notification Scheduler
 * ---------------------------------------------------------------------------
 * Memeriksa tugas & jadwal belajar setiap 5 menit (zona Asia/Jakarta) dan
 * mengirimkan Web Push Notification melalui Firebase Cloud Messaging (FCM).
 *
 * CATATAN BILLING:
 * - Cloud Functions for Firebase v2 dan Cloud Scheduler membutuhkan paket
 *   Firebase Blaze (Pay-as-you-go), meski kuota gratis bulanan biasanya cukup
 *   untuk skala uji coba/sekolah kecil.
 *
 * JAMINAN KEANDALAN:
 * - Deduplikasi atomik di koleksi `notificationLogs/{dedupKey}` sehingga
 *   pengingat yang sama tidak pernah dikirim berulang kali.
 * - Perubahan deadline atau waktu sesi belajar mengubah `dedupKey` secara
 *   otomatis sehingga jadwal pengingat lama tidak dipakai lagi.
 * - Tugas berstatus `completed` atau sudah dihapus tidak dikirimi pengingat.
 * - Menghormati jam tenang (quiet hours) kecuali pengguna mengizinkan
 *   peringatan mendesak secara eksplisit.
 * - Token FCM tidak valid otomatis dibersihkan dari `users/{uid}/devices`.
 */

const { onSchedule } = require('firebase-functions/v2/scheduler');
const { logger } = require('firebase-functions');
const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();
const messaging = admin.messaging();

const TIMEZONE = 'Asia/Jakarta';
const DIFFICULTY_SCORE = {
  very_easy: 1,
  easy: 2,
  hard: 3,
  very_hard: 4,
};

function toMillis(ts) {
  if (!ts) return NaN;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  return Date.parse(String(ts));
}

function isInQuietHours(settings, dateObj) {
  if (!settings.quietHoursEnabled) return false;
  const hhmm = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIMEZONE,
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
  return nowMin >= startMin || nowMin < endMin;
}

function computePriorityScore(task, nowMs) {
  const dueMs = toMillis(task.dueAt);
  const hoursLeft = (dueMs - nowMs) / 3600000;
  let dScore = 1;
  if (hoursLeft <= 24) dScore = 4;
  else if (hoursLeft <= 72) dScore = 3;
  else if (hoursLeft <= 168) dScore = 2;

  const kScore = DIFFICULTY_SCORE[task.difficultyLevel] || 2;
  const mins = Number(task.estimatedMinutes) || 30;
  let eScore = 1;
  if (mins > 120) eScore = 4;
  else if (mins > 60) eScore = 3;
  else if (mins > 30) eScore = 2;

  return Math.round(((0.5 * dScore) + (0.3 * kScore) + (0.2 * eScore)) * 100) / 100;
}

/**
 * Mencoba mengklaim kunci deduplikasi secara atomik.
 * Mengembalikan true jika belum pernah dikirim, false jika sudah tercatat.
 */
async function claimDedupLog(dedupKey, meta) {
  const ref = db.collection('notificationLogs').doc(dedupKey);
  try {
    await ref.create({
      ...meta,
      dedupKey,
      status: 'pending',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    return true;
  } catch (err) {
    // Kode 6 = ALREADY_EXISTS
    if (err && (err.code === 6 || err.code === 'already-exists')) {
      return false;
    }
    throw err;
  }
}

async function finalizeDedupLog(dedupKey, status, extra = {}) {
  await db.collection('notificationLogs').doc(dedupKey).set(
    {
      status,
      ...extra,
      sentAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
}

/**
 * Mengirim push notification ke seluruh perangkat aktif milik pengguna
 * sekaligus membersihkan token FCM yang sudah tidak berlaku.
 */
async function sendToUserDevices(uid, devices, payload) {
  const validDevices = devices.filter((d) => d.enabled !== false && typeof d.token === 'string' && d.token.length > 10);
  if (!validDevices.length) return { sent: 0, failed: 0, skipped: 'no-devices' };

  const tokens = validDevices.map((d) => d.token);
  const res = await messaging.sendEachForMulticast({
    tokens,
    notification: {
      title: payload.title,
      body: payload.body,
    },
    data: {
      title: payload.title,
      body: payload.body,
      url: payload.url || '/pages/dashboard.html',
      taskId: payload.taskId || '',
      urgency: payload.urgency || 'info',
      dedupKey: payload.dedupKey,
      vibrate: payload.vibrate ? 'true' : 'false',
    },
    webpush: {
      headers: {
        Urgency: payload.urgency === 'danger' ? 'high' : 'normal',
      },
      notification: {
        icon: '/assets/icons/icon-192.png',
        badge: '/assets/icons/badge-96.png',
        tag: payload.dedupKey,
      },
      fcmOptions: {
        link: payload.url || '/pages/dashboard.html',
      },
    },
  });

  // Bersihkan token tidak valid / tidak terdaftar lagi
  const cleanup = [];
  res.responses.forEach((r, idx) => {
    if (!r.success && r.error) {
      const code = r.error.code || '';
      if (
        code === 'messaging/registration-token-not-registered' ||
        code === 'messaging/invalid-registration-token'
      ) {
        cleanup.push(
          db.collection('users').doc(uid).collection('devices').doc(validDevices[idx].id).delete()
        );
      }
    }
  });
  if (cleanup.length) await Promise.allSettled(cleanup);

  return { sent: res.successCount, failed: res.failureCount };
}

async function maybeDispatch({ uid, devices, settings, inQuiet, candidate }) {
  // Hormati jam tenang
  if (inQuiet && !(candidate.urgency === 'danger' && settings.allowCriticalInQuietHours)) {
    return;
  }

  const claimed = await claimDedupLog(candidate.dedupKey, {
    uid,
    taskId: candidate.taskId || null,
    type: candidate.type,
    triggerKey: candidate.triggerKey,
    urgency: candidate.urgency,
  });
  if (!claimed) return;

  try {
    const result = await sendToUserDevices(uid, devices, {
      ...candidate,
      vibrate: Boolean(settings.vibration),
    });
    await finalizeDedupLog(candidate.dedupKey, result.sent > 0 ? 'sent' : 'no_device', result);
  } catch (err) {
    logger.error('Gagal mengirim notifikasi', { uid, dedupKey: candidate.dedupKey, err: err.message });
    await finalizeDedupLog(candidate.dedupKey, 'failed', { error: err.message });
  }
}

exports.checkTuntasinReminders = onSchedule(
  {
    schedule: 'every 5 minutes',
    timeZone: TIMEZONE,
    region: 'asia-southeast2',
    retryCount: 0,
  },
  async () => {
    const now = new Date();
    const nowMs = now.getTime();
    const usersSnap = await db.collection('users').get();

    for (const userDoc of usersSnap.docs) {
      const uid = userDoc.id;

      const [notifSnap, devicesSnap, tasksSnap, plansSnap] = await Promise.all([
        db.collection('users').doc(uid).collection('settings').doc('notifications').get(),
        db.collection('users').doc(uid).collection('devices').get(),
        db.collection('users').doc(uid).collection('tasks').where('status', 'in', ['todo', 'in_progress']).get(),
        db.collection('users').doc(uid).collection('studyPlans').where('status', '==', 'scheduled').get(),
      ]);

      const settings = notifSnap.exists ? notifSnap.data() : { enabled: true };
      if (settings.enabled === false) continue;

      const devices = devicesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (!devices.length) continue;

      const inQuiet = isInQuietHours(settings, now);
      const offsetsHours = Array.isArray(settings.deadlineOffsetsHours)
        ? settings.deadlineOffsetsHours
        : [24, 3, 1];
      const overdueFreqHours = Math.max(6, Number(settings.overdueFrequencyHours) || 12);
      const sessionOffsetMin = Math.max(5, Number(settings.studySessionOffsetMinutes) || 10);

      // 1. Pemeriksaan Tugas (Deadline, Prioritas Utama, Terlambat)
      for (const taskDoc of tasksSnap.docs) {
        const task = taskDoc.data();
        const taskId = taskDoc.id;
        const dueMs = toMillis(task.dueAt);
        if (!Number.isFinite(dueMs)) continue;

        const diffMs = dueMs - nowMs;
        const diffHours = diffMs / 3600000;
        const dueKey = Math.floor(dueMs / 60000); // berubah jika deadline diubah
        const score = computePriorityScore(task, nowMs);

        // A. Pengingat Deadline (jendela toleransi 15 menit agar tidak terlewat interval 5 menit)
        if (settings.deadlineReminders !== false && diffMs > 0) {
          for (const offsetH of offsetsHours) {
            const triggerMs = dueMs - offsetH * 3600000;
            if (nowMs >= triggerMs && nowMs - triggerMs <= 15 * 60000) {
              const urgency = offsetH <= 1 ? 'danger' : 'warning';
              const dedupKey = `${uid}_${taskId}_deadline_${offsetH}h_${dueKey}`;
              await maybeDispatch({
                uid,
                devices,
                settings,
                inQuiet,
                candidate: {
                  dedupKey,
                  taskId,
                  type: `deadline_${offsetH}h`,
                  triggerKey: `${offsetH}h_${dueKey}`,
                  urgency,
                  title: offsetH <= 1 ? 'Deadline Semakin Dekat!' : 'Pengingat Tenggat Tugas',
                  body: `Tugas ${task.subject} "${task.title}" harus diselesaikan dalam ${offsetH} jam lagi.`,
                  url: `/pages/tasks.html?taskId=${encodeURIComponent(taskId)}`,
                },
              });
            }
          }
        }

        // B. Peringatan Prioritas Utama (sekali per tugas aktif pada deadline tersebut)
        if (settings.priorityAlerts !== false && score >= 3.0 && diffMs > 0) {
          const dedupKey = `${uid}_${taskId}_high_priority_${dueKey}`;
          await maybeDispatch({
            uid,
            devices,
            settings,
            inQuiet,
            candidate: {
              dedupKey,
              taskId,
              type: 'high_priority',
              triggerKey: `${dueKey}`,
              urgency: 'warning',
              title: 'Perhatian! Tugas Prioritas Utama',
              body: `Tugas ${task.subject} "${task.title}" memiliki prioritas utama dan membutuhkan perhatianmu.`,
              url: `/pages/priority.html`,
            },
          });
        }

        // C. Pengingat Tugas Terlambat (frekuensi terkendali)
        if (settings.overdueReminders !== false && diffHours < 0) {
          const bucket = Math.floor(Math.abs(diffHours) / overdueFreqHours);
          const dedupKey = `${uid}_${taskId}_overdue_${bucket}_${dueKey}`;
          await maybeDispatch({
            uid,
            devices,
            settings,
            inQuiet,
            candidate: {
              dedupKey,
              taskId,
              type: 'overdue',
              triggerKey: `b${bucket}_${dueKey}`,
              urgency: 'danger',
              title: 'Deadline Terlewat!',
              body: `Tugas ${task.subject} "${task.title}" belum kamu selesaikan. Buka untuk menyelesaikan atau atur ulang jadwal.`,
              url: `/pages/tasks.html?taskId=${encodeURIComponent(taskId)}`,
            },
          });
        }
      }

      // 2. Pengingat Jadwal Belajar (10 menit sebelum sesi dimulai)
      if (settings.studySessionReminders !== false) {
        for (const planDoc of plansSnap.docs) {
          const plan = planDoc.data();
          const planId = planDoc.id;
          const startMs = toMillis(plan.startAt);
          if (!Number.isFinite(startMs)) continue;

          const triggerMs = startMs - sessionOffsetMin * 60000;
          if (nowMs >= triggerMs && nowMs < startMs && nowMs - triggerMs <= 10 * 60000) {
            const startKey = Math.floor(startMs / 60000);
            const dedupKey = `${uid}_${planId}_session_${startKey}`;
            await maybeDispatch({
              uid,
              devices,
              settings,
              inQuiet,
              candidate: {
                dedupKey,
                taskId: plan.taskId || '',
                type: 'study_session',
                triggerKey: `${startKey}`,
                urgency: 'info',
                title: 'Sebentar Lagi Waktunya Belajar!',
                body: `Jadwal mengerjakan tugas ${plan.subject} "${plan.taskTitle}" dimulai ${sessionOffsetMin} menit lagi.`,
                url: '/pages/schedule.html',
              },
            });
          }
        }
      }
    }
  }
);
