// Ember Studio DS (ds.html), in the 0.7 Board design: open a Platinum / HeartGold / SoulSilver ROM and edit Pokémon,
// moves, trainers, wild Pokémon and all the text. The frame is js/ds/frame.js; the tables are the 0.7 ones (js/table.js).
// Every edit is one History step (DSGame.change). "Download as .nds" always writes a new file; Play opens melonDS.
// English only. Game names are shown as the game has them (D(): a text node).
'use strict';

const D = s => document.createTextNode(s == null ? '' : String(s));   // game text: never translated
const TYPE_COLORS = ['#a8a878', '#c03028', '#a890f0', '#a040a0', '#e0c068', '#b8a038', '#a8b820', '#705898', '#b8b8d0', '#68a090', '#f08030', '#6890f0', '#78c850', '#f8d030', '#f85888', '#98d8d8', '#7038f8', '#705848'];
const VIEWS_KEY = 'ember-ds-views', RECENT_KEY = 'ember-ds-recent';

const DS = {
  g: null, tab: 'start', sel: {}, q: {}, typeF: {}, path: null, name: '', saved: null, views: null, peekView: {},
  placeDesc: {}, searchMore: [],               // what other files add: a place's line on the board, more for Search

  get fileName() { return this.name || ''; },
  // changes since the last download (the dot on the file chip)
  get dirty() { const g = this.g; return !!g && (g.undo[g.undo.length - 1] || null) !== this.saved; },
  get canPlay() { return !!(Host.ok && Host.info && Host.info.melonds); },

  // ---------- opening, saving, playing ----------
  async openBytes(bytes, name, path) {
    let img, g;
    try { img = new NDS.Image(bytes, name); g = DSGame.detect(img); }
    catch (e) { toast(T(e.message), 'err'); return; }
    if (this.dirty && !(await ask(T('Close this game? Changes you did not download are lost.'), { danger: true }))) return;
    this.g = g; this.path = path || null; this.name = name; this._orig = null; this._learners = null; this.saved = null;
    this.sel = { pokemon: 1, moves: 1, trainers: 1, wild: 0, text: g.def.banks.species }; this.q = {}; this.typeF = {}; this.peekView = {}; this.textFind = null;
    DataTable.reset();
    g.onChange(() => { this._learners = null; DSFrame.update(); });
    if (path) this.remember(path);
    if (g.changedFromOriginal.length) toast(Tf('This ROM differs from the original game in: {w}. Check what you see before you change it.', { w: g.changedFromOriginal.join(', ') }), 'err');
    this.show('home');
    toast(Tf('{game} is open', { game: g.name }));
  },
  async openGame() {                                          // the file dialog (not open(place, id) below, which goes to a place)
    if (Host.ok) {
      const p = await Host.dialog('open', T('Open a game'), { filters: [['DS ROM', ['*.nds']]] }).catch(() => '');
      if (p) await this.openPath(p);
    } else $('#dsFile').click();
  },
  async openPath(p) {
    App.busy(T('Opening…'));
    try { const b = await Host.readFile(p); await this.openBytes(b, p.split(/[\\/]/).pop(), p); }
    catch (e) { toast(T(e.message), 'err'); }
    finally { App.busy(); }
  },
  recent() { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch (e) { return []; } },
  remember(p) { try { localStorage.setItem(RECENT_KEY, JSON.stringify([p, ...this.recent().filter(x => x !== p)].slice(0, 6))); } catch (e) { /* private mode */ } },
  async build() {
    App.busy(T('Building the game…'));
    await new Promise(r => setTimeout(r, 30));
    try { return this.g.img.build(); } catch (e) { toast(T(e.message), 'err'); return null; } finally { App.busy(); }
  },
  async save() {
    const g = this.g; if (!g) return;
    const out = await this.build(); if (!out) return;
    const name = this.name.replace(/\.nds$/i, '') + '_ember.nds';
    const last = g.undo[g.undo.length - 1] || null;
    if (Host.ok) {
      const p = await Host.dialog('save', T('Download as .nds'), { name, filters: [['DS ROM', ['*.nds']]] }).catch(() => '');
      if (!p) return;
      if (this.path && p.toLowerCase() === this.path.toLowerCase()) { toast(T('Choose another name: the original game is never overwritten.'), 'err'); return; }
      App.busy(T('Writing…'));
      try { await Host.writeFile(p, out.u8); toast(Tf('Saved {file}', { file: p.split(/[\\/]/).pop() })); this.saved = last; }
      catch (e) { toast(T(e.message), 'err'); return; } finally { App.busy(); }
    } else { download(out.u8, name); this.saved = last; }
    if (out.moved.length) toast(Tf('{n} file(s) grew and moved to the free space at the end of the game', { n: out.moved.length }));
    DSFrame.update();
  },
  async play() {
    if (!this.g) return;
    if (!this.canPlay) { toast(T('Playing needs melonDS next to Ember Studio DS (a folder named melonds)'), 'err'); return; }
    const out = await this.build(); if (!out) return;
    try { await Host.call('POST', '/api/melonds', out.u8, true); toast(T('melonDS is starting with the game as it is now')); }
    catch (e) { toast(T(e.message), 'err'); }
  },

  // ---------- the screens ----------
  show(tab) {
    if (!this.g && tab !== 'start') tab = 'start';
    DataTable.leave(tab);
    for (const k of Object.keys(this.peekView)) if (k !== tab) delete this.peekView[k];
    DSFrame.closePop(); DSFrame.context(null);
    if (tab !== this.tab && typeof DSMonPix !== 'undefined' && DSMonPix.on) DSMonPix.close();   // the pixel workbench goes with its screen (maps.js keeps its own)
    this.tab = tab;
    const root = $('#main'); root.replaceChildren(); root.className = 'ds-' + tab;
    try { this.screens[tab].call(this, root); }
    catch (e) { console.error(e); root.append(h('div', { class: 'panel err' }, T('Error') + ': ' + e.message)); }
    DSFrame.update();
  },
  redraw() {
    const y = scrollY, a = document.activeElement, k = a && a.dataset && a.dataset.k;
    const lists = [...document.querySelectorAll('.tr-list')].map(e => e.scrollTop);
    this.show(this.tab); scrollTo(0, y);
    document.querySelectorAll('.tr-list').forEach((e, i) => { if (lists[i] != null) e.scrollTop = lists[i]; });
    if (k) { const e = $(`[data-k="${k}"]`); if (e) e.focus(); }
  },
  step(label, fn, redraw) {
    try { this.g.change(label, fn, { tab: this.tab }); } catch (e) { toast(T(e.message), 'err'); this.redraw(); return false; }
    if (redraw) this.redraw();
    return true;
  },
  undo() { const l = this.g && this.g.back(); if (l) { toast(T('Undone') + ': ' + l); this.redraw(); } },
  redo() { const l = this.g && this.g.forward(); if (l) { toast(T('Redone') + ': ' + l); this.redraw(); } },
  goTo(n) { if (!this.g) return; this.g.goTo(n); this.redraw(); },

  // Card or Table, kept per place (Wild Pokémon and Text have one view); a name in a row opens its card for this visit
  view(p) {
    if (!this.views) { try { this.views = JSON.parse(localStorage.getItem(VIEWS_KEY) || '{}') || {}; } catch (e) { this.views = {}; } }
    return this.peekView[p] || this.views[p] || 'table';
  },
  viewSwitch(p) {
    const cur = this.view(p), go = v => { delete this.peekView[p]; this.views[p] = v; try { localStorage.setItem(VIEWS_KEY, JSON.stringify(this.views)); } catch (e) { /* private mode */ } this.show(p); };
    return [h('span', { class: 'lab' }, T('View')), h('div', { class: 'seg' },
      h('button', { class: cur === 'card' ? 'on' : '', title: 'One at a time, with everything about it', onclick: () => go('card') }, Frame.icon('card'), T('Card')),
      h('button', { class: cur === 'table' ? 'on' : '', title: 'All of them in rows: compare, sort, change many at once', onclick: () => go('table') }, Frame.icon('table'), T('Table')))];
  },
  open(place, id) { this.sel[place] = id; if (place !== 'wild' && place !== 'text') this.peekView[place] = 'card'; this.show(place); scrollTo(0, 0); },

  // ---------- small parts ----------
  // the list on the start side of a card: items [[id, label, sub]], with its own Find
  list(items, cur, onpick, key, two, pic) {
    const box = h('div', { class: 'tr-list' + (two ? ' ds-two' : '') + (pic ? ' ds-pics' : '') });   // two: the sub on a line of its own; pic(id): a picture first
    const fill = q => {
      box.replaceChildren(); q = (q || '').trim().toLowerCase();
      for (const [id, label, sub] of items) {
        if (q && !(String(id) === q || label.toLowerCase().includes(q) || (sub || '').toLowerCase().includes(q))) continue;
        box.append(h('button', { class: 'tr-item' + (id === cur ? ' sel' : ''), onclick: () => onpick(id) }, pic ? pic(id) : null, h('span', { class: 'tr-id' }, D('#' + id)), h('bdi', { class: 'tr-name' }, D(label)), sub ? h('span', { class: 'muted' }, D(sub)) : null));
      }
    };
    const s = h('input', { type: 'search', placeholder: 'Find…', value: this.q[key] || '', oninput: () => { this.q[key] = s.value; fill(s.value); } });
    fill(s.value);
    requestAnimationFrame(() => { const e = box.querySelector('.sel'); if (e) box.scrollTop = e.offsetTop - box.clientHeight / 2; });
    return h('div', { class: 'panel tr-left' }, s, box);
  },
  card(title, sub, ...kids) {
    return h('div', { class: 'panel tr-card' }, h('div', { class: 'tr-title' }, title, sub ? h('span', { class: 'muted' }, sub) : null), ...kids);
  },
  split(left, right) { return h('div', { class: 'cols it-cols' }, left, right); },
  sec(title, ...kids) { return h('div', { class: 'tr-sec' }, h('h4', {}, T(title)), ...kids); },
  field(label, el, help) { return h('label', { class: 'field' }, T(label), el, help ? h('small', { class: 'muted' }, T(help)) : null); },
  num(v, min, max, onset, k) {
    const i = h('input', { type: 'number', min, max, value: v, 'data-k': k, onchange: () => {
      let x = Math.round(+i.value); if (!Number.isFinite(x)) x = v; x = Math.max(min, Math.min(max, x)); i.value = x;
      if (x !== v) { onset(x); v = x; }
    } });
    return i;
  },
  pick(names, v, onset, k, opts = {}) {
    const s = h('select', { 'data-k': k, dir: 'ltr', onchange: () => onset(+s.value) });
    const from = opts.from || 0;
    if (opts.none) s.append(h('option', { value: 0 }, '—'));
    for (let i = opts.none ? Math.max(1, from) : from; i < names.length; i++) s.append(h('option', { value: i }, D((opts.numbers ? i + ' ' : '') + (names[i] || '#' + i))));
    if (v >= names.length || v < from) s.append(h('option', { value: v }, D('#' + v)));
    s.value = v; return s;
  },
  textIn(v, onset, k, max) {
    const i = h('input', { type: 'text', value: v, dir: 'ltr', 'data-k': k, maxlength: max || 200, onchange: () => { if (i.value !== v) { if (onset(i.value) !== false) v = i.value; else i.value = v; } } });
    return i;
  },
  sw(label, on, fn) { return h('label', { class: 'ds-sw' }, h('input', { type: 'checkbox', checked: on, onchange: e => fn(e.target.checked) }), T(label)); },
  mini(label, onclick, opts = {}) { return h('button', { class: 'fr-btn ds-mini', title: opts.title || '', disabled: !!opts.disabled, onclick }, opts.icon ? Frame.icon(opts.icon) : null, label ? T(label) : null); },
  typePill(t) { return DataTable.typePill(this.g.types[t] || '?', TYPE_COLORS[t]); },
  types(a, b) { return h('span', { class: 'ds-types' }, this.typePill(a), b !== a ? this.typePill(b) : null); },
  speciesNames() { return this.g.species.slice(0, 494); },
  monIds() { const ids = []; for (let i = 1; i < Math.min(this.g.monCount, 494); i++) ids.push(i); return ids; },
  // who learns each move by level (for the move card), worked out once per state of the game
  learners() {
    if (this._learners) return this._learners;
    const map = new Map();
    for (const i of this.monIds()) for (const e of this.g.learnset(i)) { if (!map.has(e.move)) map.set(e.move, []); map.get(e.move).push([i, e.level]); }
    return (this._learners = map);
  },
  // Search (Ctrl K): names of Pokémon, moves, trainers and Platinum's places
  searchAll(q) {
    q = q.trim().toLowerCase(); if (!q) return [];
    const g = this.g, res = [], add = (score, e) => res.push([score, e]);
    const score = s => { s = (s || '').toLowerCase(); return s === q ? 0 : s.startsWith(q) ? 1 : s.includes(q) ? 2 : -1; };
    for (const i of this.monIds()) { const s = score(g.species[i]); if (s >= 0 || String(i) === q) add(s < 0 ? 0 : s, { tab: 'pokemon', title: g.species[i], sub: '#' + i + ' · ' + T('Pokémon'), pic: () => DSGfx.iconCanvas(i, 32), go: () => this.open('pokemon', i) }); }
    for (let i = 1; i < g.moveCount; i++) { const s = score(g.moveNames[i]); if (s >= 0) add(s + .1, { tab: 'moves', title: g.moveNames[i], sub: '#' + i + ' · ' + T('Move'), go: () => this.open('moves', i) }); }
    for (let i = 1; i < g.trainerCount; i++) {
      const n = g.trainerName(i), c = g.trClasses[g.t.trdata.get(i)[1]] || '', s = Math.max(score(n), score(c) >= 0 ? score(c) + 1 : -1);
      if (s >= 0) add(s + .2, { tab: 'trainers', title: (c + ' ' + n).trim(), sub: '#' + i + ' · ' + T('Trainer'), go: () => this.open('trainers', i) });
    }
    const places = g.areaNames();
    if (places) for (const [i, names] of places) { const s = Math.min(...names.map(score).map(x => x < 0 ? 9 : x)); if (s < 9) add(s + .3, { tab: 'wild', title: names.join(' / '), sub: '#' + i + ' · ' + T('Wild Pokémon'), go: () => this.open('wild', i) }); }
    for (const f of this.searchMore) f(q, add, score);
    res.sort((a, b) => a[0] - b[0] || a[1].title.length - b[1].title.length);
    return res.slice(0, 60).map(x => x[1]);
  },
  findText(q) { this.textFind = q; this.show('text'); },

  screens: {},
};

