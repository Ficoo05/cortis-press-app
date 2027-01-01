/**
 * CORTIS-PRESS Colorimetry AI & Digital Image Colorimetry (DIC) Engine
 *
 * Fitur ilmiah:
 * 1. Konversi ruang warna presisi: sRGB <-> Linear RGB <-> CIE XYZ (D65) <-> CIELAB (L*a*b*) & HSV
 * 2. Metrik perbedaan warna perseptual CIEDE2000 (ΔE00) sesuai Sharma et al. (2005)
 * 3. Sampling ROI robust (trimmed-mean buang 15% silau/bayangan + deteksi glare & homogenitas)
 * 4. Koreksi warna CCM Affine 3x4 (ridge-regularized least squares di ruang Linear RGB) + fallback Von Kries White Balance
 * 5. Pemetaan warna Kanal A (Kortisol BT-TMAH) & Kanal B (Na+/Cl- & pH) melalui proyeksi kurva piecewise di CIELAB
 * 6. Deteksi bias pencahayaan (LED hangat, fluoresen, dingin, redup, silau film poliuretan L5)
 * 7. Regresi kalibrasi laboratorium (R², slope, intercept) untuk data ISO 3160-2
 * 8. Asisten AI lokal yang akurat dan berbasis fakta ilmiah PKM-KC
 */

import { DUAL_RISK_MATRIX, REFERENCE_CARD_PATCHES, PKM_META, EPIDEMIOLOGY_STATS } from './pkm-data.js';

// ---------- Util Dasar ----------
export const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const clampByte = (v) => Math.round(clamp(v, 0, 255));

export function rgbToHex([r, g, b]) {
  return (
    '#' +
    [r, g, b]
      .map((x) => clampByte(x).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

// ---------- sRGB <-> Linear RGB (IEC 61966-2-1) ----------
export function srgbToLinear(c255) {
  const c = clamp(c255 / 255);
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(lin) {
  const c = clamp(lin);
  const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return clampByte(s * 255);
}

export function rgbToLinear(rgb) {
  return [srgbToLinear(rgb[0]), srgbToLinear(rgb[1]), srgbToLinear(rgb[2])];
}

export function linearToRgb(lin) {
  return [linearToSrgb(lin[0]), linearToSrgb(lin[1]), linearToSrgb(lin[2])];
}

// ---------- RGB <-> HSV ----------
export function rgbToHsv([r255, g255, b255]) {
  const r = clamp(r255 / 255);
  const g = clamp(g255 / 255);
  const b = clamp(b255 / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return {
    h: +h.toFixed(1),
    s: +s.toFixed(1),
    v: +v.toFixed(1)
  };
}

// ---------- sRGB -> XYZ (D65) -> CIELAB (L*a*b*) ----------
export function rgbToXyz(rgb) {
  const [r, g, b] = rgbToLinear(rgb);
  const x = r * 0.4124564 + g * 0.3575761 + b * 0.1804375;
  const y = r * 0.2126729 + g * 0.7151522 + b * 0.0721750;
  const z = r * 0.0193339 + g * 0.1191920 + b * 0.9503041;
  return [x, y, z];
}

export function rgbToLab(rgb) {
  const [x, y, z] = rgbToXyz(rgb);
  const xn = 0.95047;
  const yn = 1.00000;
  const zn = 1.08883;

  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x / xn);
  const fy = f(y / yn);
  const fz = f(z / zn);

  return {
    L: +(116 * fy - 16).toFixed(2),
    a: +(500 * (fx - fy)).toFixed(2),
    b: +(200 * (fy - fz)).toFixed(2)
  };
}

// ---------- CIEDE2000 (ΔE00) ----------
export function deltaE2000(lab1, lab2) {
  const L1 = lab1.L, a1 = lab1.a, b1 = lab1.b;
  const L2 = lab2.L, a2 = lab2.a, b2 = lab2.b;
  const rad = Math.PI / 180;
  const deg = 180 / Math.PI;

  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cbar = (C1 + C2) / 2;
  const Cbar7 = Math.pow(Cbar, 7);
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + Math.pow(25, 7))));

  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);

  const hp = (a, b) => {
    if (a === 0 && b === 0) return 0;
    const h = Math.atan2(b, a) * deg;
    return h >= 0 ? h : h + 360;
  };
  const h1p = hp(a1p, b1);
  const h2p = hp(a2p, b2);

  const dLp = L2 - L1;
  const dCp = C2p - C1p;

  let dhp = 0;
  if (C1p * C2p !== 0) {
    if (Math.abs(h2p - h1p) <= 180) dhp = h2p - h1p;
    else if (h2p - h1p > 180) dhp = h2p - h1p - 360;
    else dhp = h2p - h1p + 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * rad);

  const Lbarp = (L1 + L2) / 2;
  const Cbarp = (C1p + C2p) / 2;
  let Hbarp = h1p + h2p;
  if (C1p * C2p === 0) {
    Hbarp = h1p + h2p;
  } else if (Math.abs(h1p - h2p) <= 180) {
    Hbarp = (h1p + h2p) / 2;
  } else if (h1p + h2p < 360) {
    Hbarp = (h1p + h2p + 360) / 2;
  } else {
    Hbarp = (h1p + h2p - 360) / 2;
  }

  const T =
    1 -
    0.17 * Math.cos((Hbarp - 30) * rad) +
    0.24 * Math.cos((2 * Hbarp) * rad) +
    0.32 * Math.cos((3 * Hbarp + 6) * rad) -
    0.20 * Math.cos((4 * Hbarp - 63) * rad);

  const dTheta = 30 * Math.exp(-Math.pow((Hbarp - 275) / 25, 2));
  const Cbarp7 = Math.pow(Cbarp, 7);
  const Rc = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + Math.pow(25, 7)));
  const Sl = 1 + (0.015 * Math.pow(Lbarp - 50, 2)) / Math.sqrt(20 + Math.pow(Lbarp - 50, 2));
  const Sc = 1 + 0.045 * Cbarp;
  const Sh = 1 + 0.015 * Cbarp * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;

  const tL = dLp / Sl;
  const tC = dCp / Sc;
  const tH = dHp / Sh;

  return Math.sqrt(tL * tL + tC * tC + tH * tH + Rt * tC * tH);
}

