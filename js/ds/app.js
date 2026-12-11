// Ember Studio DS (ds.html): open a Platinum / HeartGold / SoulSilver ROM, edit Pokémon, moves, trainers, wild Pokémon
// and text, Download as .nds (always a new file). Every edit is one Undo step (DSGame.change). Game names are shown as
// the game has them (D(): a text node, never translated).
'use strict';

const DS = {
  g: null, tab: 'start', sel: {}, q: {},
  tabs: [['pokemon', '🐾', 'Pokémon'], ['moves', '⚔', 'Moves'], ['trainers', '🧢', 'Trainers'], ['wild', '🌿', 'Wild Pokémon'], ['text', '💬', 'Text']],

  // ---------- opening and saving ----------
  async openBytes(bytes, name, path) {
    let img, g;
    try { img = new NDS.Image(bytes, name); g = DSGame.detect(img); }
    catch (e) { toast(T(e.message), 'err'); return; }
    if (this.g && this.g.undo.length && !(await ask(T('Close this game? Changes you did not download are lost.'), { danger: true }))) return;
    this.g = g; this.path = path || null; this.sel = { pokemon: 1, moves: 1, trainers: 1, wild: 0, text: g.def.banks.species };
    g.onChange(() => this.bar());
    if (g.changedFromOriginal.length) toast(Tf('This ROM differs from the original game in: {w}. Check what you see before you change it.', { w: g.changedFromOriginal.join(', ') }), 'err');
    this.show(this.tab === 'start' ? 'pokemon' : this.tab);
    toast(Tf('{game} is open', { game: g.name }));
  },
  async open() {
    if (Host.ok) {
      const p = await Host.dialog('open', T('Open a game'), { filters: [['DS ROM', ['*.nds']]] }).catch(() => '');
      if (!p) return;
      App.busy(T('Opening…'));
      try { const b = await Host.readFile(p); await this.openBytes(b, p.split(/[\\/]/).pop(), p); } finally { App.busy(); }
    } else $('#dsFile').click();
  },
  async save() {
    const g = this.g; if (!g) return;
    let out;
    App.busy(T('Building the game…'));
    await new Promise(r => setTimeout(r, 30));
    try { out = g.img.build(); } catch (e) { App.busy(); toast(T(e.message), 'err'); return; }
    const name = g.img.name.replace(/\.nds$/i, '') + '_ember.nds';
    try {
      if (Host.ok) {
        App.busy();
        const p = await Host.dialog('save', T('Download as .nds'), { name, filters: [['DS ROM', ['*.nds']]] });
        if (!p) return;
        if (this.path && p.toLowerCase() === this.path.toLowerCase()) { toast(T('Choose another name: the original game is never overwritten.'), 'err'); return; }
        App.busy(T('Writing…'));
        await Host.writeFile(p, out.u8);
        toast(Tf('Saved {file}', { file: p.split(/[\\/]/).pop() }));
      } else download(out.u8, name);
    } finally { App.busy(); }
    if (out.moved.length) toast(Tf('{n} file(s) grew and moved to the free space at the end of the game', { n: out.moved.length }));
  },

  // ---------- frame ----------
  bar() {
    const g = this.g, nav = $('#dsNav');
    nav.innerHTML = '';
    if (g) for (const [k, ic, label] of this.tabs) nav.append(h('button', { class: this.tab === k ? 'sel' : '', onclick: () => this.show(k) }, ic + ' ', T(label)));
    $('#dsGame').innerHTML = '';
    if (g) $('#dsGame').append(h('b', {}, D(g.name)), ' · ', D(g.code), g.changed ? h('span', { class: 'ds-dot', title: Tf('{n} files changed', { n: g.changed }) }) : null);
    $('#dsUndo').disabled = !g || !g.undo.length; $('#dsRedo').disabled = !g || !g.redo.length;
    $('#dsUndo').title = g && g.undo.length ? T('Undo') + ': ' + g.undo[g.undo.length - 1].label : T('Undo (Ctrl+Z)');
    $('#dsRedo').title = g && g.redo.length ? T('Redo') + ': ' + g.redo[g.redo.length - 1].label : T('Redo (Ctrl+Y)');
    $('#dsSave').disabled = !g;
  },
  show(tab) {
    if (!this.g) tab = 'start';
    this.tab = tab; this.bar();
    const root = $('#main'); root.innerHTML = '';
    try { this.screens[tab].call(this, root); }
    catch (e) { console.error(e); root.append(h('div', { class: 'panel err' }, T('Error') + ': ' + e.message)); }
  },
  redraw() { const y = scrollY, a = document.activeElement, k = a && a.dataset && a.dataset.k; this.show(this.tab); scrollTo(0, y); if (k) { const e = $(`[data-k="${k}"]`); if (e) e.focus(); } },
  step(label, fn, redraw) {
    try { this.g.change(label, fn); } catch (e) { toast(T(e.message), 'err'); this.redraw(); return false; }
    if (redraw) this.redraw(); else this.bar();
    return true;
  },
  undo() { const l = this.g && this.g.back(); if (l) { toast(T('Undone') + ': ' + l); this.redraw(); } },
  redo() { const l = this.g && this.g.forward(); if (l) { toast(T('Redone') + ': ' + l); this.redraw(); } },

  // ---------- small parts ----------
  // a list on the start side: items [[id, label, sub]], with search; click -> onpick(id)
  list(items, cur, onpick, key) {
    const box = h('div', { class: 'ds-items' });
    const fill = q => {
      box.innerHTML = ''; q = (q || '').toLowerCase();
      for (const [id, label, sub] of items) {
        if (q && !(String(id) === q || label.toLowerCase().includes(q) || (sub || '').toLowerCase().includes(q))) continue;
        box.append(h('div', { class: id === cur ? 'sel' : '', 'data-id': id, onclick: () => onpick(id) }, h('span', { class: 'n' }, D(String(id))), h('bdi', {}, D(label)), sub ? h('span', { class: 's' }, D(sub)) : null));
      }
    };
    const s = h('input', { type: 'search', placeholder: 'Find…', value: this.q[key] || '', oninput: () => { this.q[key] = s.value; fill(s.value); } });
    fill(s.value);
    setTimeout(() => { const e = box.querySelector('.sel'); if (e) e.scrollIntoView({ block: 'center' }); }, 0);
    return h('div', { class: 'panel ds-list' }, s, box);
  },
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
  field(label, el) { return [h('label', {}, T(label)), el]; },
  speciesNames() { return this.g.species.slice(0, 494); },

  screens: {},
};
const D = s => document.createTextNode(s == null ? '' : String(s));   // game text: never translated

