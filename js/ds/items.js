// Ember Studio DS: Things › Items and Things › TMs & HMs, in the 0.7 Board design (Table and Card, the classes of
// the 0.7 items and moves screens), and the TMs and HMs on the Pokémon and Move cards (DS.monTms, DS.moveTms).
// The data is js/ds/itemdata.js. Every edit is one History step (DS.step). Game text is shown as it is (D).
// Item icons are read from the user's ROM when they are shown (nothing of the game is kept in the editor).
'use strict';

(() => {
  const I = DSItems;
  DSFrame.addPlace('things', 'items', 'Items', '<svg class="i" viewBox="0 0 16 16"><path d="M2.8 6h10.4l-.9 7.5H3.7z"/><path d="M5.6 6V4.6a2.4 2.4 0 0 1 4.8 0V6"/></svg>');
  DSFrame.addPlace('things', 'tms', 'TMs & HMs', '<svg class="i" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="1.7"/><path d="M8 2v2.6M12.2 3.8 10.4 5.6"/></svg>');
  const notFound = () => h('div', { class: 'panel err' }, T('The item tables were not found in this game\'s code (a hack that moved them?): items cannot be shown.'));

  // item icons: read from the ROM by js/ds/itemdata.js (I.iconImg: an <img>, an empty box when there is none)
  const itemIcon = (g, i) => I.iconImg(g, i);
  const COIN = '<svg class="i ds-coin" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.5"/><path d="M8 5.3v5.4"/></svg>';
  const coin = () => { const t = document.createElement('template'); t.innerHTML = COIN; return t.content.firstChild; };

  // the list on the start side of a card, with a picture or a label of its own in front of each name
  function list(items, cur, onpick, key, price) {
    const box = h('div', { class: 'tr-list ds-itlist' });
    const fill = q => {
      box.replaceChildren(); q = (q || '').trim().toLowerCase().replace(/^#/, '');
      for (const [id, label, sub, lead] of items) {
        if (q && !(String(id) === q || label.toLowerCase().includes(q) || (sub || '').toLowerCase().includes(q))) continue;
        box.append(h('button', { class: 'tr-item' + (id === cur ? ' sel' : ''), onclick: () => onpick(id) }, lead, h('bdi', { class: 'tr-name' }, D(label)),
          sub ? h('span', { class: 'muted' + (price ? ' ds-price' : '') }, price ? coin() : null, D(sub)) : null));
      }
    };
    const s = h('input', { type: 'search', placeholder: 'Find…', value: DS.q[key] || '', oninput: () => { DS.q[key] = s.value; fill(s.value); } });
    fill(s.value);
    requestAnimationFrame(() => { const e = box.querySelector('.sel'); if (e) box.scrollTop = e.offsetTop - box.clientHeight / 2; });
    return h('div', { class: 'panel tr-left' }, s, box);
  }
  // a field with a line of game text under it (names of items: never translated)
  const fieldD = (label, el, hint) => h('label', { class: 'field' }, T(label), el, hint ? h('small', { class: 'muted' }, D(hint)) : null);
  // Show: Shops · Items (js/ds/shops.js, when it is loaded), in front of the View switch as in 0.7
  const shopSeg = () => typeof DSShopsUI !== 'undefined' ? [...DSShopsUI.showSeg(), DataTable.dv()] : [];
  const names = (g, list, max = 3) => list.slice(0, max).map(i => I.name(g, i)).join(', ') + (list.length > max ? ' ' + Tf('and {n} more', { n: list.length - max }) : '');

  // ---------- Things › Items ----------
  DS.screens.items = function (root) {
    const g = this.g;
    if (!I.ok(g)) { DSFrame.context(null); root.append(notFound()); return; }
    const pk = this.typeF.items == null ? -1 : this.typeF.items;
    const pocketSel = () => {
      const s = h('select', { class: 'ds-pk', onchange: () => { this.typeF.items = +s.value; this.show('items'); } }, h('option', { value: -1 }, T('All pockets')), ...I.POCKETS.map((p, k) => h('option', { value: k }, T(p))));
      s.value = pk; return s;
    };
    const toTms = () => h('button', { onclick: () => this.show('tms') }, DSFrame.icon('tms'), T('TMs & HMs'));
    const nm = i => I.name(g, i), it = i => I.item(g, i);
    if (this.view('items') === 'table') {
      const descs = new Map(), desc = i => { if (!descs.has(i)) descs.set(i, I.desc(g, i).replace(/\s*\n\s*/g, ' ')); return descs.get(i); };
      const byte = (k, name, head, w, max) => ({ k, name, head, num: true, w, get: i => it(i)[k], set: (i, v) => I.setItem(g, i, k, v), min: 0, max });
      const def = {
        key: 'ds-items', place: T('Items'), ids: () => I.ids(g), sort: ['no', 1], name: nm,
        show: i => { const q = (this.q.itemsT || '').trim().toLowerCase().replace(/^#/, ''); return (pk < 0 || it(i).pocket === pk) && (!q || nm(i).toLowerCase().includes(q) || String(i) === q); },
        what: n => pk >= 0 ? Tf('{n} items in {pocket}', { n, pocket: T(I.POCKETS[pk]) }) : Tf('{n} items', { n }),
        count: (n, all) => Tf('{n} of {all} items', { n, all }),
        after: i => descs.delete(i),
        cols: [
          { k: 'ic', name: 'Icon', head: '', w: 44, cls: 'ic', nosort: true, get: () => '', cell: i => itemIcon(g, i) },
          { k: 'no', name: '#', w: 52, cls: 'no', get: i => i },
          { k: 'name', name: 'Name', w: 140, get: nm, cell: i => DataTable.nameLink(nm(i), () => this.open('items', i)) },
          { k: 'pocket', name: 'Pocket', w: 110, get: i => T(I.POCKETS[it(i).pocket] || '?'), sortv: i => it(i).pocket, cell: i => h('span', { class: 'dim' }, T(I.POCKETS[it(i).pocket] || '?')) },
          byte('price', 'Price', null, 78, 65535),
          { k: 'sell', name: 'Sells for', num: true, w: 76, get: i => it(i).price >> 1, cell: i => h('span', { class: 'dim' }, D(it(i).price >> 1)) },
          byte('flingPower', 'Fling power', 'Fling', 62, 255),
          byte('ngPower', 'Natural Gift power', 'Nat. Gift', 76, 255),
          { k: 'ngType', name: 'Natural Gift type', head: 'Gift type', w: 96, get: i => it(i).ngType < 18 ? g.types[it(i).ngType] : '', sortv: i => it(i).ngType, cell: i => it(i).ngType < 18 ? this.typePill(it(i).ngType) : h('span', { class: 'dim' }, '—') },
          { k: 'desc', name: 'Description', get: desc, nosort: true, cell: i => h('span', { class: 'dim ds-itdesc' }, D(desc(i))) },
        ],
      };
      const t = DataTable.mount(root, def);
      DSFrame.context([...shopSeg(), ...this.viewSwitch('items'), DataTable.dv(), DataTable.lab('Pocket'), pocketSel(), DataTable.dv(),
        DataTable.find(this.q.itemsT, v => { this.q.itemsT = v; t.refresh(); }), t.count, DataTable.dv(), toTms()]);
      return;
    }
    DSFrame.context([...shopSeg(), ...this.viewSwitch('items'), DataTable.dv(), DataTable.lab('Pocket'), pocketSel(), DataTable.dv(), toTms()]);
    let cur = this.sel.items;
    if (!I.used(g, cur)) cur = this.sel.items = I.ids(g)[0];
    const items = I.ids(g).filter(i => pk < 0 || it(i).pocket === pk || i === cur).map(i => [i, nm(i), it(i).price ? String(it(i).price) : '', itemIcon(g, i)]);
    root.append(this.split(list(items, cur, i => { this.sel.items = i; this.show('items'); }, 'items', true), itemCard.call(this, g, cur)));
  };

  function itemCard(g, cur) {
    const r = I.item(g, cur), nm = I.name(g, cur), B = I.banks(g), L = T('Items') + ' · ' + nm;
    const set = (key, label, redraw = true) => v => this.step(L + ': ' + T(label), () => I.setItem(g, cur, key, v), redraw);
    const setPair = (flag, key, label) => v => this.step(L + ': ' + T(label), () => { I.setItem(g, cur, flag, v ? 1 : 0); I.setItem(g, cur, key, v); }, true);
    const num = (key, label, min, max) => this.num(r[key], min, max, set(key, label), 'it-' + key);
    const sw = (key, label) => this.sw(label, !!r[key], v => set(key, label)(v ? 1 : 0));
    // an effect number, with the items that have the same one (the program does not guess its name)
    const like = key => {
      if (!r[key]) return '';
      const others = (I.sharers(g, key).get(r[key]) || []).filter(x => x !== cur);
      return others.length ? Tf('Same as {items}', { items: names(g, others) }) : T('No other item has this one');
    };
    const tm = I.tmOfItem(cur);
    const pocket = h('select', { 'data-k': 'pocket', onchange: () => set('pocket', 'pocket')(+pocket.value) }, ...I.POCKETS.map((p, k) => h('option', { value: k }, T(p))));
    if (r.pocket >= I.POCKETS.length) pocket.append(h('option', { value: r.pocket }, D('#' + r.pocket)));
    pocket.value = r.pocket;
    const bag = h('div', { class: 'row wrap ds-sws' }, ...I.BATTLE.map(([b, l]) => this.sw(l, !!(r.battlePocket & b), v => set('battlePocket', 'battle bag')(v ? r.battlePocket | b : r.battlePocket & ~b))));
    const ngType = h('select', { 'data-k': 'ngType', onchange: () => set('ngType', 'Natural Gift type')(+ngType.value) }, h('option', { value: 31 }, T('None')),
      ...g.types.map((t, k) => k === 9 ? null : h('option', { value: k }, D(t))));
    if (!(r.ngType < 18 || r.ngType === 31)) ngType.append(h('option', { value: r.ngType }, D('#' + r.ngType)));
    ngType.value = r.ngType;
    const desc = h('textarea', { dir: 'ltr', rows: 3, 'data-k': 'desc', class: 'ds-desc', onchange: () => this.step(L + ': ' + T('description'), () => I.setDesc(g, cur, desc.value)) });
    desc.value = I.desc(g, cur);
    const text = (b, label) => this.textIn(g.line(b, cur), v => this.step(L + ': ' + T(label), () => g.setLine(b, cur, v), true), 'tx' + b, g.maxLen(b));

    // what it does on a Pokémon (only items used on one: for the others these bytes mean something else)
    let party = null;
    if (r.partyUse) {
      const pp = h('select', { 'data-k': 'ppkind', onchange: () => this.step(L + ': ' + T('PP restored'), () => { const k = +pp.value; I.setItem(g, cur, 'ppRestore', k === 1 ? 1 : 0); I.setItem(g, cur, 'ppRestoreAll', k === 2 ? 1 : 0); if (!k) I.setItem(g, cur, 'ppN', 0); else if (!r.ppN) I.setItem(g, cur, 'ppN', 10); }, true) },
        h('option', { value: 0 }, T('No PP')), h('option', { value: 1 }, T('One move')), h('option', { value: 2 }, T('All its moves')));
      pp.value = r.ppRestoreAll ? 2 : r.ppRestore ? 1 : 0;
      const heals = [['sleep', 'Sleep'], ['poison', 'Poison'], ['burn', 'Burn'], ['freeze', 'Freeze'], ['paralysis', 'Paralysis'], ['confusion', 'Confusion'], ['attraction', 'Infatuation']];
      const STAT = [['Hp', 'HP'], ['Atk', 'Attack'], ['Def', 'Defense'], ['Spa', 'Sp. Atk'], ['Spd', 'Sp. Def'], ['Spe', 'Speed']];
      const evs = h('div', { class: 'ds-evs' }, ...STAT.map(([k, l]) => this.field(l, this.num(r['ev' + k + 'N'], -128, 127, setPair('ev' + k, 'ev' + k + 'N', 'effort points'), 'ev' + k))));
      const fr = h('div', { class: 'ds-evs ds-fr' }, ...[[1, 'When low (0–99)'], [2, 'When middle (100–199)'], [3, 'When high (200–255)']].map(([k, l]) => this.field(l, this.num(r['friend' + k + 'N'], -128, 127, setPair('friend' + k, 'friend' + k + 'N', 'friendship'), 'fr' + k))));
      const stages = h('div', { class: 'ds-evs' }, ...[['atkStages', 'Attack'], ['defStages', 'Defense'], ['spaStages', 'Sp. Atk'], ['spdStages', 'Sp. Def'], ['speStages', 'Speed'], ['accStages', 'Accuracy']].map(([k, l]) => this.field(l, num(k, 'stat stages', -8, 7))),
        this.field('Critical hits', num('critStages', 'critical-hit stages', 0, 3)));
      const words = effectWords(r);
      party = this.sec('What it does to a Pokémon',
        words.length ? h('p', { class: 'ds-says' }, D(words.join(' '))) : null,
        h('div', { class: 'ds-itrow' }, h('span', { class: 'lab' }, T('Heals')), ...heals.map(([k, l]) => sw(k, l))),
        h('div', { class: 'row wrap ds-sws' }, sw('revive', 'Revives it from fainting'), sw('reviveAll', 'Revives the whole party'), sw('levelUp', 'Raises its level by one'), sw('evolve', 'Makes it evolve'), sw('ppUp', 'PP Up'), sw('ppMax', 'PP Max')),
        h('div', { class: 'fields' },
          this.field('HP restored', this.num(r.hpN, 0, 255, setPair('hpRestore', 'hpN', 'HP restored'), 'hpN'), '254 = half, 255 = all'),
          this.field('PP restored to', pp),
          r.ppRestore || r.ppRestoreAll ? this.field('PP restored', num('ppN', 'PP restored', 1, 127), '127 = all') : null),
        h('details', { class: 'tr-sec ds-itdet', open: !!(r.evHp || r.evAtk || r.evDef || r.evSpa || r.evSpd || r.evSpe) }, h('summary', {}, T('Effort points it gives (vitamins +10, some Berries −10)')), evs),
        h('details', { class: 'tr-sec ds-itdet', open: !!(r.friend1 || r.friend2 || r.friend3) }, h('summary', {}, T('Friendship it changes')), fr),
        h('details', { class: 'tr-sec ds-itdet', open: !!(r.atkStages || r.defStages || r.spaStages || r.spdStages || r.speStages || r.accStages || r.critStages || r.guardSpec) },
          h('summary', {}, T('In battle: stat stages (the X items)')), stages, h('div', { class: 'row wrap ds-sws' }, sw('guardSpec', 'Stats cannot be lowered (Guard Spec.)'))));
    }
    const teaches = tm >= 0 ? this.sec('It teaches', h('div', { class: 'ds-itrow' },
      h('b', {}, D(g.moveNames[I.tmMove(g, tm)] || '?')), this.typePill(g.move(I.tmMove(g, tm)).type),
      this.mini('Open ' + I.tmName(tm), () => this.open('tms', tm)),
      h('span', { class: 'muted' }, T('The move and who can learn it are on TMs & HMs.')))) : null;

    const looks = typeof PixelEditor !== 'undefined' ? h('details', { class: 'tr-sec ds-itlooks', open: iconOpen, ontoggle: e => { iconOpen = e.target.open; } },
      h('summary', {}, T('How it looks (icon)')), iconSection(this, g, cur, L)) : null;
    const shopsOf = typeof DSShopsUI !== 'undefined' ? DSShopsUI.sellersOf(g, cur) : [];
    const soldIn = shopsOf.length ? this.sec('Sold in', h('div', { class: 'ds-itrow' }, ...shopsOf.map(s => this.mini(null, s.go, { title: T('Open the shop') })).map((b, k) => { b.append(D(shopsOf[k].title)); return b; }))) : null;
    return this.card(h('bdi', {}, D(nm)), h('span', { class: 'ds-sub' }, D(' #' + cur + ' · '), T(I.POCKETS[r.pocket] || '?')),
      h('div', { class: 'tr-head ds-ithead' }, h('div', { class: 'tr-pic ds-itpic' }, itemIcon(g, cur)),
        h('div', { class: 'fields' },
          this.field('Name', this.textIn(nm, v => this.step(L + ': ' + T('name'), () => I.setName(g, cur, v), true), 'name', g.maxLen(B.name))),
          this.field('Price', num('price', 'price', 0, 65535), Tf('Players sell it back for half: {n}', { n: r.price >> 1 })),
          this.field('Pocket in the bag', pocket))),
      looks, teaches, soldIn,
      this.sec('Description in the bag', desc, h('p', { class: 'muted' }, T('Three lines in the bag. A new line: Enter.'))),
      party,
      this.sec('When a Pokémon holds it', h('div', { class: 'fields' },
        fieldD('Held effect (number)', num('hold', 'held effect', 0, 255), like('hold')),
        this.field('Its strength', num('holdParam', 'held effect strength', 0, 255), 'How much: HP healed, % boost…'))),
      this.sec('Moves that use it', h('div', { class: 'fields' },
        this.field('Fling: power', num('flingPower', 'Fling power', 0, 255), '0 = cannot be flung'),
        fieldD('Fling: effect (number)', num('fling', 'Fling effect', 0, 255), like('fling')),
        this.field('Natural Gift: power', num('ngPower', 'Natural Gift power', 0, 255), 'Berries'),
        this.field('Natural Gift: type', ngType),
        fieldD('Pluck / Bug Bite: effect (number)', num('pluck', 'Pluck effect', 0, 255), like('pluck')))),
      this.sec('In battle', bag, h('div', { class: 'fields' }, fieldD('Use in battle (number)', num('battleUse', 'use in battle', 0, 255), like('battleUse')))),
      h('details', { class: 'tr-sec' }, h('summary', {}, T('Advanced')),
        h('div', { class: 'fields' },
          fieldD('Use in the field (number)', num('fieldUse', 'use in the field', 0, 255), like('fieldUse')),
          !r.partyUse ? fieldD('Its number among its kind', num('kindNo', 'number among its kind', 0, 255), T('Balls, Mail and Rods: which one it is')) : null,
          this.field('With “a”', text(B.article, '“a …” name'), 'As the game says it in a sentence'),
          this.field('Plural', text(B.plural, 'plural'))),
        h('div', { class: 'row wrap ds-sws' }, sw('partyUse', 'Used on a Pokémon (opens the party)'), sw('registrable', 'Can be registered to Select'), sw('noToss', 'Cannot be thrown away')),
        h('p', { class: 'muted ds-help' }, D(Tf('Data record #{d} · icon {ic} · palette {p}', { d: r.data, ic: I.iconOf(g, cur), p: I.palOf(g, cur) })))));
  }

  // ---------- what it does, in words (0.7's "What it does"): read from the same fields the switches below change ----------
  const STATS = [['Hp', 'HP'], ['Atk', 'Attack'], ['Def', 'Defense'], ['Spa', 'Sp. Atk'], ['Spd', 'Sp. Def'], ['Spe', 'Speed']];
  function effectWords(r) {
    const out = [], list = l => l.length < 3 ? l.join(' and ') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
    if (r.reviveAll) out.push(T('Revives every fainted Pokémon in the party.')); else if (r.revive) out.push(T('Revives it from fainting.'));
    if (r.hpRestore) out.push(r.hpN === 255 ? T('Restores all its HP.') : r.hpN === 254 ? T('Restores half its HP.') : Tf('Restores {n} HP.', { n: r.hpN }));
    const st = [['sleep', 'sleep'], ['poison', 'poison'], ['burn', 'a burn'], ['freeze', 'freezing'], ['paralysis', 'paralysis']].filter(([k]) => r[k]).map(x => T(x[1]));
    if (st.length === 5) out.push(T('Cures any status problem.')); else if (st.length) out.push(Tf('Cures {what}.', { what: list(st) }));
    if (r.confusion) out.push(T('Snaps it out of confusion.'));
    if (r.attraction) out.push(T('Cures infatuation.'));
    if (r.ppRestore || r.ppRestoreAll) out.push(r.ppN >= 127 ? T(r.ppRestoreAll ? 'Restores all the PP of all its moves.' : 'Restores all the PP of one move.')
      : Tf(r.ppRestoreAll ? 'Restores {n} PP of each of its moves.' : 'Restores {n} PP of one move.', { n: r.ppN }));
    if (r.ppUp) out.push(T('Raises the most PP of one move a little.'));
    if (r.ppMax) out.push(T('Raises the most PP of one move to its limit.'));
    if (r.levelUp) out.push(T('Raises its level by one.'));
    if (r.evolve) out.push(T('Makes some Pokémon evolve.'));
    for (const [k, l] of STATS) if (r['ev' + k] && r['ev' + k + 'N']) { const n = r['ev' + k + 'N']; out.push(Tf(n > 0 ? 'Raises its {stat} effort points by {n}.' : 'Lowers its {stat} effort points by {n}.', { stat: T(l), n: Math.abs(n) })); }
    const stg = [['atkStages', 'Attack'], ['defStages', 'Defense'], ['spaStages', 'Sp. Atk'], ['spdStages', 'Sp. Def'], ['speStages', 'Speed'], ['accStages', 'accuracy']];
    for (const [k, l] of stg) if (r[k]) { const n = Math.abs(r[k]), up = r[k] > 0; out.push(Tf(n === 1 ? (up ? 'In battle, raises its {stat} by one stage.' : 'In battle, lowers its {stat} by one stage.') : (up ? 'In battle, raises its {stat} by {n} stages.' : 'In battle, lowers its {stat} by {n} stages.'), { stat: T(l), n })); }
    if (r.critStages) out.push(T('In battle, makes critical hits likelier.'));
    if (r.guardSpec) out.push(T('In battle, its team\'s stats cannot be lowered for a while.'));
    return out;
  }

  // ---------- how it looks: the item's icon in 0.7's pixel editor (js/pixeleditor.js), 32 × 32 in 16 colours ----------
  // Nothing goes into the game until Save. A picture or a palette other items share (Potion, Super Potion and Hyper
  // Potion one picture; the TMs of a type one palette): Save gives this item a copy of its own, as 0.7 does (Platinum:
  // the item map is in its game code), or "Save for all" changes it for every item that uses it (HeartGold and
  // SoulSilver: the only way, their game code is packed). One History step.
  let iconOpen = true;
  // an unsaved drawing stays when the card is drawn again (another field changed, Undo of something else): per game, per item
  const drafts = new WeakMap(), draftsOf = g => { let m = drafts.get(g); if (!m) drafts.set(g, m = new Map()); return m; };
  function iconSection(ds, g, cur, L) {
    const ic = I.icon(g, cur);
    if (!ic) return h('p', { class: 'muted' }, T('This item has no icon.'));
    const dr = draftsOf(g).get(cur);
    const ed = PixelEditor({ w: 32, h: 32, px: (dr ? dr.px : ic.px).slice(), pal: (dr ? dr.pal : ic.raw).slice(), zoom: 10, transparent: true, name: 'item_' + cur });
    const U = I.iconUsers(g, cur), nm = k => I.name(g, k), can = g.arm9Writable;
    const list = ks => names(g, ks, 4);
    // what the change in the editor would also change, and the buttons that fit it
    const note = h('p', { class: 'muted ds-icshare' }), acts = h('span', { class: 'row wrap ds-icacts' });
    const save = own => {
      const d = I.iconDiff(g, cur, ed.px, ed.pal);
      if (!d.dots && !d.colours) { toast(T('Nothing to save: the icon is as the game has it')); return; }
      const px = ed.px.slice(), pal = ed.pal.slice();   // the draft goes once the card is drawn again with it saved
      ds.step(L + ': ' + T(own ? 'icon (its own copy)' : 'icon'), () => I.iconWrite(g, cur, px, pal, own), true);
    };
    const refresh = () => {
      const d = I.iconDiff(g, cur, ed.px, ed.pal);
      if (d.dots || d.colours) draftsOf(g).set(cur, { px: ed.px.slice(), pal: ed.pal.slice() }); else draftsOf(g).delete(cur);
      const others = [...new Set([...(d.dots ? U.picUsers : []), ...(d.colours ? U.palUsers : [])])].filter(k => k !== cur);
      acts.replaceChildren();
      if (!others.length) acts.append(h('button', { class: 'primary', disabled: !(d.dots || d.colours) || null, onclick: () => save(false) }, T('Save icon')));
      else {
        if (can) acts.append(h('button', { class: 'primary', title: T('A copy of the picture and its colours for this item alone: the others keep theirs'), onclick: () => save(true) }, T('Save icon')));
        acts.append(h('button', { class: can ? '' : 'primary', title: T('Changes the icon of every item that uses this picture or these colours'), onclick: () => save(false) }, Tf('Save for all {n} that share it', { n: others.length + 1 })));
      }
      const shared = [];
      if (U.picUsers.length > 1) shared.push(Tf('Its picture is shared with {items}', { items: list(U.picUsers.slice(1)) }));
      if (U.palUsers.length > 1) shared.push(Tf('its colours with {items}', { items: list(U.palUsers.slice(1)) }));
      note.textContent = !shared.length ? T('Its picture and its colours are its own.')
        : shared.join('; ') + '. ' + (!others.length ? '' : can ? T('Save gives this item a copy of its own; Save for all changes them too.') : T('HeartGold and SoulSilver: a change here changes them too.'));
    };
    ed.onChange(refresh); refresh();                    // while drawing too, and when a colour changes
    const others = h('select', {}, h('option', { value: '' }, T('Copy the icon of another item…')),
      ...I.ids(g).filter(k => k !== cur).map(k => h('option', { value: k }, D(k + ' · ' + nm(k)))));
    others.onchange = () => { const k = +others.value; others.value = ''; const o = k && I.icon(g, k); if (o) { ed.setPx(o.px.slice()); ed.setPal(o.raw.slice()); refresh(); } };
    const importPic = async () => {
      const f = await ImgTools.pick(); if (!f) return;
      try {
        const cv = ImgTools.fit(ImgTools.removeBackground(await ImgTools.load(f)), 32, 32), id = ImgTools.data(cv);
        const pal = [ic.raw[0], ...ImgTools.medianCut(id, 15)]; while (pal.length < 16) pal.push(0);
        ed.setPx(ImgTools.quantize(id, pal, 1)); ed.setPal(pal); refresh();
        toast(T('Picture imported: check it, then press Save icon'));
      } catch (x) { toast(x.message, 'err'); }
    };
    return h('div', { class: 'ds-itlook' },
      h('div', { class: 'row wrap ds-icbar' }, acts,
        h('button', { onclick: () => { const o = I.icon(g, cur); ed.setPx(o.px.slice()); ed.setPal(o.raw.slice()); refresh(); } }, T('Back to the saved icon')),
        h('button', { onclick: importPic }, T('Import a picture…')), others),
      note, ed.el,
      h('p', { class: 'muted' }, T('Colour 0 is see-through. Double-click a colour to change it: the whole icon changes with it. A picture is fitted into 32 × 32 and gets 15 colours of its own.')));
  }

  // ---------- Things › TMs & HMs ----------
  DS.screens.tms = function (root) {
    const g = this.g;
    if (!I.ok(g)) { DSFrame.context(null); root.append(notFound()); return; }
    const mv = g.moveNames, writable = g.arm9Writable, upto = Math.min(g.monCount, 494);
    const toItems = () => h('button', { onclick: () => this.show('items') }, DSFrame.icon('items'), T('Items'));
    const lockHint = !writable ? h('span', { class: 'lab ds-hint' }, T('HeartGold / SoulSilver: TM moves read only for now')) : null;
    if (this.view('tms') === 'table') {
      const ids = [...Array(I.TMS).keys()], M = k => g.move(I.tmMove(g, k)), it = k => I.item(g, I.tmItem(k));
      const counts = new Map(), who = k => { if (!counts.has(k)) counts.set(k, I.learners(g, k, upto).length); return counts.get(k); };
      const descs = new Map(), desc = k => { if (!descs.has(k)) descs.set(k, I.desc(g, I.tmItem(k)).replace(/\s*\n\s*/g, ' ')); return descs.get(k); };
      const nm = k => I.tmName(k) + ' ' + (mv[I.tmMove(g, k)] || '');
      const def = {
        key: 'ds-tms', place: T('TMs & HMs'), ids: () => ids, sort: ['tm', 1], name: nm,
        show: k => { const q = (this.q.tmsT || '').trim().toLowerCase(); return !q || nm(k).toLowerCase().includes(q) || (g.types[M(k).type] || '').toLowerCase() === q; },
        what: n => Tf('{n} TMs and HMs', { n }), count: (n, all) => Tf('{n} of {all} TMs and HMs', { n, all }),
        after: k => { counts.delete(k); descs.delete(k); },
        cols: [
          { k: 'ic', name: 'Disc', head: '', w: 44, cls: 'ic', nosort: true, get: () => '', cell: k => itemIcon(g, I.tmItem(k)) },
          { k: 'tm', name: 'TM', w: 66, get: k => k, cell: k => h('b', { class: 'ds-tmno' + (I.isHM(k) ? ' hm' : '') }, D(I.tmName(k))) },
          { k: 'move', name: 'Move', w: 160, get: k => mv[I.tmMove(g, k)] || '', cell: k => DataTable.nameLink(mv[I.tmMove(g, k)] || '?', () => this.open('tms', k)) },
          { k: 'type', name: 'Type', w: 96, get: k => g.types[M(k).type] || '', sortv: k => M(k).type, cell: k => this.typePill(M(k).type) },
          { k: 'cat', name: 'Category', w: 86, get: k => T(CATS[M(k).cat] || '?'), cell: k => h('span', { class: M(k).cat === 2 ? 'dim' : '' }, T(CATS[M(k).cat] || '?')) },
          { k: 'power', name: 'Power', num: true, w: 62, get: k => M(k).power },
          { k: 'acc', name: 'Accuracy', num: true, w: 76, get: k => M(k).acc },
          { k: 'pp', name: 'PP', num: true, w: 48, get: k => M(k).pp },
          { k: 'price', name: 'Price', num: true, w: 78, get: k => it(k).price, set: (k, v) => I.setItem(g, I.tmItem(k), 'price', v), min: 0, max: 65535 },
          { k: 'who', name: 'Pokémon that can learn it', head: 'Learners', num: true, w: 80, get: who },
          { k: 'desc', name: 'Description in the bag', get: desc, nosort: true, cell: k => h('span', { class: 'dim ds-itdesc' }, D(desc(k))) },
        ],
      };
      const t = DataTable.mount(root, def);
      DSFrame.context([...(this.tutorSeg ? this.tutorSeg() : []), ...this.viewSwitch('tms'), DataTable.dv(), DataTable.find(this.q.tmsT, v => { this.q.tmsT = v; t.refresh(); }), t.count, DataTable.dv(), toItems(), lockHint]);
      return;
    }
    DSFrame.context([...(this.tutorSeg ? this.tutorSeg() : []), ...this.viewSwitch('tms'), DataTable.dv(), toItems(), lockHint]);   // the Show switch: js/ds/tutors.js
    const cur = Math.max(0, Math.min(I.TMS - 1, this.sel.tms | 0)), hm = I.isHM(cur);
    const items = [...Array(I.TMS).keys()].map(k => { const m = I.tmMove(g, k); return [k, mv[m] || '?', g.types[g.move(m).type] || '', h('span', { class: 'ds-tmlead' }, itemIcon(g, I.tmItem(k)), h('span', { class: 'ds-tmno' + (I.isHM(k) ? ' hm' : '') }, D(I.tmName(k))))]; });
    const m = I.tmMove(g, cur), M = g.move(m), item = I.tmItem(cur), r = I.item(g, item), L = T('TMs & HMs') + ' · ' + I.tmName(cur);
    const setMove = v => {
      const nd = I.wrapForBag(g, I.moveDesc(g, v));
      if (this.step(L + ': ' + Tf('teaches {move}', { move: mv[v] }), () => I.setTmMove(g, cur, v, nd), true) && !nd)
        toast(T('The new move\'s description does not fit the bag in three lines: the TM keeps its old description. Change it below.'), 'err');
    };
    const movePick = writable && !hm ? this.pick(mv, m, setMove, 'tmmove', { from: 1 }) : h('div', { class: 'ds-ro' }, D(mv[m] || '?'));
    const desc = h('textarea', { dir: 'ltr', rows: 3, 'data-k': 'tmdesc', class: 'ds-desc', onchange: () => this.step(L + ': ' + T('description'), () => I.setDesc(g, item, desc.value)) });
    desc.value = I.desc(g, item);
    const wrapped = I.wrapForBag(g, I.moveDesc(g, m));
    const useMoveDesc = this.mini('Use the move\'s description', () => this.step(L + ': ' + T('description'), () => I.setDesc(g, item, wrapped), true),
      { disabled: !wrapped || wrapped === desc.value, title: !wrapped ? T('It does not fit the bag in three lines') : T('The move\'s own description, in the bag\'s three lines') });

    // who can learn it: every Pokémon as a chip, on or off; Find and the type dots only show some
    const tf = this.typeF.tmsLearn == null ? -1 : this.typeF.tmsLearn;
    const grid = h('div', { class: 'ds-learn' }), cnt = h('span', { class: 'ds-lcount' });
    const count = () => { cnt.textContent = Tf('{n} of {all} Pokémon can learn it', { n: grid.querySelectorAll('.ds-lchip.on').length, all: grid.children.length }); };
    for (const s of this.monIds()) {
      const a = g.mon(s);
      const b = h('button', { class: 'ds-lchip' + (I.canLearn(g, s, cur) ? ' on' : ''), 'data-n': g.species[s].toLowerCase(), hidden: tf >= 0 && a.type1 !== tf && a.type2 !== tf, onclick: () => {
        const now = !b.classList.contains('on');
        if (this.step(L + ': ' + g.species[s] + ' ' + (now ? T('can learn it') : T('cannot learn it')), () => I.setLearn(g, [[s, cur, now]]))) { b.classList.toggle('on', now); count(); }
      } }, D(g.species[s]));
      b.dataset.sp = s; grid.append(b);
    }
    const find = h('input', { type: 'search', class: 'ds-lfind', placeholder: 'Find a Pokémon…', value: this.q.tmsLearn || '', oninput: () => { this.q.tmsLearn = find.value; filter(); } });
    const filter = () => { const q = find.value.trim().toLowerCase(); for (const b of grid.children) b.classList.toggle('ds-out', !!q && !b.dataset.n.includes(q)); };
    filter(); count();
    const shown = () => [...grid.children].filter(b => !b.hidden && !b.classList.contains('ds-out')).map(b => +b.dataset.sp);
    const all = on => { const l = shown(); if (l.length) this.step(L + ': ' + (on ? T('the Pokémon shown can learn it') : T('the Pokémon shown cannot learn it')), () => I.setLearn(g, l.map(s => [s, cur, on])), true); };

    const cardEl = this.card(h('bdi', {}, D(I.tmName(cur) + ' · ' + (mv[m] || '?'))), h('span', { class: 'ds-sub' }, this.typePill(M.type), D(' '), T(CATS[M.cat] || '')),
      h('div', { class: 'tr-head ds-ithead' }, h('div', { class: 'tr-pic ds-itpic' }, itemIcon(g, item)),
        h('div', { class: 'fields' },
          this.field('Move it teaches', movePick, hm ? 'HMs keep their move: the map checks the move itself (Cut, Surf…)' : !writable ? 'Read only in HeartGold and SoulSilver for now' : 'The disc takes the colour of its type'),
          this.field('Price', this.num(r.price, 0, 65535, v => this.step(L + ': ' + T('price'), () => I.setItem(g, item, 'price', v), true), 'tmprice'), 'In the shops that sell it'),
          h('div', { class: 'field' }, T('The move'), h('div', { class: 'ds-itrow' },
            h('span', { class: 'muted' }, D(Tf('Power {p} · Accuracy {a} · PP {pp}', { p: M.power || '—', a: M.acc || '—', pp: M.pp }))),
            this.mini('Open the move', () => this.open('moves', m)))))),
      !writable && !hm ? h('p', { class: 'muted ds-help' }, T('HeartGold and SoulSilver keep which move a TM teaches in their packed game code. Changing it stays off until a game with the change is tested in melonDS. Its price, description and who can learn it can be changed.')) : null,
      this.sec('Description in the bag', desc, h('div', { class: 'row', style: { marginTop: '6px' } }, useMoveDesc, h('span', { class: 'muted' }, T('Three lines in the bag. A new line: Enter.')))),
      this.sec('Who can learn it', h('div', { class: 'ds-lhead' }, cnt, find, DataTable.dv(), ...DataTable.dots(g.types, TYPE_COLORS, tf, i => { this.typeF.tmsLearn = i; this.show('tms'); })),
        h('div', { class: 'row', style: { margin: '6px 0 8px' } }, this.mini('All shown can learn it', () => all(true), { icon: 'ok' }), this.mini('None shown', () => all(false), { icon: 'x' }),
          h('span', { class: 'muted' }, T('Click a Pokémon to switch it.'))), grid));
    root.append(this.split(list(items, cur, k => { this.sel.tms = k; this.show('tms'); }, 'tms'), cardEl));
  };

  // ---------- the Pokémon card: the 100 TMs and HMs, on or off ----------
  DS.monTms = function (sp) {
    const g = this.g; if (!I.ok(g)) return null;
    const L = T('Pokémon') + ' · ' + g.species[sp], moves = I.tmMoves(g);
    const box = h('div', { class: 'ds-tmgrid' }), cnt = h('span', { class: 'ds-lcount' });
    const count = () => { cnt.textContent = Tf('{n} of 100', { n: box.querySelectorAll('.on').length }); };
    for (let k = 0; k < I.TMS; k++) {
      const b = h('button', { class: 'ds-tmchip' + (I.canLearn(g, sp, k) ? ' on' : '') + (I.isHM(k) ? ' hm' : ''), onclick: () => {
        const now = !b.classList.contains('on');
        if (this.step(L + ': ' + (now ? Tf('can learn {tm}', { tm: I.tmName(k) }) : Tf('cannot learn {tm}', { tm: I.tmName(k) })), () => I.setLearn(g, [[sp, k, now]]))) { b.classList.toggle('on', now); count(); }
      } }, itemIcon(g, I.tmItem(k)), h('b', {}, D(I.tmName(k))), h('span', {}, D(g.moveNames[moves[k]] || '#' + moves[k])));
      box.append(b);
    }
    count();
    return this.sec('TMs and HMs it can learn', h('div', { class: 'ds-lhead' }, cnt, h('span', { class: 'muted' }, T('Click one to switch it.')), this.mini('Open TMs & HMs', () => this.show('tms'))), box);
  };

  // ---------- the Move card: the TMs and HMs that teach it, and who can learn them ----------
  DS.moveTms = function (mv) {
    const g = this.g; if (!I.ok(g)) return null;
    const ks = I.tmMoves(g).map((m, k) => m === mv ? k : -1).filter(k => k >= 0);
    if (!ks.length) return null;
    const upto = Math.min(g.monCount, 494);
    return h('div', {}, ...ks.flatMap(k => {
      const who = I.learners(g, k, upto);
      return [h('div', { class: 'muted ds-itrow' }, itemIcon(g, I.tmItem(k)), D(Tf('By {tm} ({n}):', { tm: I.tmName(k), n: who.length })), this.mini('Open ' + I.tmName(k), () => this.open('tms', k))),
        h('div', { class: 'mv-who' }, ...who.map(s => h('button', { class: 'chip', onclick: () => this.open('pokemon', s) }, D(g.species[s]))))];
    }));
  };

  // ---------- every item picker (held items, a trainer's battle items, items in the wild) shows the item's icon ----------
  const pick0 = DS.pick;
  DS.pick = function (names, v, onset, k, opts) {
    const g = this.g;
    if (!g || names !== g.itemNames || !I.ok(g)) return pick0.call(this, names, v, onset, k, opts);
    const ic = h('span', { class: 'ds-itpick-ic' });
    const put = x => ic.replaceChildren(I.iconCanvas(g, x) || '');
    put(v);
    return h('span', { class: 'ds-itpick' }, ic, pick0.call(this, names, v, x => { put(x); return onset(x); }, k, opts));
  };

  // ---------- the board and Search ----------
  DS.placeDesc.items = () => I.ok(DS.g) ? Tf('{n} items: prices, what they do, the bag', { n: I.ids(DS.g).length }) : T('not found in this game');
  DS.placeDesc.tms = () => T('92 TMs and 8 HMs: the move and who can learn it');
  DS.searchMore.push((q, add, score) => {
    const g = DS.g; if (!I.ok(g)) return;
    for (const i of I.ids(g)) {
      if (I.tmOfItem(i) >= 0) continue;               // TM01… are found as TMs below
      const s = score(I.name(g, i)); if (s >= 0 || String(i) === q) add((s < 0 ? 0 : s) + .15 + i / 1e6, { tab: 'items', title: I.name(g, i), sub: '#' + i + ' · ' + T('Item'), pic: () => I.iconCanvas(g, i) || DSFrame.icon('items'), go: () => DS.open('items', i) });
    }
    for (let k = 0; k < I.TMS; k++) {
      const t = I.tmName(k), mvn = g.moveNames[I.tmMove(g, k)] || '', st = score(t), sm = score(mvn), s = st >= 0 ? st : sm >= 0 ? sm + 1 : -1;
      if (s >= 0) add(s + .12 + k / 1e4, { tab: 'tms', title: t + ' ' + mvn, sub: T('TM / HM'), pic: () => I.iconCanvas(g, I.tmItem(k)) || DSFrame.icon('tms'), go: () => DS.open('tms', k) });
    }
  });
})();
