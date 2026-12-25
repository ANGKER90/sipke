/* ================= UTIL ================= */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ymd = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today = () => ymd(new Date());
const addDays = (s, n) => { const p = s.split('-').map(Number); return ymd(new Date(p[0], p[1]-1, p[2]+Number(n||0))); };
const BLN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const fmtTgl = s => { if (!s) return '-'; const p = String(s).slice(0,10).split('-'); return p.length<3 ? s : (+p[2])+' '+BLN[+p[1]-1]+' '+p[0]; };
const hariTgl = s => { const d = pTgl(s); return d ? HARI_ID[d.getDay()] + ', ' + fmtTgl(s) : '-'; };
function toast(m, ms){ const t=$('#toast'); t.textContent=m; t.style.display='block'; clearTimeout(t._h); t._h=setTimeout(()=>t.style.display='none', ms||2800); }
function busy(on, txt){ $('#overlay').classList.toggle('on', !!on); if (txt) $('#ovText').textContent = txt; }
const norm = s => String(s||'').toLowerCase().replace(/\s+/g,' ').trim();
const uid = p => (p||'') + Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const safeName = s => String(s||'').replace(/[\\/:*?"<>|#%]+/g,' ').replace(/\s+/g,' ').trim().slice(0,70);
const temuanBadge = h => !h ? '<span class="badge b-na">-</span>' : h.temuan ?
  '<span class="badge '+(h.kritis?'b-bad':'b-warn')+'">'+h.temuan+' temuan</span>' : '<span class="badge b-ok">Tanpa temuan</span>';

/* ================= PENYIMPANAN (IndexedDB di HP) ================= */
const DB = {
  db: null,
  open(){ return new Promise((res, rej) => { const r = indexedDB.open('sipdamkar', 2);
    r.onupgradeneeded = () => { const d = r.result, has = n => d.objectStoreNames.contains(n);
      ['kv','foto','file'].forEach(n => { if (!has(n)) d.createObjectStore(n); });
      if (!has('insp')) d.createObjectStore('insp', {keyPath:'id'});
      if (!has('jadwal')) d.createObjectStore('jadwal', {keyPath:'id'}); };
    r.onsuccess = () => { this.db = r.result; res(); }; r.onerror = () => rej(r.error); }); },
  tx(store, mode, fn){ return new Promise((res, rej) => { const t = this.db.transaction(store, mode); const q = fn(t.objectStore(store));
    t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('Penyimpanan penuh')); }); },
  get(st, k){ return this.tx(st, 'readonly', s => s.get(k)); },
  put(st, v, k){ return this.tx(st, 'readwrite', s => k === undefined ? s.put(v) : s.put(v, k)); },
  del(st, k){ return this.tx(st, 'readwrite', s => s.delete(k)); },
  all(st){ return this.tx(st, 'readonly', s => s.getAll()); },
  keys(st){ return this.tx(st, 'readonly', s => s.getAllKeys()); }
};
const FOTO_CACHE = {};
async function fotoGet(fid){ if (!fid) return null; if (FOTO_CACHE[fid]) return FOTO_CACHE[fid]; const f = await DB.get('foto', fid); if (f) FOTO_CACHE[fid] = f; return f; }
async function fotoPut(o){ const fid = uid('f'); await DB.put('foto', o, fid); FOTO_CACHE[fid] = o; return fid; }

/* ================= JEMBATAN KE ANDROID ================= */
const NATIVE = window.Android || null;
const CBS = {};
window.__cb = (id, a, b, c, d) => { const f = CBS[id]; delete CBS[id]; if (f) f(a, b, c, d); };
function httpGet(url){
  if (NATIVE) return new Promise(res => { const id = uid('c'); CBS[id] = (ok, status, b64, ctype) => res({ok, status, b64, ctype}); NATIVE.httpGet(url, id); });
  return fetch(url).then(async r => { const buf = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode.apply(null, buf.subarray(i, i+32768));
    return { ok: r.ok, status: r.status, b64: btoa(s), ctype: r.headers.get('content-type') || '' }; })
    .catch(e => ({ ok:false, status:0, b64:'', ctype:'', err: String(e) }));
}
const b64ToText = b64 => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new TextDecoder().decode(u); };
function shareFile(name, b64, mime, text){ if (NATIVE) return NATIVE.shareFile(name, b64, mime, text || ''); siapkanFile(name, b64, mime); }
function openFile(name, b64, mime){ if (NATIVE) return NATIVE.openFile(name, b64, mime); siapkanFile(name, b64, mime); }
function saveDownload(name, b64, mime){ if (NATIVE) { toast(NATIVE.saveDownload(name, b64, mime), 4000); return; } siapkanFile(name, b64, mime); }

/* ================= VERSI WEB (iPhone / browser) ================= */
const WEB = !NATIVE;
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const STANDALONE = !!((window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone);
// iOS hanya mengizinkan "Bagikan" langsung dari ketukan jari, jadi file yang sudah jadi ditampilkan di lembar pilihan
let FB = null;
function siapkanFile(name, b64, mime){
  const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  if (FB && FB.url) URL.revokeObjectURL(FB.url);
  const blob = new Blob([u], { type: mime });
  FB = { name, mime, blob, url: URL.createObjectURL(blob) };
  $('#fbTtl').textContent = /pdf/.test(mime) ? '📄 PDF siap' : /calendar/.test(mime) ? '📅 File kalender siap' : '📄 File siap';
  $('#fbName').textContent = name;
  $('#fbOpen').href = FB.url; $('#fbDl').href = FB.url; $('#fbDl').download = name;
  $('#fbShare').style.display = bisaShare() ? '' : 'none';
  $('#fileBox').classList.add('on');
}
function bisaShare(){ try { return !!(FB && navigator.canShare && navigator.canShare({ files: [new File([FB.blob], FB.name, { type: FB.mime })] })); } catch(e){ return false; } }
async function fbShare(){
  try { await navigator.share({ files: [new File([FB.blob], FB.name, { type: FB.mime })] }); }
  catch(e){ if (e && e.name !== 'AbortError') toast('Tidak bisa membagikan: ' + e.message + '. Pakai "Unduh".', 5000); }
}
function tutupFile(){ $('#fileBox').classList.remove('on'); }
function webSiap(){
  if (!WEB) return;
  document.documentElement.classList.add('web'); if (IOS) document.documentElement.classList.add('ios');
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    const lama = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (lama) toast('Versi baru SIP KE terpasang. Tutup lalu buka lagi aplikasinya.', 6000); });
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if (!(navigator.contacts && navigator.contacts.select)) $$('.btnKontak').forEach(b => b.remove());
}
function renderWebInfo(){
  const el = $('#webInfo'); if (!el) return; if (!WEB) { el.innerHTML = ''; return; }
  const h = [];
  if (IOS && !STANDALONE) h.push('<div class="card webcard"><b>📲 Pasang SIP KE ke Layar Utama</b><p class="sm">Di Safari ketuk tombol <b>Bagikan</b> (kotak dengan panah ke atas) → <b>Tambah ke Layar Utama</b> → <b>Tambah</b>. ' +
    'Setelah itu selalu buka SIP KE dari ikonnya: bisa dipakai <b>offline</b> dan data tidak dihapus otomatis oleh Safari.</p></div>');
  if (!String(SET.daftarPetugas || '').trim()) h.push('<div class="card webcard"><b>👮 Daftar petugas belum ada</b><p class="sm">Minta <b>file pengaturan tim</b> (<i>Pengaturan SIP KE ….json</i>) dari koordinator, simpan ke <b>File</b>, lalu impor di sini. Isinya daftar petugas, link data gedung, dan penomoran.</p>' +
    '<label class="btn pri" style="margin:0">📥 Impor file pengaturan<input type="file" style="display:none" onchange="imporPengaturan(event)"></label></div>');
  el.innerHTML = h.join('');
}

/* --- file pengaturan tim (APK & web): dibagikan secara tertutup, tidak ikut di kode versi web --- */
const KUNCI_TIM = ['daftarPetugas','sheetUrl','sheetName','mapKolom','formatNomor','kodeTim','folderTim','driveFolder','namaInstansi','kota',
  'batasHariPerbaikan','hariLibur','dasarHukum','dasarV','rekWajib'];
function paketPengaturan(){ const s = {}; KUNCI_TIM.forEach(k => { if (SET[k] !== undefined) s[k] = SET[k]; });
  return { app: 'SIP KE', jenis: 'pengaturan', versi: 1, dibuat: new Date().toISOString(), settings: s }; }
function bagikanPengaturan(){
  if ($('#p-set').classList.contains('on')) ambilSetting();
  shareFile('Pengaturan SIP KE ' + today() + '.json', b64utf8(JSON.stringify(paketPengaturan(), null, 1)), 'application/json', 'File pengaturan tim SIP KE');
}
async function terapkanPengaturan(o){
  const s = o.settings || {}; let n = 0;
  KUNCI_TIM.forEach(k => { if (s[k] !== undefined) { SET[k] = s[k]; n++; } });
  await saveSet(); buildMap(); renderAll();
  const jp = String(SET.daftarPetugas || '').split('\n').filter(l => l.trim()).length;
  toast('Pengaturan tim diimpor ✅ · ' + jp + ' petugas', 4000);
  if (!GEDUNG.rows.length && SET.sheetUrl && navigator.onLine) syncSheet();
  return n;
}
function imporPengaturan(ev){
  const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
  const fr = new FileReader();
  fr.onload = async () => {
    try { let o; try { o = JSON.parse(fr.result); } catch(_) { throw new Error('"' + f.name + '" bukan file pengaturan SIP KE (.json)'); }
      if ((o.app !== 'SIP KE' && o.app !== 'SIP-DAMKAR') || !o.settings) throw new Error('bukan file pengaturan SIP KE');
      if (o.jenis !== 'pengaturan' && !confirm('Ini file cadangan lengkap. Ambil pengaturannya saja?')) return;
      await terapkanPengaturan(o);
    } catch(e){ toast('Gagal impor: ' + e.message, 5000); }
  };
  fr.readAsText(f);
}

/* --- pengingat jadwal di iPhone: lewat aplikasi Kalender (web tidak bisa menjadwalkan notifikasi) --- */
function icsJadwal(j){
  const pad = n => String(n).padStart(2, '0');
  const lokal = t => { const d = new Date(t); return d.getFullYear() + pad(d.getMonth()+1) + pad(d.getDate()) + 'T' + pad(d.getHours()) + pad(d.getMinutes()) + '00'; };
  const utc = t => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const e = x => String(x || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const t = jWaktu(j), peta = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(tujuanJadwal(j));
  const desk = ['TIM ' + j.tim, j.pemohon && 'Pemohon: ' + j.pemohon, j.noSurat && 'No. surat: ' + j.noSurat, j.catatan, 'Petunjuk arah: ' + peta].filter(Boolean).join('\n');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SIP KE//Jadwal Pemeriksaan//ID', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    'UID:' + j.id + '@sipke', 'DTSTAMP:' + utc(Date.now()), 'DTSTART:' + lokal(t), 'DTEND:' + lokal(t + 2 * 3600e3),
    'SUMMARY:' + e('Pemeriksaan: ' + j.gedung.nama), 'LOCATION:' + e([j.gedung.alamat, j.gedung.wilayah, SET.kota].filter(Boolean).join(', ')),
    'DESCRIPTION:' + e(desk), 'URL:' + peta];
  INGAT.forEach(([k, lbl, ms]) => { if ((j.ingat || {})[k]) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(lbl + ' - pemeriksaan ' + j.gedung.nama), 'TRIGGER:' + (ms ? '-PT' + Math.round(ms / 60000) + 'M' : 'PT0M'), 'END:VALARM'); });
  L.push('END:VEVENT', 'END:VCALENDAR');
  const lipat = l => { const c = Array.from(l), o = []; for (let i = 0; i < c.length; i += 70) o.push(c.slice(i, i + 70).join('')); return o.join('\r\n '); };
  return L.map(lipat).join('\r\n') + '\r\n';
}
function gcalJadwal(j){
  const pad = n => String(n).padStart(2, '0'), f = t => { const d = new Date(t); return d.getFullYear() + pad(d.getMonth()+1) + pad(d.getDate()) + 'T' + pad(d.getHours()) + pad(d.getMinutes()) + '00'; };
  const t = jWaktu(j), tz = (Intl.DateTimeFormat().resolvedOptions().timeZone) || 'Asia/Jakarta';
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('Pemeriksaan: ' + j.gedung.nama) + '&dates=' + f(t) + '/' + f(t + 2 * 3600e3) +
    '&ctz=' + encodeURIComponent(tz) + '&location=' + encodeURIComponent([j.gedung.alamat, j.gedung.wilayah, SET.kota].filter(Boolean).join(', ')) +
    '&details=' + encodeURIComponent('TIM ' + j.tim + (j.pemohon ? '\nPemohon: ' + j.pemohon : '') + '\nPetunjuk arah: https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(tujuanJadwal(j)));
}
function tombolKalender(j){
  return '<a class="btn" href="data:text/calendar;charset=utf-8,' + encodeURIComponent(icsJadwal(j)) + '" target="_blank" rel="noopener">📅 Kalender iPhone</a>' +
    '<a class="btn" href="' + esc(gcalJadwal(j)) + '" target="_blank" rel="noopener">Google Calendar</a>' +
    '<button class="btn" onclick="simpanIcs(\'' + j.id + '\')">⬇️ File .ics</button>';
}
function simpanIcs(id){ const j = JADWAL.find(x => x.id === id); if (j) siapkanFile('Jadwal ' + safeName(j.gedung.nama) + ' ' + j.tanggal + '.ics', b64utf8(icsJadwal(j)), 'text/calendar'); }
function tawarKalender(id){
  const j = JADWAL.find(x => x.id === id); if (!j) return;
  openModal('🔔 Pasang pengingat', '<p class="sm" style="margin-top:0">Versi web tidak bisa membunyikan notifikasi sendiri. Tambahkan jadwal ini ke <b>Kalender</b>: pengingat (' +
    (INGAT.filter(([k]) => (j.ingat || {})[k]).map(x => x[1]).join(', ') || 'tanpa pengingat') + ') dan petunjuk arah ikut tersimpan.</p>' +
    '<div class="row">' + tombolKalender(j) + '</div><div class="sm mut" style="margin-top:10px">Kalau tombol Kalender iPhone tidak bereaksi, pakai <b>File .ics</b> → Bagikan → buka dengan Kalender, atau Google Calendar.</div>');
}
function downloadFile(name, b64, mime){
  const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u], {type:mime})); a.download = name; a.click();
}
const b64utf8 = s => { const u = new TextEncoder().encode(s); let r = ''; for (let i = 0; i < u.length; i += 32768) r += String.fromCharCode.apply(null, u.subarray(i, i+32768)); return btoa(r); };

/* ================= PENGATURAN ================= */
const DEF = {
  tim: '', kodeTim: 'PENCEGAHAN', formatNomor: '{seq}/BAPS/TIM-{tim}/{kode}/{bulanRomawi}/{tahun}', driveFolder: '', folderTim: {}, seqManual: {},
  daftarPetugas: PETUGAS_DEFAULT, timPetugas: {},
  sheetUrl: SHEET_URL_DEFAULT, sheetName: SHEET_NAME_DEFAULT,
  mapKolom: '{}',
  namaInstansi: 'Dinas Pemadam Kebakaran dan Penyelamatan Kota Semarang', kota: 'Semarang',
  batasHariPerbaikan: '14', hariLibur: '', dasarHukum: DASAR_HUKUM_DEFAULT, rekWajib: REK_WAJIB_DEFAULT, stempel: 'ya'
};
const folderTim = tim => ((SET.folderTim || {})[tim] || SET.driveFolder || '').trim();

/* --- hari kerja: tanpa Sabtu, Minggu, libur nasional tetap, dan tanggal libur di Pengaturan --- */
const LIBUR_TETAP = ['01-01','05-01','06-01','08-17','12-25'];
function daftarLibur(){
  return new Set(String(SET.hariLibur || '').split(/[\n,;]+/).map(t => t.trim()).filter(Boolean).map(t => {
    let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return m[1] + '-' + m[2].padStart(2,'0') + '-' + m[3].padStart(2,'0');
    m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/); return m ? m[3] + '-' + m[2].padStart(2,'0') + '-' + m[1].padStart(2,'0') : ''; }).filter(Boolean));
}
function tambahHariKerja(s, n){
  const L = daftarLibur(); let d = s, k = 0;
  while (k < n) { d = addDays(d, 1); const w = pTgl(d).getDay(); if (w === 0 || w === 6 || LIBUR_TETAP.indexOf(d.slice(5)) >= 0 || L.has(d)) continue; k++; }
  return d;
}
const batasOtomatis = tgl => tambahHariKerja(tgl || today(), +SET.batasHariPerbaikan || 14);
let SET = Object.assign({}, DEF);
async function saveSet(){ await DB.put('kv', SET, 'settings'); }
function petugasList(){
  return String(SET.daftarPetugas || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const m = l.match(/^(.*?)[\s\t;|,]*((?:\d\s?){8,})\s*$/);
    return m ? { nama: m[1].replace(/[\t;|]+$/,'').trim(), nip: m[2].replace(/\s/g,'') } : { nama: l.replace(/\t.*$/,'').trim(), nip: '' };
  }).filter(p => p.nama);
}
const nipOf = nama => (petugasList().find(p => p.nama === nama) || {}).nip || '';
function updTimChip(){ $('#timChip').textContent = SET.tim ? 'TIM ' + SET.tim : 'PILIH TIM'; }
function pilihTim(force){
  openModal('👥 Pilih Tim Pemeriksa', '<p style="margin-top:0">Pilih tim untuk HP ini. Nomor BAP akan memakai nomor tim, dan daftar petugas diingat per tim.</p><div class="topact">'+
    [1,2,3,4].map(t => '<button class="btn big '+(SET.tim==t?'pri':'')+'" onclick="setTim('+t+')">TIM '+t+'</button>').join('')+'</div>'+
    '<p class="sm mut" style="margin-bottom:0">Tim bisa diganti kapan saja dengan mengetuk label TIM di pojok kanan atas.</p>', !!force);
}
async function setTim(t){
  SET.tim = String(t); await saveSet(); closeModal(true); updTimChip(); renderHome();
  if (D && !D.savedAt && !D.noBap) { D.tim = SET.tim; if (!D.petugas.some(p => p.nama)) D.petugas = defaultPetugas(SET.tim); renderPetugas(); saveDraft(); }
  renderSettings(); toast('TIM ' + t + ' aktif');
}

