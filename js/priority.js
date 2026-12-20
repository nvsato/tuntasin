/**
 * TUNTASIN — Logika Tingkat Kesulitan & Rekomendasi Prioritas
 * ---------------------------------------------------------------------------
 * Modul murni (tanpa ketergantungan DOM/UI).
 *
 * ATURAN KETAT TINGKAT KESULITAN:
 * Tepat 4 level — TIDAK BOLEH ada nilai tengah / pilihan lain di luar keempat ini:
 *   1. very_easy — Sangat Mudah (1)
 *   2. easy      — Mudah (2)
 *   3. hard      — Sulit (3)
 *   4. very_hard — Sangat Sulit (4)
 *
 * RUMUS PRIORITAS:
 *   P = (0.5 * D) + (0.3 * K) + (0.2 * E)
 *   D = skor urgensi deadline (1–4)
 *   K = skor kesulitan (1–4)
 *   E = skor estimasi waktu pengerjaan (1–4)
 */

export const DIFFICULTY_LEVELS = Object.freeze([
  {
    code: 'very_easy',
    score: 1,
    label: 'Sangat Mudah',
    badgeClass: 'badge-success',
    description: 'Tugas sederhana yang dapat diselesaikan dengan sedikit usaha.',
  },
  {
    code: 'easy',
    score: 2,
    label: 'Mudah',
    badgeClass: 'badge-secondary',
    description: 'Membutuhkan pemahaman dasar dan langkah pengerjaan sederhana.',
  },
  {
    code: 'hard',
    score: 3,
    label: 'Sulit',
    badgeClass: 'badge-warning',
    description: 'Membutuhkan konsentrasi, pemahaman mendalam, atau beberapa tahapan.',
  },
  {
    code: 'very_hard',
    score: 4,
    label: 'Sangat Sulit',
    badgeClass: 'badge-danger',
    description: 'Tugas kompleks yang memerlukan usaha besar atau pengerjaan bertahap.',
  },
]);

export const DIFFICULTY_MAP = Object.freeze(
  DIFFICULTY_LEVELS.reduce((acc, item) => {
    acc[item.code] = item;
    return acc;
  }, {})
);

export const PRIORITY_WEIGHTS = Object.freeze({
  deadline: 0.5,
  difficulty: 0.3,
  estimate: 0.2,
});

export const PRIORITY_CATEGORIES = Object.freeze({
  HIGH: 'Prioritas Utama',
  NEXT: 'Prioritas Berikutnya',
  LOW: 'Prioritas Rendah',
});

export const DEFAULT_SUBJECTS = Object.freeze([
  'Matematika',
  'Bahasa Indonesia',
  'Bahasa Inggris',
  'IPA',
  'IPS',
  'PPKn',
  'Informatika',
  'Pendidikan Agama',
  'Seni Budaya',
  'PJOK',
  'Prakarya',
  'Bahasa Daerah',
]);

export const TASK_STATUSES = Object.freeze([
  { code: 'todo', label: 'Belum Dikerjakan', badgeClass: 'badge-neutral' },
  { code: 'in_progress', label: 'Sedang Dikerjakan', badgeClass: 'badge-primary' },
  { code: 'completed', label: 'Selesai', badgeClass: 'badge-success' },
]);

export const TASK_STATUS_MAP = Object.freeze(
  TASK_STATUSES.reduce((acc, item) => {
    acc[item.code] = item;
    return acc;
  }, {})
);

/**
 * Validasi dan kembalikan metadata tingkat kesulitan.
 * Menolak nilai di luar 4 kode resmi.
 */
export function getDifficultyInfo(code) {
  return DIFFICULTY_MAP[code] || null;
}

export function isValidDifficulty(code) {
  return Object.prototype.hasOwnProperty.call(DIFFICULTY_MAP, code);
}

/**
 * Mengonversi nilai tanggal (Date, Timestamp Firestore, ISO string, atau ms) ke milidetik.
 */
