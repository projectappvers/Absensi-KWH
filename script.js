'use strict';

const GAS_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbwpFzZyOIY9Uib4WpuqMAc65c2Iws-KtKRzBnUf75h_p3fk2j59k1ZXtDi-yd0Vp9Ch/exec';

const API_POLL_INTERVAL_MS = 3000;
const API_MESSAGE_SOURCE = 'presensi-kewirausahaan-api';
const API_TOKEN_KEY = 'presensiKw.adminToken.v1';
const STORAGE_RECORDS_KEY = 'presensiKw.records.v1';
const STORAGE_SETTINGS_KEY = 'presensiKw.settings.v1';

// Kredensial fallback lokal saat GAS_WEB_APP_URL belum dipasang (saat online diverifikasi oleh Code.gs)
const LOCAL_ADMIN_USER = 'admin';
const LOCAL_ADMIN_PASS = 'admin123';

const STUDENTS = [
  { npm: '202443501198', nama: 'Rahadian Makmur' },
  { npm: '202443501208', nama: 'Muhammad Hezka Nuryesek Qalam' },
  { npm: '202443501220', nama: 'Mutia Lestari' },
  { npm: '202443501228', nama: 'Nabila Aliya Kusuma' },
  { npm: '202443501255', nama: 'Lisa Martin' },
  { npm: '202443501256', nama: 'Aditya Seta Octavian' },
  { npm: '202443501266', nama: 'Imam Saputra' },
  { npm: '202443501269', nama: 'Rahmattullah Irawan' },
  { npm: '202443501277', nama: 'Achmat' },
  { npm: '202443501284', nama: 'Ayesha Prabowo' },
  { npm: '202443501287', nama: 'Muhamad Daffa Ramadhan' },
  { npm: '202443501293', nama: 'Naufal Kurniawan' },
  { npm: '202443501294', nama: 'Rahmad Rizki Ramdani' },
  { npm: '202443501299', nama: 'Ika Nur Kamila' },
  { npm: '202443501304', nama: 'Fareal Akram' },
  { npm: '202443501314', nama: 'Naufal Dawam Dzikrillah' },
  { npm: '202443501328', nama: 'Rajwa Fais Perdana' },
  { npm: '202443501330', nama: 'Shelvy Aulia Agustin' },
  { npm: '202443501331', nama: 'Rhifad Sungkar' },
  { npm: '202443502247', nama: 'Rizal Fauzi' },
  { npm: '202443501097', nama: 'Marceleno Tanjung' },
  { npm: '202443501188', nama: 'Angga Restu Adi' },
  { npm: '202443501246', nama: 'Muhammad Basuni Akbar' },
  { npm: '202443501209', nama: 'Angga Nugraha' },
  { npm: '202443501285', nama: 'Ihsan Ramadhan' },
  { npm: '202443501189', nama: 'Wildan Yulianto' }
];

const SCHEDULE = [
  { no: 1, label: 'Pertemuan 1', sifat: 'Luring', dates: ['2026-11-27', '2026-11-28'] },
  { no: 2, label: 'Pertemuan 2', sifat: 'Daring', dates: ['2026-12-04', '2026-12-05'] },
  { no: 3, label: 'Pertemuan 3', sifat: 'Luring', dates: ['2026-12-11', '2026-12-12'] },
  { no: 4, label: 'Pertemuan 4', sifat: 'Daring', dates: ['2026-12-18', '2026-12-19'] },
  { no: 5, label: 'Pertemuan 5', sifat: 'Daring - Pengganti', dates: ['2027-01-01', '2027-01-02'] },
  { no: 6, label: 'Pertemuan 6', sifat: 'Daring', dates: ['2027-01-08', '2027-01-09'] },
  { no: 7, label: 'Pertemuan 7', sifat: 'Luring', dates: ['2027-01-15', '2027-01-16'] },
  { no: 8, label: 'Pertemuan 8', sifat: 'Minggu/Daring - Tugas Besar', dates: ['2027-01-17'] },
  { no: 9, label: 'Pertemuan 9', sifat: 'Daring', dates: ['2027-01-22', '2027-01-23'] },
  { no: 10, label: 'Pertemuan 10', sifat: 'Minggu/Daring', dates: ['2027-01-24'] },
  { no: 11, label: 'Pertemuan 11', sifat: 'Luring', dates: ['2027-01-29', '2027-01-30'] },
  { no: 12, label: 'Pertemuan 12', sifat: 'Minggu/Daring', dates: ['2027-01-31'] },
  { no: 13, label: 'Pertemuan 13', sifat: 'Daring', dates: ['2027-02-05', '2027-02-06'] },
  { no: 14, label: 'Pertemuan 14', sifat: 'Minggu/Daring', dates: ['2027-02-07'] },
  { no: 15, label: 'Pertemuan 15', sifat: 'Luring - Pengganti Pertemuan 5', dates: ['2027-02-12', '2027-02-13'] },
  { no: 16, label: 'Pertemuan 16', sifat: 'UAP', dates: ['2027-02-14'] }
];

