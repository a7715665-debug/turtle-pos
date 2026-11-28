'use strict';
/* 待製作：結帳後的訂單留著給你抄單／做餐，做完按「完成」 */

const KEY_LAST = 'tpos_last';
S.lastId = load(KEY_LAST) || null;   // 剛結帳的那一單（顯示在右邊，點下一個商品就收起）
S.todoOpen = false;

// 今天還沒完成的單（舊單、隔天的單不算，等於打烊自動清空）
const todoList = () => dayOrders().filter(o => o.todo);
const doneList = () => dayOrders().filter(o => o.todo === false).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
function setLast(id) { S.lastId = id; save(KEY_LAST, id); }
function setTodo(o, v) {
  o.todo = v; if (v === false) o.doneAt = Date.now(); else delete o.doneAt;
  DB.put([o]);
}

// 抄單用的品項：名稱 ×數量，下一行寫口味／選項（不寫價格）
function slipItems(items) {
  return items.map(l => {
    const p = P[l.pid];
    const name = p ? pName(p) : l.pid;
    const d = l.flavors ? l.flavors.map(flName).join(' ＋ ') + (p && p.extra ? ' ＋ ' + p.extra : '')
      : l.opt ? optName(l.pid, l.opt) : '';
    return `<div class="sl-item"><span class="sl-name">${esc(name)}</span><span class="sl-q">×${l.qty}</span>${d ? `<span class="sl-d">${esc(d)}</span>` : ''}</div>`;
  }).join('');
}
const slipMeta = o => [o.customer ? `<b>${esc(o.customer)}</b>` : '', o.time,
  o.phone ? `電話單 ${esc(o.pcode || '')}` : '', o.pay === 'transfer' ? '匯款' : ''].filter(Boolean).join(' · ');

// A：購物車空的時候，顯示剛結帳的那一單
function lastSlipHtml() {
  const o = S.lastId && S.all.find(x => x.id === S.lastId);
  if (!o || o.date !== S.day) return '';
  return `<div class="last-slip">
    <div class="ls-head"><span class="ls-tag">剛結帳</span><span class="ls-no num">${pad3(o.no)}</span></div>
    <div class="ls-meta">${slipMeta(o)}</div>
    <div class="ls-items">${slipItems(o.items)}</div>
    <div class="ls-foot">
      <span class="note">點左邊商品就會開始下一單</span>
      ${o.todo ? `<button class="chip" data-action="todoDone" data-id="${esc(o.id)}">寫好了 ✓</button>` : '<span class="ls-done">已完成</span>'}
    </div>
  </div>`;
}

Object.assign(actions, {
  todoOpen: () => { S.todoOpen = true; },
  todoClose: () => { S.todoOpen = false; },
  todoDone: d => {
    const o = S.all.find(x => x.id === d.id); if (!o) return;
    setTodo(o, false);
    if (S.lastId === o.id) setLast(null);
  },
  todoBack: d => { const o = S.all.find(x => x.id === d.id); if (o) setTodo(o, true); },
  todoAll: () => {
    const list = todoList(); if (!list.length) return;
    if (!confirm(`把 ${list.length} 張待製作的單全部標成完成？`)) return;
    list.forEach(o => setTodo(o, false)); setLast(null);
  },
});

function renderTodoUI() {
  const n = todoList().length; const btn = el('todoBtn');
  btn.hidden = !n;
  btn.innerHTML = `待製作 <b>${n}</b>`;
}

function renderTodoModal() {
  const box = el('todoModal');
  if (!S.todoOpen) { box.innerHTML = ''; return; }
  const list = todoList(); const done = doneList().slice(0, 3);
  box.innerHTML = `<div class="scrim${box.innerHTML ? '' : ' anim'}"><div class="sheet todo-sheet">
    <div class="co-head"><span class="co-title">待製作（${list.length}）</span>
      ${list.length > 1 ? '<button class="chip" data-action="todoAll">全部完成</button>' : ''}
      <button class="close" data-action="todoClose">×</button></div>
    <div class="todo-list">${list.length ? list.map(o => `<div class="todo-card">
        <div class="tc-head"><span class="tc-no num">${pad3(o.no)}</span><span class="tc-meta">${slipMeta(o)}</span>
          <button class="pend-pay" data-action="todoDone" data-id="${esc(o.id)}">完成</button></div>
        <div class="tc-items">${slipItems(o.items)}</div>
      </div>`).join('') : '<div class="empty"><b>都做完了</b><span>新結帳的單會出現在這裡</span></div>'}
      ${done.length ? `<div class="todo-done-title">剛完成（按錯可以退回）</div>${done.map(o => `<div class="todo-done">
        <span class="num">${pad3(o.no)}</span><span class="tc-meta">${slipMeta(o)}</span>
        <button class="chip" data-action="todoBack" data-id="${esc(o.id)}">退回待製作</button></div>`).join('')}` : ''}
    </div>
  </div></div>`;
}

el('todoModal').addEventListener('click', e => { if (e.target.classList.contains('scrim')) { S.todoOpen = false; render(); } });
