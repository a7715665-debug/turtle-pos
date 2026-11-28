'use strict';
/* 菜單設定：在 iPad 上新增／修改商品、價格、口味與加價。
   改動會立刻存到這台 iPad，點單畫面馬上生效。
   正在打字的欄位不會被重繪（避免鍵盤收起），只更新左邊清單。 */

const TONES = [['accent', '橘'], ['sea', '藍'], ['berry', '粉'], ['sage', '綠']];
const TYPES = [['simple', '一般商品'], ['turtle', '選兩種海龜口味'], ['options', '選口味（可混搭）']];
const uid = pre => pre + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const rawP = id => MENU.products.find(p => p.id === id);
const rawF = id => MENU.flavors.find(f => f.id === id);
const num = v => { const n = parseInt(String(v).replace(/\D/g, ''), 10); return isNaN(n) ? null : n; };
const soldCount = pid => S.all.reduce((s, o) => s + o.items.filter(l => l.pid === pid).reduce((a, l) => a + l.qty, 0), 0);

function syncGroups() { MENU.groups = [...GROUPS]; }
function touch() { saveMenu(); S.menuRev++; }

// ───── 動作 ─────
Object.assign(actions, {
  menuTab: d => { S.menuTab = d.v; S.menuSel = null; S.menuRev++; },
  menuSelect: d => { S.menuSel = d.id; S.menuRev++; },
  menuAdd: () => {
    if (S.menuTab === 'flavors') {
      const f = {id: uid('f'), name: '新口味', plus: 0};
      MENU.flavors.push(f); S.menuSel = f.id;
    } else {
      const cur = S.menuSel && rawP(S.menuSel);
      const p = {id: uid('p'), type: 'simple', name: '新商品', sub: '', price: 0, group: cur ? cur.group : (GROUPS[0] || '其他'), tone: cur ? cur.tone : 'accent'};
      const idx = cur ? MENU.products.indexOf(cur) + 1 : MENU.products.length;
      MENU.products.splice(idx, 0, p); S.menuSel = p.id;
    }
    S.menuFocus = 'name'; touch();
  },
  menuMove: d => {
    const dir = +d.dir;
    if (S.menuTab === 'flavors') {
      const list = MENU.flavors.filter(live); const i = list.findIndex(f => f.id === d.id); const j = i + dir;
      if (j < 0 || j >= list.length) return;
      const a = MENU.flavors.indexOf(list[i]), b = MENU.flavors.indexOf(list[j]);
      [MENU.flavors[a], MENU.flavors[b]] = [MENU.flavors[b], MENU.flavors[a]];
    } else {
      const p = rawP(d.id); const list = MENU.products.filter(x => live(x) && x.group === p.group);
      const i = list.indexOf(p); const j = i + dir; if (j < 0 || j >= list.length) return;
      const a = MENU.products.indexOf(list[i]), b = MENU.products.indexOf(list[j]);
      [MENU.products[a], MENU.products[b]] = [MENU.products[b], MENU.products[a]];
    }
    touch();
  },
  menuGroupMove: d => {
    syncGroups(); const i = MENU.groups.indexOf(d.g); const j = i + (+d.dir);
    if (i < 0 || j < 0 || j >= MENU.groups.length) return;
    [MENU.groups[i], MENU.groups[j]] = [MENU.groups[j], MENU.groups[i]]; touch();
  },
  menuGroup: d => { rawP(S.menuSel).group = d.g; touch(); },
  menuGroupNew: () => {
    const g = (prompt('新分類的名稱（例如：季節限定）') || '').trim(); if (!g) return;
    syncGroups(); if (!MENU.groups.includes(g)) MENU.groups.push(g);
    rawP(S.menuSel).group = g; touch();
  },
  menuTone: d => { rawP(S.menuSel).tone = d.v; touch(); },
  menuType: d => {
    const p = rawP(S.menuSel); if (p.type === d.v) return;
    if (soldCount(p.id) && !confirm('這個商品已經有賣出紀錄，改類型可能讓舊訂單的口味顯示不完整。\n確定要改嗎？')) return;
    p.type = d.v; if (d.v === 'options' && !p.opts) p.opts = []; touch();
  },
  menuHide: () => {
    const x = S.menuTab === 'flavors' ? rawF(S.menuSel) : rawP(S.menuSel); x.hidden = !x.hidden; touch();
  },
  menuDelete: () => {
    const isF = S.menuTab === 'flavors'; const x = isF ? rawF(S.menuSel) : rawP(S.menuSel);
    if (!confirm(`刪除「${x.name || '未命名'}」？\n已經賣出的訂單和統計不受影響。\n只是暫時不賣的話，可以改用「停售」。`)) return;
    x.deleted = true; S.menuSel = null; touch();
  },
  menuFlag: d => { const f = rawF(S.menuSel); f[d.f] = !f[d.f]; if (d.f === 'hot' && f.hot) f.limited = false; if (d.f === 'limited' && f.limited) f.hot = false; touch(); },
  menuOptAdd: () => {
    const p = rawP(S.menuSel); p.opts = p.opts || []; const o = {id: uid('o'), name: ''};
    p.opts.push(o); S.menuFocus = 'opt:' + o.id; touch();
  },
  menuOptHide: d => { const o = rawP(S.menuSel).opts.find(o => o.id === d.id); o.hidden = !o.hidden; touch(); },
  menuOptDel: d => {
    const o = rawP(S.menuSel).opts.find(o => o.id === d.id);
    if (o.name && !confirm(`刪除口味「${o.name}」？`)) return;
    o.deleted = true; touch();
  },
  menuReset: () => {
    if (!confirm('把菜單恢復成 App 原本的預設內容？\n你新增或修改過的商品、價格、口味都會回到預設。\n（訂單資料不受影響）')) return;
    applyMenu(clone(DEFAULT_MENU)); saveMenu(); S.menuSel = null; S.menuRev++;
  },
});

