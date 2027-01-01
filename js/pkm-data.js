/**
 * Data ilmiah & spesifikasi resmi inovasi PKM-KC CORTIS-PRESS
 * Sumber: Proposal PKM-KC & Lampiran 5 (Gambaran Teknologi CORTIS-PRESS)
 */

export const PKM_META = {
  brand: 'CORTIS-PRESS',
  altSpellingNote: 'Pada naskah proposal tertulis CORTISS-PRESS/CORTIS-PRESS; standar penamaan di aplikasi mengikuti Lampiran 5.',
  fullName: 'Dual-Channel Colorimetric Paper Patch for Burnout and Hypertension Risk Screening',
  tagline: 'Patch Mikrofluida Kertas Saluran Ganda Berbasis Kolorimetri untuk Skrining Non-Invasif Burnout dan Risiko Hipertensi',
  program: 'PKM-KC (Program Kreativitas Mahasiswa — Karsa Cipta)',
  theme: 'Kesehatan dan Gizi Masyarakat',
  patchSize: '25 × 25 mm (~1,2 mm)',
  sampleVolume: '≤ 60 μL',
  reactionTime: '≤ 15 menit (kalibrasi menit ke-5, 10, dan 15)',
  reactionStandard: 'ISO 3160-2 (keringat artifisial)',
  reactionZoneDiameter: 'Ø 5 mm (2 zona)',
  inletDiameter: 'Ø 14 mm (perekat medis hipoalergenik & pad Whatman Grade 1)',
  waxHeating: '100–120 °C selama 2 menit',
  disclaimer:
    'CORTIS-PRESS dirancang sebagai instrumen skrining dini preventif non-invasif untuk membantu pemantauan mandiri mahasiswa dan pekerja usia produktif, bukan sebagai pengganti alat diagnosis klinis tunggal di fasilitas kesehatan.'
};

export const EPIDEMIOLOGY_STATS = [
  {
    value: '91,3%',
    label: 'Konsumsi Kafein',
    sub: 'Penduduk Indonesia per bulan',
    source: 'Survei Kesehatan Indonesia (2023)',
    tone: 'amber'
  },
  {
    value: '17,4%',
    label: 'Makanan Asin',
    sub: 'Konsumsi tinggi natrium (11% berminyak)',
    source: 'Survei Kesehatan Indonesia (2023)',
    tone: 'coral'
  },
  {
    value: '33%',
    label: 'Hipertensi Global',
    sub: '~1,4 miliar jiwa (usia 30–79 thn), terkendali 23%',
    source: 'WHO (2025), data 2024',
    tone: 'blue'
  },
  {
    value: '43%',
    label: 'Hipertensi Indonesia',
    sub: '~61,5 juta jiwa, tingkat pengendalian hanya 5%',
    source: 'WHO (2025)',
    tone: 'crimson'
  }
];

