'use strict';
/* 剛結帳的單（抄單用）＋ 關帳 */

// ───── 剛結帳的單：顯示在右邊，點下一個商品就收起 ─────
const KEY_LAST = 'tpos_last';
S.lastId = load(KEY_LAST) || null;
function setLast(id) { S.lastId = id; save(KEY_LAST, id); }

// 口味是主角：大字色塊；商品名稱、數量放旁邊
function slipItems(items) {
  // 照菜單順序排：海龜燒在上、海龜的家在下，其他品項接在後面
  const rank = pid => { const i = PRODUCTS.findIndex(p => p.id === pid); return i < 0 ? 999 : i; };
  items = items.map((l, i) => ({l, i})).sort((a, b) => rank(a.l.pid) - rank(b.l.pid) || a.i - b.i).map(x => x.l);
  return items.map(l => {
    const p = P[l.pid];
    const name = p ? pName(p) : l.pid;
    // 同口味合併成「口味 ×2」
    const fl = [];
    (l.flavors ? l.flavors.map(flName) : l.opt ? [optName(l.pid, l.opt)] : []).forEach(n => {
      const hit = fl.find(x => x.n === n); if (hit) hit.c++; else fl.push({n, c: 1});
    });
    return `<div class="sl-item${fl.length ? '' : ' plain'}">
      <div class="sl-top"><span class="sl-name">${esc(name)}</span><span class="sl-q">×${l.qty}</span></div>
      ${fl.length ? `<div class="sl-fl">${fl.map(f => `<span class="fl-pill">${esc(f.n)}${f.c > 1 ? `<span class="fl-x">×${f.c}</span>` : ''}</span>`).join(l.flavors ? '<span class="fl-plus">＋</span>' : '')}</div>` : ''}
    </div>`;
  }).join('');
}

function lastSlipHtml() {
  const o = S.lastId && S.all.find(x => x.id === S.lastId);
  if (!o || o.date !== S.day) return '';
  const isNum = isNumTag(o.customer);
  const meta = [o.customer && !isNum ? `<b>${esc(o.customer)}</b>` : '', o.time, o.phone ? `電話單 ${esc(o.pcode || '')}` : '', o.pay === 'transfer' ? '匯款' : ''].filter(Boolean).join(' · ');
  return `<div class="last-slip">
    <div class="ls-head">${isNum ? `<span class="ls-num">號碼牌<b class="num">${esc(o.customer)}</b></span>` : ''}<span class="ls-no num">${pad3(o.no)}</span><span class="ls-meta">${meta}</span></div>
    <div class="ls-items">${slipItems(o.items)}</div>
    <div class="pay-row slip-row"><button class="primary-btn next-btn" data-action="nextOrder">下一單</button>
      <button class="phone-btn" data-action="slipPhone"><span>電話訂單</span><small>點好商品再存單</small></button></div>
    ${S.pending.length ? `<button class="link-btn slip-pend" data-action="pendOpen">查看電話待取（${S.pending.length}）</button>` : ''}
    <div class="note">直接點左邊商品也會開始下一單</div>
  </div>`;
}

actions.nextOrder = () => setLast(null);
// 剛結帳畫面直接開電話訂單：收起這張單、不問號碼牌，點好商品後按下方「電話訂單」存起來
actions.slipPhone = () => { setLast(null); S.numDone = true; S.phoneStart = true; };

// ───── 關帳 ─────
const KEY_CLOSE = 'tpos_closings';
S.closings = load(KEY_CLOSE) || {};
S.closeOpen = false;

function closeSummary() {
  const o = dayOrders(); const a = agg(o);
  const expect = S.float + a.cash; const counted = parseInt(S.counted, 10) + S.float;
  return {n: a.n, rev: a.rev, cash: a.cash, transfer: a.transfer, nT: a.nT, disc: a.disc, float: S.float, expect,
    counted: isNaN(counted) ? null : counted, diff: isNaN(counted) ? null : counted - expect};
}
const fmtDiff = d => d === null ? '沒有輸入' : d === 0 ? '帳目相符' : (d > 0 ? '多 ' : '短少 ') + $(Math.abs(d));

Object.assign(actions, {
  closeOpen: () => { if (!dayOrders().length && !confirm('今天還沒有訂單，還是要關帳嗎？')) return; S.closeOpen = true; },
  closeCancel: () => { S.closeOpen = false; },
  closeDo: () => {
    const now = new Date();
    S.closings[S.day] = {...closeSummary(), ts: now.getTime(), time: hhmm(now)};
    save(KEY_CLOSE, S.closings); S.closeOpen = false;
    exportBackup();   // 直接跳出儲存（在 iPad 選「儲存到檔案」）
  },
});

function renderCloseUI() {
  const c = S.closings[S.day]; const info = el('closeInfo');
  if (!c) { info.innerHTML = ''; el('closeBtn').textContent = '關帳（儲存今日資料）'; return; }
  const after = dayOrders().filter(o => (o.ts || 0) > c.ts).length;
  info.innerHTML = `今天 ${c.time} 已關帳：${c.n} 筆、${$(c.rev)}，現金${fmtDiff(c.diff)}${after ? `<br><b>關帳後又有 ${after} 筆新訂單</b>，要再關帳一次才會存到` : ''}`;
  el('closeBtn').textContent = after ? '重新關帳（儲存今日資料）' : '再存一次';
}

function renderCloseModal() {
  const box = el('closeModal');
  if (!S.closeOpen) { box.innerHTML = ''; return; }
  const s = closeSummary();
  box.innerHTML = `<div class="scrim${box.innerHTML ? '' : ' anim'}"><div class="sheet close-sheet">
    <div class="co-head"><span class="co-title">今日關帳</span><button class="close" data-action="closeCancel">×</button></div>
    <div class="close-big"><span>營業額</span><span class="num">${$(s.rev)}</span></div>
    <div class="od-sum">
      <div class="kv"><span>訂單數</span><span>${s.n} 筆</span></div>
      <div class="kv"><span>現金收入</span><span>${$(s.cash)}</span></div>
      <div class="kv"><span>匯款收入</span><span>${$(s.transfer)}${s.nT ? `（${s.nT} 筆）` : ''}</span></div>
      <div class="kv strong"><span>實點現金（已扣零用金 ${$(s.float)}）</span><span>${s.counted === null ? '—' : $(s.counted - s.float)}</span></div>
      <div class="kv"><span>差額</span><span class="${s.diff === null ? '' : s.diff === 0 ? 'ok-text' : 'bad-text'}">${fmtDiff(s.diff)}</span></div>
    </div>
    ${s.counted === null ? '<div class="note warn">還沒輸入「實點現金」，建議先點完錢櫃再關帳（也可以直接關）。</div>' : ''}
    <div class="note">按下後會跳出儲存畫面，請選「<b>儲存到檔案</b>」。所有訂單和今天的關帳紀錄都會存成一個備份檔。</div>
    <button class="primary-btn" data-action="closeDo">關帳並儲存</button>
  </div></div>`;
}

el('closeModal').addEventListener('click', e => { if (e.target.classList.contains('scrim')) { S.closeOpen = false; render(); } });
