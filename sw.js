const APP_CACHE = 'tw-law-shell-v14';
const DATA_CACHE = 'tw-law-data-v2';

const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './desktop.html',
  './desktop.css',
  './desktop.js',
  './db.js',
  './parser.js',
  './app.js',
  './manifest.json',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== APP_CACHE && key !== DATA_CACHE)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const canonicalUrl = url.origin + url.pathname;
  const bypassCache =
    request.headers.get('X-Sw-Bypass') === '1' ||
    request.cache === 'no-store' ||
    request.cache === 'reload' ||
    url.pathname.endsWith('/data/version.json') ||
    url.pathname.endsWith('data/version.json');

  // version.json 或帶有強制繞過快取標記的資料請求：網路優先（不讀取舊 DATA_CACHE），成功後更新 DATA_CACHE
  if (url.pathname.includes('/data/')) {
    if (bypassCache) {
      event.respondWith(
        fetch(canonicalUrl, { cache: 'no-store' })
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(DATA_CACHE).then((cache) => cache.put(canonicalUrl, copy));
            }
            return res;
          })
          .catch(() => caches.match(canonicalUrl))
      );
      return;
    }

    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        const cached = await cache.match(canonicalUrl);
        if (cached) return cached;
        const res = await fetch(request);
        if (res.ok) cache.put(canonicalUrl, res.clone());
        return res;
      })
    );
    return;
  }

  // App Shell：網路優先、離線退回各自入口快取（不混淆手機版與電腦版）
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(APP_CACHE).then((cache) => cache.put(request, copy));
        }
        return res;
      })
      .catch(async () => {
        const direct = await caches.match(request);
        if (direct) return direct;
        if (request.mode === 'navigate') {
          if (url.pathname.endsWith('/desktop.html') || url.pathname.endsWith('/desktop') || url.pathname.endsWith('/desktop/')) {
            return caches.match('./desktop.html');
          }
          return caches.match('./index.html');
        }
        return Response.error();
      })
  );
});