// 打字時即時存檔，只更新清單（表單不重繪，鍵盤不會收起）
el('menuForm').addEventListener('input', e => {
  const t = e.target; const isF = S.menuTab === 'flavors';
  const x = isF ? rawF(S.menuSel) : rawP(S.menuSel); if (!x) return;
  const f = t.dataset.f;
  if (t.dataset.opt) { const o = x.opts.find(o => o.id === t.dataset.opt); if (o) o.name = t.value.trim(); }
  else if (f === 'price' || f === 'plus') { t.value = t.value.replace(/\D/g, ''); x[f] = num(t.value) || 0; }
  else if (f === 'deal') { t.value = t.value.replace(/\D/g, ''); const v = num(t.value); if (v) x.deal = v; else delete x.deal; }
  else if (f === 'bulkBuy' || f === 'bulkFree') {
    t.value = t.value.replace(/\D/g, '');
    const buy = num(el('mfBulkBuy').value), free = num(el('mfBulkFree').value);
    if (buy && free) x.bulk = {buy, free}; else delete x.bulk;
  }
  else if (f) x[f] = f === 'name' ? t.value.trim() : t.value;
  saveMenu(); renderMenuList(); renderMenuHint();
});

// ───── 畫面 ─────
function renderMenu() {
  el('menuSeg').innerHTML = [['products', '商品'], ['flavors', '海龜燒口味']].map(([v, n]) =>
    `<button class="${S.menuTab === v ? 'on' : ''}" data-action="menuTab" data-v="${v}">${n}</button>`).join('');
  el('menuAddBtn').textContent = S.menuTab === 'flavors' ? '＋ 新增海龜燒口味' : '＋ 新增商品';
  renderMenuList();
  const key = S.menuTab + '|' + S.menuSel + '|' + S.menuRev;
  if (el('menuForm').dataset.key !== key) { el('menuForm').dataset.key = key; renderMenuForm(); }
  if (S.menuFocus) {
    const target = S.menuFocus.startsWith('opt:') ? el('menuForm').querySelector(`[data-opt="${S.menuFocus.slice(4)}"]`) : el('mfName');
    S.menuFocus = null; if (target) { target.focus(); target.select(); }
  }
}

