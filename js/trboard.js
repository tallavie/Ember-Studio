// Cast › Trainers as a board (spec 5.1): one trainer as a node (the battle picture, name, class, number), "In battle"
// and "Where they battle" on the start side, the team on the end side - one small card per Pokémon, linked to the
// trainer. Everything is edited in place and each change is one History step named after the trainer. What the board
// does not show (what they say, how far they see, the person on the map, the smartness rules one by one, the
// difficulty curve, drawing the picture) is in the full editor, the ladder's last stop.
'use strict';

const TrBoard = (() => {
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const A = () => TrainersTab._api, PA = () => PokemonTab._api, R = () => App.rom, L = () => App.getLists();
  const ltr = s => '⁦' + s + '⁩';          // numbers and arrows keep their order in Hebrew ("12 → 14")
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };
  const CHEV = '<svg class="i" viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5"/></svg>';
  const DOWN = '<svg class="i" viewBox="0 0 16 16"><path d="m4.5 6.5 3.5 3.5 3.5-3.5"/></svg>';
  const UP = '<svg class="i" viewBox="0 0 16 16"><path d="m4.5 9.5 3.5-3.5 3.5 3.5"/></svg>';
  const FILTERS = [['map', 'On the maps'], ['leader', 'Leaders & Elite Four'], ['rival', 'Rival'], ['all', 'All'], ['unused', 'Free slots']];

  const P = Board.keeper();
  let B = null, nav = null, cur = 0;
  // the trainer as the game calls them ("LEADER BROCK"), and the start of every History step about them
  const label = id => TrainersTab.label(id);
  const prefix = id => 'Trainers · ' + label(id);
  const mon = sp => L().species[sp] || '#' + sp;
  // an edit: one History step with the trainer's name, then the board drawn again (it keeps where it was looking)
  function edit(what, fn) {
    try { History.step(prefix(cur) + ': ' + what, fn); } catch (e) { toast(e.message, 'err'); }
    nav.rerender();
  }
  // a change to the team: fn changes a copy of it and may return new flags (bit 1: moves of their own, bit 2: held items)
  function team(what, fn) {
    edit(what, () => {
      const t = A().info(cur), tm = t.team.map(m => ({ iv: m.iv, lvl: m.lvl, sp: m.sp, item: m.item, moves: m.moves ? m.moves.slice() : null }));
      const f = fn(tm, t.flags);
      A().writeTeam(cur, tm, f == null ? t.flags : f);
    });
  }
  // a copy of a cached picture, drawn w pixels wide
  const scaled = (cv, w) => { if (!cv) return h('span'); const c = h('canvas', { width: cv.width, height: cv.height, class: 'pixel' }); c.getContext('2d').drawImage(cv, 0, 0); c.style.width = c.style.height = w + 'px'; return c; };
  const warnBox = list => list.length ? h('div', { class: 'bd-warn' }, Frame.icon('warn'), h('span', {}, ...list.map(w => h('div', {}, txt(w))))) : '';
  const sw = (on, key, title, go) => h('button', { class: 'bd-sw' + (on ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(on), 'data-sw': key, title, onclick: go });

  // the trainers of the filter on the context pill (the one before / the next one go through them)
  const inFilter = () => A().ids(A().filter);
  function stepTo(id, dir) {
    const ids = inFilter(); if (!ids.length) return id;
    const k = ids.indexOf(id);
    if (k < 0) return (dir > 0 ? ids.find(x => x > id) : [...ids].reverse().find(x => x < id)) || ids[dir > 0 ? 0 : ids.length - 1];
    return ids[(k + dir + ids.length) % ids.length];
  }

  // menus of the game's lists
  function pickItem(el, v, go) {
    const items = L().items;
    Board.menu(el, [{ label: 'None', on: !v, go: () => v && go(0) }, { sep: true },
      ...items.map((x, i) => i && x && !/^\?+$/.test(x.trim()) ? { label: x, game: true, on: i === v, go: () => i !== v && go(i) } : null).filter(Boolean)], { find: true });
  }
  function pickMove(el, v, go) {
    const mv = L().moves, TC = PA().TYPE_COLORS;
    Board.menu(el, [{ label: 'None', on: !v, go: () => v && go(0) }, { sep: true },
      ...mv.map((n, m) => m && n ? (() => { const i = PA().moveInfo(m); return { label: n, game: true, dot: i ? TC[i.type] : null, end: i && i.power > 1 ? i.power : '', on: m === v, go: () => m !== v && go(m) }; })() : null).filter(Boolean)], { find: true });
  }
  function pickMon(el, v, go) {
    const items = [];
    for (let s = 1; s < App.game.speciesCount; s++) if (PA().valid(s)) items.push({ label: mon(s), game: true, end: '#' + String(PA().dexNum(s) || s).padStart(3, '0'), find: mon(s) + ' ' + s, on: s === v, go: () => s !== v && go(s) });
    Board.menu(el, items, { find: true });
  }

  // ---------- the node: battle picture, name, number, class, buttons ----------
  function node(id, t) {
    const cls = Objects.classNames(), d = A().picData(t.pic), ring = d ? Board.ring(d) : null;
    const tile = h('button', { class: 'bd-tile bd-tile-btn', type: 'button', title: 'Edit the picture', onclick: () => nav.editor({ editPic: true }) }, scaled(A().picCanvas(t.pic), 256));
    const nm = Board.textEdit('name', t.name, { cls: 'bd-name g', max: 11, title: 'Click to rename',
      set: v => edit(Tf('Name {a}', { a: ltr(t.name + ' → ' + v) }), () => Objects.setTrainerName(id, v)) });
    const clsBtn = h('button', { class: 'bd-type bd-cls', type: 'button', title: 'Change the class (its picture, music and smartness come with it)' }, h('bdi', { dir: 'auto' }, txt(cls[t.cls] || '#' + t.cls)), svg(DOWN));
    clsBtn.onclick = () => Board.menu(clsBtn, cls.map((c, i) => c && c.trim() ? { label: c, game: true, on: i === t.cls,
      go: () => i !== t.cls && edit(T('Class') + ' ' + ltr((cls[t.cls] || '#' + t.cls) + ' → ' + c), () => Objects.setClass(id, i)) } : null).filter(Boolean), { find: true });
    const at = A().where(id);
    const more = h('button', { class: 'bd-btn sq', type: 'button', title: 'More' }, '⋯');
    more.onclick = () => Board.menu(more, [
      { label: 'Full editor', sub: T('what they say, how far they see, the person on the map'), go: () => nav.editor() },
      { label: 'Edit the picture', go: () => nav.editor({ editPic: true }) },
      ...(at.length ? [{ label: 'Show on the map', go: () => MapsTab.api.open(at[0].g, at[0].n, { kind: 'obj', i: at[0].i }) }] : []),
      { label: 'Difficulty along the story', go: () => nav.editor({ curve: true }) },
    ]);
    const el = h('div', { class: 'bd-node', 'data-tr': id },
      tile, h('div', { class: 'bd-nmrow' }, nm),
      h('div', { class: 'bd-idrow' },
        h('button', { class: 'bd-step-btn', type: 'button', title: 'The one before', onclick: () => nav.go(stepTo(id, -1)) }, svg(CHEV)),
        h('span', { class: 'bd-dex' }, txt('#' + id)),
        h('button', { class: 'bd-step-btn', type: 'button', title: 'The next one', onclick: () => nav.go(stepTo(id, 1)) }, svg(CHEV)),
        clsBtn),
      h('div', { class: 'bd-acts' },
        h('button', { class: 'bd-btn', type: 'button', onclick: () => Frame.historyOf(prefix(id), label(id)) }, Frame.icon('hist'), T('History of this trainer')),
        more));
    if (ring) { el.style.setProperty('--ring', 'rgb(' + ring.join(',') + ')'); el.style.setProperty('--ring-rgb', ring.join(',')); }
    return el;
  }

  // ---------- In battle: the items they use, how smart, music, double battle, female ----------
  function battle(id, t, warn) {
    const r = R(), b = t.b, items = L().items, MUSIC = A().MUSIC, PRE = A().AI_PRESETS;
    const itName = v => v ? items[v] || '#' + v : T('None');
    const slots = t.items.map((v, k) => {
      const el = h('button', { class: 'bd-txt' + (v ? ' g' : ' dim'), type: 'button', 'data-item': k, title: 'Change the item' }, v ? h('bdi', { dir: 'auto' }, txt(itName(v))) : T('None'));
      el.onclick = () => pickItem(el, v, i => edit(T('Items they use') + ' ' + ltr(itName(v) + ' → ' + itName(i)), () => r.w16(b + 16 + k * 2, i)));
      return el;
    });
    const pre = PRE.find(p => p[0] === t.ai), aiName = pre ? T(pre[1]) : T('Custom');
    const aiBtn = h('button', { class: 'bd-txt bd-pick', type: 'button', 'data-pick': 'ai', title: 'How smart they are' }, txt(aiName), svg(DOWN));
    aiBtn.onclick = () => Board.menu(aiBtn, [...PRE.map(([v, l]) => ({ label: l, on: v === t.ai, go: () => v !== t.ai && edit(T('How smart') + ' ' + ltr(aiName + ' → ' + T(l)), () => r.w32(b + 28, v)) })),
      { sep: true }, { label: 'Rule by rule…', sub: T('in the full editor'), go: () => nav.editor() }]);
    const muBtn = h('button', { class: 'bd-txt bd-pick', type: 'button', 'data-pick': 'music', title: 'Music when they see you' }, txt(T(MUSIC[t.music] || '#' + t.music)), svg(DOWN));
    muBtn.onclick = () => Board.menu(muBtn, MUSIC.map((m, i) => ({ label: m, on: i === t.music,
      go: () => i !== t.music && edit(T('Music') + ' ' + ltr(T(MUSIC[t.music] || '#' + t.music) + ' → ' + T(m)), () => r.w8(b + 2, (r.u8[b + 2] & 0x80) | i)) })));
    return Board.card('In battle', '',
      warnBox(warn),
      h('div', { class: 'bd-sub' }, T('Items they use')),
      h('div', { class: 'bd-items' }, ...slots),
      h('div', { class: 'bd-kv' }, h('span', {}, T('How smart')), aiBtn),
      h('div', { class: 'bd-kv' }, h('span', {}, T('Music')), muBtn),
      h('div', { class: 'bd-kv' }, h('span', {}, T('Double battle')), h('small', {}, T('2 against 2')),
        sw(t.double, 'double', T('Double battle (2 against 2)'), () => edit(T('Double battle') + ': ' + T(t.double ? 'turned off' : 'turned on'), () => r.w32(b + 24, t.double ? 0 : 1)))),
      h('div', { class: 'bd-kv' }, h('span', {}, T('Female trainer')), h('small', {}, T('pink name in battle')),
        sw(t.female, 'female', T('Female trainer (pink name in battle)'), () => edit(T('Female trainer') + ': ' + T(t.female ? 'turned off' : 'turned on'), () => r.w8(b + 2, (r.u8[b + 2] & 0x7F) | (t.female ? 0 : 0x80))))));
  }

  // ---------- Where they battle: the maps, the battle picture; the rest in the full editor ----------
  function whereCard(id, t) {
    const at = A().where(id), users = A().picUsers(t.pic), N = A().PIC_COUNT;
    const pin = () => App.navIcon ? h('span', { class: 'nav-ic' }, App.navIcon('maps')) : '';
    const picBtn = h('button', { class: 'bd-txt bd-pick', type: 'button', 'data-pick': 'pic', title: 'Choose another picture…' }, txt('#' + t.pic), svg(DOWN));
    picBtn.onclick = () => Board.menu(picBtn, Array.from({ length: N }, (_, i) => ({ label: T('Picture') + ' ' + i, find: String(i), pic: scaled(A().picCanvas(i), 24), on: i === t.pic,
      go: () => i !== t.pic && edit(T('Battle picture') + ' ' + ltr(t.pic + ' → ' + i), () => R().w8(t.b + 3, i)) })), { find: true });
    // no person on a map, but a battle a map's script starts (the rival: a trigger, the professor's lab after the starter)
    const by = at.length ? [] : A().battleMaps(id), n = at.length || by.length;
    return Board.card('Where they battle', n ? (n === 1 ? T('1 map') : Tf('{n} maps', { n })) : '',
      at.length ? h('div', { class: 'bd-chips' }, ...at.map(a => Board.chip(A().mapLabel(a.g, a.n), () => MapsTab.api.open(a.g, a.n, { kind: 'obj', i: a.i }), pin())))
        : by.length ? h('div', {}, h('div', { class: 'bd-chips' }, ...by.map(a => Board.chip(A().mapLabel(a.g, a.n), () => MapsTab.api.open(a.g, a.n), pin()))),
          h('div', { class: 'bd-say' }, T("The battle starts from the map's story (a step on a spot, or after a talk), not from a person standing there.")))
        : h('div', { class: 'bd-say' }, T('Not on any map: a free slot. New trainers placed in the map editor use these.')),
      h('div', { class: 'bd-kv' }, h('span', {}, T('Battle picture')), users > 1 ? h('small', {}, Tf('{n} trainers use it', { n: users })) : '', picBtn),
      h('button', { class: 'bd-more', type: 'button', onclick: () => nav.editor() }, Frame.icon('plus'), T('More'), h('small', {}, T('what they say, how far they see, the person on the map'))));
  }

  // ---------- the team: a head (count, the two switches, warnings), one card per Pokémon, and Add ----------
  function teamHead(t, warn) {
    const own = !!(t.flags & 1), held = !!(t.flags & 2);
    return h('div', { class: 'bd-tm-head' },
      h('div', { class: 'bd-tm-ht' }, h('b', {}, T('Team')), h('small', {}, txt(ltr(t.team.length + '/6'))),
        h('span', { class: 'bd-tm-tg' }, h('span', {}, T('Moves chosen here')),
          sw(own, 'moves', T('Choose their moves (otherwise: the moves they would know at that level)'), () => team(T(own ? 'Moves by level' : 'Moves chosen here'),
            (tm, f) => { tm.forEach(x => { x.moves = own ? null : A().movesAt(x.sp, x.lvl); }); return own ? f & ~1 : f | 1; }))),
        h('span', { class: 'bd-tm-tg' }, h('span', {}, T('Held items')),
          sw(held, 'items', T('Pokémon hold items'), () => team(T(held ? 'No held items' : 'Held items'),
            (tm, f) => { if (held) tm.forEach(x => { x.item = 0; }); return held ? f & ~2 : f | 2; })))),
      warnBox(warn));
  }
  function member(t, i) {
    const m = t.team[i], sp = m.sp, n = t.team.length, mv = L().moves, items = L().items, types = L().types, TC = PA().TYPE_COLORS;
    const ok = sp > 0 && sp < App.game.speciesCount, pb = ok ? PA().base(sp) : -1, t1 = ok ? R().u8[pb + 6] : -1, t2 = ok ? R().u8[pb + 7] : -1;
    const pic = ok ? PA().picture(sp, 'front', false) : null;
    const go = h('button', { class: 'bd-tm-go', type: 'button', 'data-sp': sp, title: 'Open its board', disabled: !ok, onclick: () => { PokemonTab.select(sp); App.show('pokemon'); } },
      pic ? PA().spriteCanvas(pic.px, pic.pal, 64, 64, 1) : '', h('span', { class: 'go' }, svg(CHEV)));
    const spBtn = h('button', { class: 'bd-txt g bd-tm-sp', type: 'button', 'data-pick': 'sp' + i, title: 'Change the Pokémon' }, h('bdi', { dir: 'auto' }, txt(mon(sp))), svg(DOWN));
    spBtn.onclick = () => pickMon(spBtn, sp, v => team(T('Team') + ' ' + ltr(mon(sp) + ' → ' + mon(v)), tm => { tm[i].sp = v; if (tm[i].moves) tm[i].moves = A().movesAt(v, tm[i].lvl); }));
    const tp = k => k >= 0 ? h('span', { class: 'bd-tp', style: { background: TC[k] || '#666' } }, txt(types[k] || '?')) : '';
    const lv = Board.numEdit('lv' + i, m.lvl, { min: 1, max: 100, title: 'The level',
      set: (c, o) => team(mon(sp) + ' ' + T('Lv') + ' ' + ltr(o + ' → ' + c), tm => { tm[i].lvl = c; }), next: back => 'lv' + ((i + (back ? n - 1 : 1)) % n) });
    // moves: their own (bit 1), or the four the game would give at that level, greyed; picking one gives the whole team moves of its own
    const own = !!(t.flags & 1), list = own && m.moves ? m.moves : A().movesAt(sp, m.lvl);
    const mvs = list.map((v, k) => {
      const el = h('button', { class: 'bd-txt' + (v ? '' : ' dim'), type: 'button', 'data-mv': i + '_' + k, title: own ? 'Change the move' : 'Learned by level: the game picks these. Choosing one gives the whole team moves of its own.' },
        v ? h('bdi', { dir: 'auto' }, txt(mv[v] || '#' + v)) : '—');
      el.onclick = () => pickMove(el, v, nv => {
        team(mon(sp) + ': ' + ltr((mv[v] || '—') + ' → ' + (mv[nv] || '—')), (tm, f) => {
          if (!(f & 1)) tm.forEach(x => { x.moves = A().movesAt(x.sp, x.lvl); });
          tm[i].moves[k] = nv; return f | 1;
        });
        if (!own) toast(T('This team now has moves of its own; the others keep the moves they knew at their level.'));
      });
      return el;
    });
    // held item (bit 2); the first one given lets the whole team hold items
    const held = !!(t.flags & 2), it = held ? m.item : 0;
    const itBtn = h('button', { class: 'bd-txt' + (it ? ' g' : ' dim'), type: 'button', 'data-held': i, title: held ? 'Change the item' : 'No held items in this team: choosing one lets the team hold items' },
      it ? h('bdi', { dir: 'auto' }, txt(items[it] || '#' + it)) : T('None'));
    itBtn.onclick = () => pickItem(itBtn, it, v => team(mon(sp) + ' ' + T('Holds') + ' ' + ltr((it ? items[it] : T('None')) + ' → ' + (v ? items[v] : T('None'))),
      (tm, f) => { if (!(f & 2)) tm.forEach(x => { x.item = 0; }); tm[i].item = v; return f | 2; }));
    const iv = Board.numEdit('iv' + i, m.iv, { min: 0, max: 255, title: '0 = weakest, 255 = strongest (all its hidden strengths)',
      set: (c, o) => team(mon(sp) + ' ' + T('Strength') + ' ' + ltr(o + ' → ' + c), tm => { tm[i].iv = c; }) });
    const move = d => () => team(T('Order') + ': ' + mon(sp) + ' ' + ltr((i + 1) + ' → ' + (i + 1 + d)), tm => { tm.splice(i + d, 0, tm.splice(i, 1)[0]); });
    const ord = h('span', { class: 'bd-tm-ord' },
      i > 0 ? h('button', { class: 'bd-x', type: 'button', 'data-ord': 'up' + i, title: 'Move up', onclick: move(-1) }, svg(UP)) : '',
      i < n - 1 ? h('button', { class: 'bd-x', type: 'button', 'data-ord': 'down' + i, title: 'Move down', onclick: move(1) }, svg(DOWN)) : '',
      n > 1 ? h('button', { class: 'bd-x', type: 'button', 'data-ord': 'x' + i, title: 'Remove', onclick: () => team(Tf('{move} removed', { move: mon(sp) }), tm => { tm.splice(i, 1); }) }, Frame.icon('x')) : '');
    return h('div', { class: 'bd-card bd-tm', 'data-slot': i },
      go,
      h('div', { class: 'bd-tm-b' },
        h('div', { class: 'bd-tm-top' }, spBtn, h('span', { class: 'bd-tm-tps' }, tp(t1), t2 !== t1 ? tp(t2) : ''), h('span', { class: 'bd-tm-lv' }, T('Lv'), lv)),
        h('div', { class: 'bd-tm-mv' + (own ? '' : ' auto') }, ...mvs),
        h('div', { class: 'bd-tm-ft' }, h('span', {}, T('Holds')), itBtn, h('span', { class: 'bd-tm-iv' }, T('Strength')), iv, ord)));
  }
  function addTile(t) {
    if (t.team.length >= 6) return null;
    const el = h('button', { class: 'bd-add dashed bd-tm-add', type: 'button' }, Frame.icon('plus'), T('Add a Pokémon'));
    el.onclick = () => pickMon(el, 0, v => {
      const last = t.team[t.team.length - 1], lvl = last ? last.lvl : 5;
      Board.next('lv' + t.team.length);                                // the new one is the last: its level opens to be typed
      team(Tf('{move} added', { move: mon(v) }), (tm, f) => { tm.push({ sp: v, lvl, iv: last ? last.iv : 0, item: 0, moves: f & 1 ? A().movesAt(v, lvl) : null }); });
    });
    return el;
  }

  // how this trainer sits on the difficulty curve (read once per change of the game)
  let cv = null, cvVer = -1;
  function onCurve(id) {
    if (cvVer !== App.romVersion) { try { cv = TrainersTab.curve(); } catch (e) { cv = { pts: [] }; } cvVer = App.romVersion; }
    return cv.pts.find(p => p.id === id) || null;
  }

  // ---------- the context pill: the filters, Find, the difficulty curve ----------
  function finder() {
    let first = 0;
    const inp = DataTable.find('', q => {
      q = q.trim().toLowerCase().replace(/^#/, ''); first = 0;
      if (!q) { Board.closeMenu(); return; }
      const hits = [];
      for (let id = 1; id < A().COUNT && hits.length < 12; id++) {
        const lb = TrainersTab.plain(id); if (!lb || !Objects.trainer(id).name.trim()) continue;
        if (lb.toLowerCase().includes(q) || String(id) === q || A().where(id).some(a => A().mapLabel(a.g, a.n).toLowerCase().includes(q))) hits.push(id);
      }
      first = hits[0] || 0;
      Board.menu(inp, hits.map(id => ({ label: TrainersTab.plain(id), game: true, pic: scaled(A().picCanvas(R().u8[A().base(id) + 3]), 24), end: '#' + id, go: () => nav.go(id) })), { focus: false });
    });
    inp.placeholder = T('Name, class, # or map…');
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && first) { e.preventDefault(); Board.closeMenu(); nav.go(first); } });
    return inp;
  }
  function context(id) {
    const seg = FILTERS.map(([k, l]) => h('button', { class: A().filter === k ? 'on' : '', 'data-filter': k, onclick: () => {
      A().setFilter(k); const ids = A().ids(k);
      if (ids.length && !ids.includes(id)) nav.go(ids[0]); else nav.rerender();
    } }, l));
    Frame.context([...seg, DataTable.dv(), finder(), DataTable.dv(), h('button', { onclick: () => nav.editor({ curve: true }) }, T('Difficulty along the story'))]);
  }

  // draw the board of trainer id in root. n: { go(id), rerender(), editor(o), board() }
  // ---------- every time you meet them: a strip over the board, and the versions of this battle (one per starter) ----------
  function meetStrip(id) {
    const mt = A().meetings(id); if (!mt) return null;
    const enc = mt.m.enc, ci = mt.i, R0 = R(), G0 = App.game;
    const place = e => { for (const s of e.slots) { const at = A().battleMaps(s.id)[0]; if (at) return Game.mapName(R0, G0, R0.u8[G0.mapGroups[at.g][at.n] + 20]); } return ''; };
    // to another battle: the version with the same starter as the one open now
    const goTo = e => { const s = e.slots.find(x => x.v === mt.v) || e.slots[0]; if (s.id !== cur) nav.go(s.id); };
    const row = h('div', { class: 'bd-chs' });
    enc.forEach((e, k) => {
      const wide = Math.abs(k - ci) <= 2, on = k === ci, p = place(e) || (k ? T('Rematch') : ''), lv = ltr(T('Lv') + ' ' + e.lvl);
      if (k) row.append(h('span', { class: 'bd-ch-ar' }, svg(CHEV)));
      row.append(h('button', { class: 'bd-ch' + (on ? ' on' : '') + (wide ? '' : ' dot'), type: 'button', 'data-meet': k, title: (p ? p + ' · ' : '') + lv, onclick: () => goTo(e) },
        h('span', { class: 'no' }, txt(k + 1)), wide && p ? h('bdi', { dir: 'auto', class: 't' }, txt(p)) : '', wide ? h('small', {}, txt(lv)) : ''));
    });
    const el = h('div', { class: 'bd-meet' }, h('div', { class: 'bd-meet-h' }, h('b', {}, T('Every time you meet them')), h('small', {}, txt(Tf('{n} battles', { n: enc.length })))), row);
    const here = enc[ci];
    if (here.slots.length > 1) el.append(h('div', { class: 'bd-meet-v' }, h('span', { class: 'lab' }, T('Their starter')),
      ...here.slots.map(s => h('button', { class: 'bd-ver' + (s.id === cur ? ' on' : ''), type: 'button', 'data-ver': s.id, title: '#' + s.id, onclick: () => { if (s.id !== cur) nav.go(s.id); } },
        PokemonTab.iconCanvas(s.v, 32), h('bdi', { dir: 'auto' }, txt(mon(s.v)))))));
    return el;
  }
  function render(root, id, n) {
    nav = n; cur = id;
    Board.closeMenu();
    context(id);
    const host = h('div', { class: 'bd-host' }); root.append(host);
    B = P.open(host, id);
    const t = A().info(id);
    // warnings pinned to what causes them
    const bw = [], tw = [];
    if (t.double && t.team.length < 2) bw.push(T('A double battle needs at least 2 Pokémon.'));
    if (!t.team.length) tw.push(T('No Pokémon: this battle would not start.'));
    const p = onCurve(id);
    if (p && p.off) tw.push(Tf('Their strongest Pokémon is level {n}; about {e} is usual here in the story.', { n: p.y, e: p.exp }));
    const nd = node(id, t); B.put(nd, 0, 0);
    const box = { x: 0, y: 0, w: nd.offsetWidth, h: nd.offsetHeight };
    const start = [battle(id, t, bw), whereCard(id, t)];
    const mems = t.team.map((m, i) => member(t, i)), end = [teamHead(t, tw), ...mems, addTile(t)].filter(Boolean);
    // both columns are centred on the node when they are taller than it
    const tall = (els, gap) => els.reduce((a, el) => { B.world.append(el); return a + el.offsetHeight + gap; }, -gap);
    const hs = tall(start, 18), he = tall(end, 12);
    B.column('start', start, box, 18, Math.min(0, (box.h - hs) / 2));
    B.column('end', end, box, 12, Math.min(0, (box.h - he) / 2));
    for (const c of start) B.link(c, nd);
    const ring = nd.style.getPropertyValue('--ring') || 'var(--acc)';
    for (const c of mems) B.link(c, nd, 'relation', ring);
    // over everything: every time you meet them, centred on the node
    const ms = meetStrip(id);
    if (ms) { B.world.append(ms); const top = Math.min(0, (box.h - hs) / 2, (box.h - he) / 2); B.put(ms, (box.w - ms.offsetWidth) / 2, top - ms.offsetHeight - 36); }
    B.view.append(Board.ladder([
      { name: 'Game', go: () => App.show('home') },
      { name: 'All trainers', go: () => n.all() },
      { name: 'Trainer', on: true },
      { name: 'Editor', title: T('Every field of this trainer'), go: () => n.editor() }], B));
    Board.show(B);
  }
  // the ladder under the full editor (no board under it, so no − and +)
  const fixedLadder = n => h('div', { class: 'bd-ladder-fixed' }, Board.ladder([
    { name: 'Game', go: () => App.show('home') }, { name: 'All trainers', go: () => n.all() },
    { name: 'Trainer', go: () => n.board() }, { name: 'Editor', on: true }], null));

  return { render, fixedLadder, get board() { return B; } };
})();
