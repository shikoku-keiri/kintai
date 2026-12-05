const LTXT = {
  ja: {
    tp: '打刻', tpi: 'Absen', tl: '有給休暇', tli: 'Cuti',
    remain: '残り', days: '日', until: '期限', none: 'まだ有給休暇はありません。最初の付与は入社6か月後です。',
    pick: '休みたい日を選んでください', sel: '選んだ日', nosel: '(まだ選んでいません)',
    go: '申請する', hist: '申請の履歴', nohist: 'まだ申請はありません',
    st0: '承認待ち', st1: '承認済み', st2: '却下',
    ok: '申請しました。承認されるとLINEで連絡します。',
    e_net: '電波がありません。電波のある場所で、もう一度やってください。',
    e_auth: 'この端末は登録されていません。管理者に連絡してください。',
    e_date: '日付が正しくありません。', e_off: 'その日は休みの日です。',
    e_dup: 'その日はすでに申請済みです。', e_none: '有給休暇の残りがありません。',
    e_srv: 'エラーが出ました。もう一度やってください。', load: '読み込み中…',
    wd: ['日', '月', '火', '水', '木', '金', '土'], ym: function (y, m) { return y + '年' + m + '月'; },
    leg: '緑=選んだ日 / 黄=申請済み / 灰=休み・選べない日'
  },
  id: {
    tp: 'Absen', tpi: '打刻', tl: 'Cuti Berbayar', tli: '有給休暇',
    remain: 'Sisa', days: 'hari', until: 'sampai', none: 'Belum ada cuti berbayar. Pemberian pertama 6 bulan setelah masuk kerja.',
    pick: 'Pilih tanggal cuti', sel: 'Tanggal dipilih', nosel: '(belum dipilih)',
    go: 'Ajukan', hist: 'Riwayat pengajuan', nohist: 'Belum ada pengajuan',
    st0: 'Menunggu persetujuan', st1: 'Disetujui', st2: 'Ditolak',
    ok: 'Pengajuan terkirim. Anda akan diberi tahu lewat LINE setelah disetujui.',
    e_net: 'Tidak ada sinyal. Coba lagi di tempat yang ada sinyal.',
    e_auth: 'HP ini belum terdaftar. Hubungi admin.',
    e_date: 'Tanggal tidak valid.', e_off: 'Hari itu libur.',
    e_dup: 'Tanggal itu sudah diajukan.', e_none: 'Sisa cuti berbayar tidak ada.',
    e_srv: 'Terjadi kesalahan. Coba lagi.', load: 'Memuat…',
    wd: ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'], ym: function (y, m) { return m + '/' + y; },
    leg: 'Hijau=dipilih / Kuning=sudah diajukan / Abu=libur atau tidak bisa dipilih'
  }
};

let lvData = null;
let lvSel = '';
let lvY = 0;
let lvM = 0;
let lvBusy = false;

function LT(k) { return LTXT[lang][k]; }
function lp(n) { return ('0' + n).slice(-2); }
function lymd(y, m, d) { return y + '-' + lp(m) + '-' + lp(d); }

