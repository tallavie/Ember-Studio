// The frame of the Board design (Docs: Design drafts/2026-12 redesign/spec.md): floating pills over the canvas instead of
// a header and a side bar.
//   top, start:  the gem (the whole game) · the five areas, the one you are in open with its places · Search
//   top, end:    the Game pill: Undo · History · Check (badge) · the file chip (opens the Game menu) · Play
//   bottom:      Guide · language
// The History and Check panels open on the end side, Game settings is a sheet, and with a game open Home is the Game
// board (b1). Today's screens are drawn inside the frame; App.tabs keys and App.show() are unchanged.
'use strict';

const Frame = (() => {
  const I = {
    undo: '<svg class="i" viewBox="0 0 16 16"><path d="M5.5 3.5 2.5 6.5l3 3"/><path d="M2.5 6.5h7a4 4 0 0 1 0 8H7"/></svg>',
    redo: '<svg class="i" viewBox="0 0 16 16"><path d="m10.5 3.5 3 3-3 3"/><path d="M13.5 6.5h-7a4 4 0 0 0 0 8H9"/></svg>',
    hist: '<svg class="i" viewBox="0 0 16 16"><path d="M2.5 8a5.5 5.5 0 1 0 1.7-4M2.5 3v2.5H5"/><path d="M8 5.2V8l2 1.3"/></svg>',
    shield: '<svg class="i" viewBox="0 0 16 16"><path d="M8 1.8 13 4v4c0 3-2.1 5.2-5 6.2C5.1 13.2 3 11 3 8V4z"/><path d="m5.8 8 1.6 1.6 2.9-3"/></svg>',
    dn: '<svg class="i" viewBox="0 0 16 16"><path d="m4 6 4 4 4-4"/></svg>',
    play: '<svg viewBox="0 0 10 10"><path d="M2 1v8l7-4z"/></svg>',
    help: '<svg class="i" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><path d="M6.3 6.3a1.8 1.8 0 1 1 2.5 1.7c-.5.3-.8.6-.8 1.2M8 11.4v.1"/></svg>',
    globe: '<svg class="i" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2c2 2 2 10 0 12M8 2c-2 2-2 10 0 12"/></svg>',
    search: '<svg class="i" viewBox="0 0 16 16"><circle cx="7" cy="7" r="4.2"/><path d="m10.2 10.2 3 3"/></svg>',
    x: '<svg class="i" viewBox="0 0 16 16"><path d="m4 4 8 8M12 4l-8 8"/></svg>',
    chev: '<svg class="i chev" viewBox="0 0 16 16" style="width:12px;height:12px"><path d="m6 3.5 4.5 4.5L6 12.5"/></svg>',
    warn: '<svg class="i" viewBox="0 0 16 16"><path d="M8 2.3 14.2 13H1.8z"/><path d="M8 6.5v3.2M8 11.3v.2"/></svg>',
    info: '<svg class="i" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><path d="M8 7.3v3.7M8 5v.2"/></svg>',
    gear: '<svg class="i" viewBox="0 0 16 16"><circle cx="8" cy="8" r="2.2"/><path d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6 5 5M11 11l1.4 1.4M12.4 3.6 11 5M5 11l-1.4 1.4"/></svg>',
    down: '<svg class="i" viewBox="0 0 16 16"><path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10"/></svg>',
    patch: '<svg class="i" viewBox="0 0 16 16"><path d="M4 2.5h5.5L12 5v8.5H4z"/><path d="M9.5 2.5V5H12M6 8.5h4M6 11h4"/></svg>',
    plus: '<svg class="i" viewBox="0 0 16 16"><path d="M8 3v10M3 8h10"/></svg>',
    cam: '<svg class="i" viewBox="0 0 16 16"><path d="M2.5 5.5h2.2l1.1-1.8h4.4l1.1 1.8h2.2v7h-11z"/><circle cx="8" cy="9" r="2.2"/></svg>',
    folder: '<svg class="i" viewBox="0 0 16 16"><path d="M2 4.5h4.2l1.3 1.5H14v6.5H2z"/></svg>',
    save: '<svg class="i" viewBox="0 0 16 16"><path d="M3 2.5h8.2L13.5 4.8v8.7h-11V2.5z"/><path d="M5 2.5v3.5h5V2.5M5 13.5V9.5h6v4"/></svg>',
    hammer: '<svg class="i" viewBox="0 0 16 16"><path d="M8.5 4 10 2.5l3.5 3.5L12 7.5zM9.2 6.8 3 13"/></svg>',
    ok: '<svg class="i" viewBox="0 0 16 16"><path d="m3.5 8.5 3 3 6-7"/></svg>',
    cart: '<svg class="i" viewBox="0 0 16 16"><path d="M3 3h9.5l-1 6.5H4.5zM4.5 9.5 3.5 12.5h9"/><circle cx="5" cy="14" r=".6"/><circle cx="11" cy="14" r=".6"/></svg>',
    table: '<svg class="i" viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M2 6.5h12M2 9.8h12M6.5 3v10"/></svg>',
    card: '<svg class="i" viewBox="0 0 16 16"><rect x="2.5" y="2.5" width="11" height="11" rx="2"/><path d="M5 6h3M5 9h6M5 11h4"/></svg>',
    board: '<svg class="i" viewBox="0 0 16 16"><rect x="5.5" y="5" width="5" height="6" rx="1.2"/><rect x="1.5" y="1.8" width="3" height="3" rx=".8"/><rect x="11.5" y="11.2" width="3" height="3" rx=".8"/><path d="M4.5 4.3 5.6 5.4M10.4 10.6l1.1 1.1"/></svg>',
    tick: '<svg viewBox="0 0 12 12"><path d="m2.5 6.3 2.3 2.3 4.7-5"/></svg>',
    open: '<svg class="i" viewBox="0 0 16 16"><path d="M4 2.5h5.5L12 5v8.5H4z"/><path d="M9.5 2.5V5H12"/></svg>',
  };
  const icon = k => { const t = document.createElement('template'); t.innerHTML = I[k]; return t.content.firstChild; };
  const txt = s => document.createTextNode(s == null ? '' : String(s));   // game text and numbers: never looked up in the dictionary

  // ---------- the five areas and their places (spec section 3) ----------
  const AREAS = [
    { id: 'world', pic: 'maps', name: 'World', sub: 'Where the game happens', places: ['maps'] },
    { id: 'story', pic: 'story', name: 'Story', sub: 'What happens, in order', places: ['story', 'text'] },
    { id: 'cast', pic: 'pokemon', name: 'Cast', sub: 'Who is in it', places: ['pokemon', 'trainers'] },
    { id: 'things', pic: 'items', name: 'Things', sub: 'What you find and use', places: ['items', 'moves'] },
    { id: 'look', pic: 'graphics', name: 'Look & Sound', sub: 'How it looks and sounds', places: ['graphics', 'music'] },
  ];
  // screens that left the navigation: reached from the Game pill, shown with their name and a way back
  const OUTSIDE = { hebrew: 'Game fonts', doctor: 'Game check', hackreport: 'About this game', start: 'Open a game' };
  const areaOf = tab => AREAS.find(a => a.places.includes(tab)) || null;
  const lastPlace = {};
  const placeName = k => T(App.tabs[k][0].replace(/^\p{Extended_Pictographic}\S* /u, ''));
  const brandMark = () => App.navArtCache && App.navArtCache.brand ? App.navIcon('brand') : h('img', { src: 'ember/icon.png', alt: '' });
  function bigIcon(k) {
    const cv = App.navArtCache && App.navArtCache[k];
    if (!cv) return h('span', { class: 'fr-emoji' }, App.navIcons[k] || '•');
    const c = h('canvas', { width: 48, height: 48, class: 'pixel' }), x = c.getContext('2d');
    x.imageSmoothingEnabled = false; x.drawImage(cv, 0, 0, 48, 48); return c;
  }
  const fileName = p => String(p || '').split(/[\\/]/).pop();
  const locale = () => I18N.lang === 'he' ? 'he-IL' : 'en-GB';
  const hhmm = t => new Date(t).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  const playWord = () => I18N.lang === 'en' ? 'Play' : T('Play the game');      // 'Play' alone is a song's play button in Hebrew

  let side = null;            // 'history' | 'check' | null
  let pop = null;             // the open menu
  const S = { autoCheck: true };

  // ---------- building the frame once ----------
  function init() {
    const f = $('#frame');
    f.append(
      h('nav', { id: 'nav', class: 'fr-pill tl' }),
      h('div', { id: 'gamepill', class: 'fr-pill tr', hidden: true },
        h('button', { id: 'btnUndo', class: 'ic', disabled: true, onclick: () => History.back() }, icon('undo')),
        h('button', { id: 'btnHist', onclick: () => toggleSide('history') }, icon('hist'), h('span', { class: 'lbl' }, T('History')), h('small', { id: 'histinfo' })),
        h('button', { id: 'btnCheck', onclick: () => toggleSide('check') }, icon('shield'), h('span', { class: 'lbl' }, T('Check')), h('em', { id: 'checkBadge', hidden: true })),
        h('span', { class: 'dv' }),
        h('button', { id: 'btnFile', class: 'file', onclick: () => menu() }, h('i', { id: 'fileDot' }), h('b', { id: 'romname' }), h('span', { id: 'gamename', class: 'gn' }), icon('dn')),
        h('button', { id: 'btnPlay', class: 'play needrom', disabled: true, onclick: () => App.play() }, icon('play'), h('span', { id: 'playLabel' }, playWord()))),
      h('div', { id: 'caption', class: 'fr-caption', hidden: true }, T('Every edit is in the game at once · History keeps every step')),
      h('div', { id: 'ctxpill', class: 'fr-pill ctx', hidden: true }),
      h('div', { id: 'backbar', class: 'fr-back', hidden: true }),
      h('div', { id: 'guidepill', class: 'fr-pill bl' },
        h('button', { id: 'btnHelp', title: 'Open the user guide (PDF)' }, icon('help'), h('span', {}, T('Guide'))),
        h('button', { id: 'btnLang', title: 'Interface language' }, icon('globe'), h('span', {}, I18N.lang === 'he' ? 'English' : 'עברית'))),
      // kept for the screens that still write to them (project.js, filelink.js)
      h('span', { id: 'dirty', hidden: true }), h('span', { id: 'watching', hidden: true }), h('span', { id: 'projname', hidden: true }), h('span', { id: 'brandIcKeep', hidden: true }));
    const cp = $('#ctxpill');
    cp.addEventListener('scroll', ctxEdges, { passive: true });
    cp.addEventListener('wheel', e => {
      if (cp.scrollWidth <= cp.clientWidth + 1 || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      e.preventDefault(); cp.scrollLeft += (document.documentElement.dir === 'rtl' ? -1 : 1) * e.deltaY;
    }, { passive: false });
    new ResizeObserver(ctxEdges).observe(cp);
    window.addEventListener('resize', () => { fit(); if (App.tab === 'home' && App.rom) wires(); });
    window.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (pop) { closePop(); e.preventDefault(); }
      else if (side && !document.querySelector('.modal-back')) { closeSide(); }
    });
    document.addEventListener('mousedown', e => { if (pop && !pop.contains(e.target) && !e.target.closest('#btnFile')) closePop(); }, true);
    update(true);
  }

  // ---------- the context pill: the view switch, filters and count of the place you are in (spec 2, 5.2) ----------
  // context(null) hides it (App.show does that before every screen); a screen that has something to say calls
  // context([...nodes]) while it draws
  function context(nodes) {
    const p = $('#ctxpill'); if (!p) return;
    const on = !!(nodes && nodes.length && App.rom);
    p.hidden = !on; document.body.classList.toggle('fr-ctx', on);
    if (on) p.replaceChildren(...nodes.filter(x => x != null && x !== false)); else p.replaceChildren();
    if (on) requestAnimationFrame(ctxEdges);
  }
  // a pill wider than its room (a side panel open at 1100) scrolls sideways: the wheel scrolls it too, and a cut edge
  // fades out, so it is clear there is more
  function ctxEdges() {
    const p = $('#ctxpill'); if (!p || p.hidden) return;
    const x = Math.abs(p.scrollLeft), more = p.scrollWidth - p.clientWidth;
    p.classList.toggle('m-start', more > 1 && x > 1); p.classList.toggle('m-end', more > 1 && x < more - 1);
  }

  // ---------- keeping it in step with the editor ----------
  function noteTab(tab) { const a = areaOf(tab); if (a) lastPlace[a.id] = tab; }
  // a place opened from the areas pill or the Game board starts at its top, all of its things (the zoom ladder's
  // second stop); links, Search and chips open one thing with select() + App.show and are not changed by this
  function enter(k) {
    const top = { pokemon: () => typeof PokemonTab !== 'undefined' && PokemonTab.top && PokemonTab.top(),
      trainers: () => typeof TrainersTab !== 'undefined' && TrainersTab.top && TrainersTab.top(),
      items: () => typeof ItemsTab !== 'undefined' && ItemsTab.top && ItemsTab.top() }[k];
    if (top) top();
    App.show(k);
  }
  // update(): on the next frame (an edit can write thousands of bytes, each telling the editor); update(true): now
  let pending = 0;
  function update(now) {
    if (now !== true) { if (!pending) pending = requestAnimationFrame(() => { pending = 0; update(true); }); return; }
    if (pending) { cancelAnimationFrame(pending); pending = 0; }
    if (!$('#nav')) return;
    areas(); gamePill(); backBar();
    $('#caption').hidden = !(App.rom && App.tab === 'home');
    if (side) drawSide();
    fit();
  }
  function areas() {
    const nav = $('#nav'), tab = App.tab, rom = !!App.rom;
    nav.innerHTML = '';
    nav.append(h('button', { class: 'ar home' + (tab === 'home' ? ' on' : ''), 'data-tab': 'home', title: rom ? 'The whole game' : 'Ember Studio', onclick: () => App.show('home') },
      h('span', { id: 'brandIc', class: 'brand-ic' }, brandMark())));
    if (!rom) { nav.append(h('span', { class: 'fr-brand' }, 'Ember Studio')); return; }
    nav.append(h('span', { class: 'dv', style: { margin: '0 3px' } }));
    const cur = areaOf(tab);
    for (const a of AREAS) {
      if (a === cur) {
        nav.append(h('div', { class: 'cur', 'data-area': a.id }, h('b', {}, T(a.name)),
          ...a.places.map(k => h('button', { class: 'pl' + (k === tab ? ' on' : ''), 'data-tab': k, onclick: () => enter(k) },
            h('span', { class: 'nav-ic' }, App.navIcon(k)), h('span', { class: 'lbl' }, placeName(k))))));
      } else {
        const k = lastPlace[a.id] || a.places[0];
        nav.append(h('button', { class: 'ar', 'data-area': a.id, 'data-tab': k, title: T(a.name), onclick: () => enter(lastPlace[a.id] || a.places[0]) },
          h('span', { class: 'nav-ic' }, App.navIcon(a.pic)), h('span', { class: 'lbl' }, T(a.name))));
      }
    }
    if (OUTSIDE[tab]) nav.append(h('div', { class: 'cur out' }, h('b', {}, T(OUTSIDE[tab])),
      h('button', { class: 'ic', title: 'Back to the game board', onclick: () => App.show('home') }, icon('x'))));
    nav.append(h('span', { class: 'dv' }),
      h('button', { id: 'btnSearch', class: 'srch', title: 'Search everything (Ctrl+K)', onclick: () => Search.open() }, icon('search'), h('span', { class: 'lbl' }, T('Search')), h('kbd', {}, 'Ctrl K')));
  }
  function gamePill() {
    const gp = $('#gamepill'), rom = App.rom, P = typeof Project !== 'undefined' && Project.cur;
    gp.hidden = !rom;
    if (!rom) return;
    const i = History.info(), last = i.cur ? History.list()[i.cur - 1] : null;
    const undo = $('#btnUndo'); undo.disabled = !i.canBack;
    undo.title = last ? Tf('Undo: {what} (Ctrl+Z)', { what: History.labelText(last.label) }) : T('Nothing to undo');
    $('#btnHist').classList.toggle('on', side === 'history');
    $('#btnCheck').classList.toggle('on', side === 'check');
    $('#histinfo').textContent = i.cur < i.steps ? i.cur + '/' + i.steps : '';
    $('#romname').textContent = P ? (P.pj.name || fileName(P.dir)) : rom.name;
    $('#gamename').textContent = App.game.name + (rom.readOnly ? ' · ' + T('view only') : '');
    const dirty = !!(P && rom.dirty);
    $('#fileDot').className = dirty ? 'dirty' : '';
    $('#btnFile').title = dirty ? T('● not saved in the project yet') : T('The game: History, downloads, settings');
    $('#playLabel').textContent = P ? T('Build & play') : playWord();
    $('#btnPlay').title = P ? T('Build the game and play it in mGBA') : T('Play the game as it is now, inside the editor');
    badge();
  }
  function backBar() {
    const bar = $('#backbar'), i = History.info(), on = !!App.rom && i.on && i.cur < i.steps;
    document.body.classList.toggle('fr-stepped', on);
    bar.hidden = !on; if (!on) return;
    const list = History.list(), at = i.cur ? list[i.cur - 1].at : null;
    bar.replaceChildren(icon('hist'),
      h('span', {}, at ? Tf('You are looking at the game as it was at {time} · step {n} of {all}', { time: hhmm(at), n: i.cur, all: i.steps })
        : Tf('You are looking at the game as you opened it · step 0 of {all}', { all: i.steps })),
      h('button', { onclick: () => History.goTo(i.steps) }, T('Back to now')));
  }
  // the pills must not run into each other: drop words, step by step, until they fit
  function fit() {
    const nav = $('#nav'), gp = $('#gamepill'); if (!nav) return;
    const all = ['fit1', 'fit2', 'fit3', 'fit4'];
    nav.classList.remove(...all); gp.classList.remove(...all);
    const clash = () => {
      if (gp.hidden) return false;
      const a = nav.getBoundingClientRect(), b = gp.getBoundingClientRect();
      return Math.min(a.right, b.right) + 12 > Math.max(a.left, b.left);
    };
    for (const [el, c] of [[gp, 'fit1'], [nav, 'fit2'], [gp, 'fit3'], [nav, 'fit4'], [nav, 'fit3']]) { if (!clash()) break; el.classList.add(c); }
  }

  // ---------- the Game menu (the file chip) ----------
  function closePop() { if (pop) { pop.remove(); pop = null; } }
  function menu() {
    if (pop) { closePop(); return; }
    if (!App.rom) return;
    const P = typeof Project !== 'undefined' && Project.cur, i = History.info(), rom = App.rom;
    const mi = (ic, title, sub, onclick, extra) => h('button', { class: 'mi', onclick: () => { closePop(); onclick(); } }, icon(ic),
      h('span', { class: 't' }, h('span', {}, T(title)), sub ? h('small', {}, sub) : null), extra || null);
    const where = i.where === 'file' ? Tf('Your changes live in {file}', { file: fileName(i.path) }) : i.where === 'project' ? T('Your changes live in the project')
      : i.where === 'browser' ? T('Your changes live in this browser') : T('Changes are not kept (test mode)');
    const dirty = !!(P && rom.dirty);
    pop = h('div', { class: 'fr-pop', role: 'menu' },
      h('div', { class: 'gm-head' }, brandMark(), h('div', {},
        h('b', {}, txt(P ? (P.pj.name || fileName(P.dir)) : rom.name)),
        h('span', {}, txt(App.game.name), ' · ', T(P ? 'a project' : 'stays as it was')),
        h('span', { class: 'live' + (dirty ? ' dirty' : '') }, h('i'), dirty ? T('● not saved in the project yet').replace(/^●\s*/, '') : where),
        FileLink.name && FileLink.name() ? h('span', {}, Tf('Watching {file} for changes', { file: FileLink.name() })) : null)),
      h('div', { class: 'sep' }),
      mi('hist', 'History', null, () => openSide('history'), h('small', {}, Tf('{n} steps', { n: i.steps }) + (i.snaps ? ' · ' + Tf('{n} snapshots', { n: i.snaps }) : ''))),
      h('div', { class: 'cap' }, T('Take the game out of the editor')),
      mi('down', 'Download as .gba', P ? T('A new .gba file with all your changes') : Tf('a new file with all your changes; {file} is never changed', { file: rom.name }), () => App.download()),
      mi('patch', 'Download as IPS', T('a small patch file: share this instead of the ROM'), () => App.downloadIPS()),
      P ? [h('div', { class: 'cap' }, T('Project')),
        mi('save', 'Save project', dirty ? T('● not saved in the project yet') : T('everything is saved'), () => Project.save(), h('small', {}, 'Ctrl S')),
        mi('hammer', 'Build', T('Makes out/game.gba in the project folder'), () => Project.build(false))] : null,
      h('div', { class: 'sep' }),
      mi('gear', 'Game settings…', T('Game language, fonts, the editor'), () => settings()),
      mi('info', 'About this game', T('what kind of ROM it is, its tables and what changed'), () => App.show('hackreport')),
      h('div', { class: 'sep' }),
      mi('open', 'Open another game…', null, () => App.show('start')));
    document.body.append(pop);
  }

  // ---------- Game settings (a sheet) ----------
  function settings() {
    if (!App.rom) return;
    const g = App.game;
    let back;
    const close = () => back && back.remove();
    const st = (() => { try { return Font.rtlStatus(); } catch (e) { return 'unsupported'; } })();
    const he = st === 'on';
    const seg = (opts, cur, pick) => h('div', { class: 'fr-seg' }, ...opts.map(([k, l]) => h('button', { class: k === cur ? 'on' : '', onclick: () => pick(k) }, l)));
    const hebBox = !g.rtl || st === 'unsupported'
      ? h('div', { class: 'box' }, T('Hebrew works with FireRed (US) v1.1 and Emerald (US). This ROM is') + ' ', txt(g.name), '.')
      : he ? h('div', { class: 'box' }, h('b', {}, T('Hebrew is in this game.')), ' ', T('Its fonts have Hebrew letters, text runs right to left, and the naming screen has a Hebrew keyboard. To take it out, step back in History.'))
        : h('div', { class: 'box' }, h('b', {}, st === 'outdated' ? T('An older Hebrew patch is in this game.') : T('Hebrew is not in this game yet.')), ' ',
          Tf('Turning it on adds Hebrew letters to the game\'s {n} fonts, makes text run right to left, and gives the naming screen a Hebrew keyboard. English letters are kept.', { n: (g.fonts || []).length }),
          h('div', { class: 'row' }, h('button', { class: 'primary', onclick: async () => { close(); await App.turnOnHebrew(); } }, st === 'outdated' ? T('Update Hebrew') : T('Turn on Hebrew')),
            h('span', { class: 'muted' }, T('one step in History · undo any time')), h('span', { style: { flex: 1 } }),
            h('button', { class: 'fr-btn', onclick: () => { close(); App.show('hebrew'); } }, T('Show the steps'), icon('chev'))));
    const sheet = h('div', { class: 'fr-sheet', role: 'dialog' },
      h('header', {}, h('h2', {}, T('Settings')), h('button', { class: 'fr-btn', title: 'Close', onclick: close }, icon('x'))),
      h('div', { class: 'cap' }, T('This game'), ' · ', txt(App.rom.name)),
      h('div', { class: 'srow' }, h('span', { class: 't' }, h('b', {}, T('Game language'))),
        seg([['en', 'English'], ['he', 'עברית · Hebrew']], he ? 'he' : 'en', k => { if (k === 'he' && !he && g.rtl) { close(); App.turnOnHebrew(); } })),
      hebBox,
      h('div', { class: 'srow' }, h('span', { class: 't' }, h('b', {}, T('Game fonts')), h('small', {}, T('Draw or fix a letter, Hebrew letters, the naming-screen keyboard'))),
        h('button', { class: 'fr-btn', onclick: () => { close(); App.show('hebrew'); } }, Tf('{n} fonts', { n: (g.fonts || []).length }), icon('chev'))),
      h('div', { class: 'cap' }, T('The editor')),
      h('div', { class: 'srow' }, h('span', { class: 't' }, h('b', {}, T('Editor language'))),
        seg([['en', 'English'], ['he', 'עברית']], I18N.lang === 'he' ? 'he' : 'en', async k => {
          if (k === I18N.lang) return;
          if (App.rom && Project.cur && App.rom.dirty && !(await ask(T('Switching the language reloads the editor. Your work is autosaved in the browser — continue?')))) return;
          await History.save(); I18N.set(k); location.reload();
        })));
    back = h('div', { class: 'modal-back', onclick: e => { if (e.target === back) close(); } }, sheet);
    document.body.append(back);
  }

  // ---------- the side panels: History and Check ----------
  // their width: the start edge drags (280 to 640 px, and a screen keeps at least 560 px), double-click gives 356 back; kept in this browser
  const SIDE_KEY = 'ember-side-w', SIDE_W = 356;
  let sideW = SIDE_W;
  function setSideW(w, keep) {
    sideW = Math.round(Math.max(280, Math.min(w, 640, Math.max(280, innerWidth - 560))));
    document.documentElement.style.setProperty('--side-w', sideW + 'px');
    if (keep) try { if (sideW === SIDE_W) localStorage.removeItem(SIDE_KEY); else localStorage.setItem(SIDE_KEY, String(sideW)); } catch (e) { /* private mode */ }
  }
  let sideWant = SIDE_W;                                    // what the person chose; a narrow window only lends less
  try { sideWant = +localStorage.getItem(SIDE_KEY) || SIDE_W; } catch (e) { /* private mode */ }
  setSideW(sideWant);
  window.addEventListener('resize', () => setSideW(sideWant));
  function sideGrip() {
    const g = h('div', { class: 'sp-grip', title: T('Drag to make it wider or narrower · double-click: the usual width') });
    g.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault(); try { g.setPointerCapture(e.pointerId); } catch (x) { /* a pointer the browser no longer tracks */ }
      document.body.classList.add('fr-side-drag');
      const rtl = getComputedStyle(document.body).direction === 'rtl', x0 = e.clientX, w0 = sideW;   // the edge follows the pointer from where it was grabbed
      const move = ev => setSideW(w0 + (rtl ? ev.clientX - x0 : x0 - ev.clientX));
      const up = () => { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up);
        document.body.classList.remove('fr-side-drag'); sideWant = sideW; setSideW(sideW, true); };
      g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
    });
    g.addEventListener('dblclick', () => { sideWant = SIDE_W; setSideW(SIDE_W, true); });
    return g;
  }
  function openSide(kind) { side = kind; document.body.classList.add('fr-with-side'); if (kind === 'check' && (CK.stale || !CK.res)) runCheck(); update(true); }
  function closeSide() { side = null; const el = $('#sidepanel'); if (el) el.remove(); document.body.classList.remove('fr-with-side'); update(true); }
  function toggleSide(kind) { if (side === kind) closeSide(); else openSide(kind); }
  function drawSide() {
    let el = $('#sidepanel');
    if (!App.rom) { if (el) el.remove(); side = null; document.body.classList.remove('fr-with-side'); return; }
    const keep = el && el.dataset.kind === side ? el.querySelector('.sp-body').scrollTop : null;
    const opened = el ? [...el.querySelectorAll('details[data-k][open]')].map(d => d.dataset.k) : null;
    const fresh = h('aside', { id: 'sidepanel', class: 'fr-side', 'data-kind': side });
    if (side === 'history') historyPanel(fresh, opened); else checkPanel(fresh);
    fresh.append(sideGrip());
    if (el) el.replaceWith(fresh); else document.body.append(fresh);
    if (keep != null) fresh.querySelector('.sp-body').scrollTop = keep;
    else if (side === 'history') { const c = fresh.querySelector('.hs-row.cur'); if (c) c.scrollIntoView({ block: 'nearest' }); else { const b = fresh.querySelector('.sp-body'); b.scrollTop = b.scrollHeight; } }
  }

  // History (b9): snapshots on top, the steps by day, newest at the bottom. Everything, only this place, or only one thing
  // ("History of this Pokémon": the steps whose name starts with 'Pokémon · CHARIZARD')
  let onlyHere = false, thing = null;
  function historyOf(prefix, name) { thing = { tab: App.tab, prefix, name }; onlyHere = 'thing'; openSide('history'); }
  function historyPanel(el, opened) {
    const i = History.info(), all = History.list(), snaps = History.snaps(), tab = App.tab;
    const canOnly = !!areaOf(tab) || !!OUTSIDE[tab], th = thing && thing.tab === tab ? thing : null;
    const mode = onlyHere === 'thing' && th ? 'thing' : onlyHere && canOnly ? 'here' : 'all', only = mode !== 'all';
    const mine = s => { const l = String(s.label || ''); return l === th.prefix || l.startsWith(th.prefix + ':'); };
    const steps = mode === 'thing' ? all.filter(s => s.tab === tab && mine(s)) : mode === 'here' ? all.filter(s => s.tab === tab) : all;
    const head = h('div', { class: 'sp-head' }, h('b', {}, T('History')),
      canOnly ? h('div', { class: 'fr-seg' }, h('button', { class: only ? '' : 'on', onclick: () => { onlyHere = false; drawSide(); } }, T('Everything')),
        h('button', { class: mode === 'here' ? 'on' : '', onclick: () => { onlyHere = true; drawSide(); } }, h('span', { class: 'nav-ic' }, App.navIcon(tab)), Tf('Only {what}', { what: placeName(tab) })),
        th ? h('button', { class: mode === 'thing' ? 'on' : '', 'data-thing': '1', onclick: () => { onlyHere = 'thing'; drawSide(); } }, Tf('Only {what}', { what: th.name })) : null) : null,
      h('button', { class: 'xb', title: 'Close', onclick: closeSide }, icon('x')));
    const body = h('div', { class: 'sp-body' });
    // snapshots
    body.append(h('div', { class: 'cap' }, T('Snapshots'), h('span', {}, T('click one to go back to it'))));
    body.append(h('button', { class: 'hs-row' + (i.cur === 0 && i.steps ? ' cur' : ''), onclick: () => History.goTo(0) }, h('span', { class: 'nav-ic' }, brandMark()),
      h('span', { class: 't' }, h('span', {}, T('The game as you opened it')), h('small', {}, T('the original ROM')))));
    for (const s of snaps) body.append(h('div', { class: 'hs-row', role: 'button', tabindex: 0, onclick: e => { if (!e.target.closest('.del')) History.restoreSnapshot(s.id); } },
      h('span', { class: 'nav-ic' }, icon('cam')), h('span', { class: 't' }, h('span', {}, txt(s.name)), h('small', {}, new Date(s.at).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))),
      h('button', { class: 'xb del', title: 'Delete this snapshot', onclick: async () => { if (await ask(Tf('Delete the snapshot "{name}"? The steps stay in History.', { name: s.name }), { danger: true })) History.deleteSnapshot(s.id); } }, icon('x'))));
    const newRow = h('div', { class: 'hs-new' });
    const newBtn = h('button', { class: 'fr-btn', onclick: () => {
      const inp = h('input', { type: 'text', placeholder: 'A name for this moment', value: '' });
      const ok = () => { const n = inp.value.trim(); History.snapshot(n || null); };
      inp.onkeydown = e => { if (e.key === 'Enter') ok(); else if (e.key === 'Escape') drawSide(); };
      newRow.replaceChildren(inp, h('button', { class: 'fr-btn', onclick: ok }, T('Keep')));
      inp.focus();
    } }, icon('plus'), T('New snapshot'), h('small', {}, T('names this moment')));
    newRow.append(newBtn); body.append(newRow);
    if (i.cur < i.steps) body.append(h('div', { class: 'hs-warn' }, icon('warn'),
      h('span', {}, Tf('A new edit here deletes the {n} greyed steps. To keep them, go back to now and make a snapshot first.', { n: i.steps - i.cur }))));
    // steps by day
    body.append(h('div', { class: 'cap' }, T('Steps'), h('span', {}, T('newest at the bottom'))));
    if (!steps.length) body.append(h('div', { class: 'hs-empty' }, only ? T('Nothing changed here yet.') : T('No changes yet. Every change you make shows up here, and you can go back to any of them.')));
    const days = new Map();
    for (const s of steps) { const d = new Date(s.at), k = d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); if (!days.has(k)) days.set(k, []); days.get(k).push(s); }
    const today = new Date(), tk = today.getFullYear() + '-' + today.getMonth() + '-' + today.getDate();
    const keys = [...days.keys()];
    keys.forEach((k, n) => {
      const list = days.get(k), d = new Date(list[0].at);
      const label = d.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
      const hasCur = list.some(s => s.i === i.cur - 1);
      const open = opened ? opened.includes(k) || hasCur : (k === tk || n === keys.length - 1 || hasCur);
      const det = h('details', { class: 'hs-day', 'data-k': k, open },
        h('summary', {}, h('b', {}, k === tk ? T('Today') + ' · ' + label : label), h('small', {}, Tf('{n} steps', { n: list.length }))));
      const fill = () => { if (det.dataset.filled) return; det.dataset.filled = 1;
        for (const s of list) det.append(h('button', { class: 'hs-row' + (s.i >= i.cur ? ' grey' : '') + (s.i === i.cur - 1 && i.cur < i.steps ? ' cur' : ''), title: s.i >= i.cur ? T('Greyed: not in the game you see now') : '',
          onclick: () => History.goTo(s.i + 1) }, h('span', { class: 'nav-ic' }, App.navIcon(s.tab || 'home')), h('span', { class: 't' }, h('span', {}, txt(History.labelText(s.label)))), h('small', {}, hhmm(s.at))));
      };
      if (open) fill(); det.addEventListener('toggle', () => { if (det.open) fill(); });
      body.append(det);
    });
    const kb = Math.round(all.reduce((a, s) => a + s.bytes, 0) / 1024);
    const where = i.where === 'file' ? Tf('Kept in {file} next to the ROM', { file: fileName(i.path) }) : i.where === 'project' ? T('Kept in the project (history.json)')
      : i.where === 'browser' ? T('Kept in this browser') : T('Not kept (test mode)');
    const foot = h('div', { class: 'sp-foot' },
      h('div', {}, h('b', {}, Tf('{n} changes', { n: i.steps }) + ' · ' + Tf('{n} snapshots', { n: i.snaps }) + (kb ? ' · ' + kb + ' KB' : '')), h('div', { class: 'muted', style: { fontSize: '12px' } }, where)),
      h('div', { class: 'row' }, h('button', { class: 'fr-btn', disabled: !i.canBack, onclick: () => History.back() }, icon('undo'), T('Step back'), h('small', {}, 'Ctrl Z')),
        h('button', { class: 'fr-btn', disabled: !i.canForward, onclick: () => History.forward() }, icon('redo'), T('Step forward'), h('small', {}, 'Ctrl Y'))));
    el.append(head, body, foot);
  }

  // Check (b1b): warnings only in the badge; notes fold away; "Show" goes to the place
  const CK = { res: null, stale: true, ver: -1, timer: 0, ms: 0 };
  function runCheck() {
    if (!App.rom || !App.game || App.game.access === 'view' || !App.game.mapGroups) { CK.res = null; return null; }
    const t0 = performance.now();
    try { CK.res = Doctor.run(); } catch (e) { console.warn('check', e); CK.res = []; }
    CK.ms = Math.round(performance.now() - t0); CK.ver = App.romVersion; CK.stale = false;
    badge(); return CK.res;
  }
  function scheduleCheck() {
    clearTimeout(CK.timer); CK.res = null; CK.stale = true; badge();
    if (!S.autoCheck) return;
    CK.timer = setTimeout(() => { const go = () => { if (App.rom) { runCheck(); if (side === 'check') drawSide(); } }; if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 4000 }); else go(); }, 2500);
  }
  // after an edit the badge dims; once you stop for a few seconds the check runs again (it takes ~50 ms on FireRed)
  function recheckSoon() {
    if (!S.autoCheck || CK.again) return;
    CK.again = setTimeout(() => {
      CK.again = 0;
      const go = () => { if (App.rom && CK.res && CK.ver !== App.romVersion) { if (Date.now() - (App.lastEdit || 0) < 3000) return recheckSoon(); runCheck(); if (side === 'check') drawSide(); } };
      if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 4000 }); else go();
    }, 4000);
  }
  function badge() {
    const b = $('#checkBadge'); if (!b) return;
    if (CK.res && CK.ver !== App.romVersion) { CK.stale = true; recheckSoon(); }
    const n = CK.res ? CK.res.filter(x => x.sev === 'err' || x.sev === 'warn').length : 0, errs = CK.res ? CK.res.filter(x => x.sev === 'err').length : 0;
    b.hidden = !CK.res || !n; b.textContent = n;
    b.className = errs ? 'err' : CK.stale ? 'stale' : '';
    $('#btnCheck').title = !CK.res ? T('Check the game for problems') : CK.stale ? T('The game changed since the last check: open to check again') : n ? Tf('{n} things worth a look', { n }) : T('Nothing worth a look');
  }
  function checkPanel(el) {
    const res = CK.res || [], warn = res.filter(x => x.sev === 'err' || x.sev === 'warn'), notes = res.filter(x => x.sev === 'info' || x.sev === 'ok'), errs = res.filter(x => x.sev === 'err').length;
    const again = () => { el.querySelector('.sp-body').replaceChildren(h('p', { class: 'muted', style: { padding: '10px' } }, T('Checking the whole game…'))); setTimeout(() => { runCheck(); drawSide(); }, 30); };
    const head = h('div', { class: 'sp-head' }, h('b', {}, !CK.res ? T('Check') : warn.length ? Tf('{n} things worth a look', { n: warn.length }) : T('Nothing worth a look')),
      h('button', { class: 'fr-btn', onclick: again }, T('Check again')), h('button', { class: 'xb', title: 'Close', onclick: closeSide }, icon('x')));
    const body = h('div', { class: 'sp-body' });
    if (!CK.res) body.append(h('p', { class: 'muted', style: { padding: '10px' } }, App.game.access === 'view' ? T('A view-only ROM is not checked.') : T('Checking the whole game…')));
    else {
      body.append(h('div', { class: 'ck-sub' }, errs ? Tf('{n} of them can stop the game.', { n: errs }) : T('Nothing here stops the game from running.')));
      const row = x => h('div', { class: 'ck-row ' + x.sev }, icon(x.sev === 'err' || x.sev === 'warn' ? 'warn' : x.sev === 'ok' ? 'ok' : 'info'), h('span', { dir: 'auto' }, txt(x.msg)),
        x.go ? h('button', { onclick: () => { MapsTab.api.open(x.go.g, x.go.n, { kind: x.go.kind, i: x.go.i }); App.show('maps'); } }, T('Show'), icon('chev'))
          : x.at ? h('button', { onclick: () => Doctor.showAt(x.at) }, T('Show'), icon('chev')) : null);
      const cats = [...new Set(warn.map(x => x.cat))];
      for (const c of cats) { body.append(h('div', { class: 'cap' }, T(c))); for (const x of warn.filter(y => y.cat === c)) body.append(row(x)); }
      if (notes.length) body.append(h('details', { class: 'ck-fold' }, h('summary', {}, Tf('Also noted ({n})', { n: notes.length })), ...notes.map(row)));
    }
    const pathBox = h('div');
    const foot = h('div', { class: 'sp-foot' },
      h('div', { class: 'row' }, h('span', { style: { flex: 1 } }, h('b', {}, T('Can the game be finished?')), h('div', { class: 'muted', style: { fontSize: '12px' } }, T('Walks the world like a player, HM by HM.'))),
        h('button', { class: 'fr-btn', onclick: () => { pathBox.replaceChildren(PathCheck.panel()); body.append(pathBox); pathBox.scrollIntoView({ block: 'start' }); } }, T('Check the path'))),
      h('button', { class: 'fr-btn', style: { alignSelf: 'flex-start' }, onclick: () => App.show('doctor') }, T('Open the full check'), icon('chev')));
    el.append(head, body, foot);
  }

  // ---------- Home with a game open: the Game board (b1) ----------
  function counts() {
    const g = App.game, c = {};
    try { c.maps = g.mapGroups.reduce((a, m) => a + m.length, 0); } catch (e) { /* no maps */ }
    try { const L = App.getLists(); c.mons = (L.species || []).filter((s, i) => i && s && !/^\?+$/.test(s)).length; c.items = (L.items || []).filter((s, i) => i && s && !/^\?+$/.test(s)).length; c.moves = Math.max(0, (L.moves || []).filter(Boolean).length - 1); } catch (e) { /* no lists */ }
    try { const s = Project.peekData('story'); c.chapters = s && s.chapters ? s.chapters.length : 0; } catch (e) { c.chapters = 0; }
    return c;
  }
  function board(root) {
    root.innerHTML = '';
    const c = counts();
    const DESC = {
      maps: () => c.maps ? Tf('{n} maps: the outdoor ones and the rooms inside them', { n: c.maps }) : T('The maps and the rooms inside them'),
      story: () => c.chapters ? Tf('{n} chapters, in order', { n: c.chapters }) : T('Plan what happens, step by step'),
      text: () => T('Every line the game says, in two languages'),
      pokemon: () => c.mons ? Tf('{n} Pokémon in evolution families', { n: c.mons }) : T('Every Pokémon'),
      trainers: () => T('Who you battle, their teams, where they stand'),
      items: () => c.items ? Tf('{n} items, and the shops that sell them', { n: c.items }) : T('Every item, and the shops that sell them'),
      moves: () => c.moves ? Tf('{n} moves: who learns them, by level, TM or tutor', { n: c.moves }) : T('What Pokémon learn, by level, TM or tutor'),
      graphics: () => T('Sprites, icons, the title screen: one pixel editor'),
      music: () => T('Songs, and the maps where they play'),
    };
    const card = a => h('section', { class: 'gb-area', 'data-area': a.id },
      h('header', {}, h('div', {}, h('h2', {}, T(a.name)), h('p', {}, T(a.sub))), h('small', {}, a.places.length === 1 ? T('1 place') : Tf('{n} places', { n: a.places.length }))),
      ...a.places.map(k => h('button', { class: 'gb-place', 'data-tab': k, onclick: () => enter(k) }, bigIcon(k), h('span', {}, h('b', {}, placeName(k)), h('small', {}, DESC[k]())), icon('chev'))),
      a.id === 'world' && !App.locked('maps') ? h('div', { class: 'gb-every' }, h('small', {}, T('On every map')),
        h('div', {}, ...[['Blocks', 'paint'], ['Collision', 'coll'], ['People & doors', 'events']].map(([l, m]) => h('button', { class: 'gb-chip', onclick: () => { App.show('maps'); try { MapsTab.api.setMode(m); } catch (e) { /* no map open yet */ } } }, T(l))))) : null);
    const grid = h('div', { class: 'gb' }, h('div', { class: 'gb-hint' }, T('This is the whole game. Click a place to open it.')), ...AREAS.map(card));
    const legend = h('details', { class: 'gb-legend' }, h('summary', {}, h('b', {}, T('Where did the screens go?')), ' ', T('nine keep their name inside an area · three moved to the Game pill')),
      h('div', { class: 'lg' }, ...[['home', 'this board'], ['maps', 'World'], ['story', 'Story'], ['text', 'Story'], ['pokemon', 'Cast'], ['trainers', 'Cast'], ['items', 'Things'], ['moves', 'Things'],
        ['graphics', 'Look & Sound'], ['music', 'Look & Sound'], ['hebrew', 'Game menu › Game settings'], ['doctor', 'the Check button, top'], ['hackreport', 'Game menu › About this game']]
        .map(([k, to]) => h('div', {}, h('span', { class: 'nav-ic' }, App.navIcon(k)), h('span', {}, T(App.tabs[k][0].replace(/^\p{Extended_Pictographic}\S* /u, ''))), icon('chev'), h('b', {}, T(to))))));
    root.append(h('div', { class: 'gb-wrap' }, grid, legend));
    requestAnimationFrame(wires);
  }
  // dashed lines between the areas: how they touch in the game (drawn from where the cards really are)
  const RELS = [['story', 'world', 'beats happen here'], ['cast', 'world', 'trainers stand here'], ['story', 'cast', 'battles and gifts'],
    ['world', 'things', 'shops are here'], ['world', 'look', 'songs play here'], ['things', 'look', 'items and moves have pictures']];
  function wires() {
    const grid = $('.gb'); if (!grid || !grid.isConnected) return;
    grid.querySelectorAll('.gb-wires, .gb-rel').forEach(e => e.remove());
    if (getComputedStyle(grid).gridTemplateAreas.split('"').filter(s => s.trim()).length > 2) return;   // the narrow layout has no lines
    const o = grid.getBoundingClientRect(), box = id => { const r = grid.querySelector('[data-area=' + id + ']').getBoundingClientRect(); return { l: r.left - o.left, r: r.right - o.left, t: r.top - o.top, b: r.bottom - o.top, cx: (r.left + r.right) / 2 - o.left, cy: (r.top + r.bottom) / 2 - o.top }; };
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.setAttribute('class', 'gb-wires');
    for (const [a, b, label] of RELS) {
      const A = box(a), B = box(b); let d, mx, my;
      if (Math.abs(A.cx - B.cx) < 40) {                                        // one above the other
        const [U, D] = A.cy < B.cy ? [A, B] : [B, A], x = U.cx, y1 = U.b, y2 = D.t;
        d = `M${x} ${y1} C${x} ${y1 + 30} ${x} ${y2 - 30} ${x} ${y2}`; mx = x; my = (y1 + y2) / 2;
      } else {                                                                  // side by side: from the facing edges
        const [L, R] = A.cx < B.cx ? [A, B] : [B, A];
        const y1 = Math.min(Math.max(R.cy, L.t + 40), L.b - 40), y2 = Math.min(Math.max(L.cy, R.t + 40), R.b - 40), x1 = L.r, x2 = R.l, k = (x2 - x1) / 2;
        d = `M${x1} ${y1} C${x1 + k} ${y1} ${x2 - k} ${y2} ${x2} ${y2}`; mx = (x1 + x2) / 2; my = (y1 + y2) / 2;
      }
      const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.append(p);
      grid.append(h('span', { class: 'gb-rel', style: { left: mx + 'px', top: my + 'px' } }, T(label)));
    }
    grid.prepend(svg);
  }

  // ---------- with no game open (or "Open another game…"): the start screen ----------
  const RECENT = 'ember-recent-roms';
  function recentRoms() { try { return JSON.parse(localStorage.getItem(RECENT) || '[]'); } catch (e) { return []; } }
  function rememberRom(p) { if (!p) return; try { localStorage.setItem(RECENT, JSON.stringify([p, ...recentRoms().filter(x => x !== p)].slice(0, 8))); } catch (e) { /* private mode */ } }
  function start(root) {
    root.innerHTML = '';
    const wrap = h('div', { class: 'st0' });
    const card = (ic, title, text, onclick, primary) => h('button', { class: 'homecard' + (primary ? ' primary' : ''), onclick }, h('span', { class: 'hc-icon' }, icon(ic)), h('b', {}, title), h('span', { class: 'muted' }, text));
    const guard = fn => async () => { try { await fn(); } catch (e) { console.error(e); App.busy(); toast(e.message, 'err'); } };
    wrap.append(h('div', { class: 'panel home-hero' }, h('h2', {}, h('img', { src: 'ember/icon.png', alt: '' }), 'Ember Studio'),
      h('p', { class: 'muted' }, 'Build your own Pokémon FireRed or Emerald game: maps, story, Pokémon, trainers, music and text — in Hebrew or English.')));
    const cards = h('div', { class: 'homecards' });
    if (Host.ok) cards.append(
      card('plus', 'New game', 'A wizard asks a few questions and creates a project', guard(() => Wizard.open()), true),
      card('folder', 'Open project', 'Continue a game you are making', guard(() => Project.openDialog())),
      card('down', 'Turn a ROM into a project', 'An existing hack or translation becomes a project you can keep building', guard(() => Project.importRom())));
    cards.append(card('open', 'Open a ROM file', Host.ok ? T('Your file stays as it is: every change is kept beside it, and you download a new .gba when you want.') : T('Your file stays as it is: every change is kept in this browser, and you download a new .gba when you want.'),
      () => (Host.ok || FileLink.supported) ? FileLink.pick() : $('#romfile').click(), !Host.ok));
    cards.append(card('patch', 'Open a hack from a patch', 'An IPS, UPS, BPS or xdelta patch + your clean ROM: see what kind of hack it is and what it changed', () => $('#patchfile').click()));
    const fileIn = h('input', { id: 'romfile', type: 'file', accept: '.gba,.bin', hidden: true, onchange: e => e.target.files[0] && App.openFile(e.target.files[0]) });
    const patchIn = h('input', { id: 'patchfile', type: 'file', accept: '.ips,.ups,.bps,.xdelta,.vcdiff,.delta', hidden: true, onchange: e => e.target.files[0] && HackScan.openPatch(e.target.files[0]) });
    wrap.append(cards, fileIn, patchIn);
    if (!Host.ok) wrap.append(h('div', { class: 'panel home-web' }, h('h3', {}, T('The online version')),
      h('p', {}, T('Open your own FireRed (US) v1.1 or Emerald (US) ROM above. It stays on your computer: nothing is uploaded. Every change is kept in this browser; get the game with "Download as .gba" or as an IPS patch.')),
      h('p', { class: 'muted' }, T('Projects, Play from here, story tests and building need the program itself: it is free, one file, nothing to install.')),
      h('a', { class: 'btn primary', href: 'https://tallavie.github.io/Ember-Studio/', target: '_blank', rel: 'noopener' }, T('Download Ember Studio'))));
    if (Host.ok) {
      const roms = recentRoms();
      if (roms.length) wrap.append(h('div', { class: 'panel' }, h('h3', {}, T('Recent ROM files')),
        h('div', { class: 'recent' }, ...roms.map(p => h('button', { class: 'recentp', title: p, onclick: guard(() => FileLink.openPath(p)) }, icon('open'), txt(fileName(p)), h('span', { class: 'muted' }, txt(p)))))));
      const rec = h('div'); wrap.append(rec);
      Host.settings().then(st => {
        const list = (st.recent || []); if (!list.length) return;
        rec.append(h('div', { class: 'panel' }, h('h3', {}, T('Recent projects')),
          h('div', { class: 'recent' }, ...list.map(d => h('button', { class: 'recentp', title: d, onclick: guard(() => Project.open(d)) }, icon('folder'), txt(fileName(d)), h('span', { class: 'muted' }, txt(d)))))));
      }).catch(() => {});
    } else {
      const last = h('div'); wrap.append(last);
      DB.get(DB.LAST).then(r => { if (r) last.append(h('div', { class: 'panel' }, h('b', {}, T('Continue where you left off') + ': '), txt(r.name + ' (' + new Date(r.time).toLocaleString(locale()) + ') '),
        h('button', { class: 'primary', onclick: () => App.restoreLast(r) }, T('Restore')),
        ' ', h('button', { onclick: () => DB.del(DB.LAST).then(() => last.innerHTML = '') }, T('Forget')))); }).catch(() => {});
    }
    root.append(wrap);
    root.ondragover = e => { e.preventDefault(); };
    root.ondrop = e => { e.preventDefault(); e.stopPropagation(); App.dropFile(e); };
  }

  return {
    init, update, noteTab, areaOf, board, start, menu, closePop, settings, openSide, closeSide, toggleSide, historyOf, scheduleCheck, runCheck, rememberRom, wires,
    context, icon, txt,
    get side() { return side; }, get check() { return CK; }, AREAS, OUTSIDE,
    set autoCheck(v) { S.autoCheck = !!v; },
  };
})();