// ---------- start ----------
DS.screens.start = function (root) {
  const drop = h('div', { class: 'ds-drop' },
    h('p', {}, T('Drop a DS ROM here, or')), h('button', { class: 'primary big', onclick: () => this.open() }, T('Open a game')),
    h('div', { class: 'ds-games' }, h('span', {}, D('Pokémon Platinum')), h('span', {}, D('Pokémon HeartGold')), h('span', {}, D('Pokémon SoulSilver'))),
    h('p', { class: 'muted' }, T('English (US) versions. The ROM stays on your computer.')));
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('on'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('on'));
  root.append(h('div', { class: 'ds-start' },
    h('h1', {}, T('Ember Studio for DS games')),
    h('p', {}, T('Edit Pokémon, moves, trainers, wild Pokémon and all the text of the Gen 4 DS games. Every change can be undone, and "Download as .nds" writes a new game file: your ROM is never changed.')),
    drop,
    h('p', { class: 'ds-note' }, T('Preview: the games this version writes were checked byte by byte (everything you did not change stays exactly the same), but not yet played in a DS emulator. Keep a copy of your ROM and test your game before you share it.')),
    h('h3', {}, T('Not in this version yet')),
    h('p', { class: 'muted' }, T('Maps, scripts, pictures, music, the starters and TM lists (they live in the game code), Hebrew inside the game, and playing from the editor.'))));
};

// ---------- Pokémon ----------
const GROWTH = ['Medium Fast', 'Erratic', 'Fluctuating', 'Medium Slow', 'Fast', 'Slow'];
const EGG = ['—', 'Monster', 'Water 1', 'Bug', 'Flying', 'Field', 'Fairy', 'Grass', 'Human-Like', 'Water 3', 'Mineral', 'Amorphous', 'Water 2', 'Ditto', 'Dragon', 'Undiscovered'];
const GENDER = [[0, 'Always male'], [31, '7 male : 1 female'], [63, '3 male : 1 female'], [127, '1 male : 1 female'], [191, '1 male : 3 female'], [223, '1 male : 7 female'], [254, 'Always female'], [255, 'No gender']];
const STATS = [['hp', 'HP'], ['atk', 'Attack'], ['def', 'Defense'], ['spa', 'Sp. Atk'], ['spd', 'Sp. Def'], ['spe', 'Speed']];