// ---------- Robust ROI Sampling (Trimmed Mean + Glare Check) ----------
/**
 * Mengambil sampel piksel pada area lingkaran atau kotak dari ImageData.
 * Membuang 15% piksel tergelap dan 15% piksel paling terang (trimmed mean)
 * agar tahan terhadap silau pantulan film poliuretan L5 dan bayangan tepi.
 */
export function sampleROI(imageData, cx, cy, rx, ry, shape = 'circle') {
  const { width, height, data } = imageData;
  const minX = Math.max(0, Math.floor(cx - rx));
  const maxX = Math.min(width - 1, Math.ceil(cx + rx));
  const minY = Math.max(0, Math.floor(cy - ry));
  const maxY = Math.min(height - 1, Math.ceil(cy + ry));

  const pixels = [];
  let glareCount = 0;
  let darkCount = 0;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (shape === 'circle') {
        const dx = (x - cx) / (rx || 1);
        const dy = (y - cy) / (ry || 1);
        if (dx * dx + dy * dy > 1) continue;
      }
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (r > 246 && g > 246 && b > 246) glareCount++;
      if (lum < 12) darkCount++;
      pixels.push({ r, g, b, lum });
    }
  }

  if (pixels.length === 0) {
    return {
      rgb: [128, 128, 128],
      std: 0,
      glarePct: 0,
      darkPct: 0,
      count: 0,
      homogeneity: 0
    };
  }

  // Sort by luminance for trimmed mean (discard bottom 15% & top 15%) AND compute true channel medians
  pixels.sort((p1, p2) => p1.lum - p2.lum);
  const trim = Math.floor(pixels.length * 0.15);
  const kept = pixels.length > 10 ? pixels.slice(trim, pixels.length - trim) : pixels;

  const med = (arr) => {
    const s = [...arr].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  const mr = med(kept.map((p) => p.r));
  const mg = med(kept.map((p) => p.g));
  const mb = med(kept.map((p) => p.b));

  let varSum = 0;
  for (const p of kept) {
    const dr = p.r - mr;
    const dg = p.g - mg;
    const db = p.b - mb;
    varSum += dr * dr + dg * dg + db * db;
  }
  const std = Math.sqrt(varSum / kept.length / 3);
  const glarePct = (glareCount / pixels.length) * 100;
  const darkPct = (darkCount / pixels.length) * 100;
  const homogeneity = clamp(100 - std * 2.2, 0, 100);

  return {
    rgb: [clampByte(mr), clampByte(mg), clampByte(mb)],
    rgbFloat: [mr, mg, mb],
    std: +std.toFixed(1),
    glarePct: +glarePct.toFixed(1),
    darkPct: +darkPct.toFixed(1),
    count: pixels.length,
    homogeneity: +homogeneity.toFixed(1)
  };
}

// ---------- Linear Algebra Solver (4x4 Gaussian Elimination) ----------
function solveLinearSystem(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let i = 0; i < n; i++) {
    let pivotRow = i;
    for (let r = i + 1; r < n; r++) {
      if (Math.abs(M[r][i]) > Math.abs(M[pivotRow][i])) pivotRow = r;
    }
    if (Math.abs(M[pivotRow][i]) < 1e-10) return null;
    [M[i], M[pivotRow]] = [M[pivotRow], M[i]];

    const div = M[i][i];
    for (let c = i; c <= n; c++) M[i][c] /= div;

    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const factor = M[r][i];
      for (let c = i; c <= n; c++) M[r][c] -= factor * M[i][c];
    }
  }
  return M.map((row) => row[n]);
}

/**
 * Menghitung matriks koreksi warna Affine 3×4 di ruang Linear RGB:
 * target_c ≈ w0*r + w1*g + w2*b + w3
 * Menggunakan ridge regularization ke prior matriks identitas (atau gain white balance)
 * sehingga stabil bahkan pada pencahayaan ekstrem/derau tinggi.
 */
