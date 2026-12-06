'use strict';
/* 看海過日子 · 海龜燒 POS — 依 Claude Design 原型實作 */

// ───── 商品資料 ─────
// 預設菜單。在 iPad「菜單設定」改過之後，以存在 iPad 裡的版本為準。
// 商品／口味刪除時只標記 deleted，舊訂單和統計仍然找得到名稱。
const DEFAULT_MENU = {
  groups: ['海龜燒', '飲品', '甜品', '手作甜點'],
  flavors: [
    {id:'cocoa',name:'可可奶酥',plus:0,hot:true},{id:'salted',name:'金沙奶皇',plus:0,hot:true},
    {id:'cheese',name:'牽絲起司',plus:0,hot:true},{id:'coconut',name:'椰香奶酥',plus:0},
    {id:'blueberry',name:'藍莓醬',plus:0},{id:'custard',name:'香草卡士達',plus:10,limited:true},
    {id:'matcha',name:'靜岡抹茶奶酥',plus:10,limited:true},{id:'hidden',name:'隱藏口味',plus:10},
  ],
  products: [
    {id:'turtle2',type:'turtle',name:'海龜燒',sub:'2入・選兩種口味',price:60,group:'海龜燒',tone:'accent',note:'2隻海龜選兩種口味，可選同口味'},
    {id:'home5',type:'turtle',name:'海龜的家',sub:'5入・2隻海龜＋小琉球原味',price:100,group:'海龜燒',tone:'accent',note:'2隻海龜選兩種口味，另附小琉球字型原味雞蛋糕 ×3',extra:'小琉球×3'},
    {id:'tea',type:'simple',name:'海龜冰茶',sub:'加購價 $40・原價 $50',price:50,deal:40,group:'飲品',tone:'sea'},
    {id:'thai',type:'simple',name:'泰式奶茶',sub:'加購價 $60・原價 $70',price:70,deal:60,group:'飲品',tone:'sea'},
    {id:'tiramisu',type:'simple',name:'提拉米蘇',sub:'1–2人份',price:180,group:'手作甜點',tone:'sage'},
    {id:'basque2',type:'simple',name:'焦香巴斯克 2吋',sub:'乳酪蛋糕',price:100,group:'手作甜點',tone:'sage'},
    {id:'basque6',type:'simple',name:'焦香巴斯克 6吋',sub:'乳酪蛋糕',price:600,group:'手作甜點',tone:'sage'},
    {id:'popsicle',type:'options',name:'海龜冰棒',sub:'單支・6種口味',price:80,group:'甜品',tone:'berry',
      note:'單支 $80，可以一次混搭不同口味',
      opts:[{id:'strawberry',name:'草莓'},{id:'mango',name:'芒果'},{id:'yakult',name:'多多'},{id:'passion',name:'百香果'},{id:'milk',name:'牛奶'},{id:'choco',name:'巧克力'}]},
    {id:'lollipop',type:'options',name:'棒棒糖',sub:'一支 $25・買十送一',price:25,group:'甜品',tone:'berry',bulk:{buy:10,free:1},
      note:'一支 $25，買十送一：同一張訂單每 11 支其中 1 支免費，口味可混搭',
      opts:[{id:'plain',name:'原味'},{id:'plum',name:'梅子'},{id:'strawberry',name:'草莓'},{id:'grape',name:'葡萄'},{id:'peach',name:'水蜜桃'},{id:'mango',name:'芒果'},{id:'pomegranate',name:'石榴'}]},
  ],
};
const clone = o => JSON.parse(JSON.stringify(o));
let MENU, FLAVORS, FL, PRODUCTS, P, GROUPS;
function applyMenu(m) {
  MENU = m;
  FLAVORS = m.flavors; FL = Object.fromEntries(FLAVORS.map(f => [f.id, f]));
  PRODUCTS = m.products.map(p => ({...p, flavored: p.type === 'turtle', opts: p.type === 'options' ? (p.opts || []) : null,
    deal: p.type === 'simple' && p.deal ? p.deal : null, bulk: p.type === 'options' && p.bulk ? p.bulk : null}));
  P = Object.fromEntries(PRODUCTS.map(p => [p.id, p]));
  GROUPS = [...m.groups]; PRODUCTS.forEach(p => { if (!p.deleted && !GROUPS.includes(p.group)) GROUPS.push(p.group); });
}
applyMenu(clone(DEFAULT_MENU));
const live = x => !x.deleted;                 // 沒被刪除
const onSale = x => !x.deleted && !x.hidden;  // 點單畫面看得到
const pName = p => p.name || '（未命名）';
const optName = (pid, id) => ((P[pid] && P[pid].opts) || []).find(o => o.id === id)?.name || id;
const flName = id => FL[id] ? FL[id].name : id;
const bulkText = b => `買${b.buy}送${b.free}`;
// 品項文字：海龜燒(可可奶酥+金沙奶皇)、海龜冰棒(芒果)
const lineLabel = l => P[l.pid].name + (l.flavors ? '(' + l.flavors.map(flName).join('+') + ')' : l.opt ? '(' + optName(l.pid, l.opt) + ')' : '');

// ───── 工具 ─────
const $ = n => '$' + n.toLocaleString('en-US');
const pad3 = n => '#' + String(n).padStart(3, '0');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const el = id => document.getElementById(id);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const digits = v => v.replace(/\D/g, '');

function unitPrice(pid, flavors) { return P[pid].price + (flavors || []).reduce((s, f) => s + (FL[f] ? FL[f].plus || 0 : 0), 0); }
// 每份海龜燒可讓一杯飲品用加購價
// 買十送一：同一張訂單每 11 支送 1 支（不分口味）
function priceCart(cart) {
  let slots = cart.filter(l => P[l.pid].flavored).reduce((s, l) => s + l.qty, 0);
  const freeLeft = {};
  PRODUCTS.filter(p => p.bulk).forEach(p => {
    const n = cart.filter(l => l.pid === p.id).reduce((s, l) => s + l.qty, 0);
    freeLeft[p.id] = Math.floor(n / (p.bulk.buy + p.bulk.free)) * p.bulk.free;
  });
  return cart.map(l => {
    const p = P[l.pid];
    if (p.bulk) { const free = Math.min(freeLeft[p.id], l.qty); freeLeft[p.id] -= free; return {...l, line: (l.qty - free) * p.price, free}; }
    if (!p.deal) return {...l, line: unitPrice(l.pid, l.flavors) * l.qty};
    const cheap = Math.min(slots, l.qty); slots -= cheap;
    return {...l, line: cheap * p.deal + (l.qty - cheap) * p.price, cheap};
  });
}