DS.screens.pokemon = function (root) {
  const g = this.g, names = g.species, n = Math.min(g.monCount, 494), cur = this.sel.pokemon;
  const items = []; for (let i = 1; i < n; i++) items.push([i, names[i], g.types[g.mon(i).type1]]);
  const ed = h('div', { class: 'ds-ed' });
  root.append(h('div', { class: 'ds-split' }, this.list(items, cur, i => { this.sel.pokemon = i; this.show('pokemon'); }, 'pokemon'), ed));
  const m = g.mon(cur), nm = names[cur], L = `Pokémon · ${nm}`;
  const set = (key, label) => v => this.step(L + ': ' + T(label), () => g.setMon(cur, key, v), key.startsWith('type') || key === 'hp' || STATS.some(s => s[0] === key));
  ed.append(h('h2', {}, h('span', { class: 'n' }, D('#' + cur)), this.textIn(nm, v => this.step(L + ': ' + T('name'), () => g.setLine(g.def.banks.species, cur, v.toUpperCase()), true), 'name', g.maxLen(g.def.banks.species))));
  const cards = h('div', { class: 'ds-cards' }); ed.append(cards);

  // base stats with bars
  const st = h('div', { class: 'ds-stats' }); let tot = 0;
  for (const [k, label] of STATS) { tot += m[k]; st.append(h('label', {}, T(label)), this.num(m[k], 1, 255, set(k, label), 'st-' + k), h('div', { class: 'ds-bar', style: { width: Math.round(m[k] / 255 * 100) + '%' } })); }
  cards.append(h('div', { class: 'panel' }, h('h3', {}, T('Base stats')), st, h('div', { class: 'ds-total' }, T('Total') + ': ' + tot)));

  const types = g.types.map(x => x);
  const ab = g.abilities, itn = g.itemNames;
  cards.append(h('div', { class: 'panel' }, h('h3', {}, T('Basics')), h('div', { class: 'ds-f' },
    this.field('Type 1', this.pick(types, m.type1, set('type1', 'type'), 't1')),
    this.field('Type 2', this.pick(types, m.type2, set('type2', 'type'), 't2')),
    this.field('Ability 1', this.pick(ab, m.ab1, set('ab1', 'ability'), 'a1', { none: true })),
    this.field('Ability 2', this.pick(ab, m.ab2, set('ab2', 'ability'), 'a2', { none: true })),
    this.field('Held item (50%)', this.pick(itn, m.item1, set('item1', 'held item'), 'i1', { none: true })),
    this.field('Held item (5%)', this.pick(itn, m.item2, set('item2', 'held item'), 'i2', { none: true })),
  )));
  const gsel = h('select', { 'data-k': 'gender', onchange: () => set('gender', 'gender')(+gsel.value) });
  for (const [v, l] of GENDER) gsel.append(h('option', { value: v }, T(l)));
  if (!GENDER.some(x => x[0] === m.gender)) gsel.append(h('option', { value: m.gender }, D(String(m.gender))));
  gsel.value = m.gender;
  cards.append(h('div', { class: 'panel' }, h('h3', {}, T('Catching and growing')), h('div', { class: 'ds-f' },
    this.field('Catch rate', this.num(m.catch, 0, 255, set('catch', 'catch rate'), 'catch')),
    this.field('Base experience', this.num(m.exp, 0, 255, set('exp', 'base experience'), 'exp')),
    this.field('Growth', this.pick(GROWTH.map(T), m.growth, set('growth', 'growth'), 'growth')),
    this.field('Gender', gsel),
    this.field('Friendship', this.num(m.friend, 0, 255, set('friend', 'friendship'), 'friend')),
    this.field('Egg cycles', this.num(m.egg, 0, 255, set('egg', 'egg cycles'), 'egg')),
    this.field('Egg group 1', this.pick(EGG.map(T), m.egg1, set('egg1', 'egg group'), 'eg1')),
    this.field('Egg group 2', this.pick(EGG.map(T), m.egg2, set('egg2', 'egg group'), 'eg2')),
    this.field('Safari flee rate', this.num(m.flee, 0, 255, set('flee', 'flee rate'), 'flee')),
  )));
  const evs = h('div', { class: 'ds-evs' });
  DSGame.EVS.forEach((k, j) => evs.append(h('label', {}, T(STATS.find(s => s[0] === k)[1]), this.num(m.ev[j], 0, 3, set('ev_' + k, 'effort points'), 'ev' + k))));
  cards.append(h('div', { class: 'panel' }, h('h3', {}, T('Effort points it gives (0–3)')), evs));

  // evolutions
  const evo = g.evolutions(cur), et = h('table', { class: 'ds-t' }, h('tr', {}, h('th', {}, T('How')), h('th', {}, T('Needs')), h('th', {}, T('Becomes')), h('th')));
  const sp = this.speciesNames(), mv = g.moveNames;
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
      h('td', { class: 'x' }, h('button', { class: 'ds-mini', title: 'Remove', onclick: () => saveEvo(evo.filter((_, j) => j !== k), 'evolution removed') }, '✕'))));
  });
  cards.append(h('div', { class: 'panel' }, h('h3', {}, T('Evolutions')), evo.length ? et : h('p', { class: 'muted' }, T('Does not evolve.')),
    evo.length < 7 ? h('button', { class: 'ds-mini', onclick: () => saveEvo(evo.concat([{ method: 4, param: 30, species: Math.min(cur + 1, 493) }]), 'evolution added') }, '+ ' + T('Add an evolution')) : null));

  // level-up moves
  const ls = g.learnset(cur), lt = h('table', { class: 'ds-t' }, h('tr', {}, h('th', {}, T('Level')), h('th', {}, T('Move')), h('th')));
  const saveLs = (list, label) => this.step(L + ': ' + T(label), () => g.setLearnset(cur, list), true);
  ls.forEach((e, k) => {
    const upd = (key, v) => { const L2 = ls.map(x => Object.assign({}, x)); L2[k][key] = v; saveLs(L2, 'level-up moves'); };
    lt.append(h('tr', {}, h('td', {}, this.num(e.level, 1, 100, v => upd('level', v), 'll' + k)), h('td', {}, this.pick(mv, e.move, v => upd('move', v), 'lm' + k, { none: true })),
      h('td', { class: 'x' }, h('button', { class: 'ds-mini', title: 'Remove', onclick: () => saveLs(ls.filter((_, j) => j !== k), 'move removed') }, '✕'))));
  });
  const sorted = ls.every((e, k) => !k || ls[k - 1].level <= e.level);
  cards.append(h('div', { class: 'panel' }, h('h3', {}, T('Moves it learns by level')), lt,
    h('div', { class: 'row', style: { marginTop: '6px' } },
      ls.length < 20 ? h('button', { class: 'ds-mini', onclick: () => saveLs(ls.concat([{ level: Math.min(100, (ls.length ? ls[ls.length - 1].level : 0) + 1), move: 1 }]), 'move added') }, '+ ' + T('Add a move')) : h('span', { class: 'muted' }, T('20 moves at most')),
      !sorted ? h('button', { class: 'ds-mini', onclick: () => saveLs(ls.slice().sort((a, b) => a.level - b.level), 'sorted by level') }, T('Sort by level')) : null)));

  if (m.tm.length) cards.append(h('div', { class: 'panel' }, h('h3', {}, T('TMs and HMs it can learn')),
    h('div', { class: 'ds-tm' }, m.tm.map(k => h('span', {}, D(k < 92 ? 'TM' + String(k + 1).padStart(2, '0') : 'HM0' + (k - 91))))),
    h('p', { class: 'muted' }, T('Which move each TM teaches lives in the game code: not editable in this version.'))));
};