export function computeColorCalibration(measuredPatches, mode = 'ccm', { lowLightBoost = true } = {}) {
  const targetPatches = REFERENCE_CARD_PATCHES;
  const paired = targetPatches
    .map((tp) => {
      const mp = measuredPatches.find((m) => m.id === tp.id);
      if (!mp) return null;
      return {
        id: tp.id,
        name: tp.name,
        targetRgb: tp.rgb,
        targetLin: rgbToLinear(tp.rgb),
        measuredRgb: mp.rgb,
        measuredLin: rgbToLinear(mp.rgb),
        glarePct: mp.glarePct || 0,
        std: mp.std || 0
      };
    })
    .filter(Boolean);

  // Fallback white-balance gain from white patch (W)
  const wPatch = paired.find((p) => p.id === 'W') || paired[0];
  const rawWhiteLum = 0.2126 * wPatch.measuredRgb[0] + 0.7152 * wPatch.measuredRgb[1] + 0.0722 * wPatch.measuredRgb[2];

  // Adaptive Low-Light Exposure Rescue (memperkuat sinyal gelap tanpa merusak rasio kromatisitas)
  let exposureGain = 1.0;
  if (lowLightBoost && rawWhiteLum < 168 && rawWhiteLum > 22) {
    const avgLin = (wPatch.measuredLin[0] + wPatch.measuredLin[1] + wPatch.measuredLin[2]) / 3;
    const tgtLin = (wPatch.targetLin[0] + wPatch.targetLin[1] + wPatch.targetLin[2]) / 3;
    exposureGain = clamp(tgtLin / Math.max(0.05, avgLin), 1.0, 3.6);
  }

  const boostedLin = (lin) => lin.map((v) => clamp(v * exposureGain, 0, 1));
  const wLinBoosted = boostedLin(wPatch.measuredLin);
  const wbGain = [0, 1, 2].map((c) => {
    const denom = Math.max(0.06, wLinBoosted[c]);
    return clamp(wPatch.targetLin[c] / denom, 0.45, 3.2);
  });

  // Identity + WB fallback matrix (3 rows of [wr, wg, wb, bias])
  let matrix = [
    [wbGain[0] * exposureGain, 0, 0, 0],
    [0, wbGain[1] * exposureGain, 0, 0],
    [0, 0, wbGain[2] * exposureGain, 0]
  ];

  let activeMode = 'white-balance';
  if (mode === 'ccm' && paired.length >= 4) {
    const lambda = 0.005; // Gentle ridge penalty to prevent overfit
    const X = paired.map((p) => {
      const bl = boostedLin(p.measuredLin);
      return [bl[0], bl[1], bl[2], 1];
    });
    const XtX = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        let s = 0;
        for (let k = 0; k < X.length; k++) s += X[k][i] * X[k][j];
        XtX[i][j] = s;
      }
      XtX[i][i] += lambda;
    }

    const solvedRows = [];
    let ok = true;
    for (let c = 0; c < 3; c++) {
      const prior = [c === 0 ? wbGain[0] : 0, c === 1 ? wbGain[1] : 0, c === 2 ? wbGain[2] : 0, 0];
      const Xty = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) {
        let s = 0;
        for (let k = 0; k < X.length; k++) s += X[k][i] * paired[k].targetLin[c];
        Xty[i] = s + lambda * prior[i];
      }
      const w = solveLinearSystem(XtX, Xty);
      if (!w || w.some((v) => !Number.isFinite(v) || Math.abs(v) > 4.5)) {
        ok = false;
        break;
      }
      solvedRows.push(w);
    }

    if (ok) {
      matrix = solvedRows.map((row) => [
        row[0] * exposureGain,
        row[1] * exposureGain,
        row[2] * exposureGain,
        row[3]
      ]);
      activeMode = 'ccm-3x4';
    }
  } else if (mode === 'none') {
    matrix = [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0]
    ];
    activeMode = 'raw';
    exposureGain = 1.0;
  }

  const applyColor = (rgb) => {
    const lin = rgbToLinear(rgb);
    const outLin = matrix.map(
      (row) => row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2] + row[3]
    );
    return linearToRgb(outLin);
  };

  // Hitung akurasi ΔE00 sebelum vs sesudah kalibrasi pada 6 patch kartu warna
  let beforeSum = 0;
  let afterSum = 0;
  let maxAfter = 0;
  const patchResults = paired.map((p) => {
    const correctedRgb = applyColor(p.measuredRgb);
    const targetLab = rgbToLab(p.targetRgb);
    const dEBefore = deltaE2000(rgbToLab(p.measuredRgb), targetLab);
    const dEAfter = deltaE2000(rgbToLab(correctedRgb), targetLab);
    beforeSum += dEBefore;
    afterSum += dEAfter;
    if (dEAfter > maxAfter) maxAfter = dEAfter;
    return {
      ...p,
      correctedRgb,
      dEBefore: +dEBefore.toFixed(2),
      dEAfter: +dEAfter.toFixed(2)
    };
  });

  const meanDeltaEBefore = +(beforeSum / (paired.length || 1)).toFixed(2);
  const meanDeltaEAfter = +(afterSum / (paired.length || 1)).toFixed(2);
  const improvementPct =
    meanDeltaEBefore > 0.1
      ? Math.max(0, Math.round(((meanDeltaEBefore - meanDeltaEAfter) / meanDeltaEBefore) * 100))
      : 0;

  // Diagnosis bias pencahayaan berdasarkan rasio patch putih (W) & abu-abu (G)
  const lighting = diagnoseLighting(wPatch, meanDeltaEBefore, meanDeltaEAfter, paired);

  return {
    mode: activeMode,
    matrix,
    exposureGain: +exposureGain.toFixed(2),
    wbGain: wbGain.map((v) => +v.toFixed(2)),
    meanDeltaEBefore,
    meanDeltaEAfter,
    maxDeltaEAfter: +maxAfter.toFixed(2),
    improvementPct,
    patchResults,
    lighting,
    applyColor
  };
}

