/**
 * Zero-dependency SVG Charts untuk CORTIS-PRESS:
 * 1. Kurva Kalibrasi Warna ISO 3160-2 (ΔE00 vs Konsentrasi + regresi linear)
 * 2. Scatter Korelasi Validasi (Kanal A vs PSS-10 & Kanal B vs Tekanan Darah Sistolik)
 * 3. Grafik Tren Riwayat Pemindaian (Dual-Channel)
 */

import { computeLinearRegression } from './color-ai.js';

function esc(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

export function renderCalibrationChart(series, { title, xLabel, yLabel = 'ΔE₀₀ dari Baseline', accent = '#0d6b66', activeValue = null }) {
  const W = 460;
  const H = 220;
  const pad = { top: 28, right: 20, bottom: 42, left: 48 };
  const iw = W - pad.left - pad.right;
  const ih = H - pad.top - pad.bottom;

  if (!series || series.length < 2) {
    return `<div class="chart-empty">Minimal 2 titik kalibrasi diperlukan.</div>`;
  }

  const xs = series.map((d) => d.x);
  const ys = series.map((d) => d.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs) === minX ? minX + 1 : Math.max(...xs);
  const maxY = Math.max(10, ...ys) * 1.12;

  const sx = (x) => pad.left + ((x - minX) / (maxX - minX)) * iw;
  const sy = (y) => pad.top + ih - (y / maxY) * ih;

  const reg = computeLinearRegression(series);
  const regY1 = reg.slope * minX + reg.intercept;
  const regY2 = reg.slope * maxX + reg.intercept;

  const polyline = series.map((d) => `${sx(d.x).toFixed(1)},${sy(d.y).toFixed(1)}`).join(' ');
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * maxY);

  const activeLine =
    activeValue !== null && Number.isFinite(activeValue)
      ? `<line x1="${sx(Math.min(maxX, Math.max(minX, activeValue))).toFixed(1)}" y1="${pad.top}" x2="${sx(Math.min(maxX, Math.max(minX, activeValue))).toFixed(1)}" y2="${pad.top + ih}" stroke="#c42b4f" stroke-width="1.5" stroke-dasharray="4 3" />
         <text x="${sx(Math.min(maxX, Math.max(minX, activeValue))).toFixed(1)}" y="${pad.top - 6}" text-anchor="middle" fill="#c42b4f" font-size="10" font-weight="700">Scan: ${activeValue}</text>`
      : '';

  return `
    <div class="svg-chart-wrap">
      <div class="chart-head">
        <span class="chart-title">${esc(title)}</span>
        <span class="chart-metric">R² = <strong>${reg.r2.toFixed(3)}</strong> • y = ${reg.slope.toFixed(2)}x ${reg.intercept >= 0 ? '+' : '−'} ${Math.abs(reg.intercept).toFixed(1)}</span>
      </div>
      <svg viewBox="0 0 ${W} ${H}" class="svg-chart" role="img" aria-label="${esc(title)}">
        ${yTicks
          .map(
            (v) => `
          <line x1="${pad.left}" y1="${sy(v).toFixed(1)}" x2="${W - pad.right}" y2="${sy(v).toFixed(1)}" stroke="#e3eae8" stroke-width="1"/>
          <text x="${pad.left - 8}" y="${(sy(v) + 3.5).toFixed(1)}" text-anchor="end" fill="#5e706e" font-size="10">${v.toFixed(0)}</text>`
          )
          .join('')}
        ${series
          .map(
            (d) => `
          <text x="${sx(d.x).toFixed(1)}" y="${H - pad.bottom + 15}" text-anchor="middle" fill="#5e706e" font-size="10">${d.x}</text>`
          )
          .join('')}
        <text x="${pad.left + iw / 2}" y="${H - 8}" text-anchor="middle" fill="#354745" font-size="11" font-weight="600">${esc(xLabel)}</text>
        <text x="14" y="${pad.top + ih / 2}" text-anchor="middle" fill="#354745" font-size="11" font-weight="600" transform="rotate(-90 14 ${pad.top + ih / 2})">${esc(yLabel)}</text>
        <line x1="${pad.left}" y1="${sy(regY1).toFixed(1)}" x2="${W - pad.right}" y2="${sy(regY2).toFixed(1)}" stroke="${accent}" stroke-width="1.3" stroke-dasharray="5 4" opacity="0.55"/>
        <polyline fill="none" stroke="${accent}" stroke-width="2.2" points="${polyline}"/>
        ${activeLine}
        ${series
          .map(
            (d) => `
          <g>
            <circle cx="${sx(d.x).toFixed(1)}" cy="${sy(d.y).toFixed(1)}" r="7" fill="${d.hex}" stroke="#ffffff" stroke-width="2"/>
            <title>${esc(d.label)}: ΔE₀₀ = ${d.y} (${d.hex})</title>
          </g>`
          )
          .join('')}
      </svg>
    </div>
  `;
}

