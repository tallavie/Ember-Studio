// The board (spec 5.1): one thing as a node with cards around it, on a canvas you pan and zoom.
// Only the focused thing is in the page: the node and its cards are real elements, edited in place; the lines are an
// SVG layer inside the same moving layer, so they follow pan and zoom for free. The layout is computed, not hand-placed:
// columns on the start and end side of the node and a row under it, stacked by their measured size.
// Flows mirror in Hebrew (the start side is the right), pictures and game text never do.
'use strict';

const Board = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const txt = s => document.createTextNode(s == null ? '' : String(s));   // game text and numbers: never looked up in the dictionary

  // host: the element the board fills. o.pad(): { t, b } the room the frame's pills take at the top and the bottom.
  // Returns the board: put cards in it, lay them out, draw the lines.
  function create(host, o = {}) {
    const rtl = document.documentElement.dir === 'rtl';
    const lines = svgEl('svg', { class: 'bd-lines' });
    const world = h('div', { class: 'bd-world' }, lines);
    const view = h('div', { class: 'bd-view', tabindex: -1 }, world);
    host.append(view);
    const S = { x: 0, y: 0, z: 1, links: [], box: null };
    const apply = () => {
      world.style.transform = 'translate(' + S.x + 'px,' + S.y + 'px) scale(' + S.z + ')';
      view.style.backgroundPosition = S.x + 'px ' + S.y + 'px'; view.style.backgroundSize = 24 * S.z + 'px ' + 24 * S.z + 'px';   // the dots move with the board
      if (o.onZoom) o.onZoom(S.z);
    };

    // place an element at world coordinates (left, top in px at zoom 1)
    function put(el, x, y) { el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px'; if (!el.parentNode) world.append(el); return el; }
    const size = el => [el.offsetWidth, el.offsetHeight];
    // a column of cards beside the node: side 'start' or 'end', the node's box { x, y, w, h }, from its top down
    function column(side, els, node, gap = 18, top = null) {
      const toRight = (side === 'end') !== rtl;
      let y = top == null ? node.y : top;
      for (const el of els.filter(Boolean)) {
        if (!el.parentNode) world.append(el);
        const [w, hh] = size(el);
        put(el, toRight ? node.x + node.w + 64 : node.x - 64 - w, y);
        y += hh + gap;
      }
      return y;
    }
    // a row of cards under (or above) the node, centred on it
    function row(where, els, node, gap = 18) {
      els = els.filter(Boolean); els.forEach(el => { if (!el.parentNode) world.append(el); });
      const ws = els.map(el => size(el)[0]), total = ws.reduce((a, b) => a + b, 0) + gap * (els.length - 1);
      let x = node.x + node.w / 2 - total / 2;
      const order = rtl ? els.slice().reverse() : els, wo = rtl ? ws.slice().reverse() : ws;
      order.forEach((el, i) => { const hh = size(el)[1]; put(el, x, where === 'above' ? node.y - 40 - hh : node.y + node.h + 48); x += wo[i] + gap; });
    }
    // a line from a card to the node (or between any two placed elements): 'belongs' grey, 'relation' coloured, 'same' dashed
    function link(a, b, kind = 'belongs', color) { S.links.push({ a, b, kind, color }); }
    const rect = el => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
    function drawLinks() {
      lines.replaceChildren();
      for (const L of S.links) {
        if (!L.a.isConnected || !L.b.isConnected) continue;
        const A = rect(L.a), B = rect(L.b), acx = A.x + A.w / 2, bcx = B.x + B.w / 2;
        let x1, y1, x2, y2, horiz = true;
        if (A.x >= B.x + B.w) { x1 = A.x; x2 = B.x + B.w; } else if (A.x + A.w <= B.x) { x1 = A.x + A.w; x2 = B.x; } else horiz = false;
        if (horiz) { y1 = A.y + Math.min(A.h / 2, 60); y2 = Math.max(B.y + 30, Math.min(B.y + B.h - 30, y1)); }
        else { x1 = acx; x2 = bcx; if (A.y >= B.y + B.h) { y1 = A.y; y2 = B.y + B.h; } else { y1 = A.y + A.h; y2 = B.y; } }
        const d = horiz ? 'M' + x1 + ',' + y1 + ' C' + (x1 + x2) / 2 + ',' + y1 + ' ' + (x1 + x2) / 2 + ',' + y2 + ' ' + x2 + ',' + y2
          : 'M' + x1 + ',' + y1 + ' C' + x1 + ',' + (y1 + y2) / 2 + ' ' + x2 + ',' + (y1 + y2) / 2 + ' ' + x2 + ',' + y2;
        lines.append(svgEl('path', { d, class: 'bd-ln ' + L.kind, style: L.color ? 'stroke:' + L.color : '' }));
      }
      // the layer is as big as what is on it, so the lines are never cut
      let x0 = 0, y0 = 0, x1b = 0, y1b = 0;
      for (const el of world.children) { if (el === lines) continue; const r = rect(el); x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1b = Math.max(x1b, r.x + r.w); y1b = Math.max(y1b, r.y + r.h); }
      Object.assign(lines.style, { left: x0 - 40 + 'px', top: y0 - 40 + 'px', width: x1b - x0 + 80 + 'px', height: y1b - y0 + 80 + 'px' });
      lines.setAttribute('viewBox', (x0 - 40) + ' ' + (y0 - 40) + ' ' + (x1b - x0 + 80) + ' ' + (y1b - y0 + 80));
      S.box = { x0, y0, x1: x1b, y1: y1b };
    }
    const pad = () => Object.assign({ t: 0, b: 0 }, o.pad ? o.pad() : {});
    // show everything (or keep the zoom the user chose and only centre the node)
    function fit(node, keepZoom) {
      drawLinks();
      const b = S.box, P = pad(), W = view.clientWidth, H = view.clientHeight - P.t - P.b; if (!b || !W) return;
      if (!keepZoom) S.z = Math.max(0.45, Math.min(1, Math.min((W - 48) / (b.x1 - b.x0), (H - 32) / (b.y1 - b.y0))));
      S.fitted = !keepZoom;                        // showing everything: a new size of the view fits again
      const cx = keepZoom && node ? node.offsetLeft + node.offsetWidth / 2 : (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      S.x = W / 2 - cx * S.z; S.y = P.t + H / 2 - cy * S.z; apply();
    }
    function zoomAt(z, px, py) {
      z = Math.max(0.3, Math.min(1.8, z)); S.fitted = false;
      if (px == null) { px = view.clientWidth / 2; py = view.clientHeight / 2; }
      S.x = px - (px - S.x) * z / S.z; S.y = py - (py - S.y) * z / S.z; S.z = z; apply();
    }
    // pan: drag the empty board; zoom: the wheel on the empty board (or with Ctrl anywhere); a card that scrolls keeps its wheel
    view.addEventListener('pointerdown', e => {
      if (e.button !== 0 && e.button !== 1) return;
      if (e.button === 0 && e.target.closest('.bd-card, .bd-node, .bd-tm-head, .bd-fam button, .bd-ladder, button, input, select, textarea, a, label')) return;
      // a field being typed into keeps what was typed (preventDefault below would stop it losing focus)
      if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur();
      e.preventDefault(); view.classList.add('panning');
      const x0 = e.clientX - S.x, y0 = e.clientY - S.y;
      const mv = ev => { S.x = ev.clientX - x0; S.y = ev.clientY - y0; S.fitted = false; apply(); };
      const up = () => { view.classList.remove('panning'); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    });
    // the view grows or shrinks (the History panel opens or is dragged wider, the window changes): a board that shows
    // everything fits again; one the user moved or zoomed keeps what was in the middle in the middle
    let vw = 0, vh = 0;
    if (window.ResizeObserver) new ResizeObserver(() => {
      const w = view.clientWidth, hh = view.clientHeight;
      if (!w || !hh) return;                       // taken off the page (another view, another screen): where it looked stays
      if (vw && vh && (w !== vw || hh !== vh)) { if (S.fitted) fit(null); else { S.x += (w - vw) / 2; S.y += (hh - vh) / 2; apply(); } }
      vw = w; vh = hh;
    }).observe(view);
    view.addEventListener('wheel', e => {
      if (e.target.closest('.bd-ladder')) return;
      const inCard = e.target.closest('.bd-card, .bd-node');
      if (inCard && !e.ctrlKey) { const sc = e.target.closest('.bd-scroll'); if (sc && sc.scrollHeight > sc.clientHeight) return; }
      e.preventDefault();
      const r = view.getBoundingClientRect();
      zoomAt(S.z * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    return { view, world, put, column, row, link, drawLinks, fit, zoomAt, rtl, get zoom() { return S.z; },
      // where the board is looking: kept across a redraw of the same thing (an edit, Undo)
      state: () => ({ x: S.x, y: S.y, z: S.z, fitted: S.fitted }), setState(s) { S.x = s.x; S.y = s.y; S.z = s.z; S.fitted = !!s.fitted; drawLinks(); apply(); },
      clear() { S.links = []; [...world.children].forEach(el => { if (el !== lines) el.remove(); }); lines.replaceChildren(); } };
  }

  // a satellite card: a title (and a quiet note on the end side), then its rows
  const card = (title, note, ...kids) => h('div', { class: 'bd-card' }, h('div', { class: 'bd-ct' }, h('b', {}, T(title)), note ? h('small', {}, note) : ''), ...kids);

  // the zoom ladder (b9): the levels from the whole game down to the editor; a level not built yet is dimmed
  // steps: [{ name, on, go, off, why (off: the reason, instead of 'Not built yet') }]; board: for − and + (none: no − and +)
  function ladder(steps, board) {
    const el = h('div', { class: 'bd-ladder' });
    if (board) el.append(h('button', { class: 'bd-pm', title: 'Zoom out', onclick: () => board.zoomAt(board.zoom / 1.2) }, '−'));
    steps.forEach((s, i) => {
      if (i) el.append(h('span', { class: 'bd-dash' }));
      el.append(h('button', { class: 'bd-step' + (s.on ? ' on' : '') + (s.off ? ' off' : ''), title: s.off ? T(s.why || 'Not built yet') : s.title || '', disabled: !!s.off || !!s.on, onclick: () => s.go && s.go() }, T(s.name)));
    });
    if (board) el.append(h('button', { class: 'bd-pm', title: 'Zoom in', onclick: () => board.zoomAt(board.zoom * 1.2) }, '+'));
    return el;
  }

  // a link chip (b4): the target area's picture and an arrow; it jumps to the same thing somewhere else
  function chip(label, go, pic) {
    return h('button', { class: 'bd-chip', onclick: go }, pic || '', h('bdi', { dir: 'auto' }, txt(label)),
      (() => { const t = document.createElement('template'); t.innerHTML = '<svg class="i" viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5"/></svg>'; return t.content.firstChild; })());
  }

  // a small menu under an element: items [{ label, game (as the game spells it: not translated), sub, end, dot (a colour), pic, on, go }]
  // o.find: a field on top that filters the items (the list of moves, abilities…); o.focus === false: the element keeps the keyboard
  let pop = null;
  const outside = e => { if (pop && !pop.contains(e.target) && !(pop._anchor && pop._anchor.contains(e.target))) closeMenu(); };
  const onKey = e => { if (pop && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); } };
  function closeMenu() {
    if (!pop) return; pop.remove(); pop = null;
    document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', onKey, true);
  }
  function menu(anchor, items, o = {}) {
    closeMenu();
    const list = h('div', { class: 'bd-menu-list' });
    const fill = q => {
      list.replaceChildren(); q = (q || '').trim().toLowerCase();
      let n = 0;
      for (const it of items) {
        if (it.sep) { if (!q) list.append(h('div', { class: 'sep' })); continue; }
        if (q && !String(it.find || it.label).toLowerCase().includes(q)) continue;
        if (++n > 400) break;
        list.append(h('button', { class: 'mi' + (it.on ? ' on' : ''), type: 'button', onclick: () => { closeMenu(); it.go(); } },
          it.dot ? h('i', { class: 'bd-dot', style: { background: it.dot } }) : '', it.pic || '',
          h('span', { class: 't' }, it.game ? h('bdi', { dir: 'auto' }, txt(it.label)) : T(it.label), it.sub ? h('small', {}, it.sub) : ''),
          it.end != null ? h('small', {}, txt(it.end)) : ''));
      }
      if (!n) list.append(h('div', { class: 'bd-menu-none' }, T('Nothing matches')));
    };
    const inp = o.find ? h('input', { type: 'search', class: 'bd-menu-find', placeholder: 'Find…', spellcheck: 'false' }) : null;
    pop = h('div', { class: 'fr-pop bd-menu', role: 'menu' }, inp || '', list);
    pop._anchor = anchor;
    fill('');
    if (inp) {
      inp.addEventListener('input', () => fill(inp.value));
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const b = list.querySelector('button'); if (b) b.click(); } });
    }
    document.body.append(pop);
    const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, hh = pop.offsetHeight, rtl = document.documentElement.dir === 'rtl';
    let left = rtl ? r.right - w : r.left; left = Math.max(8, Math.min(innerWidth - w - 8, left));
    let top = r.bottom + 6; if (top + hh > innerHeight - 8) top = Math.max(8, r.top - 6 - hh);
    Object.assign(pop.style, { left: left + 'px', top: top + 'px' });
    const on = list.querySelector('.mi.on'); if (on) on.scrollIntoView({ block: 'center' });
    setTimeout(() => {
      document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', onKey, true);
      if (inp && o.focus !== false) inp.focus();
    }, 0);
    return pop;
  }

  // ---------- values edited in place, on every board ----------
  // A value is shown as text; a click turns it into a field. Enter or leaving keeps it, Tab keeps it and opens the next
  // (o.next), Esc leaves. Keeping a changed value calls o.set, which writes the game and draws the board again; the value
  // to open next is opened once the board is drawn (drawn()). Clicking another value while typing keeps this one and
  // opens that one: one click, although the board under the pointer was drawn again.
  const F = { next: null, root: null };
  const ltr = s => '\u2066' + s + '\u2069';
  function openKey(k) { const el = (F.root && F.root.isConnected ? F.root : document).querySelector('button[data-edit="' + k + '"]'); if (el) el.click(); }
  const openSoon = k => setTimeout(() => openKey(k), 0);           // after the click or key that asked for it is over
  const next = k => { F.next = k; };
  function drawn(root) { F.root = root; if (F.next) { const k = F.next; F.next = null; openSoon(k); } }
  // the value the pointer went to when a field lost the keyboard
  const went = e => { const t = e.relatedTarget; return t && t.matches && t.matches('button[data-edit]') ? t.dataset.edit : null; };
  // a number. o: { min, max, set(v, old), next(back) -> key, fmt(v), parse(text), cls, title }
  function numEdit(key, value, o) {
    const show = v => o.fmt ? o.fmt(v) : String(v);
    const el = h('button', { class: 'bd-num' + (o.cls ? ' ' + o.cls : ''), type: 'button', 'data-edit': key, title: o.title || 'Click to change' }, txt(show(value)));
    el.addEventListener('click', e => { e.stopPropagation(); open(); });
    function open() {
      const inp = h('input', { class: 'bd-in', type: 'text', inputmode: 'decimal', value: show(value), 'data-edit': key, spellcheck: 'false' });
      inp.style.width = Math.max(4, String(show(o.max)).length + 2) + 'ch';
      let done = false;
      const finish = (keep, nxt) => {
        if (done) return; done = true;
        const raw = inp.value.trim().replace(',', '.'), v = o.parse ? o.parse(raw) : Math.round(+raw);
        if (keep && raw !== '' && Number.isFinite(v)) {
          const c = Math.max(o.min, Math.min(o.max, v));
          if (c !== value) { F.next = nxt || null; o.set(c, value); return; }
        }
        if (inp.isConnected) inp.replaceWith(el);
        if (nxt) openSoon(nxt);
      };
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
        else if (e.key === 'Tab' && o.next) { e.preventDefault(); finish(true, o.next(e.shiftKey)); }
      });
      inp.addEventListener('blur', e => finish(true, went(e)));
      el.replaceWith(inp); inp.focus(); inp.select();
    }
    return el;
  }
  // game text, shown as it is stored (o.show: how it reads), a field when clicked (o.lines: a box for several lines;
  // Ctrl+Enter keeps it). o: { set(text), max, lines, show, cls, title }
  function textEdit(key, value, o) {
    const el = h('button', { class: 'bd-txt' + (o.cls ? ' ' + o.cls : ''), type: 'button', 'data-edit': key, title: o.title || 'Click to change', dir: o.lines ? 'auto' : null }, h('bdi', { dir: 'auto' }, txt((o.show ? o.show(value) : value) || '—')));
    el.addEventListener('click', e => {
      e.stopPropagation();
      const inp = o.lines ? h('textarea', { class: 'bd-in bd-area', dir: 'auto', rows: o.lines, spellcheck: 'false' }) : h('input', { class: 'bd-in bd-tin', dir: 'auto', spellcheck: 'false', maxlength: o.max || 40 });
      inp.value = value;
      const count = o.max ? h('small', { class: 'bd-count' }) : null, upd = () => { if (count) count.textContent = ltr(inp.value.length + '/' + o.max); };
      let done = false;
      const finish = (keep, nxt) => {
        if (done) return; done = true;
        if (keep && inp.value !== value) { F.next = nxt || null; o.set(inp.value); return; }
        if (wrap.isConnected) wrap.replaceWith(el);
        if (nxt) openSoon(nxt);
      };
      inp.addEventListener('input', upd);
      inp.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
        else if (e.key === 'Enter' && (!o.lines || e.ctrlKey)) { e.preventDefault(); finish(true); }
      });
      inp.addEventListener('blur', e => finish(true, went(e)));
      const wrap = h('span', { class: 'bd-tedit' }, inp, count || ''); upd();
      el.replaceWith(wrap); inp.focus(); inp.select();
    });
    return el;
  }

  // ---------- one board per place ----------
  // keeper(): a place's board; open() draws a new one, keeping where the last one looked when it shows the same thing
  // (an edit, Undo, coming back); show() then looks there (or fits everything) and opens the value asked for
  function keeper() {
    let B = null, cur = null, rom = null;
    return {
      open(host, id, o) { const keep = B && cur === id && rom === App.rom ? B.state() : null; B = create(host, Object.assign({ pad }, o)); cur = id; rom = App.rom; B.kept = keep; return B; },
      get board() { return B; },
    };
  }
  function show(B) { if (B.kept) B.setState(B.kept); else B.fit(null); drawn(B.world); }
  // the room the frame's pills take: the top pills (and the context pill), the ladder at the bottom
  const pad = () => ({ t: parseFloat(getComputedStyle(document.body).getPropertyValue('--fr-top')) || 76, b: 64 });

  // the colour of a picture (spec 9: the focused node has a ring in its own colour): its most used lively colour.
  // m: { px (64×64 colour numbers), pal }
  function ring(m) {
    if (!m) return null;
    const n = new Array(16).fill(0); for (let i = 0; i < m.px.length; i++) n[m.px[i]]++;
    let best = null, score = 0;
    for (let k = 1; k < 16; k++) {
      if (!n[k]) continue;
      const [r, g, b] = Gfx.toRGB(m.pal[k]), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 510, s = mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255));
      if (s < 0.35 || l < 0.28 || l > 0.8) continue;
      const sc = n[k] * s; if (sc > score) { score = sc; best = [r, g, b]; }
    }
    return best;
  }

  // a callout (.bd-acall) on a board of all things: under the thing pointed at (over it when the screen ends first),
  // inside the box, its arrow at the thing's middle. box: the board's content; te: the thing
  function callAt(B, box, call, te) {
    const z = B.zoom, ar = box.getBoundingClientRect(), fr = te.getBoundingClientRect(), W = box.offsetWidth, cw = call.offsetWidth, ch = call.offsetHeight;
    const mid = ((fr.left + fr.right) / 2 - ar.left) / z;
    let x = B.rtl ? (fr.right - ar.left) / z + 6 - cw : (fr.left - ar.left) / z - 6;
    x = Math.max(0, Math.min(W - cw, x));
    const below = fr.bottom + (ch + 16) * z < innerHeight - 70;
    const y = below ? (fr.bottom - ar.top) / z + 12 : (fr.top - ar.top) / z - 12 - ch;
    Object.assign(call.style, { left: x + 'px', top: y + 'px' });
    call.classList.toggle('up', !below);
    call.style.setProperty('--tip', Math.max(14, Math.min(cw - 14, mid - x)) - 6 + 'px');
  }
  return { create, card, ladder, chip, menu, closeMenu, numEdit, textEdit, openKey, next, drawn, keeper, show, pad, ring, callAt };
})();