function diagnoseLighting(wPatch, dEBefore, dEAfter, allPatches) {
  const [r, g, b] = wPatch.measuredRgb;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const flags = [];
  let label = 'Pencahayaan Netral (Optimal)';
  let severity = 'good';

  const rbRatio = r / Math.max(1, b);
  const grRatio = g / Math.max(1, r);

  if (rbRatio > 1.18) {
    flags.push('Bias hangat/kuning (LED hangat / lampu tungsten)');
    label = 'Bias Hangat / LED Kuning';
    severity = 'info';
  } else if (rbRatio < 0.84) {
    flags.push('Bias dingin/biru (bayangan teduh / langit biru)');
    label = 'Bias Dingin / Kebiruan';
    severity = 'info';
  }

  if (grRatio > 1.14 && g / Math.max(1, b) > 1.07) {
    flags.push('Bias kehijauan (lampu fluoresen / neon)');
    label = 'Bias Fluoresen / Kehijauan';
    severity = 'info';
  }

  if (lum < 145) {
    flags.push('Intensitas cahaya rendah (redup) — tingkatkan pencahayaan merata');
    if (lum < 105) {
      label = 'Terlalu Gelap / Redup';
      severity = 'warn';
    }
  } else if (lum > 250 || wPatch.glarePct > 20) {
    flags.push('Overexposure / silau putih pada kartu referensi — miringkan sudut kamera 10–15°');
    label = 'Terlalu Terang / Silau';
    severity = 'warn';
  }

  const maxGlare = Math.max(...allPatches.map((p) => p.glarePct || 0), 0);
  if (maxGlare > 15 && !flags.some((f) => f.includes('Overexposure'))) {
    flags.push(`Terdeteksi pantulan kilap (${maxGlare.toFixed(0)}%) pada salah satu kotak kartu warna.`);
  }

  if (dEAfter > 6.5) {
    severity = 'warn';
    flags.push(`Residu error kalibrasi cukup tinggi (ΔE₀₀ = ${dEAfter}). Pastikan posisi kotak ROI tepat di tengah kartu warna.`);
  } else if (dEBefore > 6 && dEAfter <= 3.5) {
    flags.push('Kompensasi warna AI berhasil menekan bias pencahayaan ke rentang akurat (ΔE₀₀ ≤ 3,5).');
  }

  return {
    label,
    severity,
    whiteLum: Math.round(lum),
    rbRatio: +rbRatio.toFixed(2),
    flags
  };
}

// ---------- Piecewise-Linear Projection onto CIELAB Calibration Curve ----------
/**
 * Memproyeksikan warna CIELAB hasil kalibrasi ke lintasan kurva standar.
 * Jauh lebih akurat dibanding regresi linear tunggal karena perubahan warna kimia
 * (seperti biru → kuning → merah bata → ungu pada Kanal B) melengkung di ruang warna!
 */
export function evaluateChannel(calibratedRgb, channelCurve, channelKey) {
  const lab = rgbToLab(calibratedRgb);
  const hsv = rgbToHsv(calibratedRgb);
  const points = [...channelCurve.points]
    .sort((a, b) => a.conc - b.conc)
    .map((pt) => ({ ...pt, lab: rgbToLab(pt.rgb) }));

  // Nearest discrete calibration point
  let nearest = points[0];
  let nearestDE = Infinity;
  for (const pt of points) {
    const d = deltaE2000(lab, pt.lab);
    if (d < nearestDE) {
      nearestDE = d;
      nearest = pt;
    }
  }

  // Orthogonal projection along each line segment in CIELAB
  let bestConc = nearest.conc;
  let bestDE = nearestDE;
  let bestProjLab = nearest.lab;
  let bestSegment = [nearest, nearest];

  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const vx = p2.lab.L - p1.lab.L;
    const vy = p2.lab.a - p1.lab.a;
    const vz = p2.lab.b - p1.lab.b;
    const lenSq = vx * vx + vy * vy + vz * vz;
    if (lenSq < 1e-6) continue;

    const wx = lab.L - p1.lab.L;
    const wy = lab.a - p1.lab.a;
    const wz = lab.b - p1.lab.b;
    const t = clamp((wx * vx + wy * vy + wz * vz) / lenSq, 0, 1);

    const proj = {
      L: p1.lab.L + t * vx,
      a: p1.lab.a + t * vy,
      b: p1.lab.b + t * vz
    };
    const d = deltaE2000(lab, proj);
    if (d < bestDE) {
      bestDE = d;
      bestConc = p1.conc + t * (p2.conc - p1.conc);
      bestProjLab = proj;
      bestSegment = [p1, p2];
    }
  }

  const estimatedValue = +bestConc.toFixed(1);
  const { rendahMax, sedangMax } = channelCurve.thresholds;

  // Klasifikasi 3 tingkat (BAB 3.5: Rendah/Sedang/Tinggi)
  let level = 'Rendah';
  let levelTone = 'safe';
  if (estimatedValue > sedangMax) {
    level = 'Tinggi';
    levelTone = 'danger';
  } else if (estimatedValue > rendahMax) {
    level = 'Sedang';
    levelTone = 'warn';
  }

  // Klasifikasi biner untuk Matriks Risiko Ganda 4 Kategori (Lampiran 5)
  // Batas "Tinggi" dipicu saat melebihi ambang sedangMax (atau signifikan di atas normal)
  const isHighMatrix = estimatedValue > sedangMax;

  // Skor kesesuaian dengan lintasan warna reaksi kimia (off-curve detection)
  const trajectoryFit = clamp(100 - Math.max(0, bestDE - 1.5) * 4.2, 0, 100);
  const isOffCurve = bestDE > 14;

  const interpretation =
    channelKey === 'kanalA'
      ? level === 'Tinggi'
        ? 'Warna bergeser kuat menuju magenta (formazan). Indikasi kadar kortisol tinggi / risiko burnout.'
        : level === 'Sedang'
          ? 'Warna menunjukkan transisi kuning-jingga menuju merah muda. Indikasi peningkatan stres sedang.'
          : 'Warna mendekati kuning pucat baseline BT–TMAH. Respon kortisol dalam rentang normal.'
      : level === 'Tinggi'
        ? 'Warna bergeser menuju merah bata/ungu. Indikasi konsentrasi Na⁺/Cl⁻ & pH tinggi (waspada hipertensi).'
        : level === 'Sedang'
          ? 'Warna berada di zona peralihan kuning-oranye. Beban elektrolit mulai meningkat, pantau asupan garam.'
          : 'Warna berada pada rentang biru/hijau-kebiruan (NaCl rendah-normal). Beban elektrolit terkendali.';

  return {
    key: channelKey,
    label: channelCurve.label,
    unit: channelCurve.unit,
    rgb: calibratedRgb,
    hex: rgbToHex(calibratedRgb),
    hsv,
    lab,
    estimatedValue,
    level,
    levelTone,
    isHighMatrix,
    nearestPoint: {
      conc: nearest.conc,
      label: nearest.label,
      hex: rgbToHex(nearest.rgb),
      deltaE: +nearestDE.toFixed(2)
    },
    curveDeltaE: +bestDE.toFixed(2),
    trajectoryFit: +trajectoryFit.toFixed(0),
    isOffCurve,
    segmentLabels: [bestSegment[0].label, bestSegment[1].label],
    projectedLab: bestProjLab,
    interpretation
  };
}

