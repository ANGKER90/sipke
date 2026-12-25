/* SIP KE: penyimpan offline. Semua berkas aplikasi disimpan di perangkat saat pertama dibuka,
   jadi aplikasi tetap terbuka tanpa sinyal. Versi berganti setiap build, cache lama dihapus. */
const V = 'sipke-1.4.1-20261225053957';
const ASET = ['./', 'index.html', 'style.css', 'config.js', 'checklist.js', 'pdf.js', 'app.js',
  'lib/jspdf.umd.min.js', 'lib/jspdf.plugin.autotable.min.js', 'lib/xlsx.full.min.js',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(ASET)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Google Sheets, peta, dll. langsung ke internet
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(e.request, cp)); }
    return res;
  })).catch(() => e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()));
});