export function renderScatterChart(points, { title, xLabel, yLabel, accent = '#c82b78' }) {
  const W = 420;
  const H = 220;
  const pad = { top: 26, right: 20, bottom: 42, left: 48 };
  const iw = W - pad.left - pad.right;
  const ih = H - pad.top - pad.bottom;

  if (!points || points.length === 0) {
    return `<div class="chart-empty">Belum ada data validasi relawan. Tambahkan entri di atas untuk melihat grafik korelasi.</div>`;
  }

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(0, ...xs);
  const maxX = Math.max(10, ...xs) * 1.1;
  const minY = Math.min(0, ...ys);
  const maxY = Math.max(10, ...ys) * 1.1;

  const sx = (x) => pad.left + ((x - minX) / (maxX - minX || 1)) * iw;
  const sy = (y) => pad.top + ih - ((y - minY) / (maxY - minY || 1)) * ih;

  const reg = points.length >= 2 ? computeLinearRegression(points) : null;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + t * (maxY - minY));
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minX + t * (maxX - minX));

  return `
    <div class="svg-chart-wrap">
      <div class="chart-head">
        <span class="chart-title">${esc(title)}</span>
        <span class="chart-metric">${reg ? `r = <strong>${reg.pearsonR.toFixed(2)}</strong> • R² = ${reg.r2.toFixed(2)}` : 'n = 1 (butuh ≥ 2 data)'}</span>
      </div>
      <svg viewBox="0 0 ${W} ${H}" class="svg-chart" role="img" aria-label="${esc(title)}">
        ${yTicks
          .map(
            (v) => `
          <line x1="${pad.left}" y1="${sy(v).toFixed(1)}" x2="${W - pad.right}" y2="${sy(v).toFixed(1)}" stroke="#e3eae8" stroke-width="1"/>
          <text x="${pad.left - 8}" y="${(sy(v) + 3.5).toFixed(1)}" text-anchor="end" fill="#5e706e" font-size="10">${v.toFixed(0)}</text>`
          )
          .join('')}
        ${xTicks
          .map(
            (v) => `
          <text x="${sx(v).toFixed(1)}" y="${H - pad.bottom + 15}" text-anchor="middle" fill="#5e706e" font-size="10">${v.toFixed(0)}</text>`
          )
          .join('')}
        <text x="${pad.left + iw / 2}" y="${H - 8}" text-anchor="middle" fill="#354745" font-size="11" font-weight="600">${esc(xLabel)}</text>
        <text x="14" y="${pad.top + ih / 2}" text-anchor="middle" fill="#354745" font-size="11" font-weight="600" transform="rotate(-90 14 ${pad.top + ih / 2})">${esc(yLabel)}</text>
        ${
          reg
            ? `<line x1="${pad.left}" y1="${sy(reg.slope * minX + reg.intercept).toFixed(1)}" x2="${W - pad.right}" y2="${sy(reg.slope * maxX + reg.intercept).toFixed(1)}" stroke="${accent}" stroke-width="1.6" stroke-dasharray="5 3" opacity="0.7"/>`
            : ''
        }
        ${points
          .map(
            (p) => `
          <g>
            <circle cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="5.5" fill="${accent}" stroke="#fff" stroke-width="1.8" opacity="0.9"/>
            <title>${esc(p.label || '')} (x=${p.x}, y=${p.y})</title>
          </g>`
          )
          .join('')}
      </svg>
    </div>
  `;
}

export function renderHistoryTrendChart(scans) {
  const ordered = [...scans].reverse().slice(-12);
  if (ordered.length < 2) {
    return `<div class="chart-empty">Lakukan minimal 2 pemindaian untuk menampilkan grafik tren Kanal A & Kanal B.</div>`;
  }

  const W = 680;
  const H = 210;
  const pad = { top: 26, right: 24, bottom: 38, left: 44 };
  const iw = W - pad.left - pad.right;
  const ih = H - pad.top - pad.bottom;

  const maxY = 125;
  const sx = (i) => pad.left + (i / (ordered.length - 1)) * iw;
  const sy = (v) => pad.top + ih - (Math.min(maxY, Math.max(0, v)) / maxY) * ih;

  const lineA = ordered.map((s, i) => `${sx(i).toFixed(1)},${sy(s.kanalA.estimatedValue).toFixed(1)}`).join(' ');
  const lineB = ordered.map((s, i) => `${sx(i).toFixed(1)},${sy(s.kanalB.estimatedValue).toFixed(1)}`).join(' ');
  const yTicks = [0, 30, 60, 90, 120];

  return `
    <div class="svg-chart-wrap">
      <div class="chart-head">
        <span class="chart-title">Tren Pemindaian Terakhir (${ordered.length} Scan)</span>
        <span class="chart-legend">
          <i style="background:#c82b78"></i> Kanal A (Kortisol)
          <i style="background:#1f78b4;margin-left:10px"></i> Kanal B (NaCl mM)
        </span>
      </div>
      <svg viewBox="0 0 ${W} ${H}" class="svg-chart" role="img" aria-label="Tren Pemindaian Kanal A dan B">
        ${yTicks
          .map(
            (v) => `
          <line x1="${pad.left}" y1="${sy(v).toFixed(1)}" x2="${W - pad.right}" y2="${sy(v).toFixed(1)}" stroke="#e3eae8" stroke-width="1"/>
          <text x="${pad.left - 8}" y="${(sy(v) + 3.5).toFixed(1)}" text-anchor="end" fill="#5e706e" font-size="10">${v}</text>`
          )
          .join('')}
        <polyline fill="none" stroke="#c82b78" stroke-width="2.4" points="${lineA}"/>
        <polyline fill="none" stroke="#1f78b4" stroke-width="2.4" points="${lineB}"/>
        ${ordered
          .map((s, i) => {
            const d = new Date(s.timestamp);
            const lbl = `${d.getDate()}/${d.getMonth() + 1}`;
            return `
              <circle cx="${sx(i).toFixed(1)}" cy="${sy(s.kanalA.estimatedValue).toFixed(1)}" r="4.5" fill="#c82b78" stroke="#fff" stroke-width="1.5"/>
              <circle cx="${sx(i).toFixed(1)}" cy="${sy(s.kanalB.estimatedValue).toFixed(1)}" r="4.5" fill="#1f78b4" stroke="#fff" stroke-width="1.5"/>
              <text x="${sx(i).toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="#5e706e" font-size="10">${lbl}</text>`;
          })
          .join('')}
      </svg>
    </div>
  `;
}
