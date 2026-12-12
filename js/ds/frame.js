// The frame of Ember Studio DS: the floating pills of the 0.7 Board design (spec.md section 2, css/frame.css), drawn
// for the DS edition with the same classes as js/frame.js.
//   top, start:  the gem (the whole game) · the areas, the one you are in open with its places · Search (Ctrl K)
//   top, end:    Undo · History · the file chip (opens the Game menu) · Play (melonDS)
//   under them:  the context pill of the place (view, filters, count). The DS edition is in English only.
// js/table.js (the 0.7 table) is used as it is: History and App below are what it needs, made of the DS game.
'use strict';

// what js/table.js asks of the GBA editor: one History step per edit, Undo, and App.show
const History = {
  step(label, fn) { DS.step(label, fn); },              // a change the game refuses is said by DS.step (a toast) and not kept
  back() { DS.undo(); },
  forward() { DS.redo(); },                              // the pixel workbench's Redo (js/pixeleditor.js)
  labelText: s => s,
};

const DSFrame = (() => {
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };
  // the places have no ROM pictures yet: small line icons (15px, stroke 1.5, as the Board design draws its icons)
  const PI = {
    pokemon: '<svg class="i" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><path d="M2 8h4M10 8h4"/><circle cx="8" cy="8" r="2"/></svg>',
    trainers: '<svg class="i" viewBox="0 0 16 16"><circle cx="8" cy="5" r="2.6"/><path d="M3 14c.6-3 2.6-4.6 5-4.6s4.4 1.6 5 4.6"/></svg>',
    moves: '<svg class="i" viewBox="0 0 16 16"><path d="M9.5 1.8 4 9h4l-1.5 5.2L12 7H8z"/></svg>',
    wild: '<svg class="i" viewBox="0 0 16 16"><path d="M3 14c0-4 1-7 3-9M8 14c0-3.5.3-6.5 1.5-9M13 14c0-3-1.2-5.5-3-7.5M1.5 14h13"/></svg>',
    text: '<svg class="i" viewBox="0 0 16 16"><path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z"/><path d="M5 6.2h6M5 8.2h4"/></svg>',
    maps: '<svg class="i" viewBox="0 0 16 16"><path d="M1.5 3.5 5.5 2l5 1.5 4-1.5v10.5l-4 1.5-5-1.5-4 1.5z"/><path d="M5.5 2v10.5M10.5 3.5V14"/></svg>',
  };
  const icon = k => PI[k] ? svg(PI[k]) : Frame.icon(k);
  const txt = s => document.createTextNode(s == null ? '' : String(s));

  const AREAS = [
    { id: 'world', name: 'World', sub: 'Where the game happens', places: ['maps', 'wild'] },
    { id: 'story', name: 'Story', sub: 'What the game says', places: ['text'] },
    { id: 'cast', name: 'Cast', sub: 'Who is in it', places: ['pokemon', 'trainers'] },
    { id: 'things', name: 'Things', sub: 'What Pokémon use', places: ['moves'] },
  ];
  const PLACE = { maps: 'Maps', pokemon: 'Pokémon', trainers: 'Trainers', moves: 'Moves', wild: 'Wild Pokémon', text: 'Text' };
  const areaOf = tab => AREAS.find(a => a.places.includes(tab)) || null;
  // a place another file adds (js/ds/items.js): its area, key, name and line icon
  function addPlace(area, key, name, svgIcon) { const a = AREAS.find(x => x.id === area); if (a && !a.places.includes(key)) a.places.push(key); PLACE[key] = name; if (svgIcon) PI[key] = svgIcon; }
  const lastPlace = {};
  const placeIcon = k => h('span', { class: 'nav-ic' }, icon(k));
  const brand = () => h('img', { src: 'ember/icon.png', alt: '' });
  const fileName = p => String(p || '').split(/[\\/]/).pop();
  const hhmm = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  let side = null, pop = null;

  // ---------- built once ----------
  function init() {
    $('#frame').append(
      h('nav', { id: 'nav', class: 'fr-pill tl' }),
      h('div', { id: 'gamepill', class: 'fr-pill tr', hidden: true },
        h('button', { id: 'btnUndo', class: 'ic', disabled: true, onclick: () => DS.undo() }, Frame.icon('undo')),
        h('button', { id: 'btnHist', onclick: () => toggleSide('history') }, Frame.icon('hist'), h('span', { class: 'lbl' }, T('History')), h('small', { id: 'histinfo' })),
        h('span', { class: 'dv' }),
        h('button', { id: 'btnFile', class: 'file', onclick: () => menu() }, h('i', { id: 'fileDot' }), h('b', { id: 'romname' }), h('span', { id: 'gamename', class: 'gn' }), Frame.icon('dn')),
        h('button', { id: 'btnPlay', class: 'play', onclick: () => DS.play() }, Frame.icon('play'), h('span', { class: 'lbl' }, 'Play'))),
      h('div', { id: 'caption', class: 'fr-caption', hidden: true }, T('Every edit is one step in History · Download as .nds takes the game out')),
      h('div', { id: 'ctxpill', class: 'fr-pill ctx', hidden: true }));
    window.addEventListener('resize', fit);
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape') { if (pop) { closePop(); e.preventDefault(); } else if (side && !document.querySelector('.modal-back')) closeSide(); }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.code === 'KeyK' && DS.g) { e.preventDefault(); search(); }
    });
    document.addEventListener('mousedown', e => { if (pop && !pop.contains(e.target) && !e.target.closest('#btnFile')) closePop(); }, true);
    update();
  }

  // ---------- the context pill ----------
  function context(nodes) {
    const p = $('#ctxpill'); if (!p) return;
    const on = !!(nodes && nodes.length && DS.g);
    p.hidden = !on; document.body.classList.toggle('fr-ctx', on);
    p.replaceChildren(...(on ? nodes.filter(x => x != null && x !== false && x !== '') : []));
  }

  // ---------- keeping the pills in step ----------
  function update() {
    if (!$('#nav')) return;
    areas(); gamePill();
    $('#caption').hidden = !(DS.g && DS.tab === 'home');
    if (side) drawSide();
    fit();
  }
  function enter(k) { DS.show(k); }
  function areas() {
    const nav = $('#nav'), tab = DS.tab, g = DS.g;
    nav.replaceChildren(h('button', { class: 'ar home' + (tab === 'home' ? ' on' : ''), title: g ? 'The whole game' : 'Ember Studio DS', onclick: () => DS.show(g ? 'home' : 'start') },
      h('span', { class: 'brand-ic' }, brand())));
    if (!g) { nav.append(h('span', { class: 'fr-brand' }, 'Ember Studio DS'), h('span', { class: 'ds-tag' }, T('Preview'))); return; }
    nav.append(h('span', { class: 'dv', style: { margin: '0 3px' } }));
    const cur = areaOf(tab);
    if (cur) lastPlace[cur.id] = tab;
    for (const a of AREAS) {
      if (a === cur) nav.append(h('div', { class: 'cur', 'data-area': a.id }, h('b', {}, T(a.name)),
        ...a.places.map(k => h('button', { class: 'pl' + (k === tab ? ' on' : ''), 'data-tab': k, onclick: () => enter(k) }, placeIcon(k), h('span', { class: 'lbl' }, T(PLACE[k]))))));
      else {
        const k = lastPlace[a.id] || a.places[0];
        nav.append(h('button', { class: 'ar', 'data-area': a.id, 'data-tab': k, title: T(a.name), onclick: () => enter(k) }, placeIcon(a.places.length === 1 ? k : a.id === 'cast' ? 'pokemon' : k), h('span', { class: 'lbl' }, T(a.name))));
      }
    }
    if (tab === 'start') nav.append(h('div', { class: 'cur out' }, h('b', {}, T('Open a game')),
      h('button', { class: 'ic', title: 'Back to the game board', onclick: () => DS.show('home') }, Frame.icon('x'))));
    nav.append(h('span', { class: 'dv' }),
      h('button', { id: 'btnSearch', class: 'srch', title: 'Search everything (Ctrl+K)', onclick: () => search() }, Frame.icon('search'), h('span', { class: 'lbl' }, T('Search')), h('kbd', {}, 'Ctrl K')));
  }
  function gamePill() {
    const gp = $('#gamepill'), g = DS.g;
    gp.hidden = !g; if (!g) return;
    const n = g.undo.length, all = n + g.redo.length, last = n ? g.undo[n - 1] : null;
    const undo = $('#btnUndo'); undo.disabled = !n;
    undo.title = last ? Tf('Undo: {what} (Ctrl+Z)', { what: last.label }) : T('Nothing to undo');
    $('#btnHist').classList.toggle('on', side === 'history');
    $('#histinfo').textContent = n < all ? n + '/' + all : '';
    $('#romname').textContent = DS.fileName;
    $('#gamename').textContent = g.name;
    const dirty = DS.dirty;
    $('#fileDot').className = dirty ? 'dirty' : '';
    $('#btnFile').title = dirty ? T('Changes not downloaded yet: Download as .nds keeps them') : T('The game: History, downloads');
    const play = $('#btnPlay');
    play.disabled = !DS.canPlay;
    play.title = DS.canPlay ? T('Play the game as it is now, in melonDS') : T('Playing needs melonDS next to Ember Studio DS (a folder named melonds)');
  }
  // the pills must not run into each other: drop words until they fit (the classes of css/frame.css)
  function fit() {
    const nav = $('#nav'), gp = $('#gamepill'); if (!nav) return;
    const all = ['fit1', 'fit2', 'fit3', 'fit4'];
    nav.classList.remove(...all); gp.classList.remove(...all);
    const clash = () => { if (gp.hidden) return false; const a = nav.getBoundingClientRect(), b = gp.getBoundingClientRect(); return Math.min(a.right, b.right) + 12 > Math.max(a.left, b.left); };
    for (const [el, c] of [[gp, 'fit1'], [nav, 'fit2'], [gp, 'fit3'], [nav, 'fit4'], [nav, 'fit3']]) { if (!clash()) break; el.classList.add(c); }
  }

  // ---------- the Game menu ----------
  function closePop() { if (pop) { pop.remove(); pop = null; } }
  function menu() {
    if (pop) { closePop(); return; }
    const g = DS.g; if (!g) return;
    const mi = (ic, title, sub, onclick, extra, off) => h('button', { class: 'mi', disabled: !!off, onclick: () => { closePop(); onclick(); } }, typeof ic === 'string' ? icon(ic) : ic,
      h('span', { class: 't' }, h('span', {}, T(title)), sub ? h('small', {}, sub) : null), extra || null);
    const n = g.undo.length, dirty = DS.dirty;
    pop = h('div', { class: 'fr-pop', role: 'menu' },
      h('div', { class: 'gm-head' }, brand(), h('div', {},
        h('b', {}, txt(DS.fileName)),
        h('span', {}, txt(g.name + ' · ' + g.code), ' · ', T('stays as it was')),
        h('span', { class: 'live' + (dirty ? ' dirty' : '') }, h('i'), dirty ? T('Changes are kept until you close the editor: download them') : n ? T('Everything is in the last download') : T('Nothing changed yet')))),
      h('div', { class: 'sep' }),
      mi('hist', 'History', null, () => openSide('history'), h('small', {}, Tf('{n} steps', { n: n + g.redo.length }))),
      h('div', { class: 'cap' }, T('Take the game out of the editor')),
      mi('down', 'Download as .nds', Tf('a new file with all your changes; {file} is never changed', { file: DS.fileName }), () => DS.save()),
      mi('play', 'Play in melonDS', DS.canPlay ? T('the game as it is now; a saved game starts you after the opening') : T('needs melonDS next to Ember Studio DS (a folder named melonds)'), () => DS.play(), null, !DS.canPlay),
      h('div', { class: 'sep' }),
      mi('open', 'Open another game…', null, () => DS.show('start')));
    document.body.append(pop);
  }

  // ---------- the History panel (as in 0.7: the steps of today, the current one marked, greyed steps after it) ----------
  function openSide(kind) { side = kind; document.body.classList.add('fr-with-side'); update(); }
  function closeSide() { side = null; const el = $('#sidepanel'); if (el) el.remove(); document.body.classList.remove('fr-with-side'); update(); }
  function toggleSide(kind) { if (side === kind) closeSide(); else openSide(kind); }
  function drawSide() {
    let el = $('#sidepanel');
    if (!DS.g) { if (el) el.remove(); side = null; document.body.classList.remove('fr-with-side'); return; }
    const keep = el ? el.querySelector('.sp-body').scrollTop : null;
    const fresh = h('aside', { id: 'sidepanel', class: 'fr-side', 'data-kind': 'history' });
    historyPanel(fresh);
    if (el) el.replaceWith(fresh); else document.body.append(fresh);
    const body = fresh.querySelector('.sp-body');
    if (keep != null) body.scrollTop = keep; else body.scrollTop = body.scrollHeight;
  }
  function historyPanel(el) {
    const g = DS.g, all = g.steps(), cur = g.undo.length;
    const head = h('div', { class: 'sp-head' }, h('b', {}, T('History')), h('button', { class: 'xb', title: 'Close', onclick: closeSide }, Frame.icon('x')));
    const body = h('div', { class: 'sp-body' });
    body.append(h('div', { class: 'cap' }, T('Start'), h('span', {}, T('click a step to go back to it'))));
    body.append(h('button', { class: 'hs-row' + (cur === 0 && all.length ? ' cur' : ''), onclick: () => DS.goTo(0) }, h('span', { class: 'nav-ic' }, brand()),
      h('span', { class: 't' }, h('span', {}, T('The game as you opened it')), h('small', {}, txt(DS.fileName)))));
    if (cur < all.length) body.append(h('div', { class: 'hs-warn' }, Frame.icon('warn'), h('span', {}, Tf('A new edit here deletes the {n} greyed steps.', { n: all.length - cur }))));
    body.append(h('div', { class: 'cap' }, T('Steps'), h('span', {}, T('newest at the bottom'))));
    if (!all.length) body.append(h('div', { class: 'hs-empty' }, T('No changes yet. Every change you make shows up here, and you can go back to any of them.')));
    all.forEach((s, i) => body.append(h('button', { class: 'hs-row' + (i >= cur ? ' grey' : '') + (i === cur - 1 && cur < all.length ? ' cur' : ''), title: i >= cur ? T('Greyed: not in the game you see now') : '', onclick: () => DS.goTo(i + 1) },
      placeIcon(s.tab || 'pokemon'), h('span', { class: 't' }, h('span', {}, txt(s.label))), h('small', {}, hhmm(s.at)))));
    const foot = h('div', { class: 'sp-foot' },
      h('div', {}, h('b', {}, (all.length === 1 ? T('1 change') : Tf('{n} changes', { n: all.length })) + ' · ' + (g.changed === 1 ? T('1 file changed') : Tf('{n} files changed', { n: g.changed }))), h('div', { class: 'muted', style: { fontSize: '12px' } }, T('Kept until you close the editor · Download as .nds keeps the game'))),
      h('div', { class: 'row' }, h('button', { class: 'fr-btn', disabled: !cur, onclick: () => DS.undo() }, Frame.icon('undo'), T('Step back'), h('small', {}, 'Ctrl Z')),
        h('button', { class: 'fr-btn', disabled: cur >= all.length, onclick: () => DS.redo() }, Frame.icon('redo'), T('Step forward'), h('small', {}, 'Ctrl Y'))));
    el.append(head, body, foot);
  }

  // ---------- Search (Ctrl K): Pokémon, moves, trainers and wild areas by name; Enter opens it ----------
  let sback = null;
  function search() {
    if (!DS.g) return;
    if (sback) { sback.querySelector('input').focus(); return; }
    let list = [], cur = 0;
    const inp = h('input', { type: 'search', class: 'sr-input', placeholder: T('Search Pokémon, moves, trainers, places…') });
    const box = h('div', { class: 'sr-list' }), foot = h('div', { class: 'sr-foot muted' });
    const close = () => { if (sback) { sback.remove(); sback = null; } };
    const go = e => { close(); e.go(); };
    const draw = () => {
      box.replaceChildren();
      list.forEach((e, k) => box.append(h('div', { class: 'sr-row' + (k === cur ? ' sel' : ''), onmousedown: ev => ev.preventDefault(), onclick: () => go(e) },
        h('span', { class: 'sr-ic' + (e.pic ? ' ds-pic-ic' : '') }, e.pic ? e.pic() : icon(e.tab)), h('span', { class: 'sr-title', dir: 'auto' }, txt(e.title)), h('span', { class: 'sr-sub muted', dir: 'auto' }, e.sub))));
      const q = inp.value.trim();
      if (q && !list.length) box.append(h('div', { class: 'muted', style: { padding: '14px' } }, T('Nothing found.')));
      foot.replaceChildren();
      if (q) foot.append(h('button', { onclick: () => { close(); DS.findText(q); } }, Frame.icon('search'), ' ', Tf('Search "{q}" in the game\'s text', { q })));
      foot.append(h('span', { class: 'sr-keys' }, ...[['↑↓', 'choose'], ['Enter', 'open'], ['Esc', 'close']].map(([k, w], i) => h('span', {}, txt((i ? '· ' : '') + k + ' '), T(w)))));
      const s = box.querySelector('.sel'); if (s) s.scrollIntoView({ block: 'nearest' });
    };
    inp.oninput = () => { list = DS.searchAll(inp.value); cur = 0; draw(); };
    inp.onkeydown = e => {
      if (e.key === 'ArrowDown') { cur = Math.min(list.length - 1, cur + 1); draw(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { cur = Math.max(0, cur - 1); draw(); e.preventDefault(); }
      else if (e.key === 'Enter') { if (list[cur]) go(list[cur]); else if (inp.value.trim()) { const q = inp.value.trim(); close(); DS.findText(q); } }
      else if (e.key === 'Escape') close();
    };
    sback = h('div', { class: 'modal-back sr-back', onclick: e => { if (e.target === sback) close(); } }, h('div', { class: 'sr-box' }, inp, box, foot));
    document.body.append(sback); inp.focus(); draw();
  }

  return { init, update, context, icon, txt, openSide, closeSide, toggleSide, closePop, search, AREAS, PLACE, areaOf, placeIcon, addPlace, get side() { return side; } };
})();
// js/table.js opens History through Frame.openSide (its "Show in History" button)
Frame.openSide = k => DSFrame.openSide(k);
