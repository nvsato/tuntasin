/**
 * TUNTASIN — Komponen Antarmuka Bersama (Shell, Navigasi, Modal, Toast, Format)
 */

import { APP_TIMEZONE } from './firebase-config.js';
import { getBackendMode } from './storage.js';

export const ICONS = {
  home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 10v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V10"/></svg>`,
  tasks: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="m8 11 2 2 4-4"/><path d="M8 16h8"/></svg>`,
  priority: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6L3.3 9.4l6-.9L12 3Z"/></svg>`,
  schedule: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 15 2 2 4-4"/></svg>`,
  profile: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6"/></svg>`,
  progress: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m7 14 4-4 4 3 5-6"/></svg>`,
  bell: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  calendar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>`,
  alert: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 13 4 4L19 7"/></svg>`,
  edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
  chevronRight: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`,
  eye: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.9 4.2A9.8 9.8 0 0 1 12 4c6.5 0 10 8 10 8a17 17 0 0 1-2.2 3.2"/><path d="M6.6 6.6A16.5 16.5 0 0 0 2 12s3.5 8 10 8a9.8 9.8 0 0 0 5.4-1.6"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`,
  logout: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/></svg>`,
  flame: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1-2.1-.2-4 1-6 2.5 2.5 5 5.5 5 9a5 5 0 1 1-10 0c0-1.2.4-2.3 1-3.2"/></svg>`,
};

const NAV_ITEMS = [
  { key: 'dashboard', label: 'Beranda', href: '/pages/dashboard.html', icon: ICONS.home },
  { key: 'tasks', label: 'Tugas', href: '/pages/tasks.html', icon: ICONS.tasks },
  { key: 'priority', label: 'Prioritas', href: '/pages/priority.html', icon: ICONS.priority },
  { key: 'schedule', label: 'Jadwal', href: '/pages/schedule.html', icon: ICONS.schedule },
  { key: 'profile', label: 'Profil', href: '/pages/profile.html', icon: ICONS.profile },
];

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getInitials(name) {
  const parts = String(name || 'S').trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

export function formatDeadline(dueAt) {
  const date = new Date(dueAt);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: APP_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date) + ' WIB';
}

export function formatShortDate(dateObj) {
  const date = dateObj instanceof Date ? dateObj : new Date(dateObj);
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: APP_TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

export function formatTimeWib(dateObj) {
  const date = dateObj instanceof Date ? dateObj : new Date(dateObj);
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: APP_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date).replace('.', ':');
}

export function toJakartaDateKey(dateObj) {
  const date = dateObj instanceof Date ? dateObj : new Date(dateObj);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function toLocalDateInputValue(isoString) {
  const date = isoString ? new Date(isoString) : new Date(Date.now() + 24 * 3600 * 1000);
  if (Number.isNaN(date.getTime())) return '';
  return toJakartaDateKey(date);
}

export function toLocalTimeInputValue(isoString) {
  const date = isoString ? new Date(isoString) : new Date(Date.now() + 24 * 3600 * 1000);
  if (Number.isNaN(date.getTime())) return '20:00';
  return formatTimeWib(date);
}

/**
 * Menggabungkan tanggal (YYYY-MM-DD) dan jam (HH:MM) dalam zona Asia/Jakarta (+07:00) menjadi ISO string.
 */
export function combineJakartaDateTime(dateStr, timeStr) {
  const cleanDate = String(dateStr || '').trim();
  const cleanTime = String(timeStr || '23:59').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) || !/^\d{2}:\d{2}$/.test(cleanTime)) {
    return null;
  }
  const iso = `${cleanDate}T${cleanTime}:00+07:00`;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export function formatRelativeTime(dueAt, nowMs = Date.now()) {
  const dueMs = Date.parse(dueAt);
  if (!Number.isFinite(dueMs)) return '-';
  const diffMin = Math.round((dueMs - nowMs) / 60000);
  if (diffMin < 0) {
    const absMin = Math.abs(diffMin);
    if (absMin < 60) return `Terlambat ${absMin} menit`;
    const absHrs = Math.floor(absMin / 60);
    if (absHrs < 24) return `Terlambat ${absHrs} jam`;
    return `Terlambat ${Math.floor(absHrs / 24)} hari`;
  }
  if (diffMin < 60) return `${diffMin} menit lagi`;
  const hrs = Math.floor(diffMin / 60);
  if (hrs < 24) return `${hrs} jam lagi`;
  const days = Math.floor(hrs / 24);
  return `${days} hari lagi`;
}

