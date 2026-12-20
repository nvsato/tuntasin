/**
 * TUNTASIN — Komponen & Formulir Manajemen Tugas
 * ---------------------------------------------------------------------------
 * Menggunakan tepat empat tingkat kesulitan:
 *   Sangat Mudah (very_easy), Mudah (easy), Sulit (hard), Sangat Sulit (very_hard).
 */

import {
  DIFFICULTY_LEVELS,
  DEFAULT_SUBJECTS,
  TASK_STATUSES,
  TASK_STATUS_MAP,
  getDifficultyInfo,
  getPriorityBadgeClass,
  getPriorityCategoryClass,
} from './priority.js';
import { saveTask, updateTaskStatus, deleteTask } from './storage.js';
import {
  ICONS,
  escapeHtml,
  formatDeadline,
  formatRelativeTime,
  formatMinutes,
  toLocalDateInputValue,
  toLocalTimeInputValue,
  combineJakartaDateTime,
  openModal,
  confirmDialog,
  showToast,
} from './ui.js';

export function renderTaskCard(task, { showReason = false } = {}) {
  const diff = getDifficultyInfo(task.difficultyLevel) || DIFFICULTY_LEVELS[1];
  const statusInfo = TASK_STATUS_MAP[task.status] || TASK_STATUS_MAP.todo;
  const prioClass =
    task.status === 'completed'
      ? 'status-completed'
      : `priority-${getPriorityCategoryClass(task.priorityCategory)}`;

  return `
    <article class="task-card ${prioClass}" data-task-id="${escapeHtml(task.id)}">
      <div class="task-card-header">
        <div style="min-width:0;flex:1">
          <div class="task-subject">${escapeHtml(task.subject)}</div>
          <h3 class="task-title">${escapeHtml(task.title)}</h3>
        </div>
        ${
          task.status === 'completed'
            ? `<span class="badge badge-success">${statusInfo.label}</span>`
            : task.isOverdue
              ? `<span class="badge badge-danger">Terlambat</span>`
              : `<span class="badge ${getPriorityBadgeClass(task.priorityCategory)}">${escapeHtml(task.priorityCategory)}</span>`
        }
      </div>

      <div class="task-meta">
        <span class="task-meta-item ${task.isOverdue ? 'text-danger fw-600' : ''}">
          ${ICONS.calendar}
          ${escapeHtml(formatDeadline(task.dueAt))}
          ${task.status !== 'completed' ? `(${escapeHtml(formatRelativeTime(task.dueAt))})` : ''}
        </span>
        <span class="task-meta-item">
          ${ICONS.clock}
          ${escapeHtml(formatMinutes(task.estimatedMinutes))}
        </span>
        <span class="badge ${diff.badgeClass}">${escapeHtml(diff.label)}</span>
      </div>

      ${showReason ? `<div class="task-reason">${escapeHtml(task.priorityReason)}</div>` : ''}

      <div class="task-footer">
        <span class="badge ${statusInfo.badgeClass}">${escapeHtml(statusInfo.label)}</span>
        <div class="row-wrap" style="gap:6px">
          <button type="button" class="btn btn-soft btn-sm" data-action="detail" data-task-id="${escapeHtml(task.id)}">
            Detail
          </button>
          ${
            task.status !== 'completed'
              ? `<button type="button" class="btn btn-outline btn-sm" data-action="complete" data-task-id="${escapeHtml(task.id)}">
                  ${ICONS.check} Selesai
                </button>`
              : `<button type="button" class="btn btn-outline btn-sm" data-action="reopen" data-task-id="${escapeHtml(task.id)}">
                  Buka Lagi
                </button>`
          }
        </div>
      </div>
    </article>
  `;
}

/**
 * Membuka formulir Tambah / Edit Tugas dalam modal yang ramah sentuh.
 */