// 示範訂單（固定亂數，內容每次都一樣；只用來辨認舊版放進去的示範資料）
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
// 訂單存在 IndexedDB（每一天都保留）；購物車、零用金等設定存在 localStorage
const KEY_DAY = 'tpos_day', KEY_CART = 'tpos_cart', KEY_SEEDED = 'tpos_seeded', KEY_FLOAT = 'tpos_float', KEY_BACKUP = 'tpos_last_backup';
function load(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('turtle-pos', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('orders', {keyPath: 'id'}).createIndex('date', 'date'); };
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  tx(mode, fn) {
    if (!this.db) return Promise.resolve();
    return new Promise((res, rej) => {
      const t = this.db.transaction('orders', mode); const req = fn(t.objectStore('orders'));
      t.oncomplete = () => res(req && req.result); t.onerror = () => rej(t.error);
    });
  },
  all() { return this.tx('readonly', s => s.getAll()); },
  put(list) { return this.tx('readwrite', s => { list.forEach(o => s.put(o)); }); },
  del(ids) { return this.tx('readwrite', s => { ids.forEach(id => s.delete(id)); }); },
};
const withDate = (o, date) => ({...o, date, id: `${date}#${o.no}`});
const orderFp = o => [o.no, o.time, o.total, o.items.map(l => l.pid + (l.flavors || []).join('+') + 'x' + l.qty).join(',')].join('|');
const DEMO_FP = new Set(seed().map(orderFp));
const KEY_MENU = 'tpos_menu', KEY_COUNTED = 'tpos_counted';
{ const m = load(KEY_MENU); if (m && Array.isArray(m.products) && Array.isArray(m.flavors)) applyMenu(m); }
function saveMenu() { save(KEY_MENU, MENU); applyMenu(MENU); }
const isDemo = o => !o.ts && DEMO_FP.has(orderFp(o));
const demoOrders = () => S.all.filter(isDemo);

const savedCart = load(KEY_CART);
const S = {
  screen: 'order', day: today(), month: today().slice(0, 7),
  cart: savedCart?.cart || [], customer: savedCart?.customer || '', discount: savedCart?.discount || 0,
  discOpen: false, modal: null, checkout: null, toast: null, dayView: null,
  all: [], float: 3000, counted: '', ready: false,
  menuTab: 'products', menuSel: null, menuRev: 0,
};
const dayOrders = (d = S.day) => S.all.filter(o => o.date === d).sort((a, b) => a.no - b.no);
const nextNo = () => Math.max(0, ...dayOrders().map(o => o.no)) + 1;
function persistCart() { save(KEY_CART, {cart: S.cart, customer: S.customer, discount: S.discount, pendingId: S.pendingId || null, editId: S.editId || null}); }

async function init() {
  try { await DB.open(); S.all = (await DB.all()) || []; }
  catch (e) { alert('無法開啟資料庫，這次的訂單可能不會被保存。請確認不是在「私密瀏覽」模式。'); }
  // 舊版（只存當天）資料搬過來
  const old = load(KEY_DAY);
  if (old) {
    if (old.float != null && load(KEY_FLOAT) == null) save(KEY_FLOAT, old.float);
    const mig = (old.orders || []).map(o => withDate(o, old.date)).filter(o => !S.all.some(x => x.id === o.id));
    if (mig.length) { S.all.push(...mig); await DB.put(mig); }
    if (DB.db) localStorage.removeItem(KEY_DAY);
  }
  S.float = load(KEY_FLOAT) ?? 3000;
  const cnt = load(KEY_COUNTED); if (cnt && cnt.date === S.day) S.counted = cnt.net || !cnt.v ? cnt.v || '' : String(Math.max(0, parseInt(cnt.v, 10) - S.float));
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  S.ready = true; render();
}

function totals() {
  const priced = priceCart(S.cart); const sub = priced.reduce((s, l) => s + l.line, 0);
  return {priced, sub, total: Math.max(0, sub - S.discount)};
}