// ---------- no game open ----------
DS.screens.start = function (root) {
  const card = (ic, title, text, onclick, primary) => h('button', { class: 'homecard' + (primary ? ' primary' : ''), onclick }, h('span', { class: 'hc-icon' }, Frame.icon(ic)), h('b', {}, title), h('span', { class: 'muted' }, text));
  const wrap = h('div', { class: 'st0' },
    h('div', { class: 'panel home-hero' }, h('h2', {}, h('img', { src: 'ember/icon.png', alt: '' }), 'Ember Studio DS', h('span', { class: 'ds-tag' }, T('Preview'))),
      h('p', { class: 'muted' }, T('Edit the maps, Pokémon, moves, trainers, wild Pokémon and all the text of Pokémon Platinum, HeartGold and SoulSilver.'))),
    h('div', { class: 'homecards' },
      card('open', 'Open a DS game', T('Platinum, HeartGold or SoulSilver (US). Your file stays as it is: you download a new .nds when you want.'), () => this.openGame(), true)));
  if (Host.ok) {
    const roms = this.recent();
    if (roms.length) wrap.append(h('div', { class: 'panel' }, h('h3', {}, T('Recent games')),
      h('div', { class: 'recent' }, ...roms.map(p => h('button', { class: 'recentp', title: p, onclick: () => this.openPath(p) }, Frame.icon('open'), D(p.split(/[\\/]/).pop()), h('span', { class: 'muted' }, D(p)))))));
  }
  wrap.append(
    h('div', { class: 'panel ds-note' }, h('h3', {}, T('A preview')),
      h('p', {}, T('The games this version writes are checked byte by byte: everything you did not change stays exactly the same. Platinum and HeartGold games it wrote were played in melonDS. Keep a copy of your ROM and test your game before you share it.'))),
    h('div', { class: 'panel' }, h('h3', {}, T('Not in this version yet')),
      h('p', { class: 'muted' }, T('Scripts, music, the starters (they live in the game code), and Hebrew inside the game.'))));
  root.append(wrap);
};

