// One table for the places that hold many things (Cast › Pokémon, Things › Moves, Things › Items), spec 5.2:
// sort by a column, filter from the context pill, tick rows, type a number into its cell (Enter keeps, Tab goes to
// the next cell, Esc leaves) and change many rows at once (Change…: = + − × with a before → after preview).
// Every kept edit is one History step, and a change of many rows is one step too, so one Undo takes it all back.
// The other view of a place, "Card", is today's screen: one thing at a time.
'use strict';

const DataTable = (() => {
  const txt = s => document.createTextNode(s == null ? '' : String(s));   // game text and numbers: never looked up in the dictionary
  const ic = k => Frame.icon(k);
  const SORT = { up: '<svg class="i" viewBox="0 0 16 16"><path d="M8 13V3M4 7l4-4 4 4"/></svg>', dn: '<svg class="i" viewBox="0 0 16 16"><path d="M8 3v10M4 9l4 4 4-4"/></svg>' };
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ltr = s => '⁦' + s + '⁩';            // numbers and signs inside a label keep their order in Hebrew ("+5", "45 → 90")

  // ---------- the view of each place: 'table' or 'card' ----------
  // Only the switch on the context pill changes (and keeps) the view of a place. Opening one thing from elsewhere
  // (a name in a row, Search, a chip, "TMs, HMs & tutors") shows its card for this visit only: leaving the place
  // forgets it, so Moves still opens as a table next time.
  const VKEY = 'ember-views', DEFAULT_VIEW = { moves: 'table' };
  let views = null;
  const visit = {};
  const keepViews = () => !/[?&](testsuite|docshot|selftest)=/.test(location.search);   // tests and guide pictures start from the defaults
  function view(place) {
    if (!views) { views = {}; if (keepViews()) try { views = JSON.parse(localStorage.getItem(VKEY) || '{}') || {}; } catch (e) { views = {}; } }
    return visit[place] || views[place] || DEFAULT_VIEW[place] || 'card';
  }
  function setView(place, v) {
    view(place); views[place] = v; delete visit[place];
    if (keepViews()) try { localStorage.setItem(VKEY, JSON.stringify(views)); } catch (e) { /* private mode */ }
  }
  const peek = (place, v) => { visit[place] = v; };
  // the switch on the context pill: View [Card | Table]; o: { card: 'Board', icon: 'board' } where one thing is a board
  function viewSwitch(place, o = {}) {
    const cur = view(place), go = v => { if (v !== view(place)) { setView(place, v); App.show(place); } };
    return [h('span', { class: 'lab' }, T('View')), h('div', { class: 'seg' },
      h('button', { class: cur === 'card' ? 'on' : '', 'data-view': 'card', title: 'One at a time, with everything about it', onclick: () => go('card') }, ic(o.icon || 'card'), T(o.card || 'Card')),
      h('button', { class: cur === 'table' ? 'on' : '', 'data-view': 'table', title: 'All of them in rows: compare, sort, change many at once', onclick: () => go('table') }, ic('table'), T('Table')))];
  }
  const dv = () => h('span', { class: 'dv' });
  const lab = s => h('span', { class: 'lab' }, T(s));
  // a filter of dots (types): the chosen one is a pill with its name, a click on it shows all again
  function dots(names, colors, cur, pick) {
    const out = [];
    names.forEach((t, i) => {
      if (!t || /^\?+$/.test(t.trim())) return;
      const b = i === cur ? h('button', { class: 'tsel', style: { background: colors[i] || '#666' }, onclick: () => pick(-1) }, txt(t), ic('x'))
        : h('button', { class: 'td', style: { background: colors[i] || '#666' }, onclick: () => pick(i) });
      b.title = i === cur ? T('Show all') : t; out.push(b);
    });
    return out;
  }
  function find(value, on) {
    const inp = h('input', { type: 'search', class: 'ctx-find', placeholder: 'Find…', value: value || '', spellcheck: 'false' });
    inp.addEventListener('input', () => on(inp.value));
    return inp;
  }
  // a game name inside a row: a link that opens the thing in Card view
  const nameLink = (s, open) => h('button', { class: 'dt-name', onclick: open }, h('bdi', { dir: 'auto' }, txt(s)));
  const typePill = (name, color) => h('span', { class: 'dt-type', style: { background: color || '#666' } }, txt(name));

  // ---------- one table ----------
  // def: { key, place: 'Pokémon' (History label, translated when shown), ids(), show(id) (the place's filters),
  //        name(id) (as the game spells it), what(n) ('28 FIRE Pokémon'), count(n, all), open(id), sort: [k, dir],
  //        cols: [{ k, name, num, w, cls, get(id), cell(id), sortv(id), set(id, v), min, max, off(id) -> [offset, bytes] }] }
  const ST = {};                                             // per table: sort, ticked rows, scroll, kept between draws
  const state = key => ST[key] || (ST[key] = { sort: null, dir: 1, sel: new Set(), scroll: 0, last: null, col: null, op: '+' });
  let cur = null, ed = null;
  // App.show(tab): a cell being typed into is left as it was, and the places you leave forget their one-visit card
  function leave(tab) { if (ed) done(false); cur = null; for (const k of Object.keys(visit)) if (k !== tab) delete visit[k]; }
  // another game was opened: no ticks, sorting or scrolling carried over from the last one
  function reset() { if (ed) done(false); for (const k of Object.keys(ST)) delete ST[k]; for (const k of Object.keys(visit)) delete visit[k]; }

  function mount(el, def) {
    if (ed) done(false);
    const s = state(def.key);
    if (!s.sort && def.sort) { s.sort = def.sort[0]; s.dir = def.sort[1]; }
    const I = { def, s, cols: Object.fromEntries(def.cols.map(c => [c.k, c])), rows: [], all: 0 };
    I.count = h('span', { class: 'cnt' });
    I.head = h('thead'); I.body = h('tbody');
    const minW = 36 + def.cols.reduce((a, c) => a + (c.w || 160), 0);
    I.scroller = h('div', { class: 'dt-scroll' }, h('table', { class: 'dt', style: { minWidth: minW + 'px' } }, h('colgroup', {}, h('col', { style: { width: '36px' } }), ...def.cols.map(c => h('col', { style: c.w ? { width: c.w + 'px' } : null }))), I.head, I.body));
    I.empty = h('div', { class: 'dt-empty', hidden: true }, T('Nothing matches. Clear the filter to see all.'));
    I.bulk = h('div', { class: 'fr-pill dt-bulk', hidden: true });
    I.card = h('div', { class: 'dt-card' }, I.scroller, I.empty, I.bulk);
    I.scroller.addEventListener('scroll', () => { s.scroll = I.scroller.scrollTop; if (ed) placeTip(ed); });
    I.head.addEventListener('click', e => headClick(I, e));
    I.body.addEventListener('click', e => bodyClick(I, e));
    el.append(I.card);
    cur = I; refresh(I);
    I.scroller.scrollTop = s.scroll;
    return { count: I.count, refresh: () => refresh(I), el: I.card };
  }
  function refresh(I) {
    const { def, s } = I, all = def.ids();
    let rows = def.show ? all.filter(def.show) : all.slice();
    const vis = new Set(rows); for (const id of [...s.sel]) if (!vis.has(id)) s.sel.delete(id);   // a hidden row is never changed by mistake
    const c = I.cols[s.sort];
    if (c) {
      const f = c.sortv || c.get, k = rows.map(id => [f(id), id]);
      k.sort((a, b) => (typeof a[0] === 'string' ? a[0].localeCompare(b[0]) : a[0] - b[0]) * s.dir || a[1] - b[1]);
      rows = k.map(x => x[1]);
    }
    I.rows = rows; I.all = all.length;
    drawHead(I);
    const frag = document.createDocumentFragment();
    for (const id of rows) frag.append(rowEl(I, id));
    I.body.replaceChildren(frag);
    I.empty.hidden = rows.length > 0;
    I.count.textContent = def.count(rows.length, all.length);
    drawBulk(I);
  }
  function box(on, some) { const b = h('span', { class: 'box' + (on ? ' on' : some ? ' some' : '') }); if (on) b.append(ic('tick')); return b; }
  function drawHead(I) {
    const { s } = I, n = I.rows.filter(id => s.sel.has(id)).length;
    const tr = h('tr', {}, h('th', { class: 'ck', title: n ? 'Clear the ticks' : 'Tick all the rows shown' }, box(n && n === I.rows.length, n > 0)));
    for (const c of I.def.cols) {
      const on = s.sort === c.k;
      tr.append(h('th', { class: (c.num ? 'n' : '') + (on ? ' srt' : '') + (c.nosort ? '' : ' can'), 'data-k': c.k }, c.head === '' ? '' : T(c.head || c.name), on ? svg(s.dir < 0 ? SORT.dn : SORT.up) : ''));
    }
    I.head.replaceChildren(tr);
  }
  // a value that is not what the game had when it was opened: an orange dot, "was 84" on hover
  function origOf(off) {
    const r = App.rom, o = r && r.original; if (!o || off[0] + off[1] > o.length) return null;
    let v = 0; for (let i = off[1] - 1; i >= 0; i--) v = v * 256 + o[off[0] + i];
    return v;
  }
  function fill(td, c, id) {
    td.className = (c.num ? 'n' : '') + (c.set ? ' ed' : '') + (c.cls ? ' ' + c.cls : '');
    td.removeAttribute('title');
    const v = c.cell ? c.cell(id) : c.get(id);
    td.replaceChildren();
    if (v != null && v !== '') td.append(v.nodeType ? v : txt(v));
    if (c.set && c.off) {
      const was = origOf(c.off(id));
      if (was != null && was !== c.get(id)) { td.classList.add('chg'); td.title = T('was') + ' ' + was; }
    }
  }
  function rowEl(I, id) {
    const sel = I.s.sel.has(id), tr = h('tr', { class: sel ? 'sel' : '', 'data-id': id }, h('td', { class: 'ck' }, box(sel)));
    for (const c of I.def.cols) { const td = document.createElement('td'); td.dataset.k = c.k; fill(td, c, id); tr.append(td); }
    return tr;
  }
  // after an edit: the same cells, new contents (a click that ended the edit still lands on the cell it was aimed at)
  function updateRow(I, tr, id) { for (const td of tr.children) { const c = I.cols[td.dataset.k]; if (c) fill(td, c, id); } }

  // ---------- clicks: sort, tick, open, edit ----------
  function headClick(I, e) {
    const th = e.target.closest('th'); if (!th) return;
    const { s } = I;
    if (th.classList.contains('ck')) {
      const any = I.rows.some(id => s.sel.has(id));
      for (const id of I.rows) if (any) s.sel.delete(id); else s.sel.add(id);
      paintSel(I); return;
    }
    const c = I.cols[th.dataset.k]; if (!c || c.nosort) return;
    if (s.sort === c.k) s.dir = -s.dir; else { s.sort = c.k; s.dir = c.num ? -1 : 1; }   // numbers: the biggest first
    if (ed) done(true);
    refresh(I);
  }
  function bodyClick(I, e) {
    const td = e.target.closest('td'); if (!td || !td.parentNode.dataset.id) return;
    const id = +td.parentNode.dataset.id, { s } = I;
    if (td.classList.contains('ck')) {
      if (e.shiftKey && s.last != null && I.rows.includes(s.last)) {           // a run of rows
        const a = I.rows.indexOf(s.last), b = I.rows.indexOf(id), on = !s.sel.has(id);
        for (let k = Math.min(a, b); k <= Math.max(a, b); k++) if (on) s.sel.add(I.rows[k]); else s.sel.delete(I.rows[k]);
      } else if (s.sel.has(id)) s.sel.delete(id); else s.sel.add(id);
      s.last = id; paintSel(I); return;
    }
    if (td.classList.contains('ed') && !td.classList.contains('editing')) edit(I, td);
  }
  function paintSel(I) {
    for (const tr of I.body.children) {
      const on = I.s.sel.has(+tr.dataset.id);
      if (tr.classList.contains('sel') !== on) { tr.classList.toggle('sel', on); tr.firstChild.replaceChildren(box(on)); }
    }
    drawHead(I); drawBulk(I);
  }

  // ---------- typing into a cell ----------
  function edit(I, td) {
    if (ed) done(true);
    const tr = td.parentNode; if (!tr || !tr.isConnected) return;
    const id = +tr.dataset.id, c = I.cols[td.dataset.k], old = c.get(id);
    const inp = h('input', { class: 'dt-in', value: String(old), inputmode: 'numeric', autocomplete: 'off', spellcheck: 'false' });
    td.classList.add('editing'); td.replaceChildren(inp);
    const tip = h('div', { class: 'dt-tip' }, T('was'), ' ', h('b', {}, txt(old)), h('span', { class: 'rng' }, txt(ltr(c.min + '–' + c.max))),
      h('kbd', {}, 'Enter'), T('keep'), h('kbd', {}, 'Tab'), T('next cell'), h('kbd', {}, 'Esc'), T('leave'));
    document.body.append(tip);
    ed = { I, td, id, c, old, inp, tip };
    placeTip(ed);
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); done(true); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); }
      else if (e.key === 'Tab' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const how = e.key === 'Tab' ? (e.shiftKey ? 'prev' : 'next') : e.key === 'ArrowUp' ? 'up' : 'down', k = c.k;
        done(true);
        const nx = neighbour(I, id, k, how); if (nx) { nx.scrollIntoView({ block: 'nearest' }); edit(I, nx); }
      }
    });
    inp.addEventListener('blur', () => { if (ed && ed.inp === inp) done(true); });
    inp.focus(); inp.select();
  }
  function placeTip(e) {
    const r = e.td.getBoundingClientRect(), t = e.tip, w = t.offsetWidth;
    const below = r.bottom + 34 < innerHeight;
    t.style.top = (below ? r.bottom + 6 : r.top - 32) + 'px';
    t.style.left = clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8) + 'px';
    const sc = e.I.scroller.getBoundingClientRect();
    t.style.visibility = r.bottom < sc.top + 38 || r.top > sc.bottom ? 'hidden' : '';
  }
  function done(keep) {
    const e = ed; if (!e) return false;
    ed = null; e.tip.remove();
    let v = e.old;
    const raw = String(e.inp.value).trim().replace(/[−–]/g, '-');
    if (keep && raw !== '' && isFinite(+raw)) v = clamp(Math.round(+raw), e.c.min, e.c.max);
    if (v !== e.old) {
      const label = e.I.def.place + ' · ' + e.I.def.name(e.id) + ': ' + T(e.c.name) + ' ' + ltr(e.old + ' → ' + v);
      try { History.step(label, () => e.c.set(e.id, v)); } catch (x) { console.error(x); toast(x.message, 'err'); }
      if (String(v) !== raw) toast(Tf('{name} goes from {min} to {max}: kept {v}', { name: T(e.c.name), min: e.c.min, max: e.c.max, v }));
    }
    // the row is brought up to date where it is: the sort follows on the next draw, rows do not jump while you type
    const tr = e.td.parentNode;
    if (tr && tr.isConnected) updateRow(e.I, tr, e.id);
    if (e.I.def.after) e.I.def.after(e.id);
    return true;
  }
  function neighbour(I, id, k, how) {
    const tr = I.body.querySelector('tr[data-id="' + id + '"]'); if (!tr) return null;
    const eds = r => [...r.children].filter(td => td.classList.contains('ed'));
    if (how === 'up' || how === 'down') {
      const r = how === 'up' ? tr.previousElementSibling : tr.nextElementSibling;
      return r ? r.querySelector('td.ed[data-k="' + k + '"]') : null;
    }
    const list = eds(tr), i = list.findIndex(td => td.dataset.k === k);
    if (how === 'next') { if (i + 1 < list.length) return list[i + 1]; const r = tr.nextElementSibling; return r ? eds(r)[0] : null; }
    if (i > 0) return list[i - 1];
    const r = tr.previousElementSibling; if (!r) return null; const l = eds(r); return l[l.length - 1];
  }

  // ---------- many rows at once ----------
  function drawBulk(I) {
    const n = I.rows.filter(id => I.s.sel.has(id)).length, b = I.bulk;
    b.hidden = !n; document.body.classList.toggle('dt-ticked', !!n);
    if (!n) { b.replaceChildren(); return; }
    const canEdit = I.def.cols.some(c => c.set);
    b.replaceChildren(
      h('span', { class: 'n' }, box(true), h('span', {}, Tf('{n} selected', { n }))), h('span', { class: 'dv' }),
      canEdit ? h('button', { class: 'pri', onclick: () => changeSheet(I) }, T('Change…')) : '',
      h('button', { class: 'ic', title: 'Clear the ticks', onclick: () => { for (const id of I.rows) I.s.sel.delete(id); paintSel(I); } }, ic('x')));
  }
  const OPS = [['=', '='], ['+', '+'], ['-', '−'], ['*', '×']];
  const apply = (op, old, v) => op === '=' ? v : op === '+' ? old + v : op === '-' ? old - v : old * v;
  const opText = (op, v) => op === '=' ? '= ' + v : op === '*' ? '×' + v : (op === '+' ? '+' : '−') + v;
  function changeSheet(I) {
    if (ed) done(true);
    const { def, s } = I, cols = def.cols.filter(c => c.set), ids = I.rows.filter(id => s.sel.has(id));
    if (!cols.length || !ids.length) return;
    let col = cols.find(c => c.k === s.col) || cols[0], op = s.op || '+', back;
    const close = () => { back.remove(); document.removeEventListener('keydown', key, true); };
    const colSel = h('select', { onchange: () => { col = cols.find(c => c.k === colSel.value); s.col = col.k; draw(); } },
      ...cols.map(c => h('option', { value: c.k, selected: c === col }, T(c.name))));
    const segEl = h('div', { class: 'fr-seg' });
    const val = h('input', { class: 'dt-val', inputmode: 'decimal', value: op === '=' ? '' : '5', autocomplete: 'off' });
    const prev = h('div', { class: 'dt-prev' }), note = h('div', { class: 'muted dt-note' });
    const okBtn = h('button', { class: 'primary', onclick: () => go() });
    function plan() {
      const raw = String(val.value).trim().replace(',', '.').replace(/[−–]/g, '-'), v = +raw;
      if (raw === '' || !isFinite(v) || (op !== '*' && v !== Math.round(v))) return null;
      return ids.map(id => { const o = col.get(id); return [id, o, clamp(Math.round(apply(op, o, v)), col.min, col.max)]; });
    }
    function draw() {
      segEl.replaceChildren(...OPS.map(([k, l]) => h('button', { class: k === op ? 'on' : '', title: k === '*' ? 'Multiply: 1.1 = ten percent more' : '', onclick: () => { op = k; s.op = k; draw(); val.focus(); } }, l)));
      const p = plan(), changed = p ? p.filter(x => x[1] !== x[2]) : [];
      prev.replaceChildren(...(p || []).slice(0, 6).map(([id, o, n]) => h('div', { class: 'pr' + (o === n ? ' same' : '') },
        h('bdi', { dir: 'auto' }, txt(def.name(id))), h('span', { class: 'ar' }, txt(o), ' → ', h('b', {}, txt(n))))));
      if (p && p.length > 6) prev.append(h('div', { class: 'muted' }, Tf('and {n} more', { n: p.length - 6 })));
      const hit = p ? p.filter(([, o, n]) => { const x = apply(op, o, +String(val.value).replace(',', '.')); return Math.round(x) !== n; }).length : 0;
      note.textContent = Tf('Values stop at {min} and {max}.', { min: col.min, max: col.max }) + (hit ? ' ' + Tf('{n} of them stop there.', { n: hit }) : '');
      okBtn.textContent = p ? Tf('Change {n}', { n: changed.length }) : T('Change');
      okBtn.disabled = !p || !changed.length;
    }
    function go() {
      const p = plan(); if (!p) return;
      const ch = p.filter(x => x[1] !== x[2]); if (!ch.length) return;
      const v = String(val.value).trim().replace(',', '.');
      const label = def.place + ' · ' + def.what(ids.length) + ': ' + T(col.name) + ' ' + ltr(opText(op, v));
      close();
      try { History.step(label, () => { for (const [id, , n] of ch) col.set(id, n); }); } catch (x) { console.error(x); toast(x.message, 'err'); }
      refresh(I);
      stepToast(label);
    }
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    val.addEventListener('input', draw);
    val.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); go(); } });
    const sheet = h('div', { class: 'fr-sheet dt-sheet', role: 'dialog' },
      h('header', {}, h('h2', {}, txt(Tf('Change {what}', { what: def.what(ids.length) }))), h('button', { class: 'fr-btn', title: 'Close', onclick: close }, ic('x'))),
      h('div', { class: 'dt-form' }, colSel, segEl, val), prev, note,
      h('div', { class: 'row dt-foot' }, h('span', { class: 'muted' }, T('One step in History · undo any time')), h('span', { style: { flex: 1 } }),
        h('button', { onclick: close }, T('Cancel')), okBtn));
    back = h('div', { class: 'modal-back', onclick: e => { if (e.target === back) close(); } }, sheet);
    document.body.append(back); document.addEventListener('keydown', key, true);
    draw(); val.focus(); val.select();
  }
  // "One step in History": what changed, Undo, Show in History
  function stepToast(label) {
    const t = h('div', { class: 'toast ok dt-toast' },
      h('div', { class: 'hd' }, ic('hist'), h('b', {}, T('One step in History'))),
      h('div', { class: 'ln' }, txt(History.labelText(label))),
      h('div', { class: 'bt' },
        h('button', { class: 'fr-btn', onclick: () => { t.remove(); History.back(); } }, ic('undo'), T('Undo'), h('small', {}, 'Ctrl Z')),
        h('button', { class: 'fr-btn', onclick: () => { t.remove(); Frame.openSide('history'); } }, T('Show in History'))));
    $('#toasts').append(t); setTimeout(() => t.remove(), 9000);
  }

  return { view, setView, peek, reset, viewSwitch, dots, find, nameLink, typePill, mount, leave, dv, lab, stepToast,
    get editing() { return !!ed; }, _test: { state, done, get cur() { return cur; } } };
})();
