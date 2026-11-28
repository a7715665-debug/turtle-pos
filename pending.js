'use strict';
/* 電話訂單（先存單、取貨時再結帳）與每日備份提醒 */

// ───── 電話訂單 ─────
const KEY_PENDING = 'tpos_pending', KEY_PEND_SEQ = 'tpos_pend_seq';
S.pending = load(KEY_PENDING) || [];
S.pendingId = (load(KEY_CART) || {}).pendingId || null;
if (S.pendingId && !S.pending.some(p => p.id === S.pendingId)) S.pendingId = null;
S.pre = null; S.pendOpen = false;

function savePending() { save(KEY_PENDING, S.pending); }
const pendingById = id => S.pending.find(p => p.id === id);
const pendTotal = p => Math.max(0, cartSum(p.cart) - (p.discount || 0));
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function pickupLabel(p) {
  const day = p.date === today() ? '今天' : p.date === tomorrow() ? '明天' : dateLabel(p.date);
  return p.time ? `${day} ${p.time}` : `${day}（時間未定）`;
}
function pickupState(p) { // late / soon / ''
  if (p.date < today()) return 'late';
  if (p.date > today() || !p.time) return '';
  const [h, m] = p.time.split(':').map(Number); const diff = (h * 60 + m) - (new Date().getHours() * 60 + new Date().getMinutes());
  return diff < 0 ? 'late' : diff <= 30 ? 'soon' : '';
}
const sortPending = list => list.slice().sort((a, b) => (a.date + (a.time || '99:99')).localeCompare(b.date + (b.time || '99:99')));
function nextPendCode() {
  const s = load(KEY_PEND_SEQ); const n = s && s.date === today() ? s.n + 1 : 1;
  save(KEY_PEND_SEQ, {date: today(), n}); return '電' + n;
}
function removePending(id) { S.pending = S.pending.filter(p => p.id !== id); savePending(); }
function loadPendingIntoCart(p) {
  S.cart = clone(p.cart).map(l => ({...l, key: Date.now() + Math.random()}));
  S.customer = p.name || ''; S.discount = p.discount || 0; S.discOpen = false; S.pendingId = p.id;
}
const hhmm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

Object.assign(actions, {
  preOpen: () => {
    if (!S.cart.length) { alert('請先點好商品，再按「電話訂單」存起來。'); return; }
    const p = S.pendingId && pendingById(S.pendingId);
    S.pre = {name: S.customer || (p ? p.name : ''), date: p ? p.date : today(), time: p ? p.time : '', rev: Date.now()};
  },
  preClose: () => { S.pre = null; },
  preDay: d => { S.pre.date = d.v === 'tomorrow' ? tomorrow() : today(); S.pre.rev++; },
  preAdd: d => { const t = new Date(Date.now() + (+d.m) * 60000); S.pre.time = hhmm(t); S.pre.date = t.getDate() === new Date().getDate() ? today() : tomorrow(); S.pre.rev++; },
  preSave: () => {
    const f = S.pre; const name = (f.name || '').trim();
    if (!name) { alert('請填顧客的稱呼或電話，取貨時才找得到這張單。'); el('preName') && el('preName').focus(); return; }
    let p = S.pendingId && pendingById(S.pendingId);
    if (!p) { p = {id: 'pd' + Date.now().toString(36), code: nextPendCode(), createdAt: Date.now()}; S.pending.push(p); }
    Object.assign(p, {name, date: f.date, time: f.time, cart: clone(S.cart).map(({key, ...l}) => l), discount: S.discount});
    savePending();
    S.cart = []; S.customer = ''; S.discount = 0; S.discOpen = false; S.pendingId = null; S.pre = null;
    S.toast = {kind: 'pend', no: p.code + p.createdAt, code: p.code, name: p.name, when: pickupLabel(p)};
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { S.toast = null; render(); }, 3500);
  },
  pendOpen: () => { S.pendOpen = true; },
  pendClose: () => { S.pendOpen = false; },
  pendLoad: d => {
    const p = pendingById(d.id); if (!p) return false;
    if (S.cart.length && S.pendingId !== p.id && !confirm('購物車裡還有其他商品，要先清掉嗎？\n（清掉後才能載入這張電話訂單）')) return false;
    loadPendingIntoCart(p); S.pendOpen = false; S.screen = 'order'; return true;
  },
  pendPay: d => { if (actions.pendLoad(d) !== false && S.cart.length) actions.openCheckout({m: 'cash'}); },
  pendCancel: d => {
    const p = pendingById(d.id); if (!p) return;
    if (!confirm(`取消「${p.name}」的電話訂單（${p.code}，${$(pendTotal(p))}）？\n取消後無法復原。`)) return;
    removePending(p.id);
    if (S.pendingId === p.id) { S.pendingId = null; S.cart = []; S.customer = ''; S.discount = 0; }
  },
  pendDetach: () => { // 放回待取：把購物車目前的內容存回那張電話訂單
    const p = pendingById(S.pendingId); if (!p) { S.pendingId = null; return; }
    Object.assign(p, {cart: clone(S.cart).map(({key, ...l}) => l), discount: S.discount, name: S.customer || p.name});
    savePending(); S.cart = []; S.customer = ''; S.discount = 0; S.discOpen = false; S.pendingId = null;
  },
});