// ---------- the whole game (the gem): the areas and their places ----------
DS.screens.home = function (root) {
  const g = this.g, places = g.areaNames();
  const DESC = {
    maps: () => { try { return Tf('{n} maps: walls, ground, people, doors and signs', { n: DSMaps.of(g).count }); } catch (e) { return T('The maps of the game'); } },
    wild: () => Tf('{n} areas: grass, water and fishing', { n: g.encCount }) + (places ? '' : ' · ' + T('by number')),
    text: () => Tf('{n} text files: every line the game says', { n: g.banksCount }),
    pokemon: () => Tf('{n} Pokémon: stats, evolutions and the moves they learn', { n: this.monIds().length }),
    trainers: () => Tf('{n} trainers and their teams', { n: g.trainerCount - 1 }),
    moves: () => Tf('{n} moves: power, type and who learns them', { n: g.moveCount - 1 }),
  };
  const area = a => h('section', { class: 'gb-area', 'data-area': a.id },
    h('header', {}, h('div', {}, h('h2', {}, T(a.name)), h('p', {}, T(a.sub))), h('small', {}, a.places.length === 1 ? T('1 place') : Tf('{n} places', { n: a.places.length }))),
    ...a.places.map(k => h('button', { class: 'gb-place', 'data-tab': k, onclick: () => this.show(k) }, h('span', { class: 'ds-big' }, DSFrame.icon(k)),
      h('span', {}, h('b', {}, T(DSFrame.PLACE[k])), h('small', {}, (DESC[k] || this.placeDesc[k])())), Frame.icon('chev'))));
  const grid = h('div', { class: 'gb ds-gb' }, h('div', { class: 'gb-hint' }, T('This is the whole game. Click a place to open it.')), ...DSFrame.AREAS.map(area));
  const info = h('div', { class: 'gb-legend ds-info' },
    h('b', {}, D(g.name)), D(' · ' + g.code + ' · '), T('Not in this version yet') + ': ', T('scripts, music'));
  root.append(h('div', { class: 'gb-wrap' }, grid, info));
};

// ---------- Cast › Pokémon ----------
const GROWTH = ['Medium Fast', 'Erratic', 'Fluctuating', 'Medium Slow', 'Fast', 'Slow'];
const EGG = ['—', 'Monster', 'Water 1', 'Bug', 'Flying', 'Field', 'Fairy', 'Grass', 'Human-Like', 'Water 3', 'Mineral', 'Amorphous', 'Water 2', 'Ditto', 'Dragon', 'Undiscovered'];
const GENDER = [[0, 'Always male'], [31, '7 male : 1 female'], [63, '3 male : 1 female'], [127, '1 male : 1 female'], [191, '1 male : 3 female'], [223, '1 male : 7 female'], [254, 'Always female'], [255, 'No gender']];
const STATS = [['hp', 'HP'], ['atk', 'Attack'], ['def', 'Defense'], ['spa', 'Sp. Atk'], ['spd', 'Sp. Def'], ['spe', 'Speed']];

