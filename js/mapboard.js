// World › Maps & Wild: one map as a board (spec 5.1, b5). The map itself is the node, drawn as the game draws it with
// its people on it; a click on a person, a sign or a door opens it in the map workbench, "Paint and build" opens the
// workbench, "Play from here" plays from the spot you click. The Map card (the name it shows, the maps joined to it,
// the song it plays, its weather, its story) is on the start side; People & doors and Wild Pokémon on the end side;
// the maps its doors lead to are under it, a line from every door. Every change here is one History step named after
// the map. The region view (every connected map, moving and joining maps) is the level above, the ladder's Region.
'use strict';

const MapBoard = (() => {
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const R = () => App.rom, G = () => App.game, PA = () => PokemonTab._api;
  const ltr = s => '⁦' + s + '⁩';
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };
  const CHEV = '<svg class="i" viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5"/></svg>';
  const DOWN = '<svg class="i" viewBox="0 0 16 16"><path d="m4.5 6.5 3.5 3.5 3.5-3.5"/></svg>';
  const BRUSH = '<svg class="i" viewBox="0 0 16 16"><path d="M3 13h2.5l7-7L10 3.5l-7 7z"/><path d="m8.8 4.7 2.5 2.5"/></svg>';
  const PLAY = '<svg class="pl" viewBox="0 0 10 10"><path d="M2 1v8l7-4z"/></svg>';
  const GLYPH = {
    door: '<path d="M4 14V2.5h8V14M2.5 14h11"/><circle cx="9.6" cy="8.4" r=".7"/>',
    sign: '<path d="M3 3.5h10v6H3zM8 9.5V14"/>',
    trigger: '<path d="M9 1.5 4 9h4l-1 5.5L12 7H8z"/>',
    hidden: '<path d="M8 2v3M8 11v3M2 8h3M11 8h3M4 4l2 2M10 10l2 2M12 4l-2 2M6 10l-2 2"/>',
  };
  const glyph = k => svg('<svg class="i bd-pdg" viewBox="0 0 16 16">' + GLYPH[k] + '</svg>');
  const DIRS = { 1: 'south', 2: 'north', 3: 'west', 4: 'east', 5: 'dive', 6: 'emerge' };
  const WEATHER = ['None', 'Sunny clouds', 'Sunny', 'Rain', 'Snow', 'Thunderstorm', 'Fog (horizontal)', 'Volcanic ash', 'Sandstorm', 'Fog (diagonal)', 'Underwater', 'Shade', 'Drought', 'Downpour', 'Underwater bubbles', 'Abnormal'];
  const weatherName = v => v < WEATHER.length ? T(WEATHER[v]) : v === 20 ? T('Route 119 cycle') : v === 21 ? T('Route 123 cycle') : Tf('weather {n}', { n: v });

  const P = Board.keeper();
  let B = null, nav = null, cur = null, picking = false, kindSel = null, kindOf = null;
  const key = (g, n) => g + '.' + n, parse = k => String(k).split('.').map(Number);
  const hdr = k => { const [g, n] = parse(k); return (G().mapGroups[g] || [])[n]; };
  const has = k => hdr(k) != null;
  const secOf = k => R().u8[hdr(k) + 20];
  const nameOf = k => Game.mapName(R(), G(), secOf(k));
  // the map as the player knows it: its name, and its number when a map before it has the same name (a town's houses)
  function label(k) {
    if (!has(k)) return k;
    const s = secOf(k); let first = null;
    G().mapGroups.some((maps, g) => maps.some((hp, n) => { if (R().u8[hp + 20] === s) { first = key(g, n); return true; } return false; }));
    return first === k ? nameOf(k) : nameOf(k) + ' ' + k;
  }
  const prefix = k => 'Maps & Wild · ' + label(k);
  function edit(what, fn) {
    try { History.step(prefix(cur) + ': ' + what, fn); } catch (e) { toast(e.message, 'err'); }
    nav.rerender();
  }
  const events = k => MapsTab.api.readEvents(R().ptr(hdr(k) + 4));
  function conns(k) {
    const r = R(), p = r.ptr(hdr(k) + 12); if (p < 0) return [];
    const n = r.r32(p), l = r.ptr(p + 4); if (l < 0 || n > 32) return [];
    const out = [];
    for (let i = 0; i < n; i++) { const o = l + i * 12; out.push({ dir: r.r32(o), g: r.u8[o + 8], n: r.u8[o + 9] }); }
    return out.filter(c => DIRS[c.dir] && has(key(c.g, c.n)));
  }
  // the story of the game by place: { 'g.n': [beats in order] }
  function beatsBy() {
    const by = new Map();
    let m = null; try { m = StoryMap.get(); } catch (e) { m = null; }
    if (m && m.timeline) for (const b of m.timeline) { const k = key(b.g, b.n); if (!by.has(k)) by.set(k, []); by.get(k).push(b); }
    return by;
  }

  // ---------- the map's picture, as the game draws it (people on it when asked) ----------
  function drawMap(k, people) {
    const [g, n] = parse(k), m = MapsTab.api.loadMap(g, n), r = R();
    const cv = h('canvas', { width: m.w * 16, height: m.h * 16 }), ctx = cv.getContext('2d');
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) ctx.drawImage(MapsTab.api.metatileCanvas(m, r.r16(m.blocks + (y * m.w + x) * 2) & 0x3FF), x * 16, y * 16);
    if (people) {
      const ev = events(k);
      for (const e of [...(ev.bg || []), ...(ev.coord || []), ...(ev.warp || []), ...(ev.obj || [])]) {
        const [x, y] = MapsTab.api.evXY(e); try { Objects.draw(ctx, e, x * 16, y * 16, 16); } catch (x2) { /* an object the game cannot draw */ }
      }
    }
    return { cv, m };
  }
  const scaleOf = m => Math.max(0.2, Math.min(2, 720 / (m.w * 16), 560 / (m.h * 16)));
  // a copy of an overworld sprite, h px tall
  function sprite(gfx, hh) {
    const s = Objects.sprite(gfx, 'down'); if (!s) return null;
    const c = h('canvas', { width: s.width, height: s.height, class: 'pixel' }); c.getContext('2d').drawImage(s, 0, 0);
    c.style.height = hh + 'px'; c.style.width = s.width * hh / s.height + 'px'; return c;
  }
  // what kind of thing an event is, as People & doors counts them
  function kind(g, n, e) {
    if (e.kind === 'warp') return 'door';
    if (e.kind === 'coord') return 'trigger';
    const t = Objects.info(g, n, e).type;
    return t === 'trainer' ? 'trainer' : t === 'item ball' || t === 'hidden item' ? 'item' : t === 'sign' ? 'sign' : 'person';
  }
  const KINDS = [['person', 'People'], ['trainer', 'Trainers'], ['item', 'Items'], ['sign', 'Signs'], ['door', 'Doors'], ['trigger', 'Triggers']];
  const eventAt = (k, x, y) => {
    const all = Object.values(events(k)).flat();
    return all.find(e => { const [ex, ey] = MapsTab.api.evXY(e); return ex === x && ey === y && e.kind === 'obj'; })
      || all.find(e => { const [ex, ey] = MapsTab.api.evXY(e); return ex === x && ey === y; })
      || all.find(e => { const [ex, ey] = MapsTab.api.evXY(e); return e.kind === 'obj' && ex === x && ey === y + 1; });   // a person's head is one square up
  };

  // ---------- the node: the map itself ----------
  function node(k) {
    const [g, n] = parse(k), { cv, m } = drawMap(k, true), sc = scaleOf(m);
    cv.className = 'bd-mpic'; cv.style.width = m.w * 16 * sc + 'px'; cv.style.height = m.h * 16 * sc + 'px';
    const tip = h('small', { class: 'bd-mtip' });
    const play = h('button', { class: 'bd-btn bd-mplay', type: 'button', 'data-act': 'play' }, svg(PLAY), T('Play from here'));
    const setPick = on => { picking = on; play.classList.toggle('on', on); cv.classList.toggle('picking', on); tip.textContent = on ? T('Click a spot on the map') : ''; };
    play.onclick = () => setPick(!picking);
    setPick(false);
    // a click (not a drag: dragging the picture moves the board) on a person, a sign or a door opens it; with Play from
    // here, on any spot plays from there
    let down = null;
    const cell = e => { const b = cv.getBoundingClientRect(); return [Math.floor((e.clientX - b.left) / b.width * m.w), Math.floor((e.clientY - b.top) / b.height * m.h)]; };
    cv.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    cv.addEventListener('click', e => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
      const [x, y] = cell(e); if (x < 0 || y < 0 || x >= m.w || y >= m.h) return;
      if (picking) { setPick(false); Emu.playFrom({ g, n, x, y, team: Emu.team(), label: nameOf(k) + ' (' + x + ', ' + y + ')' }); return; }
      const ev = eventAt(k, x, y); if (ev) nav.bench('events', 'objects', { kind: ev.kind, i: ev.i });
    });
    cv.addEventListener('mousemove', e => {
      if (picking) return;
      const [x, y] = cell(e), ev = x >= 0 && y >= 0 && x < m.w && y < m.h ? eventAt(k, x, y) : null;
      cv.classList.toggle('on-ev', !!ev); cv.title = ev ? Objects.tooltip(g, n, ev) : '';
    });
    const more = h('button', { class: 'bd-btn sq', type: 'button', title: 'More' }, '⋯');
    more.onclick = () => Board.menu(more, [
      { label: 'Show in the region', sub: T('every map joined to it'), go: () => nav.region() },
      { label: 'Collision', go: () => nav.bench('coll', 'coll') },
      { label: 'Resize map', go: () => nav.bench('resize') },
      { label: 'Blocks & tiles', sub: T('the blocks the map is made of'), go: () => nav.tiles() },
      { label: 'History of this map', go: () => Frame.historyOf(prefix(k), label(k)) },
    ]);
    return h('div', { class: 'bd-mnode', 'data-map': k },
      h('div', { class: 'bd-mhead' },
        h('bdi', { dir: 'auto', class: 'bd-mname g' }, txt(nameOf(k))), h('small', {}, txt(ltr(m.w + ' × ' + m.h) + ' · ' + ltr(k))),
        h('span', { class: 'sp' }), tip,
        h('button', { class: 'bd-btn', type: 'button', 'data-act': 'paint', onclick: () => nav.bench('paint', 'blocks') }, svg(BRUSH), T('Paint and build')), play, more),
      h('div', { class: 'bd-mbox' }, cv));
  }

  // ---------- Map: the name it shows, the maps joined to it, its song, its weather, its story ----------
  function pickName(el, k) {
    const r = R(), o = hdr(k), now = r.u8[o + 20], used = new Map();
    G().mapGroups.forEach(maps => maps.forEach(hp => { const s = r.u8[hp + 20]; used.set(s, (used.get(s) || 0) + 1); }));
    const old = nameOf(k);
    Board.menu(el, [...used.keys()].sort((a, b) => a - b).map(s => ({ label: Game.mapName(r, G(), s), game: true, end: Tf('{n} maps', { n: used.get(s) }), on: s === now,
      go: () => s !== now && edit(T('Name') + ' ' + ltr(old + ' → ' + Game.mapName(r, G(), s)), () => r.w8(o + 20, s)) })), { find: true });
  }
  // the songs the game's maps play (read from the maps, so it works whatever the song table looks like)
  function pickSong(el, k) {
    const r = R(), o = hdr(k), now = r.r16(o + 16), by = new Map([[now, []]]);
    G().mapGroups.forEach(maps => maps.forEach(hp => { const s = r.r16(hp + 16); if (!by.has(s)) by.set(s, []); by.get(s).push(Game.mapName(r, G(), r.u8[hp + 20])); }));
    Board.menu(el, [...by.keys()].sort((a, b) => a - b).map(s => ({ label: Tf('Song {n}', { n: s }), find: s + ' ' + by.get(s).join(' '), on: s === now,
      sub: [...new Set(by.get(s))].slice(0, 2).join(', '), end: by.get(s).length,
      go: () => s !== now && edit(T('Music') + ' ' + ltr(now + ' → ' + s), () => r.w16(o + 16, s)) })), { find: true });
  }
  function mapCard(k, beats) {
    const r = R(), o = hdr(k), d = MapsTab.api.loadMap(...parse(k)), song = r.r16(o + 16), wt = r.u8[o + 22];
    const pick = (cls, data, label, on) => { const b = h('button', { class: 'bd-txt bd-pick ' + cls, type: 'button', 'data-pick': data }, label, svg(DOWN)); b.onclick = () => on(b); return b; };
    const nm = pick('g', 'name', h('bdi', { dir: 'auto' }, txt(nameOf(k))), b => pickName(b, k));
    nm.title = T('The name it shows when you walk in, and on the town map (other maps can show the same name)');
    const joined = conns(k);
    const songBtn = pick('', 'song', txt(Tf('Song {n}', { n: song })), b => pickSong(b, k));
    const listen = h('button', { class: 'bd-link', type: 'button', title: T('Open the song'), onclick: () => { MusicTab.stale(); MusicTab.want = song; App.show('music'); } }, T('Listen'), svg(CHEV));
    const wBtn = pick('', 'weather', txt(weatherName(wt)), b => Board.menu(b, [...WEATHER.map((x, i) => i), ...(G().isEmerald ? [20, 21] : [])].map(v => ({ label: weatherName(v), on: v === wt,
      go: () => v !== wt && edit(T('Weather') + ' ' + ltr(weatherName(wt) + ' → ' + weatherName(v)), () => r.w8(o + 22, v)) }))));
    const here = beats.get(k) || [], first = here.find(b => b.main) || here[0];
    return Board.card('Map', txt(Tf('{size} blocks', { size: ltr(d.w + ' × ' + d.h) })),
      h('div', { class: 'bd-kv' }, h('span', {}, T('Name')), nm),
      h('div', { class: 'bd-kv bd-kv-wrap' }, h('span', {}, T('Joined to')),
        joined.length ? h('span', { class: 'bd-joins' }, ...joined.map(c => h('button', { class: 'bd-join', type: 'button', 'data-join': key(c.g, c.n), onclick: () => nav.go(key(c.g, c.n)) },
          h('small', {}, T(DIRS[c.dir])), h('bdi', { dir: 'auto', class: 'g' }, txt(nameOf(key(c.g, c.n))))))) : h('small', {}, T('no other map'))),
      h('div', { class: 'bd-kv' }, h('span', {}, T('Plays')), songBtn, listen),
      h('div', { class: 'bd-kv' }, h('span', {}, T('Weather')), wBtn),
      h('div', { class: 'bd-kv' }, h('span', {}, T('Story')),
        first ? Board.chip(first.title, () => { StoryTab.place(k); App.show('story'); }, App.navIcon ? h('span', { class: 'nav-ic' }, App.navIcon('story')) : '') : h('small', {}, T('nothing happens here')),
        here.length > 1 ? h('small', {}, txt(Tf('{n} beats here', { n: here.length }))) : ''));
  }

  // ---------- People & doors: what is on the map, a click opens it in the workbench ----------
  function peopleCard(k) {
    const [g, n] = parse(k), all = Object.values(events(k)).flat(), r = R();
    kindOf = new Map(all.map(e => [e, kind(g, n, e)]));
    const count = t => all.filter(e => kindOf.get(e) === t).length;
    if (kindSel && !count(kindSel)) kindSel = null;
    const list = all.filter(e => !kindSel || kindOf.get(e) === kindSel);
    const pills = h('div', { class: 'bd-pdk' }, ...KINDS.filter(([t]) => count(t)).map(([t, l]) => h('button', { class: 'bd-pdp' + (kindSel === t ? ' on' : ''), type: 'button', 'data-kind': t,
      onclick: () => { kindSel = kindSel === t ? null : t; nav.rerender(); } }, T(l), h('b', {}, txt(count(t))))));
    const icon = e => {
      const t = kindOf.get(e);
      if (e.kind === 'obj') { const d = Objects.info(g, n, e); if (d.ball) { try { return ItemsTab._api.icon(d.ball.item); } catch (x) { /* no icon */ } } return sprite(r.u8[e.off + 1], 24) || glyph('sign'); }
      if (t === 'item') { try { return ItemsTab._api.icon(r.r16(e.off + 8)); } catch (x) { return glyph('hidden'); } }
      return glyph(t);
    };
    const show = list.slice(0, 7);
    const row = e => {
      const d = Objects.info(g, n, e), [x, y] = MapsTab.api.evXY(e);
      const who = e.kind === 'warp' ? (() => { const tg = key(r.u8[e.off + 7], r.u8[e.off + 6]); return '→ ' + (r.u8[e.off + 7] === 127 ? T('the map you came from') : has(tg) ? label(tg) : tg); })() : d.who || d.says || T(d.type);
      return h('button', { class: 'bd-pd', type: 'button', 'data-ev': e.kind + e.i, title: d.title, onclick: () => nav.bench('events', 'objects', { kind: e.kind, i: e.i }) },
        h('span', { class: 'bx' }, icon(e)), h('bdi', { dir: 'auto', class: 't' }, txt(who)), h('small', {}, txt(ltr(x + ', ' + y))));
    };
    const rest = list.length - show.length;
    return Board.card('People & doors', txt(Tf('{n} on this map', { n: all.length })),
      all.length ? pills : h('div', { class: 'bd-empty' }, T('Nobody and nothing on this map yet.')),
      h('div', { class: 'bd-pdl' }, ...show.map(row)),
      rest > 0 ? h('button', { class: 'bd-more', type: 'button', onclick: () => nav.bench('events', 'objects') }, txt(Tf('and {n} more', { n: rest })), h('small', {}, T('in the workbench'))) : '',
      h('div', { class: 'bd-foot' }, h('button', { class: 'bd-add', type: 'button', 'data-act': 'add-ev', onclick: () => nav.bench('events', 'objects') }, Frame.icon('plus'), T('Add…')),
        h('small', { class: 'bd-cap' }, T('a person, sign, door, item or trigger'))));
  }

  // ---------- Wild Pokémon: grass and water, each Pokémon with its share and its levels ----------
  const mon = s => App.getLists().species[s] || '#' + s;
  function pickMon(el, v, go) {
    const items = [];
    for (let s = 1; s < G().speciesCount; s++) if (PA().valid(s)) items.push({ label: mon(s), game: true, end: '#' + String(PA().dexNum(s) || s).padStart(3, '0'), find: mon(s) + ' ' + s, on: s === v, go: () => s !== v && go(s) });
    Board.menu(el, items, { find: true });
  }
  const rateName = v => { const p = Wild.RATES.find(x => x[0] === v); return (p ? T(p[1]) : Tf('custom {n}', { n: v })) + (v ? ' · ' + Tf('1 in {n} steps', { n: Wild.steps(v) }) : ''); };
  function wildCard(k) {
    const [g, n] = parse(k), secs = [];
    // what = the step's name; fn changes a copy of the list ([{sp, pct, min, max}]); rate: a new encounter rate
    const save = (wk, what, fn, rate) => {
      const w = Wild.read(g, n, wk), list = w ? Wild.toSimple(w.slots, wk) : [];
      edit(T(Wild.KINDS[wk].name) + ' · ' + what, () => {
        fn(list);
        if (!list.length) Wild.remove(g, n, wk);
        else Wild.write(g, n, wk, rate != null ? rate : w ? w.rate : 21, Wild.fromSimple(list, wk));
      });
    };
    for (const wk of Object.keys(Wild.KINDS)) {
      const w = Wild.read(g, n, wk), list = w ? Wild.toSimple(w.slots, wk) : [];
      const rate = w ? h('button', { class: 'bd-txt bd-pick', type: 'button', 'data-pick': 'rate-' + wk }, txt(rateName(w.rate)), svg(DOWN)) : h('small', {}, T('none here'));
      if (w) rate.onclick = () => Board.menu(rate, Wild.RATES.filter(x => x[0]).map(([v, l]) => ({ label: l, sub: Tf('1 in {n} steps', { n: Wild.steps(v) }), on: v === w.rate,
        go: () => v !== w.rate && save(wk, T('Encounters') + ' ' + ltr(rateName(w.rate) + ' → ' + rateName(v)), () => {}, v) })));
      const nx = (i, f) => 'w' + f + '-' + wk + '-' + i, order = ['p', 'a', 'b'];
      const next = (i, f) => back => { let j = order.indexOf(f) + (back ? -1 : 1), r = i; if (j < 0) { j = 2; r = (i - 1 + list.length) % list.length; } if (j > 2) { j = 0; r = (i + 1) % list.length; } return nx(r, order[j]); };
      const rows = list.map((e, i) => {
        const nm = h('button', { class: 'bd-txt g bd-pick', type: 'button', 'data-pick': 'w-' + wk + '-' + i, title: 'Change the Pokémon' }, h('bdi', { dir: 'auto' }, txt(mon(e.sp))), svg(DOWN));
        nm.onclick = () => pickMon(nm, e.sp, v => { if (list.some(x => x.sp === v)) { toast(Tf('{name} is here already', { name: mon(v) }), 'err'); return; } save(wk, ltr(mon(e.sp) + ' → ' + mon(v)), l => { l[i].sp = v; }); });
        const pct = Board.numEdit(nx(i, 'p'), e.pct, { min: 0, max: 100, title: 'Its share of the encounters here', next: next(i, 'p'),
          set: (c, o) => save(wk, mon(e.sp) + ' ' + ltr(o + '% → ' + c + '%'), l => Wild.setPct(l, i, c)) });
        const lo = Board.numEdit(nx(i, 'a'), e.min, { min: 1, max: 100, title: 'The lowest level', next: next(i, 'a'),
          set: (c, o) => save(wk, mon(e.sp) + ' ' + T('Lv') + ' ' + ltr(o + '–' + e.max + ' → ' + c + '–' + Math.max(c, e.max)), l => { l[i].min = c; l[i].max = Math.max(l[i].max, c); }) });
        const hi = Board.numEdit(nx(i, 'b'), e.max, { min: 1, max: 100, title: 'The highest level', next: next(i, 'b'),
          set: (c, o) => save(wk, mon(e.sp) + ' ' + T('Lv') + ' ' + ltr(e.min + '–' + o + ' → ' + Math.min(e.min, c) + '–' + c), l => { l[i].max = c; l[i].min = Math.min(l[i].min, c); }) });
        return h('div', { class: 'bd-wr', 'data-wild': wk + i },
          h('button', { class: 'bd-wic', type: 'button', title: 'Open its board', onclick: () => { PokemonTab.select(e.sp); App.show('pokemon'); } }, PokemonTab.iconCanvas(e.sp, 32)),
          nm, h('span', { class: 'bd-wp' }, pct, '%'), h('span', { class: 'bd-wl' }, h('small', {}, T('Lv')), lo, '–', hi),
          list.length > 1 || w ? h('button', { class: 'bd-x', type: 'button', 'data-x': wk + i, title: 'Remove', onclick: () => save(wk, Tf('{move} removed', { move: mon(e.sp) }), l => { const p = l[i].pct; l.splice(i, 1); if (l.length) l[0].pct += p; }) }, Frame.icon('x')) : '');
      });
      const add = h('button', { class: 'bd-add', type: 'button', 'data-add': wk }, Frame.icon('plus'), T('Add a Pokémon'));
      add.onclick = () => pickMon(add, 0, v => {
        if (list.some(x => x.sp === v)) { toast(Tf('{name} is here already', { name: mon(v) }), 'err'); return; }
        save(wk, Tf('{move} added', { move: mon(v) }), l => {
          if (!l.length) { l.push({ sp: v, pct: 100, min: 5, max: 7 }); return; }
          l.push({ sp: v, pct: 0, min: l[0].min, max: l[0].max }); Wild.setPct(l, l.length - 1, 10);
        });
      });
      secs.push(h('div', { class: 'bd-ws', 'data-wk': wk }, h('div', { class: 'bd-wh' }, h('b', {}, T(Wild.KINDS[wk].name)), rate), ...rows, h('div', { class: 'bd-wadd' }, add)));
    }
    const hd = Wild.headers().find(x => x.g === g && x.n === n), r = R();
    const other = hd && (r.ptr(hd.off + 12) >= 0 || r.ptr(hd.off + 16) >= 0);
    return Board.card('Wild Pokémon', '', ...secs,
      h('div', { class: 'bd-say bd-wnote' }, T('A share is as close as the game\'s fixed odds allow: what you see is what the game does.')),
      other ? h('div', { class: 'bd-foot' }, h('small', { class: 'bd-cap' }, T('Fishing and Rock Smash: in the Wild window of the region view.')),
        h('button', { class: 'bd-link', type: 'button', onclick: () => nav.region() }, T('Region'), svg(CHEV))) : '');
  }

  // ---------- where the doors lead: one card per map, a line from each of its doors ----------
  function doorsOut(k) {
    const r = R(), by = new Map();
    for (const w of events(k).warp || []) {
      const tg = r.u8[w.off + 7], tn = r.u8[w.off + 6], t = key(tg, tn);
      if (tg === 127 || tn === 127 || t === k || !has(t)) continue;
      const [x, y] = MapsTab.api.evXY(w);
      if (!by.has(t)) by.set(t, { k: t, doors: [], x, y });
      const d = by.get(t); d.doors.push({ w, x, y }); if (x < d.x || (x === d.x && y < d.y)) { d.x = x; d.y = y; }
    }
    return [...by.values()].sort((a, b) => a.x - b.x || a.y - b.y);
  }
  function roomCard(t, beats) {
    const { cv, m } = drawMap(t.k, false), s = Math.min(150 / (m.w * 16), 84 / (m.h * 16));
    cv.style.width = m.w * 16 * s + 'px'; cv.style.height = m.h * 16 * s + 'px'; cv.className = 'pixel';
    const nb = (beats.get(t.k) || []).length;
    return h('button', { class: 'bd-card bd-room', type: 'button', 'data-room': t.k, onclick: () => nav.go(t.k) },
      h('span', { class: 'bx' }, cv),
      h('span', { class: 'bd-rt' }, h('bdi', { dir: 'auto', class: 'g' }, txt(nameOf(t.k))), h('small', {}, txt(ltr(t.k)))),
      h('small', {}, txt(t.doors.length > 1 ? Tf('{n} doors', { n: t.doors.length }) : T('1 door')), ' · ', nb ? Tf('{n} story beats', { n: nb }) : T('no story beats')));
  }

  // ---------- the context pill: find a map by its name or its number ----------
  function finder() {
    let first = null;
    const inp = DataTable.find('', q => {
      q = q.trim().toLowerCase(); first = null;
      if (!q) { Board.closeMenu(); return; }
      let hits = [];
      G().mapGroups.forEach((maps, g) => maps.forEach((hp, n) => { const k = key(g, n); if (k === q || nameOf(k).toLowerCase().includes(q)) hits.push(k); }));
      const out = k => [1, 2, 3, 6].includes(R().u8[hdr(k) + 23]) ? 0 : 1;          // towns, cities and routes before what is inside
      hits = hits.map((k, i) => [k, i]).sort((a, b) => (a[0] === q ? -1 : 0) - (b[0] === q ? -1 : 0) || out(a[0]) - out(b[0]) || a[1] - b[1]).map(x => x[0]).slice(0, 14);
      first = hits[0] || null;
      Board.menu(inp, hits.map(k => ({ label: nameOf(k), game: true, end: k, go: () => nav.go(k) })), { focus: false });
    });
    inp.placeholder = T('Map name or number…');
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && first) { e.preventDefault(); Board.closeMenu(); nav.go(first); } });
    return inp;
  }

  // draw the board of map k ('g.n') in root. n: { go(k), rerender(), region(), bench(mode, tab, sel), tiles() }
  function render(root, k, n) {
    nav = n; if (cur !== k) { kindSel = null; picking = false; } cur = k;
    Board.closeMenu();
    Frame.context([DataTable.lab('Find a map'), finder()]);
    const host = h('div', { class: 'bd-host' }); root.append(host);
    B = P.open(host, k);
    const beats = beatsBy();
    const nd = node(k); B.put(nd, 0, 0);
    const box = { x: 0, y: 0, w: nd.offsetWidth, h: nd.offsetHeight };
    const tall = (els, gap) => els.reduce((a, el) => { B.world.append(el); return a + el.offsetHeight + gap; }, -gap);
    const cMap = mapCard(k, beats), start = [cMap];
    const cPeople = peopleCard(k), cWild = wildCard(k), end = [cPeople, cWild];
    const hs = tall(start, 18), he = tall(end, 18);
    const yS = B.column('start', start, box, 18, Math.min(0, (box.h - hs) / 2));
    const yE = B.column('end', end, box, 18, Math.min(0, (box.h - he) / 2));
    B.link(cMap, nd); B.link(cPeople, nd); B.link(cWild, nd);
    // the maps the doors lead to, in a row under the map in the order of their doors (left to right, whatever the language)
    const outs = doorsOut(k), MAX = 6, shown = outs.slice(0, MAX), rest = outs.slice(MAX);
    const cards = shown.map(t => roomCard(t, beats));
    let moreCard = null;
    if (rest.length) {
      moreCard = h('button', { class: 'bd-card bd-room more', type: 'button' }, h('b', {}, txt(Tf('and {n} more', { n: rest.length }))), h('small', {}, T('other maps its doors lead to')));
      moreCard.onclick = () => Board.menu(moreCard, rest.map(t => ({ label: nameOf(t.k), game: true, end: t.k, go: () => nav.go(t.k) })));
    }
    const row = [...cards, moreCard].filter(Boolean);
    if (row.length) {
      // a row wider than the map reaches under the cards beside it: it goes under them
      row.forEach(el => B.world.append(el));
      const wide = row.reduce((a, el) => a + el.offsetWidth + 16, -16) > box.w + 100;
      B.row('below', B.rtl ? row.slice().reverse() : row, wide ? Object.assign({}, box, { h: Math.max(box.h, yS - 18, yE - 18) }) : box, 16);
      const pic = nd.querySelector('.bd-mpic'), m = MapsTab.api.loadMap(...parse(k)), sc = pic.offsetWidth / (m.w * 16);
      shown.forEach((t, j) => t.doors.forEach(d => {
        const s = Math.max(10, 16 * sc), mk = h('button', { class: 'bd-door', type: 'button', 'data-door': t.k, title: Tf('Door to {map}', { map: label(t.k) }), onclick: () => nav.go(t.k) });
        mk.style.width = mk.style.height = s + 'px';
        B.put(mk, nd.offsetLeft + pic.offsetLeft + d.x * 16 * sc + (16 * sc - s) / 2, nd.offsetTop + pic.offsetTop + d.y * 16 * sc + (16 * sc - s) / 2);
        B.link(mk, cards[j], 'relation');
      }));
    }
    B.view.append(Board.ladder([
      { name: 'Game', go: () => App.show('home') },
      { name: 'Region', title: T('Every map joined to this one'), go: () => n.region() },
      { name: 'Map', on: true },
      { name: 'Editor', title: T('Paint and build'), go: () => n.bench('paint', 'blocks') }], B));
    Board.show(B);
  }
  // the ladder of the region view: Map and Editor are the selected map's (picked while the view is open)
  const fixedLadder = n => h('div', { class: 'bd-ladder-fixed' }, Board.ladder([
    { name: 'Game', go: () => App.show('home') }, { name: 'Region', on: true },
    { name: 'Map', title: T('This map with everything on it'), go: () => n.board(n.active()) },
    { name: 'Editor', title: T('Paint and build'), go: () => n.bench('paint', 'blocks') }], null));

  return { render, fixedLadder, label, get board() { return B; }, get cur() { return cur; } };
})();