// ---------- moves ----------
const CATS = ['Physical', 'Special', 'Status'];
DS.screens.moves = function (root) {
  const g = this.g, names = g.moveNames, cur = this.sel.moves, n = g.moveCount;
  const items = []; for (let i = 1; i < n; i++) { const m = g.move(i); items.push([i, names[i], g.types[m.type] + (m.power > 1 ? ' · ' + m.power : '')]); }
  const ed = h('div', { class: 'ds-ed' });
  root.append(h('div', { class: 'ds-split' }, this.list(items, cur, i => { this.sel.moves = i; this.show('moves'); }, 'moves'), ed));
  const m = g.move(cur), L = 'Moves · ' + names[cur];
  const set = (key, label) => v => this.step(L + ': ' + T(label), () => g.setMove(cur, key, v), key === 'type' || key === 'power');
  const banks = g.def.banks, descBank = banks.moves - 1, capsBank = banks.moves + 1;
  ed.append(h('h2', {}, h('span', { class: 'n' }, D('#' + cur)), this.textIn(names[cur], v => this.step(L + ': ' + T('name'), () => { g.setLine(banks.moves, cur, v); g.setLine(capsBank, cur, v.toUpperCase()); }, true), 'name', g.maxLen(banks.moves))));
  const desc = h('textarea', { dir: 'ltr', rows: 4, 'data-k': 'desc', onchange: () => { try { this.step(L + ': ' + T('description'), () => g.setLine(descBank, cur, desc.value)); } catch (e) { toast(e.message, 'err'); } } });
  desc.value = g.line(descBank, cur);
  ed.append(h('div', { class: 'ds-cards' },
    h('div', { class: 'panel' }, h('h3', {}, T('In battle')), h('div', { class: 'ds-f' },
      this.field('Type', this.pick(g.types, m.type, set('type', 'type'), 'type')),
      this.field('Kind', this.pick(CATS.map(T), m.cat, set('cat', 'kind'), 'cat')),
      this.field('Power', this.num(m.power, 0, 255, set('power', 'power'), 'power')),
      this.field('Accuracy', this.num(m.acc, 0, 100, set('acc', 'accuracy'), 'acc')),
      this.field('PP', this.num(m.pp, 1, 64, set('pp', 'PP'), 'pp')),
      this.field('Priority', this.num(m.prio, -7, 7, set('prio', 'priority'), 'prio')),
      this.field('Extra effect chance %', this.num(m.chance, 0, 100, set('chance', 'effect chance'), 'chance')))),
    h('div', { class: 'panel' }, h('h3', {}, T('Description')), desc, h('p', { class: 'muted' }, T('A new line: Enter. The game shows it in the bag and the summary screens.'))),
    h('div', { class: 'panel' }, h('h3', {}, T('Advanced')), h('div', { class: 'ds-f' },
      this.field('Effect number', this.num(m.effect, 0, 511, set('effect', 'effect'), 'effect')),
      this.field('Who it hits (number)', this.num(m.target, 0, 0xFFFF, set('target', 'target'), 'target')),
      this.field('Flags', this.num(m.flags, 0, 255, set('flags', 'flags'), 'flags'))))));
};

