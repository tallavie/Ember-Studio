// Ember Studio DS: Cast › Trainers as a board, in the 0.7 design (js/board.js, the GBA js/trboard.js). One trainer is a
// node (the class picture, name, number, class); "In battle" (the items they use, how smart, rule by rule, double
// battle) and "Where they battle" on the start side, the team on the end side (one small card per Pokémon), and
// "What they say" under the node once "More" opens it (as 0.7, the board shows it only when asked). Everything is edited in place and each change is one History step named after the
// trainer. Every write goes through DSGame (setTrainer, setLine via DSTrainers.setLine); nothing else is written.
//
// The screen of js/ds/app.js stays as it is: the Table view is its table, and the ladder's last stop ("Editor") is its
// card. This file is loaded after app.js and wraps DS.screens.trainers; the View switch reads Board | Table.
// Pictures: js/ds/gfx.js (DSGfx) when it is there, an empty tile otherwise.
'use strict';

const DSTrBoard = (() => {
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const ltr = s => '⁦' + s + '⁩';          // numbers and arrows keep their order
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };
  const CHEV = '<svg class="i" viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5"/></svg>';
  const DOWN = '<svg class="i" viewBox="0 0 16 16"><path d="m4.5 6.5 3.5 3.5 3.5-3.5"/></svg>';
  const UP = '<svg class="i" viewBox="0 0 16 16"><path d="m4.5 9.5 3.5-3.5 3.5 3.5"/></svg>';
  const PIN = '<svg class="i" viewBox="0 0 16 16"><path d="M8 14s4.5-4.2 4.5-7.5a4.5 4.5 0 0 0-9 0C3.5 9.8 8 14 8 14z"/><circle cx="8" cy="6.5" r="1.6"/></svg>';
  const PERSON = '<svg class="ds-tr-none" viewBox="0 0 64 64"><circle cx="32" cy="21" r="10"/><path d="M14 54c0-11 8-18 18-18s18 7 18 18"/></svg>';
  const FILTERS = [['map', 'On the maps'], ['leader', 'Leaders & Elite Four'], ['rival', 'Rival'], ['all', 'All'], ['free', 'Free slots']];
  const GENDER = ['Any', 'Male', 'Female'];        // HeartGold / SoulSilver: 0 = the game picks
  const X = DSTrainers, G = () => DS.g;
  // a picture from ds-mons' DSGfx (js/ds/gfx.js: trainerPic, monPic, monIcon), at the game's size for the CSS to
  // size; null when there is none or DSGfx is not loaded, and the screen draws its own placeholder
  const picOf = (kind, ...a) => {
    const Gx = typeof DSGfx !== 'undefined' ? DSGfx : null, g = G();
    if (!Gx || !g || typeof Gx[kind] !== 'function') return null;
    try { const c = Gx[kind](g, ...a); return c && !c.classList.contains('none') ? c : null; } catch (e) { console.error(e); return null; }
  };

  // the class picture cut to the figure, for the 24-pixel pictures of menus (Find, the class menu; 0.7's pic: scaled(…, 24))
  const figOf = cls => (typeof DSTrsBoard !== 'undefined' && DSTrsBoard.figCopy(cls)) || picOf('trainerPic', cls) || '';

  const P = Board.keeper();
  // mode: 'board', 'all' or 'editor'. rulesOpen / sayOpen: the AI rules one by one, and "What they say" under the node,
  // shown (as 0.7, the board shows neither until asked: the rules are in How smart's menu, the lines behind "More")
  let B = null, cur = 1, mode = 'board', filter = 'map', rulesOpen = false, sayOpen = false, refit = false;

  // the trainer as the game shows them ("Youngster Tristan"), and the start of every History step about them
  // (as 0.7: with the number when another trainer has the same class and name, so History tells them apart)
  const plain = id => { const g = G(), a = g.t.trdata.get(id); return (X.className(g, a[1]) + ' ' + (g.trainerName(id) || '')).trim(); };
  let labCount = null, labKey = null;
  const label = id => {
    const g = G(), key = X.meetings(g);
    if (labKey !== key) { labKey = key; labCount = new Map(); for (let k = 1; k < g.trainerCount; k++) { const l = plain(k); labCount.set(l, (labCount.get(l) || 0) + 1); } }
    const l = plain(id);
    return !l ? '#' + id : labCount.get(l) > 1 ? l + ' #' + id : l;
  };
  const prefix = id => T('Trainers') + ' · ' + label(id);
  const mon = sp => G().species[sp] || '#' + sp;
  const clone = t => JSON.parse(JSON.stringify(t));
  // an edit: one History step with the trainer's name; the board is drawn again and keeps where it was looking
  const edit = (what, fn) => DS.step(prefix(cur) + ': ' + what, fn, true);
  // a change to the trainer's record or team: fn changes a copy
  const save = (what, fn) => edit(what, () => { const g = G(), c = clone(g.trainer(cur)); fn(c); g.setTrainer(cur, c); });
  const warnBox = list => list.length ? h('div', { class: 'bd-warn' }, Frame.icon('warn'), h('span', {}, ...list.map(w => typeof w === 'string' ? h('div', {}, txt(w)) : w))) : '';
  // the lines the trainer's battle shows on a map and has not (DSTrainers.addLines); a game that keeps no place for
  // them (HeartGold's last trainers) or a table kept another way: nothing is added, the warning stays
  const addMissing = (g, id) => { try { return X.addLines(g, id, X.linesFor(g, id, g.trainer(id).double)); } catch (e) { return 0; } };
  const sw = (on, key, title, go) => h('button', { class: 'bd-sw' + (on ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(on), 'data-sw': key, title, onclick: go });

  // ---------- which trainers: the filter on the context pill (the one before / the next one go through them) ----------
  // (0.7's filters: on the maps, the leaders with the Elite Four, the rival, all, and the free slots: as 0.7, a trainer
  // no map starts who is not a leader, Elite Four or rival: room for a new trainer)
  function ids(f) {
    const g = G(), w = X.where(g), out = [];
    for (let i = 1; i < g.trainerCount; i++) {
      const on = !!(w && w.has(i)), k = f === 'leader' || f === 'rival' || f === 'free' ? X.kindOf(g, i) : '';
      if (f === 'map' ? on : f === 'leader' ? k === 'leader' || k === 'elite' : f === 'rival' ? k === 'rival' : f === 'free' ? !on && k === 'other' : true) out.push(i);
    }
    return out;
  }
  function stepTo(id, dir) {
    const list = ids(filter); if (!list.length) return id;
    const k = list.indexOf(id);
    if (k < 0) return (dir > 0 ? list.find(x => x > id) : [...list].reverse().find(x => x < id)) || list[dir > 0 ? 0 : list.length - 1];
    return list[(k + dir + list.length) % list.length];
  }
  const go = id => { DS.sel.trainers = id; mode = 'board'; DS.show('trainers'); };

  // ---------- menus of the game's lists ----------
  const real = s => s && s.trim() && !/^\?+$/.test(s.trim()) && s.trim() !== '-----';
  function pickItem(el, v, done) {
    const items = G().itemNames;
    Board.menu(el, [{ label: 'None', on: !v, go: () => v && done(0) }, { sep: true },
      ...items.map((x, i) => i && real(x) ? { label: x, game: true, on: i === v, go: () => i !== v && done(i) } : null).filter(Boolean)], { find: true });
  }
  function pickMove(el, v, done) {
    const g = G(), mv = g.moveNames, n = g.moveCount;
    const list = [];
    for (let m = 1; m < n; m++) if (real(mv[m])) { const i = g.move(m); list.push({ label: mv[m], game: true, dot: TYPE_COLORS[i.type], end: i.power > 1 ? i.power : '', on: m === v, go: () => m !== v && done(m) }); }
    Board.menu(el, [{ label: 'None', on: !v, go: () => v && done(0) }, { sep: true }, ...list], { find: true });
  }
  function pickMon(el, v, done) {
    const sp = DS.speciesNames(), list = [];
    for (let s = 1; s < sp.length; s++) if (real(sp[s])) list.push({ label: sp[s], game: true, end: '#' + String(s).padStart(3, '0'), find: sp[s] + ' ' + s, on: s === v, go: () => s !== v && done(s) });
    Board.menu(el, list, { find: true });
  }

  // how many trainers have this class (the picture is the class's)
  const sameClass = (g, c) => { let n = 0; for (let i = 1; i < g.trainerCount; i++) if (g.t.trdata.get(i)[1] === c) n++; return n; };

  // ---------- the node: class picture, name, number, class ----------
  function node(id, t) {
    const g = G(), cls = g.trClasses.map(X.shown), drawn = picOf('trainerPic', t.cls);
    const pic = drawn || svg(PERSON);
    // the class's picture on ds-mons' pixel workbench (DSMonPix.openTrainer): every trainer of the class changes with it
    const canPix = drawn && typeof DSMonPix !== 'undefined' && typeof DSMonPix.openTrainer === 'function';
    const others = canPix ? sameClass(g, t.cls) : 0, warnPix = Tf('Every {c} changes with it: {n} trainers', { c: cls[t.cls] || '#' + t.cls, n: others });
    const editPic = () => DSMonPix.openTrainer(t.cls, { name: cls[t.cls], back: label(id), onClose: () => DS.show('trainers') });
    const tile = h(canPix ? 'button' : 'div', { class: 'bd-tile ds-tr-tile' + (canPix ? ' bd-tile-btn' : ''), type: canPix ? 'button' : null, 'data-pix': canPix ? t.cls : null,
      title: canPix ? T('Edit the picture') + ' · ' + warnPix : drawn ? T('The picture of the class') : T('No picture: pictures come with js/ds/gfx.js'), onclick: canPix ? editPic : null }, pic);
    const name = g.trainerName(id) || '', max = g.maxLen(g.def.banks.trNames);
    const nm = Board.textEdit('name', name, { cls: 'bd-name g', max, title: 'Click to rename',
      set: v => edit(Tf('Name {a}', { a: ltr(name + ' → ' + v) }), () => { if (v.length > max) throw new Error(Tf('{n} letters at most', { n: max })); g.setLine(g.def.banks.trNames, id, v); }) });
    const clsBtn = h('button', { class: 'bd-type bd-cls', type: 'button', title: 'Change the class (its picture and prize money come with it)' }, h('bdi', { dir: 'auto' }, txt(cls[t.cls] || '#' + t.cls)), svg(DOWN));
    clsBtn.onclick = () => Board.menu(clsBtn, cls.map((c, i) => real(c) ? { label: c, game: true, end: '#' + i, find: c + ' ' + i, on: i === t.cls,
      pic: figOf(i),
      go: () => i !== t.cls && save(T('Class') + ' ' + ltr((cls[t.cls] || '#' + t.cls) + ' → ' + c), c2 => { c2.cls = i; }) } : null).filter(Boolean), { find: true });
    // History of this trainer: the steps whose name starts with theirs (a click goes back to one), as 0.7's historyOf
    const hist = h('button', { class: 'bd-btn', type: 'button', 'data-hist': id, title: T('The changes to this trainer: click one to go back to it') }, Frame.icon('hist'), T('History of this trainer'));
    hist.onclick = () => {
      const all = g.steps(), now = g.undo.length, pre = prefix(id) + ': ';
      const mine = all.map((s, i) => ({ s, i })).filter(x => x.s.label.startsWith(pre));
      Board.menu(hist, mine.length ? mine.map(({ s, i }) => ({ label: s.label.slice(pre.length), game: true, sub: i >= now ? T('greyed: not in the game you see now') : '',
        end: new Date(s.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), on: i === now - 1, go: () => DS.goTo(i + 1) }))
        : [{ label: 'No changes to this trainer yet', go: () => {} }]);
    };
    // ⋯: the full editor, the map they stand on, all trainers
    const at = ((X.where(g) || new Map()).get(id) || [])[0];
    const more = h('button', { class: 'bd-btn sq', type: 'button', title: T('More') }, '⋯');
    more.onclick = () => Board.menu(more, [
      { label: 'Full editor', sub: T('every field of this trainer, as a form'), go: () => { mode = 'editor'; DS.show('trainers'); } },
      ...(canPix ? [{ label: 'Edit the picture…', sub: warnPix, go: editPic }] : []),
      ...(at && mapBench() ? [{ label: 'Show on the map', sub: txt(at.place || T('Map') + ' ' + at.map), go: () => openMap(at) }] : []),
      ...(hasAll() ? [{ label: 'All trainers', sub: T('every trainer of the game on one board'), go: () => { mode = 'all'; DS.show('trainers'); } },
        { label: 'Difficulty along the story', sub: T('where this trainer sits on the curve'), go: () => { mode = 'all'; DSTrsBoard.setCurve(true); } }] : []),
    ]);
    return h('div', { class: 'bd-node', 'data-tr': id },
      tile, h('div', { class: 'bd-nmrow' }, nm),
      h('div', { class: 'bd-idrow' },
        h('button', { class: 'bd-step-btn', type: 'button', title: 'The one before', onclick: () => go(stepTo(id, -1)) }, svg(CHEV)),
        h('span', { class: 'bd-dex' }, txt('#' + id)),
        h('button', { class: 'bd-step-btn', type: 'button', title: 'The next one', onclick: () => go(stepTo(id, 1)) }, svg(CHEV)),
        clsBtn),
      h('div', { class: 'bd-acts' }, hist, more));
  }
  // the colour of the class picture (0.7's Board.ring: the most used lively colour), for the node's ring and links
  const rings = new WeakMap();
  function ringOf(cls) {
    const g = G(), Gx = typeof DSGfx !== 'undefined' ? DSGfx : null;
    if (!g || !Gx || typeof Gx.trainer !== 'function') return null;
    let m = rings.get(g.img); if (!m) rings.set(g.img, m = new Map());
    if (m.has(cls)) return m.get(cls);
    let best = null;
    try {
      const p = Gx.trainer(g, cls);
      if (p) {
        const n = new Array(16).fill(0); for (let i = 0; i < p.px.length; i++) n[p.px[i]]++;
        let score = 0;
        for (let k = 1; k < 16; k++) {
          if (!n[k]) continue;
          const v = p.pal[k], r = v & 255, gg = v >> 8 & 255, b = v >> 16 & 255;   // little-endian RGBA (gfx.js rgba())
          const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 510, sat = mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255));
          if (sat < 0.35 || l < 0.28 || l > 0.8) continue;
          const sc = n[k] * sat; if (sc > score) { score = sc; best = [r, gg, b]; }
        }
      }
    } catch (e) { console.error(e); }
    m.set(cls, best);
    return best;
  }
  // the overworld sprite of a person on a map: ds-mons' DSGfx.overworldPic(g, sprite) -> canvas or null (not there yet:
  // null), and its name from ds-map's DSMapSprites (the decomps' names) when that is in the page
  // the person as they stand on the map: the zone event's direction is ds-mons' (0 up, 1 down, 2 left, 3 right)
  const owPic = (sprite, dir) => picOf('overworldPic', sprite, dir >= 0 && dir <= 3 ? { dir } : {});
  const spriteName = sprite => { const g = G(), S = typeof DSMapSprites !== 'undefined' ? DSMapSprites : null, t = S && S[g.key === 'pt' ? 'pt' : 'hgss']; return (t && t[sprite]) || ''; };
  // ds-map's map bench (js/ds/maps.js), when it is in the page: a place opens there
  const mapBench = () => typeof DSMapsUI !== 'undefined' && typeof DSMapsUI.openBench === 'function';
  // opens ds-map's bench on that map; for a person, { obj } asks it to pick them (their index in the map's people), which
  // the bench does once it takes the option: until then it just opens the map
  function openMap(a) { Board.closeMenu(); DS.show('maps'); DSMapsUI.openBench(a.map, a.kind === 'person' ? { obj: a.obj } : {}); }

  // the item's icon from the ROM (ds-items' DSItems.iconCanvas), when that file is in the page
  const itIcon = v => { if (!v || typeof DSItems === 'undefined' || typeof DSItems.iconCanvas !== 'function') return ''; try { return DSItems.iconCanvas(G(), v) || ''; } catch (e) { return ''; } };

  // ---------- In battle: the items they use, how smart (and rule by rule), double battle ----------
  function battle(t, warn) {
    const g = G(), items = g.itemNames;
    const itName = v => v ? items[v] || '#' + v : T('None');
    const slots = t.items.map((v, k) => {
      const el = h('button', { class: 'bd-txt' + (v ? ' g' : ' dim'), type: 'button', 'data-item': k, title: 'Change the item' }, v ? [itIcon(v), h('bdi', { dir: 'auto' }, txt(itName(v)))] : T('None'));
      el.onclick = () => pickItem(el, v, i => save(T('Items they use') + ' ' + ltr(itName(v) + ' → ' + itName(i)), c => { c.items[k] = i; }));
      return el;
    });
    const rules = X.aiRules(t.ai), other = t.ai >>> X.AI.length;
    const short = m => { const r = X.aiRules(m).filter(x => x.on), o = m >>> X.AI.length; return !r.length && !o ? T('None') : r.length === 1 && !o ? T(r[0].name) : Tf('{n} rules', { n: r.length + (o ? 1 : 0) }); };
    const aiBtn = h('button', { class: 'bd-txt bd-pick', type: 'button', 'data-pick': 'ai', title: X.aiName(t.ai) }, txt(short(t.ai)), svg(DOWN));
    aiBtn.onclick = () => Board.menu(aiBtn, [
      ...X.aiMasks(g).slice(0, 8).map(({ mask, n }) => ({ label: X.aiName(mask), sub: Tf('{n} trainers', { n }), on: mask === t.ai,
        go: () => mask !== t.ai && save(T('How smart') + ' ' + ltr(short(t.ai) + ' → ' + short(mask)), c => { c.ai = mask; }) })),
      { sep: true }, { label: rulesOpen ? 'Hide the rules' : 'Rule by rule…', sub: rulesOpen ? '' : T('each rule on or off, here'), go: () => { rulesOpen = !rulesOpen; DS.redraw(); } }]);
    // one rule on or off: only its own bit of the 32 (the others, the game's unknown ones too, stay as they are)
    const ruleRows = rulesOpen ? h('div', { class: 'ds-tr-rules' },
      ...rules.map(r => h('div', { class: 'bd-kv', title: T(r.help) }, h('span', {}, T(r.name)),
        sw(r.on, 'ai' + r.bit, T(r.help), () => save(Tf('Rule "{r}" {s}', { r: T(r.name), s: T(r.on ? 'turned off' : 'turned on') }), c => { c.ai = (c.ai ^ (1 << r.bit)) >>> 0; })))),
      other ? h('div', { class: 'bd-say ds-tr-small' }, txt(T('Other rules of the game, kept as they are') + ': 0x' + (other << X.AI.length >>> 0).toString(16).toUpperCase())) : '') : '';
    return Board.card('In battle', '',
      warnBox(warn),
      h('div', { class: 'bd-sub' }, T('Items they use')),
      h('div', { class: 'bd-items' }, ...slots),
      h('div', { class: 'bd-kv' }, h('span', {}, T('How smart')), aiBtn),
      ruleRows,
      h('div', { class: 'bd-kv' }, h('span', {}, T('Double battle')), h('small', {}, T('2 against 2')),
        sw(t.double, 'double', T('Double battle (2 against 2)') + (X.standing(g, cur).maps.length ? ' · ' + T('the lines it shows are added, from what they say now') : ''), () => edit(T('Double battle') + ': ' + T(t.double ? 'turned off' : 'turned on'), () => {
          const c = clone(g.trainer(cur)); c.double = !t.double; g.setTrainer(cur, c);
          // on a map, the battle shows other lines (3 to 10 for a double, 0 to 2 alone): the ones missing come with it
          if (X.standing(g, cur).maps.length) addMissing(g, cur);
        }))),
      rulesOpen ? h('button', { class: 'bd-more', type: 'button', 'data-rules': '', onclick: () => { rulesOpen = false; DS.redraw(); } }, Frame.icon('x'), T('Hide the rules')) : '');
  }

  // ---------- What they say: their lines of the battle text bank, by kind ----------
  function sayCard(id) {
    const g = G(), L = X.lines(g, id);
    const show = s => s.replace(/\\[rf]/g, '\n');
    const rows = L.map(l => h('div', { class: 'ds-tl' },
      h('small', { title: T(l.help) }, T(l.label)),
      Board.textEdit('say' + l.i, l.text, { lines: 3, cls: 'ds-tl-t', show, title: T('Click to change. A new line: Enter; keep it: Ctrl+Enter or click outside.'),
        set: v => edit(T('What they say') + ' (' + T(l.label) + ')', () => X.setLine(g, l.i, v)) })));
    // the lines a person on a map would need and this trainer has not (any trainer: one on no map yet included, so
    // ds-map's + Trainer, which offers only trainers with their lines, can then place them)
    const dbl = g.trainer(id).double, want = id < X.offsets(g).length ? X.linesFor(g, id, dbl) : [];
    const add = want.length ? h('div', { class: 'bd-kv ds-tl-add' },
      h('span', {}, txt(Tf(dbl ? 'On a map, a double battle shows lines 3 to 10: {n} missing' : 'On a map, a trainer shows lines 0 to 2: {n} missing', { n: want.length }))),
      h('button', { class: 'bd-txt g', type: 'button', 'data-addlines': 'say', title: T('Each new line starts as what they say now; change it here'),
        onclick: () => edit(Tf('What they say: {n} lines added', { n: want.length }), () => X.addLines(g, id, want)) }, Frame.icon('plus'), T('Add them'))) : '';
    return Board.card('What they say', L.length ? (L.length === 1 ? T('1 line') : Tf('{n} lines', { n: L.length })) : '',
      L.length ? h('div', { class: 'ds-tls' }, ...rows) : h('div', { class: 'bd-say' }, T('No lines: this trainer says nothing in battle.')), add);
  }

  // ---------- Where they battle: the maps (links to ds-map's bench when it is there), the person on the map ----------
  function whereCard(id) {
    const g = G(), w = X.where(g), at = (w && w.get(id)) || [];
    const people = at.filter(a => a.kind === 'person'), scripts = at.filter(a => a.kind === 'script');
    // a place: a link to ds-map's map bench when it is in the page (0.7: the chip opens the map editor), text otherwise
    const bench = mapBench();
    const spot = a => h(bench ? 'button' : 'span', { class: 'bd-chip ds-tr-at', type: bench ? 'button' : null, 'data-map': a.map,
      title: (a.kind === 'person' ? Tf('Map {m}, x {x}, y {y}', { m: a.map, x: a.x, y: a.y }) : Tf('Map {m}', { m: a.map })) + (bench ? ' · ' + T('click to open the map') : ''),
      onclick: bench ? () => openMap(a) : null },
      svg(PIN), h('bdi', { dir: 'auto' }, txt(a.place || T('Map') + ' ' + a.map)),
      a.kind === 'person' ? h('small', {}, txt(a.second ? T('second of two') : a.sight ? Tf('sees {n}', { n: a.sight }) : T('does not look'))) : h('small', {}, T('in a script')),
      bench ? svg(CHEV) : '');
    const kids = [];
    if (people.length) kids.push(h('div', { class: 'bd-chips' }, ...people.map(spot)));
    // the person on the map: their overworld sprite (DSGfx.overworldPic when ds-mons has it), and its name
    const first = people.find(a => !a.second) || people[0];
    if (first) {
      const ow = owPic(first.sprite, first.dir), nm = spriteName(first.sprite);
      kids.push(h('div', { class: 'bd-kv ds-tr-ow' }, h('span', {}, T('On the map')),
        h('span', { class: 'ds-tr-owv', title: Tf('Overworld sprite {n}', { n: first.sprite }) }, ow || '', h('small', {}, txt(nm || T('Sprite') + ' ' + first.sprite)))));
    }
    if (scripts.length) kids.push(h('div', { class: 'bd-chips' }, ...scripts.map(spot)),
      h('div', { class: 'bd-say ds-tr-small' }, T('"In a script": a map\'s story starts this battle (a step on a spot, or after a talk). Read from the script bytes: less sure than a person standing there.')));
    if (!at.length) kids.push(h('div', { class: 'bd-say' }, w ? T('Not on any map, and no map\'s script was seen starting this battle.') : T('The maps of this game were not found.')));
    // as 0.7's "More" row: what they say opens under the node (0.7 sends it to the full editor, which DS's has not)
    const nl = X.lines(g, id).length;
    kids.push(h('button', { class: 'bd-more', type: 'button', 'data-say': '', onclick: () => { sayOpen = !sayOpen; refit = true; DS.redraw(); } },
      Frame.icon(sayOpen ? 'x' : 'plus'), T(sayOpen ? 'Hide what they say' : 'More'),
      h('small', {}, sayOpen ? '' : nl ? T('what they say in battle') + ' · ' + (nl === 1 ? T('1 line') : Tf('{n} lines', { n: nl })) : T('what they say in battle'))));
    const n = new Set(at.map(a => a.place)).size;
    return Board.card('Where they battle', n ? (n === 1 ? T('1 place') : Tf('{n} places', { n })) : '', ...kids);
  }

  // ---------- the team: a head (count, the two switches, warnings), one card per Pokémon, and Add ----------
  function teamHead(t, warn) {
    const g = G(), own = t.moves, held = t.held;
    return h('div', { class: 'bd-tm-head' },
      h('div', { class: 'bd-tm-ht' }, h('b', {}, T('Team')), h('small', {}, txt(ltr(t.team.length + '/6'))),
        h('span', { class: 'bd-tm-tg' }, h('span', {}, T('Moves chosen here')),
          sw(own, 'moves', T('Choose their moves (otherwise: the moves they would know at that level)'), () => save(T(own ? 'Moves by level' : 'Moves chosen here'),
            c => { c.moves = !own; for (const p of c.team) p.moves = own ? null : X.movesAt(g, p.species, p.level); }))),
        h('span', { class: 'bd-tm-tg' }, h('span', {}, T('Held items')),
          sw(held, 'items', T('Pokémon hold items'), () => save(T(held ? 'No held items' : 'Held items'), c => { c.held = !held; if (held) for (const p of c.team) p.item = 0; })))),
      warnBox(warn));
  }
  function member(t, i) {
    const g = G(), m = t.team[i], sp = m.species, n = t.team.length, mv = g.moveNames, items = g.itemNames, types = g.types;
    const ok = sp > 0 && sp < g.monCount, info = ok ? g.mon(sp) : null;
    const pic = (ok && picOf('monPic', sp, m.form)) || h('span', { class: 'ds-tr-no' }, txt('#' + String(sp).padStart(3, '0')));
    const goEl = h('button', { class: 'bd-tm-go', type: 'button', 'data-sp': sp, title: 'Open this Pokémon', disabled: !ok, onclick: () => DS.open('pokemon', sp) }, pic, h('span', { class: 'go' }, svg(CHEV)));
    const team = (what, fn) => save(what, c => fn(c.team, c));
    const spBtn = h('button', { class: 'bd-txt g bd-tm-sp', type: 'button', 'data-pick': 'sp' + i, title: 'Change the Pokémon' }, h('bdi', { dir: 'auto' }, txt(mon(sp))), svg(DOWN));
    spBtn.onclick = () => pickMon(spBtn, sp, v => team(T('Team') + ' ' + ltr(mon(sp) + ' → ' + mon(v)), (tm, c) => { tm[i].species = v; tm[i].form = 0; if (c.moves) tm[i].moves = X.movesAt(g, v, tm[i].level); }));
    const tp = k => k >= 0 ? h('span', { class: 'bd-tp', style: { background: TYPE_COLORS[k] || '#666' } }, txt(types[k] || '?')) : '';
    const lv = Board.numEdit('lv' + i, m.level, { min: 1, max: 100, title: 'The level',
      set: (c, o) => team(mon(sp) + ' ' + T('Lv') + ' ' + ltr(o + ' → ' + c), tm => { tm[i].level = c; }), next: back => 'lv' + ((i + (back ? n - 1 : 1)) % n) });
    // moves: their own, or the four the game gives at that level, greyed; picking one gives the whole team moves of its own
    const own = t.moves, list = own && m.moves ? m.moves : X.movesAt(g, sp, m.level);
    const mvs = list.map((v, k) => {
      const el = h('button', { class: 'bd-txt' + (v ? '' : ' dim'), type: 'button', 'data-mv': i + '_' + k, title: own ? 'Change the move' : 'Learned by level: the game picks these. Choosing one gives the whole team moves of its own.' },
        v ? h('bdi', { dir: 'auto' }, txt(mv[v] || '#' + v)) : '—');
      el.onclick = () => pickMove(el, v, nv => {
        const okd = team(mon(sp) + ': ' + ltr((mv[v] || '—') + ' → ' + (mv[nv] || '—')), (tm, c) => {
          if (!c.moves) { c.moves = true; tm.forEach(x => { x.moves = X.movesAt(g, x.species, x.level); }); }
          tm[i].moves[k] = nv;
        });
        if (okd && !own) toast(T('This team now has moves of its own; the others keep the moves they knew at their level.'));
      });
      return el;
    });
    // held item; the first one given lets the whole team hold items
    const it = t.held ? m.item : 0;
    const itBtn = h('button', { class: 'bd-txt' + (it ? ' g' : ' dim'), type: 'button', 'data-held': i, title: t.held ? 'Change the item' : 'No held items in this team: choosing one lets the team hold items' },
      it ? [itIcon(it), h('bdi', { dir: 'auto' }, txt(items[it] || '#' + it))] : T('None'));
    itBtn.onclick = () => pickItem(itBtn, it, v => team(mon(sp) + ' ' + T('Holds') + ' ' + ltr((it ? items[it] : T('None')) + ' → ' + (v ? items[v] : T('None'))),
      (tm, c) => { if (!c.held) { c.held = true; tm.forEach(x => { x.item = 0; }); } tm[i].item = v; }));
    const iv = Board.numEdit('iv' + i, m.iv, { min: 0, max: 255, title: '0 = weakest, 255 = strongest (all its hidden strengths)',
      set: (c, o) => team(mon(sp) + ' ' + T('Strength') + ' ' + ltr(o + ' → ' + c), tm => { tm[i].iv = c; }) });
    const move = d => () => team(T('Order') + ': ' + mon(sp) + ' ' + ltr((i + 1) + ' → ' + (i + 1 + d)), tm => { tm.splice(i + d, 0, tm.splice(i, 1)[0]); });
    const ord = h('span', { class: 'bd-tm-ord' },
      i > 0 ? h('button', { class: 'bd-x', type: 'button', 'data-ord': 'up' + i, title: 'Move up', onclick: move(-1) }, svg(UP)) : '',
      i < n - 1 ? h('button', { class: 'bd-x', type: 'button', 'data-ord': 'down' + i, title: 'Move down', onclick: move(1) }, svg(DOWN)) : '',
      n > 1 ? h('button', { class: 'bd-x', type: 'button', 'data-ord': 'x' + i, title: 'Remove', onclick: () => team(Tf('{move} removed', { move: mon(sp) }), tm => { tm.splice(i, 1); }) }, Frame.icon('x')) : '');
    // HeartGold / SoulSilver: the second byte sets the gender (low 4 bits) and the ability (high 4 bits)
    let hg = '';
    if (g.key !== 'pt' && info) {
      const gen = m.abil & 15, ab = m.abil >> 4, abl = g.abilities;
      const abName = k => k === 1 ? abl[info.ab1] || '—' : k === 2 ? (info.ab2 ? abl[info.ab2] : abl[info.ab1]) || '—' : T('Any');
      const genBtn = h('button', { class: 'bd-txt bd-pick' + (gen ? '' : ' dim'), type: 'button', 'data-gen': i, title: 'Gender' }, txt(T(GENDER[gen] || '#' + gen)), svg(DOWN));
      genBtn.onclick = () => Board.menu(genBtn, GENDER.map((l, k) => ({ label: l, sub: k ? '' : T('the game picks'), on: k === gen, go: () => k !== gen && team(mon(sp) + ' ' + T('Gender') + ' ' + ltr(T(GENDER[gen] || '#' + gen) + ' → ' + T(l)), tm => { tm[i].abil = (tm[i].abil & 0xF0) | k; }) })));
      const abBtn = h('button', { class: 'bd-txt bd-pick' + (ab ? ' g' : ' dim'), type: 'button', 'data-ab': i, title: 'Ability' }, h('bdi', { dir: 'auto' }, txt(abName(ab))), svg(DOWN));
      abBtn.onclick = () => Board.menu(abBtn, [0, 1, 2].filter(k => k < 2 || info.ab2).map(k => ({ label: abName(k), game: k > 0, sub: k ? Tf('ability {n}', { n: k }) : T('the game picks'), on: k === ab,
        go: () => k !== ab && team(mon(sp) + ' ' + T('Ability') + ' ' + ltr(abName(ab) + ' → ' + abName(k)), tm => { tm[i].abil = (tm[i].abil & 15) | (k << 4); }) })));
      hg = h('div', { class: 'bd-tm-ft' }, h('span', {}, T('Ability')), abBtn, h('span', { class: 'bd-tm-iv' }, T('Gender')), genBtn);
    }
    return h('div', { class: 'bd-card bd-tm', 'data-slot': i },
      goEl,
      h('div', { class: 'bd-tm-b' },
        h('div', { class: 'bd-tm-top' }, spBtn, h('span', { class: 'bd-tm-tps' }, info ? tp(info.type1) : '', info && info.type2 !== info.type1 ? tp(info.type2) : ''), h('span', { class: 'bd-tm-lv' }, T('Lv'), lv)),
        h('div', { class: 'bd-tm-mv' + (own ? '' : ' auto') }, ...mvs),
        h('div', { class: 'bd-tm-ft' }, h('span', {}, T('Holds')), itBtn, h('span', { class: 'bd-tm-iv' }, T('Strength')), iv, ord),
        hg));
  }
  function addTile(t) {
    if (t.team.length >= 6) return null;
    const g = G(), el = h('button', { class: 'bd-add dashed bd-tm-add', type: 'button' }, Frame.icon('plus'), T('Add a Pokémon'));
    el.onclick = () => pickMon(el, 0, v => {
      const last = t.team[t.team.length - 1], level = last ? last.level : 5;
      Board.next('lv' + t.team.length);                                // the new one is the last: its level opens to be typed
      save(Tf('{move} added', { move: mon(v) }), c => { c.team.push({ iv: last ? last.iv : 0, abil: 0, level, species: v, form: 0, item: 0, moves: c.moves ? X.movesAt(g, v, level) : null, seal: 0 }); });
    });
    return el;
  }

  // ---------- every time you meet them: a strip over the board, and the versions of this battle (one per starter) ----------
  function meetStrip(id) {
    const g = G(), mt = X.meetings(g).get(id); if (!mt) return null;
    const enc = mt.m.enc, ci = mt.i, w = X.where(g);
    const place = e => { for (const s of e.slots) { const a = w && (w.get(s.id) || [])[0]; if (a) return a.place || T('Map') + ' ' + a.map; } return ''; };
    // to another meeting: the version with the same starter as the one open now
    const goTo = e => { const s = e.slots.find(x => x.v === mt.v) || e.slots[0]; if (s.id !== cur) go(s.id); };
    const row = h('div', { class: 'bd-chs' });
    enc.forEach((e, k) => {
      const wide = Math.abs(k - ci) <= 2, on = k === ci, lv = ltr(T('Lv') + ' ' + e.lvl);
      const p = e.same ? T('Same team') : place(e) || (e.seeker ? T('Vs. Seeker') : k ? T('Rematch') : '');
      const tip = (e.seeker ? T('Vs. Seeker rematch') + ' · ' : '') + (e.same ? T('the team of the battle before') + ' · ' : '') + (p ? p + ' · ' : '') + lv;
      if (k) row.append(h('span', { class: 'bd-ch-ar' }, svg(CHEV)));
      row.append(h('button', { class: 'bd-ch' + (on ? ' on' : '') + (wide ? '' : ' dot'), type: 'button', 'data-meet': k, title: tip, onclick: () => goTo(e) },
        h('span', { class: 'no' }, txt(k + 1)), wide && p ? h('bdi', { dir: 'auto', class: 't' }, txt(p)) : '', wide ? h('small', {}, txt(lv)) : ''));
    });
    const el = h('div', { class: 'bd-meet' }, h('div', { class: 'bd-meet-h' }, h('b', {}, T('Every time you meet them')), h('small', {}, txt(Tf('{n} battles', { n: enc.length })))), row);
    const here = enc[ci];
    if (here.slots.length > 1) el.append(h('div', { class: 'bd-meet-v' }, h('span', { class: 'lab' }, T('Their starter')),
      ...here.slots.map(s => h('button', { class: 'bd-ver' + (s.id === cur ? ' on' : ''), type: 'button', 'data-ver': s.id, title: '#' + s.id, onclick: () => { if (s.id !== cur) go(s.id); } },
        picOf('monIcon', s.v, 0) || '', h('bdi', { dir: 'auto' }, txt(mon(s.v)))))));
    return el;
  }

  // ---------- the context pill: View, the filter, Find ----------
  function viewSeg() {
    const v = DS.view('trainers'), set = (to, m) => {
      delete DS.peekView.trainers; DS.views.trainers = to; if (m) mode = m;
      try { localStorage.setItem(VIEWS_KEY, JSON.stringify(DS.views)); } catch (e) { /* private mode */ }
      DS.show('trainers');
    };
    return [h('span', { class: 'lab' }, T('View')), h('div', { class: 'seg' },
      h('button', { class: v === 'card' ? 'on' : '', title: 'One trainer at a time, with everything about them', onclick: () => set('card', 'board') }, Frame.icon('board'), T('Board')),
      h('button', { class: v === 'table' ? 'on' : '', title: 'All of them in rows: compare, sort, change many at once', onclick: () => set('table') }, Frame.icon('table'), T('Table')))];
  }
  function finder() {
    const g = G(); let first = 0;
    const inp = DataTable.find('', q => {
      q = q.trim().toLowerCase().replace(/^#/, ''); first = 0;
      if (!q) { Board.closeMenu(); return; }
      const w = X.where(g), hits = [];
      for (let id = 1; id < g.trainerCount && hits.length < 12; id++) {
        if (!(g.trainerName(id) || '').trim()) continue;        // as 0.7: a slot with no name is not a trainer to find
        const lb = label(id);
        if (lb.toLowerCase().includes(q) || String(id) === q || (w && (w.get(id) || []).some(a => (a.place || '').toLowerCase().includes(q)))) hits.push(id);
      }
      first = hits[0] || 0;
      Board.menu(inp, hits.map(id => ({ label: plain(id) || '#' + id, game: true, pic: figOf(g.t.trdata.get(id)[1]), end: '#' + id, go: () => go(id) })), { focus: false });
    });
    inp.placeholder = T('Name, class, # or place…');
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && first) { e.preventDefault(); Board.closeMenu(); go(first); } });
    return inp;
  }
  function context(id) {
    const g = G(), seg = h('div', { class: 'seg' }, ...FILTERS.map(([k, l]) => h('button', { class: filter === k ? 'on' : '', 'data-filter': k, onclick: () => {
      filter = k; const list = ids(k);
      if (list.length && !list.includes(id)) go(list[0]); else DS.show('trainers');
    } }, T(l))));
    // as 0.7's pill: the filters, Find, and the difficulty curve (on All trainers); no count here
    DSFrame.context([...viewSeg(), DataTable.dv(), X.where(g) ? seg : null, X.where(g) ? DataTable.dv() : null, finder(),
      ...(hasAll() ? [DataTable.dv(), h('button', { 'data-curve': '', title: T('The strongest level of every trainer, in story order'), onclick: () => { mode = 'all'; DSTrsBoard.setCurve(true); } }, T('Difficulty along the story'))] : [])]);
  }

  // ---------- the ladder: Game · All trainers · Trainer · Editor ----------
  const hasAll = () => typeof DSTrsBoard !== 'undefined';
  const steps = on => [
    { name: 'Game', go: () => DS.show('home') },
    { name: 'All trainers', on: on === 'all', off: !hasAll(), why: 'Not built yet', go: () => { mode = 'all'; DS.show('trainers'); } },
    { name: 'Trainer', on: on === 'board', go: () => { mode = 'board'; DS.show('trainers'); } },
    { name: 'Editor', on: on === 'editor', title: T('Every field of this trainer, as a form'), go: () => { mode = 'editor'; DS.show('trainers'); } }];
  const fixedLadder = () => h('div', { class: 'bd-ladder-fixed' }, Board.ladder(steps('editor'), null));

  // ---------- the board of one trainer ----------
  function render(root, id) {
    const g = G();
    if (!(id >= 1 && id < g.trainerCount)) id = 1;
    cur = id; DS.sel.trainers = id;
    Board.closeMenu();
    context(id);
    const host = h('div', { class: 'bd-host' }); root.append(host);
    B = P.open(host, g.name + ':' + id);
    const t = g.trainer(id);
    // warnings pinned to what causes them
    const bw = [], tw = [];
    if (t.double && t.team.length < 2) bw.push(T('A double battle needs at least 2 Pokémon.'));
    // a trainer who stands on a map: the people and lines their battle needs (DSTrainers.standing, ds-map's rules)
    const st = X.standing(g, id), pl = m => m.place || T('Map') + ' ' + m.map;
    for (const m of st.alone) bw.push(Tf('On {place} only one of the two people of this double battle stands: the game crashes when they spot the player. Add the other in the map editor (+ Trainer).', { place: pl(m) }));
    for (const m of st.extra) bw.push(Tf('{place} has a second person for this trainer (a double battle\'s partner), but this is a single battle.', { place: pl(m) }));
    if (st.missing.length) bw.push(h('div', {}, txt(Tf(t.double ? 'On a map, a double battle shows the lines of both people (kinds 3 to 10): {n} of them are missing.' : 'On a map, a trainer shows lines 0 to 2 (before, beaten, after): {n} of them are missing.', { n: st.missing.length })),
      id < X.offsets(g).length ? h('button', { class: 'bd-txt g', type: 'button', 'data-addlines': '', title: T('Each new line starts as what they say now; change it under "What they say"'),
        onclick: () => { edit(Tf('What they say: {n} lines added', { n: st.missing.length }), () => addMissing(g, id)); sayOpen = refit = true; DS.redraw(); } }, Frame.icon('plus'), T('Add them')) : ''));
    if (!t.team.length) tw.push(T('No Pokémon: this battle would not start.'));
    const oc = hasAll() ? DSTrsBoard.onCurve(id) : null;
    if (oc && oc.off) tw.push(Tf('Their strongest Pokémon is level {n}; about {e} is usual here in the story.', { n: oc.y, e: oc.exp }));
    const nd = node(id, t); B.put(nd, 0, 0);
    const rc = ringOf(t.cls);
    if (rc) { nd.style.setProperty('--ring', 'rgb(' + rc.join(',') + ')'); nd.style.setProperty('--ring-rgb', rc.join(',')); }
    const box = { x: 0, y: 0, w: nd.offsetWidth, h: nd.offsetHeight };
    const start = [battle(t, bw), whereCard(id)];
    const mems = t.team.map((m, i) => member(t, i)), end = [teamHead(t, tw), ...mems, addTile(t)].filter(Boolean);
    // both columns are centred on the node when they are taller than it
    const tall = (els, gap) => els.reduce((a, el) => { B.world.append(el); return a + el.offsetHeight + gap; }, -gap);
    const hs = tall(start, 18), he = tall(end, 12);
    B.column('start', start, box, 18, Math.min(0, (box.h - hs) / 2));
    B.column('end', end, box, 12, Math.min(0, (box.h - he) / 2));
    // what they say: under the node, between the two columns, once "More" opened it
    const say = sayOpen ? sayCard(id) : null;
    if (say) B.row('below', [say], box);
    for (const c of start) B.link(c, nd);
    if (say) B.link(say, nd);
    for (const c of mems) B.link(c, nd, 'relation', rc ? 'rgb(' + rc.join(',') + ')' : 'var(--acc)');
    // over everything: every time you meet them, centred on the node
    const ms = meetStrip(id);
    if (ms) { B.world.append(ms); const top = Math.min(0, (box.h - hs) / 2, (box.h - he) / 2); B.put(ms, (box.w - ms.offsetWidth) / 2, top - ms.offsetHeight - 36); }
    B.view.append(Board.ladder(steps('board'), B));
    Board.show(B);
    if (refit) { refit = false; B.fit(null); }        // "More" opened or closed what they say: show the whole board again
  }

  // ---------- into the DS app (loaded after js/ds/app.js) ----------
  const old = DS.screens.trainers, oldSwitch = DS.viewSwitch, oldOpen = DS.open;
  DS.screens.trainers = function (root) {
    if (this.view('trainers') === 'table') { old.call(this, root); return; }
    if (mode === 'editor') { old.call(this, root); root.append(fixedLadder()); return; }
    if (mode === 'all' && hasAll()) { DSTrsBoard.render(root, { go, steps, viewSeg, ids, get filter() { return filter; }, setFilter: k => { filter = k; } }); return; }
    render(root, this.sel.trainers);
  };
  DS.viewSwitch = function (p) { return p === 'trainers' ? viewSeg() : oldSwitch.call(this, p); };
  DS.open = function (place, id) { if (place === 'trainers') mode = 'board'; return oldOpen.call(this, place, id); };

  // ---------- a small card of one trainer, for other screens (ds-map's People & doors) ----------
  // The class picture, class and name, what they say when they see you, the team in short, and a button that opens their
  // board (o.open replaces it). null for a number out of range.
  function mini(id, o = {}) {
    const g = G(), b = g && X.brief(g, id); if (!b) return null;
    const open = o.open || (() => DS.open('trainers', id));
    return h('div', { class: 'bd-card ds-trm', 'data-tr': id },
      h('div', { class: 'ds-trm-pic' }, figOf(b.cls) || svg(PERSON)),
      h('div', { class: 'ds-trm-tx' },
        h('small', { class: 'ds-trm-k' }, T('Trainer'), txt(' · ' + ltr('#' + id)), b.double ? txt(' · ' + T('Double battle')) : ''),
        h('bdi', { class: 'ds-trm-n', dir: 'auto' }, txt(b.label || '#' + id)),
        b.line ? h('div', { class: 'ds-trm-say' }, h('bdi', { dir: 'auto' }, txt('“' + b.line + '”'))) : '',
        h('small', { class: 'ds-trm-t' }, txt((b.n === 1 ? T('1 Pokémon') : Tf('{n} Pokémon', { n: b.n })) + (b.n ? ' · ' + ltr(T('up to Lv') + ' ' + b.lvl) : ''))),
        h('button', { class: 'bd-btn', type: 'button', 'data-open-tr': id, onclick: open }, Frame.icon('board'), T('Open the trainer'))));
  }

  return { render, ids, label, go, steps, viewSeg, mini, get board() { return B; }, get mode() { return mode; } };
})();