DS.screens.pokemon = function (root) {
  const g = this.g, tf = this.typeF.pokemon == null ? -1 : this.typeF.pokemon;
  const dots = () => [DataTable.dv(), DataTable.lab('Type'), ...DataTable.dots(g.types, TYPE_COLORS, tf, i => { this.typeF.pokemon = i; this.show('pokemon'); })];
  if (this.view('pokemon') === 'table') {
    const nm = i => g.species[i] || '#' + i, m = i => g.mon(i);
    const stat = (k, name, w) => ({ k, name, num: true, w, get: i => m(i)[k], set: (i, v) => g.setMon(i, k, v), min: 1, max: 255 });
    const def = {
      key: 'ds-pokemon', place: T('Pokémon'), ids: () => this.monIds(), sort: ['no', 1], name: nm,
      show: i => { const a = m(i), q = (this.q.pokemonT || '').trim().toLowerCase(); return (tf < 0 || a.type1 === tf || a.type2 === tf) && (!q || nm(i).toLowerCase().includes(q) || String(i) === q); },
      what: n => tf >= 0 ? Tf('{n} {type} Pokémon', { n, type: g.types[tf] }) : Tf('{n} Pokémon', { n }),
      count: (n, all) => Tf('{n} of {all} Pokémon', { n, all }),
      cols: [
        { k: 'ic', name: '', head: '', w: 44, cls: 'ic', nosort: true, get: () => '', cell: i => DSGfx.iconCanvas(i, 32) },
        { k: 'no', name: '#', w: 52, cls: 'no', get: i => i, cell: i => document.createTextNode(String(i).padStart(3, '0')) },   // 001, as 0.7
        { k: 'name', name: 'Name', w: 136, get: nm, cell: i => DataTable.nameLink(nm(i), () => this.open('pokemon', i)) },
        { k: 'types', name: 'Types', w: 150, get: i => g.types[m(i).type1], sortv: i => m(i).type1 * 32 + m(i).type2, cell: i => this.types(m(i).type1, m(i).type2) },
        stat('hp', 'HP', 56), stat('atk', 'Attack', 64), stat('def', 'Defense', 70), stat('spe', 'Speed', 62), stat('spa', 'Sp. Atk', 66), stat('spd', 'Sp. Def', 66),
        { k: 'tot', name: 'Total', num: true, w: 60, cls: 'ds-tot', get: i => { const a = m(i); return a.hp + a.atk + a.def + a.spe + a.spa + a.spd; } },
        { k: 'catch', name: 'Catch rate', num: true, w: 84, get: i => m(i).catch, set: (i, v) => g.setMon(i, 'catch', v), min: 0, max: 255 },
        { k: 'exp', name: 'Base experience', head: 'Exp.', num: true, w: 58, get: i => m(i).exp, set: (i, v) => g.setMon(i, 'exp', v), min: 0, max: 255 },
        { k: 'ab', name: 'Abilities', get: i => [m(i).ab1, m(i).ab2].filter(Boolean).map(a => g.abilities[a]).join(' · '), cell: i => h('span', { class: 'dim' }, D([m(i).ab1, m(i).ab2].filter((a, k, l) => a && l.indexOf(a) === k).map(a => g.abilities[a]).join(' · '))) },
      ],
    };
    const t = DataTable.mount(root, def);
    DSFrame.context([...this.viewSwitch('pokemon'), ...dots(), DataTable.dv(), DataTable.find(this.q.pokemonT, v => { this.q.pokemonT = v; t.refresh(); }), t.count]);
    return;
  }
  DSFrame.context([...this.viewSwitch('pokemon')]);
  const names = g.species, cur = this.sel.pokemon;
  const items = this.monIds().map(i => [i, names[i], g.types[g.mon(i).type1]]);
  const m = g.mon(cur), nm = names[cur], L = T('Pokémon') + ' · ' + nm;
  const set = (key, label) => v => this.step(L + ': ' + T(label), () => g.setMon(cur, key, v), key.startsWith('type') || STATS.some(s => s[0] === key));
  const ab = g.abilities, itn = g.itemNames, sp = this.speciesNames(), mv = g.moveNames;

  // base stats with bars
  const st = h('div', { class: 'ds-stats' }); let tot = 0;
  for (const [k, label] of STATS) { tot += m[k]; st.append(h('span', {}, T(label)), this.num(m[k], 1, 255, set(k, label), 'st-' + k), h('div', { class: 'ds-bar' }, h('i', { style: { width: Math.round(m[k] / 255 * 100) + '%' } }))); }
  st.append(h('span', { class: 'ds-total' }, T('Total')), h('b', { class: 'ds-total' }, D(tot)));
  const gsel = h('select', { 'data-k': 'gender', onchange: () => set('gender', 'gender')(+gsel.value) });
  for (const [v, l] of GENDER) gsel.append(h('option', { value: v }, T(l)));
  if (!GENDER.some(x => x[0] === m.gender)) gsel.append(h('option', { value: m.gender }, D(String(m.gender))));
  gsel.value = m.gender;
  const evs = h('div', { class: 'ds-evs' });
  DSGame.EVS.forEach((k, j) => evs.append(this.field(STATS.find(s => s[0] === k)[1], this.num(m.ev[j], 0, 3, set('ev_' + k, 'effort points'), 'ev' + k))));

  // evolutions
  const evo = g.evolutions(cur), et = h('table', { class: 'ds-t' }, h('tr', {}, h('th', {}, T('How')), h('th', {}, T('Needs')), h('th', {}, T('Becomes')), h('th')));
  const saveEvo = (list, label) => this.step(L + ': ' + T(label), () => g.setEvolutions(cur, list), true);
  evo.forEach((e, k) => {
    const kind = (DSGame.EVO[e.method] || ['', ''])[1];
    const upd = (key, v) => { const L2 = evo.map(x => Object.assign({}, x)); L2[k][key] = v; if (key === 'method') { const nk = (DSGame.EVO[v] || ['', ''])[1]; if (nk !== kind) L2[k].param = nk === 'level' ? 30 : 0; } saveEvo(L2, 'evolution'); };
    const meth = h('select', { 'data-k': 'em' + k, onchange: () => upd('method', +meth.value) });
    DSGame.EVO.forEach(([l], i) => { if (i) meth.append(h('option', { value: i }, T(l))); }); meth.value = e.method;
    const param = kind === 'level' ? this.num(e.param, 1, 100, v => upd('param', v), 'ep' + k)
      : kind === 'item' ? this.pick(g.itemNames, e.param, v => upd('param', v), 'ep' + k, { none: true })
      : kind === 'move' ? this.pick(mv, e.param, v => upd('param', v), 'ep' + k, { none: true })
      : kind === 'species' ? this.pick(sp, e.param, v => upd('param', v), 'ep' + k, { none: true })
      : kind === 'number' ? this.num(e.param, 0, 255, v => upd('param', v), 'ep' + k) : h('span', { class: 'muted' }, '—');
    et.append(h('tr', {}, h('td', {}, meth), h('td', {}, param), h('td', {}, this.pick(sp, e.species, v => upd('species', v), 'es' + k, { none: true })),
      h('td', { class: 'x' }, this.mini(null, () => saveEvo(evo.filter((_, j) => j !== k), 'evolution removed'), { icon: 'x', title: 'Remove' }))));
  });
  // level-up moves
  const ls = g.learnset(cur), lt = h('table', { class: 'ds-t' }, h('tr', {}, h('th', {}, T('Level')), h('th', {}, T('Move')), h('th')));
  const saveLs = (list, label) => this.step(L + ': ' + T(label), () => g.setLearnset(cur, list), true);
  ls.forEach((e, k) => {
    const upd = (key, v) => { const L2 = ls.map(x => Object.assign({}, x)); L2[k][key] = v; saveLs(L2, 'level-up moves'); };
    lt.append(h('tr', {}, h('td', {}, this.num(e.level, 1, 100, v => upd('level', v), 'll' + k)), h('td', {}, this.pick(mv, e.move, v => upd('move', v), 'lm' + k, { none: true })),
      h('td', { class: 'x' }, this.mini(null, () => saveLs(ls.filter((_, j) => j !== k), 'move removed'), { icon: 'x', title: 'Remove' }))));
  });
  const sorted = ls.every((e, k) => !k || ls[k - 1].level <= e.level);

  const cardEl = this.card(h('bdi', {}, D(nm)), h('span', { class: 'ds-sub' }, D(' #' + cur + ' '), this.types(m.type1, m.type2)),
    DSGfx.monHead(cur, h('div', { class: 'fields' },
      this.field('Name', this.textIn(nm, v => this.step(L + ': ' + T('name'), () => g.setLine(g.def.banks.species, cur, v.toUpperCase()), true), 'name', g.maxLen(g.def.banks.species))),
      this.field('Type 1', this.pick(g.types, m.type1, set('type1', 'type'), 't1')),
      this.field('Type 2', this.pick(g.types, m.type2, set('type2', 'type'), 't2')),
      this.field('Ability 1', this.pick(ab, m.ab1, set('ab1', 'ability'), 'a1', { none: true })),
      this.field('Ability 2', this.pick(ab, m.ab2, set('ab2', 'ability'), 'a2', { none: true })),
      this.field('Held item (50%)', this.pick(itn, m.item1, set('item1', 'held item'), 'i1', { none: true })),
      this.field('Held item (5%)', this.pick(itn, m.item2, set('item2', 'held item'), 'i2', { none: true }))),
    this.sec('Base stats', st)),
    this.sec('Catching and growing', h('div', { class: 'fields' },
      this.field('Catch rate', this.num(m.catch, 0, 255, set('catch', 'catch rate'), 'catch'), '3 = hard, 255 = easy'),
      this.field('Base experience', this.num(m.exp, 0, 255, set('exp', 'base experience'), 'exp')),
      this.field('Growth', this.pick(GROWTH.map(T), m.growth, set('growth', 'growth'), 'growth')),
      this.field('Gender', gsel),
      this.field('Friendship', this.num(m.friend, 0, 255, set('friend', 'friendship'), 'friend')),
      this.field('Egg cycles', this.num(m.egg, 0, 255, set('egg', 'egg cycles'), 'egg')),
      this.field('Egg group 1', this.pick(EGG.map(T), m.egg1, set('egg1', 'egg group'), 'eg1')),
      this.field('Egg group 2', this.pick(EGG.map(T), m.egg2, set('egg2', 'egg group'), 'eg2')),
      this.field('Safari flee rate', this.num(m.flee, 0, 255, set('flee', 'flee rate'), 'flee')))),
    this.sec('Effort points it gives (0–3)', evs),
    this.sec('Evolutions', evo.length ? et : h('p', { class: 'muted' }, T('Does not evolve.')),
      evo.length < 7 ? this.mini('Add an evolution', () => saveEvo(evo.concat([{ method: 4, param: 30, species: Math.min(cur + 1, 493) }]), 'evolution added'), { icon: 'plus' }) : null),
    this.sec('Moves it learns by level', lt, h('div', { class: 'row', style: { marginTop: '8px' } },
      ls.length < 20 ? this.mini('Add a move', () => saveLs(ls.concat([{ level: Math.min(100, (ls.length ? ls[ls.length - 1].level : 0) + 1), move: 1 }]), 'move added'), { icon: 'plus' }) : h('span', { class: 'muted' }, T('20 moves at most')),
      !sorted ? this.mini('Sort by level', () => saveLs(ls.slice().sort((a, b) => a.level - b.level), 'sorted by level')) : null)),
    this.monTms(cur));                                  // the TMs and HMs it can learn: js/ds/items.js
  root.append(this.split(this.list(items, cur, i => { this.sel.pokemon = i; this.show('pokemon'); }, 'pokemon', false, i => DSGfx.iconCanvas(i, 32)), cardEl));
};

