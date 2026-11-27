'use strict';
/* 看海過日子 · 海龜燒 POS — 依 Claude Design 原型實作 */

// ───── 商品資料 ─────
const FLAVORS = [
  {id:'cocoa',name:'可可奶酥',plus:0,hot:true},{id:'salted',name:'金沙奶皇',plus:0,hot:true},
  {id:'cheese',name:'牽絲起司',plus:0,hot:true},{id:'coconut',name:'椰香奶酥',plus:0},
  {id:'blueberry',name:'藍莓醬',plus:0},{id:'custard',name:'香草卡士達',plus:10,limited:true},
  {id:'matcha',name:'靜岡抹茶奶酥',plus:10,limited:true},{id:'hidden',name:'隱藏口味',plus:10},
];
const FL = Object.fromEntries(FLAVORS.map(f => [f.id, f]));
const PRODUCTS = [
  {id:'turtle2',name:'海龜燒',sub:'2入・選兩種口味',price:60,flavored:true,group:'海龜燒',tone:'accent'},
  {id:'home5',name:'海龜的家',sub:'5入・2隻海龜＋小琉球原味',price:100,flavored:true,group:'海龜燒',tone:'accent'},
  {id:'tea',name:'海龜冰茶',sub:'加購價 $40・原價 $50',price:50,deal:40,group:'飲品',tone:'sea'},
  {id:'thai',name:'泰式奶茶',sub:'加購價 $60・原價 $70',price:70,deal:60,group:'飲品',tone:'sea'},
  {id:'tiramisu',name:'提拉米蘇',sub:'1–2人份',price:180,group:'手作甜點',tone:'sage'},
  {id:'basque2',name:'焦香巴斯克 2吋',sub:'乳酪蛋糕',price:100,group:'手作甜點',tone:'sage'},
  {id:'basque6',name:'焦香巴斯克 6吋',sub:'乳酪蛋糕',price:600,group:'手作甜點',tone:'sage'},
];
const P = Object.fromEntries(PRODUCTS.map(p => [p.id, p]));
const GROUPS = ['海龜燒', '飲品', '手作甜點'];

// ───── 工具 ─────
const $ = n => '$' + n.toLocaleString('en-US');
const pad3 = n => '#' + String(n).padStart(3, '0');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const el = id => document.getElementById(id);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const digits = v => v.replace(/\D/g, '');

function unitPrice(pid, flavors) { return P[pid].price + (flavors || []).reduce((s, f) => s + FL[f].plus, 0); }
// 每份海龜燒可讓一杯飲品用加購價
function priceCart(cart) {
  let slots = cart.filter(l => P[l.pid].flavored).reduce((s, l) => s + l.qty, 0);
  return cart.map(l => {
    const p = P[l.pid];
    if (!p.deal) return {...l, line: unitPrice(l.pid, l.flavors) * l.qty};
    const cheap = Math.min(slots, l.qty); slots -= cheap;
    return {...l, line: cheap * p.deal + (l.qty - cheap) * p.price, cheap};
  });
}

// 範例訂單（只在第一次開啟 App 時放入）
function seed() {
  const out = []; let r = 7; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  const hours = [11,11,12,12,12,13,13,14,15,15,15,16,16,16,17,17,18,19];
  const fids = FLAVORS.map(f => f.id);
  hours.forEach((h, i) => {
    const items = []; const n = 1 + Math.floor(rnd() * 2);
    for (let k = 0; k < n; k++) {
      const pid = rnd() < .7 ? 'turtle2' : 'home5';
      items.push({pid, flavors: [fids[Math.floor(rnd() * rnd() * 8)], fids[Math.floor(rnd() * 8)]], qty: 1});
    }
    if (rnd() < .5) items.push({pid: 'tea', qty: 1});
    if (rnd() < .2) items.push({pid: rnd() < .5 ? 'tiramisu' : 'basque2', qty: 1});
    const priced = priceCart(items); const sub = priced.reduce((s, l) => s + l.line, 0);
    const disc = rnd() < .1 ? 20 : 0; const total = sub - disc;
    const paid = Math.ceil(total / 100) * 100 + (rnd() < .3 ? 400 : 0);
    out.push({no: i + 1, time: `${h}:${String(Math.floor(rnd() * 60)).padStart(2, '0')}`, hour: h, customer: '', items: priced, subtotal: sub, discount: disc, total, paid, change: paid - total});
  });
  return out;
}

