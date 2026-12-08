// Screenshots for the user guide (docs/manual/build.py): index.html?docshot=<name>&lang=he|en&project=<folder>
// opens the project, goes to that screen, then sets window.__shotReady = { clip: css selector or null }.
'use strict';

const DocShot = (() => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const $b = text => [...document.querySelectorAll('button')].find(b => b.textContent.includes(T(text)));
  // the map workbench on Pallet Town (3.0), in one of its modes, with an object chosen (sel) or none
  const bench = async (mode, tab, sel) => { MapsTab.api.open(3, 0, sel); await wait(800); WorldTab.bench(mode, tab); await wait(700); };
  const objOf = type => { const ev = MapsTab.api.readEvents(App.rom.ptr(App.game.mapGroups[3][0] + 4)).obj; return Math.max(0, ev.findIndex(e => { try { return Objects.info(3, 0, e).type === type; } catch (x) { return false; } })); };
  const lt = t => '\u2066' + t + '\u2069';
  // the shots run in test mode, where History is not kept: the picture says where a project keeps it
  const keptAs = (sel, words) => { const e = document.querySelector(sel); if (e && e.lastChild) e.lastChild.nodeValue = T(words); };
  const S = {
    home: async () => { Project.close(); App.projectUI(); App.show('home'); return null; },
    'wizard-basics': async () => { await Wizard._test.show(0); return '.wiz'; },
    'wizard-starters': async () => { await Wizard._test.show(2); return '.wiz'; },
    'wizard-gyms': async () => { await Wizard._test.show(4); return '.wiz'; },
    // the game open: the Game board, the Game menu, Game settings
    'game-board': async () => { App.show('home'); return null; },
    'game-menu': async () => { App.show('home'); await wait(300); document.querySelector('#btnFile').click(); await wait(300); keptAs('.fr-pop .live', 'Your changes live in the project'); return null; },
    settings: async () => { App.show('home'); await wait(200); Frame.settings(); await wait(300); return '.fr-sheet'; },
    // History: a few edits, a snapshot between them, then a step back (the later steps grey, the bar "Back to now" on top)
    history: async () => {
      const A = PokemonTab._api, r = App.rom, L = App.getLists(), b = A.base(152), mon = (what, fn) => History.step('Pokémon · ' + L.species[152] + ': ' + what, fn, true);
      mon(T('HP') + ' ' + lt('45 → 55'), () => r.w8(b, 55)); await wait(30);
      mon(T('Speed') + ' ' + lt('45 → 60'), () => r.w8(b + 3, 60)); await wait(30);
      History.snapshot(T('Before the gyms')); await wait(30);
      const it = ItemsTab._api.base(13);
      History.step('Items · ' + L.items[13] + ': ' + T('price') + ' ' + lt('300 → 250'), () => r.w16(it + 16, 250), true); await wait(30);
      mon(T('Attack') + ' ' + lt('49 → 52'), () => r.w8(b + 1, 52)); await wait(30);
      PokemonTab.select(152); App.show('pokemon'); await wait(400);
      History.goTo(3); await wait(400); Frame.openSide('history'); await wait(500); keptAs('.sp-foot .muted', 'Kept in the project (history.json)'); return null;
    },
    // Check: the badge's panel over the Pokémon board
    check: async () => { PokemonTab.select(152); App.show('pokemon'); await wait(400); Frame.openSide('check'); await wait(1200); return null; },
    // the maps: the map board, and the workbench (Blocks, Collision, Objects)
    'map-board': async () => { MapsTab.api.board(3, 0); await wait(1200); return null; },
    'map-bench': async () => { await bench('paint', 'blocks'); return null; },
    'map-collision': async () => { await bench('coll', 'coll'); return null; },
    'map-objects': async () => { await bench('events', 'objects', { kind: 'obj', i: 0 }); return null; },
    'object-trainer': async () => { await bench('events', 'objects', { kind: 'obj', i: objOf('trainer') }); return null; },
    'object-item': async () => { await bench('events', 'objects', { kind: 'obj', i: objOf('item ball') }); return null; },
    'object-blocks': async () => { await bench('events', 'objects', { kind: 'bg', i: 0 }); const b = $b('Write it with blocks') || $b('Edit the blocks'); if (b) b.click(); await wait(500); return '.bl-modal'; },
    'sprite-gallery': async () => { await bench('events', 'objects', { kind: 'obj', i: 0 }); const b = $b('🖼 Change sprite…'); if (b) b.click(); await wait(500); return '.ob-modal'; },
    world: async () => { MapsTab.api.openWorld(); await wait(1500); const W = WorldTab._test.S, p = (W.list || []).find(q => q.k === '3.0'); if (p) { W.active = '3.0'; W.zoom = 0.6; W.panX = (p.x + 10) * 16 - W.cv.width / W.zoom / 2; W.panY = (p.y + 5) * 16 - W.cv.height / W.zoom / 2; WorldTab.render(W.root_el); } return null; },
    'world-wild': async () => { MapsTab.api.openWorld(); await wait(1500); const W = WorldTab._test.S, p = (W.list || []).find(q => q.k === '3.19'); if (p) { W.active = '3.19'; W.infoWins.add('wild'); W.mode = 'manage'; W.zoom = 1; W.panX = (p.x + 10) * 16 - W.cv.width / W.zoom / 2; W.panY = (p.y + 20) * 16 - W.cv.height / W.zoom / 2; WorldTab.render(W.root_el); } return null; },
    tiles: async () => { MapsTab.api.openTiles(3, 0); await wait(400); return null; },
    'story-board': async () => { StoryTab.setView('board'); App.show('story'); await wait(900); return null; },
    story: async () => { StoryTab.setView('editor'); App.show('story'); await wait(300); const st = document.querySelectorAll('.st-step'); if (st[1]) st[1].click(); await wait(400); return null; },
    'story-choice': async () => { StoryTab.setView('editor'); App.show('story'); await wait(300); const st = document.querySelectorAll('.st-step'); if (st[2]) st[2].click(); await wait(400); return null; },
    'story-add': async () => { StoryTab.setView('editor'); App.show('story'); await wait(300); const b = document.querySelector('.st-ch .bl-add'); if (b) b.click(); await wait(300); return '.bl-pal'; },
    'block-palette': async () => { StoryTab.setView('editor'); App.show('story'); await wait(300); const st = document.querySelectorAll('.st-step'); if (st[0]) st[0].click(); await wait(300); const b = document.querySelector('.st-ed .bl-add'); if (b) b.click(); await wait(300); return '.bl-pal'; },
    'story-original': async () => { StoryTab.setView('editor'); App.show('story'); await wait(500); const c = [...document.querySelectorAll('.sm-beat')].find(x => /rival|יריב/i.test(x.textContent)); if (c) c.click(); await wait(500); return null; },
    'story-flow': async () => { StoryTab.setView('editor'); App.show('story'); await wait(400); const b = [...document.querySelectorAll('.sm-bar button')].find(x => x.textContent.includes(T('Flowchart'))); if (b) b.click(); await wait(600); return null; },
    'story-place': async () => { StoryView.setPlace('4.3'); StoryTab.setView('editor'); App.show('story'); await wait(600); return null; },
    pokemon: async () => { PokemonTab.select(152); App.show('pokemon'); await wait(500); return null; },
    // the board of all Pokémon (the ladder's step up from one Pokémon), and the search flying over it
    'mon-all': async () => { PokemonTab.select(6); App.show('pokemon'); await wait(300); document.querySelectorAll('.bd-ladder .bd-step')[1].click(); await wait(900); return null; },
    search: async () => {
      PokemonTab.select(6); App.show('pokemon'); await wait(300); document.querySelectorAll('.bd-ladder .bd-step')[1].click(); await wait(800);
      Search.open(); const inp = document.querySelector('.sr-input'); inp.value = 'char'; inp.oninput(); await wait(300);
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); await wait(700); return null;
    },
    // the table of Pokémon with three rows ticked: the bar of changes for many at once
    'mon-table': async () => {
      DataTable.setView('pokemon', 'table'); App.show('pokemon'); await wait(600);
      for (const id of [1, 2, 3]) { const td = document.querySelector('tr[data-id="' + id + '"] td.ck'); if (td) td.click(); await wait(80); }
      await wait(300); return null;
    },
    'pixel-bench': async () => { PokemonTab.bench(152, 'front'); await wait(900); return null; },
    gifts: async () => { App.show('pokemon'); await wait(300); const b = $b('🎁 Starters & gift Pokémon'); if (b) b.click(); await wait(500); return null; },
    trainers: async () => { TrainersTab.select(414); App.show('trainers'); await wait(800); return null; },
    // the board of all trainers (the ladder's step up from one trainer)
    'trainers-all': async () => { TrainersTab.select(414); App.show('trainers'); await wait(300); document.querySelectorAll('.bd-ladder .bd-step')[1].click(); await wait(900); return null; },
    // all the items, POTION pointed at (its callout: what it does, the towns that sell it)
    'items-all': async () => { ItemsTab.top(); App.show('items'); await wait(700); const te = document.querySelector('.bd-itt[data-it="13"]'); if (te) te.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); await wait(300); return null; },
    items: async () => { ItemsTab.select(13); App.show('items'); await wait(500); return null; },
    'item-icon': async () => { ItemsTab.select(2); App.show('items'); await wait(400); const d = document.querySelector('.tr-card details.tr-sec'); if (d) { d.open = true; d.style.scrollMarginTop = '120px'; d.scrollIntoView(); } await wait(300); return null; },
    legends: async () => { App.show('pokemon'); await wait(300); const b = $b('Legendaries in the world'); if (b) b.click(); await wait(500); const l = [...document.querySelectorAll('.leg-list .monrow')].find(x => /LUGIA|לוגיה/i.test(x.textContent)); if (l) l.click(); await wait(500); return null; },
    // the Shops button of the Items screen (the area pill's "Items & shops" has the word too)
    // all the shops, the POKé BALL on the first shelf pointed at
    'shops-all': async () => { ItemsTab.top(); App.show('items'); await wait(400); const b = [...document.querySelectorAll('#ctxpill button')].find(x => x.textContent.trim() === T('Shops')); if (b) b.click(); await wait(700);
      const ie = document.querySelector('.bd-shc .bd-shi[data-it="4"]'); if (ie) ie.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); await wait(300); return null; },
    shops: async () => { ItemsTab.selectShop(0); App.show('items'); await wait(500); return null; },
    moves: async () => { DataTable.setView('moves', 'table'); App.show('moves'); await wait(600); return null; },
    'move-card': async () => { MovesTab.select(53); App.show('moves'); await wait(500); return null; },
    tms: async () => { App.show('moves'); await wait(300); const b = $b('TMs, HMs & tutors'); if (b) b.click(); await wait(400); return null; },
    text: async () => { App.show('text'); for (let i = 0; i < 100 && !document.querySelector('.tb-row'); i++) await wait(100); await wait(300); return null; },
    hebrew: async () => { App.show('hebrew'); await wait(500); return null; },
    graphics: async () => { App.show('graphics'); await wait(500); return null; },
    character: async () => { const blob = await (await fetch('docs/manual/assets/hero.png')).blob(); await ArtStudio._load(blob, 'hero.png'); App.show('graphics'); await wait(200); const b = $b('🧍 Characters & title screen'); if (b) b.click(); await wait(500); return null; },
    music: async () => { App.show('music'); await wait(1500); return null; },
    doctor: async () => { App.show('doctor'); await wait(1500); return null; },
    // the scene editor with the "a legendary arrives" template, the playhead on the legendary's walk (not saved in the project)
    scene: async () => {
      const st = { id: 'docshot', type: 'cutscene', title: T('A legendary arrives'), trig: 'arrive', g: 3, n: 0, blocks: [] }, sc = Cutscene.scene(st), pl = sc.actors.find(a => a.kind === 'player'); pl.x = 12; pl.y = 12;
      const ed = Cutscene.open(st, {}); await wait(300);
      const b = [...document.querySelectorAll('.cs-templates button')].find(x => x.textContent.startsWith('🐉')); if (b) b.click(); await wait(300);
      ed.E.t = 7; window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); await wait(300);
      return null;
    },
    emulator: async () => { MapsTab.api.open(3, 0); await Emu.playFrom({ g: 3, n: 0, x: 10, y: 12, team: Emu.team(), label: '3.0 (10, 12)' }); await wait(4000); return null; },
  };
  // the guide is public: personal folders become generic ones
  function scrub() {
    const fix = t => t.replace(/[A-Z]:[\\/](?:GBA|Projects[\\/]Pokemon Editor)[\\/]ROMs[\\/](?:Base[\\/])?/g, 'C:\\Games\\')
      .replace(/[A-Z]:\\(?:GBA|Projects\\Pokemon Editor)\\projects\\/g, 'C:\\Users\\you\\Documents\\Ember Studio\\')
      .replace(/[A-Z]:\\(?:GBA|Projects\\Pokemon Editor)\\/g, 'C:\\Games\\').replace(/C:\\Users\\(?!you\\)[^\\]+\\/g, 'C:\\Users\\you\\')
      .replace(/docs_he/g, 'הרפתקת הגחלת').replace(/docs_en/g, 'Ember Quest');
    document.querySelectorAll('.recent > *').forEach(e => { if (/AppData|KacholLavan|tests[\\/]out|scratchpad|qa_game/.test(e.textContent)) e.remove(); });
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) { const t = fix(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
    document.querySelectorAll('input').forEach(i => { const t = fix(i.value); if (t !== i.value) i.value = t; });
  }
  async function run(q) {
    const name = q.get('docshot'), dir = q.get('project');
    try {
      if (dir && name !== 'home' && !name.startsWith('wizard')) await Project.open(dir);
      else if (dir && name.startsWith('wizard')) { /* the wizard is shown over the home screen */ }
      const clip = await S[name]();
      await document.fonts.ready; await wait(600);
      document.querySelectorAll('.toast, #toast').forEach(t => t.style.display = 'none');
      scrub();
      window.__shotReady = { clip: clip || null, missing: [...I18N.missing] };
    } catch (e) { console.error(e); window.__shotReady = { error: e.message }; }
  }
  return { run, names: Object.keys(S) };
})();
