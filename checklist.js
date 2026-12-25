/* ====== Daftar pemeriksaan (Permen PU 26/PRT/M/2008 & 20/PRT/M/2009) ======
   Setiap butir: id, nama, rek (rekomendasi bila K/T).
   Opsional: data:true (butir isian data, tanpa nilai B/K/T/N),
             fields (isian tunggal), rows (baris isian yang bisa ditambah).
   rows.fmt(r,i) -> [uraian, nilai, keterangan] untuk tabel PDF. */

const TITIK_TEKANAN = ['Titik terjauh dari rumah pompa','Titik tertinggi dari rumah pompa','Titik terdekat dari rumah pompa'];
const JENIS_DETEKTOR = ['Detektor asap (smoke detector)','Detektor panas laju kenaikan (rate of rise)','Detektor panas suhu tetap (fixed temperature)',
  'Detektor nyala api (flame detector)','Detektor gas','Detektor multi-sensor','Beam detector'];
const JENIS_POMPA = ['Pompa jockey','Pompa utama (elektrik)','Pompa cadangan (diesel)'];
const MEDIA_APAR = ['Powder / dry chemical (ABC)','CO2','Foam (AFFF)','Clean agent (HCFC-123 / Halotron)','Air (water)','Wet chemical'];
const JENIS_KHUSUS = ['Sistem gas FM-200 / HFC-227ea','Sistem gas CO2','Sistem gas Novec 1230','Sistem gas Inergen / IG-541',
  'Sistem aerosol','Kitchen hood suppression (wet chemical)','Sistem busa (foam)','Water mist'];
const MEDIA_KHUSUS = ['HFC-227ea (FM-200)','CO2','FK-5-1-12 (Novec 1230)','IG-541 (Inergen)','Aerosol','Wet chemical','Foam / busa','Air (water mist)','Dry chemical powder'];
const satuan = (v, u) => v === '' || v == null ? '' : String(v).replace('.', ',') + (u ? ' ' + u : '');