// ---------- trainers ----------
DS.screens.trainers = function (root) {
  const g = this.g, cls = g.trClasses, cur = this.sel.trainers;
  const items = []; for (let i = 1; i < g.trainerCount; i++) { const a = g.t.trdata.get(i); items.push([i, g.trainerName(i) || '—', cls[a[1]] || '']); }
  const ed = h('div', { class: 'ds-ed' });
  root.append(h('div', { class: 'ds-split' }, this.list(items, cur, i => { this.sel.trainers = i; this.show('trainers'); }, 'trainers'), ed));
  const t = g.trainer(cur), L = 'Trainers · ' + (cls[t.cls] || '') + ' ' + g.trainerName(cur);
  const save = (label, fn) => this.step(L + ': ' + T(label), () => { const c = JSON.parse(JSON.stringify(t)); fn(c); g.setTrainer(cur, c); }, true);
  ed.append(h('h2', {}, h('span', { class: 'n' }, D('#' + cur)), this.textIn(g.trainerName(cur), v => this.step(L + ': ' + T('name'), () => g.setLine(g.def.banks.trNames, cur, v), true), 'name', g.maxLen(g.def.banks.trNames))));
  const sw = (label, on, fn) => h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: on, onchange: e => fn(e.target.checked) }), T(label));
  const itn = g.itemNames, sp = this.speciesNames(), mv = g.moveNames;
  const head = h('div', { class: 'panel' }, h('h3', {}, T('The trainer')), h('div', { class: 'ds-f' },
    this.field('Class', this.pick(cls, t.cls, v => save('class', c => { c.cls = v; }), 'cls')),
    this.field('Double battle', sw('Two Pokémon at once', t.double, v => save('double battle', c => { c.double = v; }))),
    this.field('AI flags', this.num(t.ai, 0, 0xFFFFFFFF, v => save('AI', c => { c.ai = v; }), 'ai')),
    ...[0, 1, 2, 3].flatMap(k => this.field(T('Battle item') + ' ' + (k + 1), this.pick(itn, t.items[k], v => save('battle items', c => { c.items[k] = v; }), 'it' + k, { none: true })))));
  const opts = h('div', { class: 'row wrap' },
    sw('Moves chosen here', t.moves, v => save('moves chosen here', c => { c.moves = v; for (const p of c.team) if (v && !p.moves) p.moves = g.learnset(p.species).filter(e => e.level <= p.level).slice(-4).map(e => e.move).concat([0, 0, 0, 0]).slice(0, 4); })),
    sw('Held items', t.held, v => save('held items', c => { c.held = v; })));
  const team = h('div', { class: 'ds-mon' });
  t.team.forEach((p, k) => {
    const upd = (label, fn) => save(label, c => fn(c.team[k]));
    team.append(h('div', { class: 'panel' },
      h('div', { class: 'row' }, this.pick(sp, p.species, v => upd('Pokémon', q => { q.species = v; q.form = 0; }), 'ps' + k, { none: true }),
        h('button', { class: 'ds-mini', title: 'Remove', disabled: t.team.length <= 1, onclick: () => save('Pokémon removed', c => { c.team.splice(k, 1); }) }, '✕')),
      h('div', { class: 'ds-f', style: { marginTop: '6px' } },
        this.field('Level', this.num(p.level, 1, 100, v => upd('level', q => { q.level = v; }), 'pl' + k)),
        this.field('Strength (0–255)', this.num(p.iv, 0, 255, v => upd('strength', q => { q.iv = v; }), 'pi' + k)),
        t.held ? this.field('Held item', this.pick(itn, p.item, v => upd('held item', q => { q.item = v; }), 'ph' + k, { none: true })) : null),
      t.moves ? h('div', { class: 'ds-f', style: { marginTop: '6px' } }, ...[0, 1, 2, 3].flatMap(j => this.field(T('Move') + ' ' + (j + 1), this.pick(mv, (p.moves || [])[j] || 0, v => upd('moves', q => { q.moves = q.moves || [0, 0, 0, 0]; q.moves[j] = v; }), 'pm' + k + j, { none: true }))))
        : h('p', { class: 'muted' }, T('Moves: the ones it knows at this level.'))));
  });
  ed.append(h('div', { class: 'ds-cards' }, head,
    h('div', { class: 'panel wide' }, h('h3', {}, T('Team')), opts, h('div', { style: { height: '8px' } }), team,
      t.team.length < 6 ? h('button', { class: 'ds-mini', style: { marginTop: '8px' }, onclick: () => save('Pokémon added', c => { const last = c.team[c.team.length - 1] || { level: 5, iv: 0, abil: 0 }; c.team.push({ iv: last.iv, abil: 0, level: last.level, species: 1, form: 0, item: 0, moves: c.moves ? [33, 0, 0, 0] : null, seal: 0 }); }) }, '+ ' + T('Add a Pokémon')) : null)));
};

