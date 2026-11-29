const GAS_URL = 'https://script.google.com/macros/s/AKfycbxQ5ztmq_JKKekOIW4VwMLrB2IDR1xeeeFCAon1KTOo8SKmOn9TiWHVzphpVFsl3e0F/exec';

function openDb() {
  return new Promise(function (res, rej) {
    const r = indexedDB.open('kintai', 1);
    r.onupgradeneeded = function () {
      r.result.createObjectStore('queue', { keyPath: 'id' });
      r.result.createObjectStore('meta');
    };
    r.onsuccess = function () { res(r.result); };
    r.onerror = function () { rej(r.error); };
  });
}

function dbDo(store, mode, fn) {
  return openDb().then(function (db) {
    return new Promise(function (res, rej) {
      const t = db.transaction(store, mode);
      const req = fn(t.objectStore(store));
      t.oncomplete = function () { res(req ? req.result : undefined); };
      t.onerror = function () { rej(t.error); };
    });
  });
}

function qAdd(item) { return dbDo('queue', 'readwrite', function (s) { return s.put(item); }); }
function qAll() { return dbDo('queue', 'readonly', function (s) { return s.getAll(); }); }
function qDel(id) { return dbDo('queue', 'readwrite', function (s) { return s.delete(id); }); }
function metaGet(k) { return dbDo('meta', 'readonly', function (s) { return s.get(k); }); }
function metaSet(k, v) { return dbDo('meta', 'readwrite', function (s) { return s.put(v, k); }); }

// 保存してある打刻を、順番にサーバーへ送る
async function flushQueue() {
  const key = await metaGet('key');
  if (!key) return { sent: 0, left: 0, auth: false, already: 0 };
  const items = (await qAll()).sort(function (a, b) { return a.t - b.t; });
  let sent = 0;
  let already = 0;
  let auth = false;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    try {
      const r = await fetch(GAS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({
          action: 'punch', key: key, kind: it.kind, t: it.t,
          lat: it.lat, lng: it.lng, acc: it.acc, id: it.id
        })
      });
      const j = await r.json();
      if (j.ok) {
        await qDel(it.id);
        if (j.status === 'already') already++;
        else sent++;
      } else if (j.error === 'auth') {
        auth = true;
        break;
      } else {
        break;
      }
    } catch (e) {
      break;
    }
  }
  const left = (await qAll()).length;
  return { sent: sent, left: left, auth: auth, already: already };
}