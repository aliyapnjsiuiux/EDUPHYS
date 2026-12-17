export const DEFAULT_GRAVITY = 9.8;

export const learningTopics = {
  glb: {
    topic: 'glb',
    short: 'GLB',
    title: 'Gerak Lurus Beraturan',
    canonicalTitle: 'Mengenal Gerak Lurus Beraturan',
    intro: 'GLB adalah gerak pada lintasan lurus dengan kecepatan tetap. Dalam selang waktu yang sama, benda menempuh perpindahan yang sama.',
    objectives: [
      'Menjelaskan hubungan posisi, perpindahan, kecepatan, dan waktu.',
      'Membedakan jarak dengan perpindahan serta kelajuan dengan kecepatan.',
      'Membaca grafik posisi-waktu dan kecepatan-waktu.',
    ],
    sections: [
      {
        id: 'konsep',
        title: 'Pengertian dan karakteristik',
        paragraphs: [
          'Gerak lurus beraturan terjadi ketika benda bergerak pada lintasan lurus dengan kecepatan yang tidak berubah terhadap waktu.',
          'Karena kecepatan tetap, percepatan GLB sama dengan nol. Arah gerak juga tetap selama kecepatannya tidak berganti tanda.',
        ],
        bullets: ['Lintasan lurus.', 'Kecepatan tetap.', 'Percepatan a = 0 m/s².'],
      },
      {
        id: 'jarak-perpindahan',
        title: 'Jarak, perpindahan, kelajuan, dan kecepatan',
        paragraphs: [
          'Jarak adalah panjang seluruh lintasan dan selalu bernilai nonnegatif. Perpindahan adalah perubahan posisi akhir terhadap posisi awal, sehingga memiliki arah dan dapat bernilai negatif.',
          'Kelajuan adalah jarak dibagi waktu dan tidak memiliki arah. Kecepatan adalah perpindahan dibagi waktu dan tandanya menunjukkan arah gerak.',
        ],
        bullets: ['Jarak: besaran skalar, satuan meter (m).', 'Perpindahan: besaran bertanda, satuan meter (m).', 'Kelajuan dan besar kecepatan: meter per sekon (m/s).'],
      },
      {
        id: 'persamaan',
        title: 'Persamaan GLB',
        paragraphs: ['Gunakan tanda kecepatan untuk menyatakan arah. Posisi awal x₀ dan posisi akhir x diukur dalam meter.'],
        formulas: [
          ['Perpindahan', 's = v × t'],
          ['Posisi akhir', 'x = x₀ + v × t'],
          ['Jarak untuk arah tetap', 'd = |v| × t'],
        ],
        symbols: [
          ['x₀', 'Posisi awal', 'm'],
          ['x', 'Posisi akhir', 'm'],
          ['s', 'Perpindahan', 'm'],
          ['d', 'Jarak tempuh', 'm'],
          ['v', 'Kecepatan', 'm/s'],
          ['t', 'Waktu', 's'],
        ],
      },
      {
        id: 'grafik',
        title: 'Membaca grafik GLB',
        paragraphs: [
          'Grafik posisi terhadap waktu berupa garis lurus. Kemiringan garis menunjukkan kecepatan: garis naik berarti v positif, garis turun berarti v negatif, dan garis datar berarti benda diam.',
          'Grafik kecepatan terhadap waktu berupa garis horizontal. Luas bertanda di bawah grafik v–t menyatakan perpindahan.',
        ],
      },
      {
        id: 'contoh-soal',
        title: 'Contoh soal GLB',
        exampleId: 'glb-escalator',
      },
      {
        id: 'kesimpulan',
        title: 'Kesimpulan',
        paragraphs: ['Pada GLB, posisi berubah secara linear terhadap waktu, sedangkan kecepatan tetap dan percepatan nol. Selalu bedakan jarak yang ditempuh dari perpindahan yang memiliki arah.'],
      },
    ],
    simulation: { x0: 0, v: 0.5, t: 24 },
    animationCase: { x0: 0, v: 5, t: 4 },
  },
  glbb: {
    topic: 'glbb',
    short: 'GLBB',
    title: 'Gerak Lurus Berubah Beraturan',
    canonicalTitle: 'Mengenal Gerak Lurus Berubah Beraturan',
    intro: 'GLBB adalah gerak pada lintasan lurus dengan percepatan tetap. Kecepatan berubah secara teratur setiap satuan waktu.',
    objectives: [
      'Menggunakan persamaan GLBB untuk menentukan kecepatan dan perpindahan.',
      'Membedakan gerak dipercepat, diperlambat, dan perubahan arah.',
      'Menafsirkan grafik posisi, kecepatan, dan percepatan terhadap waktu.',
    ],
    sections: [
      {
        id: 'konsep',
        title: 'Pengertian dan percepatan tetap',
        paragraphs: [
          'Percepatan adalah perubahan kecepatan tiap satuan waktu. Pada GLBB, percepatan bernilai tetap sehingga grafik v–t berupa garis lurus.',
          'Tanda percepatan harus dibaca bersama tanda kecepatan. Percepatan searah kecepatan memperbesar kelajuan; percepatan berlawanan arah memperkecilnya.',
        ],
        bullets: ['Lintasan lurus.', 'Percepatan a konstan, satuannya m/s².', 'Kecepatan dapat berubah besar maupun arah.'],
      },
      {
        id: 'dipercepat-diperlambat',
        title: 'Gerak dipercepat dan diperlambat',
        paragraphs: [
          'Benda dipercepat jika besar kelajuannya bertambah. Benda diperlambat jika besar kelajuannya berkurang; ini tidak selalu berarti nilai percepatannya negatif.',
          'Contoh: kendaraan bergerak ke arah positif lalu mengerem memiliki v positif dan a negatif. Jika bergerak ke arah negatif lalu melambat, v dan a dapat sama-sama negatif/positif sesuai arah koordinat.',
        ],
      },
      {
        id: 'jatuh-bebas',
        title: 'Jatuh bebas',
        paragraphs: [
          'Jatuh bebas adalah gerak vertikal yang hanya dipengaruhi gravitasi. Untuk materi ini, arah bawah dipilih sebagai arah positif, kecepatan awal benda yang dilepas adalah 0 m/s, dan g = 9,8 m/s².',
          'Model mengabaikan hambatan udara. Bila benda dilempar ke bawah, geraknya bukan lagi “dilepas dari keadaan diam”, tetapi persamaannya tetap GLBB.',
        ],
        formulas: [['Gravitasi dekat permukaan Bumi', 'a = g = 9,8 m/s² (arah bawah positif)']],
      },
      {
        id: 'berbalik-arah',
        title: 'Benda berhenti sesaat dan berbalik arah',
        paragraphs: [
          'Jika v₀ dan a berlawanan arah, kecepatan dapat mencapai nol sesaat lalu berubah tanda. Waktu titik balik adalah t = −v₀/a, selama nilainya berada dalam interval simulasi.',
          'Perpindahan adalah posisi akhir dikurangi posisi awal. Jarak harus dijumlahkan per segmen sebelum dan sesudah titik balik; jarak tidak sama dengan nilai mutlak perpindahan.',
        ],
      },
      {
        id: 'persamaan',
        title: 'Persamaan GLBB',
        paragraphs: ['Gunakan satu sistem tanda arah yang konsisten untuk x₀, v₀, a, dan perpindahan s.'],
        formulas: [
          ['Kecepatan akhir', 'v = v₀ + a × t'],
          ['Perpindahan', 's = v₀ × t + ½ × a × t²'],
          ['Posisi akhir', 'x = x₀ + s'],
          ['Kecepatan tanpa waktu', 'v² = v₀² + 2 × a × s'],
          ['Waktu saat v = 0', 't = −v₀/a (untuk a ≠ 0)'],
        ],
        symbols: [
          ['x₀', 'Posisi awal', 'm'],
          ['x', 'Posisi akhir', 'm'],
          ['s', 'Perpindahan', 'm'],
          ['v₀', 'Kecepatan awal', 'm/s'],
          ['v', 'Kecepatan akhir', 'm/s'],
          ['a', 'Percepatan', 'm/s²'],
          ['t', 'Waktu', 's'],
        ],
      },
      {
        id: 'grafik',
        title: 'Grafik GLBB',
        paragraphs: [
          'Grafik posisi terhadap waktu berbentuk parabola ketika percepatan tidak nol. Kemiringan sesaat grafik adalah kecepatan.',
          'Grafik kecepatan terhadap waktu berupa garis lurus dengan kemiringan a. Grafik percepatan terhadap waktu berupa garis horizontal; luas bertanda pada grafik a–t menyatakan perubahan kecepatan.',
        ],
      },
      {
        id: 'contoh-soal',
        title: 'Contoh soal GLBB',
        exampleId: 'glbb-motor',
      },
      {
        id: 'kesimpulan',
        title: 'Kesimpulan',
        paragraphs: ['Percepatan tetap membuat kecepatan berubah linear terhadap waktu. Periksa tanda arah dan hitung jarak per segmen bila benda berbalik arah.'],
      },
    ],
    simulation: { x0: 0, v0: 0, a: 2.5, t: 4 },
    animationCase: { x0: 0, v0: 0, a: 2.5, t: 4 },
  },
  parabola: {
    topic: 'parabola',
    short: 'PENGAYAAN',
    title: 'Gerak Parabola',
    canonicalTitle: 'Pengayaan: Gerak Parabola',
    intro: 'Gerak parabola menggabungkan GLB pada arah horizontal dan GLBB pada arah vertikal. Dalam model ideal, hambatan udara diabaikan dan gravitasi bernilai 9,8 m/s².',
    objectives: [
      'Menguraikan kecepatan awal menjadi komponen horizontal dan vertikal.',
      'Menentukan waktu ke puncak, tinggi maksimum, waktu di udara, dan jangkauan.',
      'Menjelaskan pengaruh sudut elevasi dan ketinggian awal terhadap lintasan.',
    ],
    sections: [
      {
        id: 'konsep',
        title: 'Gabungan GLB horizontal dan GLBB vertikal',
        paragraphs: [
          'Gerak parabola adalah gerak dua dimensi. Pada sumbu x, kecepatan konstan karena percepatan horizontal diabaikan. Pada sumbu y, percepatan gravitasi selalu mengarah ke bawah.',
          'Kedua komponen berlangsung pada waktu yang sama dan saling bebas dalam model tanpa hambatan udara. Lintasan gabungannya berbentuk parabola.',
        ],
        bullets: ['Arah y positif dipilih ke atas.', 'Kecepatan horizontal vₓ konstan.', 'Percepatan vertikal aᵧ = −g, dengan g bawaan 9,8 m/s².'],
      },
      {
        id: 'komponen',
        title: 'Komponen kecepatan awal dan sudut elevasi',
        paragraphs: [
          'Sudut elevasi θ diukur dari arah horizontal. Kecepatan awal v₀ diuraikan menggunakan trigonometri: komponen mendatar memakai cosinus dan komponen vertikal memakai sinus.',
          'Sudut 0° tetap valid jika ketinggian awal lebih dari nol. Pada h₀ = 0 dan θ = 0°, benda tidak naik dan model waktu terbang sampai tanah menjadi nol, sehingga kasus itu tidak digunakan sebagai lintasan parabola.',
        ],
        formulas: [['Komponen kecepatan', 'vₓ = v₀ cos θ;  v₀ᵧ = v₀ sin θ']],
        symbols: [
          ['v₀', 'Kecepatan awal', 'm/s'],
          ['vₓ', 'Kecepatan horizontal', 'm/s'],
          ['v₀ᵧ', 'Kecepatan vertikal awal', 'm/s'],
          ['θ', 'Sudut elevasi', '°'],
          ['g', 'Percepatan gravitasi', 'm/s²'],
        ],
      },
      {
        id: 'puncak',
        title: 'Waktu ke puncak dan tinggi maksimum',
        paragraphs: ['Di titik tertinggi, komponen kecepatan vertikal sesaat sama dengan nol. Komponen horizontal tetap ada, kecuali pada sudut 90°.'],
        formulas: [
          ['Waktu mencapai puncak', 'tₚ = v₀ᵧ/g'],
          ['Tinggi maksimum', 'hₘₐₖₛ = h₀ + v₀ᵧ²/(2g)'],
        ],
      },
      {
        id: 'waktu-jangkauan',
        title: 'Waktu di udara dan jangkauan',
        paragraphs: [
          'Waktu terbang dihitung saat posisi vertikal mencapai tanah (y = 0). Jangkauan adalah posisi horizontal saat itu.',
          'Untuk peluncuran dan pendaratan pada ketinggian yang sama, jangkauan maksimum ideal terjadi pada sudut 45°. Jika ketinggian awal berbeda dari tanah, sudut optimum dapat berubah.',
        ],
        formulas: [
          ['Waktu di udara', 'T = (v₀ᵧ + √(v₀ᵧ² + 2gh₀))/g'],
          ['Jangkauan', 'R = vₓ × T'],
          ['Posisi setiap saat', 'x = vₓt;  y = h₀ + v₀ᵧt − ½gt²'],
          ['Kecepatan vertikal setiap saat', 'vᵧ = v₀ᵧ − gt'],
          ['Laju saat menyentuh tanah', '|v| = √(vₓ² + vᵧ²)'],
        ],
      },
      {
        id: 'grafik',
        title: 'Grafik lintasan',
        paragraphs: [
          'Grafik y terhadap x memperlihatkan lintasan benda. Pada ilustrasi, sumbu x dan y memakai skala fisik yang sama sehingga bentuk lintasan tidak terdistorsi.',
          'Grafik posisi horizontal terhadap waktu berupa garis lurus. Posisi vertikal terhadap waktu berbentuk parabola terbuka ke bawah.',
        ],
      },
      {
        id: 'contoh-soal',
        title: 'Contoh soal gerak parabola',
        exampleId: 'parabola-football',
      },
      {
        id: 'kesimpulan',
        title: 'Kesimpulan',
        paragraphs: ['Pisahkan gerak pada sumbu x dan y, gunakan persamaan GLB untuk arah horizontal, dan GLBB untuk arah vertikal. Satukan kembali kedua posisi untuk memperoleh lintasan parabola.'],
      },
    ],
    simulation: { v0: 20, theta: 30, h0: 0, g: DEFAULT_GRAVITY },
    animationCase: { v0: 20, theta: 30, h0: 0, g: DEFAULT_GRAVITY },
  },
};