// ---------- wild Pokémon ----------
DS.screens.wild = function (root) {
  const g = this.g, sp = g.species, cur = this.sel.wild;
  const items = [], places = g.areaNames();
  for (let i = 0; i < g.encCount; i++) {
    const e = g.encounters(i), first = [];
    for (const gr of e.groups) for (const s of gr.slots) if (s.species && s.species < sp.length && !first.includes(sp[s.species]) && first.length < 3) first.push(sp[s.species]);
    const pl = places && places.get(i);
    if (first.length) items.push(pl ? [i, pl.join(' / '), first.join(', ')] : [i, first.join(', '), '']);
  }
  const ed = h('div', { class: 'ds-ed' });
  root.append(h('div', { class: 'ds-split' }, this.list(items, cur, i => { this.sel.wild = i; this.show('wild'); }, 'wild'), ed));
  const e = g.encounters(cur), L = 'Wild Pokémon · #' + cur, names = this.speciesNames();
  const setAt = (label, at, redraw) => v => this.step(L + ': ' + T(label), () => g.setSlot(cur, at, v), redraw);
  const pl = places && places.get(cur);
  ed.append(h('h2', {}, h('span', { class: 'n' }, D('#' + cur)), pl ? h('bdi', {}, D(pl.join(' / '))) : T('Wild Pokémon area')));
  if (!places) ed.append(h('p', { class: 'muted' }, T('Area numbers are the game\'s own; the list shows the first Pokémon of each area. Which map uses an area is in the map headers (next version).')));
  const cards = h('div', { class: 'ds-cards' }); ed.append(cards);
  for (const gr of e.groups) {
    if (!gr.slots.some(s => s.species) && !(e.rates[gr.label] && e.rates[gr.label].v)) continue;
    const t = h('table', { class: 'ds-t' }, h('tr', {}, h('th', {}, '%'), h('th', {}, T('Pokémon')), h('th', {}, T('Level'))));
    gr.slots.forEach((s, k) => {
      const lv = s.lv ? this.num(s.min, 1, 100, setAt('level', s.lv), gr.label + 'l' + k)
        : s.minAt ? h('span', { class: 'row' }, this.num(s.min, 1, 100, setAt('level', s.minAt), gr.label + 'n' + k), '–', this.num(s.max, 1, 100, setAt('level', s.maxAt), gr.label + 'x' + k)) : h('span', { class: 'muted' }, s.replaces ? T('replaces a slot') + ' ' + s.replaces : '');
      t.append(h('tr', {}, h('td', { class: 'ds-rate' }, s.pct ? s.pct + '%' : ''), h('td', {}, this.pick(names, s.species, setAt('Pokémon', s.spAt), gr.label + 's' + k, { none: true })), h('td', {}, lv)));
    });
    const r = e.rates[gr.label];
    cards.append(h('div', { class: 'panel' }, h('h3', {}, T(gr.label)), r ? h('div', { class: 'row', style: { marginBottom: '6px' } }, h('span', { class: 'muted' }, T('How often (0 = never)')), this.num(r.v, 0, 255, setAt('rate', r.at, true), gr.label + 'r')) : null, t));
  }
};

