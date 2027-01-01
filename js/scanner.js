/**
 * Interactive Camera / Upload / Realistic Simulator Canvas Scanner
 * Mendukung drag & resize ROI langsung dengan mouse maupun sentuhan (Android)
 * untuk Kanal A (Ø 5 mm), Kanal B (Ø 5 mm), dan Kartu Referensi Warna 2×3.
 */

import { LIGHTING_SIMULATION_PRESETS, REFERENCE_CARD_PATCHES } from './pkm-data.js';
import { clampByte, sampleROI } from './color-ai.js';

export const DEMO_SCENARIOS = [
  {
    id: 'stabil',
    label: 'Stabil (Normal × Normal)',
    kanalA: [236, 212, 138], // Kuning pucat → rendah
    kanalB: [56, 152, 158],  // Biru/hijau-kebiruan → NaCl ~30 mM
    desc: 'Kortisol rendah & elektrolit Na⁺/Cl⁻ normal'
  },
  {
    id: 'burnout',
    label: 'Burnout (Tinggi × Normal)',
    kanalA: [198, 56, 128],  // Magenta kuat → kortisol tinggi
    kanalB: [68, 156, 138],  // Normal (~35 mM)
    desc: 'Kanal A bergeser ke magenta (formazan), Kanal B normal'
  },
  {
    id: 'hipertensi',
    label: 'Risiko Hipertensi (Normal × Tinggi)',
    kanalA: [234, 204, 134], // Normal
    kanalB: [176, 62, 68],   // Merah bata → NaCl ~100 mM
    desc: 'Kanal A normal, Kanal B merah bata (natrium tinggi)'
  },
  {
    id: 'ganda',
    label: 'Risiko Ganda (Tinggi × Tinggi)',
    kanalA: [174, 34, 112],  // Magenta tua → kortisol sangat tinggi
    kanalB: [130, 48, 122],  // Merah-ungu → NaCl ~116 mM
    desc: 'Stress-Induced Hypertension: kedua kanal tinggi simultan'
  }
];

const LOGICAL_W = 680;
const LOGICAL_H = 420;

export class PatchScanner {
  constructor(canvas, { onChange } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onChange = onChange || (() => {});

    // Offscreen canvas menyimpan gambar asli TANPA overlay ROI (untuk sampling warna murni)
    this.sourceCanvas = document.createElement('canvas');
    this.sourceCanvas.width = LOGICAL_W;
    this.sourceCanvas.height = LOGICAL_H;
    this.sourceCtx = this.sourceCanvas.getContext('2d', { willReadFrequently: true });

    this.mode = 'demo'; // 'demo' | 'image' | 'camera'
    this.stream = null;
    this.videoEl = null;
    this.rafId = null;

    this.demoScenario = DEMO_SCENARIOS[3]; // Default menarik: Risiko Ganda untuk demo AI
    this.lightingPreset = LIGHTING_SIMULATION_PRESETS[1]; // Default LED Hangat untuk pamer akurasi CCM!
    this.zoom = 1.0; // 1.0x - 2.5x (optical hardware zoom if supported, else center-crop preview)
    this.clipMode = false; // Mode Klip Cahaya Mini (Opsi A: jarak & LED tetap)

    // Koordinat ROI dalam ruang [0..LOGICAL_W, 0..LOGICAL_H]
    this.rois = this.defaultRois();
    this.dragState = null;

    this.canvas.width = LOGICAL_W;
    this.canvas.height = LOGICAL_H;

    this._bindEvents();
    this.renderDemo();
  }

  defaultRois() {
    return {
      kanalA: { x: 162, y: 122, r: 22 },
      kanalB: { x: 280, y: 122, r: 22 },
      card: { x: 400, y: 132, w: 204, h: 136 }
    };
  }

  resetRois() {
    this.rois = this.defaultRois();
    this.draw();
    this.onChange();
  }

  _scaleRoisAroundCenter(factor) {
    const cx = LOGICAL_W / 2;
    const cy = LOGICAL_H / 2;
    const base = this.defaultRois();
    this.rois.kanalA = {
      x: cx + (base.kanalA.x - cx) * factor,
      y: cy + (base.kanalA.y - cy) * factor,
      r: base.kanalA.r * factor
    };
    this.rois.kanalB = {
      x: cx + (base.kanalB.x - cx) * factor,
      y: cy + (base.kanalB.y - cy) * factor,
      r: base.kanalB.r * factor
    };
    this.rois.card = {
      x: cx + (base.card.x - cx) * factor,
      y: cy + (base.card.y - cy) * factor,
      w: base.card.w * factor,
      h: base.card.h * factor
    };
  }