const moveBtns = (attrs) => `<span class="mv"><button data-dir="-1" ${attrs}>↑</button><button data-dir="1" ${attrs}>↓</button></span>`;
function renderMenuList() {
  const box = el('menuList'); const top = box.scrollTop;
  if (S.menuTab === 'flavors') {
    box.innerHTML = MENU.flavors.filter(live).map(f => `<div class="ml-row${f.id === S.menuSel ? ' sel' : ''}${f.hidden ? ' off' : ''}" data-action="menuSelect" data-id="${f.id}">
      <span class="ml-name">${esc(pName(f))}${f.hidden ? '<span class="ml-tag">停售</span>' : ''}${f.hot ? '<span class="ml-tag hot">人氣</span>' : ''}${f.limited ? '<span class="ml-tag lim">限量</span>' : ''}</span>
      <span class="ml-price">${f.plus ? '+' + $(f.plus) : '不加價'}</span>${moveBtns(`data-action="menuMove" data-id="${f.id}"`)}</div>`).join('');
  } else {
    const groups = GROUPS.filter(g => PRODUCTS.some(p => live(p) && p.group === g));
    box.innerHTML = groups.map((g, gi) => `<div class="ml-group"><span>${esc(g)}</span>${groups.length > 1 ? `<span class="mv"><button data-action="menuGroupMove" data-g="${esc(g)}" data-dir="-1"${gi ? '' : ' disabled'}>↑</button><button data-action="menuGroupMove" data-g="${esc(g)}" data-dir="1"${gi < groups.length - 1 ? '' : ' disabled'}>↓</button></span>` : ''}</div>` +
      PRODUCTS.filter(p => live(p) && p.group === g).map(p => `<div class="ml-row${p.id === S.menuSel ? ' sel' : ''}${p.hidden ? ' off' : ''}" data-action="menuSelect" data-id="${p.id}">
        <span class="ml-dot tone-${p.tone}"></span>
        <span class="ml-name">${esc(pName(p))}${p.hidden ? '<span class="ml-tag">停售</span>' : ''}</span>
        <span class="ml-price">${$(p.price || 0)}</span>${moveBtns(`data-action="menuMove" data-id="${p.id}"`)}</div>`).join('')).join('');
  }
  box.scrollTop = top;
}

// 表單底下的即時說明（價格、加購價等改了就跟著變）
function renderMenuHint() {
  const h = el('mfHint'); if (!h) return;
  if (S.menuTab === 'flavors') { const f = FL[S.menuSel]; h.textContent = f ? `選這個口味時，每份海龜燒${f.plus ? `加 ${$(f.plus)}` : '不加價'}` : ''; return; }
  const p = P[S.menuSel]; if (!p) return;
  h.textContent = p.type === 'turtle' ? `每份 ${$(p.price)}，客人要選 2 種海龜燒口味（加價口味另計）`
    : p.type === 'options' ? `每件 ${$(p.price)}，客人可以混搭口味${p.bulk ? `；${bulkText(p.bulk)}（每 ${p.bulk.buy + p.bulk.free} 件有 ${p.bulk.free} 件免費）` : ''}`
    : p.deal ? `原價 ${$(p.price)}；同一張訂單有海龜燒時，每份海龜燒可讓 1 件用加購價 ${$(p.deal)}` : `每件 ${$(p.price)}`;
}

const field = (label, inner, note) => `<label class="mf-field"><span class="mf-label">${label}</span>${inner}${note ? `<span class="mf-note">${note}</span>` : ''}</label>`;
const textIn = (f, v, ph, id) => `<input class="pill-input" ${id ? `id="${id}"` : ''} data-f="${f}" value="${esc(v ?? '')}" placeholder="${esc(ph || '')}" autocomplete="off">`;
const numIn = (f, v, ph, id) => `<input class="pill-input mf-num" ${id ? `id="${id}"` : ''} data-f="${f}" value="${v ?? ''}" placeholder="${ph || ''}" inputmode="numeric" pattern="[0-9]*" autocomplete="off">`;