// ---------- text ----------
DS.screens.text = function (root) {
  const g = this.g, cur = this.sel.text, n = g.banksCount;
  const known = {}; for (const [k, b] of Object.entries(g.def.banks)) known[b] = k;
  const KN = { species: 'Pokémon names', moves: 'Move names', items: 'Item names', abilities: 'Abilities', types: 'Types', trClasses: 'Trainer classes', trNames: 'Trainer names' };
  const items = [];
  for (let b = 0; b < n; b++) { let first = ''; try { const L = g.lines(b); first = (L.find(x => x && x.trim()) || '').replace(/\n/g, ' ').slice(0, 40); } catch (e) { first = '?'; } items.push([b, known[b] ? T(KN[known[b]]) : first, known[b] ? '' : '']); }
  const ed = h('div', { class: 'ds-ed' });
  root.append(h('div', { class: 'ds-split' }, this.list(items, cur, b => { this.sel.text = b; this.textFind = null; this.show('text'); }, 'text'), ed));
  // search in all the text
  const q = h('input', { type: 'search', placeholder: 'Find in all the text…', value: this.textFind || '', style: { width: '100%', boxSizing: 'border-box' }, onchange: () => { this.textFind = q.value; this.show('text'); } });
  ed.append(h('div', { class: 'panel' }, q));
  if (this.textFind && this.textFind.length >= 2) {
    const want = this.textFind.toLowerCase(), hits = h('div', { class: 'ds-hits' }); let c = 0;
    for (let b = 0; b < n && c < 200; b++) { let L; try { L = g.lines(b); } catch (e) { continue; } L.forEach((s, i) => { if (c < 200 && s.toLowerCase().includes(want)) { c++; hits.append(h('div', { onclick: () => { this.sel.text = b; this.textFind = null; this.jump = i; this.show('text'); } }, h('span', { class: 'n' }, D(b + '.' + i)), h('bdi', { dir: 'ltr' }, D(s.replace(/\n/g, ' ⏎ '))))); } }); }
    ed.append(h('div', { class: 'panel' }, h('h3', {}, Tf('{n} lines found', { n: c >= 200 ? '200+' : c })), hits));
    return;
  }
  const L = g.lines(cur), orig = this.origLines(cur);
  ed.append(h('h2', {}, h('span', { class: 'n' }, D('#' + cur)), known[cur] ? T(KN[known[cur]]) : T('Text bank'), h('span', { class: 'muted', style: { fontSize: '13px', fontWeight: 400 } }, Tf('{n} lines', { n: L.length }))));
  ed.append(h('p', { class: 'muted' }, T('\\n is a new line, \\r goes on to the next box after a button press, \\f clears the box. [0100 …] are the game\'s codes (names, numbers, colours): keep them as they are.')));
  const box = h('div', { class: 'panel ds-lines' });
  const shown = Math.min(L.length, 400);
  for (let i = 0; i < shown; i++) {
    const ta = h('textarea', { dir: 'ltr', rows: Math.min(6, 1 + (L[i].match(/\n/g) || []).length), 'data-k': 'ln' + i });
    ta.value = L[i];
    ta.onchange = () => {
      try { DSText.textLine(ta.value); }                // a letter the game does not have: say so, keep the line
      catch (e) { toast(T(e.message), 'err'); ta.value = L[i]; return; }
      // a name is copied into a fixed-size place in the game: no longer than the longest one it came with
      if (known[cur] && known[cur] !== 'trNames' && DSText.fromText(ta.value).length > g.maxLen(cur)) { toast(Tf('A name here can be {n} letters at most', { n: g.maxLen(cur) }), 'err'); ta.value = L[i]; return; }
      this.step('Text · #' + cur + '.' + i, () => g.setLine(cur, i, ta.value));
      ta.parentNode.classList.toggle('ch', ta.value !== orig[i]);
    };
    box.append(h('div', { class: 'ln' + (orig[i] != null && L[i] !== orig[i] ? ' ch' : ''), id: 'ln' + i }, h('span', { class: 'n' }, D(String(i))), ta));
  }
  if (L.length > shown) box.append(h('p', { class: 'muted' }, Tf('Showing the first {n} lines. Use Find to reach the others.', { n: shown })));
  ed.append(box);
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
const App = { busy(msg) {          // the busy overlay of the GBA editor (css/app.css .busy)
  let el = $('#busy');
  if (!msg) { if (el) el.remove(); return; }
  if (!el) { el = h('div', { id: 'busy', class: 'busy' }, h('div', { class: 'panel' }, h('div', { class: 'spinner' }), h('span'))); document.body.append(el); }
  el.querySelector('span').textContent = msg;
} };

window.addEventListener('DOMContentLoaded', async () => {
  { const ql = new URLSearchParams(location.search).get('lang'); if (ql) I18N.lang = ql; }
  I18N.apply(); I18N.translateDom();
  $('#dsLang').textContent = I18N.lang === 'he' ? 'English' : 'עברית';
  $('#dsLang').onclick = async () => { if (DS.g && DS.g.undo.length && !(await ask(T('Switching the language reloads the editor, and changes you did not download are lost. Continue?'), { danger: true }))) return; I18N.set(I18N.lang === 'he' ? 'en' : 'he'); location.reload(); };
  $('#dsOpen').onclick = () => DS.open();
  $('#dsSave').onclick = () => DS.save();
  $('#dsUndo').onclick = () => DS.undo();
  $('#dsRedo').onclick = () => DS.redo();
  $('#dsFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; App.busy(T('Opening…')); try { await DS.openBytes(new Uint8Array(await f.arrayBuffer()), f.name); } finally { App.busy(); } };
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', async e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (!f) return; App.busy(T('Opening…')); try { await DS.openBytes(new Uint8Array(await f.arrayBuffer()), f.name); } finally { App.busy(); } });
  window.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || !DS.g) return;
    const t = e.target, tag = t && t.tagName;
    if (tag === 'TEXTAREA' || (tag === 'INPUT' && t.type !== 'checkbox')) return;
    if (e.code === 'KeyZ' && !e.shiftKey) { e.preventDefault(); DS.undo(); }
    else if (e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey)) { e.preventDefault(); DS.redo(); }
  });
  window.addEventListener('beforeunload', e => { if (DS.g && DS.g.undo.length) { e.preventDefault(); e.returnValue = ''; } });
  await Host.init();
  DS.show('start');
  const q = new URLSearchParams(location.search);
  if (q.get('rom') && Host.ok) { App.busy(T('Opening…')); try { const p = q.get('rom'); await DS.openBytes(await Host.readFile(p), p.split(/[\\/]/).pop(), p); if (q.get('tab')) DS.show(q.get('tab')); } finally { App.busy(); } }
});
