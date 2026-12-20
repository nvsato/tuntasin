/**
 * TUNTASIN — Penyusunan Jadwal Belajar Otomatis & Deteksi Bentrok
 * ---------------------------------------------------------------------------
 * Modul ini terpisah dari UI agar mudah diuji dan dikembangkan.
 *
 * Aturan penjadwalan:
 * - Hanya menjadwalkan tugas aktif (status !== 'completed').
 * - Urut berdasarkan rekomendasi prioritas tertinggi (tie-break deadline terdekat).
 * - Memecah tugas panjang menjadi beberapa sesi sesuai durasi sesi belajar.
 * - Memberi jeda istirahat antarsesi.
 * - Tidak membuat jadwal bertabrakan atau di luar hari/jam belajar pengguna.
 * - Tidak menjadwalkan sesi melewati deadline tugas.
 * - Melaporkan tugas yang belum mendapatkan slot beserta alasannya.
 */

import { getActivePriorityList, toEpochMs } from './priority.js';
import { APP_TIMEZONE } from './firebase-config.js';

export const DAY_LABELS = [
  { value: 0, short: 'Min', full: 'Minggu' },
  { value: 1, short: 'Sen', full: 'Senin' },
  { value: 2, short: 'Sel', full: 'Selasa' },
  { value: 3, short: 'Rab', full: 'Rabu' },
  { value: 4, short: 'Kam', full: 'Kamis' },
  { value: 5, short: 'Jum', full: 'Jumat' },
  { value: 6, short: 'Sab', full: 'Sabtu' },
];

function parseTimeToMinutes(hhmm, fallback = 960) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!match) return fallback;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return fallback;
  return h * 60 + m;
}

function getJakartaDateParts(dateObj) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dateObj);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const dowMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    dateKey: `${map.year}-${map.month}-${map.day}`,
    dow: dowMap[map.weekday] ?? dateObj.getDay(),
    minutesOfDay: Number(map.hour === '24' ? 0 : map.hour) * 60 + Number(map.minute),
  };
}

function makeJakartaTimestamp(dateKey, minutesOfDay) {
  const h = Math.floor(minutesOfDay / 60);
  const m = minutesOfDay % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return Date.parse(`${dateKey}T${pad(h)}:${pad(m)}:00+07:00`);
}

function addDaysToDateKey(dateKey, offsetDays) {
  const [y, mo, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d + offsetDays));
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/**
 * Membangun daftar slot waktu bebas berdasarkan preferensi belajar pengguna
 * untuk N hari ke depan (default 7 hari) dalam zona Asia/Jakarta.
 */
function buildAvailableSlots(preferences, nowMs) {
  const studyDays = Array.isArray(preferences.studyDays) && preferences.studyDays.length
    ? preferences.studyDays.map(Number)
    : [1, 2, 3, 4, 5, 6];
  const startMin = parseTimeToMinutes(preferences.startTime, 16 * 60);
  const endMin = parseTimeToMinutes(preferences.endTime, 20 * 60);
  const sessionLen = Math.max(15, Number(preferences.sessionMinutes) || 45);
  const breakLen = Math.max(0, Number(preferences.breakMinutes) || 10);
  const horizonDays = Math.max(1, Math.min(14, Number(preferences.planningDays) || 7));

  if (endMin <= startMin) {
    return { slots: [], error: 'Jam selesai belajar harus lebih lambat dari jam mulai belajar.' };
  }

  const today = getJakartaDateParts(new Date(nowMs));
  const slots = [];

  for (let d = 0; d < horizonDays; d += 1) {
    const dateKey = addDaysToDateKey(today.dateKey, d);
    const probeMs = makeJakartaTimestamp(dateKey, 12 * 60);
    const dayDow = getJakartaDateParts(new Date(probeMs)).dow;
    if (!studyDays.includes(dayDow)) continue;

    let cursor = startMin;
    // Jika hari ini, mulai dari menit saat ini (dibulatkan naik ke kelipatan 5 menit)
    if (d === 0) {
      const roundedNow = Math.ceil((today.minutesOfDay + 5) / 5) * 5;
      if (roundedNow > cursor) cursor = roundedNow;
    }

    while (cursor + 15 <= endMin) {
      const slotDur = Math.min(sessionLen, endMin - cursor);
      const startMs = makeJakartaTimestamp(dateKey, cursor);
      const endMs = startMs + slotDur * 60000;
      if (startMs >= nowMs) {
        slots.push({
          dateKey,
          startMs,
          endMs,
          durationMinutes: slotDur,
          used: false,
        });
      }
      cursor += slotDur + breakLen;
    }
  }

  return { slots, error: null };
}

