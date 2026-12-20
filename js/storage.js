/**
 * TUNTASIN — Lapisan Penyimpanan Data (Firebase Anonymous Auth + Firestore + Fallback Lokal)
 * ---------------------------------------------------------------------------
 * Struktur Cloud Firestore:
 *   users/{uid}                         -> { uid, displayName, authType, createdAt, updatedAt, lastLoginAt }
 *   users/{uid}/tasks/{taskId}
 *   users/{uid}/studyPlans/{planId}
 *   users/{uid}/studySessions/{sessionId}
 *   users/{uid}/settings/preferences
 *   users/{uid}/settings/notifications
 *   users/{uid}/devices/{deviceId}
 *
 * IDENTITAS PENGGUNA:
 * - Seluruh kepemilikan data didasarkan pada UID unik Firebase Authentication,
 *   BUKAN nama panggilan. Dua pengguna dengan nama sama tidak akan bentrok.
 * - Saat Firebase belum dikonfigurasi pada js/firebase-config.js, modul ini
 *   beralih secara jujur ke "Mode Uji Coba Lokal" (localStorage di browser ini)
 *   menggunakan profil simulasi tanpa email/password dan tanpa data dummy.
 */

import { isFirebaseConfigured, getFirebaseServices } from './firebase-config.js';
import { evaluateTaskPriority, isValidDifficulty, toEpochMs } from './priority.js';

export const DEFAULT_PREFERENCES = Object.freeze({
  studyDays: [1, 2, 3, 4, 5, 6], // 0=Min, 1=Sen, ..., 6=Sab
  startTime: '16:00',
  endTime: '20:00',
  sessionMinutes: 45,
  breakMinutes: 10,
  planningDays: 7,
  timezone: 'Asia/Jakarta',
});

export const DEFAULT_NOTIFICATION_SETTINGS = Object.freeze({
  enabled: true,
  deadlineReminders: true,
  deadlineOffsetsHours: [24, 3, 1],
  priorityAlerts: true,
  overdueReminders: true,
  overdueFrequencyHours: 12,
  studySessionReminders: true,
  studySessionOffsetMinutes: 10,
  foregroundSound: true,
  soundTone: 'gentle', // 'gentle' | 'chime' | 'pop'
  vibration: false,
  quietHoursEnabled: true,
  quietStart: '22:00',
  quietEnd: '06:00',
  allowCriticalInQuietHours: false,
});

const LOCAL_KEYS = {
  users: 'tuntasin_local_profiles_v2',
  session: 'tuntasin_local_active_uid_v2',
  dataPrefix: 'tuntasin_local_data_v2_',
};

const SESSION_LOGIN_PING_KEY = 'tuntasin_last_login_ping_uid';