/* ================= DATA GEDUNG ================= */
let GEDUNG = { headers: [], rows: [], sheets: [], source: '', syncedAt: '' };
let INSP = [], JADWAL = [];
let MAP = {};
const FIELDS = [
  ['nama','Nama gedung',/nama.*(gedung|bangunan|objek|usaha|perusahaan|tempat)|^nama$|^gedung|^bangunan|^objek/i],
  ['alamat','Alamat',/alamat|lokasi|jalan|address/i],
  ['wilayah','Kecamatan/Wilayah',/kecamatan|kelurahan|wilayah|desa|kec\b/i],
  ['fungsi','Fungsi bangunan',/fungsi|jenis|peruntukan|kategori|klasifikasi|tipe|bidang usaha/i],
  ['lantai','Jumlah lantai',/lantai|tingkat|\blt\b|jml.*lt/i],
  ['luas','Luas bangunan',/luas.*(bangunan|gedung|lantai)|^luas$/i],
  ['luasLahan','Luas lahan',/luas.*(lahan|tanah)/i],
  ['pemilik','Pemilik/Pengelola',/pemilik|pengelola|penanggung|owner|pic|direktur|manager/i],
  ['telp','Telepon',/telp|telepon|hp|kontak|phone|wa\b|whatsapp/i],
  ['koordinat','Koordinat',/koordinat|latitude|lat.?long|gps|titik/i],
  ['tahun','Tahun',/^tahun$|^thn\.?$|^year$|tahun.*(periksa|pemeriksaan|inspeksi|data)/i],
  ['tglPeriksa','Tanggal pemeriksaan',/(tanggal|tgl).*(meriksa|periksa|inspeksi|survei)/i]
];
function buildMap(){
  MAP = {}; let saved = {}; try { saved = JSON.parse(SET.mapKolom || '{}'); } catch(e){}
  const H = GEDUNG.headers, used = new Set();
  FIELDS.forEach(([k,,re]) => {
    if (saved[k] && H.indexOf(saved[k]) >= 0) { MAP[k] = H.indexOf(saved[k]); used.add(MAP[k]); return; }
    if (saved[k] === '-') return;
    const cand = H.map((h, j) => j).filter(j => !used.has(j) && re.test(H[j])); let i = cand.length ? cand[0] : -1;
    // kolom pertama yang cocok hampir kosong (mis. FUNGSI BANGUNAN) → pakai kolom cocok lain yang jauh lebih terisi (KETERANGAN FUNGSI BANGUNAN)
    if (cand.length > 1 && GEDUNG.rows.length) { const N = GEDUNG.rows.length, isi = j => GEDUNG.rows.reduce((n, r) => n + (String(r.cells[j] == null ? '' : r.cells[j]).trim() ? 1 : 0), 0), n0 = isi(i);
      if (n0 < N * 0.3) { let best = i, nb = n0; cand.forEach(j => { const n = isi(j); if (n > nb) { best = j; nb = n; } }); if (nb > n0 * 2) i = best; } }
    if (i >= 0) { MAP[k] = i; used.add(i); }
  });
  if (MAP.nama === undefined) { const i = H.findIndex((h,j) => !used.has(j) && !/^no\.?$|^nomor$|^#$/i.test(h)); if (i >= 0) MAP.nama = i; }
}
const gv = (row, k) => MAP[k] === undefined ? '' : String(row.cells[MAP[k]] == null ? '' : row.cells[MAP[k]]).trim();
const gObj = row => { const o = {}; FIELDS.forEach(([k]) => o[k] = gv(row, k)); return o; };
const lastInsp = nama => INSP.find(r => norm(r.gedung && r.gedung.nama) === norm(nama));
const tahunRow = r => { const t = gv(r,'tahun'); if (/^\d{4}$/.test(t)) return t; const m = (t + ' ' + gv(r,'tglPeriksa')).match(/\b(19|20)\d{2}\b/); return m ? m[0] : ''; };
// nama yang sama bisa muncul di beberapa tahun: ambil data tahun terbaru
const gedungByName = nama => { const n = norm(nama); let best = null;
  GEDUNG.rows.forEach(x => { if (norm(gv(x,'nama')) === n && (!best || (+tahunRow(x)||0) >= (+tahunRow(best)||0))) best = x; }); return best; };
// baris yang benar-benar dipilih di daftar (bukan sekadar nama yang sama)
const gedungDipilih = (inp, nama) => { const id = inp && inp.dataset.rid; const r = id && GEDUNG.rows.find(x => x.id === id);
  return r && norm(gv(r,'nama')) === norm(nama) ? r : gedungByName(nama); };

function parseWorkbook(binStr, source, teks){
  const wb = XLSX.read(binStr, { type: teks ? 'string' : 'binary', cellDates: false, raw: !!teks });
  const sheets = wb.SheetNames, name = sheets.indexOf(SET.sheetName) >= 0 ? SET.sheetName : sheets[0];
  const v = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '' });
  let h = 0; while (h < v.length && v[h].filter(c => String(c).trim()).length < 2) h++;
  const width = Math.max(0, ...v.map(r => r.length)), seen = {}, headers = [];
  for (let i = 0; i < width; i++) { let n = String((v[h]||[])[i] || '').trim() || ('Kolom ' + (i+1)); if (seen[n]) n += ' (' + (++seen[n]) + ')'; else seen[n] = 1; headers.push(n); }
  const rows = v.slice(h+1).filter(r => r.some(c => String(c).trim())).map((r, i) => ({ id: 'r'+i, cells: headers.map((_, j) => r[j] == null ? '' : String(r[j])) }));
  return { headers, rows, sheets, sheet: name, source, syncedAt: new Date().toISOString() };
}
async function simpanGedungData(g, msg){
  GEDUNG.rows.filter(r => r.manual).forEach(m => { if (!g.rows.some(r => norm(r.cells.join('|')) === norm(m.cells.join('|')))) g.rows.push(m); });
  GEDUNG = g; await DB.put('kv', GEDUNG, 'gedung'); buildMap(); renderAll(); toast(msg || ('Data gedung: ' + g.rows.length + ' baris'), 3500);
}
function sheetExportUrl(u){
  u = String(u||'').trim(); if (/output=(csv|xlsx)|\/pub\?/.test(u)) return u;
  const m = u.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/); return m ? 'https://docs.google.com/spreadsheets/d/' + m[1] + '/export?format=xlsx' : null;
}
async function syncSheet(){
  const url = sheetExportUrl(SET.sheetUrl);
  if (!url) { toast('Isi link Google Sheets di Pengaturan'); showPage('set'); return; }
  busy(true, 'Mengambil data dari Google Sheets…'); let r = await httpGet(url), csv = false;
  const idS = (String(SET.sheetUrl).match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/) || [])[1];
  if (WEB && !r.ok && idS) { // browser: unduhan .xlsx diblok CORS, ambil CSV satu tab lewat gviz
    const r2 = await httpGet('https://docs.google.com/spreadsheets/d/' + idS + '/gviz/tq?tqx=out:csv' + (SET.sheetName ? '&sheet=' + encodeURIComponent(SET.sheetName) : ''));
    if (r2.ok && !/text\/html/i.test(r2.ctype || '')) { r = r2; csv = true; } else if (r2.status) r = r2;
  }
  busy(false);
  const isHtml = /text\/html/i.test(r.ctype || '');
  if (!r.ok || isHtml || !r.b64) {
    openModal('⚠️ Spreadsheet belum bisa diambil',
      '<p>' + (r.status===401||r.status===403||isHtml ? 'Spreadsheet masih <b>privat</b>.' : !navigator.onLine ? 'Tidak ada koneksi internet.' : 'Gagal mengambil data (kode ' + r.status + ').') + '</p>' +
      '<div class="hint"><b>Cara 1: bagikan spreadsheet</b><br>Buka Google Sheets → <b>Bagikan</b> → Akses umum: <b>Siapa saja yang memiliki link</b> → <b>Viewer</b>. Lalu tekan Sinkron lagi.</div>' +
      '<div class="hint" style="margin-top:8px"><b>Cara 2: tetap privat</b><br>Di Google Sheets: <b>⋮ → Bagikan & ekspor → Simpan sebagai Excel (.xlsx)</b>. Lalu buka menu Gedung → <b>📥 Impor Excel/CSV</b> dan pilih file tersebut dari Drive.</div>' +
      '<div class="row" style="margin-top:12px"><button class="btn pri" onclick="closeModal();syncSheet()">🔄 Coba lagi</button><button class="btn" onclick="closeModal();showPage(\'gedung\')">📥 Impor file</button></div>');
    return;
  }
  try {
    const g = parseWorkbook(csv ? b64ToText(r.b64) : atob(r.b64), 'Google Sheets', csv);
    if (csv) { g.sheets = SET.sheetName ? [SET.sheetName] : []; g.sheet = SET.sheetName || ''; }
    await simpanGedungData(g, 'Sinkron berhasil ✅');
  } catch(e){ toast('Gagal membaca spreadsheet: ' + e.message, 5000); }
}
function imporFile(ev){
  const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
  busy(true, 'Membaca file…'); const fr = new FileReader();
  fr.onload = async () => { try { await simpanGedungData(parseWorkbook(fr.result, 'File: ' + f.name), 'Impor berhasil ✅'); } catch(e){ toast('File tidak bisa dibaca: ' + e.message, 5000); } busy(false); };
  fr.onerror = () => { busy(false); toast('Gagal membaca file'); }; fr.readAsBinaryString(f);
}

/* ================= FILE (surat permohonan) ================= */
function readDataUrl(file){ return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); }); }
async function simpanFile(file){
  if (file.size > 15e6) throw new Error('Ukuran file maksimal 15 MB');
  let data, mime = file.type || 'application/octet-stream', name = file.name || 'surat';
  if (/^image\//.test(mime)) { data = (await compress(file, 1800)).data; mime = 'image/jpeg'; if (!/\.jpe?g$/i.test(name)) name = name.replace(/\.[^.]+$/, '') + '.jpg'; }
  else data = await readDataUrl(file);
  const fid = uid('d'); await DB.put('file', { name, mime, data }, fid);
  return { fid, name, mime };
}
async function lihatFile(fid){
  const f = await DB.get('file', fid); if (!f) return toast('File tidak ditemukan');
  openFile(f.name, f.data.split(',')[1], f.mime);
}

/* ================= COMBO: isian + daftar pilihan yang selalu bisa dibuka penuh ================= */
const FUNGSI_UMUM = ['Hotel','Pusat Perbelanjaan','Rumah Sakit','Perkantoran','Apartemen','Sekolah/Kampus','Pabrik/Industri','Gudang','Restoran','Tempat Hiburan','Tempat Ibadah','SPBU','Ruko'];
const COMBO = {
  gedung: () => GEDUNG.rows.map(r => { const t = tahunRow(r); return [gv(r,'nama'), (t ? '📅 Tahun ' + t + ' · ' : '') + [gv(r,'alamat'), gv(r,'wilayah')].filter(Boolean).join(', '), r.id, +t || 0]; })
    .filter(o => o[0]).sort((a, b) => norm(a[0]).localeCompare(norm(b[0])) || b[3] - a[3]),
  pompa: () => JENIS_POMPA.map(v => [v]),
  fungsi: () => [...new Set(GEDUNG.rows.map(r => gv(r,'fungsi')).filter(Boolean).concat(FUNGSI_UMUM))].sort().map(f => [f]),
  detektor: () => JENIS_DETEKTOR.map(v => [v]), mediaApar: () => MEDIA_APAR.map(v => [v]),
  jenisKhusus: () => JENIS_KHUSUS.map(v => [v]), mediaKhusus: () => MEDIA_KHUSUS.map(v => [v])
};
const comboHtml = (src, val, attrs, ph) => '<div class="combo"><input data-combo="'+src+'" autocomplete="off" value="'+esc(val||'')+'" placeholder="'+esc(ph||'')+'" '+(attrs||'')+'>'+
  '<button type="button" class="cbtn" tabindex="-1" aria-label="Tampilkan semua pilihan">▾</button></div>';
let CB = null, CB_SET = false, CB_SKIP = false;
const COMBO_LAIN = new Set(['detektor','mediaApar','jenisKhusus','mediaKhusus','pompa']);
function cbClose(){ if (CB) { CB.pop.remove(); CB = null; } }
function cbOpen(inp, semua){
  cbClose(); const src = COMBO[inp.dataset.combo]; if (!src) return;
  const q = semua ? '' : norm(inp.value), cur = norm(inp.value);
  const L = src().filter(o => !q || norm(o[0] + ' ' + (o[1]||'')).includes(q));
  const pop = document.createElement('div'); pop.className = 'cpop';
  pop.innerHTML = (L.slice(0, 400).map((o, i) => '<div class="copt'+(norm(o[0]) === cur ? ' on' : '')+'" data-i="'+i+'">'+esc(o[0])+(o[1] ? '<small>'+esc(o[1])+'</small>' : '')+'</div>').join('') ||
    '<div class="cnone">Tidak ada di daftar. Teks yang diketik tetap dipakai.</div>') + (L.length > 400 ? '<div class="cnone">Ketik untuk mempersempit daftar…</div>' : '') +
    (COMBO_LAIN.has(inp.dataset.combo) ? '<div class="copt lain" data-i="lain">✏️ Lainnya… (ketik sendiri)</div>' : '');
  inp.parentNode.appendChild(pop); CB = { inp, pop, L };
  const on = pop.querySelector('.on'); if (on) pop.scrollTop = on.offsetTop - 40;
}
function cbPilih(i){
  const { inp, L } = CB;
  if (i === 'lain') { cbClose(); inp.value = ''; inp.placeholder = 'Ketik jenis lainnya…'; delete inp.dataset.rid;
    CB_SET = true; inp.dispatchEvent(new Event('input', { bubbles: true })); CB_SET = false; CB_SKIP = true; inp.focus(); CB_SKIP = false; return; }
  inp.value = L[i][0]; if (L[i][2]) inp.dataset.rid = L[i][2]; else delete inp.dataset.rid; cbClose();
  CB_SET = true; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); CB_SET = false;
}
document.addEventListener('click', e => {
  const btn = e.target.closest('.cbtn');
  if (btn) { const inp = btn.parentNode.querySelector('input'); if (CB && CB.inp === inp) cbClose(); else cbOpen(inp, true); return; }
  const opt = e.target.closest('.copt'); if (opt && CB) { cbPilih(opt.dataset.i === 'lain' ? 'lain' : +opt.dataset.i); return; }
  if (CB && !e.target.closest('.combo')) cbClose();
});
document.addEventListener('focusin', e => { if (CB_SKIP) return; const t = e.target; if (CB && CB.inp !== t) cbClose(); if (t.matches && t.matches('input[data-combo]') && !CB) cbOpen(t, true); });
document.addEventListener('input', e => { if (!CB_SET && e.target.matches && e.target.matches('input[data-combo]')) { delete e.target.dataset.rid; cbOpen(e.target, false); } });