// I. KOMPONEN UTAMA: dipilih ADA / TIDAK ADA lebih dulu, rincian muncul jika ADA
const UTAMA = [
  { kode:'HDR', no:1, nama:'Sistem Hidran Kebakaran', wajib:true, fotoLbl:'Dokumentasi cek tekanan',
    rekTidak:'Sediakan sistem hidran kebakaran (pompa, persediaan air, hidran gedung, hidran pilar dan Siamese connection) sesuai ketentuan.',
    items:[
      { id:'HDR_JK', nama:'Pompa jockey', rek:'Perbaiki pompa jockey agar dapat menjaga tekanan sistem hidran secara otomatis.' },
      { id:'HDR_PU', nama:'Pompa utama', rek:'Perbaiki pompa utama hidran dan lakukan uji fungsi secara berkala.' },
      { id:'HDR_PC', nama:'Pompa cadangan', rek:'Perbaiki/sediakan pompa cadangan dan lakukan uji fungsi secara berkala.' },
      { id:'HDR4', nama:'Kapasitas reservoir / persediaan air pemadam', rek:'Penuhi kapasitas persediaan air pemadam sesuai kebutuhan sistem.',
        fields:[ {k:'kapasitas', l:'Kapasitas reservoir', t:'number', unit:'m³'}, {k:'hisap', l:'Jenis hisapan', t:'select', opts:['Hisapan positif','Hisapan negatif']} ] },
      { id:'HDR_RP', nama:'Ruang pompa dan panel kontrol pompa', rek:'Tata ruang pompa dan perbaiki panel kontrol pompa agar berfungsi otomatis.' },
      { id:'HDR5', nama:'Siamese connection / sambungan pemadam', rek:'Pasang/perbaiki Siamese connection pada lokasi yang mudah dijangkau mobil pemadam.' },
      { id:'HDR1', nama:'Hidran gedung (selang, nozzle, valve dll)', rek:'Lengkapi/perbaiki hidran gedung beserta kelengkapannya (selang, nozzle, valve) dan bebaskan dari penghalang.',
        fields:[ {k:'jumlah', l:'Jumlah hidran gedung', t:'number', unit:'titik'} ] },
      { id:'HDR2', nama:'Hidran pilar dan kelengkapannya', rek:'Pasang/perbaiki hidran pilar beserta kelengkapannya.',
        fields:[ {k:'jumlah', l:'Jumlah hidran pilar', t:'number', unit:'unit'} ] },
      { id:'HDR6', nama:'Uji tekanan sistem hidran', rek:'Lakukan pengujian tekanan sistem hidran secara berkala hingga tekanan memenuhi ketentuan dan catat dalam log book.',
        rows:{ lbl:'Titik uji', add:'Tambah titik uji tekanan', bawaan:'titik', init:[{titik:TITIK_TEKANAN[0]},{titik:TITIK_TEKANAN[2]}],
          cols:[ {k:'titik', l:'Titik pengukuran', t:'select', opts:TITIK_TEKANAN, full:1}, {k:'pompa', l:'Jenis pompa yang bekerja', t:'combo', opts:'pompa', full:1},
            {k:'tekanan', l:'Tekanan keluar', t:'number', unit:'bar'}, {k:'lokasi', l:'Lokasi titik uji', t:'text', ph:'mis. Lt 8 tangga timur'} ],
          fmt:r => [(r.titik || 'Titik uji') + (r.pompa ? ' - ' + r.pompa : ''), satuan(r.tekanan, 'bar'), r.lokasi || ''] } }
    ]},
  { kode:'SPR', no:2, nama:'Sistem Pemercik Otomatis (Sprinkler)', wajib:true, fotoLbl:null,
    rekTidak:'Pasang sistem pemercik otomatis (sprinkler) sesuai ketentuan untuk fungsi dan klasifikasi bangunan.',
    items:[
      { id:'SPR1', nama:'Kepala sprinkler (kondisi, jarak, tidak tertutup, terhalang atau dicat)', rek:'Ganti/perbaiki kepala sprinkler yang rusak, tertutup atau terhalang.',
        fields:[ {k:'area', l:'Area yang diproteksi', t:'text', ph:'mis. seluruh lantai / basement', full:1} ] },
      { id:'SPR3', nama:'Alarm aliran (alarm gong / flow switch)', rek:'Perbaiki alarm aliran (alarm gong / flow switch) agar berfungsi.' },
      { id:'SPR5', nama:'Uji fungsi (inspector test valve)', fotoLbl:'Dokumentasi uji fungsi', rek:'Lakukan uji fungsi sistem sprinkler secara berkala dan catat dalam log book.' }
    ]},
  { kode:'DET', no:3, nama:'Sistem Deteksi Otomatis dan Alarm Kebakaran', wajib:true, fotoLbl:null,
    rekTidak:'Pasang sistem deteksi otomatis dan alarm kebakaran (detektor, titik panggil manual, alarm dan panel kontrol) sesuai ketentuan.',
    items:[
      { id:'DET1', nama:'Detektor kebakaran terpasang dan berfungsi', rek:'Pasang/ganti detektor kebakaran yang rusak dan lakukan uji fungsi berkala.',
        rows:{ lbl:'Jenis detektor', add:'Tambah jenis detektor', init:[{}],
          cols:[ {k:'jenis', l:'Jenis detektor terpasang', t:'combo', opts:'detektor', full:1}, {k:'jumlah', l:'Jumlah', t:'number', unit:'unit'} ],
          fmt:r => [r.jenis || 'Detektor', satuan(r.jumlah, 'unit'), ''] } },
      { id:'DET2', nama:'Titik panggil manual (manual call point)', rek:'Pasang/perbaiki titik panggil manual pada jalur evakuasi.' },
      { id:'DET3', nama:'Bel / sirene / lampu strobe alarm', rek:'Pasang/perbaiki bel, sirene dan lampu strobe agar terdengar dan terlihat di seluruh area.' },
      { id:'DET4', nama:'Panel kontrol alarm kebakaran (MCFA/FACP) normal tanpa fault', rek:'Perbaiki panel kontrol alarm kebakaran hingga normal (tanpa fault/trouble).' },
      { id:'DET5', nama:'Uji fungsi sistem deteksi dan alarm kebakaran', rek:'Perbaiki titik yang tidak berfungsi dan lakukan uji fungsi sistem deteksi dan alarm secara berkala.',
        rows:{ lbl:'Titik uji', add:'Tambah titik uji', init:[{}], foto:'Dokumentasi pengecekan detektor',
          cols:[ {k:'lokasi', l:'Lokasi titik uji', t:'text', ph:'mis. Lobby lt 1, detektor asap', full:1}, {k:'hasil', l:'Hasil uji', t:'select', opts:['Berfungsi','Tidak berfungsi']},
            {k:'ket', l:'Keterangan / kondisi lapangan', t:'text', ph:'mis. detektor tidak merespons, kabel putus', full:1, jika:['hasil','Tidak berfungsi']} ],
          fmt:(r,i) => ['Titik uji ' + (i+1) + (r.lokasi ? ' (' + r.lokasi + ')' : ''), r.hasil || '', r.hasil === 'Tidak berfungsi' ? (r.ket || '') : ''],
          temuan:r => r.hasil === 'Tidak berfungsi' } }
    ]},
  { kode:'APAR', no:4, nama:'Alat Pemadam Api Portable', wajib:true, fotoLbl:null,
    rekTidak:'Sediakan alat pemadam api portable dengan jenis media dan jumlah sesuai klasifikasi bahaya dan luas bangunan.',
    items:[
      { id:'APAR_MD', data:true, nama:'Jenis media dan jumlah', total:{k:'jumlah', unit:'unit'},
        rows:{ lbl:'Jenis media', add:'Tambah jenis media', init:[{}],
          cols:[ {k:'media', l:'Jenis media', t:'combo', opts:'mediaApar', full:1}, {k:'ukuran', l:'Ukuran', t:'text', ph:'mis. 6 kg'}, {k:'jumlah', l:'Jumlah', t:'number', unit:'unit'} ],
          fmt:r => [[r.media, r.ukuran].filter(Boolean).join(' ') || 'Media', satuan(r.jumlah, 'unit'), ''] } },
      { id:'APAR_LS', nama:'Jumlah sesuai dengan luas bangunan', rek:'Tambahkan alat pemadam api portable hingga jumlahnya sesuai dengan luas bangunan dan klasifikasi bahaya.' },
      { id:'APAR_SNI', nama:'Berstandar SNI', rek:'Gunakan alat pemadam api portable yang berstandar SNI.' },
      { id:'APAR_KK', nama:'Jarum manometer di area hijau, penempatan, dan kartu kendali', rek:'Isi ulang/ganti alat pemadam api portable yang jarum manometernya tidak di area hijau, tempatkan pada lokasi yang mudah dijangkau dengan jarak dan tinggi pemasangan sesuai ketentuan, serta lengkapi kartu kendali pemeriksaan berkala.' },
      { id:'APAR5', nama:'Kesesuaian jenis media dengan klasifikasi bahaya', rek:'Sesuaikan jenis media alat pemadam api portable dengan klasifikasi bahaya kebakaran di setiap area.' }
    ]},
  { kode:'KHS', no:5, nama:'Alat Pemadam Api Khusus', wajib:false, fotoLbl:'Dokumentasi alat pemadam api khusus',
    rekTidak:'Sediakan alat pemadam api khusus pada ruang berisiko tinggi (ruang server, panel listrik, dapur, dll.) sesuai ketentuan.',
    items:[
      { id:'KHS_U', data:true, nama:'Jenis, media dan kapasitas',
        rows:{ lbl:'Unit', add:'Tambah unit', init:[{}],
          cols:[ {k:'jenis', l:'Jenis', t:'combo', opts:'jenisKhusus', full:1}, {k:'media', l:'Media', t:'combo', opts:'mediaKhusus', full:1},
                 {k:'kapasitas', l:'Kapasitas', t:'text', ph:'mis. 45 kg'}, {k:'lokasi', l:'Lokasi / ruang', t:'text'} ],
          fmt:r => [[r.jenis, r.media && 'media ' + r.media].filter(Boolean).join(', ') || 'Unit', r.kapasitas || '', r.lokasi || ''] } },
      { id:'KHS1', nama:'Kondisi tabung, tekanan dan instalasi', rek:'Perbaiki/isi ulang tabung dan instalasi alat pemadam api khusus.' },
      { id:'KHS2', nama:'Panel kontrol / sistem aktivasi (otomatis dan manual)', rek:'Perbaiki panel kontrol dan sistem aktivasi alat pemadam api khusus.' },
      { id:'KHS3', nama:'Tanda peringatan dan prosedur pada ruang yang diproteksi', rek:'Pasang tanda peringatan dan prosedur operasi pada ruang yang diproteksi.' },
      { id:'KHS4', nama:'Riwayat pemeliharaan / uji fungsi', rek:'Lakukan pemeliharaan dan uji fungsi berkala oleh pihak yang kompeten.' }
    ]}
];

