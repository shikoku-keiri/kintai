const TXT = {
  ja: {
    title: '四国 勤怠', lang: 'Bahasa',
    code: '登録コード(2桁の数字)を入れてください。',
    reg: '登録する',
    notice: '【位置情報について】\n出勤・退勤のボタンを押した瞬間だけ、スマホの位置を記録します。' +
      'ずっと追跡することはありません。\n位置の許可が出たら「許可」を押してください。',
    inb: '出勤', inb2: 'Masuk Kerja', outb: '退勤', outb2: 'Pulang',
    gps: '位置を取得中…(最大30秒)', saved: '記録しました', sent: '送信済み',
    pending: '電波がないため、あとで自動で送ります', nogps: '(位置なし)', withgps: '(位置あり)',
    dup: 'すでに記録があるため、今回の分は記録しませんでした。',
    left: '未送信', cnt: '件', allsent: '未送信はありません',
    e_code: 'コードが違います。', e_used: 'このコードはすでに使われています。管理者に連絡してください。',
    e_locked: '失敗が多いため、しばらく使えません。', e_net: '電波がありません。電波のある場所で登録してください。',
    e_auth: 'この端末は登録されていません。管理者に連絡してください。'
  },
  id: {
    title: 'Absensi Shikoku', lang: '日本語',
    code: 'Masukkan kode pendaftaran (2 angka).',
    reg: 'Daftar',
    notice: '【Tentang lokasi】\nLokasi HP dicatat hanya saat tombol Masuk/Pulang ditekan. ' +
      'Tidak dilacak terus-menerus.\nJika muncul izin lokasi, tekan "Izinkan".',
    inb: 'Masuk Kerja', inb2: '出勤', outb: 'Pulang', outb2: '退勤',
    gps: 'Mengambil lokasi… (maks 30 detik)', saved: 'Tercatat', sent: 'Terkirim',
    pending: 'Tidak ada sinyal. Akan dikirim otomatis nanti', nogps: '(tanpa lokasi)', withgps: '(dengan lokasi)',
    dup: 'Sudah tercatat sebelumnya, jadi yang ini tidak dicatat.',
    left: 'Belum terkirim', cnt: '', allsent: 'Semua sudah terkirim',
    e_code: 'Kode salah.', e_used: 'Kode sudah dipakai. Hubungi admin.',
    e_locked: 'Terlalu banyak gagal. Coba lagi nanti.', e_net: 'Tidak ada sinyal. Daftar di tempat yang ada sinyal.',
    e_auth: 'HP ini belum terdaftar. Hubungi admin.'
  }
};

let lang = localStorage.getItem('lang') || 'ja';
let busy = false;

function T(k) { return TXT[lang][k]; }
function $(id) { return document.getElementById(id); }

function applyLang() {
  document.documentElement.lang = lang;
  $('title').textContent = T('title');
  $('lang').textContent = T('lang');
  $('t_code').textContent = T('code');
  $('breg').textContent = T('reg');
  $('t_notice').innerHTML = T('notice').replace(/\n/g, '<br>');
  $('bin').innerHTML = T('inb') + '<small>' + T('inb2') + '</small>';
  $('bout').innerHTML = T('outb') + '<small>' + T('outb2') + '</small>';
  refreshStatus();
  if (window.lvApplyLang) lvApplyLang();
}

function hhmm(t) {
  const d = new Date(t);
  return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
}

async function refreshStatus() {
  const n = (await qAll()).length;
  $('st').textContent = n > 0 ? T('left') + ': ' + n + T('cnt') : T('allsent');
  $('st').className = n > 0 ? 'ng' : '';
}

function posOnce(opt) {
  return new Promise(function (res) {
    navigator.geolocation.getCurrentPosition(
      function (p) { res({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }); },
      function () { res(null); },
      opt
    );
  });
}

// まずGPSで20秒。だめなら、基地局やWi-Fiのざっくりした位置を10秒
async function getPos() {
  if (!navigator.geolocation) return {};
  let p = await posOnce({ enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  if (!p) p = await posOnce({ enableHighAccuracy: false, timeout: 10000, maximumAge: 120000 });
  return p || {};
}
async function doFlush() {
  const r = await flushQueue();
  await refreshStatus();
  if (r.auth) {
    $('msg').textContent = T('e_auth');
    $('msg').className = 'ng';
  }
  return r;
}

async function punch(kind) {
  if (busy) return;
  busy = true;
  $('bin').disabled = true;
  $('bout').disabled = true;
  $('msg').className = '';
  $('msg').textContent = T('gps');

  const t = Date.now();
  const id = (crypto.randomUUID ? crypto.randomUUID() : String(t) + Math.random().toString(16).slice(2));
  const pos = await getPos();
  await qAdd({ id: id, kind: kind, t: t, lat: pos.lat, lng: pos.lng, acc: pos.acc });

  const label = kind === 'in' ? T('inb') : T('outb');
  const gpsTxt = pos.lat === undefined ? T('nogps') : T('withgps');
  $('msg').className = 'ok';
  $('msg').textContent = label + ' ' + hhmm(t) + ' ' + T('saved') + ' ' + gpsTxt;
  await refreshStatus();

  try {
    const reg = await navigator.serviceWorker.ready;
    if (reg.sync) await reg.sync.register('punch-sync');
  } catch (e) { /* 対応していない端末は、下の送信だけ行う */ }

  const r = await doFlush();
  if (!r.auth) {
    if (r.already > 0) {
      $('msg').className = 'ng';
      $('msg').textContent = label + ' ' + hhmm(t) + '\n' + T('dup');
    } else if (r.left === 0) {
      $('msg').textContent = label + ' ' + hhmm(t) + ' ' + T('saved') + ' / ' + T('sent') + ' ' + gpsTxt;
    } else {
      $('msg').textContent = label + ' ' + hhmm(t) + ' ' + T('saved') + ' ' + gpsTxt + '\n' + T('pending');
    }
  }
  $('bin').disabled = false;
  $('bout').disabled = false;
  busy = false;
}

async function register() {
  const code = $('code').value.trim();
  $('regmsg').textContent = '';
  $('breg').disabled = true;
  try {
    const r = await fetch(GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ action: 'register', code: code })
    });
    const j = await r.json();
    if (j.ok) {
      await metaSet('key', j.key);
      await metaSet('name', j.name);
      await start();
      return;
    }
    const map = { code: 'e_code', used: 'e_used', locked: 'e_locked' };
    $('regmsg').textContent = T(map[j.error] || 'e_net');
  } catch (e) {
    $('regmsg').textContent = T('e_net');
  }
  $('breg').disabled = false;
}

async function start() {
  const key = await metaGet('key');
  if (!key) {
    $('reg').classList.remove('hide');
    $('app').classList.add('hide');
    $('breg').disabled = false;
    return;
  }
  $('reg').classList.add('hide');
  $('app').classList.remove('hide');
  $('name').textContent = (await metaGet('name')) || '';
  await refreshStatus();
  if (window.lvInit) lvInit();
  if (navigator.onLine) doFlush();
}

$('lang').onclick = function () {
  lang = lang === 'ja' ? 'id' : 'ja';
  localStorage.setItem('lang', lang);
  applyLang();
};
$('breg').onclick = register;
$('bin').onclick = function () { punch('in'); };
$('bout').onclick = function () { punch('out'); };
window.addEventListener('online', function () { doFlush(); });
document.addEventListener('visibilitychange', function () {
  if (!document.hidden && navigator.onLine) doFlush();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
applyLang();
start();