export const FIVE_LAYERS = [
  {
    id: 'L1',
    name: 'Antarmuka Kulit',
    material: 'Perekat medis hipoalergenik berlubang Ø 14 mm',
    function: 'Lubang diperlebar agar volume keringat mencukupi dua zona reaksi sekaligus dan nyaman menempel di lengan bawah atau punggung atas.',
    spec: 'Ø 14 mm • Hipoalergenik',
    color: '#d9b99b'
  },
  {
    id: 'L2',
    name: 'Pad Pengumpul',
    material: 'Kertas saring selulosa Whatman Grade 1, Ø 14 mm',
    function: 'Menampung keringat (≤ 60 μL) secara alami sebelum dialirkan ke dua saluran kapiler mikrofluida.',
    spec: '≤ 60 μL • Whatman Grade 1',
    color: '#b8d8e8'
  },
  {
    id: 'L3',
    name: 'Penghalang Hidrofobik',
    material: 'Kertas berpola lilin parafin 2 cabang Y simetris',
    function: 'Dipanaskan 100–120 °C selama 2 menit agar lilin meresap menembus serat kertas. Membagi aliran secara merata, mencegah backflow ke kulit dan kontaminasi silang reagen.',
    spec: 'Cabang Y simetris • Anti-backflow',
    color: '#465c71'
  },
  {
    id: 'L4',
    name: 'Zona Reaksi Ganda',
    material: 'Kertas saring 2 titik reaksi (Ø 5 mm)',
    function: 'Kanal A (Burnout): BT–TMAH kering (kuning pucat → magenta). Kanal B (Hipertensi): Indikator Na⁺/Cl⁻ & pH bebas merkuri + bromothymol blue (kuning/biru → merah bata/ungu).',
    spec: '2 zona Ø 5 mm • Bebas merkuri',
    color: '#c82b78'
  },
  {
    id: 'L5',
    name: 'Jendela Baca',
    material: 'Film poliuretan transparan + zona penyerap sisa',
    function: 'Melindungi kedua zona reaksi dengan indikator stop-flow agar dapat difoto bersamaan dengan kartu referensi warna dalam satu bingkai.',
    spec: 'Transparan • Stop-flow',
    color: '#88c9c4'
  }
];

export const WORKFLOW_STEPS = [
  {
    step: '1',
    title: 'Koleksi Keringat',
    layers: 'L1 & L2',
    detail: 'Tempelkan patch pada kulit bersih (lengan bawah bagian dalam atau punggung atas). Keringat diserap pad Whatman Grade 1 hingga kapasitas ≤ 60 μL.'
  },
  {
    step: '2',
    title: 'Aliran Kapiler Cabang Y',
    layers: 'L3',
    detail: 'Gaya kapiler alami menarik keringat ke saluran mikrofluida berpola lilin parafin huruf Y simetris tanpa pompa atau baterai.'
  },
  {
    step: '3',
    title: 'Reaksi Kolorimetri Bebas Merkuri',
    layers: 'L4',
    detail: 'Kanal A (BT–TMAH): kuning pucat → magenta (kortisol). Kanal B (Na⁺/Cl⁻ 20–120 mM & pH + bromothymol blue): kuning/biru → merah bata/ungu. Stabil ≤ 15 menit.'
  },
  {
    step: '4',
    title: 'Pembacaan & Kalibrasi AI',
    layers: 'L5 + Kartu Warna',
    detail: 'Potret kedua zona bersamaan dengan kartu referensi warna. Aplikasi mengompensasi pencahayaan (RGB/HSV/CIELAB) dan menampilkan klasifikasi risiko ganda secara real-time.'
  }
];

