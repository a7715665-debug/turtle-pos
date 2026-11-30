'use strict';
/* 開新單先輸入號碼牌：鍵盤蓋在左半邊，右邊「剛結帳」的單照樣看得到 */
S.numPad = null;                       // {v: '輸入中的號碼', then: 要接著打開的商品 id}
S.numDone = !!(S.cart.length || S.customer);
const needNumber = () => !S.cart.length && !S.customer && !S.pendingId && !S.editId && !S.numDone;

function npStart(v) {
  const then = S.numPad && S.numPad.then;
  S.numPad = null; S.numDone = true; S.customer = v; setLast(null);
  if (then) openProduct(then);
}
const _product = actions.product;
Object.assign(actions, {
  product: d => { if (needNumber()) { S.numPad = {v: '', then: d.id}; return; } _product(d); },
  nextOrder: () => { if (needNumber()) S.numPad = {v: '', then: null}; else setLast(null); },
  npKey: d => {
    const p = S.numPad; if (!p) return;
    if (d.k === '⌫') p.v = p.v.slice(0, -1);
    else if (d.k === 'C') p.v = '';
    else if (p.v.length < 4) p.v = (p.v + d.k).replace(/^0+(?=\d)/, '');
  },
  npOk: () => npStart(S.numPad ? S.numPad.v : ''),
  npSkip: () => npStart(''),
  npClose: () => { S.numPad = null; },
  npQuick: d => { if (S.numPad) npStart(d.v); },
  npKeypad: () => { if (S.numPad) S.numPad.keypad = true; },
});

function renderNumPad() {
  const p = S.numPad; const box = el('numPad');
  if (!p || S.screen !== 'order') { box.innerHTML = ''; return; }
  const keys = ['1','2','3','4','5','6','7','8','9','C','0','⌫'].map(k =>
    `<button data-action="npKey" data-k="${k}"${k === 'C' ? ' class="np-c"' : ''}>${k === 'C' ? '清除' : k}</button>`).join('');
  const quick = ['6', '9', '10', '11', '12', '13'];
  const body = p.keypad ? `
    <div class="np-show num${p.v ? '' : ' empty'}">${p.v || '輸入號碼'}</div>
    <div class="np-keys">${keys}</div>
    <div class="np-foot"><button class="np-skip" data-action="npSkip">不用號碼</button>
      <button class="primary-btn np-ok" data-action="npOk">開始點餐</button></div>` : `
    <div class="np-quick">${quick.map(n => `<button class="num" data-action="npQuick" data-v="${n}">${n}</button>`).join('')}</div>
    <div class="np-foot"><button class="np-skip" data-action="npSkip">不用號碼</button>
      <button class="np-other" data-action="npKeypad">輸入其他號碼</button></div>`;
  box.innerHTML = `<div class="np-wrap${box.innerHTML ? '' : ' anim'}"><div class="np-sheet">
    <div class="np-head"><span class="np-title">新號碼單</span><button class="close" data-action="npClose">×</button></div>
    ${body}
  </div></div>`;
}

// 號碼牌：純數字就用大號字顯示在訂單上，點一下可以改
const isNumTag = v => /^\d{1,4}$/.test(v || '');
actions.npEdit = () => { S.numPad = {v: S.customer || '', then: null}; };
const _renderNumPad = renderNumPad;
renderNumPad = function () {
  _renderNumPad();
  const b = el('numBadge'); const on = isNumTag(S.customer);
  b.hidden = !on; el('customer').hidden = on;
  if (on) b.innerHTML = `<span class="nb-label">號碼牌</span><span class="nb-v num">${esc(S.customer)}</span><span class="nb-edit">點一下修改</span>`;
};

// 商品名稱：盡量大，但一定維持一行（太長就自動縮小）
function fitProdNames() {
  document.querySelectorAll('.prod .name').forEach(n => {
    n.style.fontSize = '';
    let s = parseFloat(getComputedStyle(n).fontSize);
    while (n.scrollWidth > n.clientWidth && s > 20) { s -= 2; n.style.fontSize = s + 'px'; }
  });
}
const _renderNumPad2 = renderNumPad;
renderNumPad = function () { _renderNumPad2(); if (S.screen === 'order') fitProdNames(); };
window.addEventListener('resize', () => { if (S.screen === 'order') fitProdNames(); });
