/**
 * CORTIS-PRESS Main Application Controller
 */

import {
  COMPARISON_TABLE,
  DEFAULT_CALIBRATION_CURVES,
  DUAL_RISK_MATRIX,
  EPIDEMIOLOGY_STATS,
  FIVE_LAYERS,
  LIGHTING_SIMULATION_PRESETS,
  PSS10_ITEMS,
  REFERENCE_CARD_PATCHES,
  REFERENCES,
  WORKFLOW_STEPS
} from './pkm-data.js';
import {
  analyzeScan,
  answerColorQuestion,
  buildCurveDeltaESeries,
  clampByte,
  rgbToHex
} from './color-ai.js';
import {
  renderCalibrationChart,
  renderHistoryTrendChart,
  renderScatterChart
} from './charts.js';
import { downloadReferenceCardPNG, renderInlineReferenceCardSVG } from './refcard.js';
import { DEMO_SCENARIOS, PatchScanner } from './scanner.js';

const STORAGE_KEYS = {
  curves: 'cortis_press_curves_v1',
  history: 'cortis_press_history_v1',
  validation: 'cortis_press_validation_v1'
};

const state = {
  curves: loadJson(STORAGE_KEYS.curves, structuredClone(DEFAULT_CALIBRATION_CURVES)),
  history: loadJson(STORAGE_KEYS.history, []),
  validation: loadJson(STORAGE_KEYS.validation, []),
  latestScan: null,
  activeLayerId: 'L4',
  pssAnswers: new Array(10).fill(1)
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    showToast('Penyimpanan lokal penuh — hapus beberapa riwayat lama.');
  }
}

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function formatSimpleMarkdown(text) {
  return esc(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 2600);
}

function downloadBlob(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function hexToRgbArray(hex) {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0
  ];
}

// ---------- Inisialisasi Navigasi Tab ----------
function switchTab(target) {
  document.querySelectorAll('.nav-btn[data-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === target);
  });
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === `tab-${target}`);
  });
  if (target === 'lab') renderLabTab();
  if (target === 'riwayat') renderHistoryTab();
  if (target === 'validasi') renderValidationOutputs();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function initTabs() {
  document.querySelectorAll('.nav-btn[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.querySelectorAll('[data-jump]').forEach((el) => {
    el.addEventListener('click', () => switchTab(el.dataset.jump));
  });
}

// ---------- Inisialisasi Scanner ----------
let scanner;

function initScanner() {
  const canvas = document.getElementById('scannerCanvas');
  const scenarioSelect = document.getElementById('demoScenarioSelect');
  const lightingSelect = document.getElementById('demoLightingSelect');
  const modeBadge = document.getElementById('scanModeBadge');

  DEMO_SCENARIOS.forEach((s) => {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.label;
    scenarioSelect.appendChild(opt);
  });
  scenarioSelect.value = 'ganda';

  LIGHTING_SIMULATION_PRESETS.forEach((l) => {
    const opt = document.createElement('option');
    opt.value = l.id;
    opt.textContent = `${l.label}`;
    lightingSelect.appendChild(opt);
  });
  lightingSelect.value = 'led_warm';

  scanner = new PatchScanner(canvas, {
    onChange: () => {
      if (scanner.mode !== 'camera') runAnalysis(false);
    }
  });

  scenarioSelect.addEventListener('change', () => {
    scanner.setDemo(scenarioSelect.value, lightingSelect.value);
    modeBadge.textContent = 'Mode: Simulasi Cahaya';
    document.getElementById('btnCaptureFrame').style.display = 'none';
  });

  lightingSelect.addEventListener('change', () => {
    scanner.setDemo(scenarioSelect.value, lightingSelect.value);
    modeBadge.textContent = 'Mode: Simulasi Cahaya';
    document.getElementById('btnCaptureFrame').style.display = 'none';
  });

  document.getElementById('calModeSelect').addEventListener('change', () => runAnalysis(false));
  document.getElementById('reactionMinuteInput').addEventListener('change', () => runAnalysis(false));
  document.getElementById('lowLightBoostToggle').addEventListener('change', () => runAnalysis(false));
  document.getElementById('stopFlowChecked').addEventListener('change', () => runAnalysis(false));
  document.getElementById('ctxHourInput').value = String(new Date().getHours());
  document.getElementById('ctxHourInput').addEventListener('change', () => runAnalysis(false));
  document.getElementById('ctxSleepSelect').addEventListener('change', () => runAnalysis(false));
  document.getElementById('ctxActivitySelect').addEventListener('change', () => runAnalysis(false));

  // ---------- Timer Inkubasi ≤ 15 Menit (menit ke-5, 10, 15) ----------
  let timerSec = 0;
  let timerId = null;
  const timerDisplay = document.getElementById('incubationTimerDisplay');
  const btnTimer = document.getElementById('btnTimerToggle');
  const btnTimerReset = document.getElementById('btnTimerReset');
  const fmtTimer = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  btnTimer.addEventListener('click', () => {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
      btnTimer.textContent = 'Lanjut';
    } else {
      btnTimer.textContent = 'Jeda';
      timerId = setInterval(() => {
        timerSec++;
        timerDisplay.textContent = fmtTimer(timerSec);
        const mins = Math.floor(timerSec / 60);
        if (timerSec % 60 === 0 && (mins === 5 || mins === 10 || mins === 15)) {
          document.getElementById('reactionMinuteInput').value = String(mins);
          showToast(mins === 15 ? 'Menit ke-15 tercapai — cek indikator stop-flow L5 lalu pindai!' : `Titik kalibrasi menit ke-${mins} tercapai.`);
        }
      }, 1000);
    }
  });
  btnTimerReset.addEventListener('click', () => {
    if (timerId) clearInterval(timerId);
    timerId = null;
    timerSec = 0;
    timerDisplay.textContent = '00:00';
    btnTimer.textContent = 'Mulai';
  });

  document.getElementById('btnAutoDetect').addEventListener('click', () => {
    const res = scanner.autoDetectCardAndZones();
    showToast(res.message);
  });

  document.getElementById('btnResetRoi').addEventListener('click', () => {
    scanner.resetRois();
    showToast('Posisi kotak ROI dikembalikan ke awal.');
  });

  document.getElementById('btnAnalyzeScan').addEventListener('click', async () => {
    if (scanner.mode === 'camera') {
      await scanner.captureBurstFrame(5);
      document.getElementById('btnCaptureFrame').style.display = 'none';
      document.getElementById('btnAnalyzeScan').style.display = 'grid';
      document.getElementById('btnTorch').style.display = 'none';
      modeBadge.textContent = 'Foto Kamera (5-Frame)';
    }
    runAnalysis(true);
  });

  // Upload foto + auto detect langsung
  const uploadInput = document.getElementById('fileUploadInput');
  document.getElementById('btnUploadTrigger').addEventListener('click', () => uploadInput.click());
  uploadInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await scanner.loadImageFile(file);
      const det = scanner.autoDetectCardAndZones();
      modeBadge.textContent = `Mode: Foto (${file.name.slice(0, 18)})`;
      document.getElementById('btnCaptureFrame').style.display = 'none';
      document.getElementById('btnAnalyzeScan').style.display = 'grid';
      document.getElementById('btnTorch').style.display = 'none';
      showToast(det.message);
    } catch (err) {
      showToast(err.message);
    }
    uploadInput.value = '';
  });

  // Kamera langsung + Senter + Burst 5 Frame
  const btnCam = document.getElementById('btnStartCamera');
  const btnCap = document.getElementById('btnCaptureFrame');
  const btnTorch = document.getElementById('btnTorch');
  let torchOn = false;
  btnCam.addEventListener('click', async () => {
    try {
      await scanner.startCamera();
      modeBadge.textContent = 'Kamera Langsung';
      btnCap.style.display = 'grid';
      document.getElementById('btnAnalyzeScan').style.display = 'none';
      btnTorch.style.display = 'grid';
      torchOn = false;
      btnTorch.style.color = '#fff';
      showToast('Kamera aktif. Cek 3 indikator siap potret di atas.');
    } catch (err) {
      showToast(err.message);
    }
  });
  btnTorch.addEventListener('click', async () => {
    torchOn = !torchOn;
    const ok = await scanner.toggleTorch(torchOn);
    if (!ok) {
      torchOn = false;
      showToast('Senter tidak didukung di perangkat/browser ini. Dekatkan ke cahaya jendela.');
    } else {
      btnTorch.style.color = torchOn ? '#ffd60a' : '#fff';
    }
  });
  btnCap.addEventListener('click', async () => {
    showToast('Mengambil 5 frame untuk meredam derau cahaya...');
    await scanner.captureBurstFrame(5);
    btnCap.style.display = 'none';
    document.getElementById('btnAnalyzeScan').style.display = 'grid';
    btnTorch.style.display = 'none';
    modeBadge.textContent = 'Foto Kamera (5-Frame)';
    runAnalysis(true);
  });

  document.getElementById('btnSaveScan').addEventListener('click', saveCurrentScanToHistory);
  document.getElementById('btnQuickDownloadCard').addEventListener('click', () => {
    downloadReferenceCardPNG();
    showToast('Mengunduh Kartu Referensi Warna 300 DPI...');
  });

  // ---------- Zoom Kontrol (1.0x - 2.5x) & Mode Klip Cahaya Mini ----------
  const zoomSlider = document.getElementById('zoomSlider');
  const zoomLabel = document.getElementById('zoomValueLabel');
  const zoomPills = document.querySelectorAll('.zoom-pill[data-zoom]');
  const applyZoomUi = async (val) => {
    const z = await scanner.setZoom(val);
    zoomSlider.value = String(z);
    zoomLabel.textContent = `${z.toFixed(1)}×`;
    zoomPills.forEach((p) => p.classList.toggle('active', Math.abs(Number(p.dataset.zoom) - z) < 0.12));
  };
  zoomSlider.addEventListener('input', () => applyZoomUi(zoomSlider.value));
  zoomPills.forEach((pill) => {
    pill.addEventListener('click', () => applyZoomUi(pill.dataset.zoom));
  });

  const btnClip = document.getElementById('btnClipMode');
  btnClip.addEventListener('click', () => {
    const next = !scanner.clipMode;
    scanner.setClipMode(next);
    btnClip.classList.toggle('active', next);
    btnClip.textContent = next ? 'Mode Klip Cahaya: ON' : 'Mode Klip Cahaya: OFF';
    zoomSlider.value = String(scanner.zoom);
    zoomLabel.textContent = `${scanner.zoom.toFixed(1)}×`;
    showToast(next ? 'Mode Klip Cahaya aktif (LED CRI>90 • jarak tetap).' : 'Mode Klip Cahaya dimatikan.');
  });

  // Jalankan analisis pertama secara otomatis untuk langsung menunjukkan akurasi CCM
  runAnalysis(false);
}