export function formatMinutes(mins) {
  const m = Number(mins) || 0;
  if (m < 60) return `${m} menit`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `${h} jam ${rem} mnt` : `${h} jam`;
}

/**
 * Membangun App Shell: Sidebar (desktop), Topbar, Bottom Navigation (mobile), dan Toast Container.
 */
export function renderAppShell({ activeNav, user, showFab = true, hasUrgentAlert = false }) {
  const navLinksHtml = NAV_ITEMS.map(
    (item) => `
      <a href="${item.href}" class="${activeNav === item.key ? 'active' : ''}" aria-current="${activeNav === item.key ? 'page' : 'false'}">
        ${item.icon}
        <span>${item.label}</span>
      </a>`
  ).join('');

  const mode = getBackendMode();
  const displayName = user?.displayName || user?.name || 'Siswa';
  const accountLabel =
    mode === 'firebase' ? 'Akun perangkat ini' : 'Mode Uji Coba Lokal';
  const modeBannerHtml =
    mode === 'local'
      ? `<div class="mode-banner warning">
          <span><strong>Mode Uji Coba Lokal:</strong> Firebase belum dikonfigurasi. Profil simulasi & data hanya berada di browser/perangkat ini, dan pengingat latar belakang belum aktif.</span>
          <a href="/pages/profile.html#firebase-status">Panduan</a>
        </div>`
      : '';

  const shell = document.getElementById('app-shell');
  const existingMain = document.getElementById('page-content');
  const contentNode = existingMain || document.createElement('div');
  contentNode.id = 'page-content';
  contentNode.className = 'page-content';

  shell.className = 'app-shell';
  shell.innerHTML = `
    <aside class="sidebar" aria-label="Navigasi utama">
      <a href="/pages/dashboard.html" class="sidebar-brand">
        <img src="/assets/icons/icon-192.png" alt="Logo Tuntasin">
        <div>
          <strong>Tuntasin</strong>
          <span>Atur Strategi, Tuntaskan Tugas</span>
        </div>
      </a>
      <nav class="sidebar-nav">
        ${navLinksHtml}
        <a href="/pages/progress.html" class="${activeNav === 'progress' ? 'active' : ''}">
          ${ICONS.progress}
          <span>Progres Belajar</span>
        </a>
      </nav>
      <div class="sidebar-footer">
        <div class="sidebar-user">
          <div class="avatar">${escapeHtml(getInitials(displayName))}</div>
          <div class="sidebar-user-info">
            <strong>${escapeHtml(displayName)}</strong>
            <span>${escapeHtml(accountLabel)}</span>
          </div>
        </div>
      </div>
    </aside>

    <div class="main-area">
      <header class="topbar">
        <a href="/pages/dashboard.html" class="topbar-brand">
          <img src="/assets/icons/icon-192.png" alt="Logo Tuntasin">
          <div class="topbar-brand-text">
            <strong>Tuntasin</strong>
            <span>Atur Strategi, Tuntaskan Tugas</span>
          </div>
        </a>
        <div class="topbar-actions">
          <a href="/pages/profile.html#notifications" class="btn-icon" aria-label="Pengaturan pengingat" title="Pengingat">
            ${ICONS.bell}
            ${hasUrgentAlert ? '<span class="icon-badge-dot" aria-hidden="true"></span>' : ''}
          </a>
          <a href="/pages/tasks.html?new=1" class="btn btn-primary btn-sm" aria-label="Tambah tugas baru">
            ${ICONS.plus}
            <span>Tambah Tugas</span>
          </a>
        </div>
      </header>
      <div id="mode-banner-slot" style="padding: 12px 16px 0; max-width: 1120px; width: 100%; margin: 0 auto;" class="${modeBannerHtml ? '' : 'hidden'}">
        ${modeBannerHtml}
      </div>
      <main id="page-slot"></main>
    </div>

    <nav class="bottom-nav" aria-label="Navigasi bawah">
      ${navLinksHtml}
    </nav>

    ${
      showFab
        ? `<a href="/pages/tasks.html?new=1" class="fab" aria-label="Tambah tugas baru">${ICONS.plus}</a>`
        : ''
    }
  `;

  const slot = document.getElementById('page-slot');
  slot.replaceWith(contentNode);
  ensureToastContainer();
}

