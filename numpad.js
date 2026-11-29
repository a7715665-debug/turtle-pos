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
});

function renderNumPad() {
  const p = S.numPad; const box = el('numPad');
  if (!p || S.screen !== 'order') { box.innerHTML = ''; return; }
  const keys = ['1','2','3','4','5','6','7','8','9','C','0','⌫'].map(k =>
    `<button data-action="npKey" data-k="${k}"${k === 'C' ? ' class="np-c"' : ''}>${k === 'C' ? '清除' : k}</button>`).join('');
  box.innerHTML = `<div class="np-wrap${box.innerHTML ? '' : ' anim'}"><div class="np-sheet">
    <div class="np-head"><span class="np-title">新的一單・號碼牌</span><button class="close" data-action="npClose">×</button></div>
    <div class="np-show num${p.v ? '' : ' empty'}">${p.v || '輸入號碼'}</div>
    <div class="np-keys">${keys}</div>
    <div class="np-foot"><button class="np-skip" data-action="npSkip">不用號碼</button>
      <button class="primary-btn np-ok" data-action="npOk">開始點餐</button></div>
  </div></div>`;
}