// ───── 狀態與儲存 ─────
const KEY_DAY = 'tpos_day', KEY_CART = 'tpos_cart', KEY_SEEDED = 'tpos_seeded';
function load(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

const saved = load(KEY_DAY);
let orders;
if (saved && saved.date === today()) orders = saved.orders;
else if (!localStorage.getItem(KEY_SEEDED)) { orders = seed(); localStorage.setItem(KEY_SEEDED, '1'); }
else orders = [];
const savedCart = load(KEY_CART);

const S = {
  screen: 'order',
  cart: savedCart?.cart || [], customer: savedCart?.customer || '', discount: savedCart?.discount || 0,
  discOpen: false, modal: null, checkout: null, toast: null,
  orders, float: saved?.float ?? 2000, counted: '',
};
function persistDay() { save(KEY_DAY, {date: today(), orders: S.orders, float: S.float}); }
function persistCart() { save(KEY_CART, {cart: S.cart, customer: S.customer, discount: S.discount}); }
persistDay();

function totals() {
  const priced = priceCart(S.cart); const sub = priced.reduce((s, l) => s + l.line, 0);
  return {priced, sub, total: Math.max(0, sub - S.discount)};
}

// ───── 動作 ─────
function addLine(l) {
  const same = S.cart.find(c => c.pid === l.pid && String(c.flavors || '') === String(l.flavors || ''));
  if (same) same.qty += l.qty;
  else S.cart.push({...l, key: Date.now() + Math.random()});
}
function openProduct(pid, line) {
  if (!P[pid].flavored && !line) { addLine({pid, qty: 1}); return; }
  S.modal = {pid, picks: line ? [...line.flavors] : [], qty: line ? line.qty : 1, editKey: line ? line.key : null};
}
let toastTimer;
const actions = {
  tab: d => { S.screen = d.v; },
  product: d => openProduct(d.id),
  editLine: d => { const l = S.cart.find(c => String(c.key) === d.key); if (l && l.flavors) openProduct(l.pid, l); },
  inc: d => { const l = S.cart.find(c => String(c.key) === d.key); if (l) l.qty++; },
  dec: d => { const l = S.cart.find(c => String(c.key) === d.key); if (!l) return; if (l.qty > 1) l.qty--; else S.cart = S.cart.filter(c => c !== l); },
  clearCart: () => { S.cart = []; S.discount = 0; S.customer = ''; },
  toggleDisc: () => { S.discOpen = !S.discOpen; },
  disc: d => { const v = +d.v; S.discount = S.discount === v ? 0 : v; },
  openCheckout: () => { if (S.cart.length) S.checkout = {tendered: ''}; },
  // 口味選擇
  mClose: () => { S.modal = null; },
  mSlot: d => { S.modal.picks.splice(+d.i, 1); },
  mFlavor: d => { const m = S.modal; m.picks = m.picks.length >= 2 ? [m.picks[1], d.id] : [...m.picks, d.id]; },
  mInc: () => { S.modal.qty++; },
  mDec: () => { S.modal.qty = Math.max(1, S.modal.qty - 1); },
  mAdd: () => {
    const m = S.modal; if (m.picks.length !== 2) return;
    const l = {pid: m.pid, flavors: [...m.picks], qty: m.qty};
    if (m.editKey) { const c = S.cart.find(c => c.key === m.editKey); if (c) Object.assign(c, l); }
    else addLine(l);
    S.modal = null;
  },
  // 結帳
  coClose: () => { S.checkout = null; },
  key: d => {
    const cur = S.checkout.tendered;
    if (d.k === '⌫') S.checkout.tendered = cur.slice(0, -1);
    else if ((cur + d.k).length <= 6) S.checkout.tendered = (cur === '' || cur === '0') ? d.k.replace(/^0+/, '') || '' : cur + d.k;
  },
  quick: d => { S.checkout.tendered = d.v; },
  coPay: () => {
    const {priced, sub, total} = totals();
    const t = parseInt(S.checkout.tendered || '0', 10); if (t < total) return;
    const now = new Date(); const change = t - total;
    const order = {no: S.orders.length + 1, time: `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`, hour: now.getHours(),
      customer: S.customer, items: priced, subtotal: sub, discount: S.discount, total, paid: t, change};
    S.orders = [...S.orders, order]; persistDay();
    S.cart = []; S.customer = ''; S.discount = 0; S.discOpen = false; S.checkout = null;
    S.toast = {no: order.no, change: $(change), name: order.customer};
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { S.toast = null; render(); }, 3200);
  },
  resetDay: () => { if (!confirm('清除今日所有訂單？')) return; S.orders = []; persistDay(); },
};