export function getBackendMode() {
  return isFirebaseConfigured() ? 'firebase' : 'local';
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function getLocalBucket(uid) {
  const key = LOCAL_KEYS.dataPrefix + uid;
  return readJson(key, {
    tasks: [],
    studyPlans: [],
    studySessions: [],
    preferences: { ...DEFAULT_PREFERENCES },
    notifications: { ...DEFAULT_NOTIFICATION_SETTINGS },
    devices: [],
  });
}

function saveLocalBucket(uid, bucket) {
  writeJson(LOCAL_KEYS.dataPrefix + uid, bucket);
}

export function validateDisplayName(rawName) {
  const clean = String(rawName || '').trim().replace(/\s+/g, ' ');
  if (!clean) throw new Error('Masukkan nama panggilanmu dulu, ya!');
  if (clean.length < 2) throw new Error('Nama panggilan minimal 2 karakter.');
  if (clean.length > 50) throw new Error('Nama panggilan maksimal 50 karakter.');
  return clean;
}

// ============================================================================
// ANONYMOUS AUTHENTICATION & PROFILE API
// ============================================================================

/**
 * Memeriksa sesi pengguna yang sedang aktif menggunakan onAuthStateChanged().
 * TIDAK pernah membuat akun anonim baru secara diam-diam saat halaman dibuka.
 */
export async function getCurrentUser() {
  if (getBackendMode() === 'firebase') {
    const { auth, db, sdk } = await getFirebaseServices();
    return new Promise((resolve) => {
      const unsub = sdk.auth.onAuthStateChanged(auth, async (user) => {
        unsub();
        if (!user) return resolve(null);

        let displayName = user.displayName || 'Siswa';
        let authType = 'anonymous';
        let grade = 'Kelas VIII SMP';
        let createdAt = null;
        let lastLoginAt = null;

        try {
          const userRef = sdk.firestore.doc(db, 'users', user.uid);
          const snap = await sdk.firestore.getDoc(userRef);
          if (snap.exists()) {
            const data = snap.data();
            if (data.displayName) displayName = data.displayName;
            if (data.authType) authType = data.authType;
            if (data.grade) grade = data.grade;
            createdAt = data.createdAt || null;
            lastLoginAt = data.lastLoginAt || null;

            // Perbarui lastLoginAt sekali per sesi tab agar tidak boros tulis
            if (sessionStorage.getItem(SESSION_LOGIN_PING_KEY) !== user.uid) {
              sessionStorage.setItem(SESSION_LOGIN_PING_KEY, user.uid);
              sdk.firestore
                .updateDoc(userRef, {
                  lastLoginAt: sdk.firestore.serverTimestamp(),
                  updatedAt: sdk.firestore.serverTimestamp(),
                })
                .catch(() => {});
            }
          }
        } catch {
          // Gunakan metadata dari Auth jika profil belum terbaca sementara
        }

        resolve({
          uid: user.uid,
          displayName,
          name: displayName, // alias kenyamanan tampilan
          authType,
          isAnonymous: Boolean(user.isAnonymous),
          grade,
          createdAt,
          lastLoginAt,
          mode: 'firebase',
        });
      });
    });
  }

  // Mode Uji Coba Lokal (simulasi profil tanpa Firebase Auth)
  const session = readJson(LOCAL_KEYS.session, null);
  if (!session || !session.uid) return null;
  const profiles = readJson(LOCAL_KEYS.users, []);
  const found = profiles.find((u) => u.uid === session.uid);
  if (!found) return null;
  return {
    uid: found.uid,
    displayName: found.displayName,
    name: found.displayName,
    authType: 'local_simulation',
    isAnonymous: true,
    grade: found.grade || 'Kelas VIII SMP',
    createdAt: found.createdAt || null,
    lastLoginAt: found.lastLoginAt || null,
    mode: 'local',
  };
}

/**
 * Masuk hanya dengan nama panggilan.
 * - Pada Firebase: menggunakan signInAnonymously() HANYA jika belum ada sesi aktif.
 *   Jika sesi valid sudah ada, memakai UID yang sama dan memperbarui profilnya.
 * - Pada mode lokal: membuat profil simulasi ber-UID unik (tanpa email/password).
 */
export async function startWithDisplayName(rawName) {
  const displayName = validateDisplayName(rawName);

  if (getBackendMode() === 'firebase') {
    const { auth, db, sdk } = await getFirebaseServices();
    if (typeof sdk.auth.setPersistence === 'function' && sdk.auth.browserLocalPersistence) {
      await sdk.auth.setPersistence(auth, sdk.auth.browserLocalPersistence).catch(() => {});
    }

    // Pastikan tidak membuat akun anonim ganda bila sesi lama masih valid
    let user = auth.currentUser;
    if (!user) {
      const cred = await sdk.auth.signInAnonymously(auth);
      user = cred.user;
    }

    await sdk.auth.updateProfile(user, { displayName });

    const userRef = sdk.firestore.doc(db, 'users', user.uid);
    const existing = await sdk.firestore.getDoc(userRef);
    const nowTs = sdk.firestore.serverTimestamp();

    if (existing.exists()) {
      await sdk.firestore.updateDoc(userRef, {
        displayName,
        updatedAt: nowTs,
        lastLoginAt: nowTs,
      });
    } else {
      await sdk.firestore.setDoc(userRef, {
        uid: user.uid,
        displayName,
        authType: 'anonymous',
        grade: 'Kelas VIII SMP',
        createdAt: nowTs,
        updatedAt: nowTs,
        lastLoginAt: nowTs,
      });
      await sdk.firestore.setDoc(
        sdk.firestore.doc(db, 'users', user.uid, 'settings', 'preferences'),
        { ...DEFAULT_PREFERENCES, updatedAt: nowTs }
      );
      await sdk.firestore.setDoc(
        sdk.firestore.doc(db, 'users', user.uid, 'settings', 'notifications'),
        { ...DEFAULT_NOTIFICATION_SETTINGS, updatedAt: nowTs }
      );
    }

    sessionStorage.setItem(SESSION_LOGIN_PING_KEY, user.uid);
    return {
      uid: user.uid,
      displayName,
      name: displayName,
      authType: 'anonymous',
      isAnonymous: true,
      mode: 'firebase',
    };
  }

  // Mode Uji Coba Lokal (simulasi berbasis UID lokal — nama sama tidak bentrok)
  const nowIso = new Date().toISOString();
  const uid = generateId('local');
  const profiles = readJson(LOCAL_KEYS.users, []);
  profiles.push({
    uid,
    displayName,
    authType: 'local_simulation',
    grade: 'Kelas VIII SMP',
    createdAt: nowIso,
    updatedAt: nowIso,
    lastLoginAt: nowIso,
  });
  writeJson(LOCAL_KEYS.users, profiles);
  writeJson(LOCAL_KEYS.session, { uid });
  saveLocalBucket(uid, {
    tasks: [],
    studyPlans: [],
    studySessions: [],
    preferences: { ...DEFAULT_PREFERENCES },
    notifications: { ...DEFAULT_NOTIFICATION_SETTINGS },
    devices: [],
  });

  return {
    uid,
    displayName,
    name: displayName,
    authType: 'local_simulation',
    isAnonymous: true,
    mode: 'local',
  };
}

/**
 * Memperbarui nama panggilan (dan kelas opsional) tanpa pernah mengubah UID atau authType.
 */
export async function updateUserProfile(uid, { displayName, name, grade }) {
  const cleanName = validateDisplayName(displayName ?? name);
  const cleanGrade = grade ? String(grade).trim().slice(0, 60) : undefined;

  if (getBackendMode() === 'firebase') {
    const { auth, db, sdk } = await getFirebaseServices();
    if (auth.currentUser && auth.currentUser.uid === uid) {
      await sdk.auth.updateProfile(auth.currentUser, { displayName: cleanName });
    }
    const patch = {
      displayName: cleanName,
      updatedAt: sdk.firestore.serverTimestamp(),
    };
    if (cleanGrade !== undefined) patch.grade = cleanGrade;
    await sdk.firestore.updateDoc(sdk.firestore.doc(db, 'users', uid), patch);
    return { displayName: cleanName, name: cleanName, grade: cleanGrade };
  }

  const profiles = readJson(LOCAL_KEYS.users, []);
  const idx = profiles.findIndex((u) => u.uid === uid);
  if (idx >= 0) {
    profiles[idx] = {
      ...profiles[idx],
      displayName: cleanName,
      ...(cleanGrade !== undefined ? { grade: cleanGrade } : {}),
      updatedAt: new Date().toISOString(),
    };
    writeJson(LOCAL_KEYS.users, profiles);
  }
  return { displayName: cleanName, name: cleanName, grade: cleanGrade };
}

/**
 * Mengakhiri sesi perangkat saat ini secara sadar (hanya dipanggil setelah
 * pengguna menyetujui peringatan kehilangan akses akun anonim).
 */
export async function clearCurrentSession() {
  sessionStorage.removeItem(SESSION_LOGIN_PING_KEY);
  if (getBackendMode() === 'firebase') {
    const { auth, sdk } = await getFirebaseServices();
    await sdk.auth.signOut(auth);
    return;
  }
  localStorage.removeItem(LOCAL_KEYS.session);
}

// ============================================================================
// TASKS API
// ============================================================================

function normalizeTaskDoc(id, data) {
  const dueMs = toEpochMs(data.dueAt);
  const dueAtIso = Number.isFinite(dueMs) ? new Date(dueMs).toISOString() : '';
  return evaluateTaskPriority({
    id,
    title: data.title || '',
    subject: data.subject || '',
    description: data.description || '',
    dueAt: dueAtIso,
    difficultyLevel: isValidDifficulty(data.difficultyLevel) ? data.difficultyLevel : 'easy',
    estimatedMinutes: Number(data.estimatedMinutes) || 30,
    status: ['todo', 'in_progress', 'completed'].includes(data.status) ? data.status : 'todo',
    createdAt: data.createdAt || new Date().toISOString(),
    updatedAt: data.updatedAt || new Date().toISOString(),
  });
}

function validateTaskInput(input) {
  const title = String(input.title || '').trim();
  const subject = String(input.subject || '').trim();
  const description = String(input.description || '').trim();
  const difficultyLevel = String(input.difficultyLevel || '');
  const estimatedMinutes = Number(input.estimatedMinutes);
  const dueMs = toEpochMs(input.dueAt);

  if (!title) throw new Error('Nama tugas wajib diisi.');
  if (!subject) throw new Error('Mata pelajaran wajib dipilih.');
  if (!Number.isFinite(dueMs)) throw new Error('Tanggal dan jam tenggat waktu wajib diisi.');
  if (!isValidDifficulty(difficultyLevel)) {
    throw new Error('Pilih salah satu dari empat tingkat kesulitan yang tersedia.');
  }
  if (!Number.isFinite(estimatedMinutes) || estimatedMinutes < 5 || estimatedMinutes > 1440) {
    throw new Error('Estimasi waktu pengerjaan harus antara 5 sampai 1440 menit.');
  }

  return evaluateTaskPriority({
    title,
    subject,
    description,
    dueAt: new Date(dueMs).toISOString(),
    difficultyLevel,
    estimatedMinutes: Math.round(estimatedMinutes),
    status: ['todo', 'in_progress', 'completed'].includes(input.status) ? input.status : 'todo',
  });
}

export async function listTasks(uid) {
  if (getBackendMode() === 'firebase') {
    const { db, sdk } = await getFirebaseServices();
    const colRef = sdk.firestore.collection(db, 'users', uid, 'tasks');
    const q = sdk.firestore.query(colRef, sdk.firestore.orderBy('dueAt', 'asc'));
    const snap = await sdk.firestore.getDocs(q);
    return snap.docs.map((d) => normalizeTaskDoc(d.id, d.data()));
  }

  const bucket = getLocalBucket(uid);
  return bucket.tasks.map((t) => normalizeTaskDoc(t.id, t));
}

export async function saveTask(uid, input, existingId = null) {
  const evaluated = validateTaskInput(input);
  const payload = {
    title: evaluated.title,
    subject: evaluated.subject,
    description: evaluated.description,
    dueAt: evaluated.dueAt,
    difficultyLevel: evaluated.difficultyLevel,
    difficultyScore: evaluated.difficultyScore,
    estimatedMinutes: evaluated.estimatedMinutes,
    priorityScore: evaluated.priorityScore,
    priorityCategory: evaluated.priorityCategory,
    status: evaluated.status,
  };

  if (getBackendMode() === 'firebase') {
    const { db, sdk } = await getFirebaseServices();
    const fsPayload = {
      ...payload,
      dueAt: sdk.firestore.Timestamp.fromDate(new Date(evaluated.dueAt)),
      updatedAt: sdk.firestore.serverTimestamp(),
    };
    if (existingId) {
      await sdk.firestore.updateDoc(
        sdk.firestore.doc(db, 'users', uid, 'tasks', existingId),
        fsPayload
      );
      return normalizeTaskDoc(existingId, payload);
    }
    fsPayload.createdAt = sdk.firestore.serverTimestamp();
    const ref = await sdk.firestore.addDoc(
      sdk.firestore.collection(db, 'users', uid, 'tasks'),
      fsPayload
    );
    return normalizeTaskDoc(ref.id, payload);
  }

  const bucket = getLocalBucket(uid);
  const nowIso = new Date().toISOString();
  if (existingId) {
    const idx = bucket.tasks.findIndex((t) => t.id === existingId);
    if (idx < 0) throw new Error('Tugas tidak ditemukan.');
    bucket.tasks[idx] = { ...bucket.tasks[idx], ...payload, updatedAt: nowIso };
    saveLocalBucket(uid, bucket);
    return normalizeTaskDoc(existingId, bucket.tasks[idx]);
  }
  const id = generateId('tsk');
  const record = { id, ...payload, createdAt: nowIso, updatedAt: nowIso };
  bucket.tasks.push(record);
  saveLocalBucket(uid, bucket);
  return normalizeTaskDoc(id, record);
}

export async function updateTaskStatus(uid, taskId, status) {
  if (!['todo', 'in_progress', 'completed'].includes(status)) {
    throw new Error('Status tugas tidak valid.');
  }
  if (getBackendMode() === 'firebase') {
    const { db, sdk } = await getFirebaseServices();
    await sdk.firestore.updateDoc(sdk.firestore.doc(db, 'users', uid, 'tasks', taskId), {
      status,
      updatedAt: sdk.firestore.serverTimestamp(),
    });
    return true;
  }
  const bucket = getLocalBucket(uid);
  const idx = bucket.tasks.findIndex((t) => t.id === taskId);
  if (idx < 0) throw new Error('Tugas tidak ditemukan.');
  bucket.tasks[idx].status = status;
  bucket.tasks[idx].updatedAt = new Date().toISOString();
  saveLocalBucket(uid, bucket);
  return true;
}

export async function deleteTask(uid, taskId) {
  if (getBackendMode() === 'firebase') {
    const { db, sdk } = await getFirebaseServices();
    await sdk.firestore.deleteDoc(sdk.firestore.doc(db, 'users', uid, 'tasks', taskId));
    return true;
  }
  const bucket = getLocalBucket(uid);
  bucket.tasks = bucket.tasks.filter((t) => t.id !== taskId);
  bucket.studyPlans = bucket.studyPlans.filter((s) => s.taskId !== taskId);
  saveLocalBucket(uid, bucket);
  return true;
}

// ============================================================================
// STUDY PLANS (JADWAL BELAJAR)
// ============================================================================

export async function listStudyPlans(uid) {
  if (getBackendMode() === 'firebase') {
    const { db, sdk } = await getFirebaseServices();
    const q = sdk.firestore.query(
      sdk.firestore.collection(db, 'users', uid, 'studyPlans'),
      sdk.firestore.orderBy('startAt', 'asc')
    );
    const snap = await sdk.firestore.getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const startMs = toEpochMs(data.startAt);
      const endMs = toEpochMs(data.endAt);
      return {
        id: d.id,
        ...data,
        startAt: Number.isFinite(startMs) ? new Date(startMs).toISOString() : '',
        endAt: Number.isFinite(endMs) ? new Date(endMs).toISOString() : '',
      };
    });
  }
  const bucket = getLocalBucket(uid);
  return [...bucket.studyPlans].sort((a, b) => toEpochMs(a.startAt) - toEpochMs(b.startAt));
}

