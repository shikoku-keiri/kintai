importScripts('db.js');

const CACHE = 'kintai-v5';
const FILES = ['./', 'index.html', 'app.js', 'leave.js', 'db.js', 'manifest.json', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

// 電波があれば必ず最新を取って保存し、電波がないときだけ保存した画面を出す
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return fetch(e.request, { cache: 'no-cache' }).then(function (res) {
      if (res && res.ok) c.put(e.request, res.clone());
      return res;
    }).catch(function () {
      return c.match(e.request, { ignoreSearch: true });
    });
  }));
});

// 電波が戻ったら、アプリを開いていなくても送る
self.addEventListener('sync', function (e) {
  if (e.tag === 'punch-sync') e.waitUntil(flushQueue());
});