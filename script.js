'use strict';

// Tempel URL Web App Google Apps Script yang berakhiran /exec di bawah ini sebelum upload ke GitHub:
const GAS_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycby_r6i1SEWtx3uQIkBLBTiF2WrXjOKffGu0Tl0RwpTMWUxVx88a2KWzdrZhedM7_F4U/exec';

const API_POLL_INTERVAL_MS = 1000; // Polling realtime 1 detik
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
let pollInFlight = false;
let mutationInFlight = false;
let lastAdminSnapshot = '';
let pendingResetConfirm = false;
let pendingResetTimer = null;
let pendingDeleteKey = '';
let pendingDeleteTimer = null;
let verifiedStudent = null;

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
   FAST FETCH TRANSPORT (TANPA IFRAME LAMBAT & TANPA PREFLIGHT CORS)
   ========================================================================== */
async function apiGet(action = 'listPublic', extraParams = {}) {
  if (!isApiConfigured()) throw new Error('URL Apps Script belum diatur di script.js.');
  const qs = new URLSearchParams({ action, ...extraParams, _: String(Date.now()) });
  const sep = GAS_WEB_APP_URL.includes('?') ? '&' : '?';
  const res = await fetch(`${GAS_WEB_APP_URL}${sep}${qs.toString()}`, {
    method: 'GET',
    cache: 'no-store'
  });
  return res.json();
}

async function apiPost(action, payload = {}, token = '') {
  if (!isApiConfigured()) throw new Error('URL Apps Script belum diatur di script.js.');
  const res = await fetch(GAS_WEB_APP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, payload, token }),
    keepalive: true
  });
  return res.json();
}

async function syncPublicStatus() {
  if (!isApiConfigured()) {
    renderClosedOverlay();
    return;
  }
  if (pollInFlight || document.hidden) return;
  pollInFlight = true;
  try {
    const res = await apiGet('listPublic');
    if (res && res.ok && res.settings) {
      const next = { ...DEFAULT_SETTINGS, ...res.settings };
      if (JSON.stringify(next) !== JSON.stringify(sessionSettings)) {
        sessionSettings = next;
        saveLocalState();
        renderClosedOverlay();
      }
    }
  } catch (_) {
    // Abaikan gangguan jaringan sementara
  } finally {
    pollInFlight = false;
  }
}

async function syncAdminData(showFeedback = false) {
  if (!isApiConfigured()) {
    renderAdminDashboard();
    if (showFeedback) showToast('Menampilkan data lokal (URL Apps Script belum diisi).');
    return;
  }
  if ((pollInFlight && !showFeedback) || mutationInFlight || (!showFeedback && document.hidden)) return;
  const token = getAdminToken();
  if (!token) return;

  pollInFlight = true;
  try {
    const res = await apiGet('listAdmin', { token });
    if (!res || !res.ok) {
      if (res && /sesi|token|login/i.test(res.error || '')) {
        clearAdminSession();
        syncAdminVisibility();
      }
      if (showFeedback) throw new Error((res && res.error) || 'Gagal memuat data admin.');
      return;
    }
    const nextSnap = JSON.stringify({ s: res.settings, r: res.recordsByPertemuan });
    if (nextSnap !== lastAdminSnapshot || showFeedback) {
      lastAdminSnapshot = nextSnap;
      if (res.settings) sessionSettings = { ...DEFAULT_SETTINGS, ...res.settings };
      if (res.recordsByPertemuan) recordsByPertemuan = res.recordsByPertemuan;
      saveLocalState();
      renderAdminDashboard();
    }
    if (showFeedback) showToast('Data berhasil disinkronkan dari Google Sheets.');
  } catch (err) {
    if (showFeedback) showToast(err.message);
  } finally {
    pollInFlight = false;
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

  // Optimistic UI: langsung tampilkan konfirmasi instan, sambil kirim ke Google Sheets di belakang layar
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
  showToast(`Presensi ${student.nama} terkirim!`);

  if (isApiConfigured()) {
    try {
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
      if (res && res.ok === false && res.error) {
        showToast(res.error);
        syncPublicStatus();
      }
    } catch (_) {
      showToast('Koneksi lambat, coba periksa jaringan Anda.');
    }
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
  if (isAdminLoggedIn) {
    renderAdminDashboard();
    startAdminPolling();
  } else {
    stopPolling();
  }
}

function startAdminPolling() {
  stopPolling();
  if (isApiConfigured() && isAdminLoggedIn) {
    pollInterval = window.setInterval(() => syncAdminData(false), API_POLL_INTERVAL_MS);
  }
}

function stopPolling() {
  if (pollInterval) {
    window.clearInterval(pollInterval);
    pollInterval = null;
  }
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
      ? '<i class="fa-solid fa-bolt"></i> Realtime 1 Detik (Sheets)'
      : '<i class="fa-solid fa-hard-drive"></i> Mode Lokal';
  }

  const isOpen = Boolean(sessionSettings.isOpen);
  if (el('attendance-open-switch')) el('attendance-open-switch').checked = isOpen;
  if (el('attendance-open-label')) {
    el('attendance-open-label').textContent = isOpen ? 'Absensi Dibuka (Aktif)' : 'Absensi Ditutup (Dikunci)';
  }
  if (el('closed-title-input') && document.activeElement !== el('closed-title-input')) {
    el('closed-title-input').value = sessionSettings.closedTitle;
  }
  if (el('closed-message-input') && document.activeElement !== el('closed-message-input')) {
    el('closed-message-input').value = sessionSettings.closedMessage;
  }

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
    showToast('Gagal menyalin otomatis. Gunakan Unduh PDF.');
  }
  ta.remove();
}