function updateReadinessPills() {
  if (!scanner) return;
  const rd = scanner.getReadiness();
  const pillLight = document.getElementById('pillLight');
  const pillGlare = document.getElementById('pillGlare');
  const pillCard = document.getElementById('pillCard');
  if (!pillLight || !pillGlare || !pillCard) return;

  pillLight.className = `ready-pill ${rd.lightingLevel === 'dark' ? 'bad' : rd.lightingLevel === 'ok' ? '' : 'warn'}`;
  pillLight.innerHTML = `Cahaya <small>${rd.lightingLevel === 'dark' ? 'Gelap' : rd.lightingLevel === 'dim' ? 'Redup' : rd.lightingLevel === 'bright' ? 'Silau' : 'OK'}</small>`;

  pillGlare.className = `ready-pill ${rd.glareOk ? '' : 'warn'}`;
  pillGlare.innerHTML = `Silau <small>${rd.glareOk ? 'Aman' : `${rd.glarePct}%`}</small>`;

  pillCard.className = `ready-pill ${rd.cardOk ? '' : 'warn'}`;
  pillCard.innerHTML = `Kartu <small>${rd.cardOk ? 'Siap' : 'Cek'}</small>`;
}

function runAnalysis(showNotice = false) {
  updateReadinessPills();
  const samples = scanner.getSamples();
  const calibrationMode = document.getElementById('calModeSelect').value;
  const lowLightBoost = document.getElementById('lowLightBoostToggle')?.checked ?? true;
  const reactionMinute = Number(document.getElementById('reactionMinuteInput').value) || 15;

  const result = analyzeScan({
    ...samples,
    curves: state.curves,
    calibrationMode,
    lowLightBoost,
    reactionMinute
  });

  const stopFlowOk = document.getElementById('stopFlowChecked')?.checked ?? true;
  const ctxHour = Number(document.getElementById('ctxHourInput')?.value ?? new Date().getHours());
  const ctxSleep = document.getElementById('ctxSleepSelect')?.value ?? 'mid';
  const ctxActivity = document.getElementById('ctxActivitySelect')?.value ?? 'no';

  result.thumbnail = scanner.getThumbnailDataUrl();
  result.stopFlowOk = stopFlowOk;
  result.physioContext = { hour: ctxHour, sleep: ctxSleep, activity: ctxActivity };

  const contextNotes = [];
  if (ctxHour >= 5 && ctxHour <= 9) {
    contextNotes.push(`Jam ${ctxHour}:00 (pagi): kadar kortisol secara alami lebih tinggi (ritme sirkadian / Cortisol Awakening Response).`);
  }
  if (ctxSleep === 'low') {
    contextNotes.push('Durasi tidur < 5 jam dapat memicu kenaikan kortisol & kelelahan akut.');
  }
  if (ctxActivity === 'yes') {
    contextNotes.push('Baru berolahraga (< 60 mnt): konsentrasi Na⁺/Cl⁻ keringat dapat berfluktuasi akibat aktivitas fisik.');
  }
  result.contextNotes = contextNotes;

  // Berani menahan hasil bila stop-flow belum terisi atau confidence terlalu rendah
  if (!stopFlowOk) {
    result.qualityGate = {
      status: 'BLOCKED',
      label: 'Ulangi / Tunggu Indikator Stop-Flow L5',
      message: 'Indikator stop-flow pada lapisan L5 belum dicentang terisi merata (pad ≤ 60 μL). Pemindaian terlalu dini berisiko menghasilkan status "Normal" palsu.',
      tips: [
        'Tunggu hingga keringat mengisi kedua zona Ø 5 mm secara merata (maksimal ≤ 15 menit).',
        'Centang kotak "Indikator stop-flow L5 sudah terisi merata" lalu tekan shutter untuk memindai.'
      ]
    };
  } else if (result.confidence < 55 && result.qualityGate.status !== 'BLOCKED') {
    result.qualityGate = {
      status: 'BLOCKED',
      label: 'Ulangi Foto — Pembacaan Belum Valid',
      message: `Tingkat keyakinan pembacaan terlalu rendah (${result.confidence}%, error ΔE₀₀ = ${result.calibration.meanDeltaEAfter}). Aplikasi tidak memaksa masuk ke kategori risiko agar tetap jujur secara ilmiah.`,
      tips: [
        'Pastikan strip referensi mini matte berada di samping patch dan tidak miring.',
        'Perbaiki pencahayaan ruangan & hindari pantulan kilap film L5.'
      ]
    };
  }

  state.latestScan = result;

  renderScanResult(result);
  renderCalibrationDiagnostics(result);
  updateStatusPill();

  if (showNotice) {
    showToast(
      result.qualityGate.status === 'BLOCKED'
        ? 'Cahaya terlalu gelap — ulangi foto agar hasil tidak salah.'
        : `Analisis selesai — ${result.riskMatrix.title} (ΔE₀₀ ${result.calibration.meanDeltaEAfter})`
    );
  }
}