const DEFAULT_SETTINGS = {
  isOpen: true,
  closedTitle: 'Sesi Presensi Ditutup',
  closedMessage: 'Sesi presensi saat ini telah ditutup oleh admin. Silakan hubungi pengurus kelas jika ada kendala.'
};

const el = id => document.getElementById(id);
const padCount = value => String(value).padStart(2, '0');
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[ch]));

let recordsByPertemuan = {};
let sessionSettings = { ...DEFAULT_SETTINGS };
let isAdminLoggedIn = false;
let toastTimer = null;
let clockInterval = null;
let pollInterval = null;
let pendingResetConfirm = false;
let pendingResetTimer = null;
let pendingDeleteKey = '';
let pendingDeleteTimer = null;

function isAdminPage() {
  if (document.body && document.body.dataset.page === 'admin') return true;
  const path = (window.location.pathname || '/').replace(/\/+$/, '');
  const hash = (window.location.hash || '').toLowerCase();
  const params = new URLSearchParams(window.location.search || '');
  return /\/admin(?:\.html)?$/i.test(path) || hash === '#/admin' || hash === '#admin' || params.has('admin');
}

function isApiConfigured() {
  return /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec(?:\?.*)?$/.test(GAS_WEB_APP_URL)
    && !GAS_WEB_APP_URL.includes('PASTE_APPS_SCRIPT_WEB_APP_URL_HERE');
}

function getTodayISO() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function getNowTime() {
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta'
  }).format(new Date());
}

function formatDateIndo(isoStr) {
  if (!isoStr) return '';
  const [y, m, d] = isoStr.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  }).format(new Date(y, m - 1, d));
}

function getInitials(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function updateSiteClock() {
  const now = new Date();
  if (el('site-date')) {
    el('site-date').textContent = new Intl.DateTimeFormat('id-ID', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta'
    }).format(now);
  }
  if (el('site-time')) {
    el('site-time').textContent = new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'Asia/Jakarta'
    }).format(now);
  }
  if (el('current-year')) {
    el('current-year').textContent = String(now.getFullYear());
  }
}

function showToast(message) {
  const toast = el('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toast.hidden = true; }, 3200);
}

function loadLocalState() {
  try {
    const rawRec = localStorage.getItem(STORAGE_RECORDS_KEY);
    if (rawRec) {
      const parsed = JSON.parse(rawRec);
      if (parsed && typeof parsed === 'object') recordsByPertemuan = parsed;
    }
    const rawSet = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (rawSet) {
      const parsed = JSON.parse(rawSet);
      if (parsed && typeof parsed === 'object') {
        sessionSettings = { ...DEFAULT_SETTINGS, ...parsed };
      }
    }
  } catch (_) {
    recordsByPertemuan = {};
  }
}

function saveLocalState() {
  try {
    localStorage.setItem(STORAGE_RECORDS_KEY, JSON.stringify(recordsByPertemuan));
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(sessionSettings));
  } catch (_) {}
}

function getAdminToken() {
  try { return sessionStorage.getItem(API_TOKEN_KEY) || ''; } catch (_) { return ''; }
}

function setAdminToken(token) {
  try { sessionStorage.setItem(API_TOKEN_KEY, token); } catch (_) {}
}

function clearAdminSession() {
  isAdminLoggedIn = false;
  try { sessionStorage.removeItem(API_TOKEN_KEY); } catch (_) {}
}

/* ==========================================================================
   APPS SCRIPT TRANSPORT (JSONP GET + HIDDEN IFRAME POST — ANTI-CORS GITHUB)
   ========================================================================== */