// ---------- Things › Moves ----------
const CATS = ['Physical', 'Special', 'Status'];
DS.screens.moves = function (root) {
  const g = this.g, names = g.moveNames, tf = this.typeF.moves == null ? -1 : this.typeF.moves;
  const dots = () => [DataTable.dv(), DataTable.lab('Type'), ...DataTable.dots(g.types, TYPE_COLORS, tf, i => { this.typeF.moves = i; this.show('moves'); })];
  if (this.view('moves') === 'table') {
    const ids = []; for (let i = 1; i < g.moveCount; i++) ids.push(i);
    const nm = i => names[i] || '#' + i, m = i => g.move(i);
    const byte = (k, name, min, max, w, head) => ({ k, name, head, num: true, w, get: i => m(i)[k], set: (i, v) => g.setMove(i, k, v), min, max });
    const def = {
      key: 'ds-moves', place: T('Moves'), ids: () => ids, sort: ['no', 1], name: nm,
      show: i => { const q = (this.q.movesT || '').trim().toLowerCase(); return (tf < 0 || m(i).type === tf) && (!q || nm(i).toLowerCase().includes(q) || String(i) === q); },
      what: n => tf >= 0 ? Tf('{n} {type} moves', { n, type: g.types[tf] }) : Tf('{n} moves', { n }),
      count: (n, all) => Tf('{n} of {all} moves', { n, all }),
      cols: [
        { k: 'no', name: '#', w: 52, cls: 'no', get: i => i },
        { k: 'name', name: 'Name', w: 150, get: nm, cell: i => DataTable.nameLink(nm(i), () => this.open('moves', i)) },
        { k: 'type', name: 'Type', w: 96, get: i => g.types[m(i).type] || '', sortv: i => m(i).type, cell: i => this.typePill(m(i).type) },
        { k: 'cat', name: 'Category', w: 120, get: i => T(CATS[m(i).cat] || '?'), cell: i => h('span', { class: 'ds-kind' + (m(i).cat === 2 ? ' dim' : '') }, DSGfx.kindCanvas(m(i).cat, 32), T(CATS[m(i).cat] || '?')) },   // the game's own icon
        byte('power', 'Power', 0, 255, 66), byte('acc', 'Accuracy', 0, 100, 78), byte('pp', 'PP', 1, 64, 54), byte('chance', 'Effect chance', 0, 100, 84, 'Effect %'),
        { k: 'prio', name: 'Priority', num: true, w: 70, get: i => m(i).prio, set: (i, v) => g.setMove(i, 'prio', v), min: -7, max: 7, cell: i => { const p = m(i).prio; return h('span', { class: p ? '' : 'dim' }, D(p > 0 ? '+' + p : p < 0 ? '−' + -p : '0')); } },
        { k: 'effect', name: 'Effect number', head: 'Effect', num: true, w: 66, get: i => m(i).effect, cell: i => h('span', { class: 'dim' }, D(m(i).effect)) },
        { k: 'learn', name: 'Learned by level', get: i => (this.learners().get(i) || []).length, num: true, w: 96, cell: i => { const n = (this.learners().get(i) || []).length; return h('span', { class: n ? '' : 'dim' }, D(n)); } },
        ...(this.moveCols || []).flatMap(f => f(g)),   // columns other files add (js/ds/tutors.js: Taught by)
      ],
    };
    const t = DataTable.mount(root, def);
    DSFrame.context([...this.viewSwitch('moves'), ...dots(), DataTable.dv(), DataTable.find(this.q.movesT, v => { this.q.movesT = v; t.refresh(); }), t.count]);
    return;
  }
  DSFrame.context([...this.viewSwitch('moves')]);
  const cur = this.sel.moves, n = g.moveCount;
  const items = []; for (let i = 1; i < n; i++) { const m = g.move(i); items.push([i, names[i], g.types[m.type] + (m.power > 1 ? ' · ' + m.power : '')]); }
  const m = g.move(cur), L = T('Moves') + ' · ' + names[cur];
  const set = (key, label) => v => this.step(L + ': ' + T(label), () => g.setMove(cur, key, v), key === 'type' || key === 'power' || key === 'cat');
  const banks = g.def.banks, descBank = banks.moves - 1, capsBank = banks.moves + 1;
  const desc = h('textarea', { dir: 'ltr', rows: 4, 'data-k': 'desc', class: 'ds-desc', onchange: () => this.step(L + ': ' + T('description'), () => g.setLine(descBank, cur, desc.value)) });
  desc.value = g.line(descBank, cur);
  const who = (this.learners().get(cur) || []).slice().sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const cardEl = this.card(h('bdi', {}, D(names[cur])), h('span', { class: 'ds-sub' }, D(' #' + cur + ' '), this.typePill(m.type), D(' '), DSGfx.kindCanvas(m.cat, 32), D(' '), T(CATS[m.cat] || '')),
    h('div', { class: 'fields' },
      this.field('Name', this.textIn(names[cur], v => this.step(L + ': ' + T('name'), () => { g.setLine(banks.moves, cur, v); g.setLine(capsBank, cur, v.toUpperCase()); }, true), 'name', g.maxLen(banks.moves))),
      this.field('Type', this.pick(g.types, m.type, set('type', 'type'), 'type')),
      this.field('Kind', this.pick(CATS.map(T), m.cat, set('cat', 'kind'), 'cat'), 'In Gen 4 each move has its own kind'),
      this.field('Power', this.num(m.power, 0, 255, set('power', 'power'), 'power'), '0 = no damage'),
      this.field('Accuracy %', this.num(m.acc, 0, 100, set('acc', 'accuracy'), 'acc'), '0 = never misses'),
      this.field('PP (uses)', this.num(m.pp, 1, 64, set('pp', 'PP'), 'pp')),
      this.field('Priority', this.num(m.prio, -7, 7, set('prio', 'priority'), 'prio'), '+1 goes first, −1 goes last'),
      this.field('Chance of the extra effect %', this.num(m.chance, 0, 100, set('chance', 'effect chance'), 'chance'))),
    h('details', { class: 'tr-sec' }, h('summary', {}, T('Advanced')), h('div', { class: 'fields' },
      this.field('Effect number', this.num(m.effect, 0, 511, set('effect', 'effect'), 'effect')),
      this.field('Who it hits (number)', this.num(m.target, 0, 0xFFFF, set('target', 'target'), 'target')),
      this.field('Flags', this.num(m.flags, 0, 255, set('flags', 'flags'), 'flags')))),
    this.sec('Description', desc, h('p', { class: 'muted' }, T('A new line: Enter. The game shows it in the bag and the summary screens.'))),
    this.sec('Who learns it', h('div', { class: 'muted' }, T('By level') + ' (' + who.length + '):'),
      who.length ? h('div', { class: 'mv-who' }, ...who.map(([s, lv]) => h('button', { class: 'chip', onclick: () => this.open('pokemon', s) }, D(g.species[s] + ' ' + T('lv') + ' ' + lv)))) : h('p', { class: 'muted' }, '—'),
      this.moveTms(cur)));                              // the TMs and HMs that teach it: js/ds/items.js
  root.append(this.split(this.list(items, cur, i => { this.sel.moves = i; this.show('moves'); }, 'moves'), cardEl));
};