/**
 * Menghasilkan jadwal belajar lengkap beserta daftar tugas yang belum terjadwal.
 */
export function generateStudySchedule(tasks, preferences, nowMs = Date.now()) {
  const { slots, error } = buildAvailableSlots(preferences, nowMs);
  if (error) {
    return {
      sessions: [],
      unscheduledTasks: [],
      error,
      totalScheduledMinutes: 0,
      hasShortage: true,
    };
  }

  const activeTasks = getActivePriorityList(tasks, nowMs);
  const sessionLen = Math.max(15, Number(preferences.sessionMinutes) || 45);
  const sessions = [];
  const unscheduledTasks = [];
  let totalScheduledMinutes = 0;

  for (const task of activeTasks) {
    const dueMs = toEpochMs(task.dueAt);
    if (task.isOverdue || dueMs <= nowMs) {
      unscheduledTasks.push({
        taskId: task.id,
        title: task.title,
        subject: task.subject,
        remainingMinutes: task.estimatedMinutes,
        reason: 'Tenggat waktu sudah terlewat. Perlu dikerjakan segera atau diperbarui tenggatnya.',
      });
      continue;
    }

    let remaining = Math.max(15, Number(task.estimatedMinutes) || 30);
    const taskSessions = [];

    for (const slot of slots) {
      if (remaining <= 0) break;
      if (slot.used) continue;
      // Hindari sesi penutup yang terlalu singkat (< 15 menit) agar tetap efektif
      // dan konsisten dengan validasi durasi minimum 15 menit di Firestore.
      const effectiveRemaining = remaining < 15 ? 15 : remaining;
      let plannedDur = Math.min(slot.durationMinutes, effectiveRemaining, sessionLen);
      // Jika sisa setelah sesi ini < 15 menit, gabungkan ke sesi ini jika masih dalam slot & tenggat
      if (
        remaining > plannedDur &&
        remaining - plannedDur < 15 &&
        remaining <= Math.min(slot.durationMinutes, 180) &&
        slot.startMs + remaining * 60000 <= dueMs
      ) {
        plannedDur = remaining;
      }
      if (plannedDur < 15) continue;
      // Jangan jadwalkan sesi yang berakhir melewati deadline tugas
      const endMs = slot.startMs + plannedDur * 60000;
      if (endMs > dueMs) continue;

      slot.used = true;
      taskSessions.push({
        taskId: task.id,
        taskTitle: task.title,
        subject: task.subject,
        priorityCategory: task.priorityCategory,
        dateKey: slot.dateKey,
        startAt: new Date(slot.startMs).toISOString(),
        endAt: new Date(endMs).toISOString(),
        durationMinutes: plannedDur,
        status: 'scheduled',
      });
      remaining -= plannedDur;
      if (remaining < 0) remaining = 0;
      totalScheduledMinutes += plannedDur;
    }

    const totalParts = taskSessions.length;
    taskSessions.forEach((s, idx) => {
      s.partIndex = idx + 1;
      s.totalParts = totalParts;
      sessions.push(s);
    });

    if (remaining > 0) {
      unscheduledTasks.push({
        taskId: task.id,
        title: task.title,
        subject: task.subject,
        remainingMinutes: remaining,
        reason:
          totalParts > 0
            ? `Sisa ${remaining} menit belum mendapatkan slot sebelum tenggat waktu.`
            : 'Waktu belajar yang tersedia belum cukup sebelum tenggat waktu tugas ini.',
      });
    }
  }

  sessions.sort((a, b) => toEpochMs(a.startAt) - toEpochMs(b.startAt));

  return {
    sessions,
    unscheduledTasks,
    error: null,
    totalScheduledMinutes,
    hasShortage: unscheduledTasks.length > 0,
  };
}

/**
 * Mengecek apakah sebuah sesi yang diubah manual bertabrakan dengan sesi lain.
 */
export function hasSessionConflict(sessions, candidate, ignoreId = null) {
  const cStart = toEpochMs(candidate.startAt);
  const cEnd = toEpochMs(candidate.endAt);
  return sessions.some((s) => {
    if (s.id === ignoreId || s.status === 'skipped') return false;
    const sStart = toEpochMs(s.startAt);
    const sEnd = toEpochMs(s.endAt);
    return cStart < sEnd && cEnd > sStart;
  });
}
