// Ember Studio DS: Cast › Pokémon, all of them on one board (the 0.7 design, the GBA js/monsboard.js). Every Pokémon
// of the game in families, in bands by the lowest number of the family: Kanto, Johto, Hoenn and Sinnoh. Icons at ×1
// (the game's own menu icons, js/ds/gfx.js) and no names: a name shows where you point (the family's callout with its
// front pictures), where a filter leaves room, or in Find. A click on a Pokémon opens its family board; dragging
// anywhere moves the board. Nothing is edited here. Not here (0.7 reads them from GBA scripts): Highlight (starters
// and gifts, legendaries in the world) and the ⋯ menu that opens them.
'use strict';

const DSMonsBoard = (() => {
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const G = () => DS.g;
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };
  const ltr = s => '⁦' + s + '⁩';
  const p3 = n => String(n).padStart(3, '0');
  const DOWN = '<svg class="i" viewBox="0 0 16 16"><path d="m4.5 6.5 3.5 3.5 3.5-3.5"/></svg>';
  const SLOT = 32, LINK = 6;                                  // an icon and the line to the next one of its family
  const BANDS = [{ name: 'Kanto', lo: 1, hi: 151 }, { name: 'Johto', lo: 152, hi: 251 }, { name: 'Hoenn', lo: 252, hi: 386 }, { name: 'Sinnoh', lo: 387, hi: 493 }];
  // the evolution methods of the games that a level starts (DSGame.EVO: level, Atk/Def, personality, Ninjask,
  // Shedinja, male, female); the three places (Mt. Coronet, Moss Rock, Ice Rock) need a level-up there, at any level
  const LEVEL = [4, 8, 9, 10, 11, 12, 13, 14, 22, 23];

  const P = Board.keeper();
  let B = null, nav = null, fams = [], flow = null, call = null, count = null, hov = null, pre = null, preG = null, preKey = '';
  // the state of a game's data: changes with every edit, Undo and Redo (the last step and how many there are)
  const stateKey = g => { const last = g.undo[g.undo.length - 1]; return g.undo.length + ':' + (last ? last.at + last.label : ''); };
  const name = sp => G().species[sp] || '#' + sp;
  const pic = (kind, ...a) => { try { const c = DSGfx[kind](...a); return c && !c.classList.contains('none') ? c : null; } catch (e) { console.error(e); return null; } };

  // the families: each starts at a Pokémon nothing evolves into, then its evolutions depth-first (a branch in number
  // order); a Pokémon no start reaches (evolutions in a loop) starts a family of its own. key: the lowest number in it
  function families() {
    const g = G(), all = DS.monIds(), ok = new Set(all), evos = new Map();
    pre = new Map();
    for (const s of all) {
      const list = g.evolutions(s).filter(e => ok.has(e.species));
      evos.set(s, list);
      for (const e of list) if (!pre.has(e.species)) pre.set(e.species, s);
    }
    preG = g; preKey = stateKey(g);
    const seen = new Set(), out = [];
    const walk = (s, f, depth) => {
      seen.add(s); f.order.push(s);
      if (depth >= 8) return;
      const kids = evos.get(s).filter(e => !seen.has(e.species)).sort((x, y) => x.species - y.species);
      for (const e of kids) if (!seen.has(e.species)) { f.links.push([s, e.species, e]); walk(e.species, f, depth + 1); }
    };
    const start = s => { const f = { order: [], links: [] }; walk(s, f, 0); out.push(f); };
    all.filter(s => !pre.has(s)).sort((x, y) => x - y).forEach(s => { if (!seen.has(s)) start(s); });
    all.forEach(s => { if (!seen.has(s)) start(s); });
    for (const f of out) f.key = Math.min(...f.order);
    return out.sort((x, y) => x.key - y.key);
  }

  // ---------- one family on the board: its icons in a row, a line to the next, an arc over to a branch ----------
  function family(f, i) {
    const w = f.order.length * SLOT + (f.order.length - 1) * LINK, at = s => f.order.indexOf(s) * (SLOT + LINK);
    const el = h('div', { class: 'bd-af', 'data-fam': i });
    if (f.links.length) {
      const paths = f.links.map(([a, b]) => {
        const x1 = at(a), x2 = at(b);
        const d = x2 - x1 === SLOT + LINK ? 'M' + (x1 + SLOT - 5) + ' 19H' + (x2 + 5)
          : 'M' + (x1 + 16) + ' 3Q' + ((x1 + x2) / 2 + 16) + ' ' + (-9 - Math.min(6, (x2 - x1) / 40)) + ' ' + (x2 + 16) + ' 3';
        return '<path data-a="' + a + '" data-b="' + b + '" d="' + d + '"/>';
      }).join('');
      el.append(svg('<svg class="bd-afl" width="' + w + '" height="' + SLOT + '" viewBox="0 0 ' + w + ' ' + SLOT + '">' + paths + '</svg>'));
    }
    for (const s of f.order) el.append(h('div', { class: 'bd-ai', 'data-sp': s }, DSGfx.iconCanvas(s, SLOT)));
    return el;
  }
  function build(width) {
    const box = h('div', { class: 'bd-all', style: { width: width + 'px' } });
    const groups = [...BANDS.map(b => ({ b, fs: fams.filter(f => f.key >= b.lo && f.key <= b.hi) })), { b: null, fs: fams.filter(f => !BANDS.some(b => f.key >= b.lo && f.key <= b.hi)) }];
    for (const { b, fs } of groups) {
      if (!fs.length) continue;
      const n = fs.reduce((a, f) => a + f.order.length, 0);
      const head = h('div', { class: 'bd-abh' }, h('b', {}, b ? T(b.name) : T('Others')),
        h('span', {}, (b ? Tf('families that start at {r}', { r: ltr('#' + p3(b.lo) + '–' + p3(b.hi)) }) : T('families past the last band')) + ' · ' + Tf('{f} families, {n} Pokémon', { f: fs.length, n })));
      box.append(h('div', { class: 'bd-ab' }, head, h('div', { class: 'bd-abf' }, ...fs.map(f => family(f, fams.indexOf(f))))));
    }
    box.append(call = h('div', { class: 'bd-acall', hidden: true }));
    return box;
  }
  // the number at the start of each row (the lowest number of its first family): where you are, without names
  function ticks() {
    for (const row of flow.querySelectorAll('.bd-abf')) {
      let top = null;
      for (const el of row.querySelectorAll(':scope > .bd-af')) {
        if (el.offsetTop === top) continue;
        top = el.offsetTop;
        row.append(h('span', { class: 'bd-atick', style: { top: top + 11 + 'px' } }, txt(p3(fams[+el.dataset.fam].key))));
      }
    }
  }

  // ---------- the callout: the family under the pointer, one zoom step closer ----------
  const typesOf = sp => { const m = G().mon(sp); return m.type1 === m.type2 ? [m.type1] : [m.type1, m.type2]; };
  const total = sp => { const m = G().mon(sp); return m.hp + m.atk + m.def + m.spe + m.spa + m.spd; };
  // what the arrow of an evolution says when it is not a level (the GBA board's MonBoard.short, with the DS methods)
  function short(e) {
    const g = G(), it = v => g.itemNames[v] || '#' + v, m = e.method;
    switch (m) {
      case 1: case 2: case 3: return T('Friendship') + (m === 2 ? ' ☀' : m === 3 ? ' ☾' : '');
      case 5: return T('Trade');
      case 6: return T('Trade') + ' · ' + it(e.param);
      case 7: case 16: case 17: return it(e.param) + (m === 16 ? ' ♂' : m === 17 ? ' ♀' : '');
      case 15: return T('Beauty') + ' ' + e.param;
      case 18: case 19: return T('Hold') + ' ' + it(e.param) + (m === 18 ? ' ☀' : ' ☾');
      case 20: return g.moveNames[e.param] || '#' + e.param;
      case 21: return T('With') + ' ' + name(e.param);
      case 24: return T('Mt. Coronet');
      case 25: return T('Moss Rock');
      case 26: return T('Ice Rock');
      default: return T((DSGame.EVO[m] || ['?'])[0]);
    }
  }
  // what tells apart the level evolutions of one Pokémon: Tyrogue by its stats, Wurmple by its personality, Nincada's
  // second Pokémon, Burmy and Combee by gender
  const QUAL = { 8: ' Atk > Def', 9: ' Atk = Def', 10: ' Atk < Def', 11: ' (1)', 12: ' (2)', 14: ' + free slot', 22: ' ♂', 23: ' ♀' };
  const qual = e => QUAL[e.method] || '';
  const evoText = e => LEVEL.includes(e.method) ? [T('Lv') + ' ', h('b', {}, txt(e.param)), qual(e) ? h('small', {}, txt(qual(e))) : ''] : [h('b', {}, txt(short(e)))];
  function member(sp, small) {
    const g = G();
    return h('div', { class: 'bd-acm' + (sp === hov ? ' cur' : '') + (small ? ' sm' : '') },
      h('div', { class: 'gr' }, pic('monCanvas', sp, { size: 64 }) || ''),
      h('div', { class: 'tx' },
        h('div', { class: 'nm' }, h('bdi', { class: 'g', dir: 'auto' }, txt(name(sp))), h('small', {}, txt('#' + p3(sp)))),
        h('div', { class: 't' }, ...typesOf(sp).map(t => h('span', { class: 'bd-aty', style: { background: TYPE_COLORS[t] || '#666' } }, txt(g.types[t] || '?')))),
        h('div', { class: 'tot' }, T('Total') + ' ', h('b', {}, txt(total(sp))))));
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
    call.replaceChildren(tree(f.order[0], false), h('div', { class: 'ft' }, h('span', { class: 'k' }, T('Click a Pokémon to open its board'))));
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
    const roomBelow = innerHeight - 70 - fr.bottom, roomAbove = fr.top - Board.pad().t;   // over it only when there is more room there
    const below = (ch + 16) * z < roomBelow || roomBelow >= roomAbove;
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

  // ---------- filters: a type and Find, shared with the table, and Highlight; the rest dims, names appear ----------
  const typeF = () => DS.typeF.pokemon == null ? -1 : DS.typeF.pokemon;
  // Highlight: 'gifts' (the starters and the Pokémon given), 'legends' (the ones standing in the world), from the
  // scripts (js/ds/gifts.js); back to nothing when another game opens
  let hl = null, hlG = null;
  const HL = { gifts: 'Starters & gift Pokémon', legends: 'Legendaries in the world' };
  const gifts = () => typeof DSGifts !== 'undefined' ? DSGifts : null;
  function highlightSet() {
    try { return gifts() ? gifts().species(G(), hl) : null; } catch (e) { console.error(e); return null; }
  }
  function hits() {
    if (hlG !== G()) { hl = null; hlG = G(); }
    const t = typeF(), q = (DS.q.pokemonT || '').trim().toLowerCase(), hs = hl ? highlightSet() || new Set() : null;
    if (t < 0 && !q && !hs) return null;
    const out = new Set();
    for (const f of fams) for (const s of f.order) {
      if (t >= 0 && !typesOf(s).includes(t)) continue;
      if (q && !name(s).toLowerCase().includes(q) && String(s) !== q && p3(s) !== q) continue;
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
    if (count) count.textContent = !on ? Tf('{n} Pokémon', { n: fams.reduce((a, f) => a + f.order.length, 0) })
      : nf === 1 ? Tf('{n} Pokémon in 1 family', { n: on.size }) : Tf('{n} Pokémon in {f} families', { n: on.size, f: nf });
    return on;
  }

  // ---------- the context pill: Board | Table, the type dots and Find (both shared with the table) ----------
  let first = 0;
  function pill() {
    const g = G();
    const find = DataTable.find(DS.q.pokemonT || '', v => {
      DS.q.pokemonT = v; const on = filter(); first = 0;
      if (on && on.size) for (const f of fams) { const s = f.order.find(x => on.has(x)); if (s) { first = s; break; } }
    });
    find.title = T('Find a Pokémon: its name or number (Enter opens the first)');
    find.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const on = hits(), s = first || (on && fams.map(f => f.order.find(x => on.has(x))).find(Boolean));
      if (s) nav.go(s);
    });
    count = h('span', { class: 'cnt' });
    if (hlG !== g) { hl = null; hlG = g; }
    const hb = h('button', { class: 'dd' + (hl ? ' on' : ''), title: T('Light up some Pokémon, dim the rest') }, T(hl ? HL[hl] : 'Highlight'), svg(DOWN));
    hb.onclick = () => Board.menu(hb, [
      { label: 'Nothing', on: !hl, go: () => { hl = null; pill(); filter(); } },
      { label: HL.gifts, on: hl === 'gifts', go: () => { hl = 'gifts'; pill(); filter(); } },
      { label: HL.legends, on: hl === 'legends', go: () => { hl = 'legends'; pill(); filter(); } }]);
    const more = h('button', { class: 'ic', title: T('More') }, '⋯');
    more.onclick = () => Board.menu(more, [
      { label: HL.gifts, sub: T('who gives which Pokémon, and where'), go: () => setTimeout(() => places(more, 'gifts')) },
      { label: HL.legends, sub: T('where they stand and at what level'), go: () => setTimeout(() => places(more, 'legends')) }]);
    DSFrame.context([...nav.viewSeg(), DataTable.dv(), ...(gifts() ? [hb, DataTable.dv()] : []), DataTable.lab('Type'),
      ...DataTable.dots(g.types, TYPE_COLORS, typeF(), i => { DS.typeF.pokemon = i; pill(); filter(); }), DataTable.dv(), find, count,
      ...(gifts() ? [DataTable.dv(), more] : [])]);
  }
  // the places, read only: a Pokémon, its level and where; a click opens its map (or the Pokémon, for a starter)
  const KIND = { starter: 'starter', gift: 'given', egg: 'an Egg', battle: 'to battle' };
  function places(anchor, which) {
    const g = G(); let list = [];
    try { list = gifts().scan(g)[which] || []; } catch (e) { console.error(e); }
    const bench = typeof DSMapsUI !== 'undefined' && typeof DSMapsUI.openBench === 'function';
    const items = list.map(e => ({
      game: true, label: name(e.species), find: name(e.species) + ' ' + e.place,
      pic: DSGfx.iconCanvas(e.species, 24),
      sub: [T(KIND[e.kind] || e.kind), e.levels.length ? Tf('Lv {n}', { n: e.levels.join('/') }) : '', e.shiny ? T('shiny') : ''].filter(Boolean).join(' · '),
      end: e.place || (e.kind === 'starter' ? T('the first choice') : ''),
      go: () => bench && e.maps.length ? (DS.show('maps'), DSMapsUI.openBench(e.maps[0])) : nav.go(e.species),
    }));
    Board.menu(anchor, items.length ? items : [{ label: 'None found in the scripts', go: () => {} }], { find: items.length > 12 });
  }

  // the two places on the Family board's pill (0.7's placeButtons): each opens its list; the picture is the game's own
  // menu icon (the first starter; the legendary on the box: Giratina, Ho-Oh, Lugia)
  const MASCOT = { pt: 487, hg: 250, ss: 249 };
  function placeButtons() {
    const D = gifts(), g = G(); if (!D || !g) return [];
    let first = 0;
    try { const s = D.scan(g).gifts.find(e => e.kind === 'starter'); first = s ? s.species : 0; } catch (e) { console.error(e); }
    const b = (which, sp, tip) => {
      const el = h('button', { class: 'ds-place', title: T(tip) }, sp ? DSGfx.iconCanvas(sp, 24) : '', T(HL[which]));
      el.onclick = () => places(el, which); return el;
    };
    return [DataTable.dv(), b('gifts', first, 'Who gives which Pokémon, and where'), b('legends', MASCOT[g.key] || 0, 'Where they stand and at what level')];
  }

  // draw all the Pokémon in root. n: { go(sp), steps(on), viewSeg() }
  function render(root, n) {
    const g = G();
    nav = n; hov = null;
    Board.closeMenu();
    const host = h('div', { class: 'bd-host' }); root.append(host);
    B = P.open(host, 'all:' + g.name);
    fams = families();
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
    B.view.append(Board.ladder(n.steps('all'), B));
    // the first time: icons at their own size (×1, sharp), from the top; then where you left it
    if (B.kept) Board.show(B);
    else { B.setState({ x: Math.max(16, (B.view.clientWidth - width) / 2), y: Board.pad().t + 18, z: 1 }); Board.drawn(B.world); }
  }

  // Search flies the board to a Pokémon: it comes to the middle, its family ringed and shown closer
  function fly(sp) {
    if (!B || !flow || !flow.isConnected) return false;
    const ie = flow.querySelector('.bd-ai[data-sp="' + sp + '"]'); if (!ie) return false;
    const vr = B.view.getBoundingClientRect(), r = ie.getBoundingClientRect(), s = B.state();
    B.setState({ x: s.x + vr.left + vr.width / 2 - (r.left + r.width / 2), y: s.y + vr.top + vr.height * 0.55 - (r.top + r.height / 2), z: s.z });
    showCall(ie.closest('.bd-af'), ie);
    return true;
  }
  // used by the family board too: the evolution arrows' words, the families, who evolves into a Pokémon
  return { render, families, fly, short, qual, evoText, LEVEL, places, placeButtons, preEvo: sp => { const g = G(); if (!pre || preG !== g || preKey !== stateKey(g)) families(); return pre.get(sp) || 0; },
    get on() { return !!(flow && flow.isConnected); }, get board() { return B; } };
})();
