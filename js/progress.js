/**
 * TUNTASIN — Perhitungan & Visualisasi Progres Belajar (Data Aktual)
 */

import { DIFFICULTY_LEVELS } from './priority.js';
import { escapeHtml } from './ui.js';

export function computeProgressSummary(tasks, nowMs = Date.now()) {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === 'completed').length;
  const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
  const todo = tasks.filter((t) => t.status === 'todo').length;
  const overdue = tasks.filter((t) => t.status !== 'completed' && t.isOverdue).length;
  const dueSoon = tasks.filter((t) => t.status !== 'completed' && !t.isOverdue && t.isDueSoon).length;
  const highPriority = tasks.filter(
    (t) => t.status !== 'completed' && t.priorityCategory === 'Prioritas Utama'
  ).length;
  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

  // Rincian per mata pelajaran
  const subjectMap = new Map();
  tasks.forEach((t) => {
    const key = t.subject || 'Lainnya';
    const cur = subjectMap.get(key) || { subject: key, total: 0, completed: 0 };
    cur.total += 1;
    if (t.status === 'completed') cur.completed += 1;
    subjectMap.set(key, cur);
  });
  const bySubject = Array.from(subjectMap.values()).sort((a, b) => b.total - a.total);

  // Rincian tepat 4 tingkat kesulitan
  const byDifficulty = DIFFICULTY_LEVELS.map((d) => ({
    code: d.code,
    label: d.label,
    total: tasks.filter((t) => t.difficultyLevel === d.code).length,
    completed: tasks.filter((t) => t.difficultyLevel === d.code && t.status === 'completed').length,
  }));

  // Aktivitas 7 hari terakhir berdasarkan tugas selesai (updatedAt)
  const daily = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(nowMs - i * 86400000);
    const label = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'short',
    }).format(d);
    const key = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
    const count = tasks.filter((t) => {
      if (t.status !== 'completed' || !t.updatedAt) return false;
      const ms = typeof t.updatedAt === 'string'
        ? Date.parse(t.updatedAt)
        : typeof t.updatedAt?.toDate === 'function'
          ? t.updatedAt.toDate().getTime()
          : NaN;
      if (!Number.isFinite(ms)) return false;
      const tKey = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(ms));
      return tKey === key;
    }).length;
    daily.push({ label, count });
  }

  return {
    total,
    completed,
    inProgress,
    todo,
    overdue,
    dueSoon,
    highPriority,
    completionRate,
    bySubject,
    byDifficulty,
    daily,
  };
}

export function renderDonutSvg(percent) {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const r = 48;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - clamped / 100);
  return `
    <svg class="donut-svg" viewBox="0 0 124 124" role="img" aria-label="Persentase selesai ${clamped}%">
      <circle cx="62" cy="62" r="${r}" fill="none" stroke="#E2E8F0" stroke-width="14"/>
      <circle cx="62" cy="62" r="${r}" fill="none" stroke="#4F46E5" stroke-width="14"
        stroke-linecap="round"
        stroke-dasharray="${circ.toFixed(2)}"
        stroke-dashoffset="${offset.toFixed(2)}"
        transform="rotate(-90 62 62)"/>
      <text x="62" y="60" text-anchor="middle" font-size="22" font-weight="800" fill="#0F172A">${clamped}%</text>
      <text x="62" y="77" text-anchor="middle" font-size="11" font-weight="600" fill="#64748B">Selesai</text>
    </svg>
  `;
}

export function renderBarRows(items, color = 'var(--primary)') {
  if (!items.length) {
    return `<p class="text-sm text-secondary">Belum ada data untuk ditampilkan.</p>`;
  }
  return `
    <div class="bar-chart">
      ${items
        .map((it) => {
          const pct = it.total > 0 ? Math.round((it.completed / it.total) * 100) : 0;
          return `
            <div class="bar-row">
              <div class="bar-row-head">
                <span class="fw-600">${escapeHtml(it.label || it.subject)}</span>
                <span class="text-secondary">${it.completed}/${it.total} selesai (${pct}%)</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${pct}%; background:${color}"></div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}