/* ================= MIGRASI DATA v1.1 -> v1.2 ================= */
function migrasi(r){
  if (!r || !r.utama) return r;
  r.items = r.items || {};
  const pindah = (kode, id, fn) => { const s = r.utama[kode]; if (!s || (!s.f && !s.units)) return; const x = r.items[id] = r.items[id] || {}; fn(s.f || {}, x, s); delete s.f; delete s.units; };
  pindah('HDR', 'HDR1', (f, x) => { if (f.box) x.f = Object.assign({ jumlah: f.box }, x.f); if (f.pilar) { const y = r.items.HDR2 = r.items.HDR2 || {}; y.f = Object.assign({ jumlah: f.pilar }, y.f); } });
  pindah('SPR', 'SPR1', (f, x) => { if (f.area) x.f = Object.assign({ area: f.area }, x.f); });
  pindah('DET', 'DET1', (f, x) => { if ((f.jenis || f.jumlah) && !(x.rows||[]).length) x.rows = [{ jenis: f.jenis || '', jumlah: f.jumlah || '' }]; });
  pindah('APAR', 'APAR_MD', (f, x) => { if ((f.jenis || f.jumlah) && !(x.rows||[]).length) x.rows = [{ media: f.jenis || '', jumlah: f.jumlah || '' }]; });
  pindah('KHS', 'KHS_U', (f, x, s) => { if ((s.units||[]).length && !(x.rows||[]).length) x.rows = s.units; });
  // v1.4: jarum manometer + penempatan + kartu kendali menjadi satu butir (nilai terburuk, keterangan & foto digabung)
  const KK = ['APAR1','APAR3','APAR4'];
  if (KK.some(k => r.items[k]) && !r.items.APAR_KK) {
    const ord = { T:4, K:3, B:2, N:1 }, y = { note: '', fotos: [] }, notes = [];
    KK.forEach(k => { const o = r.items[k]; if (!o) return; if (o.v && (!y.v || ord[o.v] > ord[y.v])) y.v = o.v; if (o.note) notes.push(o.note); (o.fotos||[]).forEach(f => y.fotos.push(f)); delete r.items[k]; });
    y.note = notes.join('; '); r.items.APAR_KK = y;
  }
  return r;
}

/* ================= START ================= */
async function start(){
  try { await DB.open(); } catch(e){ tutupSplash(); toast('Penyimpanan HP tidak tersedia: ' + e.message, 8000); return; }
  SET = Object.assign({}, DEF, (await DB.get('kv', 'settings')) || {});
  if (!SET.daftarPetugas) SET.daftarPetugas = PETUGAS_DEFAULT;
  GEDUNG = (await DB.get('kv', 'gedung')) || GEDUNG;
  INSP = ((await DB.all('insp')) || []).map(migrasi).sort((a,b) => String(b.tanggal+b.savedAt).localeCompare(String(a.tanggal+a.savedAt)));
  JADWAL = (await DB.all('jadwal')) || [];
  D = migrasi((await DB.get('kv', 'draft')) || null);
  if (!SET.kota || /^\.+$/.test(SET.kota)) SET.kota = DEF.kota;
  if ((SET.dasarV || 0) < DASAR_VERSI) { SET.dasarHukum = DASAR_HUKUM_DEFAULT; SET.dasarV = DASAR_VERSI; saveSet(); }
  if (!SET.v14) {
    if (!SET.kodeTim || SET.kodeTim === 'DAMKAR') SET.kodeTim = 'PENCEGAHAN';
    if (String(SET.batasHariPerbaikan) === '30') SET.batasHariPerbaikan = '14';
    if (!SET.rekWajib) SET.rekWajib = REK_WAJIB_DEFAULT;
    SET.daftarPetugas = String(SET.daftarPetugas || '').split('\n').filter(l => !PETUGAS_DIHAPUS.some(n => norm(l).includes(norm(n)))).join('\n');
    Object.keys(SET.timPetugas || {}).forEach(t => SET.timPetugas[t] = (SET.timPetugas[t] || []).filter(n => PETUGAS_DIHAPUS.indexOf(n) < 0));
    if (SET.driveFolder && SET.tim) { SET.folderTim = SET.folderTim || {}; if (!SET.folderTim[SET.tim]) SET.folderTim[SET.tim] = SET.driveFolder; }
    SET.v14 = 1; saveSet();
  }
  terapkanTema(); webSiap();
  buildMap(); renderAll(); updTimChip();
  JADWAL.forEach(j => jadwalAlarms(j, true));
  const jid = NATIVE && NATIVE.takeLaunchJadwal ? NATIVE.takeLaunchJadwal() : '';
  const lanjut = () => { if (!GEDUNG.rows.length && navigator.onLine && SET.sheetUrl) syncSheet(); if (jid) openJadwal(jid); };
  if (!splashPilihTim(lanjut)) { if (!SET.tim) pilihTim(true); lanjut(); }
}
window.openJadwal = id => { showPage('jadwal'); detailJadwal(id); };
const T0 = Date.now();
function tutupSplash(){ const el = $('#splash'); if (!el || el.dataset.out) return; el.dataset.out = 1;
  el.classList.add('out'); setTimeout(() => el.remove(), 650); }
// setelah animasi nama (±3 detik), pilihan TIM 1–4 muncul di layar pembuka; tim terakhir ditandai
function splashPilihTim(lanjut){
  const el = $('#splash'); if (!el || el.dataset.out) return false;
  setTimeout(() => {
    $('#splashTimBtn').innerHTML = [1,2,3,4].map(t => '<button class="'+(SET.tim == t ? 'on' : '')+'" data-t="'+t+'">TIM '+t+'</button>').join('');
    $$('#splashTimBtn button').forEach(b => b.onclick = async () => { await setTim(b.dataset.t); tutupSplash(); lanjut(); });
    $('#splashBar').style.display = 'none'; $('#splashTim').classList.add('on');
  }, Math.max(0, 3100 - (Date.now() - T0)));
  return true;
}

/* ================= TEMA TERANG / GELAP ================= */
const MQ = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
function temaAktif(){ const t = (SET && SET.tema) || localStorage.getItem('tema') || 'auto'; return t === 'auto' ? (MQ && MQ.matches ? 'dark' : 'light') : t; }
function terapkanTema(){
  const t = temaAktif(); document.documentElement.dataset.theme = t;
  const b = $('#temaBtn'); if (b) b.innerHTML = '<svg class="i"><use href="#i-' + (t === 'dark' ? 'sun' : 'moon') + '"/></svg>';
  $$('#temaSeg button').forEach(x => x.classList.toggle('on', x.dataset.t === ((SET && SET.tema) || 'auto')));
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = '#e5391f';
  if (NATIVE && NATIVE.setBarColors) try { NATIVE.setBarColors('#D2301C', t === 'dark' ? '#171A22' : '#FFFFFF', t !== 'dark'); } catch(e){}
}
async function setTema(t){ SET.tema = t; try { localStorage.setItem('tema', t); } catch(e){} terapkanTema(); await saveSet(); }
function gantiTema(){ setTema(temaAktif() === 'dark' ? 'light' : 'dark'); }
if (MQ && MQ.addEventListener) MQ.addEventListener('change', () => { if (!SET || (SET.tema || 'auto') === 'auto') terapkanTema(); });
function renderAll(){ renderHome(); fillFilters(); renderGedung(); renderRiwayat(); renderJadwal(); renderSettings(); initInspeksi(); }

/* ================= BERANDA ================= */
function renderHome(){
  renderWebInfo();
  const ym = today().slice(0,7);
  const diperiksa = new Set(INSP.map(r => norm(r.gedung.nama)));
  const belum = GEDUNG.rows.filter(r => !diperiksa.has(norm(gv(r,'nama')))).length;
  const aktif = JADWAL.filter(j => j.status === 'Terjadwal');
  $('#draftHome').innerHTML = draftBerisi() ? '<div class="card hint" style="margin-bottom:12px"><div class="row" style="justify-content:space-between"><span>📝 Draft inspeksi belum selesai: <b>'+esc(D.gedung.nama||'tanpa nama')+'</b></span><button class="btn sm pri" onclick="showPage(\'insp\')">Lanjutkan</button></div></div>' : '';
  $('#welcome').innerHTML = !GEDUNG.rows.length ? '<div class="card hint" style="margin-bottom:12px"><b>Data gedung belum ada.</b> Tekan <b>🔄 Sinkron data gedung</b> di bawah, atau buka menu Gedung → <b>📥 Impor Excel/CSV</b>. Anda juga bisa langsung mulai inspeksi dan mengetik data gedung manual.</div>' :
    '<div class="sm mut" style="margin-bottom:8px">Data gedung: ' + esc(GEDUNG.source) + ' · diperbarui ' + (GEDUNG.syncedAt ? fmtTgl(GEDUNG.syncedAt.slice(0,10)) : '-') + '</div>';
  const jm = new Date().getHours(), salam = jm < 11 ? 'Selamat pagi' : jm < 15 ? 'Selamat siang' : jm < 18 ? 'Selamat sore' : 'Selamat malam';
  $('#heroHi').textContent = salam + (SET.tim ? ', TIM ' + SET.tim : '') + ' 👋';
  $('#heroTtl').textContent = hariTgl(today());
  const S = [['Total gedung', GEDUNG.rows.length, 'br'], ['Belum diperiksa', belum, 'warn'], ['Inspeksi bulan ini', INSP.filter(r => String(r.tanggal).slice(0,7) === ym).length, 'br'],
    ['Jadwal aktif', aktif.length, ''], ['Ada temuan', INSP.filter(r => r.hasil && r.hasil.temuan).length, 'bad'], ['Tanpa temuan', INSP.filter(r => r.hasil && !r.hasil.temuan).length, 'ok']];
  $('#stats').innerHTML = S.map(s => '<div class="stat '+s[2]+'"><b>'+s[1]+'</b><span>'+s[0]+'</span></div>').join('');
  $('#jadwalHome').innerHTML = aktif.sort((a,b) => jWaktu(a) - jWaktu(b)).slice(0, 4).map(jadwalItem).join('') ||
    '<div class="empty" style="padding:12px">Belum ada jadwal. Tekan <b>📅 Jadwalkan Pemeriksaan</b>.</div>';
  const t = today();
  const due = INSP.filter(r => r.status === 'Menunggu Perbaikan' && r.batasPerbaikan && r.hasil && r.hasil.temuan).sort((a,b) => a.batasPerbaikan.localeCompare(b.batasPerbaikan)).slice(0, 10);
  $('#dueList').innerHTML = due.length ? due.map(r => { const lewat = r.batasPerbaikan < t, dekat = r.batasPerbaikan <= addDays(t, 14);
    return '<div class="it" onclick="detailInsp(\''+r.id+'\')"><div style="flex:1"><div class="t">'+esc(r.gedung.nama)+'</div><div class="s">'+esc(r.noBap)+' · '+r.hasil.temuan+' temuan</div></div>'+
      '<span class="badge '+(lewat?'b-bad':dekat?'b-warn':'b-na')+'">'+(lewat?'Lewat ':'')+fmtTgl(r.batasPerbaikan)+'</span></div>'; }).join('') : '<div class="empty">Tidak ada tindak lanjut tertunda 👍</div>';
  $('#recent').innerHTML = INSP.slice(0,6).map(r => '<div class="it" onclick="detailInsp(\''+r.id+'\')"><div style="flex:1"><div class="t">'+esc(r.gedung.nama)+'</div><div class="s">'+fmtTgl(r.tanggal)+' · '+esc(r.noBap)+'</div></div>'+temuanBadge(r.hasil)+'</div>').join('') || '<div class="empty">-</div>';
}

/* ================= JADWAL ================= */
const INGAT = [['h1','1 hari sebelumnya',86400000],['j1','1 jam sebelumnya',3600000],['t0','Tepat pada waktunya',0]];
const jWaktu = j => { const p = String(j.tanggal).split('-').map(Number), q = String(j.jam||'08:00').split(':').map(Number); return new Date(p[0], p[1]-1, p[2], q[0]||0, q[1]||0).getTime(); };
function jadwalItem(j){
  const t = today(), cls = j.status !== 'Terjadwal' ? 'past' : j.tanggal === t ? 'today' : j.tanggal < t ? 'past' : '';
  const p = j.tanggal.split('-');
  return '<div class="it" onclick="detailJadwal(\''+j.id+'\')"><div class="jd '+cls+'"><span style="font-size:19px">'+(+p[2])+'</span><small>'+BLN[+p[1]-1]+'</small><small>'+esc(j.jam||'')+'</small></div>'+
    '<div style="flex:1;min-width:0"><div class="t">'+esc(j.gedung.nama)+'</div><div class="s">'+esc(hariTgl(j.tanggal))+' · TIM '+esc(j.tim)+'</div>'+
    '<div class="s">'+esc([j.gedung.alamat, j.pemohon && 'Pemohon: '+j.pemohon].filter(Boolean).join(' · '))+'</div></div>'+
    (j.status !== 'Terjadwal' ? '<span class="badge '+(j.status==='Selesai'?'b-ok':'b-na')+'">'+esc(j.status)+'</span>' :
      j.tanggal === t ? '<span class="badge b-bad">Hari ini</span>' : j.tanggal < t ? '<span class="badge b-warn">Terlewat</span>' : (j.suratFid ? '<span class="badge b-na">📎 surat</span>' : '')) + '</div>';
}
function renderJadwal(){
  const f = $('#fJ').value;
  const L = JADWAL.filter(j => f === 'aktif' ? j.status === 'Terjadwal' : !f || j.status === f)
    .sort((a,b) => f === 'aktif' ? jWaktu(a) - jWaktu(b) : jWaktu(b) - jWaktu(a));
  $('#jList').innerHTML = L.map(jadwalItem).join('') || '<div class="empty">Tidak ada jadwal</div>';
}
let JF = null;
function formJadwal(id, gid){
  const old = id ? JADWAL.find(j => j.id === id) : null;
  JF = old ? JSON.parse(JSON.stringify(old)) : { id: null, tanggal: addDays(today(), 1), jam: '09:00', tim: SET.tim || '1', gedung: {}, pemohon: '', noSurat: '', tglSurat: '', catatan: '',
    suratFid: null, suratName: '', suratMime: '', ingat: { h1: true, j1: true, t0: true }, status: 'Terjadwal' };
  if (gid) { const r = GEDUNG.rows.find(x => x.id === gid); if (r) { const o = gObj(r); JF.gedung = { nama:o.nama, alamat:o.alamat }; JF.pemohon = o.pemilik || ''; } }
  openModal(old ? '✏️ Ubah jadwal' : '📅 Jadwalkan Pemeriksaan',
    '<div class="f"><label>Nama bangunan gedung *</label>'+comboHtml('gedung', JF.gedung.nama, 'id="jfNama" onchange="jfPilihGedung(this.value)"', 'ketik atau pilih ▾')+'</div>'+
    '<div class="f"><label>Alamat</label><input id="jfAlamat" value="'+esc(JF.gedung.alamat||'')+'"></div>'+
    '<div class="grid g2"><div class="f"><label>Hari / tanggal *</label><input type="date" id="jfTgl" value="'+esc(JF.tanggal)+'"></div>'+
    '<div class="f"><label>Jam *</label><input type="time" id="jfJam" value="'+esc(JF.jam)+'"></div>'+
    '<div class="f"><label>Tim pemeriksa</label><select id="jfTim">'+[1,2,3,4].map(t => '<option value="'+t+'"'+(String(JF.tim)===String(t)?' selected':'')+'>TIM '+t+'</option>').join('')+'</select></div>'+
    '<div class="f"><label>Pemohon</label><input id="jfPemohon" value="'+esc(JF.pemohon)+'"></div>'+
    '<div class="f"><label>Nomor surat permohonan</label><input id="jfNo" value="'+esc(JF.noSurat)+'"></div>'+
    '<div class="f"><label>Tanggal surat permohonan</label><input type="date" id="jfTglS" value="'+esc(JF.tglSurat)+'"></div></div>'+
    '<div class="f"><label>Surat permohonan (PDF / foto)</label><div class="row" id="jfSurat"></div></div>'+
    '<div class="f"><label>Catatan</label><textarea id="jfCat" style="min-height:60px">'+esc(JF.catatan)+'</textarea></div>'+
    '<div class="f"><label>🔔 Ingatkan dengan notifikasi</label>'+INGAT.map(([k,l]) => '<label style="display:flex;gap:8px;align-items:center;font-weight:500;color:var(--tx);margin:6px 0"><input type="checkbox" id="jfI_'+k+'" style="width:auto"'+(JF.ingat[k]?' checked':'')+'> '+l+'</label>').join('')+'</div>'+
    '<button class="btn pri big" style="width:100%;justify-content:center" onclick="simpanJadwal()">💾 Simpan jadwal</button>');
  renderJfSurat();
}
function jfPilihGedung(v){ const r = gedungDipilih($('#jfNama'), v); if (!r) return; const o = gObj(r); $('#jfAlamat').value = o.alamat; if (!$('#jfPemohon').value) $('#jfPemohon').value = o.pemilik; }
function renderJfSurat(){
  $('#jfSurat').innerHTML = JF.suratFid ? '<span class="pill">📎 '+esc(JF.suratName)+'</span><button class="btn sm" onclick="lihatFile(\''+JF.suratFid+'\')">Lihat</button><button class="btn sm" onclick="JF.suratFid=null;renderJfSurat()">Hapus</button>' :
    '<label class="btn sm" style="margin:0;color:var(--tx)">📎 Upload surat permohonan<input type="file" accept="application/pdf,image/*" style="display:none" onchange="uploadSuratJF(event)"></label>';
}
async function uploadSuratJF(ev){ const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
  try { busy(true, 'Menyimpan surat…'); const r = await simpanFile(f); JF.suratFid = r.fid; JF.suratName = r.name; JF.suratMime = r.mime; renderJfSurat(); } catch(e){ toast('Gagal: ' + e.message); } busy(false); }