export async function replaceStudyPlans(uid, sessions) {
  if (getBackendMode() === 'firebase') {
    const { db, sdk } = await getFirebaseServices();
    const colRef = sdk.firestore.collection(db, 'users', uid, 'studyPlans');
    const existing = await sdk.firestore.getDocs(colRef);
    const batch = sdk.firestore.writeBatch(db);
    existing.docs.forEach((d) => batch.delete(d.ref));
    sessions.forEach((s) => {
      const ref = sdk.firestore.doc(colRef);
      batch.set(ref, {
        taskId: s.taskId,
        taskTitle: s.taskTitle,
        subject: s.subject,
        priorityCategory: s.priorityCategory,
        partIndex: s.partIndex,
        totalParts: s.totalParts,
        dateKey: s.dateKey,
        startAt: sdk.firestore.Timestamp.fromDate(new Date(s.startAt)),
        endAt: sdk.firestore.Timestamp.fromDate(new Date(s.endAt)),
        durationMinutes: s.durationMinutes,
        status: s.status || 'scheduled',
        updatedAt: sdk.firestore.serverTimestamp(),
      });
    });
    await batch.commit();
    return listStudyPlans(uid);
  }

  const bucket = getLocalBucket(uid);
  bucket.studyPlans = sessions.map((s) => ({
    ...s,
    id: s.id || generateId('pln'),
    status: s.status || 'scheduled',
    updatedAt: new Date().toISOString(),
  }));
  saveLocalBucket(uid, bucket);
  return listStudyPlans(uid);
}