// ---------- Cast › Trainers ----------
DS.screens.trainers = function (root) {
  const g = this.g, cls = g.trClasses;
  if (this.view('trainers') === 'table') {
    const ids = []; for (let i = 1; i < g.trainerCount; i++) ids.push(i);
    const memo = new Map(), tr = i => { if (!memo.has(i)) memo.set(i, g.trainer(i)); return memo.get(i); };
    const nm = i => g.trainerName(i) || '—', top = i => Math.max(0, ...tr(i).team.map(p => p.level));
    const def = {
      key: 'ds-trainers', place: T('Trainers'), ids: () => { memo.clear(); return ids; }, sort: ['no', 1], name: i => ((cls[tr(i).cls] || '') + ' ' + nm(i)).trim(),
      show: i => { const q = (this.q.trainersT || '').trim().toLowerCase(); if (!q) return true; const t = tr(i); return String(i) === q || nm(i).toLowerCase().includes(q) || (cls[t.cls] || '').toLowerCase().includes(q) || t.team.some(p => (g.species[p.species] || '').toLowerCase().includes(q)); },
      what: n => Tf('{n} trainers', { n }), count: (n, all) => Tf('{n} of {all} trainers', { n, all }),
      after: i => memo.delete(i),
      cols: [
        { k: 'no', name: '#', w: 52, cls: 'no', get: i => i },
        { k: 'name', name: 'Name', w: 120, get: nm, cell: i => DataTable.nameLink(nm(i), () => this.open('trainers', i)) },
        { k: 'cls', name: 'Class', w: 150, get: i => cls[tr(i).cls] || '', cell: i => h('span', { class: 'dim' }, D(cls[tr(i).cls] || '')) },
        { k: 'n', name: 'Pokémon', num: true, w: 70, get: i => tr(i).team.length },
        { k: 'top', name: 'Highest level', head: 'Top level', num: true, w: 76, get: top, min: 1, max: 100,
          set: (i, v) => { const t = JSON.parse(JSON.stringify(g.trainer(i))), d = v - Math.max(...t.team.map(p => p.level)); for (const p of t.team) p.level = Math.max(1, Math.min(100, p.level + d)); g.setTrainer(i, t); memo.delete(i); } },
        { k: 'dbl', name: 'Double battle', head: 'Double', w: 66, get: i => tr(i).double ? 1 : 0, cell: i => tr(i).double ? T('Yes') : '' },
        { k: 'team', name: 'Team', get: i => tr(i).team.map(p => g.species[p.species]).join(' '), nosort: true,
          cell: i => h('span', { class: 'dim ds-team' }, D(tr(i).team.map(p => (g.species[p.species] || '#' + p.species) + ' ' + p.level).join(' · '))) },
      ],
    };
    const t = DataTable.mount(root, def);
    DSFrame.context([...this.viewSwitch('trainers'), DataTable.dv(), DataTable.find(this.q.trainersT, v => { this.q.trainersT = v; t.refresh(); }), t.count,
      DataTable.dv(), h('span', { class: 'lab ds-hint' }, T('Top level moves the whole team'))]);
    return;
  }
  DSFrame.context([...this.viewSwitch('trainers')]);
  const cur = this.sel.trainers;
  const items = []; for (let i = 1; i < g.trainerCount; i++) { const a = g.t.trdata.get(i); items.push([i, g.trainerName(i) || '—', cls[a[1]] || '']); }
  const t = g.trainer(cur), L = T('Trainers') + ' · ' + ((cls[t.cls] || '') + ' ' + g.trainerName(cur)).trim();
  const save = (label, fn) => this.step(L + ': ' + T(label), () => { const c = JSON.parse(JSON.stringify(t)); fn(c); g.setTrainer(cur, c); }, true);
  const itn = g.itemNames, sp = this.speciesNames(), mv = g.moveNames;
  const team = h('div', { class: 'ds-mon' });
  t.team.forEach((p, k) => {
    const upd = (label, fn) => save(label, c => fn(c.team[k]));
    team.append(h('div', { class: 'ds-slot' },
      h('div', { class: 'ds-slot-head' }, h('span', { class: 'ds-slot-n' }, D(k + 1)), this.pick(sp, p.species, v => upd('Pokémon', q => { q.species = v; q.form = 0; }), 'ps' + k, { none: true }),
        this.mini(null, () => save('Pokémon removed', c => { c.team.splice(k, 1); }), { icon: 'x', title: 'Remove', disabled: t.team.length <= 1 })),
      h('div', { class: 'fields' },
        this.field('Level', this.num(p.level, 1, 100, v => upd('level', q => { q.level = v; }), 'pl' + k)),
        this.field('Strength (0–255)', this.num(p.iv, 0, 255, v => upd('strength', q => { q.iv = v; }), 'pi' + k)),
        t.held ? this.field('Held item', this.pick(itn, p.item, v => upd('held item', q => { q.item = v; }), 'ph' + k, { none: true })) : null),
      t.moves ? h('div', { class: 'fields' }, ...[0, 1, 2, 3].map(j => this.field(T('Move') + ' ' + (j + 1), this.pick(mv, (p.moves || [])[j] || 0, v => upd('moves', q => { q.moves = q.moves || [0, 0, 0, 0]; q.moves[j] = v; }), 'pm' + k + j, { none: true }))))
        : h('p', { class: 'muted' }, T('Moves: the ones it knows at this level.'))));
  });
  const cardEl = this.card(h('bdi', {}, D(g.trainerName(cur) || '—')), h('span', { class: 'ds-sub' }, D(' #' + cur + ' · ' + (cls[t.cls] || ''))),
    h('div', { class: 'fields' },
      this.field('Name', this.textIn(g.trainerName(cur), v => this.step(L + ': ' + T('name'), () => g.setLine(g.def.banks.trNames, cur, v), true), 'name', g.maxLen(g.def.banks.trNames))),
      this.field('Class', this.pick(cls, t.cls, v => save('class', c => { c.cls = v; }), 'cls')),
      this.field('AI flags', this.num(t.ai, 0, 0xFFFFFFFF, v => save('AI', c => { c.ai = v; }), 'ai')),
      ...[0, 1, 2, 3].map(k => this.field(T('Battle item') + ' ' + (k + 1), this.pick(itn, t.items[k], v => save('battle items', c => { c.items[k] = v; }), 'it' + k, { none: true })))),
    h('div', { class: 'row wrap ds-sws' },
      this.sw('Double battle: two Pokémon at once', t.double, v => save('double battle', c => { c.double = v; })),
      this.sw('Moves chosen here', t.moves, v => save('moves chosen here', c => { c.moves = v; for (const p of c.team) if (v && !p.moves) p.moves = g.learnset(p.species).filter(e => e.level <= p.level).slice(-4).map(e => e.move).concat([0, 0, 0, 0]).slice(0, 4); })),
      this.sw('Held items', t.held, v => save('held items', c => { c.held = v; }))),
    this.sec('Team', team, t.team.length < 6 ? h('div', { style: { marginTop: '10px' } }, this.mini('Add a Pokémon', () => save('Pokémon added', c => { const last = c.team[c.team.length - 1] || { level: 5, iv: 0, abil: 0 }; c.team.push({ iv: last.iv, abil: 0, level: last.level, species: 1, form: 0, item: 0, moves: c.moves ? [33, 0, 0, 0] : null, seal: 0 }); }), { icon: 'plus' })) : null));
  root.append(this.split(this.list(items, cur, i => { this.sel.trainers = i; this.show('trainers'); }, 'trainers'), cardEl));
};