// ---------- Analisis Lengkap Satu Pemindaian ----------
export function analyzeScan({
  measuredPatches,
  kanalARoi,
  kanalBRoi,
  curves,
  calibrationMode = 'ccm',
  lowLightBoost = true,
  reactionMinute = 15,
  source = 'camera'
}) {
  const calibration = computeColorCalibration(measuredPatches, calibrationMode, { lowLightBoost });
  const kanalACalRgb = calibration.applyColor(kanalARoi.rgb);
  const kanalBCalRgb = calibration.applyColor(kanalBRoi.rgb);

  const kanalA = evaluateChannel(kanalACalRgb, curves.kanalA, 'kanalA');
  const kanalB = evaluateChannel(kanalBCalRgb, curves.kanalB, 'kanalB');

  kanalA.rawRgb = kanalARoi.rgb;
  kanalA.rawHex = rgbToHex(kanalARoi.rgb);
  kanalA.rawLab = rgbToLab(kanalARoi.rgb);
  kanalA.rawHsv = rgbToHsv(kanalARoi.rgb);
  kanalA.glarePct = kanalARoi.glarePct;
  kanalA.homogeneity = kanalARoi.homogeneity;

  kanalB.rawRgb = kanalBRoi.rgb;
  kanalB.rawHex = rgbToHex(kanalBRoi.rgb);
  kanalB.rawLab = rgbToLab(kanalBRoi.rgb);
  kanalB.rawHsv = rgbToHsv(kanalBRoi.rgb);
  kanalB.glarePct = kanalBRoi.glarePct;
  kanalB.homogeneity = kanalBRoi.homogeneity;

  const matrixKey = `${kanalA.isHighMatrix ? 'tinggi' : 'normal'}_${kanalB.isHighMatrix ? 'tinggi' : 'normal'}`;
  const riskMatrix = DUAL_RISK_MATRIX[matrixKey];

  // Hitung confidence score gabungan (objektif dari residu kalibrasi, kecocokan kurva, glare, homogenitas)
  const calScore = clamp(100 - Math.max(0, calibration.meanDeltaEAfter - 1) * 7, 25, 100);
  const fitScore = (kanalA.trajectoryFit + kanalB.trajectoryFit) / 2;
  const glarePenalty = Math.max(kanalA.glarePct, kanalB.glarePct) * 1.1;
  const homoBonus = Math.min(kanalA.homogeneity, kanalB.homogeneity);
  const timePenalty = reactionMinute < 5 ? 18 : reactionMinute > 20 ? 12 : 0;
  const confidence = Math.round(
    clamp(calScore * 0.42 + fitScore * 0.38 + homoBonus * 0.2 - glarePenalty - timePenalty, 10, 99)
  );

  // Kumpulkan peringatan optik & validitas
  const warnings = [];
  if (calibration.mode === 'raw') {
    warnings.push('Kalibrasi kartu warna dimatikan — pembacaan rentan bias pencahayaan (Meng et al., 2024).');
  }
  if (calibration.meanDeltaEAfter > 5.5) {
    warnings.push(`Error residu kartu warna cukup tinggi (ΔE₀₀ = ${calibration.meanDeltaEAfter}). Periksa keselarasan 6 kotak referensi.`);
  }
  if (kanalA.isOffCurve) {
    warnings.push(`Warna Kanal A berada jauh dari lintasan BT–TMAH (ΔE₀₀ = ${kanalA.curveDeltaE}). Pastikan titik lingkaran tepat pada zona reaksi Ø 5 mm.`);
  }
  if (kanalB.isOffCurve) {
    warnings.push(`Warna Kanal B berada jauh dari lintasan Na⁺/Cl⁻ & pH (ΔE₀₀ = ${kanalB.curveDeltaE}). Pastikan tidak terkena kulit atau bayangan.`);
  }
  if (kanalA.glarePct > 12 || kanalB.glarePct > 12) {
    warnings.push('Silau/pantulan cahaya terdeteksi pada film poliuretan L5. Miringkan sudut kamera sedikit untuk hasil lebih akurat.');
  }
  if (reactionMinute < 5) {
    warnings.push('Waktu reaksi < 5 menit: perubahan warna mungkin belum stabil (target uji ISO 3160-2: menit ke-5, 10, dan 15).');
  } else if (reactionMinute > 15) {
    warnings.push('Waktu reaksi melewati 15 menit: potensi oksidasi/pengeringan berlebih. Gunakan rentang optimal ≤ 15 menit.');
  }
  if (!curves.isLabCalibrated) {
    warnings.push('Menggunakan kurva warna baseline teoretis. Untuk publikasi/uji klinis, masukkan data kalibrasi ISO 3160-2 di tab Kalibrasi Lab.');
  }

  // Quality Gate — cegah AI menebak hasil salah saat cahaya terlalu gelap atau kartu warna meleset
  const whiteLum = calibration.lighting.whiteLum;
  const maxGlare = Math.max(kanalA.glarePct, kanalB.glarePct);
  let qualityGate = {
    status: 'READY', // 'READY' | 'WARNING' | 'BLOCKED'
    label: 'Kualitas Optimal',
    message: 'Pencahayaan seimbang dan kartu warna 2×3 terkalibrasi akurat.',
    tips: []
  };

  if (whiteLum < 68 || (calibration.meanDeltaEAfter > 10 && whiteLum < 100)) {
    qualityGate = {
      status: 'BLOCKED',
      label: 'Cahaya Terlalu Gelap — Ulangi Foto',
      message: `Luminansi kartu putih hanya ${whiteLum}/255 (error ΔE₀₀ = ${calibration.meanDeltaEAfter}). Hasil risiko disembunyikan sementara agar tidak salah baca.`,
      tips: [
        'Pindah ke dekat jendela dengan cahaya siang merata (hindari lampu redup).',
        'Aktifkan lampu/senter HP dengan jarak ±20 cm dan miringkan kamera 10–15° agar tidak silau.',
        'Pastikan kotak Kartu Warna 2×3 pas di atas kartu fisik (atau klik Deteksi Otomatis AI).'
      ]
    };
  } else if (calibration.meanDeltaEAfter > 6.5 || maxGlare > 16 || whiteLum < 110 || whiteLum > 250) {
    const tips = [];
    if (whiteLum < 110) tips.push(`Cahaya agak redup (${whiteLum}/255). AI sudah mengaktifkan Low-Light Boost ×${calibration.exposureGain}, namun cahaya lebih terang akan lebih akurat.`);
    if (maxGlare > 16) tips.push(`Silau pada film L5 (${maxGlare.toFixed(0)}%). Miringkan HP 10–15° dari arah lampu.`);
    if (calibration.meanDeltaEAfter > 6.5) tips.push(`Kartu warna kurang presisi (ΔE₀₀ = ${calibration.meanDeltaEAfter}). Gunakan tombol Deteksi Otomatis AI.`);
    qualityGate = {
      status: 'WARNING',
      label: 'Perlu Perhatian Pencahayaan',
      message: 'Pembacaan tetap ditampilkan, tetapi akurasi bisa ditingkatkan dengan memperbaiki cahaya atau posisi ROI.',
      tips
    };
  }

  return {
    id: `CP-${Date.now()}`,
    timestamp: new Date().toISOString(),
    source,
    reactionMinute,
    isLabCalibrated: !!curves.isLabCalibrated,
    confidence,
    qualityGate,
    calibration: {
      mode: calibration.mode,
      exposureGain: calibration.exposureGain,
      meanDeltaEBefore: calibration.meanDeltaEBefore,
      meanDeltaEAfter: calibration.meanDeltaEAfter,
      maxDeltaEAfter: calibration.maxDeltaEAfter,
      improvementPct: calibration.improvementPct,
      wbGain: calibration.wbGain,
      lighting: calibration.lighting,
      patchResults: calibration.patchResults
    },
    kanalA,
    kanalB,
    riskMatrix,
    warnings,
    aiSummary: buildAiNarrative({ calibration, kanalA, kanalB, riskMatrix, confidence, reactionMinute, isLabCalibrated: curves.isLabCalibrated })
  };
}