function ensureToastContainer() {
  let c = document.getElementById('toast-container');
  if (!c) {
    c = document.createElement('div');
    c.id = 'toast-container';
    c.className = 'toast-container';
    c.setAttribute('role', 'status');
    c.setAttribute('aria-live', 'polite');
    document.body.appendChild(c);
  }
  return c;
}

export function showToast({ title, message = '', type = 'info', actionLabel = '', onAction = null, duration = 4500 }) {
  const container = ensureToastContainer();
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `
    <div>
      <div class="toast-title">${escapeHtml(title)}</div>
      ${message ? `<div class="toast-msg">${escapeHtml(message)}</div>` : ''}
    </div>
    ${actionLabel ? `<button type="button" class="toast-action">${escapeHtml(actionLabel)}</button>` : ''}
  `;
  container.appendChild(el);

  const remove = () => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(-6px)';
    setTimeout(() => el.remove(), 180);
  };

  if (actionLabel && typeof onAction === 'function') {
    el.querySelector('.toast-action').addEventListener('click', () => {
      onAction();
      remove();
    });
  }

  if (duration > 0) setTimeout(remove, duration);
  return remove;
}

/**
 * Dialog modal serbaguna (sheet bawah di mobile, modal tengah di desktop).
 */
export function openModal({ title, bodyHtml, footerHtml = '', onClose = null, maxWidth = '560px' }) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.innerHTML = `
    <div class="modal-panel" style="max-width:${maxWidth}">
      <div class="modal-header">
        <h2>${escapeHtml(title)}</h2>
        <button type="button" class="btn-icon" data-modal-close aria-label="Tutup">
          ${ICONS.close}
        </button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
    </div>
  `;

  const close = () => {
    document.removeEventListener('keydown', onKey);
    backdrop.remove();
    if (typeof onClose === 'function') onClose();
  };

  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  backdrop.querySelectorAll('[data-modal-close]').forEach((btn) => btn.addEventListener('click', close));
  document.addEventListener('keydown', onKey);
  document.body.appendChild(backdrop);

  return { backdrop, close };
}

export function confirmDialog({ title, message, confirmLabel = 'Ya, Lanjutkan', cancelLabel = 'Batal', danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const modal = openModal({
      title,
      bodyHtml: `<p class="text-secondary" style="line-height:1.55">${escapeHtml(message)}</p>`,
      footerHtml: `
        <button type="button" class="btn btn-outline" data-cancel>${escapeHtml(cancelLabel)}</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm>${escapeHtml(confirmLabel)}</button>
      `,
      onClose: () => {
        if (!settled) resolve(false);
      },
    });
    modal.backdrop.querySelector('[data-cancel]').addEventListener('click', () => {
      settled = true;
      modal.close();
      resolve(false);
    });
    modal.backdrop.querySelector('[data-confirm]').addEventListener('click', () => {
      settled = true;
      modal.close();
      resolve(true);
    });
  });
}

export function getGreeting(name) {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIMEZONE,
    hour: 'numeric',
    hour12: false,
  }).format(new Date());
  const hour = Number(hourStr);
  const first = String(name || 'teman').trim().split(/\s+/)[0];
  let salutation = 'Halo';
  if (hour >= 4 && hour < 11) salutation = 'Selamat pagi';
  else if (hour >= 11 && hour < 15) salutation = 'Selamat siang';
  else if (hour >= 15 && hour < 18) salutation = 'Selamat sore';
  else salutation = 'Selamat malam';
  return `${salutation}, ${first}!`;
}