function apiGetJsonp(action = 'listPublic') {
  if (!isApiConfigured()) return Promise.reject(new Error('URL Apps Script belum diatur di script.js.'));
  return new Promise((resolve, reject) => {
    const callbackName = `__presensiKwJsonp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const script = document.createElement('script');
    let settled = false;
    const timeout = window.setTimeout(() => finish(new Error('Permintaan ke Apps Script timeout.')), 18000);
    function finish(error, result) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      try { delete window[callbackName]; } catch (_) { window[callbackName] = undefined; }
      script.remove();
      if (error) reject(error); else resolve(result);
    }
    window[callbackName] = result => finish(null, result);
    script.onerror = () => finish(new Error('Tidak dapat menghubungi Apps Script.'));
    const sep = GAS_WEB_APP_URL.includes('?') ? '&' : '?';
    script.src = `${GAS_WEB_APP_URL}${sep}action=${encodeURIComponent(action)}&callback=${encodeURIComponent(callbackName)}&_=${Date.now()}`;
    document.head.appendChild(script);
  });
}

function apiPost(action, payload = {}, token = '') {
  if (!isApiConfigured()) return Promise.reject(new Error('URL Apps Script belum diatur di script.js.'));
  return new Promise((resolve, reject) => {
    const requestId = `pkw_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    const frame = document.createElement('iframe');
    frame.name = `${requestId}_frame`;
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'display:none;width:0;height:0;border:0';

    const form = document.createElement('form');
    form.method = 'POST';
    form.action = GAS_WEB_APP_URL;
    form.target = frame.name;
    form.acceptCharset = 'UTF-8';
    form.style.display = 'none';

    const fields = { action, payload: JSON.stringify(payload), token, requestId };
    for (const [name, value] of Object.entries(fields)) {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = name;
      input.value = String(value ?? '');
      form.appendChild(input);
    }

    let settled = false;
    const timeout = window.setTimeout(() => finish(new Error('Apps Script tidak merespons.')), 25000);
    function finish(error, result) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      window.removeEventListener('message', onMessage);
      window.setTimeout(() => { frame.remove(); form.remove(); }, 150);
      if (error) reject(error); else resolve(result);
    }
    function onMessage(event) {
      const msg = event.data;
      if (!msg || msg.source !== API_MESSAGE_SOURCE || msg.requestId !== requestId) return;
      finish(null, msg.result);
    }
    window.addEventListener('message', onMessage);
    document.body.append(frame, form);
    try { form.submit(); } catch (err) { finish(err); }
  });
}

async function syncPublicStatus() {
  if (!isApiConfigured()) {
    renderClosedOverlay();
    return;
  }
  try {
    const res = await apiGetJsonp('listPublic');
    if (res && res.ok && res.settings) {
      sessionSettings = { ...DEFAULT_SETTINGS, ...res.settings };
      saveLocalState();
      renderClosedOverlay();
    }
  } catch (_) {}
}

async function syncAdminData(showFeedback = false) {
  if (!isApiConfigured()) {
    renderAdminDashboard();
    if (showFeedback) showToast('Menampilkan data lokal (URL Apps Script belum diisi).');
    return;
  }
  try {
    const res = await apiPost('listAdmin', {}, getAdminToken());
    if (!res || !res.ok) {
      if (res && /sesi|token|login/i.test(res.error || '')) {
        clearAdminSession();
        syncAdminVisibility();
      }
      throw new Error((res && res.error) || 'Gagal memuat data admin.');
    }
    if (res.settings) sessionSettings = { ...DEFAULT_SETTINGS, ...res.settings };
    if (res.recordsByPertemuan) recordsByPertemuan = res.recordsByPertemuan;
    saveLocalState();
    renderAdminDashboard();
    if (showFeedback) showToast('Data berhasil disinkronkan dari Google Sheets.');
  } catch (err) {
    if (showFeedback) showToast(err.message);
  }
}

/* ==========================================================================
   PUBLIC FORM LOGIC
   ========================================================================== */
function renderClosedOverlay() {
  const overlay = el('closed-overlay');
  if (!overlay) return;
  if (el('closed-title')) el('closed-title').textContent = sessionSettings.closedTitle;
  if (el('closed-message')) el('closed-message').textContent = sessionSettings.closedMessage;
  overlay.hidden = Boolean(sessionSettings.isOpen) || isAdminPage();
}

function renderStudentOptions(filterText = '') {
  const select = el('student-select');
  if (!select) return;
  const currentVal = select.value;
  const q = filterText.trim().toLowerCase();
  const filtered = STUDENTS.filter(s => s.nama.toLowerCase().includes(q) || s.npm.toLowerCase().includes(q));

  select.innerHTML = '';
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = filtered.length === 0 ? '-- Tidak ada mahasiswa yang cocok --' : '-- Pilih NPM & Nama Anda --';
  select.appendChild(placeholder);

  filtered.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s.npm;
    opt.textContent = `${s.npm} — ${s.nama}`;
    select.appendChild(opt);
  });

  if (filtered.some(s => s.npm === currentVal)) {
    select.value = currentVal;
  } else if (filtered.length === 1 && q.length >= 2) {
    select.value = filtered[0].npm;
  }
  updateSelectedStudentBanner();
}