function renderScanResult(r) {
  document.getElementById('resultTimestamp').textContent =
    `Dipindai ${new Date(r.timestamp).toLocaleTimeString('id-ID')} • Menit ke-${r.reactionMinute} • Keyakinan ${r.confidence}%`;

  const container = document.getElementById('scanResultContainer');
  const modeText =
    r.calibration.mode === 'ccm-3x4'
      ? `CCM 3×4${r.calibration.exposureGain > 1.05 ? ` + Boost ×${r.calibration.exposureGain}` : ''}`
      : r.calibration.mode === 'white-balance'
        ? 'White Balance'
        : 'RAW';

  // Quality Gate BLOCKED: jangan tebak hasil salah di cahaya gelap!
  if (r.qualityGate.status === 'BLOCKED') {
    container.innerHTML = `
      <div class="gate-blocked">
        <h3>⚠ ${esc(r.qualityGate.label)}</h3>
        <p>${esc(r.qualityGate.message)}</p>
        <ul class="rec-list" style="color:#5c1018">
          ${r.qualityGate.tips.map((t) => `<li>${esc(t)}</li>`).join('')}
        </ul>
      </div>
      <div class="cal-strip">
        <div class="kpi-mini"><span>Luminansi Putih</span><strong style="color:var(--danger)">${r.calibration.lighting.whiteLum}/255</strong></div>
        <div class="kpi-mini"><span>Error ΔE₀₀</span><strong>${r.calibration.meanDeltaEAfter}</strong></div>
        <div class="kpi-mini"><span>Status Gate</span><strong style="color:var(--danger)">DITAHAN</strong></div>
      </div>
      <p style="font-size:0.78rem;color:var(--ink-muted);margin:0">Ini fitur pengaman agar aplikasi tidak menampilkan kategori risiko keliru saat ruangan gelap atau kartu warna belum terbaca.</p>
    `;
    return;
  }

  container.innerHTML = `
    ${
      r.qualityGate.status === 'WARNING'
        ? `<div class="gate-warn"><strong>⚠ ${esc(r.qualityGate.label)}:</strong> ${r.qualityGate.tips.map((t) => esc(t)).join(' • ')}</div>`
        : ''
    }
    <div class="risk-banner ${r.riskMatrix.tone}">
      <div class="risk-top">
        <span class="risk-badge">${esc(r.riskMatrix.badge)}</span>
        <span style="font-family:var(--font-mono);font-size:0.72rem;font-weight:700">
          ${r.kanalA.isHighMatrix ? 'A: Tinggi' : 'A: Normal'} × ${r.kanalB.isHighMatrix ? 'B: Tinggi' : 'B: Normal'}
        </span>
      </div>
      <h3 class="risk-title">${esc(r.riskMatrix.title)}</h3>
      <p class="risk-desc">${esc(r.riskMatrix.summary)}</p>
    </div>

    <div class="pct-grid">
      <div class="pct-card a">
        <div class="pct-head"><span>Indeks Risiko Burnout</span><span>${r.kanalA.level}</span></div>
        <div class="pct-num">${Math.max(0, Math.min(100, Math.round(r.kanalA.estimatedValue)))}%</div>
        <div class="pct-track"><div class="pct-fill" style="width:${Math.max(0, Math.min(100, Math.round(r.kanalA.estimatedValue)))}%"></div></div>
      </div>
      <div class="pct-card b">
        <div class="pct-head"><span>Indeks Risiko Hipertensi</span><span>${r.kanalB.level}</span></div>
        <div class="pct-num">${Math.max(0, Math.min(100, Math.round(((r.kanalB.estimatedValue - 20) / 100) * 100)))}%</div>
        <div class="pct-track"><div class="pct-fill" style="width:${Math.max(0, Math.min(100, Math.round(((r.kanalB.estimatedValue - 20) / 100) * 100)))}%"></div></div>
      </div>
    </div>
    <p style="font-size:0.7rem;color:var(--ink-soft);margin:-6px 0 10px">Indeks relatif skrining kolorimetri (0–100%), bukan probabilitas diagnosis klinis.</p>

    <div class="channel-cards">
      ${renderChannelCard(r.kanalA, 'a', 'Kanal A • Kortisol')}
      ${renderChannelCard(r.kanalB, 'b', 'Kanal B • Na⁺/Cl⁻ & pH')}
    </div>

    <div>
      <strong style="font-size:0.8rem">Saran Cepat:</strong>
      <ul class="rec-list">${r.riskMatrix.recommendations.map((rec) => `<li>${esc(rec)}</li>`).join('')}</ul>
    </div>

    ${
      r.contextNotes?.length
        ? `<div class="gate-warn" style="margin-top:10px;margin-bottom:0"><strong>Konteks Fisiologis (${r.physioContext?.hour ?? '-'}:00):</strong><ul class="rec-list" style="color:#6b4100;margin-top:4px">${r.contextNotes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>`
        : ''
    }

    <details class="ios-details">
      <summary>Lihat Detail Teknis AI (ΔE₀₀ ${r.calibration.meanDeltaEBefore} → ${r.calibration.meanDeltaEAfter} • ${modeText}) ▾</summary>
      <div class="cal-strip mt-12">
        <div class="kpi-mini"><span>ΔE₀₀ Sebelum → Sesudah</span><strong>${r.calibration.meanDeltaEBefore} → ${r.calibration.meanDeltaEAfter}</strong></div>
        <div class="kpi-mini"><span>Perbaikan AI</span><strong style="color:var(--safe)">${r.calibration.improvementPct}%</strong></div>
        <div class="kpi-mini"><span>Keyakinan</span><strong>${r.confidence}%</strong></div>
      </div>
      <div class="ai-box" style="margin-top:8px">
        <p style="margin:0">${esc(r.aiSummary)}</p>
      </div>
      ${
        r.warnings.length
          ? `<ul class="warn-list">${r.warnings.map((w) => `<li>⚠ ${esc(w)}</li>`).join('')}</ul>`
          : ''
      }
    </details>
  `;
}

function renderChannelCard(ch, cls, title) {
  return `
    <div class="ch-card ${cls}">
      <div class="ch-head">
        <span>${title}</span>
        <span class="level-tag ${ch.levelTone}">${ch.level}</span>
      </div>
      <div class="ch-val">${ch.estimatedValue} <span class="ch-unit">${esc(ch.unit)}</span></div>
      <div class="swatch-pair">
        <span class="swatch" style="background:${ch.rawHex}" title="Mentah kamera: ${ch.rawHex}"></span>
        <span>→</span>
        <span class="swatch" style="background:${ch.hex}" title="Terkalibrasi AI: ${ch.hex}"></span>
        <span><strong>${ch.hex}</strong></span>
      </div>
      <div class="mono-metrics">
        RGB: ${ch.rgb.join(', ')}<br/>
        HSV: ${ch.hsv.h}°, ${ch.hsv.s}%, ${ch.hsv.v}%<br/>
        Lab: L*${ch.lab.L} a*${ch.lab.a} b*${ch.lab.b}<br/>
        ΔE₀₀ kurva: <strong>${ch.curveDeltaE}</strong> (${esc(ch.nearestPoint.label)})
      </div>
    </div>
  `;
}

function renderCalibrationDiagnostics(r) {
  const el = document.getElementById('calibrationDiagnostics');
  const l = r.calibration.lighting;
  el.innerHTML = `
    <div class="cal-strip">
      <div class="kpi-mini">
        <span>Deteksi Cahaya</span>
        <strong style="font-size:0.82rem">${esc(l.label)}</strong>
      </div>
      <div class="kpi-mini">
        <span>Rasio R/B Putih</span>
        <strong>${l.rbRatio}</strong>
      </div>
      <div class="kpi-mini">
        <span>ΔE₀₀ Maks Patch</span>
        <strong>${r.calibration.maxDeltaEAfter}</strong>
      </div>
    </div>

    <div class="patch-compare-grid">
      ${r.calibration.patchResults
        .map(
          (p) => `
        <div class="patch-chip" title="${esc(p.name)}: ΔE₀₀ ${p.dEBefore} → ${p.dEAfter}">
          <div class="patch-bars">
            <div style="background:${rgbToHex(p.measuredRgb)}"></div>
            <div style="background:${rgbToHex(p.correctedRgb)}"></div>
            <div style="background:${rgbToHex(p.targetRgb)}"></div>
          </div>
          <small><strong>${p.id}</strong> ${p.dEBefore}→${p.dEAfter}</small>
        </div>
      `
        )
        .join('')}
    </div>

    ${
      l.flags.length
        ? `<ul class="rec-list mt-12">${l.flags.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>`
        : `<p style="font-size:0.8rem;color:var(--safe);margin:10px 0 0"><strong>✓ Pencahayaan ideal.</strong> Semua 6 kotak kartu referensi terkalibrasi akurat.</p>`
    }
  `;
}

function saveCurrentScanToHistory() {
  if (!state.latestScan) {
    showToast('Belum ada hasil scan untuk disimpan.');
    return;
  }
  const copy = { ...state.latestScan, id: `CP-${Date.now()}` };
  state.history.unshift(copy);
  if (state.history.length > 60) state.history = state.history.slice(0, 60);
  saveJson(STORAGE_KEYS.history, state.history);
  showToast('Hasil pemindaian disimpan ke Riwayat.');
}

// ---------- Asisten Tanya AI ----------
function initAiChat() {
  const msgs = document.getElementById('aiChatMessages');
  const form = document.getElementById('aiChatForm');
  const input = document.getElementById('aiChatInput');

  const pushMsg = (text, role) => {
    const div = document.createElement('div');
    div.className = `chat-msg ${role}`;
    div.innerHTML = formatSimpleMarkdown(text);
    msgs.appendChild(div);
    msgs.scrollTop = msgs.scrollHeight;
  };

  pushMsg(
    'Halo! Saya **Asisten AI CORTIS-PRESS**. Saya siap menjelaskan akurasi warna (ΔE₀₀ / CCM), hasil pemindaian terbaru, kimia Kanal A & B, atau detail inovasi PKM-KC ini.',
    'bot'
  );

  const ask = (text) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    pushMsg(trimmed, 'user');
    const reply = answerColorQuestion(trimmed, state.latestScan, state.curves);
    setTimeout(() => pushMsg(reply, 'bot'), 120);
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    ask(input.value);
    input.value = '';
  });

  document.querySelectorAll('.chip-btn[data-prompt]').forEach((chip) => {
    chip.addEventListener('click', () => ask(chip.dataset.prompt));
  });
}