export const COMPARISON_TABLE = [
  {
    parameter: 'Prinsip / Cara Kerja',
    lab: 'Mengambil sampel dari pembuluh darah di lengan, air liur, atau urin.',
    tensi: 'Metode osilometrik: mendeteksi getaran aliran darah arteri.',
    elektrolit: 'Menampung keringat melalui saluran mikro lalu mengubah ionnya menjadi sinyal listrik atau perubahan warna.',
    cortis: 'Mikrofluida kertas 5 lapis saluran ganda berbasis kolorimetri; dibaca kamera (RGB/HSV) dengan kartu referensi warna.'
  },
  {
    parameter: 'Target Deteksi',
    lab: 'Mengukur kadar kortisol dalam darah, urin, atau air liur.',
    tensi: 'Tekanan darah serta denyut nadi.',
    elektrolit: 'Deteksi kadar ion (elektrolit) dalam keringat.',
    cortis: 'Kortisol (burnout) serta ion Na⁺/Cl⁻ dan pH keringat (risiko hipertensi).'
  },
  {
    parameter: 'Pengambilan Sampel',
    lab: 'Invasif dan semi-invasif',
    tensi: 'Non-invasif',
    elektrolit: 'Non-invasif',
    cortis: 'Non-invasif (patch tempel kulit)'
  },
  {
    parameter: 'Kebutuhan Daya',
    lab: 'Listrik jaringan (AC) besar',
    tensi: 'Baterai',
    elektrolit: 'Baterai koin / isi ulang',
    cortis: 'Berbasis gaya kapiler kertas (tanpa baterai)'
  },
  {
    parameter: 'Kenyamanan Pemakaian',
    lab: 'Kurang nyaman',
    tensi: 'Kurang praktis sambil beraktivitas',
    elektrolit: 'Kaku di kulit',
    cortis: 'Sangat nyaman, tipis, fleksibel, sekali pakai'
  },
  {
    parameter: 'Waktu Baca Hasil',
    lab: 'Lama, menunggu hasil laboratorium',
    tensi: 'Cepat, namun hanya berupa angka sesaat',
    elektrolit: 'Cepat, perlu koneksi wifi/bluetooth',
    cortis: 'Cepat (≤ 15 menit), langsung pembacaan di aplikasi'
  },
  {
    parameter: 'Estimasi Biaya',
    lab: 'Mahal',
    tensi: 'Cukup mahal',
    elektrolit: 'Mahal',
    cortis: 'Sangat murah'
  },
  {
    parameter: 'Dampak Lingkungan',
    lab: 'Menghasilkan sampah medis dan kimia berbahaya',
    tensi: 'Menghasilkan limbah elektronik',
    elektrolit: 'Menghasilkan sampah elektronik dan baterai',
    cortis: 'Ramah lingkungan, bebas merkuri dan e-waste'
  }
];

/**
 * Matriks Klasifikasi Risiko Ganda (Lampiran 5 Hal. 5)
 * Kanal A: Kortisol (Burnout) — Normal (Rendah/Sedang) vs Tinggi
 * Kanal B: Na⁺/Cl⁻ & pH (Risiko Hipertensi) — Normal (Rendah/Sedang) vs Tinggi
 */
export const DUAL_RISK_MATRIX = {
  normal_normal: {
    code: 'STABIL',
    kanalA: 'Normal',
    kanalB: 'Normal',
    title: 'Kondisi Fisiologis Stabil',
    badge: 'Risiko Rendah',
    tone: 'safe',
    summary: 'Respon kolorimetri Kanal A (kortisol) dan Kanal B (Na⁺/Cl⁻ & pH) berada pada rentang normal.',
    recommendations: [
      'Pertahankan pola istirahat yang cukup (7–8 jam/malam) dan manajemen waktu kerja/kuliah.',
      'Jaga hidrasi air putih yang cukup sepanjang hari.',
      'Pertahankan asupan natrium seimbang dan batasi camilan asin/berminyak serta kafein berlebih.'
    ]
  },
  tinggi_normal: {
    code: 'BURNOUT',
    kanalA: 'Tinggi',
    kanalB: 'Normal',
    title: 'Indikasi Burnout / Stres Akut',
    badge: 'Waspada Stres',
    tone: 'warn',
    summary: 'Pergeseran warna Kanal A ke arah magenta mengindikasikan peningkatan aktivitas kortisol terkait stres/burnout, sementara Kanal B masih dalam rentang normal.',
    recommendations: [
      'Disarankan melakukan istirahat cukup, jeda pemulihan (micro-break), dan manajemen stres.',
      'Kurangi ketergantungan kafein sementara agar tidak memperberat aktivasi aksis HPA.',
      'Lakukan evaluasi mandiri menggunakan kuesioner PSS-10 pada tab Validasi untuk pembanding tren.',
      'Jika keluhan kelelahan, berdebar, atau pusing menetap, konsultasikan ke konselor atau tenaga kesehatan.'
    ]
  },
  normal_tinggi: {
    code: 'HIPERTENSI',
    kanalA: 'Normal',
    kanalB: 'Tinggi',
    title: 'Waspada Retensi Natrium / Risiko Hipertensi',
    badge: 'Waspada Natrium',
    tone: 'warn-alt',
    summary: 'Pergeseran warna Kanal B menuju merah bata/ungu menandakan peningkatan beban elektrolit Na⁺/Cl⁻ dan/atau perubahan pH keringat, sedangkan Kanal A normal.',
    recommendations: [
      'Kurangi konsumsi garam harian, makanan asin, serta camilan gurih/berminyak.',
      'Lakukan pemeriksaan tekanan darah dengan tensimeter digital terkalibrasi (catat di tab Validasi).',
      'Tingkatkan asupan air putih untuk mendukung keseimbangan elektrolit tubuh.',
      'Lakukan pemeriksaan berkala di fasilitas kesehatan bila pembacaan tekanan darah terus meningkat.'
    ]
  },
  tinggi_tinggi: {
    code: 'GANDA',
    kanalA: 'Tinggi',
    kanalB: 'Tinggi',
    title: 'Zona Risiko Ganda (Stress-Induced Hypertension)',
    badge: 'Prioritas Skrining',
    tone: 'danger',
    summary: 'Kedua kanal menunjukkan peningkatan simultan: indikasi kortisol tinggi (burnout) disertai beban elektrolit Na⁺/Cl⁻ & pH tinggi.',
    recommendations: [
      'Prioritaskan istirahat segera, hidrasi cukup, serta penurunan asupan garam dan kafein.',
      'Lakukan pengukuran tekanan darah dengan tensimeter digital standar untuk konfirmasi awal.',
      'Disarankan rujukan pemeriksaan tekanan darah/konseling ke fasilitas kesehatan atau dokter.',
      'Catat hasil ini di tab Riwayat & Validasi untuk memantau perubahan tren pada skrining berikutnya.'
    ]
  }
};