function updateSelectedStudentBanner() {
  const select = el('student-select');
  const box = el('selected-student-info');
  if (!select || !box) return;
  const student = STUDENTS.find(s => s.npm === select.value);
  if (!student) {
    box.hidden = true;
    return;
  }
  el('selected-student-avatar').textContent = getInitials(student.nama);
  el('selected-student-text').textContent = `${student.nama} • ${student.npm}`;
  box.hidden = false;
}

function renderScheduleOptions() {
  const select = el('pertemuan-select');
  if (!select) return;
  select.innerHTML = '<option value="">-- Pilih Pertemuan --</option>';
  SCHEDULE.forEach(item => {
    const opt = document.createElement('option');
    opt.value = String(item.no);
    opt.textContent = `${item.label} (${item.sifat})`;
    select.appendChild(opt);
  });
  syncScheduleFromDate(el('tanggal-input') ? el('tanggal-input').value : getTodayISO());
}

function syncScheduleFromDate(isoDate) {
  const select = el('pertemuan-select');
  if (!select) return;
  const match = SCHEDULE.find(item => item.dates.includes(isoDate));
  if (match) select.value = String(match.no);
}

function updateNoteRequirement() {
  const checked = document.querySelector('input[name="status"]:checked');
  const isIzin = Boolean(checked && checked.value === 'Izin');
  if (el('note-req-star')) el('note-req-star').hidden = !isIzin;
  if (el('catatan-input')) el('catatan-input').required = isIzin;
  if (!isIzin && el('step-note')) el('step-note').classList.remove('has-error');
}

function clearFormErrors() {
  ['step-student', 'step-date', 'step-status', 'step-note'].forEach(id => {
    if (el(id)) el(id).classList.remove('has-error');
  });
}

function resetPublicForm() {
  if (el('student-search')) el('student-search').value = '';
  if (el('student-select')) el('student-select').value = '';
  renderStudentOptions('');
  document.querySelectorAll('input[name="status"]').forEach(r => { r.checked = false; });
  if (el('catatan-input')) el('catatan-input').value = '';
  updateNoteRequirement();
  clearFormErrors();
}

