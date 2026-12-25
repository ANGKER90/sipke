/* ====== Pembuat PDF Berita Acara Pemeriksaan ====== */
const BULAN_ID = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const HARI_ID = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
function terbilang(n){
  const a=['','Satu','Dua','Tiga','Empat','Lima','Enam','Tujuh','Delapan','Sembilan','Sepuluh','Sebelas'];
  n=Math.floor(n);
  if(n<12) return a[n];
  if(n<20) return terbilang(n-10)+' Belas';
  if(n<100) return terbilang(n/10)+' Puluh'+(n%10?' '+terbilang(n%10):'');
  if(n<200) return 'Seratus'+(n-100?' '+terbilang(n-100):'');
  if(n<1000) return terbilang(n/100)+' Ratus'+(n%100?' '+terbilang(n%100):'');
  if(n<2000) return 'Seribu'+(n-1000?' '+terbilang(n-1000):'');
  if(n<1e6) return terbilang(n/1000)+' Ribu'+(n%1000?' '+terbilang(n%1000):'');
  return String(n);
}
const pTgl = s => { const p = String(s||'').split('-').map(Number); return p.length===3 ? new Date(p[0],p[1]-1,p[2]) : null; };
const tglPanjang = s => { const d = pTgl(s); return d ? d.getDate()+' '+BULAN_ID[d.getMonth()]+' '+d.getFullYear() : '-'; };
// font standar PDF hanya mendukung Latin-1
const clean = s => String(s==null?'':s).replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[—–]/g,'-').replace(/≥/g,'>=').replace(/≤/g,'<=')
  .replace(/²/g,'2').replace(/…/g,'...').replace(/•/g,'-').replace(/[^\x09\x0A\x0D\x20-\xFF]/g,'');
const imgFmt = d => /^data:image\/png/i.test(d) ? 'PNG' : 'JPEG';