// 存單視窗：打字時不重繪
el('preModal').addEventListener('input', e => {
  if (!S.pre) return;
  if (e.target.id === 'preName') S.pre.name = e.target.value;
  if (e.target.id === 'preTime') S.pre.time = e.target.value;
});
el('preModal').addEventListener('click', e => { if (e.target.classList.contains('scrim')) { S.pre = null; render(); } });
el('pendModal').addEventListener('click', e => { if (e.target.classList.contains('scrim')) { S.pendOpen = false; render(); } });

function renderPreModal() {
  const box = el('preModal'); const f = S.pre;
  if (!f) { box.innerHTML = ''; box.dataset.rev = ''; return; }
  if (box.dataset.rev === String(f.rev)) return; // 正在打字時不要整個重畫
  const first = !box.innerHTML; box.dataset.rev = f.rev;
  const total = totals().total; const isEdit = !!S.pendingId;
  box.innerHTML = `<div class="scrim${first ? ' anim' : ''}"><div class="sheet pre-sheet">
    <div class="co-head"><span class="co-title">${isEdit ? '更新電話訂單' : '存成電話訂單'}</span><button class="close" data-action="preClose">×</button></div>
    <div class="note">先把單存起來，不算進營業額。客人來取貨時，到「電話待取」按結帳就好。</div>
    <label class="mf-field"><span class="mf-label">顧客稱呼或電話</span>
      <input id="preName" class="pill-input" value="${esc(f.name)}" placeholder="例如：王小姐 0912…" autocomplete="off"></label>
    <div class="mf-field"><span class="mf-label">取貨時間</span>
      <div class="mf-chips">
        <button class="chip${f.date === today() ? ' on' : ''}" data-action="preDay" data-v="today">今天</button>
        <button class="chip${f.date === tomorrow() ? ' on' : ''}" data-action="preDay" data-v="tomorrow">明天</button>
        <input id="preTime" type="time" class="pill-input pre-time" value="${esc(f.time)}">
      </div>
      <div class="mf-chips">${[[15, '15 分鐘後'], [30, '30 分鐘後'], [60, '1 小時後'], [120, '2 小時後']].map(([m, n]) => `<button class="chip" data-action="preAdd" data-m="${m}">${n}</button>`).join('')}</div>
    </div>
    <div class="pre-sum"><span>${S.cart.reduce((s, l) => s + l.qty, 0)} 件</span><span class="num accent">${$(total)}</span></div>
    <button class="primary-btn" data-action="preSave">${isEdit ? '更新並放回待取' : '存成電話訂單'}</button>
  </div></div>`;
}

function renderPendModal() {
  const box = el('pendModal');
  if (!S.pendOpen) { box.innerHTML = ''; return; }
  const list = sortPending(S.pending);
  box.innerHTML = `<div class="scrim${box.innerHTML ? '' : ' anim'}"><div class="sheet pend-sheet">
    <div class="co-head"><span class="co-title">電話待取（${list.length}）</span><button class="close" data-action="pendClose">×</button></div>
    <div class="pend-list">${list.map(p => { const st = pickupState(p); return `<div class="pend-row${S.pendingId === p.id ? ' cur' : ''}">
      <div class="pend-main">
        <div class="pend-top"><span class="pend-code">${esc(p.code)}</span><b>${esc(p.name)}</b><span class="pend-when ${st}">${pickupLabel(p)}${st === 'late' ? ' · 已過時間' : st === 'soon' ? ' · 快到了' : ''}</span></div>
        <div class="pend-items">${p.cart.map(l => esc(lineLabel(l)) + '×' + l.qty).join('、')}${p.discount ? `（折抵 ${$(p.discount)}）` : ''}</div>
      </div>
      <span class="pend-total">${$(pendTotal(p))}</span>
      <div class="pend-btns">
        <button class="chip" data-action="pendCancel" data-id="${p.id}">取消</button>
        <button class="chip" data-action="pendLoad" data-id="${p.id}">修改</button>
        <button class="pend-pay" data-action="pendPay" data-id="${p.id}">結帳</button>
      </div></div>`; }).join('') || '<div class="mf-empty"><b>沒有待取的電話訂單</b><span>接到電話時先在左邊點好商品，再按購物車下方的「電話訂單」。</span></div>'}</div>
  </div></div>`;
}