// ---------- World › Wild Pokémon ----------
DS.screens.wild = function (root) {
  const g = this.g, sp = g.species, cur = this.sel.wild;
  const items = [], places = g.areaNames();
  for (let i = 0; i < g.encCount; i++) {
    const e = g.encounters(i), first = [];
    for (const gr of e.groups) for (const s of gr.slots) if (s.species && s.species < sp.length && !first.includes(sp[s.species]) && first.length < 3) first.push(sp[s.species]);
    const pl = places && places.get(i);
    if (first.length) items.push(pl ? [i, pl.join(' / '), first.join(', ')] : [i, first.join(', '), '']);
  }
  DSFrame.context([h('span', { class: 'cnt' }, Tf('{n} areas with wild Pokémon', { n: items.length })), places ? null : h('span', { class: 'lab ds-hint' }, T('HeartGold and SoulSilver: areas by number, named by their first Pokémon'))]);
  const e = g.encounters(cur), L = T('Wild Pokémon') + ' · #' + cur, names = this.speciesNames();
  const setAt = (label, at, redraw) => v => this.step(L + ': ' + T(label), () => g.setSlot(cur, at, v), redraw);
  const pl = places && places.get(cur);
  const groups = h('div', { class: 'ds-groups' });
  for (const gr of e.groups) {
    if (!gr.slots.some(s => s.species) && !(e.rates[gr.label] && e.rates[gr.label].v)) continue;
    const t = h('table', { class: 'ds-t' }, h('tr', {}, h('th', {}, '%'), h('th', {}, T('Pokémon')), h('th', {}, T('Level'))));
    gr.slots.forEach((s, k) => {
      const lv = s.lv ? this.num(s.min, 1, 100, setAt('level', s.lv), gr.label + 'l' + k)
        : s.minAt ? h('span', { class: 'ds-lv' }, this.num(s.min, 1, 100, setAt('level', s.minAt), gr.label + 'n' + k), D('–'), this.num(s.max, 1, 100, setAt('level', s.maxAt), gr.label + 'x' + k)) : h('span', { class: 'muted' }, s.replaces ? T('replaces a slot') + ' ' + s.replaces : '');
      t.append(h('tr', {}, h('td', { class: 'ds-rate' }, s.pct ? D(s.pct + '%') : ''), h('td', {}, this.pick(names, s.species, setAt('Pokémon', s.spAt), gr.label + 's' + k, { none: true })), h('td', {}, lv)));
    });
    const r = e.rates[gr.label];
    groups.append(h('div', { class: 'ds-group' }, h('div', { class: 'ds-group-head' }, h('b', {}, T(gr.label)),
      r ? h('label', { class: 'ds-rate-in' }, T('How often'), this.num(r.v, 0, 255, setAt('rate', r.at, true), gr.label + 'r')) : null), t));
  }
  const cardEl = this.card(pl ? h('bdi', {}, D(pl.join(' / '))) : T('Wild Pokémon area'), h('span', { class: 'ds-sub' }, D(' #' + cur)),
    places ? null : h('p', { class: 'muted' }, T('Area numbers are the game\'s own; the list shows the first Pokémon of each area. Which map uses an area is in the map headers (next version).')),
    h('p', { class: 'muted ds-help' }, T('How often: 0 = never. The % column is how often each slot comes up.')), groups);
  root.append(this.split(this.list(items, cur, i => { this.sel.wild = i; this.show('wild'); }, 'wild', !!places), cardEl));
};