async function buatPDF(r){
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit:'mm', format:'a4' });
  const S = SET, g = r.gedung || {}, W = 210, M = 20, CW = W - 2*M, BOTTOM = 278;
  const RED = [183,28,28];
  const U = r.utama || {}, I = r.items || {}, H = r.hasil || hitung(r);
  const INSTANSI = S.namaInstansi || 'Dinas Pemadam Kebakaran dan Penyelamatan';
  let y = 20;
  const need = h => { if (y + h > BOTTOM) { doc.addPage(); y = 20; } };
  const font = (st, sz) => { doc.setFont('helvetica', st||'normal'); doc.setFontSize(sz||10.5); };

  // satu baris rata kanan-kiri (spasi antar kata diatur manual)
  const lineJustify = (l, x, w) => {
    const words = l.trim().split(/\s+/);
    if (words.length < 2) { doc.text(l.trim(), x, y); return; }
    const tot = words.reduce((a, s) => a + doc.getTextWidth(s), 0), gap = (w - tot) / (words.length - 1);
    if (gap > doc.getTextWidth(' ') * 5) { doc.text(l.trim(), x, y); return; }
    let cx = x; words.forEach(s => { doc.text(s, cx, y); cx += doc.getTextWidth(s) + gap; });
  };
  // paragraf: rata kanan-kiri (kecuali baris terakhir), pindah halaman otomatis
  const para = (txt, o = {}) => {
    font(o.style, o.size); const lh = o.lh || (o.size||10.5) * 0.47;
    const x0 = M + (o.indent||0), w = CW - (o.indent||0), fi = o.first || 0;
    String(clean(txt)).split('\n').forEach(seg => {
      let lines = doc.splitTextToSize(seg, w - fi);
      if (fi && lines.length > 1) { const rest = seg.substring(seg.indexOf(lines[0]) + lines[0].length).trim(); lines = [lines[0]].concat(doc.splitTextToSize(rest, w)); }
      lines.forEach((l, i) => { need(lh); const xi = x0 + (i === 0 ? fi : 0), wi = w - (i === 0 ? fi : 0);
        if (o.align === 'center') doc.text(l, W/2, y, {align:'center'});
        else if (o.align === 'right') doc.text(l, W-M, y, {align:'right'});
        else if (o.align === 'left' || i === lines.length - 1) doc.text(l, xi, y);
        else lineJustify(l, xi, wi);
        y += lh; });
    });
    y += (o.after == null ? 1.5 : o.after);
  };
  // daftar bernomor: nomor menggantung, teks rata kanan-kiri, baris keterangan menjorok,
  // baris kosong menjadi jarak antar butir
  const daftar = (txt, o = {}) => {
    const size = o.size || 10, lh = size * 0.47, ind = o.indent || 0, numW = 7, sub = 3.5;
    font('normal', size);
    let adaNomor = false;
    String(clean(txt)).split('\n').forEach(raw => {
      if (!raw.trim()) { y += o.gap || 2.2; return; }
      const m = raw.match(/^\s*(\d+|[a-z])[.)]\s+(.*)$/);
      let x0, teks;
      if (m) { adaNomor = true; need(lh); doc.text(m[1] + '.', M + ind, y); x0 = M + ind + numW; teks = m[2]; }
      else if (adaNomor) { x0 = M + ind + numW + (/^\s+/.test(raw) ? sub : 0); teks = raw.trim(); }
      else { x0 = M + ind; teks = raw.trim(); }
      const w = W - M - x0, lines = doc.splitTextToSize(teks, w);
      lines.forEach((l, i) => { need(lh); if (i === lines.length - 1) doc.text(l, x0, y); else lineJustify(l, x0, w); y += lh; });
      y += o.after == null ? 0.8 : o.after;
    });
    y += 1;
  };
  const judul = t => { need(14); y += 3.5; para(t, {style:'bold', size:10.5, align:'left', after:1.6}); };
  const table = opt => { doc.autoTable(Object.assign({ startY:y, margin:{left:M, right:M, top:20, bottom:19}, theme:'grid',
      styles:{ fontSize:8.8, cellPadding:1.6, lineColor:[150,150,150], lineWidth:0.15, textColor:20, overflow:'linebreak' },
      headStyles:{ fillColor:RED, textColor:255, fontStyle:'bold' } }, opt)); y = doc.lastAutoTable.finalY + 5.5; };
  const wajib = (u, s) => s.wajib === undefined ? u.wajib : s.wajib;

  // ---- Judul (tanpa kop surat) ----
  const JUDUL = 'BERITA ACARA PEMERIKSAAN SEMENTARA';
  font('bold', 13); doc.text(JUDUL, W/2, y, {align:'center'});
  const tw = doc.getTextWidth(JUDUL); doc.setLineWidth(0.3); doc.line(W/2-tw/2, y+0.8, W/2+tw/2, y+0.8);
  y += 5.5; para('SISTEM PROTEKSI KEBAKARAN PADA BANGUNAN GEDUNG', {style:'bold', size:10.5, align:'center', after:0.5});
  para('Nomor : ' + r.noBap, {size:10.5, align:'center', after:5});

  // ---- Dasar: kolom label "Dasar :", butir berhuruf a. b. c. menggantung, rata kanan-kiri ----
  const dasar = String(S.dasarHukum||'').split('\n').map(s => s.replace(/^\s*([a-z]|\d+)[.)]\s*/i, '').trim()).filter(Boolean);
  const pm = r.permohonan || {};
  if (pm.no || pm.pemohon) dasar.push('Surat Permohonan Pemeriksaan' + (pm.pemohon ? ' dari ' + pm.pemohon : '') + (pm.no ? ' Nomor ' + pm.no : '') + (pm.tgl ? ' tanggal ' + tglPanjang(pm.tgl) : '') + ';');
  if (r.dasar) dasar.push('Surat Tugas Nomor ' + r.dasar + '.');
  // tiap butir diakhiri ";", butir sebelum terakhir "; serta", butir terakhir titik (sesuai format BAP)
  const nD = dasar.length;
  dasar.forEach((t, i) => { const b = t.replace(/\s*[;,.]?\s*(\bserta|\bdan)?\s*[;,.]?\s*$/i, '');
    dasar[i] = b + (i === nD - 1 ? '.' : i === nD - 2 ? '; serta' : ';'); });
  {
    const sz = 10.5, lh = sz * 0.47, xC = M + 17, xL = M + 21, xT = M + 28, wT = W - M - xT;
    need(lh); font('bold', sz); doc.text('Dasar', M, y); doc.text(':', xC, y);
    dasar.forEach((t, i) => {
      font('normal', sz); need(lh); doc.text(String.fromCharCode(97 + i) + '.', xL, y);
      const lines = doc.splitTextToSize(clean(t), wT);
      lines.forEach((l, j) => { need(lh); if (j === lines.length - 1) doc.text(l, xT, y); else lineJustify(l, xT, wT); y += lh; });
      y += 1.6;
    });
  }
  y += 3;

  // ---- Pembuka ----
  const dt = pTgl(r.tanggal);
  para('Pada hari ini ' + HARI_ID[dt.getDay()] + ' tanggal ' + terbilang(dt.getDate()) + ' bulan ' + BULAN_ID[dt.getMonth()] +
    ' tahun ' + terbilang(dt.getFullYear()) + ' (' + tglPanjang(r.tanggal) + ')' + (r.jam ? ' pukul ' + r.jam + ' WIB' : '') + ', ' + INSTANSI +
    ' telah melakukan pemeriksaan sistem proteksi kebakaran pada bangunan gedung dengan data sebagai berikut:', {size:10.5, first:12, after:2.5});
  const pw = r.perwakilan || {};
  const m2 = v => v ? (/m/i.test(v) ? v : v + ' m2') : '';
  const info = [['Nama Bangunan', g.nama], ['Fungsi Bangunan', g.fungsi], ['Alamat', g.alamat], ['Kecamatan', g.wilayah],
    ['Luas Lahan', m2(g.luasLahan)], ['Luas Bangunan', m2(g.luas)], ['Jumlah Lantai', g.lantai ? g.lantai + (/lantai/i.test(g.lantai) ? '' : ' Lantai') : ''],
    ['Nama Penanggung Jawab', pw.nama ? pw.nama + (pw.jabatan ? ' (' + pw.jabatan + ')' : '') : ''], ['Nomor Telepon', g.telp], ['Titik Koordinat', r.koordinat]]
    .filter(x => x[1]).map(x => [x[0], ':', clean(x[1])]);
  table({ theme:'plain', body: info, margin:{left:M+8, right:M, top:20, bottom:19}, styles:{fontSize:10.5, cellPadding:{top:1.1, bottom:1.1, left:0, right:1}},
    columnStyles:{0:{cellWidth:50, fontStyle:'bold'}, 1:{cellWidth:4}} });
  y += 1;

  // ---- A. Hasil pemeriksaan ----
  judul('A. HASIL PEMERIKSAAN');
  const pad = l => ({ top:1.5, bottom:1.5, right:1.6, left:l });
  const grp = t => [{content:t, colSpan:4, styles:{fontStyle:'bold', fillColor:[238,238,238]}}];
  const subRows = (it, x, lv) => dataBaris(it, x).map(b => ['', {content:clean('- ' + b[0]), styles:{cellPadding:pad(lv), fontSize:8.4, textColor:60}},
    {content:clean(b[1]), styles:{fontSize:8.4}}, {content:clean(b[2]), styles:{fontSize:8.4}}]);
  const body = [grp('I. KOMPONEN UTAMA - ALAT PROTEKSI KEBAKARAN')];
  const kode = v => v ? (v === 'N' ? 'N/A' : v) : '-';
  UTAMA.forEach(u => {
    const s = U[u.kode] || {};
    const status = s.ada === 'Y' ? 'ADA' : s.ada === 'N' ? 'TIDAK ADA' : '-';
    body.push([{content:String(u.no), styles:{fontStyle:'bold'}}, {content:clean(u.nama), styles:{fontStyle:'bold'}}, status,
      s.ada === 'N' && !wajib(u, s) ? 'Tidak dipersyaratkan' : '']);
    if (s.ada !== 'Y') return;
    let n = 0;
    u.items.forEach(it => { const x = I[it.id] || {}, sub = subRows(it, x, 9);
      if (it.data && !sub.length && !x.note && !(x.fotos||[]).length) return;
      body.push([u.no + '.' + (++n), {content:clean(it.nama), styles:{cellPadding:pad(4)}}, it.data ? '' : kode(x.v), clean(x.note||'')]);
      sub.forEach(rw => body.push(rw)); });
  });
  LAIN.forEach(gr => {
    body.push(grp(gr.romawi + '. ' + clean(gr.nama.toUpperCase())));
    gr.items.forEach((it, i) => { const x = I[it.id] || {};
      body.push([String(i+1), clean(it.nama), kode(x.v), clean(x.note||'')]);
      subRows(it, x, 6).forEach(rw => body.push(rw)); });
  });
  table({ head:[['No','Komponen yang Diperiksa','Hasil','Keterangan']], body,
    columnStyles:{0:{cellWidth:11, halign:'center'}, 1:{cellWidth:76}, 2:{cellWidth:25, halign:'center'}},
    didParseCell: d => { if (d.section==='head' && d.column.index===2) d.cell.styles.halign = 'center';
      if (d.section==='body' && d.column.index===2) { const t = String(d.cell.raw && d.cell.raw.content != null ? d.cell.raw.content : d.cell.raw || '');
      const bold = c => { d.cell.styles.textColor = c; d.cell.styles.fontStyle = 'bold'; };
      if (t === 'TIDAK ADA' || t === 'T' || t === 'Tidak berfungsi') bold([198,40,40]);
      else if (t === 'K') bold([230,100,0]);
      else if (t === 'ADA' || t === 'B') bold([46,125,50]);
      else if (t === 'N/A') bold([96,110,125]);
      else if (t === 'Berfungsi') d.cell.styles.textColor = [46,125,50]; } } });
  y -= 1.6; need(5); font('italic', 8); doc.setTextColor(90);
  doc.text('B = Baik / Sesuai;   K = Kurang / Perlu Perbaikan;   T = Tidak Ada / Tidak Berfungsi;   N/A = Tidak Dipersyaratkan', M, y);
  doc.setTextColor(0); y += 4;

  judul('B. TEMUAN');
  daftar(r.temuan || 'Tidak terdapat temuan.', {gap:2.6});
  judul('C. REKOMENDASI');
  daftar(r.rekomendasi || '-');
  if (r.batasPerbaikan)
    para('Tindak lanjut atas rekomendasi hasil pemeriksaan proteksi kebakaran agar dilaksanakan oleh pemilik/pengelola bangunan gedung paling lambat tanggal ' +
      tglPanjang(r.batasPerbaikan) + ' dan dilaporkan kepada ' + INSTANSI + ', sebagai dasar dan acuan diterbitkannya Surat Keterangan Layak Operasional.', {size:10});
  if (r.catatan) { judul('Catatan'); daftar(r.catatan); }

  // ---- D. Kesimpulan (tanpa penetapan memenuhi / tidak memenuhi persyaratan) ----
  judul('D. KESIMPULAN');
  const adaL = UTAMA.filter(u => (U[u.kode]||{}).ada === 'Y').map(u => singkatNama(u.nama));
  const tdkL = UTAMA.filter(u => (U[u.kode]||{}).ada === 'N' && wajib(u, U[u.kode])).map(u => singkatNama(u.nama));
  let ks = 'Berdasarkan hasil pemeriksaan sementara di lapangan';
  ks += adaL.length ? ', komponen utama proteksi kebakaran yang tersedia meliputi ' + gabung(adaL) : ', belum terdapat komponen utama proteksi kebakaran yang tersedia';
  ks += tdkL.length ? ', sedangkan yang dipersyaratkan namun belum tersedia meliputi ' + gabung(tdkL) + '.' : '.';
  ks += H.temuan ? ' Terdapat ' + H.temuan + ' (' + terbilang(H.temuan).toLowerCase() + ') temuan yang perlu ditindaklanjuti oleh pemilik/pengelola bangunan gedung sebagaimana tercantum pada huruf C.'
    : ' Tidak ditemukan ketidaksesuaian pada komponen yang diperiksa.';
  ks += ' Hasil pemeriksaan sementara ini akan dievaluasi lebih lanjut.';
  para(ks, {size:10, after:3});

  // ---- E. Susunan tim pemeriksa ----
  const pet = (r.petugas||[]).filter(p => p.nama);
  judul('E. SUSUNAN TIM PEMERIKSA');
  table({ head:[['No','Nama','NIP','Kedudukan dalam Tim']], body: pet.map((p,i) => [i+1, clean(p.nama), p.nip || nipOf(p.nama) || '-', i === 0 ? 'Ketua Tim' : 'Petugas Pemeriksa']),
    columnStyles:{0:{cellWidth:10, halign:'center'}, 2:{cellWidth:45}, 3:{cellWidth:38}} });

  // penutup, tanggal & tanda tangan selalu dalam satu halaman
  need(62);
  para('Demikian Berita Acara Pemeriksaan Sementara ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.', {size:10, after:3});

  // ---- Tanda tangan: penanggung jawab bangunan & ketua tim ----
  para((S.kota || '') + ', ' + tglPanjang(r.tanggal), {align:'right', size:10, after:2});
  const cL = M + CW*0.25, cR = M + CW*0.75;
  font('bold', 10); doc.text('Penanggung Jawab Bangunan Gedung', cL, y, {align:'center'}); doc.text('Ketua Tim Pemeriksa', cR, y, {align:'center'});
  y += 3;
  const blokTtd = (cx, nama, ket, ttd) => {
    if (ttd) { try { doc.addImage(ttd, 'PNG', cx-22, y, 44, 17.6); } catch(e){} }
    font('bold', 10); const nm = clean(nama || '(...............................)'); doc.text(nm, cx, y+22, {align:'center'});
    const w = doc.getTextWidth(nm); doc.setLineWidth(0.2); doc.line(cx-w/2, y+22.7, cx+w/2, y+22.7);
    if (ket) { font('normal', 9); doc.text(clean(ket), cx, y+26.5, {align:'center'}); }
  };
  const ketua = pet[0] || {}, nipK = ketua.nip || nipOf(ketua.nama);
  blokTtd(cL, pw.nama, pw.jabatan, pw.ttd);
  blokTtd(cR, ketua.nama, nipK ? 'NIP. ' + nipK : '', (r.ttdKetua||{}).ttd);
  y += 32;

  // ---- Lampiran foto ----
  const fotos = [];
  UTAMA.forEach(u => { const s = U[u.kode] || {};
    (s.fotos||[]).forEach(f => fotos.push({ fid:f.fid, cap: u.no + '. ' + singkatNama(u.nama) + ' - ' + (u.fotoLbl || 'Dokumentasi') + (s.ada === 'N' ? ' (tidak ada)' : '') }));
    if (s.ada === 'Y') { let n = 0; u.items.forEach(it => { const x = I[it.id] || {}; if (it.data && !dataBaris(it, x).length && !x.note && !(x.fotos||[]).length) return; n++;
      (x.fotos||[]).forEach(f => fotos.push({ fid:f.fid, cap: u.no + '.' + n + ' ' + singkatNama(it.nama) }));
      if (it.rows && it.rows.foto) (x.rows||[]).forEach((rw, i) => ((rw||{}).fotos||[]).forEach(f => fotos.push({ fid:f.fid,
        cap: u.no + '.' + n + ' ' + it.rows.foto + ' - ' + it.rows.lbl + ' ' + (i+1) + (rw.lokasi ? ' (' + rw.lokasi + ')' : '') + (rw.hasil ? ': ' + rw.hasil : '') }))); }); } });
  LAIN.forEach(gr => gr.items.forEach(it => ((I[it.id]||{}).fotos||[]).forEach(f => fotos.push({ fid:f.fid, cap: gr.romawi + ' - ' + singkatNama(it.nama) }))));
  (r.fotos||[]).forEach(f => fotos.push({ fid:f.fid, cap: f.caption || 'Dokumentasi' }));
  if (fotos.length) {
    doc.addPage(); y = 20;
    para('LAMPIRAN DOKUMENTASI PEMERIKSAAN', {style:'bold', size:12, align:'center', after:0.5});
    para(g.nama + ' - ' + tglPanjang(r.tanggal) + ' - No. ' + r.noBap, {size:9, align:'center', after:4});
    const cw = (CW - 6) / 2, ch = 62, rowH = ch + 11;
    let col = 0;
    for (const f of fotos) {
      const im = await fotoGet(f.fid);
      if (col === 0 && y + rowH > BOTTOM + 5) { doc.addPage(); y = 20; }
      const x = M + col * (cw + 6);
      if (im) { const sc = Math.min(cw / im.w, ch / im.h), iw = im.w * sc, ih = im.h * sc;
        try { doc.addImage(im.data, 'JPEG', x + (cw - iw)/2, y + (ch - ih)/2, iw, ih); } catch(e){} }
      doc.setDrawColor(200); doc.setLineWidth(0.2); doc.rect(x, y, cw, ch); doc.setDrawColor(0);
      font('italic', 8); doc.splitTextToSize(clean(f.cap), cw).slice(0,2).forEach((l,i) => doc.text(l, x + cw/2, y + ch + 4 + i*3.4, {align:'center'}));
      col = 1 - col; if (col === 0) y += rowH;
    }
  }

  // ---- Footer ----
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); font('normal', 7.5); doc.setTextColor(120);
    doc.text(clean('BAP Sementara No. ' + r.noBap + '  |  ' + (g.nama||'')), M, 289); doc.text('Halaman ' + i + ' dari ' + n, W-M, 289, {align:'right'}); doc.setTextColor(0); }
  return doc.output('datauristring').split(',')[1];
}
const singkatNama = n => String(n).replace(/\s*\([^)]*\)\s*/g, ' ').trim();
const gabung = a => a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' dan ' + a[a.length-1];