export async function updateStudySession(uid, planId, patch) {
  if (getBackendMode() === 'firebase') {
    const { db, sdk } = await getFirebaseServices();
    const data = { ...patch, updatedAt: sdk.firestore.serverTimestamp() };
    if (patch.startAt) data.startAt = sdk.firestore.Timestamp.fromDate(new Date(patch.startAt));
    if (patch.endAt) data.endAt = sdk.firestore.Timestamp.fromDate(new Date(patch.endAt));
    await sdk.firestore.updateDoc(sdk.firestore.doc(db, 'users', uid, 'studyPlans', planId), data);
    return true;
  }
  const bucket = getLocalBucket(uid);
  const idx = bucket.studyPlans.findIndex((p) => p.id === planId);
  if (idx < 0) throw new Error('Sesi belajar tidak ditemukan.');
  bucket.studyPlans[idx] = { ...bucket.studyPlans[idx], ...patch, updatedAt: new Date().toISOString() };
  saveLocalBucket(uid, bucket);
  return true;
}

export async function deleteStudySession(uid, planId) {
  if (getBackendMode() === 'firebase') {
    const { db, sdk } = await getFirebaseServices();
    await sdk.firestore.deleteDoc(sdk.firestore.doc(db, 'users', uid, 'studyPlans', planId));
    return true;
  }
  const bucket = getLocalBucket(uid);
  bucket.studyPlans = bucket.studyPlans.filter((p) => p.id !== planId);
  saveLocalBucket(uid, bucket);
  return true;
}