// ───── 動作 ─────
function addLine(l) {
  const same = S.cart.find(c => c.pid === l.pid && String(c.flavors || '') === String(l.flavors || '') && (c.opt || '') === (l.opt || ''));
  if (same) same.qty += l.qty;
  else S.cart.push({...l, key: Date.now() + Math.random()});
  if (S.lastId) setLast(null);
}
function openProduct(pid, line) {
  if (P[pid].opts && !line) { S.modal = {kind: 'multi', pid, counts: {}}; return; }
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
  clearCart: () => {
    if (S.editId) { actions.editCancel(); return; }
    if (S.pendingId && !confirm('這是電話訂單。清空會把它從購物車拿掉，但「電話待取」裡的那張單還在。\n要清空嗎？')) return;
    S.cart = []; S.discount = 0; S.customer = ''; S.numDone = false; S.phoneStart = false; S.pendingId = null;
  },
  toggleDisc: () => { S.discOpen = !S.discOpen; },
  disc: d => { const v = +d.v; S.discount = S.discount === v ? 0 : v; },
  openCheckout: d => { if (S.cart.length) S.checkout = {tendered: '', method: d.m === 'transfer' ? 'transfer' : 'cash', ref: ''}; },
  coMethod: d => { S.checkout.method = d.m; },
  coKeys: () => { S.checkout.keypad = !S.checkout.keypad; },
  // 口味選擇
  mClose: () => { S.modal = null; },
  mSlot: d => { S.modal.picks.splice(+d.i, 1); },
  mFlavor: d => { const m = S.modal; m.picks = m.picks.length >= 2 ? [m.picks[1], d.id] : [...m.picks, d.id]; },
  mInc: () => { S.modal.qty++; },
  // 冰棒、棒棒糖：點口味 +1
  mOpt: d => { const c = S.modal.counts; c[d.id] = (c[d.id] || 0) + 1; },
  mOptDec: d => { const c = S.modal.counts; if (c[d.id] > 1) c[d.id]--; else delete c[d.id]; },
  mOptClear: () => { S.modal.counts = {}; },
  mAddMulti: () => {
    const m = S.modal; const ls = multiLines(m); if (!ls.length) return;
    ls.forEach(addLine); S.modal = null;
  },
  // 加入後留在畫面，直接選下一份
  mAddNext: () => {
    const m = S.modal; if (m.picks.length !== 2) return;
    addLine({pid: m.pid, flavors: [...m.picks], qty: m.qty});
    m.added = (m.added || 0) + m.qty; m.picks = []; m.qty = 1;
  },
  mDone: () => {
    const m = S.modal;
    if (m.picks.length === 2) actions.mAddNext();
    else if (m.picks.length === 1 && !confirm('這一份只選了 1 個口味，還沒加入。\n要放棄這一份嗎？')) return;
    S.modal = null;
  },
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
    const c = S.checkout;
    if (c.method === 'transfer') { // 鍵盤輸入匯款帳號末五碼
      if (d.k === '⌫') c.ref = c.ref.slice(0, -1); else c.ref = (c.ref + d.k).slice(0, 5);
      return;
    }
    const cur = c.tendered;
    if (d.k === '⌫') S.checkout.tendered = cur.slice(0, -1);
    else if (d.k === '+10') S.checkout.tendered = String(Math.min(999999, (parseInt(cur, 10) || 0) + 10));
    else if ((cur + d.k).length <= 6) S.checkout.tendered = (cur === '' || cur === '0') ? d.k.replace(/^0+/, '') || '' : cur + d.k;
  },
  quick: d => { S.checkout.tendered = d.v; },
  coPay: () => {
    const {priced, sub, total} = totals();
    const c = S.checkout; const isT = c.method === 'transfer';
    // 現金沒輸入金額 = 收剛好
    const t = isT || !c.tendered || S.editId ? total : parseInt(c.tendered, 10); if (t < total) return;
    const now = new Date(); const change = t - total;
    if (S.editId) {
      const r = saveEdit({priced, sub, total, isT, t, change, c});
      S.cart = []; S.customer = ''; S.numDone = false; S.phoneStart = false; S.discount = 0; S.discOpen = false; S.checkout = null;
      if (r) {
        setLast(r.o.id);
        S.toast = {kind: 'edit', no: r.o.no + '-' + r.o.editedAt, n: r.o.no, diff: r.diff, transfer: isT};
        clearTimeout(toastTimer); toastTimer = setTimeout(() => { S.toast = null; render(); }, 6000);
      }
      return;
    }
    const pend = S.pendingId ? pendingById(S.pendingId) : null;
    const order = withDate({no: nextNo(), time: `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`, hour: now.getHours(),
      customer: S.customer, items: priced, subtotal: sub, discount: S.discount, total, paid: t, change, ts: now.getTime(),
      pay: isT ? 'transfer' : 'cash', ...(isT && c.ref ? {ref: c.ref} : {}),
      ...(pend ? {phone: true, pcode: pend.code, pickup: pickupLabel(pend)} : {})}, S.day);
    S.all.push(order); DB.put([order]);
    if (pend) removePending(pend.id); S.pendingId = null; setLast(order.id);
    S.cart = []; S.customer = ''; S.numDone = false; S.phoneStart = false; S.discount = 0; S.discOpen = false; S.checkout = null;
    S.toast = {kind: 'done', no: order.no, change: $(change), name: order.customer, transfer: isT};
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { S.toast = null; render(); }, 3200);
  },
  resetDay: () => {
    const list = dayOrders(); if (!list.length) return;
    if (!confirm(`清除今日 ${list.length} 筆訂單？清除後無法復原。`)) return;
    const ids = new Set(list.map(o => o.id)); S.all = S.all.filter(o => !ids.has(o.id)); DB.del([...ids]);
  },
  // 月統計
  month: d => { const [y, m] = S.month.split('-').map(Number); const t = new Date(y, m - 1 + (+d.d), 1); S.month = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`; },
  dayOpen: d => { S.dayView = d.date; },
  dayClose: () => { S.dayView = null; },
  // 訂單明細與刪單
  orderOpen: d => { S.orderView = d.id; },
  orderClose: () => { S.orderView = null; },
  orderDelete: () => {
    const o = S.all.find(x => x.id === S.orderView); if (!o) { S.orderView = null; return; }
    if (!confirm(`確定刪除 ${pad3(o.no)}（${$(o.total)}）？\n刪除後統計和現金對帳都會扣掉這筆。`)) return;
    S.all = S.all.filter(x => x !== o); DB.del([o.id]); S.orderView = null;
    if (S.editId === o.id) { S.editId = null; S.cart = []; S.customer = ''; S.numDone = false; S.phoneStart = false; S.discount = 0; }
    S.toast = {kind: 'del', no: o.no, order: o};
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { S.toast = null; render(); }, 8000);
  },
  undoDelete: () => {
    const o = S.toast && S.toast.order; S.toast = null; clearTimeout(toastTimer);
    if (!o) return;
    if (S.all.some(x => x.id === o.id)) { alert(`單號 ${pad3(o.no)} 已經被新訂單使用，無法復原`); return; }
    S.all.push(o); DB.put([o]);
  },
  clearDemo: () => {
    const list = demoOrders(); if (!list.length) return;
    if (!confirm(`清除 ${list.length} 筆示範訂單？\n只會刪掉 App 內建的示範資料，你自己的訂單不受影響。`)) return;
    const ids = new Set(list.map(o => o.id)); S.all = S.all.filter(o => !ids.has(o.id)); DB.del([...ids]);
  },
  exportCsv: () => exportCsv(),
  exportBackup: () => exportBackup(),
  importBackup: () => el('importFile').click(),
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
el('dayModal').addEventListener('click', e => { if (e.target.classList.contains('scrim')) { S.dayView = null; render(); } });
el('orderModal').addEventListener('click', e => { if (e.target.classList.contains('scrim')) { S.orderView = null; render(); } });

// 輸入欄位（不重繪自己，避免鍵盤收起）
el('customer').addEventListener('input', e => { S.customer = e.target.value; persistCart(); });
el('discInput').addEventListener('input', e => {
  const v = digits(e.target.value); e.target.value = v;
  S.discount = Math.min(totals().sub, parseInt(v || '0', 10)); persistCart(); render();
});
el('float').addEventListener('input', e => {
  const v = digits(e.target.value); e.target.value = v;
  S.float = parseInt(v || '0', 10) || 0; save(KEY_FLOAT, S.float); render();
});
el('counted').addEventListener('input', e => {
  const v = digits(e.target.value); e.target.value = v; S.counted = v; save(KEY_COUNTED, {date: S.day, v, net: true}); render();
});
function setInput(id, v) { const i = el(id); if (document.activeElement !== i && i.value !== v) i.value = v; }

// ───── 畫面 ─────
function renderHeader() {
  el('clock').textContent = new Date().toLocaleDateString('zh-TW', {month: 'long', day: 'numeric', weekday: 'short'});
  el('tabs').innerHTML = [['order', '點單'], ['stats', '今日統計'], ['month', '月統計'], ['menu', '菜單設定']].map(([v, n]) =>
    `<button class="tab${S.screen === v ? ' on' : ''}" data-action="tab" data-v="${v}">${n}</button>`).join('');
}

function renderOrder(priced, sub, total) {
  const hasFlavored = S.cart.some(c => P[c.pid].flavored);
  el('products').innerHTML = GROUPS.filter(g => PRODUCTS.some(p => p.group === g && onSale(p))).map(g => `<section><h3>${esc(g)}</h3><div class="grid">${
    PRODUCTS.filter(p => p.group === g && onSale(p)).map(p => {
      const n = S.cart.filter(c => c.pid === p.id).reduce((a, c) => a + c.qty, 0);
      return `<button class="prod tone-${p.tone}" data-action="product" data-id="${p.id}">
        <div style="display:flex;flex-direction:column;gap:2px"><span class="name">${esc(pName(p))}</span></div>
        <span class="price">${$(p.price)}</span>
        ${p.deal && hasFlavored ? `<span class="deal">$${p.deal} 適用</span>` : ''}
        ${p.bulk ? (n % (p.bulk.buy + p.bulk.free) >= p.bulk.buy ? '<span class="deal">下一件免費</span>' : n >= p.bulk.buy + p.bulk.free ? `<span class="deal">已送 ${Math.floor(n / (p.bulk.buy + p.bulk.free)) * p.bulk.free} 件</span>` : '') : ''}
        ${n ? `<span class="badge">${n}</span>` : ''}
      </button>`;
    }).join('')}</div></section>`).join('');

  el('orderNo').textContent = pad3(nextNo());
  el('clearBtn').hidden = !S.cart.length;
  setInput('customer', S.customer);

  // 剛結帳：整個右半邊只顯示那一單，按「下一單」或點商品才回到點單畫面
  const slip = !priced.length && lastSlipHtml();
  document.querySelector('.cart').classList.toggle('slip-mode', !!slip);
  el('lines').innerHTML = !priced.length
    ? slip || (S.phoneStart ? `<div class="empty"><b>電話訂單</b><span>點左邊的商品，再按下方「電話訂單」存起來</span></div>` : `<div class="empty"><b>還沒有餐點</b><span>點左邊的商品加入訂單</span></div>`)
    : priced.map(l => {
      const p = P[l.pid];
      const detail = l.flavors
        ? itemDetail(l)
        : l.opt ? itemDetail(l)
        : p.deal ? (l.cheap === l.qty ? '加購價 $' + p.deal : l.cheap ? `${l.cheap} 杯加購價，${l.qty - l.cheap} 杯原價` : `原價 $${p.price}（未搭配海龜燒）`) : '';
      return `<div class="line" data-action="editLine" data-key="${l.key}">
        <div class="info"><span class="lname">${esc(pName(p))}</span>${detail ? `<span class="detail">${detail}</span>` : ''}</div>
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

// 統計彙總（今日、月份、單日共用）
function agg(list) {
  const pc = {}, fc = {}, prev = {}, oc = {}; let rev = 0, disc = 0, cash = 0, transfer = 0, nT = 0, turtles = 0;
  list.forEach(x => { rev += x.total; disc += x.discount;
    if (x.pay === 'transfer') { transfer += x.total; nT++; } else cash += x.total;
    x.items.forEach(l => {
    pc[l.pid] = (pc[l.pid] || 0) + l.qty; prev[l.pid] = (prev[l.pid] || 0) + l.line;
    (l.flavors || []).forEach(f => fc[f] = (fc[f] || 0) + l.qty); turtles += (l.flavors || []).length * l.qty;
    if (l.opt) { const o = oc[l.pid] = oc[l.pid] || {}; o[l.opt] = (o[l.opt] || 0) + l.qty; } }); });
  return {rev, disc, n: list.length, avg: list.length ? Math.round(rev / list.length) : 0, turtles, pc, fc, prev, oc, cash, transfer, nT};
}
const kpiHtml = rows => rows.map(([k, v, hero, d]) => `<div class="kpi${hero ? ' hero' : ''}"><div class="k">${k}</div><div class="v">${v}</div>${d ? `<div class="d">${d}</div>` : ''}</div>`).join('');
function flavorHtml(a) { return barsHtml(FLAVORS.filter(f => live(f) || a.fc[f.id]).map(f => ({name: esc(f.name), n: a.fc[f.id] || 0}))); }
// 冰棒、棒棒糖等有口味的商品，各一張口味排行卡
const optProducts = a => PRODUCTS.filter(p => p.opts && (live(p) || a.pc[p.id]));
const optRows = (p, a) => p.opts.filter(o => live(o) || (a.oc[p.id] || {})[o.id]).map(o => ({name: esc(o.name), n: (a.oc[p.id] || {})[o.id] || 0}));
function optStatsHtml(a) {
  return optProducts(a).map(p => `<div class="card"><div class="card-title">${esc(pName(p))}口味（件）</div><div class="flavor-stats">${barsHtml(optRows(p, a))}</div></div>`).join('');
}
function barsHtml(rows) {
  const fl = rows.sort((x, y) => y.n - x.n);
  const maxF = Math.max(1, ...fl.map(f => f.n));
  return fl.map((f, i) => `<div class="frow"><span class="fn">${f.name}</span>
    <div class="track"><div class="fill${i < 3 && f.n ? ' top' : ''}" style="width:${Math.round(f.n / maxF * 100)}%"></div></div><span class="fc">${f.n}</span></div>`).join('');
}
function productHtml(a) {
  return PRODUCTS.filter(p => live(p) || a.pc[p.id]).map(p => ({name: esc(pName(p)), n: a.pc[p.id] || 0, rev: a.prev[p.id] || 0})).sort((x, y) => y.n - x.n || y.rev - x.rev)
    .map(p => `<div class="prow"><span class="pn">${p.name}</span><span class="pq">×${p.n}</span><span class="pr">${$(p.rev)}</span></div>`).join('');
}
const orderRow = x => `<div class="rrow tap" data-action="orderOpen" data-id="${esc(x.id)}">
    <span class="rno">${pad3(x.no)}</span><span class="rt">${x.time} · ${esc(x.customer || '—')}</span><span class="rtot">${x.phone ? '<span class="pay-tag phone">電話</span>' : ''}${x.pay === 'transfer' ? '<span class="pay-tag">匯款</span>' : ''}${$(x.total)}</span>
    <span></span><span class="rsum">${x.items.map(l => esc(P[l.pid] ? P[l.pid].name : l.pid) + (l.qty > 1 ? '×' + l.qty : '')).join('、')}${x.discount ? `（折抵 ${$(x.discount)}）` : ''}</span></div>`;

function renderStats() {
  const o = dayOrders(); const a = agg(o);
  el('kpis').innerHTML = kpiHtml([['營業額', $(a.rev), true], ['訂單數', a.n], ['平均客單', $(a.avg)], ['海龜售出（隻）', a.turtles]]);

  // 固定顯示 11–20 點，營業時間外有訂單的時段也加進來
  const hset = new Set(o.map(x => x.hour)); for (let h = 11; h <= 20; h++) hset.add(h);
  const hrs = [...hset].sort((x, y) => x - y).map(h => ({h, v: o.filter(x => x.hour === h).reduce((s, x) => s + x.total, 0)}));
  const maxH = Math.max(1, ...hrs.map(x => x.v));
  el('hours').innerHTML = hrs.map(x => `<div class="hour"><span class="hv">${x.v ? $(x.v) : ''}</span>
    <div class="bar${x.v === maxH ? ' max' : ''}" style="height:${Math.round(x.v / maxH * 150)}px"></div><span class="hl">${x.h}</span></div>`).join('');

  el('flavorStats').innerHTML = flavorHtml(a);
  el('productStats').innerHTML = productHtml(a);
  el('optStats').innerHTML = optStatsHtml(a);

  const expect = S.float + a.cash;
  setInput('float', String(S.float));
  setInput('counted', S.counted);
  el('cashIn').textContent = $(a.cash);
  el('transferIn').textContent = a.nT ? `${$(a.transfer)}（${a.nT} 筆）` : '$0';
  el('sDisc').textContent = $(a.disc);
  const counted = parseInt(S.counted, 10) + S.float; const diff = isNaN(counted) ? null : counted - expect;
  const d = el('diff');
  d.className = 'diff ' + (diff === null ? 'none' : diff === 0 ? 'ok' : 'bad');
  d.textContent = diff === null ? '輸入實點金額' : diff === 0 ? '帳目相符' : (diff > 0 ? '多 ' : '短少 ') + $(Math.abs(diff));

  el('recentTitle').textContent = `今日訂單（${o.length}）`;
  const pn = S.pending.length;
  el('pendNote').hidden = !pn;
  el('pendNote').innerHTML = pn ? `另有 <b>${pn}</b> 筆電話訂單待取（${$(S.pending.reduce((s, p) => s + pendTotal(p), 0))}），還沒算進營業額 <button class="link-btn" data-action="pendOpen">查看</button>` : '';
  el('recent').innerHTML = o.length ? o.slice().reverse().map(orderRow).join('') : '<div class="note">今天還沒有訂單</div>';
  const demo = demoOrders().length;
  el('clearDemoBtn').hidden = !demo; el('clearDemoBtn').textContent = `清除示範資料（${demo} 筆）`;
}

// ───── 月統計 ─────
const WD = ['日', '一', '二', '三', '四', '五', '六'];
const dateLabel = d => { const [y, m, dd] = d.split('-').map(Number); return `${m}/${dd}（${WD[new Date(y, m - 1, dd).getDay()]}）`; };
const prevMonth = ym => { const [y, m] = ym.split('-').map(Number); const t = new Date(y, m - 2, 1); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`; };
const monthOrders = ym => S.all.filter(o => o.date.startsWith(ym + '-'));
function pctText(cur, prev) {
  if (!prev) return cur ? '上月無資料' : '';
  const p = Math.round((cur - prev) / prev * 100);
  return `比上月 ${p >= 0 ? '+' : ''}${p}%`;
}

// 每天的現金對帳：實點現金（關帳時存的，今天則用正在輸入的）− 錢櫃應有（零用金＋現金收入，依目前訂單重算）
function dayCash(date) {
  const c = (S.closings || {})[date]; const isToday = date === today();
  const raw = c && c.counted != null ? c.counted : isToday && S.counted !== '' ? parseInt(S.counted, 10) + S.float : null;
  const float = c ? c.float : S.float;
  const expect = float + agg(dayOrders(date)).cash;
  const ok = raw !== null && !isNaN(raw);
  return {counted: ok ? raw : null, net: ok ? raw - float : null, cash: expect - float, expect, float, closed: !!c, diff: ok ? raw - expect : null};
}
const diffShort = d => d === 0 ? '相符' : (d > 0 ? '多 ' : '短少 ') + $(Math.abs(d));
const cashTag = c => c.diff === null ? `<span class="ctag none">${c.closed ? '沒點現金' : '未關帳'}</span>`
  : `<span class="ctag ${c.diff === 0 ? 'ok' : 'bad'}">${diffShort(c.diff)}</span>`;
function dayCashHtml(date) {
  const c = dayCash(date);
  return `<div class="day-cash">現金收入 <b>${$(c.cash)}</b>・實收現金（扣零用金 ${$(c.float)}）<b>${c.net === null ? '—' : $(c.net)}</b> ${cashTag(c)}</div>`;
}
function renderMonth() {
  const ym = S.month; const [y, m] = ym.split('-').map(Number);
  el('monthTitle').textContent = `${y} 年 ${m} 月`;
  el('monthNext').classList.toggle('dim', ym >= today().slice(0, 7));
  const o = monthOrders(ym); const a = agg(o); const pa = agg(monthOrders(prevMonth(ym)));
  const days = new Date(y, m, 0).getDate();
  const byDay = Array.from({length: days}, (_, i) => {
    const date = `${ym}-${String(i + 1).padStart(2, '0')}`; const list = o.filter(x => x.date === date);
    return {date, d: i + 1, n: list.length, v: list.reduce((s, x) => s + x.total, 0), wd: new Date(y, m - 1, i + 1).getDay()};
  });
  const open = byDay.filter(x => x.n);
  el('mKpis').innerHTML = kpiHtml([
    ['本月營收', $(a.rev), true, pctText(a.rev, pa.rev)],
    ['訂單數', a.n, false, `營業 ${open.length} 天`],
    ['平均客單', $(a.avg), false, open.length ? `日均營收 ${$(Math.round(a.rev / open.length))}` : ''],
    ['海龜售出（隻）', a.turtles, false, pa.turtles ? `上月 ${pa.turtles} 隻` : ''],
  ]);
  const cashDays = open.map(x => dayCash(x.date)).filter(c => c.diff !== null);
  const mDiff = cashDays.reduce((s, c) => s + c.diff, 0); const unCounted = open.length - cashDays.length;
  el('mPay').innerHTML = a.n ? `<span>現金 <b>${$(a.cash)}</b>（${a.n - a.nT} 筆）</span><span>匯款 <b>${$(a.transfer)}</b>（${a.nT} 筆）</span>
    <span>現金差額合計 <b class="${mDiff === 0 ? 'ok-text' : 'bad-text'}">${cashDays.length ? diffShort(mDiff) : '—'}</b>${unCounted ? `（${unCounted} 天沒點現金）` : ''}</span>` : '';
  const maxD = Math.max(1, ...byDay.map(x => x.v)); const td = today();
  el('mDays').innerHTML = byDay.map(x => `<button class="day${x.n ? '' : ' none'}" ${x.n ? `data-action="dayOpen" data-date="${x.date}"` : 'disabled'}>
    <div class="dbar${x.v === maxD && x.v ? ' max' : ''}" style="height:${Math.round(x.v / maxD * 150)}px"></div>
    <span class="dl${x.wd === 0 || x.wd === 6 ? ' we' : ''}${x.date === td ? ' td' : ''}">${x.d}</span></button>`).join('');
  el('mFlavors').innerHTML = flavorHtml(a);
  el('mProducts').innerHTML = productHtml(a);
  el('mOptStats').innerHTML = optStatsHtml(a);
  el('mDaily').innerHTML = open.length ? open.slice().reverse().map(x => `<button class="drow" data-action="dayOpen" data-date="${x.date}">
    <span class="dd">${dateLabel(x.date)}</span><span class="dn">${x.n} 單</span>${cashTag(dayCash(x.date))}<span class="dv">${$(x.v)}</span><span class="chev">›</span></button>`).join('')
    : '<div class="note">這個月還沒有訂單</div>';
  const last = load(KEY_BACKUP);
  const demo = demoOrders().length;
  el('mClearDemoBtn').hidden = !demo; el('mClearDemoBtn').textContent = `清除示範資料（${demo} 筆）`;
  el('backupInfo').textContent = `共 ${S.all.length} 筆訂單 · ${last ? '上次備份：' + last : '尚未備份過'}`;
}

function renderDayModal() {
  const box = el('dayModal'); const d = S.dayView;
  if (!d) { box.innerHTML = ''; return; }
  const o = dayOrders(d); const a = agg(o);
  box.innerHTML = `<div class="scrim${box.innerHTML ? '' : ' anim'}"><div class="sheet day-sheet">
    <div class="co-head"><span class="co-title">${dateLabel(d)}</span><button class="close" data-action="dayClose">×</button></div>
    <div class="day-sum"><span>營收 <b>${$(a.rev)}</b></span><span>訂單 <b>${a.n}</b></span><span>客單 <b>${$(a.avg)}</b></span><span>海龜 <b>${a.turtles}</b> 隻</span>${a.disc ? `<span>折抵 <b>${$(a.disc)}</b></span>` : ''}</div>
    ${dayCashHtml(d)}
    <div class="day-list">${o.slice().reverse().map(orderRow).join('') || '<div class="note">沒有訂單</div>'}</div>
  </div></div>`;
}

// ───── 匯出與備份 ─────
function saveFile(name, text, type) {
  const blob = new Blob([text], {type});
  const file = new File([blob], name, {type});
  if (navigator.canShare && navigator.canShare({files: [file]})) {
    return navigator.share({files: [file], title: name}).then(() => true, e => e.name === 'AbortError' ? false : download());
  }
  return Promise.resolve(download());
  function download() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); return true;
  }
}
const csvCell = v => { const t = String(v ?? ''); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
function exportCsv() {
  const o = monthOrders(S.month).sort((a, b) => a.date.localeCompare(b.date) || a.no - b.no);
  if (!o.length) { alert('這個月沒有訂單可以匯出'); return; }
  const head = ['日期', '時間', '單號', '顧客', '品項', '件數', '小計', '折抵', '合計', '付款方式', '收款', '找零', '匯款末五碼'];
  const rows = o.map(x => [x.date, x.time, pad3(x.no), x.customer, x.items.map(l => lineLabel(l) + '×' + l.qty + (l.free ? `(送${l.free})` : '')).join('；'),
    x.items.reduce((s, l) => s + l.qty, 0), x.subtotal, x.discount, x.total, x.pay === 'transfer' ? '匯款' : '現金', x.paid, x.change, x.ref || '']);
  const a = agg(o);
  const dates = [...new Set(o.map(x => x.date))].sort();
  rows.push([], ['每日', '單數', '營收', '現金收入', '匯款收入', '實收現金（扣零用金）', '現金差額（負數＝短少）', '零用金', '狀態'],
    ...dates.map(d => { const da = agg(o.filter(x => x.date === d)); const c = dayCash(d);
      return [d, da.n, da.rev, da.cash, da.transfer, c.net ?? '', c.diff ?? '', c.float, c.counted !== null ? (c.closed ? '已關帳' : '今天未關帳') : c.closed ? '沒點現金' : '未關帳']; }));
  const cd = dates.map(dayCash).filter(c => c.diff !== null);
  rows.push([], ['商品', '數量', '營收'], ...PRODUCTS.filter(p => live(p) || a.pc[p.id]).map(p => [p.name, a.pc[p.id] || 0, a.prev[p.id] || 0]));
  rows.push([], ['海龜燒口味', '隻數'], ...FLAVORS.filter(f => live(f) || a.fc[f.id]).map(f => [f.name, a.fc[f.id] || 0]));
  optProducts(a).forEach(p => rows.push([], [p.name + '口味', '件數'], ...p.opts.filter(o => live(o) || (a.oc[p.id] || {})[o.id]).map(o => [o.name, (a.oc[p.id] || {})[o.id] || 0])));
  rows.push([], ['本月營收', a.rev], ['現金收入', a.cash], ['實收現金合計（有點現金的日子）', cd.reduce((s, c) => s + c.net, 0)], ['現金差額合計', cd.length ? cd.reduce((s, c) => s + c.diff, 0) : ''], ['匯款收入', a.transfer], ['訂單數', a.n], ['匯款筆數', a.nT], ['折抵合計', a.disc]);
  const csv = '﻿' + [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n');
  saveFile(`海龜燒POS-${S.month}.csv`, csv, 'text/csv');
}
function exportBackup() {
  const now = Date.now();
  const data = {app: 'turtle-pos', version: 3, exportedAt: new Date(now).toISOString(), float: S.float, menu: MENU, pending: S.pending, closings: S.closings, orders: S.all};
  saveFile(`海龜燒POS-備份-${today()}.json`, JSON.stringify(data), 'application/json').then(ok => {
    if (ok) { save(KEY_BACKUP, today()); save(KEY_BACKUP_TS, now); render(); }
  });
}
el('importFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let data; try { data = JSON.parse(await f.text()); } catch (err) { alert('這不是有效的備份檔'); return; }
  const list = (data && data.app === 'turtle-pos' && Array.isArray(data.orders)) ? data.orders.filter(o => o && o.id && o.date && Array.isArray(o.items)) : null;
  if (!list) { alert('這不是海龜燒 POS 的備份檔'); return; }
  const ids = new Set(S.all.map(o => o.id)); const added = list.filter(o => !ids.has(o.id)).length;
  if (!confirm(`備份檔有 ${list.length} 筆訂單，其中 ${added} 筆是新的。\n要還原嗎？（相同的訂單會以備份檔為準）`)) return;
  const map = new Map(S.all.map(o => [o.id, o])); list.forEach(o => map.set(o.id, o));
  S.all = [...map.values()]; await DB.put(list);
  let menuMsg = '';
  if (data.menu && Array.isArray(data.menu.products) && confirm('備份檔裡也有菜單設定（商品、口味、價格）。\n要一起還原菜單嗎？目前的菜單會被取代。')) {
    applyMenu(data.menu); saveMenu(); S.menuSel = null; S.menuRev++; menuMsg = '，菜單也已還原';
  }
  if (Array.isArray(data.pending)) {
    const have = new Set(S.pending.map(p => p.id)); const add = data.pending.filter(p => p && p.id && Array.isArray(p.cart) && !have.has(p.id));
    if (add.length) { S.pending.push(...add); savePending(); menuMsg += `，電話待取 ${add.length} 筆`; }
  }
  if (data.closings && typeof data.closings === 'object') {
    for (const [d, c] of Object.entries(data.closings)) if (!S.closings[d] || (c && c.ts > S.closings[d].ts)) S.closings[d] = c;
    save(KEY_CLOSE, S.closings);
  }
  alert(`已還原，新增 ${added} 筆訂單${menuMsg}`); render();
});

const multiLines = m => P[m.pid].opts.filter(o => onSale(o) && m.counts[o.id]).map(o => ({pid: m.pid, opt: o.id, qty: m.counts[o.id]}));
const cartSum = c => priceCart(c).reduce((s, l) => s + l.line, 0);
function renderMulti(box, m) {
  const p = P[m.pid]; const ls = multiLines(m); const n = ls.reduce((s, l) => s + l.qty, 0);
  const add = cartSum([...S.cart, ...ls]) - cartSum(S.cart);
  const free = n * p.price - add;
  box.innerHTML = `<div class="scrim${box.innerHTML ? '' : ' anim'}"><div class="sheet flavor-sheet" data-action="stop">
    <div class="fs-head"><div style="flex:1"><div class="fs-title">${esc(pName(p))}</div><div class="fs-sub">${esc(p.note || (p.bulk ? `每件 ${$(p.price)}，${bulkText(p.bulk)}，口味可混搭` : `每件 ${$(p.price)}，可以一次混搭不同口味`))}</div></div>
      <button class="close" data-action="mClose">×</button></div>
    <div class="flavors">${p.opts.filter(onSale).map(o => { const c = m.counts[o.id] || 0; return `<div class="opt-wrap">
      <button class="flv${c ? ' picked' : ''}" data-action="mOpt" data-id="${o.id}">
        <div class="fbody"><span class="fname">${esc(o.name)}</span><span class="fplus muted">${c ? '再點一下 +1' : '點一下 +1'}</span></div>
        ${c ? `<span class="cnt">${c}</span>` : ''}</button>
      ${c ? `<button class="opt-dec" data-action="mOptDec" data-id="${o.id}">−</button>` : ''}</div>`; }).join('')}</div>
    <div class="fs-foot">
      <span class="unit">共 <b class="big-n">${n}</b> 件${free > 0 ? `<span class="free-tag">${bulkText(p.bulk)} −${$(free)}</span>` : ''}</span>
      ${n ? '<button class="link-btn" data-action="mOptClear">清除</button>' : ''}
      <button class="add-btn${n ? '' : ' dim'}" data-action="mAddMulti"><span>${n ? '加入訂單' : '請選擇口味'}</span><span class="num">${$(add)}</span></button>
    </div></div></div>`;
}

function renderModal() {
  const m = S.modal; const box = el('modal');
  if (!m) { box.innerHTML = ''; return; }
  if (m.kind === 'multi') { renderMulti(box, m); return; }
  const p = P[m.pid]; const up = unitPrice(m.pid, m.picks); const full = m.picks.length === 2;
  const sub = p.note || '2隻海龜選兩種口味，可選同口味';
  box.innerHTML = `<div class="scrim${box.innerHTML ? '' : ' anim'}"><div class="sheet flavor-sheet" data-action="stop">
    <div class="fs-head"><div style="flex:1"><div class="fs-title">${esc(pName(p))}</div><div class="fs-sub">${esc(sub)}</div></div>
      <button class="close" data-action="mClose">×</button></div>
    <div class="slots">${[0, 1].map(i => { const f = FL[m.picks[i]]; return `
      <button class="slot${f ? ' filled' : ''}" data-action="mSlot" data-i="${i}">
        <div style="flex:1;display:flex;flex-direction:column"><span class="sl">海龜 ${i + 1}</span>
        <span class="sn">${f ? esc(f.name) : '尚未選擇'} <span class="sp">${f && f.plus ? '+' + $(f.plus) : ''}</span></span></div>
        ${f ? '<span class="hint">點一下移除</span>' : ''}</button>`; }).join('')}</div>
    <div class="flavors">${FLAVORS.filter(f => onSale(f) || m.picks.includes(f.id)).map(f => { const c = m.picks.filter(x => x === f.id).length; return `
      <button class="flv${c ? ' picked' : ''}${full && !c ? ' faded' : ''}" data-action="mFlavor" data-id="${f.id}">
        <div class="fbody"><span class="fname">${esc(f.name)}</span>${f.plus ? `<span class="fplus">+${$(f.plus)}</span>` : ''}</div>
        ${f.hot ? '<span class="tag">人氣</span>' : ''}${f.limited ? '<span class="tag lim">限量</span>' : ''}
        ${c ? `<span class="cnt">×${c}</span>` : ''}</button>`; }).join('')}</div>
    <div class="fs-foot">
      <div class="big-stepper"><button data-action="mDec">−</button><span>${m.qty}</span><button data-action="mInc">+</button></div>
      <span class="unit">${$(up)} / 份</span>
      ${m.editKey ? `<button class="add-btn${full ? '' : ' dim'}" data-action="mAdd"><span>${full ? '更新' : `再選 ${2 - m.picks.length} 個口味`}</span><span class="num">${$(up * m.qty)}</span></button>`
      : `<button class="add-btn next${full ? '' : ' dim'}" data-action="mAddNext"><span>${full ? '加入訂單・下一份' : `再選 ${2 - m.picks.length} 個口味`}</span><span class="num">${$(up * m.qty)}</span></button>
      <button class="done-btn" data-action="mDone"><span>完成</span>${m.added ? `<small>已加 ${m.added} 份</small>` : ''}</button>`}
    </div></div></div>`;
}

function renderCheckout(total) {
  const c = S.checkout; const box = el('checkout');
  if (!c) { box.innerHTML = ''; return; }
  const isT = c.method === 'transfer';
  const seg = `<div class="seg">${[['cash', '現金'], ['transfer', '匯款']].map(([m, n]) =>
    `<button class="${c.method === m ? 'on' : ''}" data-action="coMethod" data-m="${m}">${n}</button>`).join('')}</div>`;
  const keys = `<div class="keys">${['1','2','3','4','5','6','7','8','9','+10','0','⌫'].map(k => `<button data-action="key" data-k="${k}"${isT && k === '+10' ? ' disabled style="visibility:hidden"' : ''}>${k}</button>`).join('')}</div>`;
  // 平常不用輸入金額：右半邊是一個大結帳按鈕，要找零才打開鍵盤
  const hideKeys = `<button class="co-keys-toggle" data-action="coKeys">收起鍵盤</button>`;
  const bigPay = (label, ok, keysLabel) => `<button class="primary-btn co-big-pay${ok ? '' : ' dim'}" data-action="coPay">${label}</button>
      <button class="co-keys-toggle" data-action="coKeys">⌨︎ ${keysLabel}</button>`;
  let left, right;
  if (isT) {
    left = `<div class="co-box due"><span class="k">應收（請客人匯款）</span><span class="v">${$(total)}</span></div>
      <div class="co-box"><span class="k">匯款帳號末五碼（選填，方便之後對帳）</span><span class="v ref">${c.ref ? esc(c.ref) : '<span class="ph">—————</span>'}</span></div>
      <div class="note">確認客人的匯款已經入帳，或看過轉帳成功畫面後，再按完成。</div>
      ${c.keypad ? '<button class="primary-btn" data-action="coPay">已確認收到匯款</button>' : ''}`;
    right = c.keypad ? `<div class="co-hint">用鍵盤輸入末五碼</div>${keys}${hideKeys}`
      : bigPay('已確認收到匯款', true, '輸入匯款末五碼');
  } else {
    const t = parseInt(c.tendered || '0', 10); const change = t - total;
    const qs = []; const addQ = v => { if (v > total && !qs.includes(v)) qs.push(v); };
    [50, 100].forEach(u => addQ(Math.ceil(total / u) * u)); [500, 1000].forEach(addQ); addQ(Math.ceil(total / 1000) * 1000);
    qs.sort((x, y) => x - y).splice(4);
    const ok = !c.tendered || change >= 0;
    const changeText = c.tendered ? (change >= 0 ? $(change) : '還差 ' + $(-change)) : '$0';
    left = `<div class="co-box due"><span class="k">應收</span><span class="v">${$(total)}</span></div>
      <div class="co-box"><span class="k">收款</span><span class="v">${c.tendered ? $(t) : `${$(total)} <small class="co-exact">收剛好</small>`}</span></div>
      <div class="co-box chg"><span class="k">找零</span><span class="v${c.tendered && change >= 0 ? ' ok' : ''}">${changeText}</span></div>
      ${c.keypad ? `<button class="primary-btn${ok ? '' : ' dim'}" data-action="coPay">結帳</button>` : ''}`;
    right = c.keypad ? `<div class="co-hint">要找零才需要按：客人給的鈔票或金額</div>
      <div class="quick">${qs.map(v => `<button class="${t === v ? 'on' : ''}" data-action="quick" data-v="${v}">${$(v)}</button>`).join('')}</div>
      ${keys}${hideKeys}` : bigPay('結帳', ok, '要找零？輸入收款金額');
  }
  const eo = editOrder();
  if (eo) {
    const diff = total - eo.total;
    left = `<div class="co-box due"><span class="k">修改後金額</span><span class="v">${$(total)}</span></div>
      <div class="co-box chg"><span class="k">原本 ${$(eo.total)}（${eo.pay === 'transfer' ? '匯款' : '現金'}）</span><span class="v${diff ? '' : ' ok'}">${diff === 0 ? '金額沒變' : diff > 0 ? '要再收 ' + $(diff) : '要退 ' + $(-diff)}</span></div>
      ${isT ? `<div class="co-box"><span class="k">匯款帳號末五碼（選填）</span><span class="v ref">${c.ref ? esc(c.ref) : '<span class="ph">—————</span>'}</span></div>` : ''}
      <button class="primary-btn" data-action="coPay">儲存修改</button>`;
    if (!isT) right = `<div class="co-hint">修改不會產生新單號，統計和現金對帳會自動改成新的金額。<br><br>差額請直接跟客人多收或退還。</div>`;
    else right = `<div class="co-hint">用鍵盤輸入末五碼</div>${keys}`;
  }
  box.innerHTML = `<div class="scrim${box.innerHTML ? '' : ' anim'}"><div class="sheet co-sheet">
    <div class="co-left">
      <div class="co-head"><span class="co-title">${eo ? '修改 ' + pad3(eo.no) : '結帳'}</span>${seg}<button class="close" data-action="coClose">×</button></div>
      ${left}
    </div>
    <div class="co-right">${right}</div></div></div>`;
}

function itemDetail(l) {
  const p = P[l.pid];
  if (l.flavors) return esc(l.flavors.map(f => flName(f) + (FL[f] && FL[f].plus ? `(+${FL[f].plus})` : '')).join(' ＋ ') + (p.extra ? ' ＋ ' + p.extra : ''));
  if (l.opt) return esc(optName(l.pid, l.opt)) + (l.free ? `（含${p.bulk ? bulkText(p.bulk) : '贈送'} ${l.free} 件）` : '');
  if (p.deal && l.cheap != null) return l.cheap === l.qty ? '加購價' : l.cheap ? `${l.cheap} 杯加購價` : '原價';
  return '';
}
function renderOrderModal() {
  const box = el('orderModal'); const o = S.all.find(x => x.id === S.orderView);
  if (!o) { box.innerHTML = ''; S.orderView = null; return; }
  const isToday = o.date === S.day;
  box.innerHTML = `<div class="scrim${box.innerHTML ? '' : ' anim'}"><div class="sheet order-sheet">
    <div class="co-head"><span class="co-title"><span class="num accent">${pad3(o.no)}</span> 訂單</span><button class="close" data-action="orderClose">×</button></div>
    <div class="note">${isToday ? '今天' : dateLabel(o.date)} ${o.time}${o.customer ? ' · ' + esc(o.customer) : ''}${isDemo(o) ? ' · 示範資料' : ''}${o.phone ? ` · 電話訂單 ${esc(o.pcode || '')}（約 ${esc(o.pickup || '')} 取）` : ''}${o.editedAt ? ` · 修改過（原本 ${$(o.origTotal)}）` : ''}</div>
    <div class="od-items">${o.items.map(l => { const d = itemDetail(l); return `<div class="od-line">
      <div class="info"><span class="lname">${esc(P[l.pid] ? P[l.pid].name : l.pid)} <span class="od-q">×${l.qty}</span></span>${d ? `<span class="detail">${d}</span>` : ''}</div>
      <span class="lprice">${$(l.line)}</span></div>`; }).join('')}</div>
    <div class="od-sum">
      <div class="kv"><span>小計</span><span>${$(o.subtotal)}</span></div>
      ${o.discount ? `<div class="kv"><span>折抵</span><span>−${$(o.discount)}</span></div>` : ''}
      <div class="kv strong"><span>合計</span><span>${$(o.total)}</span></div>
      ${o.pay === 'transfer'
        ? `<div class="kv"><span>收款方式</span><span>匯款${o.ref ? `（末五碼 ${esc(o.ref)}）` : ''}</span></div>`
        : `<div class="kv"><span>現金收款 / 找零</span><span>${$(o.paid)} / ${$(o.change)}</span></div>`}
    </div>
    ${isToday ? '<button class="primary-btn edit-order-btn" data-action="orderEdit">修改這筆訂單</button>' : ''}
    <button class="danger-btn" data-action="orderDelete">刪除這筆訂單</button>
  </div></div>`;
}

function renderToast() {
  const t = S.toast; const box = el('toast'); const key = t ? t.kind + t.no : '';
  if (t && box.dataset.key === key) return;
  box.dataset.key = key;
  if (!t) { box.innerHTML = ''; return; }
  box.innerHTML = t.kind === 'edit'
    ? `<div class="toast"><span class="tno">${pad3(t.n)}</span><span>已修改</span><span>${t.diff === 0 ? '金額沒變' : t.diff > 0 ? `要再收 <b>${$(t.diff)}</b>` : `要退給客人 <b>${$(-t.diff)}</b>`}</span></div>`
    : t.kind === 'pend'
    ? `<div class="toast"><span class="tno">${esc(t.code)}</span><span>${esc(t.name)} 的電話訂單已存</span><span>${esc(t.when)} 取貨</span></div>`
    : t.kind === 'del'
    ? `<div class="toast"><span>已刪除 <b>${pad3(t.no)}</b>（${$(t.order.total)}）</span><button class="undo-btn" data-action="undoDelete">復原</button></div>`
    : `<div class="toast"><span class="tno">${pad3(t.no)}</span><span>${esc(t.name)} 已完成</span>${t.transfer ? '<span>匯款收款</span>' : `<span>找零 <b>${t.change}</b></span>`}</div>`;
}

function render() {
  const {priced, sub, total} = totals();
  renderHeader();
  el('orderScreen').hidden = S.screen !== 'order';
  el('statsScreen').hidden = S.screen !== 'stats';
  el('monthScreen').hidden = S.screen !== 'month';
  el('menuScreen').hidden = S.screen !== 'menu';
  if (S.screen === 'order') renderOrder(priced, sub, total); else if (S.screen === 'stats') renderStats();
  else if (S.screen === 'month') renderMonth(); else renderMenu();
  if (S.screen === 'order') { renderPendingUI(); renderEditUI(); }
  if (S.screen === 'stats') renderCloseUI();
  renderModal(); renderCheckout(total); renderDayModal(); renderOrderModal(); renderPreModal(); renderPendModal(); renderCloseModal(); renderNumPad(); renderToast();
}

// 跨日自動換新的一天（App 長時間開著時）
setInterval(() => {
  if (S.day !== today()) { S.day = today(); S.counted = ''; render(); }
  else renderHeader();
}, 60 * 1000);

// 等 menu-editor.js 也載入後再啟動
document.addEventListener('DOMContentLoaded', init);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