/**
 * 6-patch Kartu Referensi Warna standar (layout 2×3 sesuai Gambar 3 Lampiran 5)
 * Nilai sRGB target (D65) harus dicetak persis melalui fitur Cetak Kartu Warna
 * agar matriks koreksi warna (CCM 3×3) bekerja secara akurat.
 */
export const REFERENCE_CARD_PATCHES = [
  {
    id: 'W',
    name: 'Putih Netral',
    role: 'Referensi titik putih & eksposur atas',
    rgb: [242, 242, 240],
    hex: '#F2F2F0',
    gridRow: 0,
    gridCol: 0
  },
  {
    id: 'G',
    name: 'Abu-abu 50%',
    role: 'Kontrol linearitas nada tengah',
    rgb: [128, 128, 128],
    hex: '#808080',
    gridRow: 0,
    gridCol: 1
  },
  {
    id: 'K',
    name: 'Hitam Matte',
    role: 'Referensi titik gelap & flare kamera',
    rgb: [38, 38, 38],
    hex: '#262626',
    gridRow: 0,
    gridCol: 2
  },
  {
    id: 'Y',
    name: 'Kuning Standar',
    role: 'Jangkar warna awal Kanal A & B',
    rgb: [229, 201, 53],
    hex: '#E5C935',
    gridRow: 1,
    gridCol: 0
  },
  {
    id: 'M',
    name: 'Magenta Formazan',
    role: 'Jangkar warna tinggi Kanal A (BT–TMAH)',
    rgb: [200, 43, 120],
    hex: '#C82B78',
    gridRow: 1,
    gridCol: 1
  },
  {
    id: 'B',
    name: 'Biru Indikator',
    role: 'Jangkar warna Kanal B (bromothymol blue)',
    rgb: [31, 120, 180],
    hex: '#1F78B4',
    gridRow: 1,
    gridCol: 2
  }
];

/**
 * Kurva warna teoretis awal (baseline model pra-kalibrasi lab ISO 3160-2).
 * Peneliti dapat mengganti titik-titik ini dengan hasil uji laboratorium nyata
 * (menit ke-5, 10, dan 15) di tab Kalibrasi Lab.
 */