// ============================================================================
// SETTINGS (PREFERENCES & NOTIFICATIONS)
// ============================================================================

export async function getPreferences(uid) {
  if (getBackendMode() === 'firebase') {
    const { db, sdk } = await getFirebaseServices();
    const snap = await sdk.firestore.getDoc(
      sdk.firestore.doc(db, 'users', uid, 'settings', 'preferences')
    );
    return snap.exists() ? { ...DEFAULT_PREFERENCES, ...snap.data() } : { ...DEFAULT_PREFERENCES };
  }
  return { ...DEFAULT_PREFERENCES, ...getLocalBucket(uid).preferences };
}

export async function savePreferences(uid, prefs) {
  const clean = {
    studyDays: Array.isArray(prefs.studyDays) ? prefs.studyDays.map(Number) : DEFAULT_PREFERENCES.studyDays,
    startTime: prefs.startTime || DEFAULT_PREFERENCES.startTime,
    endTime: prefs.endTime || DEFAULT_PREFERENCES.endTime,
    sessionMinutes: Math.max(15, Math.min(180, Number(prefs.sessionMinutes) || 45)),
    breakMinutes: Math.max(0, Math.min(60, Number(prefs.breakMinutes) || 10)),
    planningDays: Math.max(1, Math.min(14, Number(prefs.planningDays) || 7)),
    timezone: 'Asia/Jakarta',
  };
  if (getBackendMode() === 'firebase') {
    const { db, sdk } = await getFirebaseServices();
    await sdk.firestore.setDoc(
      sdk.firestore.doc(db, 'users', uid, 'settings', 'preferences'),
      { ...clean, updatedAt: sdk.firestore.serverTimestamp() },
      { merge: true }
    );
    return clean;
  }
  const bucket = getLocalBucket(uid);
  bucket.preferences = clean;
  saveLocalBucket(uid, bucket);
  return clean;
}