  async setZoom(value) {
    const z = Math.max(1.0, Math.min(2.5, Number(value) || 1.0));
    this.zoom = z;
    // Gunakan optical/hardware zoom bila didukung oleh kamera HP
    if (this.mode === 'camera' && this.stream) {
      const track = this.stream.getVideoTracks()[0];
      const caps = track?.getCapabilities?.();
      if (caps?.zoom) {
        const clamped = Math.max(caps.zoom.min, Math.min(caps.zoom.max, z));
        try {
          await track.applyConstraints({ advanced: [{ zoom: clamped }] });
          this._hwZoomActive = true;
          this._scaleRoisAroundCenter(z);
          this.draw();
          return z;
        } catch {
          this._hwZoomActive = false;
        }
      }
    }
    this._hwZoomActive = false;
    this._scaleRoisAroundCenter(z);
    if (this.mode === 'demo') this.renderDemo();
    else this.draw();
    this.onChange();
    return z;
  }

  setClipMode(enabled) {
    this.clipMode = !!enabled;
    if (this.clipMode) {
      // Pada Klip Cahaya Mini (Opsi A), jarak & cahaya LED putih netral sudah terkunci!
      this.lightingPreset = LIGHTING_SIMULATION_PRESETS[0]; // D65 Netral
      this.zoom = 1.25;
      this._scaleRoisAroundCenter(1.25);
    } else {
      this.zoom = 1.0;
      this.rois = this.defaultRois();
    }
    if (this.mode === 'demo') this.renderDemo();
    this.draw();
    this.onChange();
  }

  // ---------- Simulasi Patch Realistis di Kulit Lengan ----------
  setDemo(scenarioId, lightingId) {
    if (scenarioId) {
      const found = DEMO_SCENARIOS.find((s) => s.id === scenarioId);
      if (found) this.demoScenario = found;
    }
    if (lightingId) {
      const foundL = LIGHTING_SIMULATION_PRESETS.find((l) => l.id === lightingId);
      if (foundL) this.lightingPreset = foundL;
    }
    this.stopCamera();
    this.mode = 'demo';
    this.rois = this.defaultRois();
    if (this.zoom > 1.01) this._scaleRoisAroundCenter(this.zoom);
    this.renderDemo();
    this.onChange();
  }

  _applyLighting(rgb, noise = 0) {
    const { gain, offset } = this.lightingPreset;
    return [0, 1, 2].map((i) => clampByte(rgb[i] * gain[i] + offset[i] + noise));
  }

  _rgbCss(rgb) {
    return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  }

  renderDemo() {
    const ctx = this.sourceCtx;
    const W = LOGICAL_W;
    const H = LOGICAL_H;

    // 1. Apply subtle center-crop zoom so ROI matches real magnified patch pixels
    if (this.zoom > 1.01 && !this._hwZoomActive) {
      const cw = W / this.zoom;
      const ch = H / this.zoom;
      const cx = (W - cw) / 2;
      const cy = (H - ch) / 2;
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-W / 2, -H / 2);
      this._drawDemoScene(ctx, W, H);
      ctx.restore();
    } else {
      this._drawDemoScene(ctx, W, H);
    }

    // Badge info cahaya/klip di luar ROI
    ctx.fillStyle = this.clipMode ? 'rgba(12, 157, 97, 0.85)' : 'rgba(16, 30, 30, 0.62)';
    this._roundRect(ctx, 14, 12, this.clipMode ? 248 : 226, 24, 6);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.font = '600 10.5px monospace';
    ctx.fillText(
      this.clipMode ? 'KLIP CAHAYA MINI: LED CRI>90 (1.25×)' : `SIMULASI: ${this.lightingPreset.label}`,
      24,
      28
    );