function renderMenuForm() {
  const box = el('menuForm');
  if (S.menuTab === 'flavors') {
    const f = rawF(S.menuSel);
    if (!f || f.deleted) { box.innerHTML = `<div class="mf-empty"><b>海龜燒口味</b><span>點左邊的口味來修改名稱和加價，或新增口味。<br>這裡的口味會用在所有「選兩種海龜口味」的商品。</span></div>`; return; }
    box.innerHTML = `<div class="mf-head"><span class="mf-title">海龜燒口味</span></div>
      ${field('名稱', textIn('name', f.name, '例如：芋頭奶酥', 'mfName'))}
      ${field('加價', `<span class="mf-money">+$${numIn('plus', f.plus || '', '0')}</span>`, '選這個口味時每份多收的錢，不加價就填 0 或留空')}
      <div class="mf-field"><span class="mf-label">標籤</span><div class="mf-chips">
        <button class="chip${f.hot ? ' on' : ''}" data-action="menuFlag" data-f="hot">人氣</button>
        <button class="chip${f.limited ? ' on' : ''}" data-action="menuFlag" data-f="limited">限量</button></div></div>
      <div id="mfHint" class="mf-hint"></div>
      <div class="mf-actions"><button class="ghost-btn subtle" data-action="menuHide">${f.hidden ? '恢復販售' : '停售（暫時不顯示）'}</button><button class="danger-btn" data-action="menuDelete">刪除這個口味</button></div>`;
    renderMenuHint(); return;
  }
  const p = rawP(S.menuSel);
  if (!p || p.deleted) {
    box.innerHTML = `<div class="mf-empty"><b>菜單設定</b><span>點左邊的商品來修改名稱、價格、口味，或按「新增商品」。<br>改動會立刻存到這台 iPad，點單畫面馬上生效。</span>
      <button class="link-btn" data-action="menuReset">恢復成預設菜單</button></div>`;
    return;
  }
  const groups = [...new Set([...GROUPS.filter(g => PRODUCTS.some(x => live(x) && x.group === g)), p.group])];
  let typeFields = '';
  if (p.type === 'simple') {
    typeFields = field('加購價（選填）', `<span class="mf-money">$${numIn('deal', p.deal || '', '不需要就留空')}</span>`, '同一張訂單有海龜燒時，每份海龜燒可以讓 1 件用這個價格（例如飲品加購）');
  } else if (p.type === 'turtle') {
    typeFields = field('附贈品項（選填）', textIn('extra', p.extra, '例如：小琉球×3'), '會顯示在訂單明細，例如「可可奶酥 ＋ 金沙奶皇 ＋ 小琉球×3」') +
      field('選口味畫面的說明（選填）', textIn('note', p.note, '2隻海龜選兩種口味，可選同口味')) +
      `<div class="mf-note">口味清單和加價在上方「海龜燒口味」分頁設定，所有海龜燒商品共用。</div>`;
  } else {
    const opts = (p.opts || []).filter(live);
    typeFields = `<div class="mf-field"><span class="mf-label">口味</span><div class="opt-list">${opts.map(o => `<div class="opt-row${o.hidden ? ' off' : ''}">
        <input class="pill-input" data-opt="${o.id}" value="${esc(o.name)}" placeholder="口味名稱" autocomplete="off">
        <button class="chip${o.hidden ? ' on' : ''}" data-action="menuOptHide" data-id="${o.id}">${o.hidden ? '已停售' : '停售'}</button>
        <button class="opt-x" data-action="menuOptDel" data-id="${o.id}" aria-label="刪除">×</button></div>`).join('') || '<span class="mf-note">還沒有口味</span>'}
      </div><button class="ghost-btn subtle mf-add" data-action="menuOptAdd">＋ 新增口味</button></div>
      ${field('買幾送幾（選填）', `<span class="mf-money">買 ${numIn('bulkBuy', p.bulk ? p.bulk.buy : '', '10', 'mfBulkBuy')} 送 ${numIn('bulkFree', p.bulk ? p.bulk.free : '', '1', 'mfBulkFree')}</span>`, '同一張訂單裡，每買滿這個數量就送幾件（不分口味）。不需要就留空')}
      ${field('選口味畫面的說明（選填）', textIn('note', p.note, '例如：單支 $80，可以一次混搭不同口味'))}`;
  }
  box.innerHTML = `<div class="mf-head"><span class="mf-title">${soldCount(p.id) ? '修改商品' : '商品'}</span>${p.hidden ? '<span class="ml-tag">停售中</span>' : ''}</div>
    <div class="mf-grid">
      ${field('名稱', textIn('name', p.name, '例如：芒果冰沙', 'mfName'))}
      ${field('價格', `<span class="mf-money">$${numIn('price', p.price, '0')}</span>`)}
    </div>
    ${field('卡片上的小字（選填）', textIn('sub', p.sub, '例如：大杯・少冰'))}
    <div class="mf-field"><span class="mf-label">分類</span><div class="mf-chips">${groups.map(g => `<button class="chip${p.group === g ? ' on' : ''}" data-action="menuGroup" data-g="${esc(g)}">${esc(g)}</button>`).join('')}<button class="chip" data-action="menuGroupNew">＋ 新分類</button></div></div>
    <div class="mf-field"><span class="mf-label">卡片顏色</span><div class="mf-chips">${TONES.map(([v, n]) => `<button class="tone-chip tone-${v}${p.tone === v ? ' on' : ''}" data-action="menuTone" data-v="${v}">${n}</button>`).join('')}</div></div>
    <div class="mf-field"><span class="mf-label">點這個商品時</span><div class="seg mf-seg">${TYPES.map(([v, n]) => `<button class="${p.type === v ? 'on' : ''}" data-action="menuType" data-v="${v}">${n}</button>`).join('')}</div></div>
    ${typeFields}
    <div id="mfHint" class="mf-hint"></div>
    <div class="mf-actions"><button class="ghost-btn subtle" data-action="menuHide">${p.hidden ? '恢復販售' : '停售（暫時不顯示）'}</button><button class="danger-btn" data-action="menuDelete">刪除這個商品</button></div>`;
  renderMenuHint();
}