export async function getNotificationSettings(uid) {
  if (getBackendMode() === 'firebase') {
    const { db, sdk } = await getFirebaseServices();
    const snap = await sdk.firestore.getDoc(
      sdk.firestore.doc(db, 'users', uid, 'settings', 'notifications')
    );
    return snap.exists()
      ? { ...DEFAULT_NOTIFICATION_SETTINGS, ...snap.data() }
      : { ...DEFAULT_NOTIFICATION_SETTINGS };
  }
  return { ...DEFAULT_NOTIFICATION_SETTINGS, ...getLocalBucket(uid).notifications };
}

export async function saveNotificationSettings(uid, settings) {
  const clean = { ...DEFAULT_NOTIFICATION_SETTINGS, ...settings };
  if (getBackendMode() === 'firebase') {
    const { db, sdk } = await getFirebaseServices();
    await sdk.firestore.setDoc(
      sdk.firestore.doc(db, 'users', uid, 'settings', 'notifications'),
      { ...clean, updatedAt: sdk.firestore.serverTimestamp() },
      { merge: true }
    );
    return clean;
  }
  const bucket = getLocalBucket(uid);
  bucket.notifications = clean;
  saveLocalBucket(uid, bucket);
  return clean;
}

// ============================================================================
// DEVICES (FCM TOKEN MANAGEMENT — MULTI-DEVICE)
// ============================================================================