export const DEFAULT_CALIBRATION_CURVES = {
  version: '1.0-baseline',
  isLabCalibrated: false,
  note: 'Model baseline teoretis berdasarkan rentang transisi warna Proposal PKM-KC & Lampiran 5. Wajib diperbarui dengan data eksperimen ISO 3160-2 (triplo, menit ke-5, 10, 15) untuk akurasi kuantitatif laboratorium.',
  calibratedAt: null,
  selectedMinute: 15,
  kanalA: {
    label: 'Kanal A — Kortisol (BT–TMAH)',
    unit: 'ng/mL (Indeks)',
    transition: 'Kuning pucat → Magenta (formazan)',
    thresholds: { rendahMax: 35, sedangMax: 65 },
    // Titik warna sepanjang lintasan reduksi blue tetrazolium → formazan
    points: [
      { conc: 0, label: 'Blanko (0)', rgb: [240, 228, 152], minute: 15 },
      { conc: 15, label: 'Rendah (15)', rgb: [236, 206, 134], minute: 15 },
      { conc: 35, label: 'Batas Normal (35)', rgb: [228, 166, 124], minute: 15 },
      { conc: 55, label: 'Sedang (55)', rgb: [220, 114, 132], minute: 15 },
      { conc: 75, label: 'Tinggi (75)', rgb: [204, 62, 132], minute: 15 },
      { conc: 100, label: 'Sangat Tinggi (100)', rgb: [168, 28, 108], minute: 15 }
    ]
  },
  kanalB: {
    label: 'Kanal B — Na⁺/Cl⁻ & pH (Bebas Merkuri)',
    unit: 'mM NaCl',
    transition: 'Kuning/biru → Merah bata/ungu',
    thresholds: { rendahMax: 60, sedangMax: 85 },
    // Titik standar NaCl sesuai proposal: 20, 40, 60, 80, 100, 120 mM
    points: [
      { conc: 20, label: '20 mM', rgb: [44, 148, 178], minute: 15 },
      { conc: 40, label: '40 mM', rgb: [82, 160, 132], minute: 15 },
      { conc: 60, label: '60 mM', rgb: [184, 152, 74], minute: 15 },
      { conc: 80, label: '80 mM', rgb: [198, 102, 58], minute: 15 },
      { conc: 100, label: '100 mM', rgb: [176, 62, 68], minute: 15 },
      { conc: 120, label: '120 mM', rgb: [122, 46, 128], minute: 15 }
    ]
  }
};

/**
 * Kuesioner PSS-10 (Perceived Stress Scale) — 10 item (Cohen et al., 1983)
 * Digunakan pada tahap 3.6 Validasi Terbatas sebagai pembanding Kanal A (Kortisol).
 * Skor 0–13: Stres Rendah | 14–26: Stres Sedang | 27–40: Stres Tinggi
 * Item bernomor terbalik (reverse-scored): 4, 5, 7, 8 (indeks 3, 4, 6, 7)
 */
export const PSS10_ITEMS = [
  { id: 1, text: 'Dalam sebulan terakhir, seberapa sering Anda merasa kesal karena sesuatu yang terjadi secara tak terduga?', reverse: false },
  { id: 2, text: 'Dalam sebulan terakhir, seberapa sering Anda merasa tidak mampu mengendalikan hal-hal penting dalam hidup Anda?', reverse: false },
  { id: 3, text: 'Dalam sebulan terakhir, seberapa sering Anda merasa gugup dan tertekan?', reverse: false },
  { id: 4, text: 'Dalam sebulan terakhir, seberapa sering Anda merasa yakin dengan kemampuan Anda dalam menangani masalah pribadi?', reverse: true },
  { id: 5, text: 'Dalam sebulan terakhir, seberapa sering Anda merasa bahwa segala sesuatu berjalan sesuai keinginan Anda?', reverse: true },
  { id: 6, text: 'Dalam sebulan terakhir, seberapa sering Anda merasa tidak mampu mengatasi semua hal yang harus Anda lakukan?', reverse: false },
  { id: 7, text: 'Dalam sebulan terakhir, seberapa sering Anda mampu mengendalikan hal-hal yang menjengkelkan dalam hidup Anda?', reverse: true },
  { id: 8, text: 'Dalam sebulan terakhir, seberapa sering Anda merasa berada di puncak kendali atas keadaan?', reverse: true },
  { id: 9, text: 'Dalam sebulan terakhir, seberapa sering Anda marah karena hal-hal yang terjadi di luar kendali Anda?', reverse: false },
  { id: 10, text: 'Dalam sebulan terakhir, seberapa sering Anda merasa kesulitan menumpuk begitu tinggi sehingga Anda tidak dapat mengatasinya?', reverse: false }
];