async function simpanJadwal(){
  const nama = $('#jfNama').value.trim(), tgl = $('#jfTgl').value, jam = $('#jfJam').value;
  if (!nama || !tgl || !jam) return toast('Isi nama gedung, tanggal dan jam');
  const r = gedungByName(nama), o = r ? gObj(r) : {};
  Object.assign(JF, { tanggal: tgl, jam, tim: $('#jfTim').value, pemohon: $('#jfPemohon').value.trim(), noSurat: $('#jfNo').value.trim(), tglSurat: $('#jfTglS').value, catatan: $('#jfCat').value.trim(),
    gedung: Object.assign({}, o.nama ? { nama:o.nama, alamat:o.alamat, wilayah:o.wilayah, fungsi:o.fungsi, lantai:o.lantai, luas:o.luas, luasLahan:o.luasLahan, pemilik:o.pemilik, telp:o.telp, koordinat:o.koordinat } : {}, { nama, alamat: $('#jfAlamat').value.trim() }) });
  INGAT.forEach(([k]) => JF.ingat[k] = $('#jfI_'+k).checked);
  if (!JF.id) JF.id = uid('j');
  await DB.put('jadwal', JF); JADWAL = JADWAL.filter(j => j.id !== JF.id).concat([JSON.parse(JSON.stringify(JF))]);
  const st = jadwalAlarms(JF);
  closeModal(); renderJadwal(); renderHome();
  toast('Jadwal disimpan' + (st === 'none' ? '' : st === 'inexact' ? ' · pengingat aktif (bisa meleset beberapa menit)' : NATIVE ? ' · pengingat aktif 🔔' : ''), 4000);
  if (st === 'web' && JF.status !== 'Batal' && jWaktu(JF) > Date.now()) tawarKalender(JF.id);
}
function jadwalAlarms(j, quiet){
  if (!NATIVE || !NATIVE.scheduleNotif) return NATIVE ? 'none' : 'web';
  INGAT.forEach(([k]) => NATIVE.cancelNotif(j.id + '_' + k));
  if (j.status !== 'Terjadwal') return 'none';
  const t = jWaktu(j); let st = 'none', any = false;
  INGAT.forEach(([k,,ms]) => {
    if (!(j.ingat||{})[k]) return; const at = t - ms; if (at <= Date.now() + 5000) return;
    const title = (k === 't0' ? '🚒 Waktunya pemeriksaan: ' : k === 'j1' ? '⏰ 1 jam lagi pemeriksaan: ' : '📅 Besok pemeriksaan: ') + j.gedung.nama;
    const body = hariTgl(j.tanggal) + ' pukul ' + j.jam + ' · TIM ' + j.tim + (j.gedung.alamat ? ' · ' + j.gedung.alamat : '');
    st = NATIVE.scheduleNotif(j.id + '_' + k, at, title, body, j.id, tujuanJadwal(j)); any = true;
  });
  if (any && !quiet && NATIVE.requestNotifPermission) NATIVE.requestNotifPermission();
  return any ? st : 'none';
}
// tujuan navigasi: koordinat bila ada, bila tidak alamat lengkap
function tujuanJadwal(j){ const g = j.gedung || {}; if (g.koordinat && /-?\d+\.\d+\s*,\s*-?\d+\.\d+/.test(g.koordinat)) return g.koordinat.replace(/\s+/g, '');
  return [g.nama, g.alamat, g.wilayah, SET.kota].filter(Boolean).join(', '); }