function buildAiNarrative({ calibration, kanalA, kanalB, riskMatrix, confidence, reactionMinute, isLabCalibrated }) {
  const modeLabel =
    calibration.mode === 'ccm-3x4'
      ? 'matriks koreksi warna CCM Affine 3×4 (ruang Linear RGB)'
      : calibration.mode === 'white-balance'
        ? 'normalisasi White Balance (Von Kries)'
        : 'tanpa koreksi (RAW)';

  const lightingText =
    calibration.meanDeltaEBefore > 2.5
      ? `Kompensasi pencahayaan mendeteksi kondisi "${calibration.lighting.label}" dan menurunkan error warna rata-rata ΔE₀₀ dari ${calibration.meanDeltaEBefore} menjadi ${calibration.meanDeltaEAfter} (perbaikan ${calibration.improvementPct}%).`
      : `Pencahayaan sudah sangat netral (ΔE₀₀ awal ${calibration.meanDeltaEBefore} → terkalibrasi ${calibration.meanDeltaEAfter}).`;

  return [
    `Analisis AI Kolorimetri (${modeLabel}, keyakinan ${confidence}%, menit ke-${reactionMinute}): ${lightingText}`,
    `Kanal A (Kortisol / BT–TMAH) terbaca ${kanalA.hex} (L*${kanalA.lab.L}, a*${kanalA.lab.a}, b*${kanalA.lab.b} | HSV ${kanalA.hsv.h}°, ${kanalA.hsv.s}%, ${kanalA.hsv.v}%) dengan indeks ${kanalA.estimatedValue} (${kanalA.level}), paling dekat dengan standar "${kanalA.nearestPoint.label}" (ΔE₀₀ = ${kanalA.curveDeltaE}).`,
    `Kanal B (Na⁺/Cl⁻ & pH) terbaca ${kanalB.hex} (L*${kanalB.lab.L}, a*${kanalB.lab.a}, b*${kanalB.lab.b} | HSV ${kanalB.hsv.h}°, ${kanalB.hsv.s}%, ${kanalB.hsv.v}%) setara estimasi ${kanalB.estimatedValue} mM NaCl (${kanalB.level}), paling dekat dengan standar "${kanalB.nearestPoint.label}" (ΔE₀₀ = ${kanalB.curveDeltaE}).`,
    `Klasifikasi Risiko Ganda: ${riskMatrix.title} — ${riskMatrix.summary}${isLabCalibrated ? '' : ' (Catatan: menggunakan kurva baseline teoretis pra-kalibrasi ISO 3160-2.)'}`
  ].join(' ');
}