export function toEpochMs(value) {
  if (!value) return NaN;
  if (typeof value === 'number') return value;
  if (value instanceof Date) return value.getTime();
  if (typeof value.toDate === 'function') return value.toDate().getTime();
  if (typeof value.seconds === 'number') {
    return value.seconds * 1000 + Math.floor((value.nanoseconds || 0) / 1e6);
  }
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : NaN;
}

/**
 * Menghitung skor urgensi deadline (D: 1–4) dan status keterlambatan.
 */
export function calculateDeadlineScore(dueAt, nowMs = Date.now()) {
  const dueMs = toEpochMs(dueAt);
  if (!Number.isFinite(dueMs)) {
    return { score: 1, hoursLeft: Infinity, isOverdue: false, label: 'Waktu tidak valid' };
  }

  const diffMs = dueMs - nowMs;
  const hoursLeft = diffMs / (1000 * 60 * 60);

  if (diffMs < 0) {
    return { score: 4, hoursLeft, isOverdue: true, label: 'Terlambat' };
  }
  if (hoursLeft <= 24) {
    return { score: 4, hoursLeft, isOverdue: false, label: 'Maksimal 24 jam' };
  }
  if (hoursLeft <= 72) {
    return { score: 3, hoursLeft, isOverdue: false, label: '1–3 hari lagi' };
  }
  if (hoursLeft <= 168) {
    return { score: 2, hoursLeft, isOverdue: false, label: '3–7 hari lagi' };
  }
  return { score: 1, hoursLeft, isOverdue: false, label: 'Lebih dari 7 hari' };
}

/**
 * Menghitung skor estimasi pengerjaan (E: 1–4).
 */
export function calculateEstimateScore(estimatedMinutes) {
  const mins = Number(estimatedMinutes);
  if (!Number.isFinite(mins) || mins <= 30) return 1;
  if (mins <= 60) return 2;
  if (mins <= 120) return 3;
  return 4;
}

/**
 * Menentukan kategori prioritas dari skor akhir (1.00–4.00).
 */
export function getPriorityCategory(score) {
  if (score >= 3.0) return PRIORITY_CATEGORIES.HIGH;
  if (score >= 2.0) return PRIORITY_CATEGORIES.NEXT;
  return PRIORITY_CATEGORIES.LOW;
}

export function getPriorityCategoryClass(category) {
  if (category === PRIORITY_CATEGORIES.HIGH) return 'utama';
  if (category === PRIORITY_CATEGORIES.NEXT) return 'berikutnya';
  return 'rendah';
}

export function getPriorityBadgeClass(category) {
  if (category === PRIORITY_CATEGORIES.HIGH) return 'badge-danger';
  if (category === PRIORITY_CATEGORIES.NEXT) return 'badge-warning';
  return 'badge-secondary';
}

/**
 * Menghasilkan penjelasan berbahasa Indonesia yang mudah dipahami siswa.
 */
export function buildPriorityReason({
  title,
  category,
  deadlineInfo,
  difficultyInfo,
  estimatedMinutes,
  status,
}) {
  if (status === 'completed') {
    return `Tugas "${title}" sudah selesai. Kerja bagus!`;
  }

  const parts = [];

  if (deadlineInfo.isOverdue) {
    parts.push('tenggat waktunya sudah terlewat');
  } else if (deadlineInfo.score === 4) {
    parts.push('tenggat waktunya sangat dekat (kurang dari 24 jam)');
  } else if (deadlineInfo.score === 3) {
    parts.push('tenggat waktunya tinggal 1–3 hari lagi');
  } else if (deadlineInfo.score === 2) {
    parts.push('tenggat waktunya masih sekitar 4–7 hari lagi');
  } else {
    parts.push('tenggat waktunya masih cukup longgar (lebih dari 7 hari)');
  }

  if (difficultyInfo.score >= 3) {
    parts.push(`tingkat kesulitannya ${difficultyInfo.label.toLowerCase()}`);
  } else {
    parts.push(`tingkat kesulitannya ${difficultyInfo.label.toLowerCase()}`);
  }

  const mins = Number(estimatedMinutes) || 0;
  if (mins > 120) {
    parts.push(`membutuhkan waktu pengerjaan yang cukup panjang (${mins} menit)`);
  } else if (mins > 60) {
    parts.push(`perkiraan waktunya sekitar ${mins} menit`);
  } else {
    parts.push(`dapat diselesaikan relatif cepat (sekitar ${mins} menit)`);
  }

  if (deadlineInfo.isOverdue) {
    return `Perlu segera ditangani karena ${parts[0]}, ${parts[1]}, dan ${parts[2]}. Kamu bisa langsung mengerjakannya atau mengatur ulang jadwal belajar.`;
  }

  if (category === PRIORITY_CATEGORIES.HIGH) {
    return `Direkomendasikan untuk dikerjakan terlebih dahulu karena ${parts[0]}, ${parts[1]}, serta ${parts[2]}.`;
  }

  if (category === PRIORITY_CATEGORIES.NEXT) {
    return `Sebaiknya mulai dicicil setelah tugas utama selesai karena ${parts[0]}, ${parts[1]}, dan ${parts[2]}.`;
  }

  return `Dapat dijadwalkan belakangan karena ${parts[0]}, ${parts[1]}, serta ${parts[2]}.`;
}