// II–III. PEMERIKSAAN LAINNYA (B / K / T / N/A)
const LAIN = [
  { kode:'EV', romawi:'II', nama:'Sarana Penyelamatan Jiwa', items:[
    { id:'EV1', kritis:1, nama:'Tangga darurat (tertutup, tahan api, bebas hambatan)', rek:'Sediakan/perbaiki tangga darurat yang tertutup, tahan api, bebas barang dan dilengkapi pegangan.',
      fields:[ {k:'jumlah', l:'Jumlah tangga darurat', t:'number', unit:'unit'} ] },
    { id:'EV2', kritis:1, nama:'Pintu darurat (tahan api, membuka ke arah evakuasi, menutup sendiri, tidak terkunci)', rek:'Ganti/perbaiki pintu darurat agar tahan api, membuka searah evakuasi, menutup sendiri dan tidak dikunci.' },
    { id:'EV3', kritis:1, nama:'Koridor / jalur evakuasi bebas hambatan', rek:'Bebaskan jalur evakuasi dari barang/penghalang dan pertahankan lebar efektif jalur.' },
    { id:'EV4', nama:'Tanda arah dan tanda EXIT (menyala, terlihat)', rek:'Pasang/perbaiki tanda EXIT dan petunjuk arah evakuasi yang menyala dan mudah terlihat.' },
    { id:'EV5', nama:'Lampu darurat / pencahayaan darurat di tangga darurat', rek:'Pasang/perbaiki lampu darurat di tangga darurat dan jalur evakuasi.' },
    { id:'EV6', nama:'Denah evakuasi dan titik kumpul (assembly point)', rek:'Pasang denah evakuasi di setiap lantai dan tetapkan titik kumpul yang aman dan bertanda.' },
    { id:'AK1', kritis:1, nama:'Akses jalan mobil pemadam (lebar, perkerasan, bebas hambatan)', rek:'Sediakan/bebaskan akses mobil pemadam kebakaran sesuai ketentuan.' },
    { id:'AK2', nama:'Sistem pengendalian asap (exhaust, pressurized fan tangga)', rek:'Pasang/perbaiki sistem pengendalian asap dan pressurized fan pada tangga kebakaran.' },
    { id:'AK3', nama:'Lift kebakaran', rek:'Sediakan/perbaiki lift kebakaran sesuai ketentuan bangunan tinggi.' }
  ]},
  { kode:'MK', romawi:'III', nama:'Manajemen Keselamatan Kebakaran Gedung', items:[
    { id:'MK1', nama:'MKKG / ERT (Emergency Response Team)', rek:'Bentuk dan tetapkan MKKG / ERT secara tertulis beserta struktur dan uraian tugasnya.' },
    { id:'MK2', nama:'Rencana tindak darurat kebakaran (SOP)', rek:'Susun dan sosialisasikan rencana tindak darurat kebakaran (SOP).' },
    { id:'MK3', nama:'Pelatihan dan simulasi evakuasi berkala', rek:'Laksanakan pelatihan pemadaman awal dan simulasi evakuasi minimal sekali setahun.' },
    { id:'MK4', nama:'Pemeliharaan sistem proteksi dan log book', rek:'Lakukan pemeliharaan sistem proteksi kebakaran secara berkala dan catat dalam log book.' }
  ]}
];
LAIN.forEach(g => g.items.forEach(i => i.kritis = !!i.kritis));

