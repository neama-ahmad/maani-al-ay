/* Service Worker — معاني الآي
   التحديث تلقائي: ملفات الموقع تُجلب من الشبكة أولًا (فتصل آخر نسخة عند كل فتح مع الاتصال)،
   وتُستخدم النسخة المخزنة عند انقطاع الاتصال. ملفات البيانات الكبيرة من الذاكرة أولًا.
   عند تغيير ملفات البيانات فقط: غيّر VERSION ليُعاد تنزيلها. */
const VERSION = 'v3';
const SHELL = `maani-shell-${VERSION}`;   // الصفحة والتنسيق والسكربتات
const DATA = `maani-data-${VERSION}`;     // ملفات البيانات الكبيرة
const EXT = `maani-ext-${VERSION}`;       // الخطوط والأيقونات من CDN
const NET_TIMEOUT = 4000;                 // انتظار الشبكة قبل الرجوع للنسخة المخزنة (اتصال ضعيف)

const SHELL_FILES = [
  './', 'index.html', 'offline.html', 'manifest.webmanifest',
  'css/style.css', 'css/mobile-style.css', 'css/extra.css',
  'js/core.js', 'js/app.js', 'js/pwa.js',
  'img/logo.jpg', 'img/favicon.png',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'
];
const DATA_FILES = ['data/morphology.json.gz', 'data/meanings.json.gz'];   // إن وُجدت (النسخة المضغوطة)
const EXT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdnjs.cloudflare.com'];

const abs = u => new URL(u, self.registration.scope).href;
const safeAdd = (cache, u) => fetch(new Request(abs(u), { cache: 'reload' }))
  .then(r => (r.ok ? cache.put(abs(u), r) : null)).catch(() => null);

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const shell = await caches.open(SHELL), data = await caches.open(DATA);
    await Promise.all([...SHELL_FILES.map(u => safeAdd(shell, u)), ...DATA_FILES.map(u => safeAdd(data, u))]);
    await self.skipWaiting();                        // تفعيل النسخة الجديدة فورًا دون انتظار إغلاق التطبيق
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keep = new Set([SHELL, DATA, EXT]);
    for (const k of await caches.keys()) if (!keep.has(k)) await caches.delete(k);
    await self.clients.claim();                      // السيطرة على الصفحات المفتوحة
  })());
});

/* الشبكة أولًا (مع تجاوز ذاكرة المتصفح) ثم النسخة المخزنة عند الفشل أو البطء */
async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const fresh = fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }))
    .then(r => { if (r && r.ok) cache.put(req, r.clone()); return r });
  try {
    const r = await Promise.race([fresh, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), NET_TIMEOUT))]);
    if (r && r.ok) return r;
  } catch (e) { /* لا اتصال أو بطء: النسخة المخزنة */ }
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  fresh.catch(() => {});                              // منع تحذير الرفض غير المعالج
  return (await fresh.catch(() => null)) || Response.error();
}
/* ذاكرة أولًا؛ تُجلب من الشبكة مرة واحدة ثم تُحفظ (للملفات الكبيرة) */
async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName), hit = await cache.match(req);
  if (hit) return hit;
  const r = await fetch(req);                         // إن فشلت الشبكة يُرفض الطلب فيجرّب التطبيق الملف التالي
  if (r.ok) cache.put(req, r.clone());
  return r;
}
/* للخطوط والأيقونات الخارجية: ذاكرة أولًا مع التحديث في الخلفية */
async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName), hit = await cache.match(req);
  const net = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) cache.put(req, r.clone()); return r }).catch(() => null);
  return hit || (await net) || Response.error();
}

/* فتح الصفحة: دون اتصال وبيانات غير مخزنة نعرض صفحة «لا يوجد اتصال»، وإلا الصفحة (الأحدث أو المخزنة) */
async function dataCached() {
  return !!((await caches.match(abs('data/morphology.json.gz'))) || (await caches.match(abs('data/morphology.json'))));
}
async function navigate(req) {
  if (self.navigator && self.navigator.onLine === false && !(await dataCached())) {
    const o = await caches.match(abs('offline.html')); if (o) return o;
  }
  const r = await networkFirst(req, SHELL);
  if (r && r.ok) return r;
  return (await caches.match(abs('index.html'))) || (await caches.match(abs('offline.html'))) || r;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (/\/data\/[^/]+$/.test(url.pathname)) { e.respondWith(cacheFirst(req, DATA)); return }
    if (req.mode === 'navigate') { e.respondWith(navigate(req)); return }
    e.respondWith(networkFirst(req, SHELL));
    return;
  }
  if (EXT_HOSTS.includes(url.hostname)) e.respondWith(staleWhileRevalidate(req, EXT));
});
