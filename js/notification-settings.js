/**
 * TUNTASIN — Komponen Halaman Pengaturan Notifikasi & Pengingat
 */

import {
  getNotificationSettings,
  saveNotificationSettings,
  listDevices,
} from './storage.js';
import {
  SOUND_TONES,
  playReminderTone,
  getNotificationCapability,
  enablePushNotifications,
  disableDevicePush,
  getDeviceId,
} from './notifications.js';
import { escapeHtml, showToast } from './ui.js';

export async function renderNotificationSettingsSection(container, uid) {
  const settings = await getNotificationSettings(uid);
  const cap = getNotificationCapability();
  const devices = await listDevices(uid);
  const currentDeviceId = getDeviceId();
  const isThisDeviceRegistered = devices.some((d) => d.id === currentDeviceId);

  const offsets = new Set(Array.isArray(settings.deadlineOffsetsHours) ? settings.deadlineOffsetsHours : [24, 3, 1]);

  let statusBadge = '';
  if (!cap.supported) {
    statusBadge = `<span class="badge badge-neutral">Tidak didukung browser ini</span>`;
  } else if (cap.permission === 'granted' && isThisDeviceRegistered) {
    statusBadge = `<span class="badge badge-success">Aktif di perangkat ini</span>`;
  } else if (cap.permission === 'granted' && !cap.firebaseReady) {
    statusBadge = `<span class="badge badge-warning">Izin aktif (menunggu Firebase)</span>`;
  } else if (cap.permission === 'denied') {
    statusBadge = `<span class="badge badge-danger">Diblokir browser</span>`;
  } else {
    statusBadge = `<span class="badge badge-warning">Belum diaktifkan</span>`;
  }

  container.innerHTML = `
    <div class="stack-md">
      <div class="row-between" style="flex-wrap:wrap;gap:8px">
        <div>
          <h3>Status Pengingat Perangkat</h3>
          <p class="text-sm text-secondary mt-1">Agar pengingat tetap datang saat aplikasi ditutup, aktifkan izin notifikasi pada perangkat ini.</p>
        </div>
        ${statusBadge}
      </div>

      ${
        cap.permission === 'denied'
          ? `<div class="alert alert-warning">
              <div class="alert-body">
                <strong>Izin notifikasi sedang diblokir.</strong> Buka pengaturan situs di browser kamu (klik ikon gembok di samping alamat web), ubah izin <em>Notifikasi</em> menjadi <em>Izinkan</em>, lalu muat ulang halaman. Pengingat tetap ditampilkan di dalam Beranda.
              </div>
            </div>`
          : ''
      }

      ${
        !cap.firebaseReady || !cap.vapidReady
          ? `<div class="alert alert-info">
              <div class="alert-body">
                <strong>Info Konfigurasi:</strong> Pengingat saat aplikasi sedang ditutup memerlukan konfigurasi Firebase Cloud Messaging, VAPID Key, dan penjadwal backend (Cloud Functions). Suara & pengingat dalam aplikasi tetap dapat dicoba di bawah ini.
              </div>
            </div>`
          : ''
      }

      <div class="row-wrap">
        <button type="button" class="btn btn-primary btn-sm" id="btn-enable-push" ${!cap.supported || cap.permission === 'denied' ? 'disabled' : ''}>
          Aktifkan Notifikasi Perangkat
        </button>
        ${
          isThisDeviceRegistered
            ? `<button type="button" class="btn btn-outline btn-sm" id="btn-remove-device">Hapus Perangkat Ini</button>`
            : ''
        }
      </div>

      <form id="notif-settings-form" class="stack-sm">
        <div class="setting-row">
          <div class="setting-info">
            <h4>Aktifkan semua pengingat</h4>
            <p>Matikan jika sedang ingin jeda dari seluruh pengingat.</p>
          </div>
          <label class="switch">
            <input type="checkbox" name="enabled" ${settings.enabled ? 'checked' : ''}>
            <span class="switch-slider"></span>
          </label>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <h4>Pengingat tenggat waktu</h4>
            <p>Mengingatkan tugas yang belum selesai sebelum deadline.</p>
          </div>
          <label class="switch">
            <input type="checkbox" name="deadlineReminders" ${settings.deadlineReminders ? 'checked' : ''}>
            <span class="switch-slider"></span>
          </label>
        </div>

        <div class="card" style="background:var(--bg); padding:12px 14px">
          <div class="text-xs fw-700 text-secondary mb-2">Waktu pengingat sebelum tenggat:</div>
          <div class="row-wrap">
            <label class="day-pill" style="min-width:92px">
              <input type="checkbox" name="offset" value="24" ${offsets.has(24) ? 'checked' : ''}>
              24 jam
            </label>
            <label class="day-pill" style="min-width:92px">
              <input type="checkbox" name="offset" value="3" ${offsets.has(3) ? 'checked' : ''}>
              3 jam
            </label>
            <label class="day-pill" style="min-width:92px">
              <input type="checkbox" name="offset" value="1" ${offsets.has(1) ? 'checked' : ''}>
              1 jam
            </label>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <h4>Peringatan Prioritas Utama</h4>
            <p>Beritahu sekali ketika tugas baru masuk Prioritas Utama.</p>
          </div>
          <label class="switch">
            <input type="checkbox" name="priorityAlerts" ${settings.priorityAlerts ? 'checked' : ''}>
            <span class="switch-slider"></span>
          </label>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <h4>Pengingat tugas terlambat</h4>
            <p>Mengingatkan tanpa terlalu sering jika tenggat sudah lewat.</p>
          </div>
          <label class="switch">
            <input type="checkbox" name="overdueReminders" ${settings.overdueReminders ? 'checked' : ''}>
            <span class="switch-slider"></span>
          </label>
        </div>

        <div class="form-group" style="margin-bottom:6px">
          <label class="form-label" for="ns-overdue-freq">Jeda ulang pengingat terlambat</label>
          <select id="ns-overdue-freq" name="overdueFrequencyHours" class="select">
            <option value="12" ${Number(settings.overdueFrequencyHours) === 12 ? 'selected' : ''}>Setiap 12 jam sekali</option>
            <option value="24" ${Number(settings.overdueFrequencyHours) === 24 ? 'selected' : ''}>Setiap 24 jam sekali</option>
            <option value="48" ${Number(settings.overdueFrequencyHours) === 48 ? 'selected' : ''}>Setiap 2 hari sekali</option>
          </select>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <h4>Pengingat sesi jadwal belajar</h4>
            <p>Diingatkan 10 menit sebelum sesi belajar dimulai.</p>
          </div>
          <label class="switch">
            <input type="checkbox" name="studySessionReminders" ${settings.studySessionReminders ? 'checked' : ''}>
            <span class="switch-slider"></span>
          </label>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <h4>Suara pengingat (saat aplikasi terbuka)</h4>
            <p>Nada singkat & ramah telinga. Suara saat aplikasi tertutup mengikuti pengaturan HP/browser.</p>
          </div>
          <label class="switch">
            <input type="checkbox" name="foregroundSound" ${settings.foregroundSound ? 'checked' : ''}>
            <span class="switch-slider"></span>
          </label>
        </div>

        <div class="row-wrap" style="align-items:flex-end">
          <div class="form-group" style="flex:1;min-width:180px;margin-bottom:0">
            <label class="form-label" for="ns-tone">Pilihan nada pengingat</label>
            <select id="ns-tone" name="soundTone" class="select">
              ${SOUND_TONES.map(
                (t) => `<option value="${t.code}" ${settings.soundTone === t.code ? 'selected' : ''}>${escapeHtml(t.label)}</option>`
              ).join('')}
            </select>
          </div>
          <button type="button" class="btn btn-soft" id="btn-preview-tone" style="min-height:46px">
            Dengar Nada
          </button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <h4>Getaran notifikasi</h4>
            <p>Jika didukung perangkat saat notifikasi masuk.</p>
          </div>
          <label class="switch">
            <input type="checkbox" name="vibration" ${settings.vibration ? 'checked' : ''}>
            <span class="switch-slider"></span>
          </label>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <h4>Jam tenang</h4>
            <p>Tidak mengganggu waktu istirahat malam kamu.</p>
          </div>
          <label class="switch">
            <input type="checkbox" name="quietHoursEnabled" ${settings.quietHoursEnabled ? 'checked' : ''}>
            <span class="switch-slider"></span>
          </label>
        </div>

        <div class="form-grid-2">
          <div class="form-group" style="margin-bottom:0">
            <label class="form-label" for="ns-qstart">Mulai jam tenang (WIB)</label>
            <input id="ns-qstart" name="quietStart" type="time" class="input" value="${escapeHtml(settings.quietStart || '22:00')}">
          </div>
          <div class="form-group" style="margin-bottom:0">
            <label class="form-label" for="ns-qend">Selesai jam tenang (WIB)</label>
            <input id="ns-qend" name="quietEnd" type="time" class="input" value="${escapeHtml(settings.quietEnd || '06:00')}">
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <h4>Izinkan peringatan mendesak saat jam tenang</h4>
            <p>Opsional. Jika aktif, hanya tugas yang sangat dekat deadline atau terlambat yang tetap diberitahukan.</p>
          </div>
          <label class="switch">
            <input type="checkbox" name="allowCriticalInQuietHours" ${settings.allowCriticalInQuietHours ? 'checked' : ''}>
            <span class="switch-slider"></span>
          </label>
        </div>

        <button type="submit" class="btn btn-primary w-full mt-2">Simpan Pengaturan Pengingat</button>
      </form>
    </div>
  `;

  container.querySelector('#btn-preview-tone').addEventListener('click', () => {
    const tone = container.querySelector('#ns-tone').value;
    const ok = playReminderTone(tone);
    if (!ok) {
      showToast({ title: 'Audio belum tersedia', message: 'Perangkat ini belum mendukung pemutaran nada web.', type: 'warning' });
    }
  });

  container.querySelector('#btn-enable-push')?.addEventListener('click', async () => {
    const result = await enablePushNotifications(uid);
    showToast({
      title: result.ok ? 'Pengingat diperbarui' : 'Belum dapat mengaktifkan',
      message: result.message || result.reason || '',
      type: result.ok ? (result.mode === 'fcm' ? 'success' : 'warning') : 'warning',
    });
    renderNotificationSettingsSection(container, uid);
  });

  container.querySelector('#btn-remove-device')?.addEventListener('click', async () => {
    await disableDevicePush(uid);
    showToast({ title: 'Perangkat dihapus', message: 'Perangkat ini tidak lagi terdaftar menerima pengingat push.', type: 'info' });
    renderNotificationSettingsSection(container, uid);
  });

  container.querySelector('#notif-settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const selectedOffsets = Array.from(form.querySelectorAll('input[name="offset"]:checked')).map((el) => Number(el.value));

    await saveNotificationSettings(uid, {
      enabled: form.enabled.checked,
      deadlineReminders: form.deadlineReminders.checked,
      deadlineOffsetsHours: selectedOffsets.length ? selectedOffsets : [24, 3, 1],
      priorityAlerts: form.priorityAlerts.checked,
      overdueReminders: form.overdueReminders.checked,
      overdueFrequencyHours: Number(form.overdueFrequencyHours.value) || 12,
      studySessionReminders: form.studySessionReminders.checked,
      foregroundSound: form.foregroundSound.checked,
      soundTone: form.soundTone.value,
      vibration: form.vibration.checked,
      quietHoursEnabled: form.quietHoursEnabled.checked,
      quietStart: form.quietStart.value || '22:00',
      quietEnd: form.quietEnd.value || '06:00',
      allowCriticalInQuietHours: form.allowCriticalInQuietHours.checked,
    });

    showToast({ title: 'Pengaturan pengingat tersimpan', type: 'success' });
  });
}