export async function saveDeviceToken(uid, deviceId, deviceData) {
  if (getBackendMode() === 'firebase') {
    const { db, sdk } = await getFirebaseServices();
    await sdk.firestore.setDoc(
      sdk.firestore.doc(db, 'users', uid, 'devices', deviceId),
      {
        ...deviceData,
        updatedAt: sdk.firestore.serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  }
  const bucket = getLocalBucket(uid);
  const idx = bucket.devices.findIndex((d) => d.id === deviceId);
  const rec = { id: deviceId, ...deviceData, updatedAt: new Date().toISOString() };
  if (idx >= 0) bucket.devices[idx] = rec;
  else bucket.devices.push(rec);
  saveLocalBucket(uid, bucket);
  return true;
}

export async function listDevices(uid) {
  if (getBackendMode() === 'firebase') {
    const { db, sdk } = await getFirebaseServices();
    const snap = await sdk.firestore.getDocs(sdk.firestore.collection(db, 'users', uid, 'devices'));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  return getLocalBucket(uid).devices || [];
}

export async function removeDeviceToken(uid, deviceId) {
  if (getBackendMode() === 'firebase') {
    const { db, sdk } = await getFirebaseServices();
    await sdk.firestore.deleteDoc(sdk.firestore.doc(db, 'users', uid, 'devices', deviceId));
    return true;
  }
  const bucket = getLocalBucket(uid);
  bucket.devices = (bucket.devices || []).filter((d) => d.id !== deviceId);
  saveLocalBucket(uid, bucket);
  return true;
}