// indeks butir: id -> { it, u (komponen utama) | g (kelompok lain) }
const ITEM = {};
UTAMA.forEach(u => u.items.forEach(it => ITEM[it.id] = { it, u }));
LAIN.forEach(g => g.items.forEach(it => ITEM[it.id] = { it, g }));

// baris data sebuah butir: [uraian, nilai, keterangan] dari fields & rows yang terisi
function dataBaris(it, x, untukTemuan){
  x = x || {}; const out = [];
  (it.fields || []).forEach(f => { const v = (x.f || {})[f.k]; if (v !== undefined && v !== '') out.push([f.l, satuan(v, f.unit), '']); });
  if (it.rows) (x.rows || []).forEach((r, i) => { if (barisIsi(it, r) && !(untukTemuan && it.rows.temuan && !it.rows.temuan(r))) out.push(it.rows.fmt(r, i)); });
  if (it.total && !untukTemuan) { const n = (x.rows || []).reduce((a, r) => a + (+String(r[it.total.k] || '').replace(',', '.') || 0), 0); if (n) out.push(['Jumlah seluruhnya', satuan(n, it.total.unit), '']); }
  return out;
}
// baris dianggap terisi bila ada nilai selain pilihan bawaan (mis. titik pengukuran yang sudah terisi otomatis)
const barisIsi = (it, r) => it.rows.cols.some(c => c.k !== (it.rows.bawaan || '') && r[c.k] !== undefined && r[c.k] !== '') || !!(r.fotos && r.fotos.length);
const barisTeks = b => b[0] + (b[1] ? ': ' + b[1] : '') + (b[2] ? ' (' + b[2] + ')' : '');

