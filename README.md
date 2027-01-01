# CORTIS-PRESS — Aplikasi Pemindai Kolorimetri AI (PKM-KC)

Aplikasi web / Progressive Web App (PWA) pendamping inovasi **CORTIS-PRESS** (*Dual-Channel Colorimetric Paper Patch for Burnout and Hypertension Risk Screening*) untuk pemindaian warna yang akurat berbasis **Digital Image Colorimetry (DIC)**, kartu referensi warna 6-patch, dan informasi ilmiah sesuai naskah PKM-KC & Lampiran 5.

## Fitur Utama

1. **Pemindai Kolorimetri AI (`Scan AI`)**
   - Mendukung **Kamera Langsung** (Android/webcam), **Unggah Foto**, dan **Simulasi Cahaya Realistis** (4 skenario risiko × 5 kondisi cahaya: D65, LED Hangat, Fluoresen, Bayangan Dingin, Redup).
   - **Overlay ROI Interaktif**: geser lingkaran **Kanal A** (Kortisol / BT–TMAH), **Kanal B** (Na⁺/Cl⁻ & pH), dan kotak **Kartu Referensi Warna 2×3** (termasuk resize rasio terkunci).
   - **Algoritma Koreksi Warna Ilmiah** (`js/color-ai.js`):
     - *Trimmed-mean ROI sampling* (membuang 15% piksel tergelap & paling terang untuk meredam silau film poliuretan L5).
     - **Matriks Koreksi Warna Affine 3×4 (CCM)** dengan *ridge regularization* di ruang Linear RGB (+ fallback *White Balance Von Kries*).
     - Konversi **sRGB ↔ Linear RGB ↔ CIE XYZ (D65) ↔ CIELAB (`L*a*b*`)**, **HSV**, dan metrik perbedaan warna perseptual **CIEDE2000 (ΔE₀₀)**.
     - Proyeksi *piecewise-linear* pada lintasan kurva warna di ruang CIELAB + deteksi bias pencahayaan & warna *off-curve*.
     - Klasifikasi **3 tingkat per kanal (Rendah / Sedang / Tinggi)** dan **Matriks Risiko Ganda 4 Kategori** (Lampiran 5).
   - **Asisten AI CORTIS-PRESS (offline)** yang menjawab pertanyaan berdasarkan hasil scan aktual dan fakta resmi PKM-KC.

2. **Kalibrasi Laboratorium ISO 3160-2 (`Kalibrasi Lab`)**
   - **Generator Kartu Referensi Warna 300 DPI (PNG)** lengkap dengan penggaris verifikasi 25 mm dan target sRGB eksak 1:1.
   - Editor titik kurva warna Kanal A & Kanal B (NaCl **20, 40, 60, 80, 100, 120 mM**) untuk **menit ke-5, 10, dan 15** dengan grafik ΔE₀₀ & regresi linear (`R²`).
   - Impor/ekspor konfigurasi kurva dalam format JSON.

3. **Validasi Terbatas Relawan (`Validasi`)**
   - Formulir *informed consent*, kuesioner **PSS-10** lengkap (dengan *reverse-scoring* otomatis item 4, 5, 7, 8), dan input tensimeter digital (Sistolik/Diastolik/Nadi).
   - Grafik korelasi *scatter* (`r` & `R²`) Kanal A vs PSS-10 dan Kanal B vs Sistolik + ekspor CSV.

4. **Riwayat Pemindaian (`Riwayat`)**
   - Tersimpan lokal (`localStorage`), dilengkapi thumbnail, filter kategori risiko, grafik tren dual-channel, serta ekspor CSV/JSON.

5. **Informasi Inovasi PKM (`Info PKM`)**
   - Data epidemiologi SKI (2023) & WHO (2025), diagram interaktif **Arsitektur 5 Lapis (L1–L5)**, alur kerja 4 tahap, matriks 4 kategori risiko ganda, **Tabel Komparasi 1**, daftar pustaka, dan catatan medis penting.

## Cara Menjalankan

Aplikasi ini **zero-dependency** (tidak memerlukan Node.js / proses build):

```powershell
cd C:\Users\ficoy\.gemini\antigravity\scratch\cortis-press-app
python -m http.server 8000
```

Buka di browser: `http://localhost:8000`

> **Catatan Akses Kamera di Android:** Untuk menggunakan kamera langsung dari ponsel, jalankan di `https://` (misalnya unggah ke Vercel, Netlify, atau GitHub Pages). Secara lokal, `http://localhost:8000` juga mengizinkan akses kamera di Chrome/Edge.

## Catatan Penting Medis
CORTIS-PRESS dirancang sebagai instrumen *skrining dini preventif non-invasif* untuk membantu pemantauan mandiri mahasiswa dan pekerja usia produktif, **bukan** sebagai pengganti alat diagnosis klinis tunggal di fasilitas kesehatan.

Kurva warna bawaan adalah **baseline teoretis pra-lab**. Perbarui dengan data eksperimen larutan keringat artifisial **ISO 3160-2** di tab **Kalibrasi Lab** untuk hasil kuantitatif penelitian.