// ---------- Tab 2: Kalibrasi Lab ISO 3160-2 ----------
function updateStatusPill() {
  const pill = document.getElementById('calStatusPill');
  if (!pill) return;
  if (state.curves.isLabCalibrated) {
    pill.textContent = `Terkalibrasi Lab (m-${state.curves.selectedMinute || 15})`;
    pill.classList.remove('baseline');
  } else {
    pill.textContent = 'Baseline Teoretis';
    pill.classList.add('baseline');
  }
}

function initLabTab() {
  document.getElementById('inlineRefCardWrap').innerHTML = renderInlineReferenceCardSVG();
  document.getElementById('refPatchTableBody').innerHTML = REFERENCE_CARD_PATCHES.map(
    (p) => `
      <tr>
        <td><strong>${p.id}</strong></td>
        <td>${esc(p.name)}</td>
        <td style="font-family:var(--font-mono);font-size:0.74rem">
          <span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:${p.hex};border:1px solid #999;vertical-align:middle;margin-right:4px"></span>
          ${p.hex} (${p.rgb.join(', ')})
        </td>
        <td>${esc(p.role)}</td>
      </tr>`
  ).join('');

  document.getElementById('btnDownloadRefCard').addEventListener('click', () => {
    downloadReferenceCardPNG();
    showToast('Kartu Referensi Warna 300 DPI diunduh.');
  });

  document.getElementById('btnSaveLabCurves').addEventListener('click', () => {
    const readRows = (tbodyId, targetPoints) => {
      const rows = document.querySelectorAll(`#${tbodyId} tr`);
      rows.forEach((tr, idx) => {
        const inputs = tr.querySelectorAll('input[type="number"]');
        targetPoints[idx].rgb = [
          clampByte(Number(inputs[0].value)),
          clampByte(Number(inputs[1].value)),
          clampByte(Number(inputs[2].value))
        ];
      });
    };
    readRows('curveATableBody', state.curves.kanalA.points);
    readRows('curveBTableBody', state.curves.kanalB.points);
    state.curves.selectedMinute = Number(document.getElementById('labMinuteSelect').value) || 15;
    state.curves.isLabCalibrated = true;
    state.curves.calibratedAt = new Date().toISOString();
    saveJson(STORAGE_KEYS.curves, state.curves);
    renderLabTab();
    runAnalysis(false);
    showToast('Kurva kalibrasi ISO 3160-2 disimpan & langsung dipakai pemindai!');
  });

  document.getElementById('btnExportCurves').addEventListener('click', () => {
    downloadBlob(
      JSON.stringify(state.curves, null, 2),
      'CORTIS-PRESS-kurva-kalibrasi-ISO3160-2.json',
      'application/json'
    );
  });

  const impInput = document.getElementById('importCurvesInput');
  document.getElementById('btnImportCurvesTrigger').addEventListener('click', () => impInput.click());
  impInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed?.kanalA?.points || !parsed?.kanalB?.points) throw new Error('Format JSON tidak valid.');
      state.curves = parsed;
      saveJson(STORAGE_KEYS.curves, state.curves);
      renderLabTab();
      runAnalysis(false);
      showToast('Kurva kalibrasi berhasil diimpor.');
    } catch (err) {
      showToast(err.message);
    }
    impInput.value = '';
  });

  document.getElementById('btnResetCurves').addEventListener('click', () => {
    state.curves = structuredClone(DEFAULT_CALIBRATION_CURVES);
    saveJson(STORAGE_KEYS.curves, state.curves);
    renderLabTab();
    runAnalysis(false);
    showToast('Kurva dikembalikan ke baseline teoretis.');
  });

  renderLabTab();
}

