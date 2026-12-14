/* 仪器巡检 App 离线缓存：首屏与依赖走缓存，OCR 资源按需缓存 */
const CORE = 'inspection-core-v1';
const RUNTIME = 'inspection-runtime-v1';
const PRECACHE = [
  './', './index.html', './manifest.webmanifest', './icon180.png',
  './vendor/jspdf.umd.min.js', './vendor/tesseract.min.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CORE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== CORE && k !== RUNTIME).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // 外部 CDN 直接放行

  const isOcrAsset = url.pathname.includes('/assets/ocr/');
  if (isOcrAsset) {
    // 识别资源体积大：缓存优先，命中即秒开
    e.respondWith(
      caches.open(RUNTIME).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      })
    );
    return;
  }

  // 应用外壳：网络优先，失败回落缓存（保证能拿到新版本，又能离线打开）
  e.respondWith(
    fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CORE).then((c) => c.put(req, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});