document.addEventListener('click', e => {
  const t = e.target.closest('[data-action]'); if (!t) return;
  if (t.dataset.action === 'stop') return;
  e.stopPropagation();
  const fn = actions[t.dataset.action]; if (!fn) return;
  fn(t.dataset); persistCart(); render();
});
// 點背景關閉口味視窗
el('modal').addEventListener('click', e => { if (e.target.classList.contains('scrim')) { S.modal = null; render(); } });

// 輸入欄位（不重繪自己，避免鍵盤收起）
el('customer').addEventListener('input', e => { S.customer = e.target.value; persistCart(); });
el('discInput').addEventListener('input', e => {
  const v = digits(e.target.value); e.target.value = v;
  S.discount = Math.min(totals().sub, parseInt(v || '0', 10)); persistCart(); render();
});
el('float').addEventListener('input', e => {
  const v = digits(e.target.value); e.target.value = v;
  S.float = parseInt(v || '0', 10) || 0; persistDay(); render();
});
el('counted').addEventListener('input', e => {
  const v = digits(e.target.value); e.target.value = v; S.counted = v; render();
});
function setInput(id, v) { const i = el(id); if (document.activeElement !== i && i.value !== v) i.value = v; }

// ───── 畫面 ─────
function renderHeader() {
  el('clock').textContent = new Date().toLocaleDateString('zh-TW', {month: 'long', day: 'numeric', weekday: 'short'});
  el('tabs').innerHTML = [['order', '點單'], ['stats', '今日統計']].map(([v, n]) =>
    `<button class="tab${S.screen === v ? ' on' : ''}" data-action="tab" data-v="${v}">${n}</button>`).join('');
}

function renderOrder(priced, sub, total) {
  const hasFlavored = S.cart.some(c => P[c.pid].flavored);
  el('products').innerHTML = GROUPS.map(g => `<section><h3>${g}</h3><div class="grid">${
    PRODUCTS.filter(p => p.group === g).map(p => {
      const n = S.cart.filter(c => c.pid === p.id).reduce((a, c) => a + c.qty, 0);
      return `<button class="prod tone-${p.tone}" data-action="product" data-id="${p.id}">
        <div style="display:flex;flex-direction:column;gap:2px"><span class="name">${p.name}</span><span class="sub">${p.sub}</span></div>
        <span class="price">${$(p.price)}</span>
        ${p.deal && hasFlavored ? `<span class="deal">$${p.deal} 適用</span>` : ''}
        ${n ? `<span class="badge">${n}</span>` : ''}
      </button>`;
    }).join('')}</div></section>`).join('');

  el('orderNo').textContent = pad3(S.orders.length + 1);
  el('clearBtn').hidden = !S.cart.length;
  setInput('customer', S.customer);

  el('lines').innerHTML = !priced.length
    ? `<div class="empty"><b>還沒有餐點</b><span>點左邊的商品加入訂單</span></div>`
    : priced.map(l => {
      const p = P[l.pid];
      const detail = l.flavors
        ? l.flavors.map(f => FL[f].name + (FL[f].plus ? '(+10)' : '')).join(' ＋ ') + (l.pid === 'home5' ? ' ＋ 小琉球×3' : '')
        : p.deal ? (l.cheap === l.qty ? '加購價 $' + p.deal : l.cheap ? `${l.cheap} 杯加購價，${l.qty - l.cheap} 杯原價` : `原價 $${p.price}（未搭配海龜燒）`) : '';
      return `<div class="line" data-action="editLine" data-key="${l.key}">
        <div class="info"><span class="lname">${p.name}</span>${detail ? `<span class="detail">${detail}</span>` : ''}</div>
        <div class="right"><span class="lprice">${$(l.line)}</span>
          <div class="stepper"><button data-action="dec" data-key="${l.key}">−</button><span>${l.qty}</span><button data-action="inc" data-key="${l.key}">+</button></div>
        </div></div>`;
    }).join('');

  const count = S.cart.reduce((a, c) => a + c.qty, 0);
  el('countText').textContent = `小計 · ${count} 件`;
  el('subText').textContent = $(sub);
  el('discBtn').textContent = S.discount ? '折抵 ' + $(S.discount) : '折抵金額';
  el('discText').textContent = S.discount ? '−' + $(S.discount) : '';
  el('discPanel').hidden = !S.discOpen;
  el('discChips').innerHTML = [10, 20, 30, 50, 100].map(v =>
    `<button class="chip${S.discount === v ? ' on' : ''}" data-action="disc" data-v="${v}">−${v}</button>`).join('');
  setInput('discInput', S.discount ? String(S.discount) : '');
  el('totalText').textContent = $(total);
  el('payBtn').classList.toggle('dim', !S.cart.length);
}