// ---------- Regresi Linear untuk Validasi Kurva Lab ISO 3160-2 ----------
export function computeLinearRegression(points) {
  const n = points.length;
  if (n < 2) return { slope: 0, intercept: 0, r2: 0, pearsonR: 0 };
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (const { x, y } of points) {
    sx += x;
    sy += y;
    sxx += x * x;
    syy += y * y;
    sxy += x * y;
  }
  const denomX = n * sxx - sx * sx;
  const denomY = n * syy - sy * sy;
  if (Math.abs(denomX) < 1e-10) return { slope: 0, intercept: sy / n, r2: 0, pearsonR: 0 };
  const slope = (n * sxy - sx * sy) / denomX;
  const intercept = (sy - slope * sx) / n;
  const pearsonR = denomY > 1e-10 ? (n * sxy - sx * sy) / Math.sqrt(denomX * denomY) : 0;
  return {
    slope: +slope.toFixed(4),
    intercept: +intercept.toFixed(2),
    r2: +Math.pow(pearsonR, 2).toFixed(4),
    pearsonR: +pearsonR.toFixed(3)
  };
}

/**
 * Menghitung ΔE00 kumulatif dari titik blanko/terendah terhadap setiap titik kurva
 */
export function buildCurveDeltaESeries(channelCurve) {
  const sorted = [...channelCurve.points].sort((a, b) => a.conc - b.conc);
  const baseLab = rgbToLab(sorted[0].rgb);
  return sorted.map((p) => ({
    x: p.conc,
    y: +deltaE2000(baseLab, rgbToLab(p.rgb)).toFixed(2),
    label: p.label,
    hex: rgbToHex(p.rgb)
  }));
}

