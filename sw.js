/* 电子佐飨 · Service Worker
 * 策略：网络优先（保证更新立刻生效）+ 缓存回落（离线可用）
 * 之所以不用缓存优先：这个应用经常更新，缓存优先会让用户长期卡在旧版本。
 */
const CACHE = 'dzzx-20261129a';

/* 预缓存核心资源（不带 ?v，用于离线兜底） */
const CORE = [
  './',
  './index.html',
  './style.css',
  './store.js',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      // 单个资源失败不阻断安装
      return Promise.all(CORE.map(function (u) {
        return c.add(u).catch(function () { /* 忽略 */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;   // 只处理同源

  e.respondWith(
    fetch(req).then(function (res) {
      // 成功则更新缓存副本
      if (res && res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy).catch(function () {}); });
      }
      return res;
    }).catch(function () {
      // 离线回落：先精确匹配，再忽略 ?v= 查询串匹配
      return caches.match(req).then(function (hit) {
        if (hit) return hit;
        const bare = req.url.split('?')[0];
        return caches.match(bare).then(function (hit2) {
          if (hit2) return hit2;
          if (req.mode === 'navigate') return caches.match('./index.html');
          return Response.error();
        });
      });
    })
  );
});
