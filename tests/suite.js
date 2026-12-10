// Ember Studio test suite, run by tests/run_all.py in a headless Edge:
//   index.html?testsuite=1&lang=en|he&rom=<FireRed v1.1>&out=<folder>
// Part A works on the plain ROM (every tab, the game check, blocks, objects, the story and its undo).
// Part B makes a game with the wizard and checks the project: save / reopen / build give the same ROM, and the story
// survives. It also writes one test ROM per story step (out/steps/*.gba + steps.json): run_all.py plays each of them
// in mGBA and checks that the step moves the story on.
// The result is window.__testDone = { results: [{ name, ok, ms, msg }], steps: [...] }.
'use strict';

const TestSuite = (() => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const results = [], errors = [];
  let lang = 'en', out = '', baseRom = '';

  // ---------- capturing problems ----------
  window.addEventListener('error', e => errors.push('error: ' + e.message));
  window.addEventListener('unhandledrejection', e => errors.push('rejection: ' + (e.reason && e.reason.message || e.reason)));
  const cerr = console.error; console.error = (...a) => { errors.push('console: ' + a.map(x => x && x.message || String(x)).join(' ')); cerr.apply(console, a); };
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.classList && n.classList.contains('err')) errors.push('toast: ' + n.textContent); })
    .observe(document.getElementById('toasts'), { childList: true });
  window.ask = async () => true;                         // no questions while testing

  async function test(name, fn) {
    const t0 = performance.now(); errors.length = 0;
    let ok = true, msg = '';
    try { const r = await fn(); if (r) msg = String(r); } catch (e) { ok = false; msg = e.message || String(e); console.warn(name, e); }
    const panelErr = document.querySelector('#main .panel.err');
    if (ok && panelErr) { ok = false; msg = panelErr.textContent; }
    if (ok && errors.length) { ok = false; msg = errors.slice(0, 3).join(' | '); }
    results.push({ name, ok, ms: Math.round(performance.now() - t0), msg });
  }
  const assert = (c, m) => { if (!c) throw new Error(m); };
  const R = () => App.rom, G = () => App.game;
  const crc = u8 => Project.crc32(u8).toString(16).toUpperCase().padStart(8, '0');

  // ---------- map helpers ----------
  const events = (g, n) => MapsTab.api.readEvents(R().ptr(G().mapGroups[g][n] + 4));
  const xy = e => MapsTab.api.evXY(e);
  function layout(g, n) {
    const r = R(), l = r.ptr(G().mapGroups[g][n]);
    return { w: r.r32(l), h: r.r32(l + 4), data: r.ptr(l + 12) };
  }
  // a square the player can stand on: walkable, nothing on it, not a door or a trigger
  function free(g, n, x, y) {
    const L = layout(g, n), r = R();
    if (x < 0 || y < 0 || x >= L.w || y >= L.h) return false;
    const v = r.r16(L.data + (y * L.w + x) * 2);
    if ((v >> 10) & 3) return false;
    const E = events(g, n);
    for (const k of ['obj', 'warp', 'coord', 'bg']) for (const e of E[k]) { const [ex, ey] = xy(e); if (ex === x && ey === y) return false; }
    return true;
  }
  const DIRS = [['down', 0, 1], ['up', 0, -1], ['left', -1, 0], ['right', 1, 0]];
  // next to (x, y), facing it
  function beside(g, n, x, y) {
    for (const [dir, dx, dy] of DIRS) { const sx = x - dx, sy = y - dy; if (free(g, n, sx, sy)) return { x: sx, y: sy, face: dir }; }
    return null;
  }
  // a free square with free squares around it, away from the ones already taken (and from FireRed's own triggers)
  function spot(g, n, taken = []) {
    const L = layout(g, n), E = events(g, n), trig = E.coord.map(xy);
    for (let d = 0; d < 20; d++) for (let y = (L.h >> 1) - d; y <= (L.h >> 1) + d; y++) for (let x = (L.w >> 1) - d; x <= (L.w >> 1) + d; x++) {
      if (!free(g, n, x, y) || DIRS.some(([, dx, dy]) => !free(g, n, x + dx, y + dy))) continue;
      if (taken.concat(trig).some(([tx, ty]) => Math.abs(tx - x) + Math.abs(ty - y) < 4)) continue;
      return { x, y };
    }
    return null;
  }
  function anyFree(g, n) {
    const L = layout(g, n);
    for (let d = 0; d < 20; d++) for (let y = (L.h >> 1) - d; y <= (L.h >> 1) + d; y++) for (let x = (L.w >> 1) - d; x <= (L.w >> 1) + d; x++) if (free(g, n, x, y)) return { x, y };
    return null;
  }
  const objOf = (g, n, id) => events(g, n).obj.find(e => R().u8[e.off] === id);
  // a free square on land (height 3) next to water one step lower (height 1, no wall), facing it: where Surf starts
  function shore(g, n) {
    const m = MapsTab.api.loadMap(g, n), r = R(), gm = G(), WATER = [0x10, 0x11, 0x12, 0x15];   // pond, two deep waters, ocean
    const beh = id => {
      const sec = id >= gm.primaryMetatiles, ts = sec ? m.sec : m.prim, a = r.ptr(ts.off + (gm.isEmerald ? 16 : 20)), k = sec ? id - gm.primaryMetatiles : id;
      return a < 0 ? 0 : gm.isEmerald ? r.r16(a + k * 2) & 0xFF : r.r32(a + k * 4) & 0x1FF;
    };
    const at = (x, y) => r.r16(m.blocks + (y * m.w + x) * 2);
    for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) {
      if (!free(g, n, x, y) || at(x, y) >> 12 !== 3 || WATER.includes(beh(at(x, y) & 0x3FF))) continue;
      for (const [dir, dx, dy] of DIRS) { const v = at(x + dx, y + dy); if (WATER.includes(beh(v & 0x3FF)) && !((v >> 10) & 3) && v >> 12 === 1) return { x, y, face: dir }; }
    }
    return null;
  }

  // a team that wins any early battle by pressing A: the strongest Pokémon whose first move (at level 100) is a plain hit
  function battleTeam() {
    const r = R(), o = G().offsets; let best = null;
    for (let sp = 1; sp < 412; sp++) {
      if (sp > 251 && sp < 277) continue;
      const p = r.ptr(o.learnsets + sp * 4); if (p < 0) continue;
      const list = [];
      for (let k = 0; k < 40; k++) { const v = r.r16(p + k * 2); if (v === 0xFFFF) break; const m = v & 0x1FF; if ((v >> 9) <= 100 && !list.includes(m)) list.push(m); }
      const m = list.slice(-4)[0]; if (!m) continue;
      const md = o.moveData + m * 12;
      if (r.u8[md] !== 0 || r.u8[md + 1] < 70 || r.u8[md + 3] < 95) continue;
      const bs = o.baseStats + sp * 28, bst = [0, 1, 2, 3, 4, 5].reduce((s, i) => s + r.u8[bs + i], 0);
      if (!best || bst > best.bst) best = { sp, bst, move: m };
    }
    return [{ sp: best.sp, lvl: 100 }];
  }

  // ---------- part A: the plain ROM ----------
  async function partA() {
    await test('load the base ROM', async () => {
      const b = await Host.readFile(baseRom);
      await App.load(b.buffer.slice(0), 'base.gba', b.buffer.slice(0));
      assert(/fire/i.test(G().name), 'not FireRed: ' + G().name);
      return G().name;
    });
    for (const k of Object.keys(App.tabs)) await test('tab: ' + k, async () => { App.show(k); await wait(k === 'music' || k === 'doctor' ? 1500 : 400); });
    await test('maps: editor, collision, events, world, tiles', async () => {
      MapsTab.api.open(3, 0); await wait(200); MapsTab.api.setMode('coll'); await wait(200); MapsTab.api.setMode('events'); await wait(200);
      MapsTab.api.openWorld(); await wait(1500); MapsTab.api.openTiles(3, 0); await wait(400);
    });
    await test('blocks: wild Pokémon on a block is its own field in FireRed, not the behaviour', async () => {
      if (G().isEmerald) return 'FireRed only';
      MapsTab.api.openTiles(3, 5); await wait(400);                     // Vermilion City: its sand is block 0x115 (shared tileset)
      const ao = TilesetTab._block(0x115); await wait(300); const orig = R().r32(ao) >>> 0;
      const sels = () => [...document.querySelectorAll('.ts-mid .ts-sec select')], wildSel = () => document.querySelector('select.ts-wild');
      const set = async (s, v) => { s.value = String(v); s.dispatchEvent(new Event('change')); await wait(300); };
      try {
        assert((orig & 0x1FF) === 0x21 && ((orig >>> 24) & 7) === 0, 'Vermilion sand: behaviour 0x21, no wild Pokémon: ' + orig.toString(16));
        assert(wildSel() && wildSel().value === '0', 'the wild Pokémon field shows none');
        assert(sels()[0].selectedOptions[0].textContent.includes(T('Sand')), 'the behaviour is named Sand');
        await set(wildSel(), 1);
        let a = R().r32(ao) >>> 0;
        assert(((a >>> 24) & 7) === 1 && (a & ~0x07000000) >>> 0 === (orig & ~0x07000000) >>> 0, 'land: only bits 24-26 change: ' + a.toString(16));
        await set(wildSel(), 0); await set(sels()[0], 0x02);           // tall grass on a block without wild Pokémon turns on the land list
        a = R().r32(ao) >>> 0;
        assert((a & 0x1FF) === 2 && ((a >>> 24) & 7) === 1, 'tall grass brings the land list: ' + a.toString(16));
        await set(sels()[0], 0x21); a = R().r32(ao) >>> 0;
        assert((a & 0x1FF) === 0x21 && ((a >>> 24) & 7) === 1, 'back to sand keeps the list the user has: ' + a.toString(16));
      } finally { R().w32(ao, orig); TilesetTab._block(1); }
      return 'ok';
    });
    await test('blocks: wild Pokémon on chosen spots only: those spots get a copy of their block, the rest stays', async () => {
      if (G().isEmerald) return 'FireRed only';
      const snap = R().u8.slice();
      MapsTab.api.openTiles(3, 5); await wait(400);
      const ao = TilesetTab._block(0x115); await wait(300);
      const m = MapsTab.api.loadMap(3, 5), cellOf = (mm, [x, y]) => mm.blocks + (y * mm.w + x) * 2, cells = [];
      for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if ((R().r16(cellOf(m, [x, y])) & 0x3FF) === 0x115) cells.push([x, y]);
      const count0 = m.sec.count, attr0 = R().r32(ao) >>> 0, raw0 = R().r16(cellOf(m, cells[0]));
      const choose = async picks => {
        document.querySelector('.ts-spots-btn').click(); await wait(400);
        const cv = document.querySelector('canvas.ts-spots'); assert(cv, 'no map to choose spots on');
        const rc = cv.getBoundingClientRect();
        for (const [x, y] of picks) { const o = { bubbles: true, clientX: rc.left + (x + .5) * rc.width / m.w, clientY: rc.top + (y + .5) * rc.height / m.h, buttons: 1 }; cv.dispatchEvent(new MouseEvent('mousedown', o)); cv.dispatchEvent(new MouseEvent('mouseup', o)); }
        [...document.querySelectorAll('.ts-spots-modal button')].find(b => b.textContent === T('Apply')).click(); await wait(500);
      };
      try {
        assert(cells.length > 4, 'sand spots on Vermilion: ' + cells.length);
        await choose([cells[0], cells[1]]);
        let m2 = MapsTab.api.loadMap(3, 5); const at = c => R().r16(cellOf(m2, c)) & 0x3FF, nid = at(cells[0]), loc = nid - G().primaryMetatiles;
        assert(loc >= 0 && at(cells[1]) === nid, 'both spots share one new block: 0x' + nid.toString(16));
        assert(cells.slice(2).every(c => at(c) === 0x115), 'the other sand spots stay as they were');
        assert(m2.sec.count === count0 + 1, 'one new block in the tileset: ' + count0 + ' -> ' + m2.sec.count);
        assert((R().r16(cellOf(m2, cells[0])) & 0xFC00) === (raw0 & 0xFC00), 'the spot keeps its collision and height');
        const same = R().u8.slice(m2.prim.meta + 0x115 * 16, m2.prim.meta + 0x115 * 16 + 16).every((b, k) => b === R().u8[m2.sec.meta + loc * 16 + k]);
        assert(same, 'the copy looks like the sand block');
        assert((R().r32(R().ptr(m2.sec.off + 20) + loc * 4) >>> 0) === (attr0 | 0x01000000) >>> 0, 'the copy: sand with the land list');
        assert((R().r32(ao) >>> 0) === attr0, 'the sand block itself did not change');
        await choose([cells[2]]); m2 = MapsTab.api.loadMap(3, 5);
        assert(at(cells[2]) === nid && m2.sec.count === count0 + 1, 'a third spot uses the same copy, no new block');
      } finally { R().u8.set(snap.subarray(0, Math.min(snap.length, R().u8.length))); MapsTab.reset(true); TilesetTab._block(1); }
      return cells.length + ' sand spots, 3 changed';
    });
    await test('world view: no warnings on the original game', async () => {
      MapsTab.api.openWorld(); await wait(1500);
      const w = (document.getElementById('wv-warn') || {}).textContent || '';
      assert(!w.trim(), w);
    });
    const click = async (tab, label, ms = 500) => { App.show(tab); await wait(300); const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes(T(label))); assert(b, 'no button ' + label); b.click(); await wait(ms); };
    await test('pokemon: starters & gifts', () => click('pokemon', '🎁 Starters & gift Pokémon'));
    await test('items: shops', () => click('items', 'Shops'));
    await test('moves: TMs & tutors', () => click('moves', 'TMs, HMs & tutors'));
    {
    const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)];
    // the card of a move (this version's Moves tab also has the TMs view, which the test before opens)
    const moveCard = async m => { MovesTab.select(m); App.show('moves'); await wait(60); const b = $$('.tabs button').find(x => x.textContent.includes('⚔')); if (b && !b.classList.contains('sel')) { b.click(); await wait(60); } };
    // ---------- the gym badges (js/badges.js): the one an HM needs, 🏅 of Play from here, and both in the real game ----------
    await test('moves: an HM shows the one gym badge it needs outside battle, ticked among the eight; other moves show none', async () => {
      const want = { 148: 1, 15: 2, 19: 3, 70: 4, 57: 5, 249: 6, 127: 7 };   // pret pokefirered: Flash, Cut, Fly, Strength, Surf, Rock Smash, Waterfall
      try {
        for (const [m, n] of Object.entries(want)) {
          await moveCard(+m);
          const box = $('.mv-hmbadge'), rows = $$('.mv-hmbadge .bdg-row');
          assert(box && box.closest('details').open, 'move ' + m + ': no badge list in an open Advanced');
          const on = rows.map((r, k) => r.querySelector('input').checked ? k + 1 : 0).filter(x => x);
          assert(rows.length === 8 && on.join() === String(n) && rows.every(r => r.querySelector('input').disabled), 'move ' + m + ': ticked ' + on + ', want ' + n);
          assert(rows[n - 1].textContent.includes(Badges.name(n - 1)) && $$('.mv-hmbadge canvas.bdg-pic').length === 8, 'move ' + m + ': the badge names and pictures');
        }
        for (const m of [33, 291]) { await moveCard(m); assert(!$('.mv-hmbadge'), 'move ' + m + ' needs no badge (FireRed has no Dive outside battle)'); }
      } finally { App.show('home'); }
      return 'Flash 1, Cut 2, Fly 3, Strength 4, Surf 5, Rock Smash 6, Waterfall 7';
    });
    await test('Play from here: 🏅 the badges the player has - 8 ticks with names and pictures, All / None, kept with the test team, set first in the test ROM', async () => {
      const keep = JSON.stringify(Project.getData('playtest', () => ({ random: true, team: [{ sp: 6, lvl: 50 }] }))), B = G().badgeFlag;
      try {
        const pt = JSON.parse(keep); delete pt.badges; Project.setData('playtest', pt);
        assert(Emu.badges().every(x => !x) && Emu.playSpec({ flags: [5] }).flags.join() === '5', 'none by default: the spec stays as it is');
        Emu.badgesDialog(); await wait(50);
        const dlg = $('.bdg-dialog'), ticks = () => $$('.bdg-dialog .bdg-row input');
        assert(dlg && ticks().length === 8 && $$('.bdg-dialog canvas.bdg-pic').length === 8, 'the window: 8 ticks with pictures');
        assert(dlg.textContent.includes(T('Boulder Badge')) && dlg.textContent.includes(T('Earth Badge')) && dlg.textContent.includes(T('Surf')), 'the names, and what each one does');
        $('.bdg-dialog .bdg-all').click(); await wait(20);
        assert(ticks().every(x => x.checked) && Project.getData('playtest').badges.every(x => x), 'All');
        $('.bdg-dialog .bdg-none').click(); await wait(20);
        assert(ticks().every(x => !x.checked) && Emu.badges().every(x => !x), 'None');
        const t5 = ticks()[4]; t5.checked = true; t5.dispatchEvent(new Event('change')); await wait(20);
        assert(Emu.badges().map(Number).join('') === '00001000' && ticks()[4].checked, 'badge 5 alone: ' + Emu.badges().map(Number).join(''));
        const sp = Emu.playSpec({ g: 3, n: 0, x: 5, y: 5, flags: [0x123], clear: [B + 4] });
        assert(sp.flags.join() === [B + 4, 0x123].join() && sp.clear.join() === String(B + 4), "the badge's flag first, the step's own flags and clears after it: " + sp.flags);
        // the test ROM: one setflag (0x29) of badge 5 more than without badges (the game's own scripts have some too)
        const spec = { g: 3, n: 0, x: 10, y: 12, team: [{ sp: 6, lvl: 50 }] }, a = Emu.testRom(spec), b = Emu.testRom(Emu.playSpec(spec));
        const setflags = u => { let c = 0; for (let k = 0; k < u.length - 2; k++) if (u[k] === 0x29 && u[k + 1] === ((B + 4) & 255) && u[k + 2] === (B + 4) >> 8) c++; return c; };
        assert(setflags(b) === setflags(a) + 1, 'the start script does not set the badge flag: ' + setflags(a) + ' / ' + setflags(b));
      } finally { const bk = $('.bdg-dialog'); if (bk) bk.closest('.modal-back').remove(); Project.setData('playtest', JSON.parse(keep)); }
      return 'badge 5 = flag 0x' + (B + 4).toString(16);
    });
    // test ROMs for run_all.py (tests/badges.lua plays them in mGBA): with all badges / none, the player by the water with
    // a Pokémon that knows Surf, and the same spot with a level 100 Pokémon that knows only Splash in a wild battle
    await test('badges in the game: test ROMs with all / no badges, Surf by the water and a battle, every HM from the party menu and on the field (FireRed and Emerald)', async () => {
      const list = [], hmList = [], keepFr = R().u8.slice().buffer, keepPt = JSON.stringify(Project.getData('playtest', () => ({ random: true, team: [{ sp: 6, lvl: 50 }] })));
      const make = async tag => {
        const gm = G(), [mg, mn] = gm.isEmerald ? [0, 0] : [3, 0];          // Petalburg City / Pallet Town
        const s = shore(mg, mn); assert(s, tag + ': no square by the water');
        for (const all of [true, false]) {
          const pt = JSON.parse(keepPt); pt.badges = Array(8).fill(all); Project.setData('playtest', pt);
          const V = 0x40FC, at = { g: mg, n: mn, x: s.x, y: s.y };
          const battle = when => ({ team: [{ sp: 6, lvl: 100 }], moves: [[0, 0, 150], [0, 1, 0], [0, 2, 0], [0, 3, 0]], prepare: rr => {   // a wild battle once the variable is `when`
            const a = new Script.Asm(); Script.C.lockall(a); Script.C.setvar(a, V, when + 1); Script.C.wildbattle(a, 19, 2); Script.C.releaseall(a); Script.C.end(a);
            Script.addFrameScript(mg, mn, V, when, a.write().off);
          } });
          const specs = {
            surf: Object.assign({ team: [{ sp: 6, lvl: 50 }], moves: [[0, 0, 57]] }, at),
            obey: Object.assign(battle(0), at) };             // at once, as the map loads: the team still has the intro's trainer name -> traded
          if (!all) specs.own = Object.assign(battle(1), at);  // after the real Play from here start, when tests/badges.lua sets the variable
          for (const [mode, spec] of Object.entries(specs)) {
            const file = tag + '_' + mode + '_' + (all ? 'all' : 'none') + '.gba';
            await Host.writeFile(joinPath(out, 'badges', file), Emu.testRom(Emu.playSpec(spec)));
            list.push(Object.assign({ file, game: tag, mode, badges: all ? 1 : 0, face: s.face, ram: gm.ram, badgeFlag: gm.badgeFlag }, at));
          }
        }
        // every HM from the party menu (tests/hm.lua), in the player's room: indoors no HM can be used, so the game
        // answers either "needs a new badge" or "can't be used here". One ROM per set of badges: all, none, and
        // 2/4/6/8, 3/4/7/8, 5/6/7/8 - each badge is in its own mix of those three, so together they name the badge.
        // Then Cut, Rock Smash and Strength the other way, on the field: a tree left of the player, a rock above, a
        // boulder on the right (the game's own field scripts, as on its maps)
        const room = (() => {
          const [g, n] = gm.startMap, r = R(), m = MapsTab.api.loadMap(g, n);
          const busy = new Set([...m.events.obj, ...m.events.warp, ...m.events.coord].map(e => MapsTab.api.evXY(e).join(',')));
          const free = (x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h && !((r.r16(m.blocks + (y * m.w + x) * 2) >> 10) & 3) && !busy.has(x + ',' + y);
          let best = null;                                       // free: the square, left, up, right, two right (where the boulder goes), down
          for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if ([[0, 0], [-1, 0], [0, -1], [1, 0], [2, 0], [0, 1]].every(([dx, dy]) => free(x + dx, y + dy))) {
            const d = Math.abs(x - m.w / 2) + Math.abs(y - m.h / 2); if (!best || d < best.d) best = { g, n, x, y, d };
          }
          return best;
        })();
        assert(room, tag + ": no free square in the player's room");
        const FIELD = gm.isEmerald ? { cut: 0x082906BB, smash: 0x082907A6, strength: 0x082908BA } : { cut: 0x081BDF86, smash: 0x081BE07F, strength: 0x081BE190 };   // pret: EventScript_CutTree, _RockSmash, _StrengthBoulder
        const tpl = {};                                          // how the game's own maps show a tree, a rock and a boulder
        for (let g = 0; g < gm.mapGroups.length; g++) for (let n = 0; n < (gm.mapGroups[g] || []).length; n++) {
          const ev = R().ptr(gm.mapGroups[g][n] + 4); if (ev < 0) continue;
          for (const e of MapsTab.api.readEvents(ev).obj) for (const [k, a] of Object.entries(FIELD)) if (!tpl[k] && R().ptr(e.off + 16) === a - 0x08000000) tpl[k] = { gfx: R().u8[e.off + 1], mv: R().u8[e.off + 9] };
        }
        assert(tpl.cut && tpl.smash && tpl.strength, tag + ': no tree, rock or boulder on the maps ' + JSON.stringify(tpl));
        const field = [['cut', 'left', -1, 0, 15], ['smash', 'up', 0, -1, 249], ['strength', 'right', 1, 0, 70]].map(([kind, dir, dx, dy, mv]) =>
          ({ kind, dir, x: room.x + dx, y: room.y + dy, move: mv, name: Badges.HM_NAMES[Badges.hmOf(mv)], badge: Badges.badgeFor(mv) }));
        const objects = () => { for (const f of field) {        // in the test ROM (App.rom is the copy while testRom runs prepare)
          const e = MapsTab.api.addEvent(room.g, room.n, 'obj', f.x, f.y);
          App.rom.w8(e.off + 1, tpl[f.kind].gfx); App.rom.w8(e.off + 9, tpl[f.kind].mv); App.rom.wptr(e.off + 16, FIELD[f.kind] - 0x08000000);
        } };
        const hms = gm.isEmerald ? [15, 19, 57, 70, 148, 249, 127, 291] : [15, 19, 57, 70, 148, 249, 127];
        const tries = hms.map((mv, i) => ({ mon: i < 4 ? 0 : 1, pos: i % 4 + 1, move: mv, name: Badges.HM_NAMES[Badges.hmOf(mv)], badge: Badges.badgeFor(mv) }));
        const moves = hms.concat([0]).slice(0, 8).map((mv, i) => [i < 4 ? 0 : 1, i % 4, mv]);   // two Pokémon, four moves each
        for (const [set, on] of [['all', () => 1], ['none', () => 0], ['b0', k => k & 1], ['b1', k => k & 2], ['b2', k => k & 4]]) {
          const pt = JSON.parse(keepPt); pt.badges = Array.from({ length: 8 }, (_, k) => !!on(k)); Project.setData('playtest', pt);
          const file = tag + '_hm_' + set + '.gba', at = { g: room.g, n: room.n, x: room.x, y: room.y };
          await Host.writeFile(joinPath(out, 'badges', file), Emu.testRom(Emu.playSpec(Object.assign({ team: [{ sp: 6, lvl: 50 }, { sp: 6, lvl: 50 }], moves, prepare: objects }, at))));
          hmList.push(Object.assign({ file, game: tag, set, badges: pt.badges.map(b => b ? 1 : 0).join(''), ram: gm.ram, badgeFlag: gm.badgeFlag, tries, field,
            strengthFlag: gm.isEmerald ? 0x889 : 0x805 }, at));      // FLAG_SYS_USE_STRENGTH
        }
        return tag + ' ' + mg + '.' + mn + ' (' + s.x + ', ' + s.y + ') ' + s.face + ', ' + hms.length + ' HMs in ' + room.g + '.' + room.n + ' (' + room.x + ', ' + room.y + ')';
      };
      const done = [];
      try {
        done.push(await make('fr'));
        let b = null; try { b = await Host.readFile('Z:/Projects/Pokemon Editor/ROMs/Base/Pokemon - Emerald Version (USA, Europe).gba'); } catch (e) { /* not on this computer */ }
        if (b && b.length) {
          await App.load(b.slice().buffer, 'em.gba');
          const em = [15, 148, 249, 70, 57, 19, 291, 127].map(m => Badges.badgeFor(m)).join('');      // pret pokeemerald: Cut … Waterfall
          assert(em === '12345678', 'Emerald: the badge of each HM ' + em);
          done.push(await make('em'));
        }
      } finally {
        if (G().isEmerald) await App.load(keepFr, 'base.gba');
        Project.setData('playtest', JSON.parse(keepPt));
      }
      await Host.writeJSON(joinPath(out, 'badges', 'badges.json'), { roms: list });
      await Host.writeJSON(joinPath(out, 'badges', 'hm.json'), { roms: hmList });
      return (list.length + hmList.length) + ' ROMs: ' + done.join(', ');
    });
    }
    await test('graphics: characters & title', () => click('graphics', '🧍 Characters & title screen'));
    await test('text: scan the ROM', async () => { await click('text', 'Scan ROM for text', 6000); const n = +((document.getElementById('textCount') || {}).textContent || '0').split('/').pop().replace(/\D/g, ''); assert(n > 9000, 'only ' + n + ' strings'); return n + ' strings'; });
    await test('game check: no errors on the original game', () => { const res = Doctor.run(); const e = res.filter(x => x.sev === 'err'); assert(!e.length, e.length + ' errors: ' + e.slice(0, 2).map(x => x.msg).join('; ')); return res.length + ' notes'; });

    await test('story: a place on a tree is refused', () => {
      Project.setData('story', { format: 'ember-story-1', characters: [], chapters: [{ id: 'c', title: 'c', steps: [{ id: 'r', type: 'reach', g: 3, n: 0, x: 8, y: 0, blocks: [] }] }] });
      let msg = ''; try { StoryTab.apply(); } catch (e) { msg = e.message; }
      Project.resetData();
      assert(msg.includes('(8,0)'), 'applied anyway: ' + (msg || 'no error'));
    });
    await test('blocks: every block compiles and reads back', () => {
      const L = [{ op: 'say', text: 'Hello there!' }, { op: 'ask', text: 'Ready?', yes: [{ op: 'say', text: 'Great' }], no: [{ op: 'say', text: 'Oh' }] },
        { op: 'give_item', item: 13, qty: 2 }, { op: 'take_item', item: 13, qty: 1 }, { op: 'give_mon', sp: 25, lvl: 5, text: '' }, { op: 'heal' }, { op: 'shop', items: [13, 4] },
        { op: 'battle_wild', sp: 25, lvl: 5 }, { op: 'battle_trainer', trainer: 1, intro: 'Hi', defeat: 'Bye' }, { op: 'move', who: 'player', steps: [['up', 2], ['left', 1]], speed: 'normal' },
        { op: 'face', who: 'player', dir: 'down' }, { op: 'face_player' }, { op: 'emote', who: 'self', kind: '!' }, { op: 'wait', seconds: 1 }, { op: 'hide', who: 'self' }, { op: 'show', who: 'self' },
        { op: 'if_flag', flag: 0x3A0, then: [{ op: 'say', text: 'a' }], else: [] }, { op: 'if_item', item: 13, then: [], else: [{ op: 'say', text: 'b' }] },
        { op: 'set_flag', flag: 0x3A0 }, { op: 'clear_flag', flag: 0x3A0 }, { op: 'music', song: 0x12C }, { op: 'sound', se: 1 }, { op: 'fade', out: true }, { op: 'fade', out: false }, { op: 'warp', g: 3, n: 0, warp: 0 }];
      const missing = Object.keys(Blocks.DEFS).filter(k => !L.some(b => b.op === k)); assert(!missing.length, 'not tested: ' + missing.join(', '));
      const a = Script.compile(L, { kind: 'object', g: 3, n: 0, selfId: 1 }), w = a.write();
      // reading a script back gives its text (that is what "Write it with blocks" uses for old scripts)
      const nodes = Objects.analyze(w.off), back = Blocks.fromScript(w.off);
      assert(nodes && nodes.length, 'the compiled script cannot be read');
      assert(back.length && back[0].text === 'Hello there!', 'first line read back: ' + JSON.stringify(back[0]));
      Script.free(w.allocs);
      return w.allocs.reduce((n, [, k]) => n + k, 0) + ' bytes';
    });

    await test('objects: add and delete every kind', () => {
      const before = JSON.stringify(Object.fromEntries(Object.entries(events(3, 0)).map(([k, v]) => [k, v.length])));
      const added = [];
      for (const [tpl] of Objects.TEMPLATES) { const p = anyFree(3, 0); Objects.add(3, 0, tpl, p.x, p.y); added.push([Objects.KIND_OF[tpl], p]); }
      for (const [kind, p] of added.reverse()) { const i = events(3, 0)[kind].findIndex(e => { const [x, y] = xy(e); return x === p.x && y === p.y; }); assert(i >= 0, 'lost a ' + kind); MapsTab.api.deleteEvent(3, 0, kind, i); }
      const after = JSON.stringify(Object.fromEntries(Object.entries(events(3, 0)).map(([k, v]) => [k, v.length])));
      assert(before === after, before + ' → ' + after);
    });

    await test('story: every step type applies, and undo puts the maps back', () => {
      const snap = maps => maps.map(([g, n]) => { const r = R(), h = G().mapGroups[g][n], E = events(g, n);
        return [r.r32(h + 8), ...['obj', 'warp', 'coord', 'bg'].map(k => E[k].map(e => [...r.u8.subarray(e.off, e.off + ({ obj: 24, warp: 8, coord: 16, bg: 12 })[k])].join(',')).join('|'))].join('#'); });
      const brock = Objects.usage().trainerAt.get(414)[0];
      const maps = [[3, 0], [4, 0], [brock.g, brock.n]];
      const before = snap(maps), p = spot(3, 0), q = spot(3, 0, [[p.x, p.y]]);
      Project.setData('story', storyTemplate(p, q));
      const res = StoryTab.apply();
      assert(res.steps === 7, res.steps + ' steps instead of 7');
      assert(snap(maps).join() !== before.join(), 'nothing changed');
      const s = StoryTab.story(); s.chapters = [{ id: 'x', title: 'empty', steps: [] }]; s.characters = []; StoryTab.apply();
      const after = snap(maps);
      maps.forEach(([g, n], i) => assert(after[i] === before[i], 'map ' + g + '.' + n + ' differs after undo'));
      Project.resetData();
      return res.steps + ' steps';
    });
  }

  // chapter 1 of the test game (the same one the guide shows) + the first gym leader
  function storyTemplate(rivalAt, exitAt) {
    return { format: 'ember-story-1', characters: [{ g: 3, n: 0, localId: 1, lines: [{ after: null, text: 'I heard the professor is looking for a new trainer.' }, { after: 'exit', text: 'You left the village? Well done!' }] }],
      chapters: [{ id: 'c1', title: 'Chapter 1', steps: [
        { id: 'mom', type: 'talk', title: 'Talk to Mom', g: 4, n: 0, localId: 1, blocks: [{ op: 'say', text: 'Good morning! The professor is waiting.' }, { op: 'give_item', item: 13, qty: 1 }] },
        { id: 'arrive', type: 'scene', title: 'A scene outside', g: 3, n: 0, blocks: [{ op: 'emote', who: 'player', kind: '!' }, { op: 'say', text: 'What a nice day!' }] },
        { id: 'ask', type: 'choice', title: 'Ready?', g: 3, n: 0, localId: 2, question: 'Are you ready for your adventure?', yes: [
          { id: 'gift', type: 'talk', title: 'A gift', g: 3, n: 0, localId: 2, blocks: [{ op: 'say', text: 'Take this!' }, { op: 'give_item', item: 4, qty: 5 }],
            guard: { g: 3, n: 0, x: 13, y: 1, gfx: 19, text: 'Get the gift first!' } }] },
        { id: 'exit', type: 'reach', title: 'Leave the village', g: 3, n: 0, x: exitAt.x, y: exitAt.y, blocks: [{ op: 'say', text: 'The adventure begins!' }] },
        { id: 'rival', type: 'rival', title: 'Rival battle', g: 3, n: 0, newAt: { x: rivalAt.x, y: rivalAt.y }, name: 'RIVAL', team: [{ sp: 16, lvl: 5 }], intro: 'Let us battle!', defeat: 'You won...' },
      ] }, { id: 'c2', title: 'Badge 1', steps: [{ id: 'beat414', type: 'beat', trainer: 414, title: 'Beat the first gym leader', blocks: [{ op: 'say', text: 'The story goes on!' }] }] }] };
  }

  // ---------- part B: a project made with the wizard ----------
  async function partB() {
    const dir = joinPath(out, 'qa_game_' + lang);
    let romCrc = '';
    await test('wizard: create a game (' + lang + ')', async () => {
      await Wizard._test.run({ dir, name: lang === 'he' ? 'משחק בדיקה' : 'QA Game', language: lang, baseRom, prof: lang === 'he' ? 'אלון' : 'ALDER', starters: [152, 155, 158] });
      assert(Project.cur && Project.cur.dir === dir, 'the project did not open');
      if (lang === 'he') assert(Font.rtlStatus() === 'on', 'right-to-left is ' + Font.rtlStatus());
      romCrc = crc(R().u8);
      return romCrc;
    });
    if (!Project.cur) return;
    await test('project: build = what the editor shows', async () => {
      const r = await Project.build(); assert(r && r.out, 'no build');
      const b = await Host.readFile(r.out); const c = crc(b);
      assert(c === crc(R().u8), 'out/game.gba ' + c + ' but the editor has ' + crc(R().u8));
      return c;
    });
    await test('project: building twice gives the same file', async () => {
      const a = await Host.readFile((await Project.build()).out), b = await Host.readFile((await Project.build()).out);
      assert(crc(a) === crc(b), crc(a) + ' vs ' + crc(b));
    });
    await test('project: an edit survives save and reopen', async () => {
      const t = G().offsets.trainers + 414 * 40; R().w8(t + 2, 0x5A);   // the music byte of the first leader
      const want = crc(R().u8); await Project.save(true);
      R().dirty = false; await Project.open(dir);
      assert(crc(R().u8) === want, 'reopened ' + crc(R().u8) + ', saved ' + want);
    });
    let story = null;
    await test('story: apply, save and reopen', async () => {
      const p = spot(3, 0), q = spot(3, 0, [[p.x, p.y]]);
      Project.setData('story', storyTemplate(p, q));
      const res = StoryTab.apply(); story = StoryTab.story();
      const want = crc(R().u8); await Project.save(true); R().dirty = false; await Project.open(dir);
      assert(crc(R().u8) === want, 'the story did not survive reopening');
      assert(StoryTab.story().applied, 'story.json lost');
      return res.steps + ' steps, variable 0x' + res.stageVar.toString(16);
    });
    if (lang !== 'en' || !story) return;
    await test('story: one test ROM per step', async () => {
      const s = StoryTab.story(), nodes = StoryTab.flatten(s), team = battleTeam(), steps = [];
      for (const nd of nodes) {
        const st = nd.st, base = { id: st.id, type: st.type, stageVar: s.stageVar, stage: nd.stage, team, flags: nd.cond && nd.cond.set ? [nd.cond.flag] : [] };
        let g = st.g, n = st.n, target = null;
        if (st.type === 'beat') { const at = Objects.usage().trainerAt.get(st.trainer)[0]; g = at.g; n = at.n; target = events(g, n).obj[at.i]; }
        else if (['talk', 'choice', 'rival'].includes(st.type)) target = objOf(g, n, st.localId != null ? st.localId : st.createdId);
        const variants = [];
        if (target) {
          const [tx, ty] = xy(target), b = beside(g, n, tx, ty); assert(b, st.id + ': no free square next to ' + tx + ',' + ty);
          if (st.type === 'choice') variants.push({ key: 'A', expect: nd.nextYes, flag: [st.flag, 1], suffix: '_yes' }, { key: 'B', expect: nd.nextNo, flag: [st.flag, 0], suffix: '_no' });
          else variants.push({ key: 'A', expect: nd.next, flag: st.type === 'beat' && st.trainer === 414 ? [0x820, 1] : null });
          for (const v of variants) steps.push(Object.assign({}, base, { g, n, x: b.x, y: b.y, face: b.face, arrive: 'spot', key: v.key, expect: v.expect, flag: v.flag, still: target.off, target: [R().u8[target.off], tx, ty], file: st.id + (v.suffix || '') + '.gba' }));
        } else if (st.type === 'reach') {
          const b = beside(g, n, st.x, st.y); assert(b, 'reach: no free square next to the spot');
          steps.push(Object.assign({}, base, { g, n, x: b.x, y: b.y, walk: b.face, arrive: 'spot', key: 'A', expect: nd.next, file: st.id + '.gba' }));
        } else if (st.type === 'scene') {
          const p = anyFree(g, n); steps.push(Object.assign({}, base, { g, n, x: p.x, y: p.y, arrive: 'map', key: 'A', expect: nd.next, file: st.id + '.gba' }));
        }
      }
      for (const sp of steps) {
        const keep = R().u8.slice();
        if (sp.still) R().w8(sp.still + 9, 8);                 // the person stands still (only in this test ROM)
        const bytes = Emu.testRom({ g: sp.g, n: sp.n, x: sp.x, y: sp.y, team: sp.team, story: { stageVar: sp.stageVar, stage: sp.stage }, flags: sp.flags });
        R().u8.set(keep);
        await Host.writeFile(joinPath(out, 'steps', sp.file), bytes);
        delete sp.still;
      }
      await Host.writeJSON(joinPath(out, 'steps', 'steps.json'), { team, steps });
      window.__testSteps = steps;
      return steps.length + ' step ROMs, team species ' + team[0].sp;
    });
    // the game's own story: skip "Oak stops you", and put a step between the starter and the rival battle
    await test('game story: skip a moment, a step the rival waits for', async () => {
      const m = StoryMap.get(true);
      const grass = m.beats.find(b => b.named && b.rank === 0), starter = m.beats.find(b => b.named && b.rank === 2), rival = m.beats.find(b => b.named && b.rank === 3);
      assert(grass && starter && rival, 'the moments of Pallet Town were not found');
      const s = StoryTab.story();
      s.original = { skip: [grass.id] };
      s.chapters.push({ id: 'qa_after_starter', title: 'After the starter', anchor: starter.id, holds: rival.id,
        steps: [{ id: 'aide', type: 'talk', title: 'Talk to the aide', g: 4, n: 3, localId: 1, blocks: [{ op: 'say', text: 'Your rival is waiting for you!' }] }] });
      StoryTab.apply();
      const Vk = StoryTab.story().lineVars.qa_after_starter, team = window.__testSteps[0].team, out2 = [];
      assert(Vk, 'no variable for the new line');
      // stepping on Oak's spot: the story moves on at once, without the scene
      const gp = grass.events[0].places[0].xy, gb = beside(3, 0, gp[0], gp[1]);
      out2.push({ id: 'skip_grass', type: 'skip', file: 'skip_grass.gba', g: 3, n: 0, x: gb.x, y: gb.y, walk: gb.face, arrive: 'spot', key: 'A', stageVar: 0x4055, expect: 1, within: 150, vars: [], flags: [] });
      // after the starter: the rival does not come while the new step is not done…
      const rp = rival.events[0].places[0], rb = beside(4, 3, rp.xy[0], rp.xy[1]), after = [[0x4055, 3], [0x4031, 0]];
      out2.push({ id: 'gate_wait', type: 'wait', file: 'gate_wait.gba', g: 4, n: 3, x: rb.x, y: rb.y, walk: rb.face, arrive: 'spot', key: 'A', stageVar: 0x4055, expect: 3, stay: 900, vars: after.concat([[Vk, 0]]), flags: [0x828] });
      // …the new step works…
      const aide = objOf(4, 3, 1), [ax, ay] = xy(aide), ab = beside(4, 3, ax, ay);
      out2.push({ id: 'gate_step', type: 'talk', file: 'gate_step.gba', g: 4, n: 3, x: ab.x, y: ab.y, face: ab.face, arrive: 'spot', key: 'A', stageVar: Vk, expect: 1, still: aide.off, target: [1, ax, ay], vars: after.concat([[Vk, 0]]), flags: [0x828] });
      // …and then the rival battle comes
      out2.push({ id: 'gate_go', type: 'rival', file: 'gate_go.gba', g: 4, n: 3, x: rb.x, y: rb.y, walk: rb.face, arrive: 'spot', key: 'A', stageVar: 0x4055, expect: 4, vars: after.concat([[Vk, 1]]), flags: [0x828] });
      for (const sp of out2) {
        const keep = R().u8.slice();
        if (sp.still) R().w8(sp.still + 9, 8);
        const bytes = Emu.testRom({ g: sp.g, n: sp.n, x: sp.x, y: sp.y, team, vars: sp.vars, flags: sp.flags });
        R().u8.set(keep); delete sp.still;
        await Host.writeFile(joinPath(out, 'steps', sp.file), bytes);
      }
      window.__testSteps = window.__testSteps.concat(out2);
      await Host.writeJSON(joinPath(out, 'steps', 'steps.json'), { team, steps: window.__testSteps });
      return out2.length + ' ROMs, line variable 0x' + Vk.toString(16);
    });
  }

  async function run(q) {
    lang = q.get('lang') || 'en'; out = q.get('out'); baseRom = q.get('rom');
    try {
      if (q.get('part') !== 'B') await partA();
      if (q.get('part') !== 'A') await partB();
    } catch (e) { results.push({ name: 'suite', ok: false, msg: e.message }); }
    window.__testDone = { results, steps: window.__testSteps || [] };
  }
  return { run };
})();