async function handlePublicSubmit(event) {
  event.preventDefault();
  clearFormErrors();

  if (!sessionSettings.isOpen) {
    renderClosedOverlay();
    return;
  }

  const npm = el('student-select').value;
  const tanggalISO = el('tanggal-input').value;
  const pertemuanNo = Number(el('pertemuan-select').value);
  const pertemuanObj = SCHEDULE.find(item => item.no === pertemuanNo);
  const statusEl = document.querySelector('input[name="status"]:checked');
  const status = statusEl ? statusEl.value : '';
  const catatan = el('catatan-input').value.trim();

  let firstErr = null;
  if (!npm) { el('step-student').classList.add('has-error'); firstErr = firstErr || el('step-student'); }
  if (!tanggalISO || !pertemuanObj) { el('step-date').classList.add('has-error'); firstErr = firstErr || el('step-date'); }
  if (!status) { el('step-status').classList.add('has-error'); firstErr = firstErr || el('step-status'); }
  if (status === 'Izin' && !catatan) { el('step-note').classList.add('has-error'); firstErr = firstErr || el('step-note'); }

  if (firstErr) {
    firstErr.scrollIntoView({ behavior: 'smooth', block: 'center' });
    showToast('Mohon lengkapi bagian yang wajib diisi.');
    return;
  }

  const student = STUDENTS.find(s => s.npm === npm);
  const waktu = getNowTime();
  const tanggal = formatDateIndo(tanggalISO);
  const submitBtn = el('submit-btn');

  submitBtn.disabled = true;
  submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Mengirim...';

  try {
    if (isApiConfigured()) {
      const res = await apiPost('submit', {
        pertemuanNo: pertemuanObj.no,
        pertemuanLabel: `${pertemuanObj.label} (${pertemuanObj.sifat})`,
        tanggal,
        waktu,
        npm,
        nama: student.nama,
        status,
        catatan
      });
      if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal mengirim presensi ke Google Sheets.');
    }

    const pKey = String(pertemuanObj.no);
    if (!recordsByPertemuan[pKey]) recordsByPertemuan[pKey] = {};
    recordsByPertemuan[pKey][npm] = { npm, nama: student.nama, status, tanggal, waktu, catatan };
    saveLocalState();

    el('submitted-summary').innerHTML = `
      <div class="submitted-summary-row"><span class="submitted-summary-label">Nama</span><strong>${escapeHTML(student.nama)}</strong></div>
      <div class="submitted-summary-row"><span class="submitted-summary-label">NPM</span><span>${escapeHTML(student.npm)}</span></div>
      <div class="submitted-summary-row"><span class="submitted-summary-label">Mata Kuliah</span><span>Kewirausahaan</span></div>
      <div class="submitted-summary-row"><span class="submitted-summary-label">Pertemuan</span><span>${escapeHTML(pertemuanObj.label)} (${escapeHTML(pertemuanObj.sifat)})</span></div>
      <div class="submitted-summary-row"><span class="submitted-summary-label">Status</span><span class="status-pill pill-${status}">${escapeHTML(status)}</span></div>
      <div class="submitted-summary-row"><span class="submitted-summary-label">Tanggal &amp; Jam</span><span>${escapeHTML(tanggal)} (${escapeHTML(waktu)})</span></div>
      ${catatan ? `<div class="submitted-summary-row"><span class="submitted-summary-label">Keterangan Izin</span><span>${escapeHTML(catatan)}</span></div>` : ''}
    `;

    el('presensi-form').hidden = true;
    el('submitted-view').hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(`Presensi ${student.nama} berhasil tercatat.`);
  } catch (err) {
    showToast(err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Kirim Presensi';
  }
}

/* ==========================================================================
   ADMIN LOGIC (/admin)
   ========================================================================== */
function syncAdminVisibility() {
  const loginView = el('admin-login-view');
  const adminView = el('admin-view');
  if (loginView) loginView.classList.toggle('active', !isAdminLoggedIn);
  if (adminView) adminView.classList.toggle('active', isAdminLoggedIn);
  if (isAdminLoggedIn) renderAdminDashboard();
}

function populateAdminPertemuanSelect() {
  const select = el('admin-pertemuan-filter');
  if (!select) return;
  const todayISO = getTodayISO();
  let matched = '1';
  select.innerHTML = '';
  SCHEDULE.forEach(item => {
    const opt = document.createElement('option');
    opt.value = String(item.no);
    opt.textContent = `${item.label} (${item.sifat})`;
    if (item.dates.includes(todayISO)) matched = String(item.no);
    select.appendChild(opt);
  });
  select.value = matched;
}

function renderAdminDashboard() {
  if (!el('admin-table-body')) return;

  if (el('sync-status-badge')) {
    el('sync-status-badge').innerHTML = isApiConfigured()
      ? '<i class="fa-solid fa-cloud"></i> Terhubung Google Sheets'
      : '<i class="fa-solid fa-hard-drive"></i> Mode Lokal';
  }

  const isOpen = Boolean(sessionSettings.isOpen);
  if (el('attendance-open-switch')) el('attendance-open-switch').checked = isOpen;
  if (el('attendance-open-label')) {
    el('attendance-open-label').textContent = isOpen ? 'Absensi Dibuka (Aktif)' : 'Absensi Ditutup (Dikunci)';
  }
  if (el('closed-title-input')) el('closed-title-input').value = sessionSettings.closedTitle;
  if (el('closed-message-input')) el('closed-message-input').value = sessionSettings.closedMessage;

  const quickToggle = el('toggle-open-btn');
  if (quickToggle) {
    quickToggle.innerHTML = isOpen
      ? '<i class="fa-solid fa-lock"></i> Tutup Absensi'
      : '<i class="fa-solid fa-lock-open"></i> Buka Absensi';
  }

  const pKey = el('admin-pertemuan-filter') ? el('admin-pertemuan-filter').value : '1';
  const recMap = recordsByPertemuan[pKey] || {};
  let hadir = 0, izin = 0, sakit = 0, alpa = 0;

  const rowsHtml = STUDENTS.map((s, idx) => {
    const rec = recMap[s.npm];
    const st = rec ? rec.status : 'Belum';
    const stLabel = rec ? rec.status : 'Belum Absen';
    if (st === 'Hadir') hadir++;
    else if (st === 'Izin') izin++;
    else if (st === 'Sakit') sakit++;
    else if (st === 'Alpa') alpa++;

    const key = `${pKey}:${s.npm}`;
    const confirming = pendingDeleteKey === key;
    return `<tr>
      <td>${idx + 1}</td>
      <td class="npm-cell">${escapeHTML(s.npm)}</td>
      <td><strong>${escapeHTML(s.nama)}</strong></td>
      <td><span class="status-pill pill-${st}">${escapeHTML(stLabel)}</span></td>
      <td>${rec ? escapeHTML(rec.waktu) : '—'}</td>
      <td>${rec && rec.catatan ? escapeHTML(rec.catatan) : '—'}</td>
      <td>${rec ? `<button type="button" class="btn-act btn-act-del" data-del-npm="${escapeHTML(s.npm)}">${confirming ? 'Yakin?' : '<i class="fa-solid fa-trash"></i>'}</button>` : '—'}</td>
    </tr>`;
  }).join('');

  el('admin-table-body').innerHTML = rowsHtml;

  const filled = hadir + izin + sakit + alpa;
  el('stat-hadir').textContent = padCount(hadir);
  el('stat-izin').textContent = padCount(izin);
  el('stat-sakit').textContent = padCount(sakit);
  el('stat-alpa').textContent = padCount(alpa);
  el('stat-belum').textContent = padCount(STUDENTS.length - filled);
}

function buildReportText() {
  const pNo = Number(el('admin-pertemuan-filter').value || '1');
  const pObj = SCHEDULE.find(item => item.no === pNo) || SCHEDULE[0];
  const recMap = recordsByPertemuan[String(pNo)] || {};
  let hadir = 0, izin = 0, sakit = 0, alpa = 0, belum = 0;

  const lines = [
    '*LAPORAN PRESENSI KEWIRAUSAHAAN*',
    `Pertemuan: ${pObj.label} (${pObj.sifat})`,
    `Tanggal: ${formatDateIndo(getTodayISO())}`,
    ''
  ];

  STUDENTS.forEach((s, idx) => {
    const rec = recMap[s.npm];
    const st = rec ? rec.status : 'Belum Absen';
    if (st === 'Hadir') hadir++;
    else if (st === 'Izin') izin++;
    else if (st === 'Sakit') sakit++;
    else if (st === 'Alpa') alpa++;
    else belum++;
    const note = rec && rec.catatan ? ` (${rec.catatan})` : '';
    lines.push(`${idx + 1}. ${s.npm} - ${s.nama} : ${st}${note}`);
  });

  lines.push('');
  lines.push(`*Ringkasan:* Hadir ${hadir} | Izin ${izin} | Sakit ${sakit} | Alpa ${alpa} | Belum Absen ${belum}`);
  return lines.join('\n');
}

function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(
      () => showToast('Laporan absensi berhasil disalin.'),
      () => fallbackCopy(text)
    );
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.cssText = 'position:fixed;opacity:0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast('Laporan absensi berhasil disalin.');
  } catch (_) {
    showToast('Gagal menyalin otomatis. Gunakan Unduh CSV.');
  }
  ta.remove();
}