const NILAI = { B:{label:'Baik / Sesuai'}, K:{label:'Kurang / Perlu Perbaikan'}, T:{label:'Tidak Ada / Tidak Berfungsi'}, N:{label:'Tidak Dipersyaratkan'} };

const DASAR_HUKUM_DEFAULT = [
  'Peraturan Daerah Kotamadya Tingkat II Semarang Nomor 2 Tahun 1994 Tentang Penanggulangan Bahaya Kebakaran dalam wilayah Kotamadya Daerah Tingkat II Semarang;',
  'Peraturan Daerah Kota Semarang Nomor 5 Tahun 2009 Tentang Bangunan Gedung;',
  'Peraturan Menteri Pekerjaan Umum (PU) Nomor 26 Tahun 2008 Tentang Persyaratan Teknis Sistem Proteksi Kebakaran pada Bangunan Gedung dan Lingkungan; serta',
  'Peraturan Menteri Perindustrian Nomor 17 Tahun 2024 Tentang Pemberlakuan Standar Nasional Indonesia Untuk Alat Pemadam Api Portabel Secara Wajib.'
].join('\n');
const DASAR_VERSI = 2;
// rekomendasi yang selalu dicantumkan (bisa diubah di Pengaturan → Isi BAP)
const REK_WAJIB_DEFAULT = [
  'Melakukan kegiatan perawatan dan pemeliharaan peralatan proteksi kebakaran yang ada secara berkala dan rutin dilaksanakan, dan dituangkan pada label pemeriksaan; dan',
  'Melakukan Pelatihan untuk meningkatkan kesadaran dan kesiapsiagaan dalam pencegahan kebakaran.'
].join('\n');

