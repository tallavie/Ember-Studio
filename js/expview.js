// A read-only view of a pokeemerald-expansion game's Pokémon, moves and items (js/expansion.js reads them). It takes
// the place of the editing tabs, which know only the original game's layouts.
'use strict';
const ExpView = (() => {
  // enum Type in the expansion (1.16, 1.17); used only when Expansion found Bulbasaur Grass/Poison and Thunderbolt Electric
  const TYPES = ['None', 'Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', 'Mystery', 'Fire', 'Water', 'Grass',
    'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark', 'Fairy', 'Stellar'];
  const CAT = ['Physical', 'Special', 'Status'];
  const st = { pokemon: 1, moves: 1, items: 1, filter: '' };
  const E = () => App.game.exp, R = () => App.rom, L = () => App.getLists();
  const typeName = t => App.game.exp.typesOk ? T(TYPES[t] || '#' + t) : '#' + t;
  const has = tab => { const e = App.game && App.game.exp; return !!e && !!{ pokemon: e.species, moves: e.moves, items: e.items }[tab]; };

  function banner() {
    const e = E();
    const msg = e.known ? Tf('View only: pokeemerald-expansion {v}, read with the layout of its version and checked against its data.', { v: e.version })
      : Tf('View only: pokeemerald-expansion {v} is a version the editor does not know yet. It was read with the layout of version {k}, and only the parts that checked against its data are shown.', { v: e.version, k: e.layout });
    return h('div', { class: 'panel' }, h('p', {}, '🔒 ' + msg),
      h('button', { class: 'btn', onclick: () => App.show('hackreport') }, '🔎 ' + T('ROM report')));
  }
  // a list on one side, the chosen entry on the other
  function layout(root, tab, names, detail) {
    const list = h('div', { class: 'panel', style: { maxHeight: '70vh', overflow: 'auto', minWidth: '220px' } });
    const box = h('div', { class: 'panel', style: { flex: '1' } });
    const filter = h('input', { type: 'search', placeholder: T('Search…'), value: st.filter, oninput: e => { st.filter = e.target.value; fill(); } });
    const fill = () => {
      list.innerHTML = ''; list.append(filter);
      const f = st.filter.toLowerCase();
      names.forEach((n, i) => { if (i === 0 || !n || (f && !n.toLowerCase().includes(f) && String(i) !== f)) return;
        list.append(h('div', { class: 'item' + (i === st[tab] ? ' sel' : ''), style: { cursor: 'pointer', padding: '2px 4px' }, onclick: () => { st[tab] = i; show(); fill(); } }, i + ' ' + n)); });
    };
    const show = () => { box.innerHTML = ''; detail(box, st[tab]); };
    root.innerHTML = '';
    root.append(banner(), h('div', { style: { display: 'flex', gap: '12px', alignItems: 'flex-start' } }, list, box));
    fill(); show();
  }
  const row = (k, v) => h('tr', {}, h('td', { class: 'muted' }, T(k)), h('td', {}, v));

  function pokemon(root) {
    const l = L();
    layout(root, 'pokemon', l.species, (box, sp) => {
      const m = Expansion.mon(R(), E(), sp), name = i => l.moves[i] || '#' + i;
      const statN = ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];
      box.append(h('h2', {}, sp + ' · ' + m.name), m.category ? h('p', { class: 'muted' }, m.category) : '',
        h('table', { class: 'grid' },
          row('Type', m.types.filter((t, i) => i === 0 || t !== m.types[0]).map(typeName).join(' / ')),
          ...m.stats.map((v, i) => row(statN[i], h('span', {}, String(v), h('span', { style: { display: 'inline-block', marginInlineStart: '8px', height: '8px', width: v + 'px', background: 'var(--accent, #6af)' } })))),
          row('Total', String(m.stats.reduce((a, b) => a + b, 0))),
          row('Abilities', m.abilities.filter(Boolean).map(a => l.abilities[a] || '#' + a).join(', ')),
          row('Held items', m.items.filter(Boolean).map(i => l.items[i] || '#' + i).join(', ') || '—'),
          row('Catch rate', String(m.catchRate)), row('Exp. yield', String(m.expYield)),
          row('Gender', m.gender === 255 ? T('genderless') : m.gender === 0 ? T('always male') : m.gender === 254 ? T('always female') : Math.round(m.gender * 100 / 254) + '% ' + T('female'))),
        m.dex ? h('p', {}, m.dex.replace(/\\n|\n/g, ' ')) : '');
      if (m.evolutions && m.evolutions.length) box.append(h('h3', {}, T('Evolutions')),
        h('ul', {}, ...m.evolutions.map(e => h('li', {}, (l.species[e.target] || '#' + e.target) + ' · ' + T('method') + ' ' + e.method + (e.param ? ' (' + e.param + ')' : '')))));
      if (m.learnset) box.append(h('h3', {}, T('Level-up moves')),
        h('table', { class: 'grid' }, ...m.learnset.map(x => h('tr', {}, h('td', {}, String(x.level)), h('td', {}, name(x.move))))));
      if (m.teachable && m.teachable.length) box.append(h('details', {}, h('summary', {}, Tf('{n} moves it can be taught (TM, tutors)', { n: m.teachable.length })),
        h('p', {}, m.teachable.map(name).join(', '))));
    });
  }
  function moves(root) {
    layout(root, 'moves', L().moves, (box, i) => {
      const m = Expansion.move(R(), E(), i);
      box.append(h('h2', {}, i + ' · ' + m.name), h('table', { class: 'grid' },
        row('Type', typeName(m.type)), row('Category', T(CAT[m.category] || '#' + m.category)),
        row('Power', m.power ? String(m.power) : '—'), row('Accuracy', m.acc ? m.acc + '%' : '—'), row('PP', String(m.pp)), row('Effect', '#' + m.effect)),
        h('p', {}, m.desc.replace(/\\n|\n/g, ' ')));
    });
  }
  function items(root) {
    layout(root, 'items', L().items, (box, i) => {
      const it = Expansion.item(R(), E(), i);
      box.append(h('h2', {}, i + ' · ' + it.name), h('table', { class: 'grid' },
        row('Price', String(it.price)), row('Pocket', String(it.pocket)), row('Hold effect', it.holdEffect ? it.holdEffect + ' (' + it.param + ')' : '—')),
        h('p', {}, it.desc.replace(/\\n|\n/g, ' ')));
    });
  }
  function render(tab, root) { ({ pokemon, moves, items })[tab](root); }
  return { has, render, TYPES };
})();