function exportCsvReport() {
  const pNo = Number(el('admin-pertemuan-filter').value || '1');
  const pObj = SCHEDULE.find(item => item.no === pNo) || SCHEDULE[0];
  const recMap = recordsByPertemuan[String(pNo)] || {};

  const rows = [['No', 'NPM', 'Nama Mahasiswa', 'Mata Kuliah', 'Pertemuan', 'Status', 'Tanggal', 'Waktu', 'Keterangan Izin']];
  STUDENTS.forEach((s, idx) => {
    const rec = recMap[s.npm];
    rows.push([
      idx + 1, s.npm, s.nama, 'Kewirausahaan', `${pObj.label} (${pObj.sifat})`,
      rec ? rec.status : 'Belum Absen', rec ? rec.tanggal : '', rec ? rec.waktu : '', rec ? rec.catatan : ''
    ]);
  });

  const csv = '\uFEFF' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `laporan_kewirausahaan_pertemuan_${pNo}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(`File laporan_kewirausahaan_pertemuan_${pNo}.csv diunduh.`);
}

async function saveSessionSettings(nextSettings) {
  const prev = { ...sessionSettings };
  sessionSettings = { ...sessionSettings, ...nextSettings };
  saveLocalState();
  renderAdminDashboard();

  if (isApiConfigured()) {
    try {
      const res = await apiPost('saveSettings', { settings: sessionSettings }, getAdminToken());
      if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal menyimpan status ke Google Sheets.');
      showToast(sessionSettings.isOpen ? 'Absensi dibuka & tersimpan online.' : 'Absensi ditutup & tersimpan online.');
    } catch (err) {
      sessionSettings = prev;
      saveLocalState();
      renderAdminDashboard();
      showToast(err.message);
    }
  } else {
    showToast(sessionSettings.isOpen ? 'Absensi dibuka (Mode Lokal).' : 'Absensi ditutup (Mode Lokal).');
  }
}

/* ==========================================================================
   INITIALIZATION
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  loadLocalState();
  updateSiteClock();
  clockInterval = window.setInterval(updateSiteClock, 1000);

  if (!isAdminPage()) {
    // Public Form Init
    if (el('tanggal-input')) el('tanggal-input').value = getTodayISO();
    renderStudentOptions('');
    renderScheduleOptions();
    renderClosedOverlay();
    syncPublicStatus();

    if (el('student-search')) {
      el('student-search').addEventListener('input', e => renderStudentOptions(e.target.value));
    }
    if (el('student-select')) {
      el('student-select').addEventListener('change', () => {
        el('step-student').classList.remove('has-error');
        updateSelectedStudentBanner();
      });
    }
    if (el('tanggal-input')) {
      el('tanggal-input').addEventListener('change', () => {
        el('step-date').classList.remove('has-error');
        syncScheduleFromDate(el('tanggal-input').value);
      });
    }
    if (el('today-btn')) {
      el('today-btn').addEventListener('click', () => {
        const today = getTodayISO();
        el('tanggal-input').value = today;
        el('step-date').classList.remove('has-error');
        syncScheduleFromDate(today);
        showToast(`Tanggal disetel ke Hari Ini (${formatDateIndo(today)}).`);
      });
    }
    if (el('pertemuan-select')) {
      el('pertemuan-select').addEventListener('change', () => el('step-date').classList.remove('has-error'));
    }
    document.querySelectorAll('input[name="status"]').forEach(r => {
      r.addEventListener('change', () => {
        el('step-status').classList.remove('has-error');
        updateNoteRequirement();
      });
    });
    if (el('catatan-input')) {
      el('catatan-input').addEventListener('input', () => {
        if (el('catatan-input').value.trim()) el('step-note').classList.remove('has-error');
      });
    }
    if (el('presensi-form')) el('presensi-form').addEventListener('submit', handlePublicSubmit);
    if (el('clear-form-btn')) {
      el('clear-form-btn').addEventListener('click', () => {
        resetPublicForm();
        showToast('Formulir dibersihkan.');
      });
    }
    if (el('submit-another-btn')) {
      el('submit-another-btn').addEventListener('click', () => {
        resetPublicForm();
        el('submitted-view').hidden = true;
        el('presensi-form').hidden = false;
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
    if (el('closed-check-btn')) {
      el('closed-check-btn').addEventListener('click', async () => {
        el('closed-check-btn').disabled = true;
        await syncPublicStatus();
        el('closed-check-btn').disabled = false;
        if (!sessionSettings.isOpen) showToast('Presensi masih ditutup oleh admin.');
      });
    }

    if (isApiConfigured()) {
      pollInterval = window.setInterval(syncPublicStatus, API_POLL_INTERVAL_MS);
    }
    return;
  }

  // Admin Page Init (/admin)
  populateAdminPertemuanSelect();
  if (getAdminToken()) {
    isAdminLoggedIn = true;
    syncAdminVisibility();
    syncAdminData(false);
  } else {
    syncAdminVisibility();
  }

  if (el('toggle-password-btn')) {
    el('toggle-password-btn').addEventListener('click', () => {
      const inp = el('admin-password');
      const isPass = inp.type === 'password';
      inp.type = isPass ? 'text' : 'password';
      el('toggle-password-btn').innerHTML = isPass
        ? '<i class="fa-regular fa-eye-slash" aria-hidden="true"></i>'
        : '<i class="fa-regular fa-eye" aria-hidden="true"></i>';
    });
  }

  if (el('login-form')) {
    el('login-form').addEventListener('submit', async e => {
      e.preventDefault();
      const username = el('admin-username').value.trim();
      const password = el('admin-password').value;
      const errBox = el('login-error');
      const btn = el('login-submit-btn');
      errBox.hidden = true;
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Memeriksa...';

      try {
        if (isApiConfigured()) {
          const res = await apiPost('login', { username, password });
          if (!res || !res.ok || !res.token) throw new Error((res && res.error) || 'Username atau password salah.');
          setAdminToken(res.token);
          isAdminLoggedIn = true;
          syncAdminVisibility();
          await syncAdminData(false);
        } else {
          if (username !== LOCAL_ADMIN_USER || password !== LOCAL_ADMIN_PASS) {
            throw new Error('Username atau password salah.');
          }
          setAdminToken('local-admin-session');
          isAdminLoggedIn = true;
          syncAdminVisibility();
        }
        showToast('Berhasil masuk ke Panel Admin.');
      } catch (err) {
        errBox.textContent = err.message;
        errBox.hidden = false;
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Masuk ke Panel Admin';
      }
    });
  }

  if (el('logout-btn')) {
    el('logout-btn').addEventListener('click', () => {
      clearAdminSession();
      syncAdminVisibility();
      showToast('Berhasil keluar dari Panel Admin.');
    });
  }

  if (el('toggle-open-btn')) {
    el('toggle-open-btn').addEventListener('click', () => {
      saveSessionSettings({ isOpen: !sessionSettings.isOpen });
    });
  }

  if (el('session-settings-form')) {
    el('session-settings-form').addEventListener('submit', e => {
      e.preventDefault();
      saveSessionSettings({
        isOpen: el('attendance-open-switch').checked,
        closedTitle: el('closed-title-input').value.trim() || DEFAULT_SETTINGS.closedTitle,
        closedMessage: el('closed-message-input').value.trim() || DEFAULT_SETTINGS.closedMessage
      });
    });
  }

  if (el('admin-pertemuan-filter')) {
    el('admin-pertemuan-filter').addEventListener('change', renderAdminDashboard);
  }
  if (el('refresh-admin-btn')) {
    el('refresh-admin-btn').addEventListener('click', () => syncAdminData(true));
  }
  if (el('send-wa-btn')) {
    el('send-wa-btn').addEventListener('click', () => {
      window.open(`https://wa.me/?text=${encodeURIComponent(buildReportText())}`, '_blank', 'noopener,noreferrer');
    });
  }
  if (el('copy-report-btn')) {
    el('copy-report-btn').addEventListener('click', () => copyText(buildReportText()));
  }
  if (el('export-csv-btn')) {
    el('export-csv-btn').addEventListener('click', exportCsvReport);
  }

  if (el('admin-table-body')) {
    el('admin-table-body').addEventListener('click', async e => {
      const btn = e.target.closest('[data-del-npm]');
      if (!btn) return;
      const npm = btn.getAttribute('data-del-npm');
      const pKey = el('admin-pertemuan-filter').value || '1';
      const key = `${pKey}:${npm}`;

      if (pendingDeleteKey !== key) {
        pendingDeleteKey = key;
        window.clearTimeout(pendingDeleteTimer);
        pendingDeleteTimer = window.setTimeout(() => { pendingDeleteKey = ''; renderAdminDashboard(); }, 4000);
        renderAdminDashboard();
        return;
      }

      pendingDeleteKey = '';
      if (isApiConfigured()) {
        try {
          const res = await apiPost('deleteRecord', { pertemuanNo: pKey, npm }, getAdminToken());
          if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal menghapus data.');
        } catch (err) {
          showToast(err.message);
          return;
        }
      }
      if (recordsByPertemuan[pKey]) delete recordsByPertemuan[pKey][npm];
      saveLocalState();
      renderAdminDashboard();
      showToast('Data kehadiran dihapus.');
    });
  }

  if (el('reset-pertemuan-btn')) {
    el('reset-pertemuan-btn').addEventListener('click', async () => {
      const btn = el('reset-pertemuan-btn');
      if (!pendingResetConfirm) {
        pendingResetConfirm = true;
        btn.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Yakin Reset?';
        window.clearTimeout(pendingResetTimer);
        pendingResetTimer = window.setTimeout(() => {
          pendingResetConfirm = false;
          btn.innerHTML = '<i class="fa-solid fa-trash"></i> Reset';
        }, 4000);
        return;
      }
      pendingResetConfirm = false;
      btn.innerHTML = '<i class="fa-solid fa-trash"></i> Reset';

      const pKey = el('admin-pertemuan-filter').value || '1';
      if (isApiConfigured()) {
        try {
          const res = await apiPost('resetPertemuan', { pertemuanNo: pKey }, getAdminToken());
          if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal mereset pertemuan.');
        } catch (err) {
          showToast(err.message);
          return;
        }
      }
      delete recordsByPertemuan[pKey];
      saveLocalState();
      renderAdminDashboard();
      showToast('Data presensi pertemuan ini berhasil direset.');
    });
  }
});