/**
 * Menghitung seluruh atribut prioritas sebuah tugas.
 */
export function evaluateTaskPriority(task, nowMs = Date.now()) {
  const diffInfo = getDifficultyInfo(task.difficultyLevel) || DIFFICULTY_LEVELS[1];
  const deadlineInfo = calculateDeadlineScore(task.dueAt, nowMs);
  const estimateScore = calculateEstimateScore(task.estimatedMinutes);

  const rawScore =
    PRIORITY_WEIGHTS.deadline * deadlineInfo.score +
    PRIORITY_WEIGHTS.difficulty * diffInfo.score +
    PRIORITY_WEIGHTS.estimate * estimateScore;

  // Pembulatan 2 desimal yang aman secara numerik
  const priorityScore = Math.round((rawScore + Number.EPSILON) * 100) / 100;
  const isCompleted = task.status === 'completed';
  const isOverdue = !isCompleted && deadlineInfo.isOverdue;
  const isDueSoon = !isCompleted && !isOverdue && deadlineInfo.hoursLeft <= 24;
  const priorityCategory = getPriorityCategory(priorityScore);

  const reason = buildPriorityReason({
    title: task.title || 'Tugas',
    category: priorityCategory,
    deadlineInfo: { ...deadlineInfo, isOverdue },
    difficultyInfo: diffInfo,
    estimatedMinutes: task.estimatedMinutes,
    status: task.status,
  });

  return {
    ...task,
    difficultyLevel: diffInfo.code,
    difficultyScore: diffInfo.score,
    difficultyLabel: diffInfo.label,
    deadlineScore: deadlineInfo.score,
    deadlineLabel: isOverdue ? 'Terlambat' : deadlineInfo.label,
    estimateScore,
    hoursLeft: deadlineInfo.hoursLeft,
    priorityScore,
    priorityCategory,
    priorityReason: reason,
    isOverdue,
    isDueSoon,
  };
}

/**
 * Mengurutkan tugas aktif untuk daftar Rekomendasi Prioritas:
 * 1. Tugas terlambat (isOverdue) diberi perhatian khusus di urutan paling atas.
 * 2. Skor prioritas tertinggi lebih dulu.
 * 3. Jika skor sama, dahulukan tenggat waktu yang paling dekat.
 * Tugas selesai dikeluarkan dari daftar prioritas aktif.
 */
export function getActivePriorityList(tasks, nowMs = Date.now()) {
  return tasks
    .filter((t) => t.status !== 'completed')
    .map((t) => evaluateTaskPriority(t, nowMs))
    .sort((a, b) => {
      if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
      if (Math.abs(b.priorityScore - a.priorityScore) > 0.0001) {
        return b.priorityScore - a.priorityScore;
      }
      return toEpochMs(a.dueAt) - toEpochMs(b.dueAt);
    });
}
