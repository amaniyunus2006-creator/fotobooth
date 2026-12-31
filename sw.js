// Menyimpan tampilan di HP. Saat online selalu ambil versi terbaru.
const NAMA = 'tampilan-v1';
const LUAR = ['https://cdn.jsdelivr.net', 'https://fonts.googleapis.com', 'https://fonts.gstatic.com'];
const AWAL = ['/index.html', '/login.css', '/photobooth.css', '/config.js', '/fonts.js', '/img/logo_1.png',
  '/camera/index.html', '/camera/javascript.js', '/camera/style.css', '/camera/responsif.css',
  '/camera/selesai.css', '/camera/motion.css',
  'https://cdn.jsdelivr.net/npm/qrcode@1.5.4/build/qrcode.min.js',
  'https://cdn.jsdelivr.net/npm/gifshot@0.4.5/dist/gifshot.min.js'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(NAMA).then(c => Promise.allSettled(AWAL.map(async u => {
    const r = await fetch(u, u.startsWith('http') ? { mode: 'no-cors' } : { cache: 'reload' });
    if ((r.ok && !r.redirected) || r.type === 'opaque') await c.put(u, r);
  }))));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || (url.origin !== location.origin && !LUAR.includes(url.origin))) return;
  e.respondWith((async () => {
    const c = await caches.open(NAMA);
    const jaringan = fetch(req).then(r => {
      if ((r.ok && !r.redirected) || r.type === 'opaque') c.put(req, r.clone());
      return r;
    });
    jaringan.catch(() => {});
    const simpanan = await c.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (!simpanan) return jaringan;
    // sinyal lemah: setelah 4 detik pakai yang tersimpan
    return Promise.race([jaringan, new Promise((_, x) => setTimeout(x, 4000))]).catch(() => simpanan);
  })());
});