function lvToday() {
  const d = new Date();
  return lymd(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

// 休みの日: 日曜・第2第4土曜・12/30〜1/3 (祝日は出勤日)
function lvWork(y, m, d) {
  const dt = new Date(y, m - 1, d);
  const w = dt.getDay();
  const md = m * 100 + d;
  if (md >= 1230 || md <= 103) return false;
  if (w === 0) return false;
  if (w === 6) {
    const n = Math.ceil(d / 7);
    if (n === 2 || n === 4) return false;
  }
  return true;
}

function lvLabel(ds) {
  const p = ds.split('-');
  const dt = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  return Number(p[1]) + '/' + Number(p[2]) + '(' + LTXT[lang].wd[dt.getDay()] + ')';
}

function lvShow(name) {
  $('pv').classList.toggle('hide', name !== 'p');
  $('lv').classList.toggle('hide', name !== 'l');
  $('tab_p').classList.toggle('on', name === 'p');
  $('tab_l').classList.toggle('on', name === 'l');
  if (name === 'l') lvLoad();
}

async function lvCall(body) {
  const key = await metaGet('key');
  body.key = key;
  const r = await fetch(GAS_URL, {
    method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body)
  });
  return r.json();
}

async function lvLoad() {
  $('lv_msg').className = '';
  if (!lvData) $('lv_msg').textContent = LT('load');
  try {
    const j = await lvCall({ action: 'leave' });
    if (!j.ok) {
      $('lv_msg').className = 'ng';
      $('lv_msg').textContent = j.error === 'auth' ? LT('e_auth') : LT('e_srv');
      return;
    }
    lvData = j;
    $('lv_msg').textContent = '';
    if (!lvY) {
      const p = j.today.split('-');
      lvY = Number(p[0]);
      lvM = Number(p[1]);
    }
    lvRender();
  } catch (e) {
    $('lv_msg').className = 'ng';
    $('lv_msg').textContent = LT('e_net');
  }
}

function lvRender() {
  $('tab_p').innerHTML = LT('tp') + '<small>' + LT('tpi') + '</small>';
  $('tab_l').innerHTML = LT('tl') + '<small>' + LT('tli') + '</small>';
  if (!lvData) return;
  const d = lvData;
  let h = '';
  if (!d.hasGrant) {
    h = '<div class="lvnone">' + LT('none') + '</div>';
    $('lv_sum').innerHTML = h;
    $('lv_cal_card').classList.add('hide');
  } else {
    h = '<div class="lvbig">' + LT('remain') + ' <b>' + d.remain + '</b> ' + LT('days') + '</div>';
    d.grants.forEach(function (g) {
      h += '<div class="lvsub">' + g.left + LT('days') + ' (' + LT('until') + ' ' + g.to + ')</div>';
    });
    $('lv_sum').innerHTML = h;
    $('lv_cal_card').classList.toggle('hide', d.remain <= 0 && false);
    $('lv_cal_card').classList.remove('hide');
    lvRenderCal();
  }
  const st = { '申請中': 'st0', '承認': 'st1', '却下': 'st2' };
  let hh = '';
  d.hist.forEach(function (x) {
    hh += '<div class="lvh"><span>' + lvLabel(x.date) + '</span><span class="s' + (st[x.status] || '') + '">' +
      (st[x.status] ? LT(st[x.status]) : x.status) + '</span></div>';
  });
  $('lv_hist').innerHTML = hh || '<div class="lvsub">' + LT('nohist') + '</div>';
  $('lv_ht').textContent = LT('hist');
}

function lvRenderCal() {
  const d = lvData;
  const today = d.today;
  const maxp = new Date(); maxp.setDate(maxp.getDate() + 365);
  const maxd = lymd(maxp.getFullYear(), maxp.getMonth() + 1, maxp.getDate());
  $('lv_pick').textContent = LT('pick');
  $('lv_ym').textContent = LTXT[lang].ym(lvY, lvM);
  const w = LTXT[lang].wd;
  let h = '<tr>';
  for (let i = 0; i < 7; i++) h += '<th>' + w[i] + '</th>';
  h += '</tr><tr>';
  const first = new Date(lvY, lvM - 1, 1).getDay();
  const dim = new Date(lvY, lvM, 0).getDate();
  for (let i = 0; i < first; i++) h += '<td></td>';
  let col = first;
  for (let day = 1; day <= dim; day++) {
    const ds = lymd(lvY, lvM, day);
    let cls = 'dd';
    let ok = true;
    if (ds < today || ds > maxd || !lvWork(lvY, lvM, day)) { cls += ' off'; ok = false; }
    else if (d.taken.indexOf(ds) >= 0) { cls += ' tk'; ok = false; }
    if (ds === lvSel) cls += ' sel';
    h += '<td><button class="' + cls + '"' + (ok ? ' data-d="' + ds + '"' : ' disabled') + '>' + day + '</button></td>';
    col++;
    if (col === 7 && day < dim) { h += '</tr><tr>'; col = 0; }
  }
  h += '</tr>';
  $('lv_tbl').innerHTML = h;
  $('lv_leg').textContent = LT('leg');
  $('lv_seltxt').textContent = LT('sel') + ': ' + (lvSel ? lvLabel(lvSel) : LT('nosel'));
  $('lv_go').textContent = LT('go');
  $('lv_go').disabled = !lvSel || lvBusy;
}

async function lvSubmit() {
  if (!lvSel || lvBusy) return;
  lvBusy = true;
  $('lv_go').disabled = true;
  $('lv_msg').className = '';
  $('lv_msg').textContent = LT('load');
  try {
    const j = await lvCall({ action: 'leave_req', date: lvSel });
    if (j.ok) {
      $('lv_msg').className = 'ok';
      $('lv_msg').textContent = lvLabel(lvSel) + ' ' + LT('ok');
      lvSel = '';
      lvBusy = false;
      await lvLoad();
      return;
    }
    const map = { auth: 'e_auth', date: 'e_date', off: 'e_off', dup: 'e_dup', none: 'e_none' };
    $('lv_msg').className = 'ng';
    $('lv_msg').textContent = LT(map[j.error] || 'e_srv');
  } catch (e) {
    $('lv_msg').className = 'ng';
    $('lv_msg').textContent = LT('e_net');
  }
  lvBusy = false;
  if (lvData) lvRenderCal();
}

function lvApplyLang() { lvRender(); }

function lvInit() {
  $('tab_p').onclick = function () { lvShow('p'); };
  $('tab_l').onclick = function () { lvShow('l'); };
  $('lv_prev').onclick = function () { lvM--; if (lvM < 1) { lvM = 12; lvY--; } lvRenderCal(); };
  $('lv_next').onclick = function () { lvM++; if (lvM > 12) { lvM = 1; lvY++; } lvRenderCal(); };
  $('lv_tbl').onclick = function (e) {
    const b = e.target.closest('button[data-d]');
    if (!b) return;
    lvSel = b.getAttribute('data-d');
    lvRenderCal();
  };
  $('lv_go').onclick = lvSubmit;
  $('tab_p').innerHTML = LT('tp') + '<small>' + LT('tpi') + '</small>';
  $('tab_l').innerHTML = LT('tl') + '<small>' + LT('tli') + '</small>';
  if (new URLSearchParams(location.search).get('tab') === 'leave') lvShow('l');
}