    this.draw();
  }

  _drawDemoScene(ctx, W, H) {
    // 1. Latar lengan bawah lembut (skin tone terpengaruh bias cahaya)
    const skinBase = this._applyLighting([206, 166, 136]);
    const skinEdge = this._applyLighting([176, 134, 108]);
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, this._rgbCss(this._applyLighting([232, 238, 237])));
    bgGrad.addColorStop(0.11, this._rgbCss(skinEdge));
    bgGrad.addColorStop(0.45, this._rgbCss(skinBase));
    bgGrad.addColorStop(0.89, this._rgbCss(skinEdge));
    bgGrad.addColorStop(1, this._rgbCss(this._applyLighting([220, 228, 226])));
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. Patch CORTIS-PRESS 5 lapis (25 × 25 mm) di sisi kiri
    const px = 92;
    const py = 58;
    const pw = 258;
    const ph = 294;

    // Bayangan tipis
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    // L1: Perekat medis hipoalergenik krem lembut
    ctx.fillStyle = this._rgbCss(this._applyLighting([226, 206, 184]));
    this._roundRect(ctx, px, py, pw, ph, 22);
    ctx.fill();
    ctx.restore();

    // Border tepi perekat
    ctx.strokeStyle = this._rgbCss(this._applyLighting([186, 164, 142]));
    ctx.lineWidth = 2;
    this._roundRect(ctx, px, py, pw, ph, 22);
    ctx.stroke();

    // L3: Substrat kertas Whatman putih + pola lilin parafin cabang Y
    const paperX = px + 26;
    const paperY = py + 24;
    const paperW = pw - 52;
    const paperH = ph - 48;
    ctx.fillStyle = this._rgbCss(this._applyLighting([244, 244, 240]));
    this._roundRect(ctx, paperX, paperY, paperW, paperH, 12);
    ctx.fill();

    // Saluran kapiler huruf Y (L3 wax barrier hidrofobik)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Dinding luar lilin parafin abu-abu gelap
    ctx.strokeStyle = this._rgbCss(this._applyLighting([72, 88, 102]));
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.moveTo(221, 290);
    ctx.lineTo(221, 198);
    ctx.lineTo(162, 122);
    ctx.moveTo(221, 198);
    ctx.lineTo(280, 122);
    ctx.stroke();

    // Saluran hidrofilik lembab di bagian dalam
    ctx.strokeStyle = this._rgbCss(this._applyLighting([218, 232, 238]));
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(221, 290);
    ctx.lineTo(221, 198);
    ctx.lineTo(162, 122);
    ctx.moveTo(221, 198);
    ctx.lineTo(280, 122);
    ctx.stroke();
    ctx.restore();

    // L2: Pad pengumpul Ø 14 mm di dasar Y
    ctx.fillStyle = this._rgbCss(this._applyLighting([196, 222, 232]));
    ctx.strokeStyle = this._rgbCss(this._applyLighting([72, 88, 102]));
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(221, 290, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Label kecil patch
    ctx.fillStyle = this._rgbCss(this._applyLighting([65, 80, 82]));
    ctx.font = '700 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('INLET ≤60 μL', 221, 293);

    // L4: Dua Zona Reaksi Ø 5 mm (Kanal A & Kanal B)
    this._drawReactionZone(ctx, 162, 122, 28, this.demoScenario.kanalA, 'A');
    this._drawReactionZone(ctx, 280, 122, 28, this.demoScenario.kanalB, 'B');

    // Label Kanal di bawah jendela
    ctx.fillStyle = this._rgbCss(this._applyLighting([44, 58, 60]));
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText('Kanal A', 162, 168);
    ctx.fillText('Kanal B', 280, 168);
    ctx.font = '500 9.5px monospace';
    ctx.fillText('Kortisol', 162, 180);
    ctx.fillText('Na⁺/Cl⁻ pH', 280, 180);

    // L5: Highlight halus film poliuretan transparan (bikin realistis)
    const sheen = ctx.createLinearGradient(paperX, paperY, paperX + paperW, paperY + paperH);
    sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
    sheen.addColorStop(0.42, 'rgba(255,255,255,0.0)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.11)');
    sheen.addColorStop(1, 'rgba(255,255,255,0.03)');
    ctx.fillStyle = sheen;
    this._roundRect(ctx, paperX, paperY, paperW, paperH, 12);
    ctx.fill();

    // Teks watermark kecil pada patch
    ctx.fillStyle = this._rgbCss(this._applyLighting([86, 102, 102]));
    ctx.font = '700 10px monospace';
    ctx.fillText('CORTIS-PRESS • 25×25 mm', 221, 341);

    // 3. Kartu Referensi Warna 2×3 di sisi kanan patch
    const card = { x: 400, y: 132, w: 204, h: 136 };
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = this._rgbCss(this._applyLighting([28, 34, 36]));
    this._roundRect(ctx, card.x - 10, card.y - 10, card.w + 20, card.h + 20, 10);
    ctx.fill();
    ctx.restore();

    const cw = card.w / 3;
    const ch = card.h / 2;
    REFERENCE_CARD_PATCHES.forEach((p) => {
      const rx = card.x + p.gridCol * cw;
      const ry = card.y + p.gridRow * ch;
      ctx.fillStyle = this._rgbCss(this._applyLighting(p.rgb));
      ctx.fillRect(rx + 3, ry + 3, cw - 6, ch - 6);
    });

    // Info kondisi cahaya di pojok atas kiri kanvas sumber (di luar ROI)
    ctx.fillStyle = 'rgba(16, 30, 30, 0.62)';
    this._roundRect(ctx, 14, 12, 226, 24, 6);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.font = '600 10.5px monospace';
    ctx.fillText(`SIMULASI: ${this.lightingPreset.label}`, 24, 28);

    this.draw();
  }

  _drawReactionZone(ctx, cx, cy, r, baseRgb) {
    const outer = this._applyLighting(baseRgb, -14);
    const center = this._applyLighting(baseRgb, 0);
    const inner = this._applyLighting(baseRgb, 6);

    const grad = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, r);
    grad.addColorStop(0, this._rgbCss(inner));
    grad.addColorStop(0.75, this._rgbCss(center));
    grad.addColorStop(1, this._rgbCss(outer));

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Rim wax tipis
    ctx.strokeStyle = this._rgbCss(this._applyLighting([66, 80, 92]));
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Sedikit bintik pantulan silau mikro (menguji ketahanan trimmed-mean!)
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.35, cy - r * 0.35, 4, 2.2, -0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---------- Live Readiness Check (Cahaya, Silau L5, Kartu 2×3) ----------
  getReadiness() {
    const s = this.getSamples();
    const w = s.measuredPatches.find((p) => p.id === 'W') || s.measuredPatches[0];
    const whiteLum = Math.round(0.2126 * w.rgb[0] + 0.7152 * w.rgb[1] + 0.0722 * w.rgb[2]);
    const maxGlare = Math.max(s.kanalARoi.glarePct || 0, s.kanalBRoi.glarePct || 0, w.glarePct || 0);
    const lums = s.measuredPatches.map((p) => 0.2126 * p.rgb[0] + 0.7152 * p.rgb[1] + 0.0722 * p.rgb[2]);
    const contrast = Math.max(...lums) - Math.min(...lums);

    return {
      whiteLum,
      lightingOk: whiteLum >= 95 && whiteLum <= 248,
      lightingLevel: whiteLum < 68 ? 'dark' : whiteLum < 105 ? 'dim' : whiteLum > 248 ? 'bright' : 'ok',
      glarePct: +maxGlare.toFixed(0),
      glareOk: maxGlare < 14,
      cardContrast: Math.round(contrast),
      cardOk: contrast >= 55
    };
  }

  // ---------- Auto-Detect Kartu Referensi 2×3 (Kurangi Drag Manual) ----------
  autoDetectCardAndZones() {
    const imgData = this.sourceCtx.getImageData(0, 0, LOGICAL_W, LOGICAL_H);
    const { width, height, data } = imgData;

    let minX = width, minY = height, maxX = 0, maxY = 0, darkHits = 0;
    for (let y = 10; y < height - 10; y += 3) {
      for (let x = 10; x < width - 10; x += 3) {
        const i = (y * width + x) * 4;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const isDarkNeutral = lum < 75 && Math.max(r, g, b) - Math.min(r, g, b) < 30;
        if (isDarkNeutral) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          darkHits++;
        }
      }
    }

    const boxW = maxX - minX;
    const boxH = maxY - minY;
    const looksValidCard =
      darkHits > 40 &&
      boxW >= 80 && boxW <= 340 &&
      boxH >= 55 && boxH <= 240 &&
      boxW / Math.max(1, boxH) >= 1.15 &&
      boxW / Math.max(1, boxH) <= 1.95;

    if (looksValidCard) {
      const padX = Math.round(boxW * 0.05);
      const padY = Math.round(boxH * 0.07);
      const w = boxW - padX * 2;
      const h = Math.round(w * (2 / 3));
      this.rois.card = {
        x: Math.max(8, Math.min(LOGICAL_W - w - 8, minX + padX)),
        y: Math.max(24, Math.min(LOGICAL_H - h - 8, minY + padY)),
        w,
        h
      };

      if (this.rois.card.x > LOGICAL_W * 0.45) {
        const cx = this.rois.card.x - Math.round(w * 0.88);
        const cy = this.rois.card.y - Math.round(h * 0.08);
        this.rois.kanalA.x = Math.max(40, cx - Math.round(w * 0.29));
        this.rois.kanalA.y = Math.max(40, cy);
        this.rois.kanalB.x = Math.max(90, cx + Math.round(w * 0.29));
        this.rois.kanalB.y = Math.max(40, cy);
      }
      this.draw();
      this.onChange();
      return { detected: true, message: 'Kartu warna 2×3 & posisi patch terdeteksi otomatis.' };
    }

    this.rois = this.defaultRois();
    this.draw();
    this.onChange();
    return {
      detected: false,
      message: 'Bingkai kartu warna belum terbaca jelas. Sejajarkan kartu di sisi kanan patch atau geser manual sebentar.'
    };
  }

  // ---------- Multi-Frame Burst Averaging (Reduksi Derau Cahaya Rendah) ----------
  async captureBurstFrame(frames = 5) {
    if (this.mode !== 'camera') return false;
    const tmp = document.createElement('canvas');
    tmp.width = LOGICAL_W;
    tmp.height = LOGICAL_H;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    const acc = new Float32Array(LOGICAL_W * LOGICAL_H * 4);

    for (let f = 0; f < frames; f++) {
      this._drawVideoFrame();
      tctx.drawImage(this.sourceCanvas, 0, 0);
      const d = tctx.getImageData(0, 0, LOGICAL_W, LOGICAL_H).data;
      for (let i = 0; i < d.length; i++) acc[i] += d[i];
      await new Promise((r) => setTimeout(r, 45));
    }

    const out = tctx.createImageData(LOGICAL_W, LOGICAL_H);
    for (let i = 0; i < out.data.length; i++) {
      out.data[i] = Math.round(acc[i] / frames);
    }
    this.sourceCtx.putImageData(out, 0, 0);
    this.stopCamera();
    this.mode = 'image';
    this.autoDetectCardAndZones();
    return true;
  }

  async toggleTorch(enable) {
    if (!this.stream) return false;
    const track = this.stream.getVideoTracks()[0];
    if (!track?.getCapabilities) return false;
    const caps = track.getCapabilities();
    if (!caps.torch) return false;
    try {
      await track.applyConstraints({ advanced: [{ torch: !!enable }] });
      return true;
    } catch {
      return false;
    }
  }

  // ---------- Upload Foto ----------
  loadImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('File tidak valid'));
      this.stopCamera();
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        this.mode = 'image';
        this.sourceCtx.fillStyle = '#182423';
        this.sourceCtx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

        // Fit image nicely keeping aspect ratio (object-fit: contain)
        const scale = Math.min(LOGICAL_W / img.width, LOGICAL_H / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        const dx = (LOGICAL_W - dw) / 2;
        const dy = (LOGICAL_H - dh) / 2;
        this.sourceCtx.drawImage(img, dx, dy, dw, dh);
        URL.revokeObjectURL(url);
        this.draw();
        this.onChange();
        resolve();
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Gagal membaca gambar'));
      };
      img.src = url;
    });
  }

  // ---------- Live Camera (Android / Webcam) ----------
  async startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Browser tidak mendukung akses kamera langsung. Gunakan tombol Unggah Foto.');
    }
    this.stopCamera();
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      },
      audio: false
    });
    this.stream = stream;
    if (!this.videoEl) {
      this.videoEl = document.createElement('video');
      this.videoEl.playsInline = true;
      this.videoEl.muted = true;
    }
    this.videoEl.srcObject = stream;
    await this.videoEl.play();
    this.mode = 'camera';

    const tick = () => {
      if (this.mode !== 'camera') return;
      this._drawVideoFrame();
      this.draw();
      this.rafId = requestAnimationFrame(tick);
    };
    tick();
  }

  _drawVideoFrame() {
    if (!this.videoEl || this.videoEl.readyState < 2) return;
    const vw = this.videoEl.videoWidth;
    const vh = this.videoEl.videoHeight;
    // Cover crop centered + software zoom fallback when hardware zoom unavailable
    const z = this._hwZoomActive ? 1.0 : this.zoom;
    const scale = Math.max(LOGICAL_W / vw, LOGICAL_H / vh) * z;
    const sw = LOGICAL_W / scale;
    const sh = LOGICAL_H / scale;
    const sx = (vw - sw) / 2;
    const sy = (vh - sh) / 2;
    this.sourceCtx.drawImage(this.videoEl, sx, sy, sw, sh, 0, 0, LOGICAL_W, LOGICAL_H);
  }

  captureCameraFrame() {
    if (this.mode !== 'camera') return false;
    this._drawVideoFrame();
    this.stopCamera();
    this.mode = 'image';
    this.draw();
    this.onChange();
    return true;
  }

  stopCamera() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
  }

  // ---------- Sampling Semua ROI (Kanal A, Kanal B, 6-Patch Kartu Warna) ----------
  getSamples() {
    const imgData = this.sourceCtx.getImageData(0, 0, LOGICAL_W, LOGICAL_H);
    const { kanalA, kanalB, card } = this.rois;

    const sampleA = sampleROI(imgData, kanalA.x, kanalA.y, kanalA.r * 0.78, kanalA.r * 0.78, 'circle');
    const sampleB = sampleROI(imgData, kanalB.x, kanalB.y, kanalB.r * 0.78, kanalB.r * 0.78, 'circle');

    const cw = card.w / 3;
    const ch = card.h / 2;
    const measuredPatches = REFERENCE_CARD_PATCHES.map((p) => {
      const cx = card.x + (p.gridCol + 0.5) * cw;
      const cy = card.y + (p.gridRow + 0.5) * ch;
      // Sampling area 52% dalam masing-masing kotak untuk menghindari border hitam antar patch
      const s = sampleROI(imgData, cx, cy, cw * 0.26, ch * 0.26, 'rect');
      return {
        id: p.id,
        name: p.name,
        ...s
      };
    });

    return {
      kanalARoi: sampleA,
      kanalBRoi: sampleB,
      measuredPatches,
      source: this.mode
    };
  }

  getThumbnailDataUrl() {
    const thumb = document.createElement('canvas');
    thumb.width = 240;
    thumb.height = Math.round((240 * LOGICAL_H) / LOGICAL_W);
    thumb.getContext('2d').drawImage(this.canvas, 0, 0, thumb.width, thumb.height);
    return thumb.toDataURL('image/jpeg', 0.75);
  }

  // ---------- Render Overlay ROI ----------
  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
    ctx.drawImage(this.sourceCanvas, 0, 0);

    const { kanalA, kanalB, card } = this.rois;

    // Guide Kanal A
    this._drawCircleRoi(ctx, kanalA, 'A', '#d82c7d', 'Kanal A');
    // Guide Kanal B
    this._drawCircleRoi(ctx, kanalB, 'B', '#1f78b4', 'Kanal B');

    // Guide Kartu Referensi Warna 2×3
    ctx.save();
    ctx.strokeStyle = '#00e5a8';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 4]);
    ctx.strokeRect(card.x, card.y, card.w, card.h);
    ctx.setLineDash([]);

    // Label header kartu
    ctx.fillStyle = 'rgba(13, 107, 102, 0.92)';
    this._roundRect(ctx, card.x, card.y - 22, 160, 19, 4);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 10px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('KARTU REFERENSI 2×3', card.x + 7, card.y - 9);

    const cw = card.w / 3;
    const ch = card.h / 2;
    REFERENCE_CARD_PATCHES.forEach((p) => {
      const rx = card.x + p.gridCol * cw;
      const ry = card.y + p.gridRow * ch;
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 1;
      ctx.strokeRect(rx, ry, cw, ch);

      // Kotak sampling tengah
      const sw = cw * 0.52;
      const sh = ch * 0.52;
      ctx.strokeStyle = 'rgba(0, 229, 168, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(rx + (cw - sw) / 2, ry + (ch - sh) / 2, sw, sh);

      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(rx + 4, ry + 4, 15, 13);
      ctx.fillStyle = '#fff';
      ctx.font = '700 9.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.id, rx + 11.5, ry + 13.5);
    });

    // Handle resize kanan-bawah kartu
    ctx.fillStyle = '#00e5a8';
    ctx.strokeStyle = '#0d3f3c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(card.x + card.w, card.y + card.h, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawCircleRoi(ctx, roi, code, color, label) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(roi.x, roi.y, roi.r, 0, Math.PI * 2);
    ctx.stroke();

    // Inner crosshair
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(roi.x - 6, roi.y);
    ctx.lineTo(roi.x + 6, roi.y);
    ctx.moveTo(roi.x, roi.y - 6);
    ctx.lineTo(roi.x, roi.y + 6);
    ctx.stroke();

    // Badge label di atas lingkaran
    ctx.fillStyle = color;
    this._roundRect(ctx, roi.x - 28, roi.y - roi.r - 22, 56, 17, 4);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 9.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, roi.x, roi.y - roi.r - 10);
    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---------- Pointer Events untuk Drag / Resize ROI ----------
  _getPoint(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * LOGICAL_W,
      y: ((e.clientY - rect.top) / rect.height) * LOGICAL_H
    };
  }

  _bindEvents() {
    this.canvas.style.touchAction = 'none';

    this.canvas.addEventListener('pointerdown', (e) => {
      const p = this._getPoint(e);
      const { kanalA, kanalB, card } = this.rois;

      // Priority 1: Card resize handle
      if (Math.hypot(p.x - (card.x + card.w), p.y - (card.y + card.h)) <= 16) {
        this.dragState = { type: 'card-resize', startX: p.x, startY: p.y, orig: { ...card } };
      } else if (Math.hypot(p.x - kanalA.x, p.y - kanalA.y) <= kanalA.r + 10) {
        this.dragState = { type: 'kanalA', dx: p.x - kanalA.x, dy: p.y - kanalA.y };
      } else if (Math.hypot(p.x - kanalB.x, p.y - kanalB.y) <= kanalB.r + 10) {
        this.dragState = { type: 'kanalB', dx: p.x - kanalB.x, dy: p.y - kanalB.y };
      } else if (p.x >= card.x && p.x <= card.x + card.w && p.y >= card.y && p.y <= card.y + card.h) {
        this.dragState = { type: 'card', dx: p.x - card.x, dy: p.y - card.y };
      }

      if (this.dragState) {
        this.canvas.setPointerCapture(e.pointerId);
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragState) return;
      const p = this._getPoint(e);
      const { kanalA, kanalB, card } = this.rois;

      if (this.dragState.type === 'kanalA') {
        kanalA.x = Math.max(20, Math.min(LOGICAL_W - 20, p.x - this.dragState.dx));
        kanalA.y = Math.max(24, Math.min(LOGICAL_H - 20, p.y - this.dragState.dy));
      } else if (this.dragState.type === 'kanalB') {
        kanalB.x = Math.max(20, Math.min(LOGICAL_W - 20, p.x - this.dragState.dx));
        kanalB.y = Math.max(24, Math.min(LOGICAL_H - 20, p.y - this.dragState.dy));
      } else if (this.dragState.type === 'card') {
        card.x = Math.max(8, Math.min(LOGICAL_W - card.w - 8, p.x - this.dragState.dx));
        card.y = Math.max(24, Math.min(LOGICAL_H - card.h - 8, p.y - this.dragState.dy));
      } else if (this.dragState.type === 'card-resize') {
        const nw = Math.max(96, Math.min(LOGICAL_W - card.x - 8, this.dragState.orig.w + (p.x - this.dragState.startX)));
        const nh = Math.round(nw * (2 / 3)); // Kunci rasio grid 2×3
        if (card.y + nh <= LOGICAL_H - 8) {
          card.w = nw;
          card.h = nh;
        }
      }

      this.draw();
    });

    const endDrag = () => {
      if (this.dragState) {
        this.dragState = null;
        this.onChange();
      }
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }
}
