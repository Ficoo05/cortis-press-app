/**
 * Generator Kartu Referensi Warna Standar (PNG resolusi tinggi & cetak ukuran nyata)
 * Nilai RGB 6 kotak cocok 1:1 dengan REFERENCE_CARD_PATCHES di color-ai.js.
 */

import { REFERENCE_CARD_PATCHES } from './pkm-data.js';

export function downloadReferenceCardPNG() {
  const dpi = 300;
  const pxPerMm = dpi / 25.4;
  // Ukuran kartu cetak: 36 mm × 26 mm (pas berdampingan dengan patch 25 × 25 mm)
  // Dibuat dalam lembar panduan 90 × 65 mm agar jelas saat dicetak & mudah dipotong
  const width = Math.round(90 * pxPerMm);
  const height = Math.round(68 * pxPerMm);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Latar putih kertas foto matte
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Header
  ctx.fillStyle = '#0D6B66';
  ctx.font = `700 ${Math.round(3.6 * pxPerMm)}px system-ui, sans-serif`;
  ctx.fillText('CORTIS-PRESS • KARTU REFERENSI WARNA (sRGB D65)', 6 * pxPerMm, 8 * pxPerMm);

  ctx.fillStyle = '#4A5D5B';
  ctx.font = `400 ${Math.round(2.4 * pxPerMm)}px system-ui, sans-serif`;
  ctx.fillText('Cetak 100% (jangan di-scale) pada kertas matte bebas kilap. Potong mengikuti garis putus-putus.', 6 * pxPerMm, 12.2 * pxPerMm);

  // Garis potong kartu (36 mm × 25 mm — sejajar tinggi patch 25 mm)
  const cardX = 8 * pxPerMm;
  const cardY = 17 * pxPerMm;
  const cardW = 36 * pxPerMm;
  const cardH = 25 * pxPerMm;

  ctx.save();
  ctx.strokeStyle = '#6B7E7C';
  ctx.lineWidth = Math.round(0.25 * pxPerMm);
  ctx.setLineDash([2 * pxPerMm, 1.5 * pxPerMm]);
  ctx.strokeRect(cardX - 1.5 * pxPerMm, cardY - 1.5 * pxPerMm, cardW + 3 * pxPerMm, cardH + 3 * pxPerMm);
  ctx.restore();

  // Frame gelap netral di sekeliling patch agar mudah dikenali
  ctx.fillStyle = '#1C2424';
  ctx.fillRect(cardX, cardY, cardW, cardH);

  // Gambar grid 2×3 kotak referensi (10.6 mm × 10.6 mm tiap kotak)
  const pad = 1.2 * pxPerMm;
  const cellW = (cardW - pad * 4) / 3;
  const cellH = (cardH - pad * 3) / 2;

  REFERENCE_CARD_PATCHES.forEach((patch) => {
    const x = cardX + pad + patch.gridCol * (cellW + pad);
    const y = cardY + pad + patch.gridRow * (cellH + pad);
    ctx.fillStyle = patch.hex;
    ctx.fillRect(x, y, cellW, cellH);

    // Label kecil di sudut kotak untuk verifikasi cetak
    const lum = 0.2126 * patch.rgb[0] + 0.7152 * patch.rgb[1] + 0.0722 * patch.rgb[2];
    ctx.fillStyle = lum > 140 ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.65)';
    ctx.font = `700 ${Math.round(2.1 * pxPerMm)}px monospace`;
    ctx.fillText(patch.id, x + 0.8 * pxPerMm, y + 2.6 * pxPerMm);
  });

  // Referensi ukuran patch CORTIS-PRESS 25×25 mm di sebelah kanan
  const guideX = 52 * pxPerMm;
  ctx.fillStyle = '#172524';
  ctx.font = `700 ${Math.round(2.8 * pxPerMm)}px system-ui, sans-serif`;
  ctx.fillText('Skala & Nilai Target sRGB:', guideX, 19.5 * pxPerMm);

  ctx.font = `500 ${Math.round(2.25 * pxPerMm)}px monospace`;
  REFERENCE_CARD_PATCHES.forEach((patch, idx) => {
    const ry = (24 + idx * 3.8) * pxPerMm;
    ctx.fillStyle = patch.hex;
    ctx.fillRect(guideX, ry - 2.3 * pxPerMm, 2.8 * pxPerMm, 2.8 * pxPerMm);
    ctx.strokeStyle = '#99AAA8';
    ctx.lineWidth = 1;
    ctx.strokeRect(guideX, ry - 2.3 * pxPerMm, 2.8 * pxPerMm, 2.8 * pxPerMm);
    ctx.fillStyle = '#243533';
    ctx.fillText(`${patch.id} ${patch.hex} (${patch.rgb.join(',')})`, guideX + 4 * pxPerMm, ry);
  });

  // Penggaris verifikasi 25 mm di bagian bawah
  const rulerX = 8 * pxPerMm;
  const rulerY = 55 * pxPerMm;
  ctx.strokeStyle = '#0D6B66';
  ctx.lineWidth = Math.round(0.4 * pxPerMm);
  ctx.beginPath();
  ctx.moveTo(rulerX, rulerY);
  ctx.lineTo(rulerX + 25 * pxPerMm, rulerY);
  ctx.moveTo(rulerX, rulerY - 2 * pxPerMm);
  ctx.lineTo(rulerX, rulerY + 2 * pxPerMm);
  ctx.moveTo(rulerX + 25 * pxPerMm, rulerY - 2 * pxPerMm);
  ctx.lineTo(rulerX + 25 * pxPerMm, rulerY + 2 * pxPerMm);
  ctx.stroke();

  ctx.fillStyle = '#0D6B66';
  ctx.font = `700 ${Math.round(2.6 * pxPerMm)}px system-ui, sans-serif`;
  ctx.fillText('← 25 mm (Ukuran Patch CORTIS-PRESS) →', rulerX + 27 * pxPerMm, rulerY + 0.9 * pxPerMm);

  ctx.fillStyle = '#5E706E';
  ctx.font = `400 ${Math.round(2.1 * pxPerMm)}px system-ui, sans-serif`;
  ctx.fillText('Letakkan kartu di samping patch (lengan bawah/punggung atas) dalam satu bingkai foto saat memindai.', 8 * pxPerMm, 62.5 * pxPerMm);

  const link = document.createElement('a');
  link.download = 'CORTIS-PRESS-Kartu-Referensi-Warna-300dpi.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function renderInlineReferenceCardSVG() {
  const cellW = 54;
  const cellH = 44;
  const gap = 6;
  const pad = 8;
  const W = pad * 2 + cellW * 3 + gap * 2;
  const H = pad * 2 + cellH * 2 + gap;

  return `
    <svg viewBox="0 0 ${W} ${H}" class="ref-card-svg" role="img" aria-label="Kartu Referensi Warna 6-Patch CORTIS-PRESS">
      <rect width="${W}" height="${H}" rx="8" fill="#1C2424"/>
      ${REFERENCE_CARD_PATCHES.map((p) => {
        const x = pad + p.gridCol * (cellW + gap);
        const y = pad + p.gridRow * (cellH + gap);
        const lum = 0.2126 * p.rgb[0] + 0.7152 * p.rgb[1] + 0.0722 * p.rgb[2];
        const fg = lum > 140 ? '#1e2c2a' : '#ffffff';
        return `
          <rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" rx="4" fill="${p.hex}"/>
          <text x="${x + 6}" y="${y + 15}" fill="${fg}" font-size="11" font-weight="700" font-family="monospace">${p.id}</text>
          <text x="${x + 6}" y="${y + cellH - 7}" fill="${fg}" font-size="8.5" opacity="0.85" font-family="monospace">${p.hex}</text>
        `;
      }).join('')}
    </svg>
  `;
}