function renderLabTab() {
  document.getElementById('labMinuteSelect').value = String(state.curves.selectedMinute || 15);
  document.getElementById('labCurveStatusBox').innerHTML = `
    <div class="ai-box-head">
      <span>Status: ${state.curves.isLabCalibrated ? '✓ Terkalibrasi Laboratorium' : 'Baseline Teoretis Pra-Lab'}</span>
      <span>Menit ke-${state.curves.selectedMinute || 15}</span>
    </div>
    <p style="margin:0">${esc(state.curves.isLabCalibrated ? `Diperbarui pada ${new Date(state.curves.calibratedAt).toLocaleString('id-ID')}. Semua pemindaian menggunakan data ini.` : state.curves.note)}</p>
  `;

  const renderRows = (tbodyId, points) => {
    const tbody = document.getElementById(tbodyId);
    tbody.innerHTML = points
      .map(
        (pt, i) => `
      <tr>
        <td>${esc(pt.label)}</td>
        <td style="font-family:var(--font-mono)">${pt.conc}</td>
        <td>
          <div class="cal-input-rgb">
            <input type="number" min="0" max="255" value="${pt.rgb[0]}" data-ch="${tbodyId}" data-idx="${i}" data-c="0" aria-label="R"/>
            <input type="number" min="0" max="255" value="${pt.rgb[1]}" data-ch="${tbodyId}" data-idx="${i}" data-c="1" aria-label="G"/>
            <input type="number" min="0" max="255" value="${pt.rgb[2]}" data-ch="${tbodyId}" data-idx="${i}" data-c="2" aria-label="B"/>
          </div>
        </td>
        <td>
          <input type="color" value="${rgbToHex(pt.rgb)}" data-picker="${tbodyId}" data-idx="${i}" style="width:38px;height:26px;padding:1px;border:1px solid var(--line-strong);border-radius:6px;cursor:pointer"/>
        </td>
      </tr>`
      )
      .join('');

    tbody.querySelectorAll('input[data-picker]').forEach((picker) => {
      picker.addEventListener('input', () => {
        const idx = Number(picker.dataset.idx);
        const rgb = hexToRgbArray(picker.value);
        const row = tbody.children[idx];
        const nums = row.querySelectorAll('input[type="number"]');
        nums[0].value = rgb[0];
        nums[1].value = rgb[1];
        nums[2].value = rgb[2];
      });
    });

    tbody.querySelectorAll('input[data-ch]').forEach((num) => {
      num.addEventListener('input', () => {
        const idx = Number(num.dataset.idx);
        const row = tbody.children[idx];
        const nums = row.querySelectorAll('input[type="number"]');
        const picker = row.querySelector('input[type="color"]');
        picker.value = rgbToHex([
          clampByte(Number(nums[0].value)),
          clampByte(Number(nums[1].value)),
          clampByte(Number(nums[2].value))
        ]);
      });
    });
  };

  renderRows('curveATableBody', state.curves.kanalA.points);
  renderRows('curveBTableBody', state.curves.kanalB.points);

  const sA = buildCurveDeltaESeries(state.curves.kanalA);
  const sB = buildCurveDeltaESeries(state.curves.kanalB);

  document.getElementById('chartCurveA').innerHTML = renderCalibrationChart(sA, {
    title: 'ΔE₀₀ vs Indeks Kortisol (BT–TMAH)',
    xLabel: 'Indeks Kortisol (ng/mL)',
    accent: '#c82b78',
    activeValue: state.latestScan?.kanalA?.estimatedValue ?? null
  });
  document.getElementById('chartCurveB').innerHTML = renderCalibrationChart(sB, {
    title: 'ΔE₀₀ vs Konsentrasi NaCl (20–120 mM)',
    xLabel: 'Konsentrasi NaCl (mM)',
    accent: '#1f78b4',
    activeValue: state.latestScan?.kanalB?.estimatedValue ?? null
  });
}

// ---------- Tab 3: Validasi Terbatas (PSS-10 & Tensimeter) ----------
function calcPssScore() {
  return PSS10_ITEMS.reduce((sum, item, idx) => {
    const raw = state.pssAnswers[idx] ?? 0;
    return sum + (item.reverse ? 4 - raw : raw);
  }, 0);
}

function updatePssBadge() {
  const score = calcPssScore();
  const cat = score >= 27 ? 'Tinggi' : score >= 14 ? 'Sedang' : 'Rendah';
  const badge = document.getElementById('pssScoreBadge');
  badge.textContent = `Skor PSS-10: ${score} (${cat})`;
  badge.className = `status-pill ${score >= 27 ? 'baseline' : ''}`;
}