export function openTaskFormModal({ uid, task = null, onSaved = null }) {
  const isEdit = Boolean(task && task.id);
  const defaultDate = isEdit ? toLocalDateInputValue(task.dueAt) : toLocalDateInputValue();
  const defaultTime = isEdit ? toLocalTimeInputValue(task.dueAt) : '20:00';
  const currentDiff = isEdit ? task.difficultyLevel : '';

  const subjectOptions = DEFAULT_SUBJECTS.map(
    (subj) =>
      `<option value="${escapeHtml(subj)}" ${isEdit && task.subject === subj ? 'selected' : ''}>${escapeHtml(subj)}</option>`
  ).join('');

  const customSubject =
    isEdit && task.subject && !DEFAULT_SUBJECTS.includes(task.subject)
      ? `<option value="${escapeHtml(task.subject)}" selected>${escapeHtml(task.subject)}</option>`
      : '';

  const difficultyCardsHtml = DIFFICULTY_LEVELS.map(
    (d) => `
      <label class="difficulty-option ${currentDiff === d.code ? 'selected' : ''}" data-diff="${d.code}">
        <input type="radio" name="difficultyLevel" value="${d.code}" ${currentDiff === d.code ? 'checked' : ''}>
        <div class="diff-head">
          <span class="diff-title">${escapeHtml(d.label)}</span>
          <span class="diff-level">Level ${d.score}</span>
        </div>
        <span class="diff-desc">${escapeHtml(d.description)}</span>
      </label>`
  ).join('');

  const statusOptions = TASK_STATUSES.map(
    (s) =>
      `<option value="${s.code}" ${(isEdit ? task.status : 'todo') === s.code ? 'selected' : ''}>${escapeHtml(s.label)}</option>`
  ).join('');

  const modal = openModal({
    title: isEdit ? 'Edit Tugas' : 'Tambah Tugas Baru',
    maxWidth: '620px',
    bodyHtml: `
      <form id="task-form" novalidate>
        <div class="form-group">
          <label class="form-label" for="tf-title">Nama tugas<span class="req">*</span></label>
          <input id="tf-title" name="title" class="input" type="text" placeholder="Contoh: Latihan Persamaan Linear Hal. 45" value="${escapeHtml(isEdit ? task.title : '')}" required>
          <div class="form-error" data-err="title"></div>
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label" for="tf-subject">Mata pelajaran<span class="req">*</span></label>
            <select id="tf-subject" name="subject" class="select" required>
              <option value="">Pilih mata pelajaran</option>
              ${customSubject}
              ${subjectOptions}
              <option value="Lainnya" ${isEdit && task.subject === 'Lainnya' ? 'selected' : ''}>Lainnya</option>
            </select>
            <div class="form-error" data-err="subject"></div>
          </div>

          <div class="form-group">
            <label class="form-label" for="tf-status">Status pengerjaan</label>
            <select id="tf-status" name="status" class="select">${statusOptions}</select>
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label" for="tf-date">Tanggal tenggat<span class="req">*</span></label>
            <input id="tf-date" name="dueDate" class="input" type="date" value="${escapeHtml(defaultDate)}" required>
            <div class="form-error" data-err="dueDate"></div>
          </div>
          <div class="form-group">
            <label class="form-label" for="tf-time">Jam tenggat (WIB)<span class="req">*</span></label>
            <input id="tf-time" name="dueTime" class="input" type="time" value="${escapeHtml(defaultTime)}" required>
            <div class="form-error" data-err="dueTime"></div>
          </div>
        </div>

        <div class="form-group">
          <span class="form-label">Tingkat kesulitan<span class="req">*</span></span>
          <div class="difficulty-grid" role="radiogroup" aria-label="Tingkat kesulitan">
            ${difficultyCardsHtml}
          </div>
          <div class="form-error" data-err="difficultyLevel"></div>
        </div>

        <div class="form-group">
          <label class="form-label" for="tf-minutes">Estimasi waktu pengerjaan (menit)<span class="req">*</span></label>
          <input id="tf-minutes" name="estimatedMinutes" class="input" type="number" min="5" max="1440" step="5" placeholder="Contoh: 45" value="${escapeHtml(isEdit ? task.estimatedMinutes : 45)}" required>
          <div class="form-hint">Perkiraan berapa menit yang kamu butuhkan hingga selesai.</div>
          <div class="form-error" data-err="estimatedMinutes"></div>
        </div>

        <div class="form-group" style="margin-bottom:0">
          <label class="form-label" for="tf-desc">Deskripsi atau catatan (opsional)</label>
          <textarea id="tf-desc" name="description" class="textarea" placeholder="Tambahkan instruksi guru, nomor halaman, atau bahan yang dibutuhkan...">${escapeHtml(isEdit ? task.description : '')}</textarea>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-outline" data-modal-close>Batal</button>
      <button type="submit" form="task-form" class="btn btn-primary" id="tf-submit">
        ${isEdit ? 'Simpan Perubahan' : 'Simpan Tugas'}
      </button>
    `,
  });

  const form = modal.backdrop.querySelector('#task-form');
  const clearErrors = () => {
    form.querySelectorAll('.form-error').forEach((el) => { el.textContent = ''; });
    form.querySelectorAll('.invalid').forEach((el) => el.classList.remove('invalid'));
  };
  const setErr = (field, msg) => {
    const errEl = form.querySelector(`[data-err="${field}"]`);
    if (errEl) errEl.textContent = msg;
    const inputEl = form.querySelector(`[name="${field}"]`);
    if (inputEl && inputEl.type !== 'radio') inputEl.classList.add('invalid');
  };

  form.querySelectorAll('.difficulty-option input').forEach((radio) => {
    radio.addEventListener('change', () => {
      form.querySelectorAll('.difficulty-option').forEach((lbl) => lbl.classList.remove('selected'));
      radio.closest('.difficulty-option').classList.add('selected');
      const errEl = form.querySelector('[data-err="difficultyLevel"]');
      if (errEl) errEl.textContent = '';
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();

    const title = form.title.value.trim();
    const subject = form.subject.value.trim();
    const status = form.status.value;
    const dueDate = form.dueDate.value;
    const dueTime = form.dueTime.value;
    const difficultyLevel = form.difficultyLevel.value;
    const estimatedMinutes = Number(form.estimatedMinutes.value);
    const description = form.description.value.trim();

    let valid = true;
    if (!title) { setErr('title', 'Nama tugas tidak boleh kosong.'); valid = false; }
    if (!subject) { setErr('subject', 'Pilih mata pelajaran terlebih dahulu.'); valid = false; }
    if (!dueDate) { setErr('dueDate', 'Tanggal tenggat wajib diisi.'); valid = false; }
    if (!dueTime) { setErr('dueTime', 'Jam tenggat wajib diisi.'); valid = false; }
    if (!difficultyLevel) { setErr('difficultyLevel', 'Pilih salah satu tingkat kesulitan.'); valid = false; }
    if (!Number.isFinite(estimatedMinutes) || estimatedMinutes < 5 || estimatedMinutes > 1440) {
      setErr('estimatedMinutes', 'Masukkan estimasi antara 5 sampai 1440 menit.');
      valid = false;
    }
    const dueAt = combineJakartaDateTime(dueDate, dueTime);
    if (dueDate && dueTime && !dueAt) {
      setErr('dueDate', 'Format tanggal atau jam tenggat belum sesuai.');
      valid = false;
    }
    if (!valid) return;

    const btn = modal.backdrop.querySelector('#tf-submit');
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';

    try {
      const saved = await saveTask(
        uid,
        { title, subject, status, dueAt, difficultyLevel, estimatedMinutes, description },
        isEdit ? task.id : null
      );
      showToast({
        title: isEdit ? 'Perubahan disimpan' : 'Tugas berhasil disimpan',
        message: `"${saved.title}" masuk kategori ${saved.priorityCategory}.`,
        type: 'success',
      });
      modal.close();
      if (typeof onSaved === 'function') onSaved(saved);
    } catch (err) {
      showToast({ title: 'Belum bisa menyimpan', message: err.message, type: 'danger' });
      btn.disabled = false;
      btn.textContent = isEdit ? 'Simpan Perubahan' : 'Simpan Tugas';
    }
  });

  return modal;
}

/**
 * Membuka modal Detail Tugas dengan informasi prioritas, tombol ubah status, edit, dan hapus.
 */
export function openTaskDetailModal({ uid, task, onChanged = null }) {
  const diff = getDifficultyInfo(task.difficultyLevel) || DIFFICULTY_LEVELS[1];
  const statusInfo = TASK_STATUS_MAP[task.status] || TASK_STATUS_MAP.todo;

  const modal = openModal({
    title: 'Detail Tugas',
    maxWidth: '580px',
    bodyHtml: `
      <div class="stack-md">
        <div>
          <div class="row-wrap mb-2">
            <span class="badge badge-primary">${escapeHtml(task.subject)}</span>
            ${
              task.status === 'completed'
                ? `<span class="badge badge-success">${statusInfo.label}</span>`
                : task.isOverdue
                  ? `<span class="badge badge-danger">Terlambat</span>`
                  : `<span class="badge ${getPriorityBadgeClass(task.priorityCategory)}">${escapeHtml(task.priorityCategory)}</span>`
            }
          </div>
          <h3 style="font-size:1.25rem">${escapeHtml(task.title)}</h3>
        </div>

        <div class="task-reason">
          <strong>Alasan rekomendasi:</strong><br>
          ${escapeHtml(task.priorityReason)}
        </div>

        <div class="factor-grid">
          <div class="factor-box">
            <span class="label">Skor Prioritas</span>
            <span class="val">${task.priorityScore.toFixed(2)} / 4</span>
          </div>
          <div class="factor-box">
            <span class="label">Kesulitan</span>
            <span class="val">${escapeHtml(diff.label)}</span>
          </div>
          <div class="factor-box">
            <span class="label">Estimasi</span>
            <span class="val">${escapeHtml(formatMinutes(task.estimatedMinutes))}</span>
          </div>
        </div>

        <div class="card" style="background:var(--bg); padding:13px 14px">
          <div class="text-xs text-secondary fw-600">Tenggat Waktu</div>
          <div class="fw-700 mt-1 ${task.isOverdue ? 'text-danger' : ''}">${escapeHtml(formatDeadline(task.dueAt))}</div>
          ${task.status !== 'completed' ? `<div class="text-xs text-secondary mt-1">${escapeHtml(formatRelativeTime(task.dueAt))}</div>` : ''}
        </div>

        ${
          task.description
            ? `<div>
                <div class="text-xs text-secondary fw-600 mb-2">Catatan</div>
                <p class="text-sm" style="white-space:pre-line;line-height:1.55">${escapeHtml(task.description)}</p>
              </div>`
            : ''
        }

        <div class="form-group" style="margin-bottom:0">
          <label class="form-label" for="detail-status">Ubah status pengerjaan</label>
          <select id="detail-status" class="select">
            ${TASK_STATUSES.map(
              (s) => `<option value="${s.code}" ${task.status === s.code ? 'selected' : ''}>${escapeHtml(s.label)}</option>`
            ).join('')}
          </select>
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-danger-soft btn-sm" id="btn-del-task" style="margin-right:auto">
        ${ICONS.trash} Hapus
      </button>
      <button type="button" class="btn btn-outline btn-sm" id="btn-edit-task">
        ${ICONS.edit} Edit
      </button>
      <button type="button" class="btn btn-primary btn-sm" data-modal-close>Tutup</button>
    `,
  });

  modal.backdrop.querySelector('#detail-status').addEventListener('change', async (e) => {
    try {
      await updateTaskStatus(uid, task.id, e.target.value);
      showToast({ title: 'Status diperbarui', type: 'success' });
      modal.close();
      if (typeof onChanged === 'function') onChanged();
    } catch (err) {
      showToast({ title: 'Gagal memperbarui status', message: err.message, type: 'danger' });
    }
  });

  modal.backdrop.querySelector('#btn-edit-task').addEventListener('click', () => {
    modal.close();
    openTaskFormModal({ uid, task, onSaved: onChanged });
  });

  modal.backdrop.querySelector('#btn-del-task').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Hapus tugas ini?',
      message: `Tugas "${task.title}" akan dihapus secara permanen beserta sesi belajar terkait.`,
      confirmLabel: 'Ya, Hapus',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteTask(uid, task.id);
      showToast({ title: 'Tugas dihapus', type: 'info' });
      modal.close();
      if (typeof onChanged === 'function') onChanged();
    } catch (err) {
      showToast({ title: 'Gagal menghapus tugas', message: err.message, type: 'danger' });
    }
  });
}