function exportPdfReport() {
  const pNo = Number(el('admin-pertemuan-filter').value || '1');
  const pObj = SCHEDULE.find(item => item.no === pNo) || SCHEDULE[0];
  const recMap = recordsByPertemuan[String(pNo)] || {};
  const tglCetak = formatDateIndo(getTodayISO());

  let hadir = 0, izin = 0, sakit = 0, alpa = 0, belum = 0;
  const tableRows = STUDENTS.map((s, idx) => {
    const rec = recMap[s.npm];
    const st = rec ? rec.status : 'Belum Absen';
    if (st === 'Hadir') hadir++;
    else if (st === 'Izin') izin++;
    else if (st === 'Sakit') sakit++;
    else if (st === 'Alpa') alpa++;
    else belum++;
    return [
      String(idx + 1),
      s.npm,
      s.nama,
      st,
      rec ? rec.waktu : '-',
      rec && rec.catatan ? rec.catatan : '-'
    ];
  });

  const jsPdfLib = window.jspdf && window.jspdf.jsPDF;
  if (!jsPdfLib) {
    showToast('Library PDF belum termuat. Membuka dialog cetak browser...');
    window.print();
    return;
  }

  const doc = new jsPdfLib({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text('LAPORAN PRESENSI MAHASISWA', 14, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text('Mata Kuliah : Kewirausahaan (Semester Gasal 2026/2027 Paket Y)', 14, 22);
  doc.text(`Pertemuan   : ${pObj.label} (${pObj.sifat})`, 14, 27);
  doc.text(`Tanggal     : ${tglCetak}`, 14, 32);

  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(16, 185, 129);
  doc.roundedRect(14, 36, 182, 10, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(4, 120, 87);
  doc.text(
    `Ringkasan:  Hadir: ${hadir}   |   Izin: ${izin}   |   Sakit: ${sakit}   |   Alpa: ${alpa}   |   Belum Absen: ${belum}   (Total: ${STUDENTS.length})`,
    18,
    42.3
  );

  doc.autoTable({
    startY: 50,
    head: [['No', 'NPM', 'Nama Mahasiswa', 'Status', 'Waktu', 'Keterangan Izin']],
    body: tableRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.2
    },
    headStyles: {
      fillColor: [4, 120, 87],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'left'
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 30 },
      2: { cellWidth: 58 },
      3: { cellWidth: 24, halign: 'center' },
      4: { cellWidth: 18, halign: 'center' },
      5: { cellWidth: 42 }
    },
    didParseCell: data => {
      if (data.section === 'body' && data.column.index === 3) {
        const val = data.cell.raw;
        if (val === 'Hadir') data.cell.styles.textColor = [4, 120, 87];
        else if (val === 'Izin') data.cell.styles.textColor = [2, 132, 199];
        else if (val === 'Sakit') data.cell.styles.textColor = [180, 83, 9];
        else if (val === 'Alpa') data.cell.styles.textColor = [225, 29, 72];
        else data.cell.styles.textColor = [100, 116, 139];
        data.cell.styles.fontStyle = 'bold';
      }
    }
  });

  const fileName = `Laporan_Presensi_Kewirausahaan_Pertemuan_${pNo}.pdf`;
  doc.save(fileName);
  showToast(`File ${fileName} berhasil diunduh.`);
}

function saveSessionSettings(nextSettings) {
  const prev = { ...sessionSettings };
  sessionSettings = { ...sessionSettings, ...nextSettings };
  saveLocalState();
  renderAdminDashboard();
  showToast(sessionSettings.isOpen ? 'Absensi langsung dibuka!' : 'Absensi langsung ditutup!');

  if (isApiConfigured()) {
    mutationInFlight = true;
    apiPost('saveSettings', { settings: sessionSettings }, getAdminToken())
      .then(res => {
        if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal menyimpan status ke Google Sheets.');
      })
      .catch(err => {
        sessionSettings = prev;
        saveLocalState();
        renderAdminDashboard();
        showToast(err.message);
      })
      .finally(() => {
        mutationInFlight = false;
      });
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
    if (el('tanggal-input')) el('tanggal-input').value = getTodayISO();
    renderStudentOptions('');
    renderScheduleOptions();
    renderClosedOverlay();
    syncPublicStatus();

    const pinBoxes = [...document.querySelectorAll('.pin-box')];
    const pinBoxesWrap = el('pin-boxes');
    const otpMorphBox = el('otp-morph-box');
    const verifyCard = el('verify-card');
    const verifyTitle = el('verify-title');
    const verifySub = el('verify-sub');
    let verifyAnimating = false;

    function getPinValue() {
      return pinBoxes.map(b => b.value.trim()).join('');
    }

    function resetVerifyVisuals() {
      verifyAnimating = false;
      if (verifyCard) verifyCard.classList.remove('is-success');
      if (verifyTitle) verifyTitle.textContent = 'Verifikasi 4 Digit NPM';
      if (verifySub) verifySub.textContent = 'Masukkan 4 digit terakhir NPM Anda untuk membuka formulir presensi.';
      if (pinBoxesWrap) pinBoxesWrap.classList.remove('is-converging', 'shake');
      if (otpMorphBox) otpMorphBox.classList.remove('is-spinning', 'is-verified');
    }

    function clearPinBoxes(focusFirst = true) {
      pinBoxes.forEach(b => {
        b.value = '';
        b.classList.remove('is-filled', 'is-error');
      });
      if (focusFirst && pinBoxes[0]) pinBoxes[0].focus();
    }

    function setPinFromString(str) {
      if (verifyAnimating) return;
      const digits = String(str || '').replace(/\D/g, '').slice(0, 4);
      pinBoxes.forEach((b, i) => {
        b.value = digits[i] || '';
        b.classList.toggle('is-filled', Boolean(digits[i]));
        b.classList.remove('is-error');
      });
      if (digits.length === 4) {
        verifyNpmPin(digits);
      } else if (pinBoxes[digits.length]) {
        pinBoxes[digits.length].focus();
      }
    }

    function unlockForStudent(student) {
      verifiedStudent = student;
      if (el('verify-error')) el('verify-error').textContent = '';
      if (el('verify-view')) el('verify-view').hidden = true;
      if (el('presensi-content')) el('presensi-content').hidden = false;
      if (el('verified-user-label')) {
        el('verified-user-label').textContent = `Terverifikasi: ${student.nama} (${student.npm})`;
      }
      if (el('student-search')) el('student-search').value = '';
      renderStudentOptions('');
      if (el('student-select')) {
        el('student-select').value = student.npm;
        updateSelectedStudentBanner();
      }
      if (el('submitted-view')) el('submitted-view').hidden = true;
      if (el('presensi-form')) el('presensi-form').hidden = false;
      resetVerifyVisuals();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function lockToVerifyScreen() {
      verifiedStudent = null;
      resetPublicForm();
      resetVerifyVisuals();
      if (el('presensi-content')) el('presensi-content').hidden = true;
      if (el('verify-view')) el('verify-view').hidden = false;
      if (el('verify-error')) el('verify-error').textContent = '';
      clearPinBoxes(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function verifyNpmPin(code) {
      if (verifyAnimating) return;
      const clean = String(code || '').replace(/\D/g, '');
      if (clean.length < 4) {
        if (el('verify-error')) el('verify-error').textContent = 'Masukkan lengkap 4 digit terakhir NPM Anda.';
        return;
      }

      verifyAnimating = true;
      if (el('verify-error')) el('verify-error').textContent = '';
      pinBoxes.forEach(b => b.blur());

      // Fase 1: Keempat kotak menyatu ke tengah
      if (pinBoxesWrap) pinBoxesWrap.classList.add('is-converging');

      // Fase 2: Kotak tengah berputar dengan glow merah/oranye
      window.setTimeout(() => {
        if (otpMorphBox) otpMorphBox.classList.add('is-spinning');
      }, 220);

      const match = STUDENTS.find(s => s.npm.endsWith(clean));

      // Fase 3: Hasil verifikasi
      window.setTimeout(() => {
        if (match) {
          if (otpMorphBox) {
            otpMorphBox.classList.remove('is-spinning');
            otpMorphBox.classList.add('is-verified');
          }
          if (verifyCard) verifyCard.classList.add('is-success');
          if (verifyTitle) verifyTitle.textContent = 'Verifikasi Berhasil';
          if (verifySub) verifySub.textContent = `${match.nama} • ${match.npm}`;
          window.setTimeout(() => unlockForStudent(match), 850);
          return;
        }

        // Gagal: kembalikan kotak + efek getar merah
        if (otpMorphBox) otpMorphBox.classList.remove('is-spinning');
        if (pinBoxesWrap) pinBoxesWrap.classList.remove('is-converging');
        pinBoxes.forEach(b => b.classList.add('is-error'));
        if (el('verify-error')) el('verify-error').textContent = '4 digit NPM tidak terdaftar. Periksa kembali NPM Anda.';
        if (pinBoxesWrap) {
          pinBoxesWrap.classList.remove('shake');
          void pinBoxesWrap.offsetWidth;
          pinBoxesWrap.classList.add('shake');
        }
        window.setTimeout(() => {
          verifyAnimating = false;
          clearPinBoxes(true);
        }, 420);
      }, 950);
    }

    pinBoxes.forEach((box, idx) => {
      box.addEventListener('input', () => {
        if (verifyAnimating) return;
        const digit = box.value.replace(/\D/g, '').slice(-1);
        box.value = digit;
        box.classList.toggle('is-filled', Boolean(digit));
        box.classList.remove('is-error');
        if (el('verify-error')) el('verify-error').textContent = '';
        if (digit && idx < pinBoxes.length - 1) {
          pinBoxes[idx + 1].focus();
        }
        const current = getPinValue();
        if (current.length === 4) {
          verifyNpmPin(current);
        }
      });

      box.addEventListener('keydown', e => {
        if (verifyAnimating) return;
        if (e.key === 'Backspace' && !box.value && idx > 0) {
          pinBoxes[idx - 1].value = '';
          pinBoxes[idx - 1].classList.remove('is-filled', 'is-error');
          pinBoxes[idx - 1].focus();
        }
      });

      box.addEventListener('paste', e => {
        e.preventDefault();
        const text = (e.clipboardData || window.clipboardData).getData('text');
        setPinFromString(text);
      });
    });

    if (el('verify-clear-btn')) {
      el('verify-clear-btn').addEventListener('click', () => {
        if (verifyAnimating) return;
        if (el('verify-error')) el('verify-error').textContent = '';
        clearPinBoxes(true);
      });
    }

    if (el('verify-form')) {
      el('verify-form').addEventListener('submit', e => {
        e.preventDefault();
        verifyNpmPin(getPinValue());
      });
    }

    if (el('change-student-btn')) {
      el('change-student-btn').addEventListener('click', lockToVerifyScreen);
    }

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
      el('submit-another-btn').addEventListener('click', lockToVerifyScreen);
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

  if (el('attendance-open-switch')) {
    el('attendance-open-switch').addEventListener('change', () => {
      saveSessionSettings({ isOpen: el('attendance-open-switch').checked });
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
  if (el('export-pdf-btn')) {
    el('export-pdf-btn').addEventListener('click', exportPdfReport);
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
      if (recordsByPertemuan[pKey]) delete recordsByPertemuan[pKey][npm];
      saveLocalState();
      renderAdminDashboard();
      showToast('Data kehadiran dihapus.');

      if (isApiConfigured()) {
        mutationInFlight = true;
        try {
          const res = await apiPost('deleteRecord', { pertemuanNo: pKey, npm }, getAdminToken());
          if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal menghapus data di Sheets.');
        } catch (err) {
          showToast(err.message);
        } finally {
          mutationInFlight = false;
        }
      }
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
      delete recordsByPertemuan[pKey];
      saveLocalState();
      renderAdminDashboard();
      showToast('Data presensi pertemuan ini berhasil direset.');

      if (isApiConfigured()) {
        mutationInFlight = true;
        try {
          const res = await apiPost('resetPertemuan', { pertemuanNo: pKey }, getAdminToken());
          if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal mereset pertemuan di Sheets.');
        } catch (err) {
          showToast(err.message);
        } finally {
          mutationInFlight = false;
        }
      }
    });
  }
});