// ---------- Story › Text ----------
DS.screens.text = function (root) {
  const g = this.g, cur = this.sel.text, n = g.banksCount;
  const known = {}; for (const [k, b] of Object.entries(g.def.banks)) known[b] = k;
  const KN = { species: 'Pokémon names', moves: 'Move names', items: 'Item names', abilities: 'Abilities', types: 'Types', trClasses: 'Trainer classes', trNames: 'Trainer names' };
  const items = [];
  for (let b = 0; b < n; b++) { let first = ''; try { const L = g.lines(b); first = (L.find(x => x && x.trim()) || '').replace(/\n/g, ' ').slice(0, 40); } catch (e) { first = '?'; } items.push([b, known[b] ? T(KN[known[b]]) : first, '']); }
  // Find in all the text: on the context pill, as in 0.7
  const q = h('input', { type: 'search', class: 'ctx-find ds-tfind', placeholder: 'Find in all the text…', value: this.textFind || '', spellcheck: 'false', onchange: () => { this.textFind = q.value; this.show('text'); } });
  const count = h('span', { class: 'cnt' });
  DSFrame.context([h('span', { class: 'lab' }, T('Find')), q, count, this.textFind ? h('button', { onclick: () => { this.textFind = null; this.show('text'); } }, Frame.icon('x'), T('Clear')) : null]);
  const left = this.list(items, cur, b => { this.sel.text = b; this.textFind = null; this.show('text'); }, 'text');
  if (this.textFind && this.textFind.length >= 2) {
    const want = this.textFind.toLowerCase(), hits = h('div', { class: 'ds-hits' }); let c = 0;
    for (let b = 0; b < n && c < 200; b++) { let L; try { L = g.lines(b); } catch (e) { continue; } L.forEach((s, i) => { if (c < 200 && s.toLowerCase().includes(want)) { c++; hits.append(h('button', { onclick: () => { this.sel.text = b; this.textFind = null; this.jump = i; this.show('text'); } }, h('span', { class: 'n' }, D(b + '.' + i)), h('bdi', { dir: 'ltr' }, D(s.replace(/\n/g, ' ⏎ '))))); } }); }
    count.textContent = Tf('{n} lines found', { n: c >= 200 ? '200+' : c });
    root.append(this.split(left, this.card(T('Find in all the text'), h('span', { class: 'ds-sub' }, D(' “' + this.textFind + '”')), hits)));
    return;
  }
  const L = g.lines(cur), orig = this.origLines(cur);
  count.textContent = Tf('{n} lines', { n: L.length });
  const box = h('div', { class: 'ds-lines' });
  const shown = Math.min(L.length, 400);
  for (let i = 0; i < shown; i++) {
    const ta = h('textarea', { dir: 'ltr', rows: Math.min(6, 1 + (L[i].match(/\n/g) || []).length), 'data-k': 'ln' + i });
    ta.value = L[i];
    ta.onchange = () => {
      try { DSText.textLine(ta.value); }                // a letter the game does not have: say so, keep the line
      catch (e) { toast(T(e.message), 'err'); ta.value = L[i]; return; }
      // a name is copied into a fixed-size place in the game: no longer than the longest one it came with
      if (known[cur] && DSText.fromText(ta.value).length > g.maxLen(cur)) { toast(Tf('A name here can be {n} letters at most', { n: g.maxLen(cur) }), 'err'); ta.value = L[i]; return; }
      this.step(T('Text') + ' · #' + cur + '.' + i, () => g.setLine(cur, i, ta.value));
      ta.parentNode.classList.toggle('ch', ta.value !== orig[i]);
    };
    box.append(h('div', { class: 'ln' + (orig[i] != null && L[i] !== orig[i] ? ' ch' : ''), id: 'ln' + i }, h('span', { class: 'n' }, D(String(i))), ta));
  }
  if (L.length > shown) box.append(h('p', { class: 'muted' }, Tf('Showing the first {n} lines. Use Find to reach the others.', { n: shown })));
  root.append(this.split(left, this.card(known[cur] ? T(KN[known[cur]]) : T('Text file'), h('span', { class: 'ds-sub' }, D(' #' + cur)),
    h('p', { class: 'muted ds-help' }, T('\\n is a new line, \\r goes on to the next box after a button press, \\f clears the box. [0100 …] are the game\'s codes (names, numbers, colours): keep them as they are.')), box)));
  if (this.jump != null) { const j = this.jump; this.jump = null; setTimeout(() => { const e = $('#ln' + j); if (e) { e.scrollIntoView({ block: 'center' }); e.querySelector('textarea').focus(); } }, 0); }
};
// the lines as the game came (to mark changed ones)
DS.origLines = function (b) {
  const g = this.g, id = g.t.msg.arc.id, img = g.img;
  if (!img.overrides.has(id)) return g.lines(b);
  this._orig = this._orig || {};
  if (!this._orig[b]) { const a = NDS.NARC.parse(img.original(id)).files[b]; const d = DSText.decode(a); this._orig[b] = d.lines.map(cs => DSText.toText(cs[0] === DSText.COMP ? DSGame.unpack(cs) : cs)); }
  return this._orig[b];
};

// ---------- start up ----------
const App = {
  rom: null,                                     // js/table.js marks changed cells from App.rom.original (GBA); not here
  show: tab => DS.show(tab),
  busy(msg) {                                    // the busy overlay of the GBA editor (css/app.css .busy)
    let el = $('#busy');
    if (!msg) { if (el) el.remove(); return; }
    if (!el) { el = h('div', { id: 'busy', class: 'busy' }, h('div', { class: 'panel' }, h('div', { class: 'spinner' }), h('span'))); document.body.append(el); }
    el.querySelector('span').textContent = msg;
  },
};

window.addEventListener('DOMContentLoaded', async () => {
  I18N.lang = 'en'; I18N.apply();               // the DS edition is in English only (not saved: the GBA editor keeps its language)
  $('#dsFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; App.busy(T('Opening…')); try { await DS.openBytes(new Uint8Array(await f.arrayBuffer()), f.name); } finally { App.busy(); } };
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', async e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (!f) return; App.busy(T('Opening…')); try { await DS.openBytes(new Uint8Array(await f.arrayBuffer()), f.name); } finally { App.busy(); } });
  window.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || !DS.g || e.defaultPrevented) return;   // taken already (the pixel editor's own Undo)
    const t = e.target, tag = t && t.tagName;
    if (tag === 'TEXTAREA' || (tag === 'INPUT' && t.type !== 'checkbox')) return;
    if (e.code === 'KeyZ' && !e.shiftKey) { e.preventDefault(); DS.undo(); }
    else if (e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey)) { e.preventDefault(); DS.redo(); }
  });
  window.addEventListener('beforeunload', e => { if (DS.dirty) { e.preventDefault(); e.returnValue = ''; } });
  await Host.init();
  DSFrame.init();
  DS.show('start');
  const q = new URLSearchParams(location.search);
  if (q.get('rom') && Host.ok) { await DS.openPath(q.get('rom')); if (DS.g && q.get('tab')) DS.show(q.get('tab')); }
});