export const learningTopicOrder = Object.keys(learningTopics);

export function getAdjacentLearningTopic(topic, offset) {
  const index = learningTopicOrder.indexOf(topic);
  if (index < 0 || !Number.isInteger(offset)) return null;
  return learningTopicOrder[index + offset] || null;
}

export const physicsExamples = [
  {
    id: 'glb-escalator',
    topic: 'glb',
    title: 'Eskalator bergerak',
    description: 'Seorang penumpang berdiri di atas eskalator yang bergerak dengan kecepatan tetap.',
    known: [['Kecepatan', '0,5 m/s'], ['Waktu', '24 s']],
    question: 'Berapa jarak yang ditempuh eskalator selama waktu tersebut?',
    model: 'glb',
    params: { x0: 0, v: 0.5, t: 24 },
    simplification: 'Eskalator dianggap bergerak lurus dengan kecepatan tetap.',
  },
  {
    id: 'glb-train',
    topic: 'glb',
    title: 'Kereta melaju konstan',
    description: 'Sebuah kereta melaju pada lintasan lurus dengan kecepatan tetap selama dua menit.',
    known: [['Kecepatan', '25 m/s'], ['Waktu', '120 s']],
    question: 'Berapa jarak yang ditempuh kereta?',
    model: 'glb',
    params: { x0: 0, v: 25, t: 120 },
    simplification: 'Perubahan kecepatan dan bentuk lintasan diabaikan.',
  },
  {
    id: 'glbb-motor',
    topic: 'glbb',
    title: 'Motor mulai berjalan',
    description: 'Motor mulai dari keadaan diam lalu mengalami percepatan tetap.',
    known: [['Kecepatan awal', '0 m/s'], ['Percepatan', '2,5 m/s²'], ['Waktu', '4 s']],
    question: 'Tentukan kecepatan akhir dan perpindahan motor.',
    model: 'glbb',
    params: { x0: 0, v0: 0, a: 2.5, t: 4 },
    simplification: 'Percepatan dianggap tetap dan motor bergerak pada satu garis lurus.',
  },
  {
    id: 'glbb-mango',
    topic: 'glbb',
    title: 'Mangga jatuh',
    description: 'Mangga terlepas dari pohon dan jatuh bebas selama satu sekon.',
    known: [['Kecepatan awal', '0 m/s'], ['Percepatan gravitasi', '9,8 m/s²'], ['Waktu', '1 s']],
    question: 'Tentukan besar kecepatan dan jarak jatuh mangga.',
    model: 'glbb',
    params: { x0: 0, v0: 0, a: 9.8, t: 1 },
    simplification: 'Arah bawah positif dan hambatan udara diabaikan.',
  },
  {
    id: 'parabola-football',
    topic: 'parabola',
    title: 'Tendangan bola',
    description: 'Bola ditendang dari permukaan tanah dengan sudut elevasi tertentu.',
    known: [['Kecepatan awal', '20 m/s'], ['Sudut elevasi', '30°'], ['Ketinggian awal', '0 m'], ['Gravitasi', '9,8 m/s²']],
    question: 'Tentukan waktu di udara, tinggi maksimum, dan jangkauan bola.',
    model: 'parabola',
    params: { v0: 20, theta: 30, h0: 0, g: DEFAULT_GRAVITY },
    simplification: 'Bola dimodelkan sebagai titik dan hambatan udara diabaikan.',
  },
  {
    id: 'parabola-table',
    topic: 'parabola',
    title: 'Bola jatuh dari meja',
    description: 'Bola bergerak mendatar dari meja setinggi 0,8 meter dengan kecepatan 1,5 m/s.',
    known: [['Kecepatan awal horizontal', '1,5 m/s'], ['Sudut elevasi', '0°'], ['Ketinggian awal', '0,8 m'], ['Gravitasi', '9,8 m/s²']],
    question: 'Tentukan waktu sampai tanah dan jarak horizontal bola.',
    model: 'parabola',
    params: { v0: 1.5, theta: 0, h0: 0.8, g: DEFAULT_GRAVITY },
    simplification: 'Kecepatan awal vertikal nol dan hambatan udara diabaikan.',
  },
];
