// Cast › Pokémon, all of them (spec 5.1, b2): every Pokémon of the game on one board, in families, in bands by the
// lowest Pokédex number of the family (Kanto, Johto, Hoenn; "Others" for a family with no number up to 386). Icons at
// ×1 and no names: a name shows where you point (the family's callout with its front pictures), where a filter leaves
// room, or in Find. A click on a Pokémon opens its family board; dragging anywhere moves the board. Nothing is edited
// here. Not built yet (spec): the minimap, Find flying the board to a Pokémon, the "+" for a new Pokémon.
'use strict';

const MonsBoard = (() => {
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const A = () => PokemonTab._api, R = () => App.rom, L = () => App.getLists(), N = () => App.game.speciesCount;
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };
  const ltr = s => '⁦' + s + '⁩';
  const p3 = n => String(n).padStart(3, '0');
  const SLOT = 32, LINK = 6;                                  // an icon and the line to the next one of its family
  const BANDS = [{ name: 'Kanto', lo: 1, hi: 151 }, { name: 'Johto', lo: 152, hi: 251 }, { name: 'Hoenn', lo: 252, hi: 386 }];
  const LEVEL = [4, 8, 9, 10, 11, 12, 13, 14];
  const DOWN = '<svg class="i" viewBox="0 0 16 16"><path d="m4.5 6.5 3.5 3.5 3.5-3.5"/></svg>';

  const P = Board.keeper();
  let B = null, nav = null, fams = [], flow = null, call = null, count = null, hl = null, hov = null;
  const name = sp => L().species[sp] || '#' + sp;
  const dexOf = sp => A().dexNum(sp) || 0;

  // the families: each starts at a Pokémon nothing evolves into, then its evolutions depth-first (a branch in Pokédex
  // order); a Pokémon no start reaches (evolutions in a loop) starts a family of its own. key: the lowest Pokédex
  // number up to 386 in it (a Pokémon with none does not move its family), 0: none at all
  function families() {
    const a = A(), n = N(), ok = s => s > 0 && s < n && a.valid(s);
    const all = []; for (let s = 1; s < n; s++) if (a.valid(s)) all.push(s);
    const seen = new Set(), out = [];
    const walk = (s, f, depth) => {
      seen.add(s); f.order.push(s);
      if (depth >= 8) return;
      const kids = a.evolutions(s).filter(e => ok(e.target) && !seen.has(e.target)).sort((x, y) => dexOf(x.target) - dexOf(y.target));
      for (const e of kids) if (!seen.has(e.target)) { f.links.push([s, e.target, e]); walk(e.target, f, depth + 1); }
    };
    const start = s => { const f = { order: [], links: [] }; walk(s, f, 0); out.push(f); };
    all.filter(s => !ok(a.preEvo(s))).sort((x, y) => dexOf(x) - dexOf(y) || x - y).forEach(s => { if (!seen.has(s)) start(s); });
    all.forEach(s => { if (!seen.has(s)) start(s); });
    for (const f of out) { const d = f.order.map(dexOf).filter(x => x >= 1 && x <= 386); f.key = d.length ? Math.min(...d) : 0; }
    return out.sort((x, y) => (x.key || 1e6) - (y.key || 1e6) || x.order[0] - y.order[0]);
  }

  // ---------- one family on the board: its icons in a row, a line to the next, an arc over to a branch ----------
  function family(f, i) {
    const w = f.order.length * SLOT + (f.order.length - 1) * LINK, at = s => f.order.indexOf(s) * (SLOT + LINK);
    const el = h('div', { class: 'bd-af', 'data-fam': i });
    if (f.links.length) {
      // drawn left to right; in Hebrew the family runs right to left, so the drawing is mirrored as a whole
      const paths = f.links.map(([a, b]) => {
        const x1 = at(a), x2 = at(b);
        const d = x2 - x1 === SLOT + LINK ? 'M' + (x1 + SLOT - 5) + ' 19H' + (x2 + 5)
          : 'M' + (x1 + 16) + ' 3Q' + ((x1 + x2) / 2 + 16) + ' ' + (-9 - Math.min(6, (x2 - x1) / 40)) + ' ' + (x2 + 16) + ' 3';
        return '<path data-a="' + a + '" data-b="' + b + '" d="' + d + '"/>';
      }).join('');
      el.append(svg('<svg class="bd-afl" width="' + w + '" height="' + SLOT + '" viewBox="0 0 ' + w + ' ' + SLOT + '">' + paths + '</svg>'));
    }
    for (const s of f.order) el.append(h('div', { class: 'bd-ai', 'data-sp': s }, PokemonTab.iconCanvas(s, SLOT)));
    // a mark where your changes made something to check (what the game came with is only in the callout and Game check)
    if (f.order.some(s => f.mine.get(s))) el.append(h('span', { class: 'bd-awm', title: 'Something to check: point at it' }, Frame.icon('warn')));
    return el;
  }
  function build(width) {
    const box = h('div', { class: 'bd-all', style: { width: width + 'px' } });
    const groups = [...BANDS.map(b => ({ b, fs: fams.filter(f => f.key >= b.lo && f.key <= b.hi) })), { b: null, fs: fams.filter(f => !f.key) }];
    for (const { b, fs } of groups) {
      if (!fs.length) continue;
      const n = fs.reduce((a, f) => a + f.order.length, 0);
      const head = h('div', { class: 'bd-abh' }, h('b', {}, b ? T(b.name) : T('Others')),
        h('span', {}, (b ? Tf('families that start at {r}', { r: ltr('#' + p3(b.lo) + '–' + p3(b.hi)) }) : T('families with no Pokédex number up to 386')) + ' · ' + Tf('{f} families, {n} Pokémon', { f: fs.length, n })));
      box.append(h('div', { class: 'bd-ab' }, head, h('div', { class: 'bd-abf' }, ...fs.map(f => family(f, fams.indexOf(f))))));
    }
    box.append(call = h('div', { class: 'bd-acall', hidden: true }));
    return box;
  }
  // the number at the start of each row (the lowest Pokédex number of its first family): where you are, without names
  function ticks() {
    for (const row of flow.querySelectorAll('.bd-abf')) {
      let top = null;
      for (const el of row.querySelectorAll(':scope > .bd-af')) {
        if (el.offsetTop === top) continue;
        top = el.offsetTop;
        const f = fams[+el.dataset.fam];
        row.append(h('span', { class: 'bd-atick', style: { top: top + 11 + 'px' } }, txt(f.key ? p3(f.key) : '—')));
      }
    }
  }

  // ---------- the callout: the family under the pointer, one zoom step closer ----------
  const typesOf = sp => { const b = A().base(sp), r = R(), t1 = r.u8[b + 6], t2 = r.u8[b + 7]; return t1 === t2 ? [t1] : [t1, t2]; };
  const evoText = e => LEVEL.includes(e.method) ? [T('Lv') + ' ', h('b', {}, txt(e.param))] : [h('b', {}, txt(MonBoard.short(e)))];
  function member(sp, small) {
    const m = A().picture(sp, 'front', false), types = L().types, TC = A().TYPE_COLORS;
    return h('div', { class: 'bd-acm' + (sp === hov ? ' cur' : '') + (small ? ' sm' : '') },
      h('div', { class: 'gr' }, m ? A().spriteCanvas(m.px, m.pal, 64, 64, 1) : ''),
      h('div', { class: 'tx' },
        h('div', { class: 'nm' }, h('bdi', { class: 'g', dir: 'auto' }, txt(name(sp))), h('small', {}, txt('#' + p3(dexOf(sp) || sp)))),
        h('div', { class: 't' }, ...typesOf(sp).map(t => h('span', { class: 'bd-aty', style: { background: TC[t] || '#666' } }, txt(types[t] || '?')))),
        h('div', { class: 'tot' }, T('Total') + ' ', h('b', {}, txt(A().total(sp))))));
  }
  function fillCall(f) {
    const kidsOf = s => f.links.filter(l => l[0] === s);
    const tree = (s, small) => {
      const el = h('div', { class: 'bd-acn' }, member(s, small)), kids = kidsOf(s);
      if (kids.length) {
        const many = kids.length > 2 || small;
        el.append(h('div', { class: 'bd-ack' + (many ? ' many' : '') }, ...kids.map(([, t, e]) =>
          h('div', { class: 'bd-ace' }, h('span', { class: 'bd-aca' }, h('span', {}, ...evoText(e))), tree(t, many)))));
      }
      return el;
    };
    const warn = f.order.filter(s => f.mine.get(s)).map(s => { const n = f.mine.get(s);
      return h('span', { class: 'w' }, Frame.icon('warn'), h('span', {}, h('bdi', { class: 'g', dir: 'auto' }, txt(name(s))), ': ' + (n === 1 ? T('1 thing to check') : Tf('{n} things to check', { n })))); });
    const old = f.order.reduce((a, s) => a + (f.orig.get(s) || 0), 0);
    call.replaceChildren(tree(f.order[0], false), h('div', { class: 'ft' }, ...warn,
      old ? h('span', { class: 'o', title: T('Game check lists them as notes') }, old === 1 ? T('1 note the game came with') : Tf('{n} notes the game came with', { n: old })) : '',
      h('span', { class: 'k' }, T('Click a Pokémon to open its board'))));
  }
  function showCall(fe, ie) {
    const f = fams[+fe.dataset.fam], sp = ie ? +ie.dataset.sp : null;
    if (call._f === fe && hov === sp && !call.hidden) return;
    flow.querySelectorAll('.bd-af.on').forEach(x => x !== fe && x.classList.remove('on'));
    fe.classList.add('on'); hov = sp; call._f = fe;
    fillCall(f); call.hidden = false;
    // under the family (over it when the screen ends first), its arrow at the family's middle
    const z = B.zoom, ar = flow.getBoundingClientRect(), fr = fe.getBoundingClientRect(), W = flow.offsetWidth, cw = call.offsetWidth, ch = call.offsetHeight;
    const mid = ((fr.left + fr.right) / 2 - ar.left) / z;
    let x = B.rtl ? (fr.right - ar.left) / z + 6 - cw : (fr.left - ar.left) / z - 6;
    x = Math.max(0, Math.min(W - cw, x));
    const below = fr.bottom + (ch + 16) * z < innerHeight - 70;
    const y = below ? (fr.bottom - ar.top) / z + 12 : (fr.top - ar.top) / z - 12 - ch;
    Object.assign(call.style, { left: x + 'px', top: y + 'px' });
    call.classList.toggle('up', !below);
    call.style.setProperty('--tip', Math.max(14, Math.min(cw - 14, mid - x)) - 6 + 'px');
  }
  function hideCall() {
    if (!call) return;
    call.hidden = true; call._f = null; hov = null;
    flow.querySelectorAll('.bd-af.on').forEach(x => x.classList.remove('on'));
  }

  // ---------- filters: a type (shared with the table), Find (shared too), Highlight; the rest dims, names appear ----------
  function highlightSet() {
    try {
      if (hl === 'gifts') return new Set(Gifts.scan().map(x => x.species));
      if (hl === 'legends') return new Set(Legends.visible().map(x => Legends.species(x)));
    } catch (e) { console.error(e); }
    return null;
  }
  function hits() {
    const t = nav.type(), q = nav.find().trim().toLowerCase(), hs = hl ? highlightSet() || new Set() : null;
    if (t < 0 && !q && !hs) return null;
    const out = new Set();
    for (const f of fams) for (const s of f.order) {
      if (t >= 0 && !typesOf(s).includes(t)) continue;
      if (q && !name(s).toLowerCase().includes(q) && String(dexOf(s)) !== q && p3(dexOf(s)) !== q) continue;
      if (hs && !hs.has(s)) continue;
      out.add(s);
    }
    return out;
  }
  function filter() {
    const on = hits();
    flow.classList.toggle('dim', !!on);
    flow.querySelectorAll('.bd-anm').forEach(x => x.remove());
    let nf = 0;
    for (const fe of flow.querySelectorAll('.bd-af')) {
      const f = fams[+fe.dataset.fam], hs = on ? f.order.filter(s => on.has(s)) : [];
      fe.classList.toggle('hit', hs.length > 0);
      fe.querySelectorAll('.bd-ai').forEach(ie => ie.classList.toggle('hit', !!on && on.has(+ie.dataset.sp)));
      fe.querySelectorAll('.bd-afl path').forEach(p => p.classList.toggle('hit', !!on && on.has(+p.dataset.a) && on.has(+p.dataset.b)));
      if (!hs.length) continue;
      nf++;
      fe.append(h('span', { class: 'bd-anm', style: { insetInlineStart: f.order.indexOf(hs[0]) * (SLOT + LINK) + 'px' } },
        h('bdi', { dir: 'auto' }, txt(name(hs[0]))), hs.length > 1 ? h('small', {}, txt(' +' + (hs.length - 1))) : ''));
    }
    // a name that would run into the one before it on the same row is left out (the callout still has it)
    const rows = new Map();
    for (const el of flow.querySelectorAll('.bd-anm')) { const r = el.getBoundingClientRect(), k = Math.round(r.top); if (!rows.has(k)) rows.set(k, []); rows.get(k).push({ el, r }); }
    for (const list of rows.values()) {
      list.sort((a, b) => B.rtl ? b.r.right - a.r.right : a.r.left - b.r.left);
      let edge = null;
      for (const { el, r } of list) {
        if (edge != null && (B.rtl ? r.right > edge - 6 : r.left < edge + 6)) { el.remove(); continue; }
        edge = B.rtl ? r.left : r.right;
      }
    }
    if (count) count.textContent = !on ? '' : nf === 1 ? Tf('{n} Pokémon in 1 family', { n: on.size }) : Tf('{n} Pokémon in {f} families', { n: on.size, f: nf });
    return on;
  }

  // ---------- the context pill ----------
  function pill() {
    const types = L().types, TC = A().TYPE_COLORS;
    const hlNames = { gifts: 'Starters & gift Pokémon', legends: 'Legendaries in the world' };
    const hb = h('button', { class: 'dd' + (hl ? ' on' : ''), title: 'Light up some Pokémon, dim the rest' }, T(hl ? hlNames[hl] : 'Highlight'), svg(DOWN));
    hb.onclick = () => Board.menu(hb, [
      { label: 'Nothing', on: !hl, go: () => { hl = null; pill(); filter(); } },
      { label: hlNames.gifts, on: hl === 'gifts', go: () => { hl = 'gifts'; pill(); filter(); } },
      { label: hlNames.legends, on: hl === 'legends', go: () => { hl = 'legends'; pill(); filter(); } }]);
    let first = 0;
    const find = DataTable.find(nav.find(), v => { nav.setFind(v); const on = filter(); first = 0; if (on && on.size) for (const f of fams) { const s = f.order.find(x => on.has(x)); if (s) { first = s; break; } } });
    find.title = T('Find a Pokémon: its name or number (Enter opens the first)');
    find.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const on = hits(); const s = first || (on && fams.map(f => f.order.find(x => on.has(x))).find(Boolean)); if (s) nav.go(s); } });
    const more = h('button', { class: 'ic', title: 'More' }, '⋯');
    more.onclick = () => Board.menu(more, [
      { label: 'Starters & gift Pokémon', sub: T('change who gives which Pokémon'), go: () => nav.places('gifts') },
      { label: 'Legendaries in the world', sub: T('where they stand and at what level'), go: () => nav.places('legends') },
      ...(typeof MonWizard !== 'undefined' ? [{ label: 'New Pokémon', sub: T('a step-by-step wizard'), go: () => nav.places('wizard') }] : [])]);
    count = h('span', { class: 'cnt' });
    Frame.context([...DataTable.viewSwitch('pokemon', { card: 'Board', icon: 'board' }), DataTable.dv(), hb, DataTable.dv(),
      DataTable.lab('Type'), ...DataTable.dots(types, TC, nav.type(), i => { nav.setType(i); pill(); filter(); }), DataTable.dv(),
      find, count, DataTable.dv(), more]);
  }

  // draw all the Pokémon in root. n: { go(sp), board(), editor(), type(), setType(i), find(), setFind(q), places(k) }
  function render(root, n) {
    nav = n; hov = null;
    Board.closeMenu();
    const host = h('div', { class: 'bd-host' }); root.append(host);
    B = P.open(host, 'all');
    fams = families();
    // what to check, per Pokémon: made by your changes (mine) or as the game came (orig), as Game check counts it
    const mine = new Map(), orig = new Map();
    try { for (const c of A().checks()) { const m = c.mine ? mine : orig; m.set(c.sp, (m.get(c.sp) || 0) + 1); } } catch (e) { console.error(e); }
    for (const f of fams) { f.mine = mine; f.orig = orig; }
    const width = Math.max(760, Math.min(1400, B.view.clientWidth - 96));
    flow = build(width); B.put(flow, 0, 0);
    ticks();
    pill(); filter();
    // a click on a Pokémon (not the end of a drag) opens its board; pointing at a family shows it closer
    let down = null;
    flow.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; hideCall(); });
    flow.addEventListener('click', e => {
      const ie = e.target.closest('.bd-ai');
      if (!ie || !down || Math.abs(e.clientX - down[0]) + Math.abs(e.clientY - down[1]) > 4) return;
      nav.go(+ie.dataset.sp);
    });
    flow.addEventListener('pointerover', e => {
      if (B.view.classList.contains('panning')) return;
      const fe = e.target.closest('.bd-af');
      if (fe) showCall(fe, e.target.closest('.bd-ai')); else hideCall();
    });
    flow.addEventListener('pointerleave', hideCall);
    B.view.append(Board.ladder([
      { name: 'Game', go: () => App.show('home') },
      { name: 'All Pokémon', on: true },
      { name: 'Family', title: T('The board of the Pokémon you opened last'), go: () => n.board() },
      { name: 'Editor', title: T('Every field of the Pokémon you opened last'), go: () => n.editor() }], B));
    // the first time: icons at their own size (×1, sharp), from the top; then where you left it
    if (B.kept) Board.show(B);
    else { B.setState({ x: Math.max(16, (B.view.clientWidth - width) / 2), y: Board.pad().t + 18, z: 1 }); Board.drawn(B.world); }
  }

  // Search flies the board to a Pokémon: it comes to the middle (a little low: the search is over the top), its family
  // ringed and shown closer
  function fly(sp) {
    if (!B || !flow || !flow.isConnected) return false;
    const ie = flow.querySelector('.bd-ai[data-sp="' + sp + '"]'); if (!ie) return false;
    const vr = B.view.getBoundingClientRect(), r = ie.getBoundingClientRect(), s = B.state();
    B.setState({ x: s.x + vr.left + vr.width / 2 - (r.left + r.width / 2), y: s.y + vr.top + vr.height * 0.55 - (r.top + r.height / 2), z: s.z });
    showCall(ie.closest('.bd-af'), ie);
    return true;
  }
  return { render, families, fly, get on() { return !!(flow && flow.isConnected); }, get board() { return B; } };
})();
