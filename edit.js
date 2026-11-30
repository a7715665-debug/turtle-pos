'use strict';
/* 修改已結帳的訂單：把訂單放回購物車改，改完再按結帳存回原本那一張 */

S.editId = (load(KEY_CART) || {}).editId || null;
const editOrder = () => S.editId && S.all.find(o => o.id === S.editId);
if (S.editId && !editOrder()) S.editId = null;

// 存回時去掉計價欄位，只留點單內容
const bareLine = ({line, cheap, free, key, ...l}) => ({...l, key: Date.now() + Math.random()});

Object.assign(actions, {
  orderEdit: () => {
    const o = S.all.find(x => x.id === S.orderView); if (!o) return;
    if (S.cart.length && S.editId !== o.id && !confirm('購物車裡還有沒結帳的商品，要先清掉嗎？\n（清掉後才能修改這張訂單）')) return;
    S.cart = o.items.map(bareLine); S.customer = o.customer || ''; S.discount = o.discount || 0; S.discOpen = !!o.discount;
    S.editId = o.id; S.pendingId = null; S.orderView = null; S.dayView = null; S.screen = 'order'; setLast(null);
  },
  editCancel: () => {
    if (!confirm('放棄這次的修改？原本的訂單不會變。')) return;
    S.cart = []; S.customer = ''; S.numDone = false; S.phoneStart = false; S.discount = 0; S.discOpen = false; S.editId = null;
  },
});

// 結帳時呼叫：把修改存回原訂單（不產生新單號）
function saveEdit({priced, sub, total, isT, t, change, c}) {
  const o = editOrder(); if (!o) { S.editId = null; return null; }
  const before = o.total;
  Object.assign(o, {customer: S.customer, items: priced, subtotal: sub, discount: S.discount, total, paid: t, change,
    pay: isT ? 'transfer' : 'cash', editedAt: Date.now(), ...(o.origTotal == null ? {origTotal: before} : {})});
  if (isT && c.ref) o.ref = c.ref; else if (!isT) delete o.ref;
  DB.put([o]);
  S.editId = null;
  return {o, diff: total - before};
}

function renderEditUI() {
  const o = editOrder(); const info = el('editInfo');
  info.hidden = !o;
  if (o) info.innerHTML = `<span>正在修改已結帳的 <b>${pad3(o.no)}</b>（原本 ${$(o.total)}）</span><button class="link-btn" data-action="editCancel">放棄修改</button>`;
  el('payBtn').textContent = o ? '儲存修改' : '結帳';
  el('phoneBtn').hidden = !!o;
  document.querySelector('.pay-row').classList.toggle('single', !!o);
  if (o) el('orderNo').textContent = pad3(o.no);
}
