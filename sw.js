/* Service Worker — معاني الآي
   لتحديث التطبيق عند الجميع: غيّر رقم VERSION ثم ارفع الملف. */
const VERSION = 'v2';
const SHELL = `maani-shell-${VERSION}`;   // الصفحة والتنسيق والسكربتات
const DATA = `maani-data-${VERSION}`;     // ملفات البيانات الكبيرة
const EXT = `maani-ext-${VERSION}`;       // الخطوط والأيقونات من CDN

const SHELL_FILES = [
  './', 'index.html', 'manifest.webmanifest',
  'css/style.css', 'css/mobile-style.css', 'css/extra.css',
  'js/core.js', 'js/app.js', 'js/pwa.js',
  'img/logo.jpg', 'img/favicon.png',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'
];
const DATA_FILES = ['data/morphology.json.gz', 'data/meanings.json.gz'];   // إن وُجدت (النسخة المضغوطة)
const EXT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdnjs.cloudflare.com'];

const abs = u => new URL(u, self.registration.scope).href;
/* تخزين ملف واحد دون إفشال التثبيت كله إن غاب */
const safeAdd = (cache, u) => fetch(new Request(abs(u), { cache: 'reload' }))
  .then(r => (r.ok ? cache.put(abs(u), r) : null)).catch(() => null);

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const shell = await caches.open(SHELL), data = await caches.open(DATA);
    await Promise.all([...SHELL_FILES.map(u => safeAdd(shell, u)), ...DATA_FILES.map(u => safeAdd(data, u))]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keep = new Set([SHELL, DATA, EXT]);
    for (const k of await caches.keys()) if (!keep.has(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

/* ذاكرة أولًا ثم الشبكة، مع تحديث النسخة المخزنة في الخلفية */
async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName), hit = await cache.match(req);
  const net = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) cache.put(req, r.clone()); return r }).catch(() => null);
  return hit || (await net) || Response.error();
}
/* ذاكرة أولًا؛ تُجلب من الشبكة مرة واحدة فقط ثم تُحفظ (للملفات الكبيرة) */
async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName), hit = await cache.match(req);
  if (hit) return hit;
  const r = await fetch(req);                     // إن فشلت الشبكة يُرفض الطلب فيجرّب التطبيق الملف التالي
  if (r.ok) cache.put(req, r.clone());
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (/\/data\/[^/]+$/.test(url.pathname)) { e.respondWith(cacheFirst(req, DATA)); return }
    if (req.mode === 'navigate') {                 // فتح الصفحة دون اتصال
      e.respondWith(staleWhileRevalidate(req, SHELL).then(r => (r && r.ok ? r : caches.match(abs('index.html')))));
      return;
    }
    e.respondWith(staleWhileRevalidate(req, SHELL));
    return;
  }
  if (EXT_HOSTS.includes(url.hostname)) e.respondWith(staleWhileRevalidate(req, EXT));
});