export const REFERENCES = [
  { cite: 'Survei Kesehatan Indonesia (2023)', detail: 'Data konsumsi makanan asin (17,4%), berminyak (11%), dan kafein (91,3%) per bulan.' },
  { cite: 'WHO (2025)', detail: 'Laporan prevalensi hipertensi global (33% / ~1,4 miliar jiwa, terkendali 23%) dan Indonesia (43% / ~61,5 juta jiwa, terkendali 5%) pada usia 30–79 tahun (data 2024).' },
  { cite: 'Walther & Wirtz (2023)', detail: 'Aktivasi aksis HPA, sekresi hormon kortisol, dan risiko stress-induced hypertension.' },
  { cite: 'Shahzad (2023)', detail: 'Keterbatasan pemeriksaan kortisol darah/saliva berbasis laboratorium.' },
  { cite: 'Lee (2024)', detail: 'Keterbatasan tensimeter digital konvensional (snapshot tanpa pemicu hormonal/elektrolit).' },
  { cite: 'Min et al. (2023)', detail: 'Keterbatasan wearable sweat sensor elektronik aktif (mahal, kaku, potensi e-waste).' },
  { cite: 'Wang et al. (2024)', detail: 'Korelasi kortisol dalam keringat sebagai sampel non-invasif rendah risiko kontaminasi biologis.' },
  { cite: 'Gajewski et al. (2025)', detail: 'Hubungan dua arah poros HPA, burnout, jalur inflamasi, dan risiko penyakit kronis.' },
  { cite: 'Chen et al. (2024)', detail: 'Dinamika elektrolit keringat (Na⁺/Cl⁻, K⁺) dan arsitektur mikrofluida kertas multidimensi (µPAD).' },
  { cite: 'Meng et al. (2024)', detail: 'Kalibrasi citra digital (Digital Image Colorimetry) smartphone terhadap pencahayaan LED, sinar matahari, dan fluoresen.' }
];

export const LIGHTING_SIMULATION_PRESETS = [
  { id: 'd65', label: 'Cahaya Netral (D65)', gain: [1.0, 1.0, 1.0], offset: [0, 0, 0], desc: 'Referensi standar siang hari netral' },
  { id: 'led_warm', label: 'Lampu LED Hangat', gain: [1.18, 1.02, 0.72], offset: [10, 4, -6], desc: 'Bias kuning/hangat seperti ruang kamar/lab' },
  { id: 'fluorescent', label: 'Lampu Fluoresen', gain: [0.88, 1.12, 0.96], offset: [-4, 8, 2], desc: 'Bias kehijauan khas lampu neon kampus' },
  { id: 'sun_cool', label: 'Bayangan / Sinar Dingin', gain: [0.80, 0.94, 1.22], offset: [-8, -2, 12], desc: 'Bias kebiruan akibat langit teduh / shade' },
  { id: 'dim', label: 'Ruangan Redup (Tes Anti-Salah)', gain: [0.36, 0.36, 0.38], offset: [-2, -2, 0], desc: 'Uji Low-Light Boost & Quality Gate AI' }
];