function renderPendingUI() {
  const n = S.pending.length; const btn = el('pendingBtn');
  btn.hidden = !n && !S.pendingId;
  const soon = S.pending.some(p => pickupState(p));
  btn.innerHTML = `電話待取 <b>${n}</b>`; btn.classList.toggle('alert', soon);
  const p = S.pendingId && pendingById(S.pendingId); const info = el('pendingInfo');
  info.hidden = !p;
  if (p) info.innerHTML = `<span>正在處理電話訂單 <b>${esc(p.code)}</b> ${esc(p.name)} · ${pickupLabel(p)}</span><button class="link-btn" data-action="pendDetach">放回待取</button>`;
  el('phoneBtn').innerHTML = p ? '<span>更新電話單</span><small>改取貨時間</small>' : '<span>電話訂單</span><small>先存單・取貨再結</small>';
  el('phoneBtn').classList.toggle('dim', !S.cart.length);
}

// ───── 每日備份提醒 ─────
const KEY_BACKUP_TS = 'tpos_last_backup_ts', KEY_REMIND = 'tpos_remind_hour', KEY_SNOOZE = 'tpos_backup_snooze';
function lastBackupTs() {
  const ts = load(KEY_BACKUP_TS); if (ts) return ts;
  const d = load(KEY_BACKUP); return d ? new Date(d + 'T23:59:59').getTime() : 0;
}
const remindHour = () => { const h = load(KEY_REMIND); return h === null ? 19 : h; }; // 預設晚上 7 點；'off' 為關閉
function backupStatus() {
  const last = lastBackupTs();
  const un = S.all.filter(o => (o.ts || 0) > last);
  const old = un.filter(o => o.date < today()).length;
  return {n: un.length, old};
}
function shouldRemind() {
  const h = remindHour(); if (h === 'off' || !S.ready) return false;
  const {n, old} = backupStatus(); if (!n) return false;
  if ((load(KEY_SNOOZE) || 0) > Date.now()) return false;
  return old > 0 || new Date().getHours() >= h;
}
Object.assign(actions, {
  backupNow: () => exportBackup(),
  backupSnooze: () => { save(KEY_SNOOZE, Date.now() + 60 * 60000); },
  remindSet: d => { save(KEY_REMIND, d.v === 'off' ? 'off' : +d.v); save(KEY_SNOOZE, 0); },
});
function renderBackupBanner() {
  const box = el('backupBanner'); const show = shouldRemind();
  box.hidden = !show; if (!show) { box.innerHTML = ''; return; }
  const {n, old} = backupStatus();
  box.innerHTML = `<span class="bb-text"><b>記得備份</b>　有 ${n} 筆訂單還沒備份${old ? '（包含前幾天的）' : ''}，訂單只存在這台 iPad。</span>
    <button class="bb-btn" data-action="backupNow">立即備份</button><button class="link-btn bb-later" data-action="backupSnooze">1 小時後再提醒</button>`;
}
function renderRemindSetting() {
  const box = el('remindSetting'); if (!box) return; const h = remindHour();
  box.innerHTML = [17, 18, 19, 20, 21].map(v => `<button class="chip${h === v ? ' on' : ''}" data-action="remindSet" data-v="${v}">${v}:00</button>`).join('') +
    `<button class="chip${h === 'off' ? ' on' : ''}" data-action="remindSet" data-v="off">關閉</button>`;
}
// 每分鐘檢查一次（App 開著的時候）
setInterval(() => { if (S.ready) { renderBackupBanner(); if (S.pendOpen || S.screen === 'order') renderPendingUI(); } }, 60 * 1000);