function initValidationTab() {
  const list = document.getElementById('pssQuestionsList');
  const labels = ['0: Tidak pernah', '1: Hampir tdk', '2: Kadang', '3: Cukup sering', '4: Sangat sering'];
  list.innerHTML = PSS10_ITEMS.map(
    (item, idx) => `
    <div class="pss-item">
      <p>${item.id}. ${esc(item.text)} ${item.reverse ? '<small style="color:var(--primary)">(skor balik)</small>' : ''}</p>
      <div class="pss-options">
        ${labels
          .map(
            (lbl, val) => `
          <label>
            <input type="radio" name="pss_${idx}" value="${val}" ${val === state.pssAnswers[idx] ? 'checked' : ''} data-pss-idx="${idx}" />
            <span>${lbl}</span>
          </label>`
          )
          .join('')}
      </div>
    </div>`
  ).join('');

  list.querySelectorAll('input[data-pss-idx]').forEach((radio) => {
    radio.addEventListener('change', () => {
      state.pssAnswers[Number(radio.dataset.pssIdx)] = Number(radio.value);
      updatePssBadge();
    });
  });
  updatePssBadge();

  document.getElementById('btnFillFromLatest').addEventListener('click', () => {
    if (!state.latestScan) {
      showToast('Lakukan analisis scan terlebih dahulu.');
      return;
    }
    document.getElementById('valKanalA').value = state.latestScan.kanalA.estimatedValue;
    document.getElementById('valKanalB').value = state.latestScan.kanalB.estimatedValue;
    showToast('Nilai Kanal A & B diambil dari hasil scan terakhir.');
  });

  document.getElementById('validationForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const entry = {
      id: `VAL-${Date.now()}`,
      timestamp: new Date().toISOString(),
      volunteer: document.getElementById('valVolunteerId').value.trim(),
      site: document.getElementById('valSite').value,
      sys: Number(document.getElementById('valSys').value),
      dia: Number(document.getElementById('valDia').value),
      hr: Number(document.getElementById('valHr').value) || null,
      kanalA: Number(document.getElementById('valKanalA').value),
      kanalB: Number(document.getElementById('valKanalB').value),
      pss10: calcPssScore(),
      comfort: Number(document.getElementById('valComfort').value)
    };
    state.validation.unshift(entry);
    saveJson(STORAGE_KEYS.validation, state.validation);
    renderValidationOutputs();
    showToast(`Data validasi ${entry.volunteer} berhasil disimpan.`);
    document.getElementById('valVolunteerId').value = '';
  });

  document.getElementById('btnExportValidationCsv').addEventListener('click', () => {
    if (!state.validation.length) {
      showToast('Belum ada data validasi untuk diekspor.');
      return;
    }
    const header = 'ID,Waktu,Relawan,Area,KanalA,PSS10,KanalB_mM,Sistolik,Diastolik,Nadi,Kenyamanan\n';
    const rows = state.validation
      .map((v) => `${v.id},${v.timestamp},"${v.volunteer}","${v.site}",${v.kanalA},${v.pss10},${v.kanalB},${v.sys},${v.dia},${v.hr ?? ''},${v.comfort}`)
      .join('\n');
    downloadBlob(header + rows, 'CORTIS-PRESS-validasi-relawan.csv', 'text/csv');
  });

  renderValidationOutputs();
}

function renderValidationOutputs() {
  document.getElementById('scatterPssChart').innerHTML = renderScatterChart(
    state.validation.map((v) => ({ x: v.pss10, y: v.kanalA, label: v.volunteer })),
    { title: 'Korelasi Kanal A (Kortisol) vs Skor PSS-10', xLabel: 'Skor PSS-10 (0–40)', yLabel: 'Indeks Kanal A', accent: '#c82b78' }
  );
  document.getElementById('scatterBpChart').innerHTML = renderScatterChart(
    state.validation.map((v) => ({ x: v.sys, y: v.kanalB, label: v.volunteer })),
    { title: 'Korelasi Kanal B (Na⁺/Cl⁻) vs Tekanan Darah Sistolik', xLabel: 'Sistolik (mmHg)', yLabel: 'Kanal B (mM NaCl)', accent: '#1f78b4' }
  );

  const tbody = document.getElementById('validationTableBody');
  if (!state.validation.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--ink-muted);padding:18px">Belum ada data relawan.</td></tr>`;
    return;
  }
  tbody.innerHTML = state.validation
    .map(
      (v, idx) => `
    <tr>
      <td><strong>${esc(v.volunteer)}</strong><br/><small style="color:var(--ink-soft)">${esc(v.site)}</small></td>
      <td style="font-family:var(--font-mono)">${v.kanalA}</td>
      <td style="font-family:var(--font-mono)">${v.pss10}</td>
      <td style="font-family:var(--font-mono)">${v.kanalB} mM</td>
      <td style="font-family:var(--font-mono)">${v.sys}/${v.dia}</td>
      <td>${v.comfort}/5</td>
      <td><button class="btn btn-sm btn-danger" data-del-val="${idx}">Hapus</button></td>
    </tr>`
    )
    .join('');

  tbody.querySelectorAll('[data-del-val]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.validation.splice(Number(btn.dataset.delVal), 1);
      saveJson(STORAGE_KEYS.validation, state.validation);
      renderValidationOutputs();
    });
  });
}

// ---------- Tab 4: Riwayat ----------
function initHistoryTab() {
  document.getElementById('historyFilter').addEventListener('change', renderHistoryTab);
  document.getElementById('btnClearHistory').addEventListener('click', () => {
    if (!state.history.length) return;
    if (!confirm('Hapus semua riwayat pemindaian tersimpan?')) return;
    state.history = [];
    saveJson(STORAGE_KEYS.history, state.history);
    renderHistoryTab();
    showToast('Riwayat pemindaian dikosongkan.');
  });

  document.getElementById('btnExportHistoryCsv').addEventListener('click', () => {
    if (!state.history.length) {
      showToast('Belum ada riwayat untuk diekspor.');
      return;
    }
    const header = 'ID,Waktu,Menit,KanalA_Indeks,KanalA_Level,KanalA_Hex,KanalB_mM,KanalB_Level,KanalB_Hex,Kategori,DeltaE_Sebelum,DeltaE_Sesudah,Keyakinan\n';
    const rows = state.history
      .map(
        (s) =>
          `${s.id},${s.timestamp},${s.reactionMinute},${s.kanalA.estimatedValue},${s.kanalA.level},${s.kanalA.hex},${s.kanalB.estimatedValue},${s.kanalB.level},${s.kanalB.hex},"${s.riskMatrix.title}",${s.calibration.meanDeltaEBefore},${s.calibration.meanDeltaEAfter},${s.confidence}`
      )
      .join('\n');
    downloadBlob(header + rows, 'CORTIS-PRESS-riwayat-scan.csv', 'text/csv');
  });

  document.getElementById('btnExportHistoryJson').addEventListener('click', () => {
    if (!state.history.length) {
      showToast('Belum ada riwayat untuk diekspor.');
      return;
    }
    downloadBlob(JSON.stringify(state.history, null, 2), 'CORTIS-PRESS-riwayat-scan.json', 'application/json');
  });

  renderHistoryTab();
}

function renderHistoryTab() {
  const filter = document.getElementById('historyFilter').value;
  const items = filter === 'all' ? state.history : state.history.filter((s) => s.riskMatrix.code === filter);

  document.getElementById('historyTrendChart').innerHTML = renderHistoryTrendChart(items);

  const tbody = document.getElementById('historyTableBody');
  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--ink-muted);padding:24px">Belum ada riwayat tersimpan. Lakukan scan di tab <strong>Scan AI</strong> lalu klik <strong>Simpan Riwayat</strong>.</td></tr>`;
    return;
  }

  tbody.innerHTML = items
    .map(
      (s) => `
    <tr>
      <td>${s.thumbnail ? `<img src="${s.thumbnail}" class="history-thumb" alt="Thumbnail patch"/>` : '-'}</td>
      <td style="font-size:0.76rem;white-space:nowrap">${new Date(s.timestamp).toLocaleString('id-ID')}<br/><small style="color:var(--ink-soft)">Menit ke-${s.reactionMinute}</small></td>
      <td style="font-family:var(--font-mono)">
        <span class="swatch" style="width:12px;height:12px;display:inline-block;vertical-align:middle;background:${s.kanalA.hex}"></span>
        ${s.kanalA.estimatedValue} (${s.kanalA.level})
      </td>
      <td style="font-family:var(--font-mono)">
        <span class="swatch" style="width:12px;height:12px;display:inline-block;vertical-align:middle;background:${s.kanalB.hex}"></span>
        ${s.kanalB.estimatedValue} mM (${s.kanalB.level})
      </td>
      <td><span class="level-tag ${s.riskMatrix.tone === 'safe' ? 'safe' : s.riskMatrix.tone === 'danger' ? 'danger' : 'warn'}">${esc(s.riskMatrix.title)}</span></td>
      <td style="font-family:var(--font-mono)">${s.calibration.meanDeltaEBefore} → <strong>${s.calibration.meanDeltaEAfter}</strong></td>
      <td style="font-family:var(--font-mono)">${s.confidence}%</td>
      <td><button class="btn btn-sm btn-danger" data-del-scan="${s.id}">Hapus</button></td>
    </tr>`
    )
    .join('');

  tbody.querySelectorAll('[data-del-scan]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.history = state.history.filter((x) => x.id !== btn.dataset.delScan);
      saveJson(STORAGE_KEYS.history, state.history);
      renderHistoryTab();
    });
  });
}