function bukaRute(dest){ const u = 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + encodeURIComponent(dest); if (NATIVE) NATIVE.openUrl(u); else window.open(u, '_blank'); }
function detailJadwal(id){
  const j = JADWAL.find(x => x.id === id); if (!j) return toast('Jadwal tidak ditemukan');
  const insp = j.inspId && INSP.find(r => r.id === j.inspId);
  openModal('📅 ' + j.gedung.nama,
    '<div class="kv">'+[['Hari / tanggal', hariTgl(j.tanggal)], ['Jam', j.jam], ['Tim', 'TIM ' + j.tim], ['Alamat', j.gedung.alamat], ['Pemohon', j.pemohon],
      ['No. surat permohonan', j.noSurat], ['Tgl surat', j.tglSurat ? fmtTgl(j.tglSurat) : ''], ['Catatan', j.catatan], ['Status', j.status],
      ['Pengingat', INGAT.filter(([k]) => (j.ingat||{})[k]).map(x => x[1]).join(', ') || '-']].filter(x => x[1]).map(x => '<div>'+x[0]+'</div><div>'+esc(x[1])+'</div>').join('')+'</div>'+
    '<div class="row" style="margin-top:14px">'+(j.status === 'Terjadwal' ? '<button class="btn pri" onclick="mulaiDariJadwal(\''+id+'\')">📝 Mulai inspeksi</button>' : '')+
      (insp ? '<button class="btn pri" onclick="detailInsp(\''+insp.id+'\')">📄 Lihat BAP</button>' : '')+
      (j.suratFid ? '<button class="btn" onclick="lihatFile(\''+j.suratFid+'\')">📎 Surat permohonan</button>' : '')+
      '<button class="btn" onclick="bukaRute(\''+esc(tujuanJadwal(j)).replace(/'/g, "\\'")+'\')">🗺️ Petunjuk arah</button></div>'+
    (WEB && j.status === 'Terjadwal' ? '<div class="row" style="margin-top:8px">' + tombolKalender(j) + '</div>' : '')+
    '<div class="row" style="margin-top:8px"><button class="btn sm" onclick="formJadwal(\''+id+'\')">✏️ Ubah</button>'+
      (j.status === 'Terjadwal' ? '<button class="btn sm" onclick="statusJadwal(\''+id+'\',\'Selesai\')">✔️ Tandai selesai</button><button class="btn sm" onclick="statusJadwal(\''+id+'\',\'Batal\')">✖️ Batalkan</button>' :
        '<button class="btn sm" onclick="statusJadwal(\''+id+'\',\'Terjadwal\')">↩️ Aktifkan lagi</button>')+
      '<button class="btn sm" onclick="hapusJadwal(\''+id+'\')">🗑️ Hapus</button></div>');
}
async function statusJadwal(id, st){ const j = JADWAL.find(x => x.id === id); if (!j) return; j.status = st; await DB.put('jadwal', j); jadwalAlarms(j, true); closeModal(); renderJadwal(); renderHome(); toast('Jadwal: ' + st); }
async function hapusJadwal(id){ if (!confirm('Hapus jadwal ini?')) return; const j = JADWAL.find(x => x.id === id); j.status = 'Batal'; jadwalAlarms(j, true);
  await DB.del('jadwal', id); JADWAL = JADWAL.filter(x => x.id !== id); closeModal(); renderJadwal(); renderHome(); }
async function mulaiDariJadwal(id){
  const j = JADWAL.find(x => x.id === id); if (!j) return;
  if (!(await siapDraftBaru())) return;
  D = blankDraft(j.tim);
  const r = gedungByName(j.gedung.nama); if (r) applyGedung(r);
  D.gedung = Object.assign({}, D.gedung, Object.fromEntries(Object.entries(j.gedung).filter(([k,v]) => v && k !== 'koordinat')));
  if (j.gedung.koordinat && !D.koordinat) D.koordinat = j.gedung.koordinat;
  D.permohonan = { pemohon: j.pemohon, no: j.noSurat, tgl: j.tglSurat, fid: j.suratFid, name: j.suratName, mime: j.suratMime };
  D.jadwalId = j.id;
  closeModal(); curStep = 0; initInspeksi(); saveDraft(); showPage('insp'); toast('Inspeksi dimulai dari jadwal');
}

/* ================= GEDUNG ================= */
function fillFilters(){
  const fs = [...new Set(GEDUNG.rows.map(r => gv(r,'fungsi')).filter(Boolean))].sort();
  $('#fFungsi').innerHTML = '<option value="">Semua fungsi</option>' + fs.map(f => '<option>'+esc(f)+'</option>').join('');
  const th = [...new Set(GEDUNG.rows.map(tahunRow).filter(Boolean))].sort().reverse();
  $('#fTahun').innerHTML = '<option value="">Semua tahun</option>' + th.map(t => '<option>'+t+'</option>').join('');
  $('#fTahun').style.display = th.length ? '' : 'none';
}
function renderGedung(){
  const q = norm($('#qG').value), ff = $('#fFungsi').value, fs = $('#fStat').value, ft = $('#fTahun').value;
  const rows = GEDUNG.rows.filter(r => {
    if (q && !norm(r.cells.join(' ')).includes(q)) return false;
    if (ff && gv(r,'fungsi') !== ff) return false;
    if (ft && tahunRow(r) !== ft) return false;
    if (fs) { const li = lastInsp(gv(r,'nama')); if (fs === 'belum' ? !!li : (!li || (fs === 'ada') !== !!(li.hasil && li.hasil.temuan))) return false; }
    return true; });
  $('#gInfo').textContent = GEDUNG.rows.length ? rows.length+' dari '+GEDUNG.rows.length+' gedung · sumber: '+GEDUNG.source+(GEDUNG.sheet ? ' ("'+GEDUNG.sheet+'")' : '') : 'Belum ada data gedung.';
  $('#gList').innerHTML = rows.slice(0, 300).map(r => { const li = lastInsp(gv(r,'nama'));
    return '<div class="it" onclick="detailGedung(\''+r.id+'\')"><div style="font-size:22px">🏢</div><div style="flex:1;min-width:0"><div class="t">'+esc(gv(r,'nama')||'(tanpa nama)')+'</div>'+
      '<div class="s">'+(tahunRow(r) ? '<span class="thn">📅 '+tahunRow(r)+'</span>' : '')+esc(gv(r,'tglPeriksa') ? 'Diperiksa ' + gv(r,'tglPeriksa') : '')+'</div>'+
      '<div class="s">'+esc([gv(r,'alamat'), gv(r,'wilayah')].filter(Boolean).join(', '))+'</div>'+
      '<div class="s">'+esc([gv(r,'fungsi'), gv(r,'lantai') && gv(r,'lantai')+' lt', gv(r,'pemilik')].filter(Boolean).join(' · '))+'</div></div>'+
      '<div style="text-align:right">'+(li ? temuanBadge(li.hasil)+'<div class="s">'+fmtTgl(li.tanggal)+'</div>' : '<span class="badge b-na">Belum diperiksa</span>')+'</div></div>';
  }).join('') + (rows.length > 300 ? '<div class="empty">Menampilkan 300 pertama, persempit pencarian…</div>' : '') || '<div class="empty">Tidak ada data</div>';
}
function detailGedung(id){
  const r = GEDUNG.rows.find(x => x.id === id); if (!r) return;
  const nama = gv(r,'nama'), hist = INSP.filter(x => norm(x.gedung.nama) === norm(nama)), ko = gv(r,'koordinat');
  openModal('🏢 '+(nama||'Gedung'),
    '<div class="kv">'+GEDUNG.headers.map((h,i) => r.cells[i] ? '<div>'+esc(h)+'</div><div>'+esc(r.cells[i])+'</div>' : '').join('')+'</div>'+
    '<div class="row" style="margin:14px 0"><button class="btn pri" onclick="closeModal();newInspeksi(\''+id+'\')">📝 Mulai inspeksi</button>'+
    '<button class="btn" onclick="formJadwal(null,\''+id+'\')">📅 Jadwalkan</button>'+
    ((ko||gv(r,'alamat')) ? '<button class="btn" onclick="bukaPeta(\''+esc(encodeURIComponent(ko||gv(r,'alamat')+' '+gv(r,'wilayah')))+'\')">🗺️ Peta</button>' : '')+
    (r.manual ? '<button class="btn" onclick="hapusGedung(\''+id+'\')">🗑️ Hapus</button>' : '')+'</div>'+
    '<h3 style="font-size:14px">Riwayat inspeksi ('+hist.length+')</h3><div class="list">'+
    (hist.map(h => '<div class="it" onclick="detailInsp(\''+h.id+'\')"><div style="flex:1"><div class="t">'+esc(h.noBap)+'</div><div class="s">'+fmtTgl(h.tanggal)+'</div></div>'+temuanBadge(h.hasil)+'</div>').join('') || '<div class="empty">Belum pernah diperiksa</div>')+'</div>');
}
function bukaPeta(q){ const u = 'https://www.google.com/maps/search/?api=1&query=' + q; if (NATIVE) NATIVE.openUrl(u); else window.open(u, '_blank'); }
function openTambahGedung(){
  const H = GEDUNG.headers.length ? GEDUNG.headers : FIELDS.map(f => f[1]);
  openModal('➕ Tambah gedung', H.map(h => '<div class="f"><label>'+esc(h)+'</label><input data-h="'+esc(h)+'"></div>').join('')+
    '<p class="sm mut">Gedung disimpan di HP ini. Untuk masuk ke spreadsheet induk, tambahkan juga di Google Sheets.</p><button class="btn pri" onclick="simpanGedungBaru()">💾 Simpan</button>');
}
async function simpanGedungBaru(){
  if (!GEDUNG.headers.length) { GEDUNG.headers = FIELDS.map(f => f[1]); GEDUNG.source = 'Input manual'; buildMap(); }
  const cells = GEDUNG.headers.map(h => { const i = $('#mBody [data-h="'+CSS.escape(h)+'"]'); return i ? i.value : ''; });
  if (!cells.some(Boolean)) return toast('Isi minimal nama gedung');
  GEDUNG.rows.push({ id: uid('m'), cells, manual: true });
  await DB.put('kv', GEDUNG, 'gedung'); closeModal(); fillFilters(); renderGedung(); renderHome(); toast('Gedung ditambahkan');
}
async function hapusGedung(id){ if (!confirm('Hapus gedung ini dari HP?')) return; GEDUNG.rows = GEDUNG.rows.filter(r => r.id !== id); await DB.put('kv', GEDUNG, 'gedung'); closeModal(); renderAll(); }

/* ================= INSPEKSI ================= */
let D = null, curStep = 0;
function defaultPetugas(tim){ const n = (SET.timPetugas||{})[tim || SET.tim] || []; return n.length ? n.map(x => ({ nama: x })) : [{ nama: '' }]; }
function blankDraft(tim){
  tim = String(tim || SET.tim || '1'); BUKA.clear();
  return { id: null, noBap: null, tim, tanggal: today(), jam: new Date().toTimeString().slice(0,5), dasar: '',
    permohonan: { pemohon:'', no:'', tgl:'', fid:null, name:'', mime:'' }, gedung: {}, koordinat: '', utama: {}, items: {}, fotos: [],
    temuan: '', rekomendasi: '', catatan: '', batasPerbaikan: batasOtomatis(today()), batasAuto: batasOtomatis(today()),
    perwakilan: { nama:'', jabatan:'', ttd:null }, petugas: defaultPetugas(tim), ttdKetua: { ttd: null }, jadwalId: null };
}
function lengkapiDraft(){
  D.utama = D.utama || {}; D.items = D.items || {}; D.fotos = D.fotos || []; D.tim = D.tim || SET.tim || '1';
  D.permohonan = D.permohonan || { pemohon:'', no:'', tgl:'', fid:null }; D.perwakilan = D.perwakilan || { nama:'', jabatan:'', ttd:null };
  D.petugas = (D.petugas && D.petugas.length) ? D.petugas.map(p => ({ nama: p.nama || '' })) : [{ nama: '' }];
  D.ttdKetua = D.ttdKetua || { ttd: null };
}
async function saveDraft(){
  if (!D) return;
  try { await DB.put('kv', D, 'draft'); $('#draftInfo').textContent = '💾 tersimpan ' + new Date().toTimeString().slice(0,5); }
  catch(e){ $('#draftInfo').textContent = '⚠️ gagal simpan draft'; }
}
let _sd; const saveDraftSoon = () => { clearTimeout(_sd); _sd = setTimeout(saveDraft, 400); };
function initInspeksi(){
  if (!D) D = blankDraft();
  lengkapiDraft();
  $('#hasilBox').style.display = D.noBap && D.savedAt ? 'block' : 'none';
  if (D.noBap && D.savedAt) showHasil(D);
  renderUtama(); renderChecklist(); bindForm(); renderSuratDraft(); renderFotoUmum(); renderPetugas();
  initPad('P', D.perwakilan); initPad('K', D.ttdKetua); go(curStep, true);
}
function draftBerisi(){ return D && !D.savedAt && (D.gedung.nama || Object.keys(D.items||{}).length || Object.keys(D.utama||{}).length); }
async function siapDraftBaru(){
  if (draftBerisi()) { if (!confirm('Ada draft "'+(D.gedung.nama||'tanpa nama')+'" yang belum disimpan jadi BAP. Buang dan mulai baru?')) return false; await buangFotoDraft(); }
  return true;
}
async function newInspeksi(gid){
  if (!(await siapDraftBaru())) { showPage('insp'); return; }
  D = blankDraft();
  if (gid) { const r = GEDUNG.rows.find(x => x.id === gid); if (r) applyGedung(r); }
  curStep = 0; initInspeksi(); const j = gid && sambungJadwal(true); saveDraft(); renderHome(); showPage('insp');
  if (j) { bindForm(); toast('Terhubung dengan jadwal ' + hariTgl(j.tanggal) + ' · surat permohonan disinkronkan', 4000); }
}
async function buangFotoDraft(){
  if (!D || D.savedAt) return;
  const used = new Set(); INSP.forEach(r => fidsOf(r).forEach(f => used.add(f)));
  for (const f of fidsOf(D)) if (!used.has(f)) { await DB.del('foto', f); delete FOTO_CACHE[f]; }
}
function fidsOf(r){ const a = []; Object.values(r.items||{}).forEach(x => { (x.fotos||[]).forEach(f => a.push(f.fid)); (x.rows||[]).forEach(w => ((w||{}).fotos||[]).forEach(f => a.push(f.fid))); }); Object.values(r.utama||{}).forEach(x => (x.fotos||[]).forEach(f => a.push(f.fid))); (r.fotos||[]).forEach(f => a.push(f.fid)); return a; }
async function resetDraft(){ if (!confirm('Buang draft ini dan mulai dari awal?')) return; await buangFotoDraft(); D = blankDraft(); curStep = 0; initInspeksi(); saveDraft(); renderHome(); }
function applyGedung(r){
  const o = gObj(r); D.gedung = { nama:o.nama, alamat:o.alamat, wilayah:o.wilayah, fungsi:o.fungsi, lantai:o.lantai, luas:o.luas, luasLahan:o.luasLahan, pemilik:o.pemilik, telp:o.telp };
  if (o.koordinat) D.koordinat = o.koordinat;
  const hp = GEDUNG.headers[MAP.pemilik];
  if (o.pemilik && hp && /penanggung|\bpj\b|pic|manager|direktur/i.test(hp) && !(D.perwakilan||{}).nama) D.perwakilan.nama = o.pemilik;
}
function pickGedung(v){ const r = gedungDipilih($('#pickG'), v); if (!r) return; applyGedung(r); const j = sambungJadwal(true); bindForm(); saveDraft();
  toast('Data gedung terisi otomatis' + (j ? ' · surat permohonan dari jadwal disinkronkan' : '')); }

/* --- sinkron dengan jadwal: inspeksi untuk gedung yang dijadwalkan memakai surat permohonan dari jadwal --- */
function jadwalCocok(){
  const n = norm(D.gedung.nama); if (!n) return null;
  const c = JADWAL.filter(j => j.status === 'Terjadwal' && norm(j.gedung.nama) === n);
  const t = new Date(D.tanggal || today()).getTime();
  return c.sort((a,b) => Math.abs(jWaktu(a) - t) - Math.abs(jWaktu(b) - t))[0] || null;
}
function sambungJadwal(quiet){
  let j = D.jadwalId && JADWAL.find(x => x.id === D.jadwalId);
  if (j && norm(j.gedung.nama) !== norm(D.gedung.nama)) { D.jadwalId = null; j = null; }
  if (!j) { j = jadwalCocok(); if (j) D.jadwalId = j.id; }
  if (j) {
    const p = D.permohonan = D.permohonan || {};
    if (!p.pemohon && j.pemohon) p.pemohon = j.pemohon;
    if (!p.no && j.noSurat) p.no = j.noSurat;
    if (!p.tgl && j.tglSurat) p.tgl = j.tglSurat;
    if (!p.fid && j.suratFid) Object.assign(p, { fid: j.suratFid, name: j.suratName, mime: j.suratMime });
    if (!D.koordinat && j.gedung.koordinat) D.koordinat = j.gedung.koordinat;
  }
  renderSuratDraft();
  if (j && !quiet) toast('Terhubung dengan jadwal ' + hariTgl(j.tanggal) + ' · surat permohonan disinkronkan');
  return j;
}
// nomor HP Indonesia: +62 / 62 menjadi 0, tanpa spasi & tanda hubung
const normTelp = t => { let x = String(t||'').replace(/[^\d+]/g, ''); if (x.indexOf('+62') === 0) x = '0' + x.slice(3); else if (x.indexOf('62') === 0 && x.length > 10) x = '0' + x.slice(2); return x.replace(/\+/g, ''); };
function ambilKontak(){
  const isi = (nama, no) => { if (nama) D.perwakilan.nama = nama; if (no) D.gedung.telp = normTelp(no); bindForm(); saveDraft();
    toast('Terisi dari kontak: ' + (nama || '') + (no ? ' · ' + normTelp(no) : '')); };
  if (NATIVE && NATIVE.pilihKontak) { const id = uid('k'); CBS[id] = (ok, nama, no) => { if (ok) isi(nama, no); }; NATIVE.pilihKontak(id); return; }
  if (navigator.contacts && navigator.contacts.select)
    navigator.contacts.select(['name', 'tel'], { multiple: false }).then(a => { const c = a && a[0]; if (c) isi((c.name||[])[0] || '', (c.tel||[])[0] || ''); }).catch(() => {});
  else toast('Membuka kontak hanya tersedia di aplikasi Android (APK)');
}
function lepasJadwal(){ D.jadwalId = null; renderSuratDraft(); saveDraft(); }
// unggahan surat di inspeksi ikut tersimpan di jadwalnya
async function suratKeJadwal(){
  const j = D.jadwalId && JADWAL.find(x => x.id === D.jadwalId); if (!j) return;
  const p = D.permohonan || {};
  Object.assign(j, { suratFid: p.fid || null, suratName: p.name || '', suratMime: p.mime || '' });
  if (!j.pemohon && p.pemohon) j.pemohon = p.pemohon; if (!j.noSurat && p.no) j.noSurat = p.no; if (!j.tglSurat && p.tgl) j.tglSurat = p.tgl;
  await DB.put('jadwal', j);
}
const getP = (o, p) => p.split('.').reduce((a,k) => a && a[k], o);
const setP = (o, p, v) => { const ks = p.split('.'); let a = o; ks.slice(0,-1).forEach(k => a = a[k] = a[k] || {}); a[ks[ks.length-1]] = v; };
function bindForm(){
  $$('[data-b]').forEach(el => { el.value = getP(D, el.dataset.b) || ''; el.oninput = () => { setP(D, el.dataset.b, el.value); saveDraftSoon(); }; });
  const nm = $('[data-b="gedung.nama"]'); if (nm) nm.onchange = () => { if (sambungJadwal()) { bindForm(); saveDraft(); } };
  const pj = $('#pjInfo'); if (pj) pj.innerHTML = D.perwakilan.nama ? '<b>' + esc(D.perwakilan.nama) + '</b>' + (D.perwakilan.jabatan ? ' · ' + esc(D.perwakilan.jabatan) : '') :
    '<span class="mut">Nama penanggung jawab diisi di langkah <b>Data Gedung</b>.</span>';
}
function renderSuratDraft(){
  const p = D.permohonan || {}, j = D.jadwalId && JADWAL.find(x => x.id === D.jadwalId);
  const jl = $('#jadwalLink'); if (jl) jl.innerHTML = j ? '<div class="linkjadwal"><span style="flex:1">🔗 Terhubung dengan jadwal <b>' + esc(hariTgl(j.tanggal)) + ' ' + esc(j.jam||'') +
    '</b>' + (j.suratFid ? ' · surat permohonan disinkronkan' : '') + '</span><button class="btn sm" onclick="lepasJadwal()">Lepas</button></div>' : '';
  $('#suratWrap').innerHTML = p.fid ? '<span class="pill">📎 '+esc(p.name||'surat permohonan')+'</span><button class="btn sm" onclick="lihatFile(\''+p.fid+'\')">Lihat</button><button class="btn sm" onclick="D.permohonan.fid=null;suratKeJadwal();renderSuratDraft();saveDraft()">Hapus</button>' :
    '<label class="btn sm" style="margin:0;color:var(--tx)">📎 Upload surat permohonan (PDF / foto)<input type="file" accept="application/pdf,image/*" style="display:none" onchange="uploadSuratDraft(event)"></label>';
}
async function uploadSuratDraft(ev){ const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
  try { busy(true, 'Menyimpan surat…'); const r = await simpanFile(f); Object.assign(D.permohonan, { fid: r.fid, name: r.name, mime: r.mime }); await suratKeJadwal(); renderSuratDraft(); saveDraft(); } catch(e){ toast('Gagal: ' + e.message); } busy(false); }
function go(n, silent){
  n = Math.max(0, Math.min(4, n));
  if (!silent && n > 0 && !D.gedung.nama) { toast('Isi nama bangunan dulu'); n = 0; }
  curStep = n;
  $$('#steps button').forEach((b,i) => b.classList.toggle('on', i===n));
  $$('.step').forEach((s,i) => s.classList.toggle('on', i===n));
  $('#bPrev').style.visibility = n===0 ? 'hidden' : 'visible';
  $('#bNext').style.visibility = n===4 ? 'hidden' : 'visible';
  if (n===2 && !D.savedAt && (D.batasAuto === undefined || !D.batasPerbaikan || D.batasPerbaikan === D.batasAuto)) { D.batasPerbaikan = D.batasAuto = batasOtomatis(D.tanggal); }
  bindForm();
  if (n===1 || n===2) posisiAwal();
  if (n===2) susunOtomatis(true); // diperbarui otomatis selama teks belum diubah manual
  if (n===3) resizePads();
  if (n===4) renderRingkasan();
  if (!silent) window.scrollTo({top:0, behavior:'smooth'});
}
$$('#steps button').forEach(b => b.onclick = () => go(+b.dataset.s));

/* --- penilaian --- */
const wajibU = (u, s) => s.wajib === undefined ? u.wajib : s.wajib;
function hitung(d){
  d = d || D; const U = d.utama || {}, I = d.items || {};
  let all = 0, done = 0, temuan = 0, kritis = 0, ada = 0, tidak = 0;
  UTAMA.forEach(u => { all++; const s = U[u.kode] || {}; if (!s.ada) return; done++;
    if (s.ada === 'N') { tidak++; if (wajibU(u, s)) { temuan++; kritis++; } return; }
    ada++;
    u.items.forEach(it => { if (it.data) return; all++; const v = (I[it.id]||{}).v; if (!v) return; done++; if (v === 'K' || v === 'T') temuan++; }); });
  LAIN.forEach(g => g.items.forEach(it => { all++; const v = (I[it.id]||{}).v; if (!v) return; done++; if (v === 'K' || v === 'T') { temuan++; if (v === 'T' && it.kritis) kritis++; } }));
  return { all, done, temuan, kritis, ada, tidak, utamaDipilih: UTAMA.filter(u => (U[u.kode]||{}).ada).length };
}
function updProg(){
  const h = hitung();
  $('#sbDone').textContent = h.done + '/' + h.all;
  $('#sbProg').style.width = (h.done/h.all*100) + '%';
  $('#sbTem').outerHTML = (h.done ? temuanBadge(h) : '<span class="badge b-na">-</span>').replace('<span ', '<span id="sbTem" ');
  LAIN.forEach(g => { const el = $('#cnt-'+g.kode); if (el) el.textContent = g.items.filter(i => (D.items[i.id]||{}).v).length+'/'+g.items.length; });
  UTAMA.forEach(u => { const el = $('#us-'+u.kode); if (el) el.innerHTML = uRingkas(u); });
}
// ringkasan kecil di judul kartu komponen utama (terlihat saat kartu ditutup)
function uRingkas(u){
  const s = D.utama[u.kode] || {};
  if (s.ada === 'N') return '<span class="badge '+(wajibU(u,s)?'b-bad':'b-na')+'">TIDAK ADA</span>';
  if (s.ada !== 'Y') return '<span class="badge b-na">belum dipilih</span>';
  const r = u.items.filter(it => !it.data), n = r.filter(it => (D.items[it.id]||{}).v).length;
  return '<span class="badge b-ok">ADA</span> <span class="sm mut">'+n+'/'+r.length+'</span>';
}

/* isian data: field tunggal & baris yang bisa ditambah */
function inp(f, val, call){
  val = val == null ? '' : String(val);
  const lab = '<label>'+esc(f.l)+(f.unit ? ' ('+esc(f.unit)+')' : '')+'</label>';
  let el;
  if (f.t === 'select') el = '<select onchange="'+call+'"><option value="">— pilih —</option>'+f.opts.map(o => '<option'+(o===val?' selected':'')+'>'+esc(o)+'</option>').join('')+'</select>';
  else if (f.t === 'combo') el = comboHtml(f.opts, val, 'oninput="'+call+'"', f.ph || 'ketik atau pilih ▾');
  else el = '<input '+(f.t==='number' ? 'type="number" inputmode="decimal" min="0" step="any" ' : '')+'placeholder="'+esc(f.ph||'')+'" value="'+esc(val)+'" oninput="'+call+'">';
  return '<div class="f"'+(f.full ? ' style="grid-column:1/-1"' : '')+'>'+lab+el+'</div>';
}
function ciHtml(it, kritis){
  const x = D.items[it.id] || {}, id = it.id;
  let h = '<div class="ci'+(it.data ? ' data' : '')+'" id="ci-'+id+'"><div class="nm">'+esc(it.nama)+(kritis ? '<span class="kr">KRITIS</span>' : '')+'</div>';
  if (!it.data) h += '<div class="opts">'+['B','K','T','N'].map(v => '<button class="opt '+v+(x.v===v?' on':'')+'" onclick="setNilai(\''+id+'\',\''+v+'\')">'+(v==='N'?'N/A':v)+'</button>').join('')+'</div>';
  if (it.fields) h += '<div class="grid g2">' + it.fields.map(f => inp(f, (x.f||{})[f.k], "setIF('"+id+"','"+f.k+"',this.value)")).join('') + '</div>';
  if (it.rows) {
    h += (x.rows||[]).map((r, i) => '<div class="unit"><div class="row" style="justify-content:space-between"><b class="sm">'+esc(it.rows.lbl)+' '+(i+1)+'</b>'+
      '<button class="btn sm" onclick="delRow(\''+id+'\','+i+')">✕</button></div><div class="grid g2" style="margin-top:4px">'+
      it.rows.cols.filter(f => !f.jika || r[f.jika[0]] === f.jika[1]).map(f => inp(f, r[f.k], "setRow('"+id+"',"+i+",'"+f.k+"',this.value)")).join('')+'</div>'+
      (it.rows.foto ? fotoBtns('R:'+id+':'+i, it.rows.foto) : '')+'</div>').join('');
    h += '<button class="btn sm" style="margin-bottom:8px" onclick="addRow(\''+id+'\')">➕ '+esc(it.rows.add)+'</button>';
    if (it.total) h += ' <span class="sm mut" id="tot-'+id+'">'+esc(totalTeks(it, x))+'</span>';
  }
  h += '<div class="f" style="margin-bottom:8px"><input placeholder="Keterangan / kondisi lapangan…" value="'+esc(x.note||'')+'" oninput="setNote(\''+id+'\',this.value)"></div>'+
    fotoBtns(id, it.fotoLbl || 'Foto') + '</div>';
  return h;
}
const totalTeks = (it, x) => { const n = ((x||{}).rows||[]).reduce((a, r) => a + (+String(r[it.total.k]||'').replace(',','.') || 0), 0); return n ? 'Jumlah seluruhnya: ' + satuan(n, it.total.unit) : ''; };
const iState = id => (D.items[id] = D.items[id] || {});
// tombol foto: Kamera (langsung foto, diberi stempel waktu & alamat) dan Upload (dari galeri / file)
function fotoBtns(target, judul, blok){
  const t = target.replace(/'/g, '');
  return (blok ? '<label>'+esc(judul)+'</label>' : '') + '<div class="fotobar">'+(blok ? '' : '<span class="ttl">'+esc(judul)+'</span>')+
    '<label class="camlbl"><svg class="i"><use href="#i-cam"/></svg>Kamera<input type="file" accept="image/*" capture="environment" onchange="addFoto(event,\''+t+'\',1)"></label>'+
    '<label class="camlbl"><svg class="i"><use href="#i-img"/></svg>Upload<input type="file" accept="image/*" multiple onchange="addFoto(event,\''+t+'\')"></label></div>'+
    '<div class="thumbs" id="th-'+thId(t)+'"></div>';
}
const thId = t => t.replace(/:/g, '-');
function thumbsCi(id){ renderThumbs(id); const it = (ITEM[id]||{}).it; if (it && it.rows && it.rows.foto) ((D.items[id]||{}).rows||[]).forEach((r, i) => renderThumbs('R:'+id+':'+i)); }
function rerenderCi(id){ const m = ITEM[id], el = $('#ci-'+id); if (!m || !el) return; el.outerHTML = ciHtml(m.it, m.g && m.it.kritis); thumbsCi(id); }
function setIF(id, k, v){ const x = iState(id); x.f = x.f || {}; x.f[k] = v; saveDraftSoon(); }
function setRow(id, i, k, v){ const x = iState(id); x.rows[i][k] = v; const it = ITEM[id].it; if (it.total) { const t = $('#tot-'+id); if (t) t.textContent = totalTeks(it, x); }
  if (it.rows.cols.some(c => c.jika && c.jika[0] === k)) rerenderCi(id); saveDraftSoon(); }
function addRow(id){ const x = iState(id); (x.rows = x.rows || []).push({}); rerenderCi(id); saveDraftSoon(); }
function delRow(id, i){ const x = iState(id); x.rows.splice(i, 1); rerenderCi(id); saveDraftSoon(); }
function initRows(u){ u.items.forEach(it => { if (!it.rows) return; const x = iState(it.id); if (!(x.rows||[]).length) x.rows = (it.rows.init || [{}]).map(o => Object.assign({}, o)); }); }

const BUKA = new Set();
function utamaCard(u){
  const s = D.utama[u.kode] || {}, k = u.kode;
  let h = '<details class="grp ucard '+(s.ada||'')+'" id="u-'+k+'"'+(BUKA.has(k) ? ' open' : '')+' ontoggle="togU(this,\''+k+'\')"><summary><span class="unum">'+u.no+'</span>'+
    '<span class="uttl">'+esc(u.nama)+'<small id="us-'+k+'">'+uRingkas(u)+'</small></span></summary>'+
    '<div class="yn"><button class="ynb Y'+(s.ada==='Y'?' on':'')+'" onclick="setAda(\''+k+'\',\'Y\')">✅ ADA</button><button class="ynb N'+(s.ada==='N'?' on':'')+'" onclick="setAda(\''+k+'\',\'N\')">❌ TIDAK ADA</button></div>';
  const fl = s.ada === 'Y' ? u.fotoLbl : (u.fotoLbl ? 'Dokumentasi' : null);
  const foto = (fl || (s.fotos||[]).length) ? '<div style="margin-top:12px">' + fotoBtns('U:'+k, fl || 'Dokumentasi', 1) + '</div>' : '';
  if (s.ada === 'Y') {
    h += '<div class="ubody">' + u.items.map(it => ciHtml(it)).join('') + foto + '</div>';
  } else if (s.ada === 'N') {
    const w = wajibU(u, s);
    h += '<div class="ubody"><label>Apakah komponen ini dipersyaratkan untuk bangunan ini?</label><div class="chips">'+
      '<button class="chipb'+(w?' on':'')+'" onclick="setWajib(\''+k+'\',true)">Ya, dipersyaratkan (temuan)</button>'+
      '<button class="chipb'+(!w?' on':'')+'" onclick="setWajib(\''+k+'\',false)">Tidak dipersyaratkan</button></div>' + foto + '</div>';
  }
  return h + '</details>';
}
function togU(el, k){ if (el.open) BUKA.add(k); else BUKA.delete(k); }
function hydrateUtama(u){ renderThumbs('U:'+u.kode); if ((D.utama[u.kode]||{}).ada === 'Y') u.items.forEach(it => thumbsCi(it.id)); }
function renderUtama(){ $('#utamaWrap').innerHTML = UTAMA.map(utamaCard).join(''); UTAMA.forEach(hydrateUtama); updProg(); }
function rerenderU(k){ const u = UTAMA.find(x => x.kode === k); const el = $('#u-'+k); if (!el) return; el.outerHTML = utamaCard(u); hydrateUtama(u); updProg(); saveDraftSoon(); }
const uState = k => (D.utama[k] = D.utama[k] || {});
function setAda(k, v){ const s = uState(k); s.ada = s.ada === v ? null : v; if (s.ada === 'Y') initRows(UTAMA.find(x => x.kode === k)); BUKA.add(k); rerenderU(k); }
function setWajib(k, b){ uState(k).wajib = b; rerenderU(k); }
function renderChecklist(){
  $('#checklist').innerHTML = LAIN.map(g => '<details class="grp"><summary>'+g.romawi+'. '+esc(g.nama)+'<span class="cnt" id="cnt-'+g.kode+'"></span></summary>'+
    g.items.map(it => ciHtml(it, it.kritis)).join('')+'</details>').join('');
  LAIN.forEach(g => g.items.forEach(it => thumbsCi(it.id)));
  updProg();
}
function setNilai(id, v){
  const x = iState(id); x.v = x.v === v ? null : v;
  $$('#ci-'+id+' .opt').forEach(b => b.classList.toggle('on', b.classList.contains(x.v||'-')));
  updProg(); saveDraftSoon();
}
function setNote(id, t){ iState(id).note = t; saveDraftSoon(); }
function setSisa(v){
  const ids = []; LAIN.forEach(g => g.items.forEach(it => ids.push(it.id)));
  UTAMA.forEach(u => { if ((D.utama[u.kode]||{}).ada === 'Y') u.items.forEach(it => { if (!it.data) ids.push(it.id); }); });
  ids.forEach(id => { const x = iState(id); if (!x.v) x.v = v; });
  renderUtama(); renderChecklist(); saveDraft();
}

/* --- foto --- */
function compress(file, max, stempel){
  return new Promise((res, rej) => { const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => { const M = max || 1280, s = Math.min(1, M/Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width*s); c.height = Math.round(img.height*s);
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      if (stempel) gambarStempel(ctx, c.width, c.height, stempel);
      res({ data: c.toDataURL('image/jpeg', 0.75), w: c.width, h: c.height }); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Gambar tidak bisa dibaca')); }; img.src = url; });
}
// kotak keterangan di pojok kiri bawah foto: waktu, alamat, koordinat
function gambarStempel(ctx, W, H, st){
  const fs = Math.max(13, Math.round(Math.min(W, H) * 0.034)), pad = Math.round(fs * 0.7), lh = Math.round(fs * 1.3), maxW = W * 0.86;
  const wrap = (t, font) => { ctx.font = font; const out = []; let cur = '';
    String(t).split(/\s+/).forEach(w => { const c = cur ? cur + ' ' + w : w; if (ctx.measureText(c).width > maxW - pad*2 && cur) { out.push(cur); cur = w; } else cur = c; });
    if (cur) out.push(cur); return out.slice(0, 3); };
  const fB = '700 ' + Math.round(fs*1.12) + 'px sans-serif', fN = '500 ' + fs + 'px sans-serif', fS = '500 ' + Math.round(fs*0.86) + 'px sans-serif';
  const L = [[st.waktu, fB, '#ffffff']].concat(st.alamat ? wrap(st.alamat, fN).map(t => [t, fN, '#ffffff']) : [])
    .concat(st.koordinat ? [['📍 ' + st.koordinat, fS, '#ffd27a']] : []).concat([[st.sumber, fS, '#ffd27a']]);
  let w = 0; L.forEach(([t, f]) => { ctx.font = f; w = Math.max(w, ctx.measureText(t).width); });
  const bw = Math.min(W - pad*2, w + pad*2 + Math.round(fs*0.35)), bh = L.length * lh + pad*1.2, x = pad, y = H - bh - pad;
  ctx.fillStyle = 'rgba(0,0,0,.55)'; if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, bw, bh, fs*0.5); ctx.fill(); } else ctx.fillRect(x, y, bw, bh);
  ctx.fillStyle = '#ff6a1a'; ctx.fillRect(x, y + fs*0.4, Math.round(fs*0.22), bh - fs*0.8);
  ctx.textBaseline = 'top'; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 3;
  L.forEach(([t, f, col], i) => { ctx.font = f; ctx.fillStyle = col; ctx.fillText(t, x + pad + Math.round(fs*0.3), y + pad*0.7 + i*lh); });
  ctx.shadowBlur = 0;
}
let POS = null, _posT = 0; const ALAMAT_CACHE = {};
function posisiAwal(){ if (Date.now() - _posT < 60000 || !navigator.geolocation) return; _posT = Date.now();
  navigator.geolocation.getCurrentPosition(p => { POS = { lat: p.coords.latitude, lon: p.coords.longitude, t: Date.now() }; alamatDari(POS); }, () => {}, { enableHighAccuracy: true, timeout: 20000, maximumAge: 120000 }); }
function posisiKini(){
  return new Promise(res => {
    if (!navigator.geolocation) return res(POS);
    let done = false; const fin = v => { if (!done) { done = true; res(v); } };
    setTimeout(() => fin(POS), 7000);
    navigator.geolocation.getCurrentPosition(p => { POS = { lat: p.coords.latitude, lon: p.coords.longitude, t: Date.now() }; fin(POS); }, () => fin(POS),
      { enableHighAccuracy: true, timeout: 6500, maximumAge: 90000 });
  });
}
function alamatDari(p){
  if (!p) return Promise.resolve('');
  const key = p.lat.toFixed(4) + ',' + p.lon.toFixed(4);
  if (ALAMAT_CACHE[key] !== undefined) return Promise.resolve(ALAMAT_CACHE[key]);
  if (!NATIVE || !NATIVE.reverseGeocode) return alamatOsm(p).then(v => { if (v) ALAMAT_CACHE[key] = v; return v; });
  return new Promise(res => {
    const id = 'g' + Math.random().toString(36).slice(2); let done = false;
    const fin = v => { if (done) return; done = true; delete CBS[id]; if (v) ALAMAT_CACHE[key] = v; res(v || ''); };
    CBS[id] = (ok, txt) => fin(ok ? txt : ''); setTimeout(() => fin(''), 6000);
    try { NATIVE.reverseGeocode(p.lat, p.lon, id); } catch(e){ fin(''); }
  });
}
function alamatOsm(p){
  if (!navigator.onLine || !window.fetch) return Promise.resolve('');
  const ac = window.AbortController ? new AbortController() : null, tm = setTimeout(() => ac && ac.abort(), 6000);
  return fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=id&lat=' + p.lat + '&lon=' + p.lon, ac ? { signal: ac.signal } : {})
    .then(r => r.ok ? r.json() : null).then(j => { clearTimeout(tm); if (!j) return ''; const a = j.address || {};
      const jl = [a.road, a.house_number && 'No. ' + a.house_number].filter(Boolean).join(' ');
      const t = [jl, a.neighbourhood || a.hamlet, a.village || a.suburb, a.city_district || a.district, a.city || a.town || a.county, a.state].filter(Boolean);
      return [...new Set(t)].join(', ') || String(j.display_name || ''); })
    .catch(() => { clearTimeout(tm); return ''; });
}
async function dataStempel(){
  const p = await posisiKini();
  let alamat = p ? await alamatDari(p) : '';
  if (!alamat) alamat = [D.gedung.nama, D.gedung.alamat, D.gedung.wilayah, SET.kota].filter(Boolean).join(', ');
  const n = new Date(), z = x => String(x).padStart(2, '0');
  return { waktu: HARI_ID[n.getDay()] + ', ' + n.getDate() + ' ' + BLN[n.getMonth()] + ' ' + n.getFullYear() + '  ' + z(n.getHours()) + ':' + z(n.getMinutes()) + ':' + z(n.getSeconds()) + ' WIB',
    alamat, koordinat: p ? p.lat.toFixed(6) + ', ' + p.lon.toFixed(6) : (D.koordinat || ''), sumber: 'SIP KE · TIM ' + (D.tim || SET.tim || '-') + (D.gedung.nama ? ' · ' + D.gedung.nama : '') };
}
function fotoArr(target){
  if (!target) return D.fotos;
  if (target.indexOf('R:') === 0) { const [, id, i] = target.split(':'); const r = ((iState(id).rows = iState(id).rows || [])[+i] = iState(id).rows[+i] || {}); return (r.fotos = r.fotos || []); }
  if (target.indexOf('U:') === 0) { const s = uState(target.slice(2)); return (s.fotos = s.fotos || []); }
  D.items[target] = D.items[target] || {}; return (D.items[target].fotos = D.items[target].fotos || []);
}
async function addFoto(ev, target, kamera){
  const files = [...ev.target.files]; ev.target.value = ''; if (!files.length) return;
  let st = null;
  if (kamera && SET.stempel !== 'tidak') { busy(true, 'Menambahkan waktu & lokasi pada foto…'); try { st = await dataStempel(); } catch(e){} busy(false); }
  for (const f of files) {
    try { const r = await compress(f, 1280, st); const fid = await fotoPut(r);
      if (target) { fotoArr(target).push({ fid }); renderThumbs(target); }
      else { const cap = prompt('Keterangan foto (opsional):', '') || ''; D.fotos.push({ fid, caption: cap }); renderFotoUmum(); }
    } catch(e){ toast('Gagal menyimpan foto: ' + e.message); }
  }
  saveDraft();
}
function hydrate(el){ el.querySelectorAll('img[data-fid]').forEach(async im => { const f = await fotoGet(im.dataset.fid); if (f) im.src = f.data; }); }
function renderThumbs(target){
  const el = $('#th-' + thId(target)); if (!el) return;
  let arr;
  if (target.indexOf('R:') === 0) { const [, id, i] = target.split(':'); arr = ((((D.items[id]||{}).rows||[])[+i])||{}).fotos || []; }
  else arr = target.indexOf('U:') === 0 ? ((D.utama[target.slice(2)]||{}).fotos || []) : ((D.items[target]||{}).fotos || []);
  el.innerHTML = arr.map((f,i) => '<div class="th"><img data-fid="'+f.fid+'"><button class="x" onclick="delFoto(\''+target+'\','+i+')">✕</button></div>').join('');
  hydrate(el);
}
function renderFotoUmum(){ const el = $('#fotoUmum'); el.innerHTML = D.fotos.map((f,i) => '<div class="th" title="'+esc(f.caption)+'"><img data-fid="'+f.fid+'"><button class="x" onclick="delFoto(null,'+i+')">✕</button></div>').join(''); hydrate(el); }
function delFoto(target, i){ fotoArr(target).splice(i,1); if (target) renderThumbs(target); else renderFotoUmum(); saveDraft(); }
function ambilGPS(){
  if (!navigator.geolocation) return toast('GPS tidak tersedia');
  toast('Mengambil lokasi… pastikan GPS aktif', 5000);
  navigator.geolocation.getCurrentPosition(p => { D.koordinat = p.coords.latitude.toFixed(6)+', '+p.coords.longitude.toFixed(6); bindForm(); saveDraft(); toast('Lokasi didapat (±'+Math.round(p.coords.accuracy)+' m)'); },
    e => toast('Gagal GPS: ' + e.message + '. Aktifkan lokasi & izinkan aplikasi.', 5000), { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
}

/* --- temuan --- */
const singkat = n => String(n).replace(/\s*\([^)]*\)\s*/g, ' ').trim();
// Susun temuan & rekomendasi dari hasil pemeriksaan. Tiap temuan dipisah baris kosong; keterangan menjorok di bawahnya.
function susunTeks(d){
  const tm = [], rk = [];
  const butir = (judul, it, x) => {
    const det = x.note ? ['Keterangan: ' + x.note.trim().replace(/\.?$/, '.')] : [];
    // keterangan per titik uji yang tidak berfungsi (mis. detektor)
    if (it.rows && it.rows.temuan) (x.rows||[]).forEach((r, i) => { if (it.rows.temuan(r) && r.ket) det.push(it.rows.fmt(r, i)[0] + ': ' + r.ket.trim().replace(/\.?$/, '.')); });
    tm.push([judul + (det.length ? '' : '.')].concat(det));
  };
  UTAMA.forEach(u => { const s = (d.utama||{})[u.kode] || {};
    if (s.ada === 'N' && wajibU(u, s)) { tm.push([u.nama + ' belum tersedia.']); rk.push(u.rekTidak); }
    if (s.ada !== 'Y') return;
    u.items.forEach(it => { const x = (d.items||{})[it.id] || {}; if (!it.data && (x.v === 'K' || x.v === 'T')) { butir(singkat(u.nama) + ' - ' + singkat(it.nama), it, x); rk.push(it.rek); } }); });
  LAIN.forEach(g => g.items.forEach(it => { const x = (d.items||{})[it.id] || {}; if (x.v === 'K' || x.v === 'T') { butir(singkat(it.nama), it, x); rk.push(it.rek); } }));
  const wajib = String(SET.rekWajib == null ? REK_WAJIB_DEFAULT : SET.rekWajib).split('\n').map(t => t.trim()).filter(Boolean);
  const rku = [...new Set(rk)].concat(wajib);
  // tiap butir diakhiri ";", sebelum terakhir "; dan", terakhir "."
  const tanda = (t, i, n) => t.replace(/\s*[;,.]?\s*(\bdan|\bserta)?\s*[;,.]?\s*$/i, '') + (i === n - 1 ? '.' : i === n - 2 ? '; dan' : ';');
  return {
    temuan: tm.length ? tm.map((t, i) => (i+1) + '. ' + t[0] + t.slice(1).map(l => '\n   ' + l).join('')).join('\n\n') : 'Tidak terdapat temuan pada komponen yang diperiksa.',
    rekomendasi: rku.length ? rku.map((t, i) => (i+1) + '. ' + tanda(t, i, rku.length)).join('\n') : '-'
  };
}
function susunOtomatis(silent){
  const manual = (D.temuan && D.temuan !== D.autoTemuan) || (D.rekomendasi && D.rekomendasi !== D.autoRek);
  if (!silent && manual && !confirm('Teks temuan/rekomendasi sudah diubah manual. Timpa dengan susunan otomatis?')) return;
  const t = susunTeks(D);
  if (!silent || !D.temuan || D.temuan === D.autoTemuan) D.temuan = t.temuan;
  if (!silent || !D.rekomendasi || D.rekomendasi === D.autoRek) D.rekomendasi = t.rekomendasi;
  D.autoTemuan = t.temuan; D.autoRek = t.rekomendasi;
  bindForm(); saveDraft();
}

/* --- tanda tangan: ketuk kotak → layar tanda tangan besar --- */
const PADS = {};
function initPad(key, holder){ PADS[key] = holder; renderPad(key); }
function renderPad(key){
  const el = $('#pad'+key), h = PADS[key]; if (!el || !h) return;
  el.innerHTML = h.ttd ? '<img src="'+h.ttd+'" alt="tanda tangan">' :
    '<img style="visibility:hidden" alt=""><div class="ph"><svg class="i"><use href="#i-pen"/></svg>Ketuk untuk tanda tangan</div>';
}
function resizePads(){ Object.keys(PADS).forEach(renderPad); }
function clearPad(key){ const h = PADS[key]; if (!h) return; h.ttd = null; renderPad(key); saveDraft(); }
const TTD = { key: null, ink: false };
function bukaTtd(key){
  TTD.key = key; TTD.ink = false;
  $('#ttdTtl').textContent = key === 'P' ? 'Tanda tangan Penanggung Jawab' : 'Tanda tangan Ketua Tim';
  const nm = key === 'P' ? D.perwakilan.nama : (D.petugas[0]||{}).nama;
  $('#ttdNama').textContent = nm ? '( ' + nm + ' )' : 'Tanda tangan di dalam kotak putih';
  $('#ttdBox').classList.add('on');
  // ukuran kanvas dari tata letak (clientWidth tidak terpengaruh animasi zoom), posisi jari dipetakan ulang tiap sentuhan
  const c = $('#ttdCanvas'), dpr = Math.min(2.5, window.devicePixelRatio || 1);
  c.width = Math.round(c.clientWidth * dpr); c.height = Math.round(c.clientHeight * dpr);
  const ctx = c.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = ctx.fillStyle = '#0d2a6b';
  let draw = false, last = null, lw = 0;
  const pos = e => { const b = c.getBoundingClientRect(), k = c.width / b.width; return { x: (e.clientX - b.left) * k, y: (e.clientY - b.top) * (c.height / b.height), k }; };
  c.onpointerdown = e => { e.preventDefault(); draw = true; try { c.setPointerCapture(e.pointerId); } catch(_){}
    last = pos(e); lw = 3.2 * last.k; ctx.beginPath(); ctx.arc(last.x, last.y, lw / 2, 0, 7); ctx.fill(); TTD.ink = true; };
  c.onpointermove = e => { if (!draw) return; e.preventDefault();
    const evs = (e.getCoalescedEvents && e.getCoalescedEvents().length) ? e.getCoalescedEvents() : [e];
    evs.forEach(ev => { const p = pos(ev), d = Math.hypot(p.x - last.x, p.y - last.y) / p.k;
      lw = lw * 0.7 + Math.max(2.2, Math.min(4.4, 5 - d * 0.12)) * p.k * 0.3; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; });
    TTD.ink = true; };
  c.onpointerup = c.onpointercancel = () => { draw = false; };
}
function ttdHapus(){ const c = $('#ttdCanvas'); c.getContext('2d').clearRect(0, 0, c.width, c.height); TTD.ink = false; }
function ttdTutup(){ $('#ttdBox').classList.remove('on'); TTD.key = null; }
function ttdSimpan(){
  const key = TTD.key, h = PADS[key]; if (!key || !h) return ttdTutup();
  if (!TTD.ink) { toast('Belum ada tanda tangan'); return; }
  const c = $('#ttdCanvas'), W = c.width, H = c.height, px = c.getContext('2d').getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (px[(y*W + x)*4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) { toast('Belum ada tanda tangan'); return; }
  const m = 8; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(W, x1 + m); y1 = Math.min(H, y1 + m);
  const bw = x1 - x0, bh = y1 - y0, o = document.createElement('canvas'); o.width = 600; o.height = 240;
  const s = Math.min(580 / bw, 228 / bh, 600 / 300), dw = bw * s, dh = bh * s;
  o.getContext('2d').drawImage(c, x0, y0, bw, bh, (600 - dw) / 2, (240 - dh) / 2, dw, dh);
  h.ttd = o.toDataURL('image/png'); renderPad(key); ttdTutup(); saveDraft(); toast('Tanda tangan disimpan ✍️');
}

/* --- tim pemeriksa --- */
function renderPetugas(){
  $('#timLabel').textContent = 'TIM ' + (D.tim || SET.tim || '-');
  const all = petugasList().map(p => p.nama);
  const opts = (i) => { const cur = (D.petugas[i]||{}).nama || '', lain = D.petugas.map((p,j) => j !== i && p.nama).filter(Boolean);
    const names = all.concat(cur && all.indexOf(cur) < 0 ? [cur] : []);
    return '<option value="">'+(i===0?'— pilih ketua tim —':'— pilih petugas —')+'</option>' + names.filter(n => lain.indexOf(n) < 0).map(n => '<option'+(n===cur?' selected':'')+'>'+esc(n)+'</option>').join(''); };
  $('#selKetua').innerHTML = opts(0);
  $('#anggotaWrap').innerHTML = D.petugas.slice(1).map((p, j) => { const i = j + 1;
    return '<div class="f"><label>Petugas Pemeriksa '+i+'</label><div class="row"><select class="grow" onchange="setPetugas('+i+',this.value)">'+opts(i)+'</select>'+
      '<button class="btn sm" onclick="delPetugas('+i+')">✕</button></div></div>'; }).join('');
}
function setPetugas(i, nama){
  const lama = (D.petugas[i]||{}).nama;
  D.petugas[i] = { nama };
  if (i === 0 && lama && lama !== nama && D.ttdKetua.ttd) { clearPad('K'); toast('Tanda tangan ketua dihapus karena ketua tim diganti'); }
  renderPetugas(); saveDraftSoon();
}
function addPetugas(){ D.petugas.push({ nama: '' }); renderPetugas(); saveDraft(); }
function delPetugas(i){ D.petugas.splice(i,1); renderPetugas(); saveDraft(); }

/* --- penomoran BAP --- */
function romawi(n){ return ['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][n]; }
function formatNo(seq, tim, tgl){
  return (SET.formatNomor || DEF.formatNomor).replace('{seq}', String(seq).padStart(3,'0')).replace('{tim}', tim).replace('{kode}', SET.kodeTim || 'PENCEGAHAN')
    .replace('{bulanRomawi}', romawi(+tgl.slice(5,7))).replace('{bulan}', tgl.slice(5,7)).replace('{tahun}', tgl.slice(0,4));
}
function nomorRegex(tim, tahun){
  let re = '';
  (SET.formatNomor || DEF.formatNomor).split(/(\{seq\}|\{tim\}|\{kode\}|\{bulanRomawi\}|\{bulan\}|\{tahun\})/).forEach(p => {
    if (p === '{seq}') re += '(\\d{1,5})'; else if (p === '{tim}') re += escRe(tim) + '(?!\\d)'; else if (p === '{kode}') re += '[A-Za-z0-9.]+';
    else if (p === '{bulanRomawi}') re += '[IVX]{1,4}'; else if (p === '{bulan}') re += '\\d{2}'; else if (p === '{tahun}') re += escRe(tahun);
    else re += p.split('').map(ch => (ch === '/' || ch === '-') ? '[-/]' : /\s/.test(ch) ? '\\s*' : escRe(ch)).join('');
  });
  return new RegExp(re, 'gi');
}
const maxDari = (teks, tim, tahun) => { const re = nomorRegex(tim, tahun); let m, max = 0, n = 0; while ((m = re.exec(teks))) { n++; max = Math.max(max, +m[1]); } return { max, n }; };
const folderId = u => { const m = String(u||'').match(/folders\/([a-zA-Z0-9_-]+)/) || String(u||'').match(/[?&]id=([a-zA-Z0-9_-]+)/); return m ? m[1] : null; };
async function maxDrive(tim, tahun){
  if (WEB) return { ok:false, msg:'versi web tidak bisa membaca folder Drive, jadi dipakai data di perangkat + nomor terakhir manual' };
  const id = folderId(folderTim(tim)); if (!id) return { ok:false, msg:'link folder Drive TIM ' + tim + ' belum diisi' };
  if (!navigator.onLine) return { ok:false, msg:'tidak ada internet' };
  const r = await httpGet('https://drive.google.com/embeddedfolderview?id=' + id);
  if (!r.ok || !r.b64) return { ok:false, msg:'folder Drive tidak bisa dibuka (kode ' + r.status + ')' };
  const html = b64ToText(r.b64);
  if (!/flip-entry|folder-view|embeddedfolderview/i.test(html) || /ServiceLogin|accounts\.google\.com\/v3\/signin/i.test(html)) return { ok:false, msg:'folder Drive masih privat (bagikan: siapa saja yang memiliki link)' };
  // nama lama memuat nomor (dihitung per tim); nama baru "BAPS - yyyymmdd nama gedung" dihitung jumlahnya untuk tahun ini
  const lama = maxDari(html, tim, tahun), baru = new Set(), re = /BAPS\s*-\s*(\d{8})\s+([^<>"\n]{1,100}?)(?:\s*\(\d+\))?\.pdf/gi; let m;
  while ((m = re.exec(html.replace(/&amp;/g, '&')))) if (m[1].slice(0, 4) === tahun) baru.add(m[1] + ' ' + norm(m[2]));
  return { ok:true, max: lama.max + baru.size, n: lama.n + baru.size };
}
async function nomorBaru(tgl, tim){
  const tahun = tgl.slice(0,4);
  const lokal = maxDari(INSP.map(r => r.noBap).join('\n'), tim, tahun).max;
  const manual = +((SET.seqManual||{})[tahun+'-'+tim] || 0);
  const dr = await maxDrive(tim, tahun);
  const seq = Math.max(lokal, manual, dr.ok ? dr.max : 0) + 1;
  return { no: formatNo(seq, tim, tgl), seq, lokal, manual, drive: dr };
}
async function cekNomor(){
  ambilSetting();
  $('#nomorInfo').textContent = 'mengecek…';
  const tim = SET.tim || '1', n = await nomorBaru(today(), tim);
  $('#nomorInfo').innerHTML = 'Berikutnya TIM ' + esc(tim) + ': <b>' + esc(n.no) + '</b><br><span class="mut">Terakhir di Drive: ' + (n.drive.ok ? n.drive.max + ' (' + n.drive.n + ' file cocok)' : '— ' + esc(n.drive.msg)) + ' · di HP: ' + n.lokal + (n.manual ? ' · manual: ' + n.manual : '') + '</span>';
}

/* --- simpan & BAP --- */
function renderRingkasan(){
  const h = hitung(), g = D.gedung, kurang = [];
  if (!g.nama) kurang.push('nama bangunan');
  if (h.utamaDipilih < UTAMA.length) kurang.push((UTAMA.length - h.utamaDipilih) + ' komponen utama belum dipilih ada/tidak');
  if (h.done < h.all) kurang.push((h.all - h.done) + ' butir belum dinilai');
  if (!(D.petugas[0]||{}).nama) kurang.push('ketua tim');
  if (!D.perwakilan.nama) kurang.push('nama penanggung jawab bangunan');
  if (!D.perwakilan.ttd) kurang.push('tanda tangan penanggung jawab');
  if (!D.ttdKetua.ttd) kurang.push('tanda tangan ketua tim');
  const ut = UTAMA.map(u => { const s = D.utama[u.kode] || {}; return '<div>'+esc(singkat(u.nama))+'</div><div>'+(s.ada==='Y' ? '<span class="badge b-ok">ADA</span>' + (u.kode==='APAR' ? ' '+esc(totalTeks(ITEM.APAR_MD.it, D.items.APAR_MD).replace('Jumlah seluruhnya: ','')) : '') :
    s.ada==='N' ? '<span class="badge '+(wajibU(u,s)?'b-bad':'b-na')+'">TIDAK ADA</span>'+(wajibU(u,s)?'':' <span class="sm mut">tidak dipersyaratkan</span>') : '-')+'</div>'; }).join('');
  $('#ringkasan').innerHTML = '<h3>Ringkasan BAP Sementara</h3><div class="kv">'+
    [['Bangunan', esc(g.nama)], ['Alamat', esc(g.alamat)], ['Luas bangunan', g.luas ? esc(g.luas)+' m²' : '-'], ['Tanggal', fmtTgl(D.tanggal)+' '+esc(D.jam||'')],
     ['Tim', 'TIM '+esc(D.tim)], ['Ketua tim', esc((D.petugas[0]||{}).nama)], ['Petugas', esc(D.petugas.slice(1).map(p => p.nama).filter(Boolean).join(', '))]]
      .map(r => '<div>'+r[0]+'</div><div>'+(r[1]||'-')+'</div>').join('') + ut +
    [['Jumlah temuan', temuanBadge(h)], ['Batas tindak lanjut', D.batasPerbaikan ? fmtTgl(D.batasPerbaikan) : '-'], ['No. BAP', esc(D.noBap || '(otomatis saat disimpan)')]]
      .map(r => '<div>'+r[0]+'</div><div>'+r[1]+'</div>').join('') + '</div>'+
    (kurang.length ? '<p class="sm" style="color:var(--warn);margin-bottom:0">⚠️ Belum lengkap: '+esc(kurang.join(', '))+'</p>' : '<p class="sm" style="color:var(--ok);margin-bottom:0">✅ Data lengkap, siap dibuat BAP.</p>');
}
const namaPdf = r => 'BAPS - ' + String(r.tanggal || today()).replace(/-/g, '') + ' ' + safeName(r.gedung.nama) + '.pdf';
async function simpanBAP(){
  if (!D.gedung.nama) return toast('Nama bangunan wajib diisi');
  if (!(D.petugas[0]||{}).nama) { toast('Pilih ketua tim dulu'); go(3); return; }
  const h = hitung();
  if (h.utamaDipilih < UTAMA.length && !confirm('Ada komponen utama yang belum dipilih ADA/TIDAK ADA. Tetap buat BAP?')) return;
  $('#btnBAP').disabled = true;
  try {
    if (!D.id) D.id = uid('ins');
    let pesanNo = '';
    if (!D.noBap) {
      busy(true, 'Mengecek nomor BAP di Google Drive…');
      const n = await nomorBaru(D.tanggal, D.tim);
      D.noBap = n.no;
      pesanNo = n.drive.ok ? '' : ' · Nomor diambil dari data HP (' + n.drive.msg + ')';
    }
    busy(true, 'Menyusun Berita Acara…');
    D.petugas = D.petugas.filter(p => p.nama).map(p => ({ nama: p.nama, nip: nipOf(p.nama) }));
    D.hasil = hitung();
    const lama = INSP.find(x => x.id === D.id);
    D.status = lama ? lama.status : (D.hasil.temuan ? 'Menunggu Perbaikan' : 'Selesai');
    D.savedAt = new Date().toISOString();
    await DB.put('insp', JSON.parse(JSON.stringify(D)));
    INSP = INSP.filter(x => x.id !== D.id); INSP.unshift(JSON.parse(JSON.stringify(D)));
    SET.timPetugas = SET.timPetugas || {}; SET.timPetugas[D.tim] = D.petugas.map(p => p.nama); await saveSet();
    if (D.jadwalId) { const j = JADWAL.find(x => x.id === D.jadwalId); if (j) { j.status = 'Selesai'; j.inspId = D.id; await DB.put('jadwal', j); jadwalAlarms(j, true); } }
    await saveDraft();
    const b64 = await buatPDF(D);
    busy(false); showHasil(D); renderHome(); renderRiwayat(); renderGedung(); renderJadwal(); renderPetugas();
    toast('BAP tersimpan ✅' + pesanNo, pesanNo ? 6000 : 2800);
    openFile(namaPdf(D), b64, 'application/pdf');
  } catch(e){ busy(false); toast('Gagal: ' + (e.message||e), 6000); console.error(e); }
  $('#btnBAP').disabled = false;
}
function showHasil(r){
  const box = $('#hasilBox'); box.style.display = 'block'; box.className = 'card result';
  box.innerHTML = '<h3>✅ BAP Sementara tersimpan</h3><p style="margin:4px 0 10px">No. <b>'+esc(r.noBap)+'</b> · '+temuanBadge(r.hasil)+'</p>'+
    '<div class="row"><button class="btn pri" onclick="aksiPdf(\''+r.id+'\',\'drive\')">☁️ Simpan ke Google Drive</button>'+
    '<button class="btn" onclick="aksiPdf(\''+r.id+'\',\'wa\')">💬 Kirim (WhatsApp/Email)</button>'+
    '<button class="btn" onclick="aksiPdf(\''+r.id+'\',\'open\')">📕 Buka PDF</button>'+
    '<button class="btn" onclick="aksiPdf(\''+r.id+'\',\'dl\')">⬇️ Simpan di HP</button></div>'+
    '<div class="row" style="margin-top:8px"><button class="btn" onclick="D=null;newInspeksi()">➕ Inspeksi berikutnya</button></div>'+
    '<p class="sm mut" style="margin-bottom:0">Penting: simpan PDF ke <b>folder Drive tim</b> agar penomoran berikutnya otomatis berlanjut. Kalau ada koreksi, ubah datanya lalu buat BAP lagi. Nomornya tetap sama.</p>';
}
async function aksiPdf(id, mode){
  const r = INSP.find(x => x.id === id); if (!r) return;
  busy(true, 'Membuat PDF…');
  try {
    const b64 = await buatPDF(r), nm = namaPdf(r); busy(false);
    const pesan = 'Berita Acara Pemeriksaan Sementara No. ' + r.noBap + '\n' + r.gedung.nama + '\nJumlah temuan: ' + r.hasil.temuan + (r.hasil.temuan && r.batasPerbaikan ? '\nBatas tindak lanjut rekomendasi: ' + fmtTgl(r.batasPerbaikan) : '');
    if (mode === 'open') openFile(nm, b64, 'application/pdf');
    else if (mode === 'dl') saveDownload(nm, b64, 'application/pdf');
    else shareFile(nm, b64, 'application/pdf', pesan);
  } catch(e){ busy(false); toast('Gagal membuat PDF: ' + e.message, 5000); }
}

/* ================= RIWAYAT ================= */
const STATUS = ['Menunggu Perbaikan','Sudah Diperbaiki','Diperiksa Ulang','Selesai'];
function filtRiwayat(){
  const q = norm($('#qR').value), f = $('#fR').value, fs = $('#fRS').value;
  return INSP.filter(r => (!q || norm(r.noBap+' '+r.gedung.nama+' '+r.gedung.alamat+' '+(r.petugas||[]).map(p=>p.nama).join(' ')).includes(q)) &&
    (!f || (f === 'ada') === !!(r.hasil && r.hasil.temuan)) && (!fs || r.status === fs));
}
function renderRiwayat(){
  $('#rList').innerHTML = filtRiwayat().map(r => '<div class="it" onclick="detailInsp(\''+r.id+'\')"><div style="flex:1;min-width:0"><div class="t">'+esc(r.gedung.nama)+'</div>'+
    '<div class="s">'+esc(r.noBap)+' · '+fmtTgl(r.tanggal)+'</div><div class="s">'+esc(r.status)+(r.status==='Menunggu Perbaikan' && r.batasPerbaikan ? ' · batas '+fmtTgl(r.batasPerbaikan) : '')+'</div></div>'+
    temuanBadge(r.hasil)+'</div>').join('') || '<div class="empty">Belum ada BAP</div>';
}
function detailInsp(id){
  const r = INSP.find(x => x.id === id); if (!r) return;
  openModal('📄 '+r.noBap,
    '<div class="kv">'+[['Gedung', r.gedung.nama], ['Alamat', r.gedung.alamat], ['Tanggal', fmtTgl(r.tanggal)], ['Tim', r.tim ? 'TIM ' + r.tim : '-'],
      ['Ketua tim', (r.petugas[0]||{}).nama], ['Petugas', r.petugas.slice(1).map(p=>p.nama).join(', ')], ['Penanggung jawab', r.perwakilan.nama],
      ['Batas tindak lanjut', r.hasil.temuan ? fmtTgl(r.batasPerbaikan) : '-']].map(x => '<div>'+x[0]+'</div><div>'+esc(x[1]||'-')+'</div>').join('')+
    '<div>Temuan</div><div>'+temuanBadge(r.hasil)+'</div><div>Status</div><div><select onchange="ubahStatus(\''+id+'\',this.value)" style="padding:6px">'+STATUS.map(s => '<option'+(s===r.status?' selected':'')+'>'+s+'</option>').join('')+'</select></div></div>'+
    (r.temuan ? '<h3 style="font-size:14px;margin-top:12px">Temuan</h3><div class="sm" style="white-space:pre-wrap">'+esc(r.temuan)+'</div>' : '')+
    '<div class="row" style="margin-top:14px"><button class="btn pri" onclick="aksiPdf(\''+id+'\',\'drive\')">☁️ Ke Google Drive</button><button class="btn" onclick="aksiPdf(\''+id+'\',\'wa\')">💬 Kirim</button><button class="btn" onclick="aksiPdf(\''+id+'\',\'open\')">📕 Buka PDF</button>'+
      ((r.permohonan||{}).fid ? '<button class="btn" onclick="lihatFile(\''+r.permohonan.fid+'\')">📎 Surat permohonan</button>' : '')+'</div>'+
    '<div class="row" style="margin-top:8px"><button class="btn" onclick="editInsp(\''+id+'\')">✏️ Edit / koreksi</button><button class="btn" onclick="periksaUlang(\''+id+'\')">🔁 Pemeriksaan ulang</button><button class="btn" onclick="hapusInsp(\''+id+'\')">🗑️ Hapus</button></div>');
}
async function ubahStatus(id, st){ const r = INSP.find(x => x.id === id); if (!r) return; r.status = st; await DB.put('insp', r); renderHome(); renderRiwayat(); toast('Status: ' + st); }
async function editInsp(id){
  const r = INSP.find(x => x.id === id); if (!r) return;
  if (!(await siapDraftBaru())) return;
  D = JSON.parse(JSON.stringify(r)); delete D.savedAt;
  closeModal(); curStep = 0; initInspeksi(); saveDraft(); showPage('insp'); toast('Mode koreksi: ' + r.noBap);
}
async function periksaUlang(id){
  const r = INSP.find(x => x.id === id); if (!r) return;
  if (!(await siapDraftBaru())) return;
  D = blankDraft(); D.gedung = Object.assign({}, r.gedung); D.koordinat = r.koordinat || ''; D.dasar = 'Pemeriksaan ulang atas BAP No. ' + r.noBap;
  D.perwakilan = { nama: r.perwakilan.nama, jabatan: r.perwakilan.jabatan, ttd: null };
  if (r.status === 'Menunggu Perbaikan' || r.status === 'Sudah Diperbaiki') { r.status = 'Diperiksa Ulang'; await DB.put('insp', r); }
  closeModal(); curStep = 0; initInspeksi(); saveDraft(); showPage('insp');
}
async function hapusInsp(id){
  if (!confirm('Hapus BAP ini beserta fotonya dari HP? Tindakan ini tidak bisa dibatalkan.')) return;
  const r = INSP.find(x => x.id === id); INSP = INSP.filter(x => x.id !== id); await DB.del('insp', id);
  const used = new Set(); INSP.forEach(x => fidsOf(x).forEach(f => used.add(f))); if (D) fidsOf(D).forEach(f => used.add(f));
  for (const f of fidsOf(r)) if (!used.has(f)) await DB.del('foto', f);
  closeModal(); renderAll(); toast('BAP dihapus');
}
function ringkasUtama(r, u){
  const s = (r.utama||{})[u.kode] || {};
  if (!s.ada) return '';
  if (s.ada === 'N') return 'Tidak ada' + (wajibU(u, s) ? '' : ' (tidak dipersyaratkan)');
  const det = [];
  u.items.forEach(it => { if (it.data || it.id === 'DET1') dataBaris(it, (r.items||{})[it.id]).forEach(b => det.push(barisTeks(b))); });
  return 'Ada' + (det.length ? ' - ' + det.join('; ') : '');
}
const detItem = (r, it) => { const x = (r.items||{})[it.id] || {}; return [x.note].concat(dataBaris(it, x).map(barisTeks)).filter(Boolean).join('; '); };
function exportRekap(){
  if (!INSP.length) return toast('Belum ada data inspeksi');
  const rows = INSP.map(r => { const o = { 'Tanggal': r.tanggal, 'No BAP': r.noBap, 'Tim': r.tim || '', 'Nama Gedung': r.gedung.nama, 'Alamat': r.gedung.alamat, 'Kecamatan': r.gedung.wilayah,
    'Fungsi': r.gedung.fungsi, 'Lantai': r.gedung.lantai, 'Luas Bangunan (m2)': r.gedung.luas || '', 'Pemilik/Pengelola': r.gedung.pemilik, 'Penanggung Jawab': r.perwakilan.nama,
    'Ketua Tim': (r.petugas[0]||{}).nama || '', 'Petugas': r.petugas.slice(1).map(p => p.nama).join(', ') };
    UTAMA.forEach(u => o[singkat(u.nama)] = ringkasUtama(r, u));
    return Object.assign(o, { 'Jumlah Temuan': r.hasil.temuan, 'Batas Tindak Lanjut': r.hasil.temuan ? r.batasPerbaikan : '', 'Status': r.status,
      'Surat Permohonan': [(r.permohonan||{}).no, (r.permohonan||{}).pemohon].filter(Boolean).join(' / '), 'Koordinat': r.koordinat, 'Temuan': r.temuan, 'Rekomendasi': r.rekomendasi }); });
  const det = [];
  INSP.forEach(r => {
    UTAMA.forEach(u => { det.push({ 'No BAP': r.noBap, 'Gedung': r.gedung.nama, 'Bagian': 'I. Komponen utama', 'Komponen': u.nama, 'Hasil': ringkasUtama(r, u), 'Keterangan': '' });
      if (((r.utama||{})[u.kode]||{}).ada === 'Y') u.items.forEach(it => { const x = (r.items||{})[it.id] || {}; det.push({ 'No BAP': r.noBap, 'Gedung': r.gedung.nama, 'Bagian': 'I. ' + singkat(u.nama), 'Komponen': it.nama, 'Hasil': it.data ? 'Data' : x.v ? NILAI[x.v].label : '', 'Keterangan': detItem(r, it) }); }); });
    LAIN.forEach(g => g.items.forEach(it => { const x = (r.items||{})[it.id] || {}; det.push({ 'No BAP': r.noBap, 'Gedung': r.gedung.nama, 'Bagian': g.romawi + '. ' + g.nama, 'Komponen': it.nama, 'Hasil': x.v ? NILAI[x.v].label : '', 'Keterangan': detItem(r, it) }); }));
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Rekap Inspeksi');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(det), 'Detail Pemeriksaan');
  if (JADWAL.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(JADWAL.map(j => ({ 'Tanggal': j.tanggal, 'Jam': j.jam, 'Tim': j.tim, 'Gedung': j.gedung.nama, 'Alamat': j.gedung.alamat,
    'Pemohon': j.pemohon, 'No Surat Permohonan': j.noSurat, 'Tgl Surat': j.tglSurat, 'Status': j.status, 'Catatan': j.catatan }))), 'Jadwal');
  shareFile('Rekap Inspeksi TIM-' + (SET.tim||'') + ' ' + today() + '.xlsx', XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Rekap inspeksi ' + today());
}

/* ================= PENGATURAN ================= */
function renderSettings(){
  terapkanTema();
  $('#folderLbl').textContent = 'Link folder Google Drive tempat BAP TIM ' + (SET.tim || '-') + ' disimpan';
  $('#setFolder').value = folderTim(SET.tim || '1'); $('#setFolder').dataset.tim = SET.tim || '1';
  const ks = $('#setKamera');
  if (NATIVE && NATIVE.daftarKamera) {
    let apps = []; try { apps = JSON.parse(NATIVE.daftarKamera() || '[]'); } catch(e){}
    const cur = NATIVE.getKamera ? NATIVE.getKamera() : '';
    ks.innerHTML = [['', 'Tanya setiap kali (pilih aplikasi kamera)'], ['bawaan', 'Kamera bawaan HP']].concat(apps.map(a => [a.pkg, a.label]))
      .map(o => '<option value="'+esc(o[0])+'"'+(o[0] === cur ? ' selected' : '')+'>'+esc(o[1])+'</option>').join('');
  } else { ks.innerHTML = '<option>' + (IOS ? 'Kamera iPhone (foto dari aplikasi kamera lain: pakai tombol Upload)' : 'Hanya di aplikasi Android (APK)') + '</option>'; ks.disabled = true; }
  $('#selSheet').innerHTML = '<option value="">(sheet pertama)</option>' + (GEDUNG.sheets||[]).map(n => '<option'+(n===SET.sheetName?' selected':'')+'>'+esc(n)+'</option>').join('');
  $$('[data-set]').forEach(el => { if (el.id !== 'selSheet') el.value = SET[el.dataset.set] == null ? '' : SET[el.dataset.set]; });
  $('#seqManual').value = (SET.seqManual||{})[today().slice(0,4)+'-'+(SET.tim||'1')] || '';
  const H = GEDUNG.headers;
  $('#mapWrap').innerHTML = H.length ? FIELDS.map(([k,l]) => '<div class="f"><label>'+l+'</label><select data-map="'+k+'"><option value="-">— tidak ada —</option>'+
    H.map((h,i) => '<option value="'+esc(h)+'"'+(MAP[k]===i?' selected':'')+'>'+esc(h)+'</option>').join('')+'</select></div>').join('') : '<div class="sm mut">Sinkron/impor data gedung dulu.</div>';
}
function pilihKamera(v){ if (NATIVE && NATIVE.setKamera) { NATIVE.setKamera(v); toast('Aplikasi kamera disimpan'); } }
function ambilSetting(){
  $$('[data-set]').forEach(el => SET[el.dataset.set] = el.value);
  SET.folderTim = SET.folderTim || {}; SET.folderTim[$('#setFolder').dataset.tim || SET.tim || '1'] = $('#setFolder').value.trim();
  if ($$('[data-map]').length) { const m = {}; $$('[data-map]').forEach(el => m[el.dataset.map] = el.value); SET.mapKolom = JSON.stringify(m); }
  SET.seqManual = SET.seqManual || {}; SET.seqManual[today().slice(0,4)+'-'+(SET.tim||'1')] = $('#seqManual').value;
}
async function simpanSetting(){ ambilSetting(); await saveSet(); buildMap(); renderAll(); updTimChip(); toast('Pengaturan disimpan ✅'); }
async function backup(){
  busy(true, 'Menyiapkan cadangan…');
  try {
    const fotos = {}, files = {};
    for (const k of await DB.keys('foto')) fotos[k] = await DB.get('foto', k);
    for (const k of await DB.keys('file')) files[k] = await DB.get('file', k);
    const json = JSON.stringify({ app: 'SIP KE', versi: 3, dibuat: new Date().toISOString(), settings: SET, gedung: GEDUNG, inspeksi: INSP, jadwal: JADWAL, fotos, files });
    busy(false);
    shareFile('Cadangan SIP KE TIM-' + (SET.tim||'') + ' ' + today() + '.json', b64utf8(json), 'application/json', 'Cadangan data SIP KE');
  } catch(e){ busy(false); toast('Gagal: ' + e.message, 5000); }
}
function restore(ev){
  const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
  if (!confirm('Pulihkan data dari cadangan? BAP & jadwal yang sama akan ditimpa, data lain digabung.')) return;
  busy(true, 'Memulihkan…'); const fr = new FileReader();
  fr.onload = async () => {
    try {
      let o; try { o = JSON.parse(fr.result); } catch(_) { throw new Error('"' + f.name + '" bukan file cadangan SIP KE (.json)'); }
      if (o.app !== 'SIP KE' && o.app !== 'SIP-DAMKAR') throw new Error('Bukan file cadangan SIP KE');
      if (o.jenis === 'pengaturan') { busy(false); await terapkanPengaturan(o); return; }
      for (const k in (o.fotos||{})) await DB.put('foto', o.fotos[k], k);
      for (const k in (o.files||{})) await DB.put('file', o.files[k], k);
      for (const r of (o.inspeksi||[])) await DB.put('insp', r);
      for (const j of (o.jadwal||[])) await DB.put('jadwal', j);
      if (o.settings && o.settings.tema) try { localStorage.setItem('tema', o.settings.tema); } catch(e){}
      if (o.gedung && o.gedung.rows && o.gedung.rows.length && (!GEDUNG.rows.length || confirm('Ganti data gedung dengan data dari cadangan?'))) await DB.put('kv', o.gedung, 'gedung');
      if (o.settings && confirm('Pakai juga pengaturan (kop, daftar petugas, dll.) dari cadangan?')) await DB.put('kv', Object.assign({}, o.settings, { tim: SET.tim }), 'settings');
      busy(false); toast('Data dipulihkan ✅'); await start();
    } catch(e){ busy(false); toast('Gagal: ' + e.message, 5000); }
  };
  fr.readAsText(f);
}

/* ================= NAV & MODAL ================= */
function showPage(p){
  $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.p === p));
  $$('.page').forEach(s => s.classList.toggle('on', s.id === 'p-'+p));
  if (p === 'home') renderHome();
  window.scrollTo(0,0);
}
$$('#nav button').forEach(b => b.onclick = () => showPage(b.dataset.p));
function openModal(t, html, lock){
  $('#mTitle').textContent = t; $('#mBody').innerHTML = html; $('#modal').classList.add('on');
  if (lock) $('#modal').dataset.lock = '1'; else delete $('#modal').dataset.lock;
  $('#mClose').style.display = lock ? 'none' : '';
}
function closeModal(force){ if ($('#modal').dataset.lock && !force) return; delete $('#modal').dataset.lock; $('#modal').classList.remove('on'); }
window.handleBack = function(){
  if ($('#overlay').classList.contains('on')) return true;
  if ($('#ttdBox').classList.contains('on')) { ttdTutup(); return true; }
  if (CB) { cbClose(); return true; }
  if ($('#modal').classList.contains('on')) { closeModal(); return true; }
  const cur = ($$('.page.on')[0] || {}).id;
  if (cur === 'p-insp' && curStep > 0) { go(curStep - 1); return true; }
  if (cur !== 'p-home') { showPage('home'); return true; }
  return false;
};
function netStat(){ const on = navigator.onLine; $('#net').textContent = on ? '● online' : '● offline'; $('#net').style.background = on ? 'rgba(255,255,255,.18)' : '#ff8f00'; }
addEventListener('online', netStat); addEventListener('offline', netStat); netStat();
start();