// ---------- Asisten Tanya AI CORTIS-PRESS (Grounded & Akurat) ----------
export function answerColorQuestion(question, latestScan, curves) {
  const q = (question || '').trim().toLowerCase();
  if (!q) {
    return 'Silakan ketik pertanyaan seputar hasil pemindaian warna, akurasi kalibrasi ΔE₀₀, arsitektur patch 5 lapis, atau cara kerja inovasi CORTIS-PRESS.';
  }

  // Hasil scan terakhir / warna saat ini
  if (/hasil|scan|pindai|sekarang|terakhir|risk|risiko|skor|interpretasi|artinya|kesimpulan/.test(q)) {
    if (!latestScan) {
      return 'Belum ada hasil pemindaian pada sesi ini. Silakan buka bagian Pemindai, pilih Demo Simulasi Cahaya / Unggah Foto / Kamera Langsung, lalu tekan "Analisis Warna AI".';
    }
    return `Hasil pemindaian terakhir (${new Date(latestScan.timestamp).toLocaleTimeString('id-ID')}, keyakinan ${latestScan.confidence}%):\n• **Kategori Risiko Ganda:** ${latestScan.riskMatrix.title}\n• **Kanal A (Kortisol):** ${latestScan.kanalA.estimatedValue} ${latestScan.kanalA.unit} (${latestScan.kanalA.level}), warna terkalibrasi ${latestScan.kanalA.hex} (ΔE₀₀ kurva = ${latestScan.kanalA.curveDeltaE})\n• **Kanal B (Na⁺/Cl⁻ & pH):** ${latestScan.kanalB.estimatedValue} ${latestScan.kanalB.unit} (${latestScan.kanalB.level}), warna terkalibrasi ${latestScan.kanalB.hex} (ΔE₀₀ kurva = ${latestScan.kanalB.curveDeltaE})\n• **Kualitas Cahaya:** ${latestScan.calibration.lighting.label} (error warna ΔE₀₀ turun ${latestScan.calibration.meanDeltaEBefore} → ${latestScan.calibration.meanDeltaEAfter})\n\nSaran utama: ${latestScan.riskMatrix.recommendations[0]}\n*Catatan: Ini adalah alat skrining dini preventif, bukan pengganti diagnosis medis.*`;
  }

  // Akurasi warna / ΔE00 / pencahayaan / kartu warna
  if (/akurasi|akurat|delta|Δe|cahaya|lampu|led|fluoresen|kartu|kalibrasi warna|ccm|rgb|hsv|lab|cielab/.test(q)) {
    const scanLine = latestScan
      ? `\n\nPada pemindaian terbaru Anda, koreksi **${latestScan.calibration.mode}** menurunkan ΔE₀₀ rata-rata dari **${latestScan.calibration.meanDeltaEBefore}** menjadi **${latestScan.calibration.meanDeltaEAfter}** (${latestScan.calibration.improvementPct}% lebih akurat) di bawah kondisi "${latestScan.calibration.lighting.label}".`
      : '';
    return `Agar pembacaan warna tetap akurat di bawah lampu LED, sinar matahari, maupun fluoresen (Meng et al., 2024), aplikasi CORTIS-PRESS memakai 4 tahap AI kolorimetri:\n1. **Trimmed-Mean ROI:** membuang 15% piksel tergelap & paling terang untuk meredam silau film poliuretan L5.\n2. **Kartu Referensi Warna 6-Patch:** Putih, Abu-abu 50%, Hitam, Kuning, Magenta, dan Biru (cetak di tab *Kalibrasi Lab*).\n3. **CCM Affine 3×4 (Linear RGB):** mengoreksi bias warna dan white balance secara matematis.\n4. **Ruang Warna CIELAB & CIEDE2000 (ΔE₀₀):** memetakan warna Kanal A & B ke lintasan reaksi kimia secara perseptual (target error ΔE₀₀ ≤ 3,5).${scanLine}`;
  }

  // Kanal A / Kortisol / BT-TMAH / Burnout
  if (/kanal a|kortisol|burnout|stres|blue tetrazolium|bt|tmah|formazan|magenta|pss/.test(q)) {
    return `**Kanal A (Kortisol / Burnout):**\n• **Prinsip kimia:** Kortisol dalam keringat mereduksi reagen kering *blue tetrazolium* (BT) dalam suasana basa (TMAH) menjadi formazan.\n• **Perubahan warna:** **Kuning pucat → Magenta**.\n• **Relevansi medis:** Stres kronis mengaktifkan aksis *Hypothalamic-Pituitary-Adrenal* (HPA) yang meningkatkan sekresi kortisol dan risiko *stress-induced hypertension* (Walther & Wirtz, 2023; Wang et al., 2024).\n• **Uji pembanding PKM (Bab 3.6):** dibandingkan dengan skor kuesioner **PSS-10** (tersedia langsung di tab *Validasi*).`;
  }

  // Kanal B / Na / Cl / pH / Hipertensi
  if (/kanal b|natrium|klorida|na\+|cl|garam|ph|bromothymol|hipertensi|tensimeter|merah bata|ungu/.test(q)) {
    return `**Kanal B (Ion Na⁺/Cl⁻ & pH / Risiko Hipertensi):**\n• **Prinsip kimia:** Indikator kolorimetri bebas merkuri yang dipadukan dengan *bromothymol blue*.\n• **Rentang uji standar:** Seri **NaCl 20, 40, 60, 80, 100, dan 120 mM** + variasi pH pada keringat artifisial **ISO 3160-2**.\n• **Perubahan warna:** **Kuning/biru → Merah bata/ungu**.\n• **Uji pembanding PKM (Bab 3.6):** dibandingkan dengan pembacaan **tensimeter digital standar** (bisa dicatat di tab *Validasi*).`;
  }

  // Patch 5 lapis / Whatman / lilin parafin / cabang Y
  if (/lapis|arsitektur|bahan|whatman|parafin|lilin|cabang y|poliuretan|stop-flow|ukuran|volume|baterai|e-waste|merkuri/.test(q)) {
    return `**Arsitektur 5 Lapis CORTIS-PRESS (${PKM_META.patchSize}):**\n1. **L1 Antarmuka Kulit:** Perekat medis hipoalergenik berlubang Ø 14 mm.\n2. **L2 Pad Pengumpul:** Kertas saring Whatman Grade 1 (Ø 14 mm, kapasitas ${PKM_META.sampleVolume}).\n3. **L3 Penghalang Hidrofobik:** Kertas berpola lilin parafin cabang Y simetris (${PKM_META.waxHeating}) — mencegah *backflow* & kontaminasi silang.\n4. **L4 Zona Reaksi Ganda:** 2 titik Ø 5 mm (Kanal A BT–TMAH & Kanal B indikator bebas merkuri + bromothymol blue).\n5. **L5 Jendela Baca:** Film poliuretan transparan + zona penyerap sisa dengan indikator *stop-flow*.\n\nSeluruh sistem bekerja dengan **gaya kapiler kertas tanpa baterai**, bebas merkuri, dan bebas *e-waste*.`;
  }

  // Data WHO / SKI / Latar Belakang PKM
  if (/who|ski|data|prevalensi|statistik|kafein|asin|tujuan|pkm|manfaat/.test(q)) {
    const lines = EPIDEMIOLOGY_STATS.map((s) => `• **${s.label} (${s.value}):** ${s.sub} — *${s.source}*`).join('\n');
    return `**Latar Belakang & Tujuan Inovasi PKM-KC CORTIS-PRESS:**\n${lines}\n\n**Tujuan utama:** menghadirkan skrining dini non-invasif ganda (burnout & risiko hipertensi) yang murah, cepat (${PKM_META.reactionTime}), bebas merkuri & *e-waste*, serta terkalibrasi secara digital melalui smartphone sebelum pemeriksaan klinis lanjutan.`;
  }

  // ISO 3160-2 / kalibrasi lab / menit
  if (/iso|3160|laboratorium|menit|kurva|regresi|r2|r²/.test(q)) {
    const status = curves?.isLabCalibrated
      ? `Saat ini aplikasi menggunakan **kurva hasil kalibrasi lab** (diperbarui ${curves.calibratedAt ? new Date(curves.calibratedAt).toLocaleDateString('id-ID') : '-'}).`
      : 'Saat ini aplikasi menggunakan **kurva baseline teoretis**. Masukkan data hasil uji lab (triplo, menit ke-5, 10, dan 15) di tab *Kalibrasi Lab* agar pemetaan konsentrasi bersifat kuantitatif.';
    return `**Protokol Kalibrasi ISO 3160-2 (Bab 3.4):**\n• Gunakan larutan keringat artifisial standar **ISO 3160-2**.\n• Siapkan seri hidrokortison (Kanal A) serta variasi **NaCl 20, 40, 60, 80, 100, dan 120 mM** & pH (Kanal B).\n• Teteskan ≤ 60 μL secara triplo; rekam perubahan warna pada **menit ke-5, 10, dan 15** hingga stabil.\n\n${status}`;
  }

  // Apakah menggantikan dokter / diagnosis?
  if (/dokter|diagnosis|diagnosa|medis|akurat untuk pasien|pengganti|aman|klinik|rumah sakit/.test(q)) {
    return `**Catatan Penting Medis:**\n${PKM_META.disclaimer}\nJika hasil menunjukkan **Zona Risiko Ganda (Stress-Induced Hypertension)** atau tekanan darah tinggi berulang pada tensimeter digital, segera lakukan pemeriksaan ke tenaga kesehatan atau fasilitas pelayanan kesehatan terdekat.`;
  }

  return `Saya dapat membantu menjelaskan secara akurat tentang:\n• **Hasil pemindaian terbaru** (ketik: *"jelaskan hasil scan sekarang"*)\n• **Akurasi warna & ΔE₀₀** (ketik: *"bagaimana AI menjaga akurasi warna?"*)\n• **Kimia Kanal A & Kanal B** (BT–TMAH & Na⁺/Cl⁻/pH)\n• **Arsitektur 5 lapis & cara kerja patch**\n• **Protokol ISO 3160-2, PSS-10, & data WHO/SKI**\n\nPertanyaan Anda: *"${question}"* — coba sertakan kata kunci di atas agar saya beri jawaban berbasis data PKM CORTIS-PRESS yang presisi.`;
}