// ---------- Tab 5: Info PKM ----------
function initInfoTab() {
  const statsHtml = EPIDEMIOLOGY_STATS.map(
    (s) => `
    <div class="stat-tile ${s.tone}">
      <div class="stat-value">${esc(s.value)}</div>
      <div class="stat-label">${esc(s.label)}</div>
      <div class="stat-sub">${esc(s.sub)}</div>
      <div class="stat-src">${esc(s.source)}</div>
    </div>`
  ).join('');
  document.getElementById('epidemiologyGrid').innerHTML = statsHtml;
  const homeStats = document.getElementById('homeStatsGrid');
  if (homeStats) homeStats.innerHTML = statsHtml;

  const renderLayers = () => {
    const stackOrder = [...FIVE_LAYERS].reverse(); // L5 di atas → L1 di bawah (seperti exploded diagram)
    document.getElementById('layerStack').innerHTML = stackOrder
      .map(
        (l) => `
      <button class="layer-plate ${l.id === state.activeLayerId ? 'active' : ''}" data-layer="${l.id}">
        <span><span class="layer-swatch" style="background:${l.color}"></span>${esc(l.name)}</span>
        <span class="badge-id">${l.id}</span>
      </button>`
      )
      .join('');

    const active = FIVE_LAYERS.find((l) => l.id === state.activeLayerId) || FIVE_LAYERS[0];
    document.getElementById('layerDetail').innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
        <h3 style="margin:0;font-size:1.05rem">${active.id}: ${esc(active.name)}</h3>
        <span class="status-pill">${esc(active.spec)}</span>
      </div>
      <p style="margin:0 0 8px;font-size:0.84rem"><strong>Bahan:</strong> ${esc(active.material)}</p>
      <p style="margin:0;font-size:0.84rem;color:var(--ink-muted)"><strong>Fungsi / Modifikasi Saluran Ganda:</strong> ${esc(active.function)}</p>
    `;

    document.querySelectorAll('.layer-plate[data-layer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeLayerId = btn.dataset.layer;
        renderLayers();
      });
    });
  };
  renderLayers();

  document.getElementById('workflowGrid').innerHTML = WORKFLOW_STEPS.map(
    (w) => `
    <div class="step-card">
      <div class="step-num">${w.step}</div>
      <div style="font-weight:700;font-size:0.9rem">${esc(w.title)}</div>
      <div style="font-family:var(--font-mono);font-size:0.7rem;color:var(--primary);margin:2px 0 6px">${esc(w.layers)}</div>
      <div style="font-size:0.79rem;color:var(--ink-muted)">${esc(w.detail)}</div>
    </div>`
  ).join('');

  document.getElementById('matrixTableBody').innerHTML = Object.values(DUAL_RISK_MATRIX)
    .map(
      (m) => `
    <tr>
      <td><strong>${m.kanalA}</strong></td>
      <td><strong>${m.kanalB}</strong></td>
      <td><strong style="color:var(--${m.tone === 'safe' ? 'safe' : m.tone === 'danger' ? 'danger' : 'warn'})">${esc(m.title)}.</strong> ${esc(m.summary)}</td>
    </tr>`
    )
    .join('');

  document.getElementById('comparisonTableBody').innerHTML = COMPARISON_TABLE.map(
    (row) => `
    <tr>
      <td><strong>${esc(row.parameter)}</strong></td>
      <td>${esc(row.lab)}</td>
      <td>${esc(row.tensi)}</td>
      <td>${esc(row.elektrolit)}</td>
      <td class="highlight-col">${esc(row.cortis)}</td>
    </tr>`
  ).join('');

  document.getElementById('referencesList').innerHTML = REFERENCES.map(
    (r) => `<li><strong>${esc(r.cite)}</strong> — ${esc(r.detail)}</li>`
  ).join('');
}

// ---------- Service Worker (Offline PWA) ----------
function registerSW() {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

// ---------- Verifikasi Hybrid: Patch + Detak Jantung (BPM / PPG Jari) ----------
function initHybridModule() {
  const btnPpg = document.getElementById('btnPpgMeasure');
  const btnCheck = document.getElementById('btnRunHybridCheck');
  const bpmInput = document.getElementById('hybridBpmInput');
  const sysInput = document.getElementById('hybridSysInput');
  const actSelect = document.getElementById('hybridActivitySelect');
  const badge = document.getElementById('hybridHrBadge');
  const box = document.getElementById('hybridResultBox');
  const waveWrap = document.getElementById('ppgWaveWrap');
  const waveCanvas = document.getElementById('ppgCanvas');
  const ppgText = document.getElementById('ppgStatusText');

  const evaluateHybrid = () => {
    const bpm = Number(bpmInput.value);
    const sys = Number(sysInput.value) || null;
    const act = actSelect.value;
    const scan = state.latestScan;

    if (!bpm || bpm < 40 || bpm > 200) {
      showToast('Masukkan BPM valid (40–200) atau ukur dengan PPG Jari.');
      return;
    }

    const hrHigh = bpm >= 95;
    const hrLowRest = bpm <= 85;
    badge.textContent = `${bpm} BPM${sys ? ` • ${sys} mmHg` : ''}`;
    badge.className = `status-pill ${hrHigh ? 'baseline' : ''}`;

    if (!scan) {
      box.innerHTML = `<p style="margin:0"><strong>${bpm} BPM tercatat.</strong> Lakukan pemindaian patch terlebih dahulu agar bisa diverifikasi silang dengan kortisol &amp; Na⁺/Cl⁻.</p>`;
      return;
    }

    const aHigh = scan.kanalA.isHighMatrix;
    const bHigh = scan.kanalB.isHighMatrix;
    const notes = [];

    if (hrHigh && !aHigh && (act === 'caffeine' || act === 'exercise')) {
      notes.push(`<strong>Kemungkinan False Positive Smartwatch Terdeteksi:</strong> Detak jantung tinggi (${bpm} BPM), namun kortisol keringat <strong>normal</strong>. Pemicu kemungkinan besar ${act === 'caffeine' ? 'kafein (data SKI 2023: 91,3% konsumsi kafein)' : 'aktivitas fisik'}, bukan burnout kronis. Istirahat 5–10 menit lalu ukur ulang.`);
    } else if (hrHigh && aHigh) {
      notes.push(`<strong>Sinyal Stres Selaras (Biokimia + Fisiologis):</strong> Kortisol keringat (Kanal A) tinggi <em>sekaligus</em> detak jantung meningkat (${bpm} BPM) — mendukung indikasi aktivasi aksis HPA / stres akut.`);
    } else if (hrLowRest && aHigh) {
      notes.push(`<strong>Stres Kronis Tersembunyi:</strong> Detak nadi saat ini tenang (${bpm} BPM), tetapi Kanal A (kortisol) tinggi. Pantau dengan kuesioner <strong>PSS-10</strong> di tab Validasi.`);
    } else {
      notes.push(`<strong>Kondisi Nadi &amp; Kortisol Stabil:</strong> Detak jantung (${bpm} BPM) dan Kanal A berada dalam rentang normal.`);
    }

    if (sys !== null) {
      if (bHigh && sys >= 130) {
        notes.push(`<strong>Konfirmasi Risiko Hipertensi:</strong> Kanal B (Na⁺/Cl⁻ &amp; pH) tinggi selaras dengan sistolik <strong>${sys} mmHg</strong>. Kurangi garam &amp; pertimbangkan pemeriksaan klinis.`);
      } else if (bHigh && sys < 125) {
        notes.push(`<strong>Peringatan Dini Natrium:</strong> Tensi masih baik (${sys} mmHg), namun beban Na⁺/Cl⁻ di keringat tinggi — perhatikan hidrasi &amp; batasi makanan asin.`);
      } else if (!bHigh && sys >= 135) {
        notes.push(`<strong>Perlu Pemantauan Tensi:</strong> Kanal B normal, tetapi sistolik <strong>${sys} mmHg</strong> cukup tinggi — ulangi pengukuran tensimeter setelah istirahat.`);
      }
    }

    box.innerHTML = `<p style="margin:0">${notes.join('<br/><br/>')}</p><p style="margin:8px 0 0;font-size:0.72rem;color:var(--ink-soft)"><em>Catatan: Verifikasi hybrid ini bersifat skrining pendamping non-klinis, bukan diagnosis medis tunggal.</em></p>`;
  };

  btnCheck.addEventListener('click', evaluateHybrid);

  // Pengukuran PPG Jari Sederhana via Kamera Belakang + Senter (10 detik)
  btnPpg.addEventListener('click', async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Browser tidak mendukung kamera PPG. Masukkan BPM dari smartwatch.');
      return;
    }
    let stream;
    try {
      waveWrap.style.display = 'block';
      ppgText.textContent = 'Mengaktifkan kamera PPG... tempelkan jari di lensa & senter selama 10 detik.';
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 160 }, height: { ideal: 120 } },
        audio: false
      });
      const track = stream.getVideoTracks()[0];
      const caps = track?.getCapabilities?.();
      if (caps?.torch) {
        await track.applyConstraints({ advanced: [{ torch: true }] }).catch(() => {});
      }

      const video = document.createElement('video');
      video.srcObject = stream;
      video.playsInline = true;
      video.muted = true;
      await video.play();

      const tmp = document.createElement('canvas');
      tmp.width = 40;
      tmp.height = 30;
      const tctx = tmp.getContext('2d', { willReadFrequently: true });
      const wctx = waveCanvas.getContext('2d');

      const signal = [];
      const times = [];
      const start = performance.now();
      const durationMs = 10000;

      await new Promise((resolve) => {
        const step = () => {
          const now = performance.now();
          const elapsed = now - start;
          tctx.drawImage(video, 0, 0, 40, 30);
          const data = tctx.getImageData(0, 0, 40, 30).data;
          let rSum = 0;
          for (let i = 0; i < data.length; i += 4) rSum += data[i];
          const rMean = rSum / (data.length / 4);
          signal.push(rMean);
          times.push(elapsed / 1000);

          // Gambar gelombang PPG real-time
          wctx.fillStyle = '#0f1720';
          wctx.fillRect(0, 0, waveCanvas.width, waveCanvas.height);
          const recent = signal.slice(-120);
          if (recent.length > 2) {
            const min = Math.min(...recent);
            const max = Math.max(...recent);
            const span = Math.max(0.5, max - min);
            wctx.strokeStyle = '#ff5c8a';
            wctx.lineWidth = 2;
            wctx.beginPath();
            recent.forEach((v, idx) => {
              const x = (idx / (recent.length - 1)) * waveCanvas.width;
              const y = waveCanvas.height - 10 - ((v - min) / span) * (waveCanvas.height - 20);
              if (idx === 0) wctx.moveTo(x, y);
              else wctx.lineTo(x, y);
            });
            wctx.stroke();
          }

          ppgText.textContent = `Mengukur PPG... ${Math.min(10, Math.floor(elapsed / 1000) + 1)}/10 dtk (tahan jari diam)`;
          if (elapsed < durationMs) requestAnimationFrame(step);
          else resolve();
        };
        requestAnimationFrame(step);
      });

      // Deteksi puncak sederhana (buang 2 detik awal untuk stabilisasi)
      const smooth = signal.map((_, i, arr) => {
        const a = Math.max(0, i - 2), b = Math.min(arr.length - 1, i + 2);
        let s = 0;
        for (let k = a; k <= b; k++) s += arr[k];
        return s / (b - a + 1);
      });
      const peaks = [];
      let lastPeakT = -1;
      for (let i = 2; i < smooth.length - 2; i++) {
        if (times[i] < 1.8) continue;
        if (smooth[i] > smooth[i - 1] && smooth[i] > smooth[i + 1] && times[i] - lastPeakT >= 0.42) {
          peaks.push(times[i]);
          lastPeakT = times[i];
        }
      }

      if (peaks.length >= 4) {
        const intervals = [];
        for (let i = 1; i < peaks.length; i++) intervals.push(peaks[i] - peaks[i - 1]);
        const avgSec = intervals.reduce((a, b) => a + b, 0) / intervals.length;
        const estBpm = Math.round(Math.max(45, Math.min(185, 60 / avgSec)));
        bpmInput.value = String(estBpm);
        ppgText.textContent = `Estimasi PPG selesai: ~${estBpm} BPM (pendamping non-klinis).`;
        evaluateHybrid();
      } else {
        ppgText.textContent = 'Sinyal PPG belum terbaca jelas (pastikan jari menutup lensa & senter penuh). Silakan input BPM manual dari smartwatch.';
      }
    } catch (err) {
      ppgText.textContent = `Kamera PPG tidak tersedia: ${err.message}. Silakan input BPM manual.`;
    } finally {
      if (stream) stream.getTracks().forEach((t) => t.stop());
    }
  });
}

// ---------- Boot ----------
document.addEventListener('DOMContentLoaded', () => {
  initTabs();
  initScanner();
  initHybridModule();
  initAiChat();
  initLabTab();
  initValidationTab();
  initHistoryTab();
  initInfoTab();
  registerSW();
});