function renderStats() {
  const o = S.orders; const rev = o.reduce((s, x) => s + x.total, 0);
  const pc = {}, fc = {};
  o.forEach(x => x.items.forEach(l => { pc[l.pid] = (pc[l.pid] || 0) + l.qty; (l.flavors || []).forEach(f => fc[f] = (fc[f] || 0) + l.qty); }));
  const turtles = (pc.turtle2 || 0) * 2 + (pc.home5 || 0) * 2;
  el('kpis').innerHTML = [
    ['營業額', $(rev), true], ['訂單數', o.length], ['平均客單', $(o.length ? Math.round(rev / o.length) : 0)], ['海龜售出（隻）', turtles],
  ].map(([k, v, hero]) => `<div class="kpi${hero ? ' hero' : ''}"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');

  // 固定顯示 11–20 點，營業時間外有訂單的時段也加進來
  const hset = new Set(o.map(x => x.hour)); for (let h = 11; h <= 20; h++) hset.add(h);
  const hrs = []; [...hset].sort((a, b) => a - b).forEach(h => hrs.push({h, v: o.filter(x => x.hour === h).reduce((s, x) => s + x.total, 0)}));
  const maxH = Math.max(1, ...hrs.map(x => x.v));
  el('hours').innerHTML = hrs.map(x => `<div class="hour"><span class="hv">${x.v ? $(x.v) : ''}</span>
    <div class="bar${x.v === maxH ? ' max' : ''}" style="height:${Math.round(x.v / maxH * 150)}px"></div><span class="hl">${x.h}</span></div>`).join('');

  const fl = FLAVORS.map(f => ({name: f.name, n: fc[f.id] || 0})).sort((a, b) => b.n - a.n);
  const maxF = Math.max(1, ...fl.map(f => f.n));
  el('flavorStats').innerHTML = fl.map((f, i) => `<div class="frow"><span class="fn">${f.name}</span>
    <div class="track"><div class="fill${i < 3 ? ' top' : ''}" style="width:${Math.round(f.n / maxF * 100)}%"></div></div><span class="fc">${f.n}</span></div>`).join('');

  el('productStats').innerHTML = PRODUCTS.map(p => ({name: p.name, n: pc[p.id] || 0,
    rev: o.reduce((s, x) => s + x.items.filter(l => l.pid === p.id).reduce((a, l) => a + l.line, 0), 0)}))
    .sort((a, b) => b.n - a.n)
    .map(p => `<div class="prow"><span class="pn">${p.name}</span><span class="pq">×${p.n}</span><span class="pr">${$(p.rev)}</span></div>`).join('');

  const disc = o.reduce((s, x) => s + x.discount, 0); const expect = S.float + rev;
  setInput('float', String(S.float));
  setInput('counted', S.counted);
  el('cashIn').textContent = $(rev);
  el('sDisc').textContent = $(disc);
  el('cashExpect').textContent = $(expect);
  const counted = parseInt(S.counted, 10); const diff = isNaN(counted) ? null : counted - expect;
  const d = el('diff');
  d.className = 'diff ' + (diff === null ? 'none' : diff === 0 ? 'ok' : 'bad');
  d.textContent = diff === null ? '輸入實點金額' : diff === 0 ? '帳目相符' : (diff > 0 ? '多 ' : '短少 ') + $(Math.abs(diff));

  el('recent').innerHTML = o.slice(-6).reverse().map(x => `<div class="rrow">
    <span class="rno">${pad3(x.no)}</span><span class="rt">${x.time} · ${esc(x.customer || '—')}</span><span class="rtot">${$(x.total)}</span>
    <span></span><span class="rsum">${x.items.map(l => P[l.pid].name + (l.qty > 1 ? '×' + l.qty : '')).join('、')}</span></div>`).join('');
}

function renderModal() {
  const m = S.modal; const box = el('modal');
  if (!m) { box.innerHTML = ''; return; }
  const p = P[m.pid]; const up = unitPrice(m.pid, m.picks); const full = m.picks.length === 2;
  const sub = m.pid === 'home5' ? '2隻海龜選兩種口味，另附小琉球字型原味雞蛋糕 ×3' : '2隻海龜選兩種口味，可選同口味';
  box.innerHTML = `<div class="scrim${box.innerHTML ? '' : ' anim'}"><div class="sheet flavor-sheet" data-action="stop">
    <div class="fs-head"><div style="flex:1"><div class="fs-title">${p.name}</div><div class="fs-sub">${sub}</div></div>
      <button class="close" data-action="mClose">×</button></div>
    <div class="slots">${[0, 1].map(i => { const f = FL[m.picks[i]]; return `
      <button class="slot${f ? ' filled' : ''}" data-action="mSlot" data-i="${i}">
        <div style="flex:1;display:flex;flex-direction:column"><span class="sl">海龜 ${i + 1}</span>
        <span class="sn">${f ? f.name : '尚未選擇'} <span class="sp">${f && f.plus ? '+$10' : ''}</span></span></div>
        ${f ? '<span class="hint">點一下移除</span>' : ''}</button>`; }).join('')}</div>
    <div class="flavors">${FLAVORS.map(f => { const c = m.picks.filter(x => x === f.id).length; return `
      <button class="flv${c ? ' picked' : ''}${full && !c ? ' faded' : ''}" data-action="mFlavor" data-id="${f.id}">
        <div class="fbody"><span class="fname">${f.name}</span>${f.plus ? '<span class="fplus">+$10</span>' : ''}</div>
        ${f.hot ? '<span class="tag">人氣</span>' : ''}${f.limited ? '<span class="tag lim">限量</span>' : ''}
        ${c ? `<span class="cnt">×${c}</span>` : ''}</button>`; }).join('')}</div>
    <div class="fs-foot">
      <div class="big-stepper"><button data-action="mDec">−</button><span>${m.qty}</span><button data-action="mInc">+</button></div>
      <span class="unit">${$(up)} / 份</span>
      <button class="add-btn${full ? '' : ' dim'}" data-action="mAdd"><span>${full ? (m.editKey ? '更新' : '加入訂單') : `再選 ${2 - m.picks.length} 個口味`}</span><span class="num">${$(up * m.qty)}</span></button>
    </div></div></div>`;
}

function renderCheckout(total) {
  const c = S.checkout; const box = el('checkout');
  if (!c) { box.innerHTML = ''; return; }
  const t = parseInt(c.tendered || '0', 10); const change = t - total;
  const qs = [{label: '剛好', v: total}]; [100, 500, 1000].forEach(v => { if (v >= total) qs.push({label: $(v), v}); });
  if (total > 1000) qs.push({label: $(Math.ceil(total / 100) * 100), v: Math.ceil(total / 100) * 100});
  const changeText = c.tendered ? (change >= 0 ? $(change) : '還差 ' + $(-change)) : '—';
  box.innerHTML = `<div class="scrim${box.innerHTML ? '' : ' anim'}"><div class="sheet co-sheet">
    <div class="co-left">
      <div class="co-head"><span class="co-title">現金結帳</span><button class="close" data-action="coClose">×</button></div>
      <div class="co-box due"><span class="k">應收</span><span class="v">${$(total)}</span></div>
      <div class="co-box"><span class="k">收款</span><span class="v">${c.tendered ? $(t) : '$0'}</span></div>
      <div class="co-box chg"><span class="k">找零</span><span class="v${change >= 0 && c.tendered ? ' ok' : ''}">${changeText}</span></div>
      <button class="primary-btn${t >= total ? '' : ' dim'}" data-action="coPay">完成收款</button>
    </div>
    <div class="co-right">
      <div class="quick">${qs.map(q => `<button class="${t === q.v && c.tendered ? 'on' : ''}" data-action="quick" data-v="${q.v}">${q.label}</button>`).join('')}</div>
      <div class="keys">${['1','2','3','4','5','6','7','8','9','00','0','⌫'].map(k => `<button data-action="key" data-k="${k}">${k}</button>`).join('')}</div>
    </div></div></div>`;
}

function renderToast() {
  const t = S.toast; const box = el('toast');
  if (t && box.dataset.no === String(t.no)) return;
  box.dataset.no = t ? t.no : '';
  box.innerHTML = t ? `<div class="toast"><span class="tno">${pad3(t.no)}</span><span>${esc(t.name)} 已完成</span><span>找零 <b>${t.change}</b></span></div>` : '';
}

function render() {
  const {priced, sub, total} = totals();
  renderHeader();
  el('orderScreen').hidden = S.screen !== 'order';
  el('statsScreen').hidden = S.screen !== 'stats';
  if (S.screen === 'order') renderOrder(priced, sub, total); else renderStats();
  renderModal(); renderCheckout(total); renderToast();
}

// 跨日自動換新的一天（App 長時間開著時）
setInterval(() => {
  const d = load(KEY_DAY);
  if (d && d.date !== today()) { S.orders = []; S.counted = ''; persistDay(); render(); }
  else renderHeader();
}, 60 * 1000);

render();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
