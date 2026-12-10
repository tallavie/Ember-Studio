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
  let lang = 'en', out = '', baseRom = '', only = null;      // only: ?grep=… runs just the tests whose name matches (and the ROM loading)

  // ---------- capturing problems ----------
  window.addEventListener('error', e => errors.push('error: ' + e.message));
  window.addEventListener('unhandledrejection', e => errors.push('rejection: ' + (e.reason && e.reason.message || e.reason)));
  const cerr = console.error; console.error = (...a) => { errors.push('console: ' + a.map(x => x && x.message || String(x)).join(' ')); cerr.apply(console, a); };
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.classList && n.classList.contains('err')) errors.push('toast: ' + n.textContent); })
    .observe(document.getElementById('toasts'), { childList: true });
  window.ask = async () => true;                         // no questions while testing
  if (typeof HackScan !== 'undefined') HackScan.cache.on = false;   // every test reads the ROM again, never a kept result

  async function test(name, fn) {
    if (only && !only.test(name) && name !== 'load the base ROM') return;
    // a change made outside a History step becomes a step on the next tick; in the app there is always one between two
    // clicks, so the next test starts the way a user would: with that step already closed
    if (typeof History !== 'undefined' && History.flush) History.flush();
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

  // ---------- tiny patch writers, to test the readers in js/patchfmt.js ----------
  function beatNum(out, v) { for (;;) { const x = v % 128; v = Math.floor(v / 128); if (v === 0) { out.push(0x80 | x); break; } out.push(x); v--; } }
  function push32(out, v) { out.push(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, v >>> 24); }
  function encUPS(a, b) {
    const o = [0x55, 0x50, 0x53, 0x31]; beatNum(o, a.length); beatNum(o, b.length); let last = 0;
    for (let i = 0; i < b.length; i++) {
      if (((a[i] || 0) ^ b[i]) === 0) continue;
      beatNum(o, i - last); while (i < b.length && ((a[i] || 0) ^ b[i])) { o.push((a[i] || 0) ^ b[i]); i++; } o.push(0); last = i + 1;
    }
    push32(o, PatchFmt.crc32(a)); push32(o, PatchFmt.crc32(b)); push32(o, PatchFmt.crc32(Uint8Array.from(o))); return Uint8Array.from(o);
  }
  function encBPS(a, b) {
    const o = [0x42, 0x50, 0x53, 0x31]; beatNum(o, a.length); beatNum(o, b.length); beatNum(o, 0);
    for (let i = 0; i < b.length;) {
      const same = j => j < a.length && a[j] === b[j]; let j = i; const s = same(i);
      while (j < b.length && same(j) === s) j++;
      beatNum(o, (j - i - 1) * 4 + (s ? 0 : 1)); if (!s) for (let k = i; k < j; k++) o.push(b[k]); i = j;
    }
    push32(o, PatchFmt.crc32(a)); push32(o, PatchFmt.crc32(b)); push32(o, PatchFmt.crc32(Uint8Array.from(o))); return Uint8Array.from(o);
  }
  function encVCD(a, b) {                                // one window: COPY from the base where equal, ADD where not
    const vn = v => { const r = [v & 0x7F]; v = Math.floor(v / 128); while (v) { r.unshift(0x80 | (v & 0x7F)); v = Math.floor(v / 128); } return r; };
    const data = [], inst = [], addr = [];
    for (let i = 0; i < b.length;) {
      const same = j => j < a.length && a[j] === b[j]; let j = i; const s = same(i);
      while (j < b.length && same(j) === s) j++;
      if (s) { inst.push(19, ...vn(j - i)); addr.push(...vn(i)); } else { inst.push(1, ...vn(j - i)); for (let k = i; k < j; k++) data.push(b[k]); }
      i = j;
    }
    const body = [...vn(b.length), 0, ...vn(data.length), ...vn(inst.length), ...vn(addr.length), ...data, ...inst, ...addr];
    return Uint8Array.from([0xD6, 0xC3, 0xC4, 0, 0, 1, ...vn(a.length), ...vn(0), ...vn(body.length), ...body]);
  }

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
    await test('ROM report: the clean game, every table found twice', async () => {
      const r = HackScan.scan(R());
      assert(r.id.clean && r.family.kind === 'clean', 'not seen as the clean game: ' + r.id.crc + ' ' + r.family.kind);
      const weak = Object.values(r.tabs).filter(t => t.conf !== 'high').map(t => t.key);
      assert(!weak.length, 'not sure about: ' + weak.join(', '));
      assert(r.tabs.speciesNames.count === 412 && r.tabs.items.count === 375 && r.tabs.trainers.count === 743, 'wrong counts');
      // a binary hack that moved a table: the code's pointers lead to the new place
      const rom = new Rom(R().u8.slice().buffer, 'hack.gba'), w = r.tabs.wild, n = 20 * (w.count + 1), to = 0xF00000;
      rom.write(to, R().u8.subarray(w.off, w.off + n));
      for (const ref of Gen3Symbols.BPRE1.tables.wild[2]) rom.wptr(ref, to);
      const h2 = HackScan.scan(rom);
      assert(h2.family.kind === 'binary' && h2.tabs.wild.off === to && h2.tabs.wild.conf === 'high' && h2.tabs.wild.moved, 'moved table not followed');
      return Object.keys(r.tabs).length + ' tables';
    });
    await test("the game's code: functions found, a table moved, a function replaced", async () => {
      const c = CodeScan.run(R(), 'BPRE1');
      assert(c && c.summary.same === c.summary.total && c.summary.total > 200, 'the clean game: not every function in its place');
      // a binary hack moves the items: every function that reads them now points at the new place
      const sigs = CodeSigs.BPRE1, to = 0xF00000, it = Gen3Symbols.BPRE1.tables.items;
      const rom = new Rom(R().u8.slice().buffer, 'moved.gba'); rom.write(to, R().u8.subarray(it[0], it[0] + it[1]));
      for (const s of sigs) for (const [slot, tk, add] of s[8]) if (tk === 'items') rom.wptr(s[1] + slot, to + add);
      const t = HackScan.scan(rom).tabs.items;
      assert(t.off === to && t.conf === 'high' && t.src.includes('reader') && t.reader.n === t.reader.of, 'moved items not followed: ' + t.off.toString(16));
      // a hack replaces the function that reads the level-up moves with a jump to its own code
      const hk = new Rom(R().u8.slice().buffer, 'hooked.gba'), at = 0x43DE8;
      hk.w16(at, 0x4800); hk.w16(at + 2, 0x4700); hk.w32(at + 4, 0x08F00001);
      const c2 = CodeScan.run(hk, 'BPRE1'), f = c2.funcs.find(x => x.name === 'GetLevelUpMovesBySpecies');
      assert(f.status === 'replaced' && f.target === 0xF00000, 'the jump was not seen: ' + f.status);
      const keep = App.game; App.game = Game.detect(hk);
      try { assert(App.game.access === 'edit' && App.locked('pokemon') && !App.locked('items'), 'the Pokémon tab should lock, items not'); }
      finally { App.game = keep; }
      // the same for the TM/HM compatibility (a table the tab reads at its official address)
      const tm = new Rom(R().u8.slice().buffer, 'hooked2.gba'), at2 = CodeSigs.BPRE1.find(s => s[0] === 'CanMonLearnTMHM')[1];
      tm.w16(at2, 0x4800); tm.w16(at2 + 2, 0x4700); tm.w32(at2 + 4, 0x08F00001);
      App.game = Game.detect(tm);
      try { assert(App.game.replacedReaders.has('tmCompat') && App.locked('pokemon') && !App.locked('moves'), 'TM/HM: the Pokémon tab should lock'); }
      finally { App.game = keep; }
      // the expansion's own header
      const x = new Uint8Array(0x400); x.set([0x52, 0x48, 0x48, 0x45, 0x58, 0x50, 1, 16, 3, 1, 0x59, 3, 0x28, 6, 0x4D, 1, 0x6C, 0xBB, 0xD7, 8, 0x85, 3, 20, 0], 0x204);
      const rh = HackScan.rhh(new Rom(x.buffer, 'x.gba'));
      assert(rh && rh.version === '1.16.3' && rh.species === 1576 && rh.moves === 857 && rh.abilities === 333 && rh.items === 901 && rh.itemNameLen === 20, 'RHH header');
      return c.summary.total + ' functions, ' + c.ms + ' ms';
    });
    await test('pokeemerald-expansion: read with the layout of its version', async () => {
      const files = [['Z:/Projects/Pokemon Editor/ROMs/Hacks/gen3evolved-v1.0.26.gba', '1.16.3', 1576], ['Z:/Projects/Pokemon Editor/ROMs/Hacks/tagteamtrialsv2.0.3.gba', '1.17.0', 1573]];
      let n = 0;
      for (const [p, v, count] of files) {
        let b = null; try { b = await Host.readFile(p); } catch (e) { /* not on this computer */ }
        if (!b || !b.length) continue;
        const rom = new Rom(b.slice().buffer, 'exp.gba'), g = Game.detect(rom), e = g.exp;
        assert(g.access === 'view' && e && e.version === v && e.species && e.moves && e.items && e.abilities, v + ': a part did not check');
        const L = Game.lists(rom, g), m = Expansion.mon(rom, e, 1), mv = Expansion.move(rom, e, 85);
        assert(L.species.length === count && L.species[25] === 'Pikachu' && L.moves[85] === 'Thunderbolt' && L.abilities[1] === 'Stench', v + ': names');
        assert(m.stats.join() === '45,49,49,65,65,45' && m.evolutions[0].target === 2 && mv.power === 90 && mv.type === 14, v + ': Bulbasaur / Thunderbolt');
        n++;
      }
      return n ? n + ' games' : 'no expansion game on this computer (skipped)';
    });
    await test('an engine upgrade (CFRU): its moved pictures, its counts, its own layouts', async () => {
      let b = null; try { b = await Host.readFile('Z:/Projects/Pokemon Editor/ROMs/Hacks/MINAMON_ WanWan Version (1.8.12).gba'); } catch (e) { /* not on this computer */ }
      if (!b || !b.length) return 'MINAMON not on this computer (skipped)';
      const rom = new Rom(b.slice().buffer, 'cfru.gba'), g = Game.detect(rom), o = g.offsets, X = g.engineLayout;
      assert(g.access === 'view' && g.scan.family.kind === 'binary-engine', 'family');
      // the picture tables have a copied entry and 27 old Unown slots out of tag order: still found, not the official address
      assert(o.frontPics === 0x19B3070 && o.pals === 0x19C70A0 && g.scan.tabs.frontPics.count === 1268, 'pictures ' + o.frontPics.toString(16));
      assert(g.speciesCount === 1268 && g.movesCount === 905 && g.typesCount === 24, 'counts ' + [g.speciesCount, g.movesCount, g.typesCount]);
      assert(o.learnsets === -1 && o.evolutions === -1 && X && X.learnsetWidth === 3 && X.evoSlots === 16, 'engine layouts');
      const p = rom.ptr(X.learnsets + 1000 * 4), ev = X.evolutions + 1 * 128;
      assert(rom.r16(p + 3) === 327 && rom.r16(ev + 4) === 2 && rom.r16(ev + 2) === 15, 'Hakamo-o / species 1');
      return '1268 Pokémon, 3-byte level-up moves, 16 evolutions each';
    });
    await test('every FireRed / LeafGreen version, and view-only ROMs', async () => {
      const g = Game.detect(R());
      assert(g.access === 'edit' && g.from11(0x245F50) === 0x245F50, 'the clean game is not editable as itself');
      // FireRed 1.0: the editor's 1.1 addresses moved the way the pret symbol files say
      const u = R().u8.slice(); u[0xBC] = 0; const g0 = Game.detect(new Rom(u.buffer, 'rev0.gba')), S = Gen3Symbols.BPRE0.tables;
      assert(g0.from11(0x245F50) === S.speciesNames[0] && g0.from11(0x23EB38) === S.trainers[0] && g0.from11(0x3DB098) === S.items[0], 'FireRed 1.0 addresses');
      // a ROM open for viewing only: nothing is written, and a tab whose table is missing says so
      const ro = new Rom(R().u8.slice(0, 0x1000).buffer, 'ro.gba'); ro.readOnly = true; let threw = false;
      const keepToast = window.toast; window.toast = () => {};          // the "view only" message is expected here
      try { ro.w8(0x200, 0x55); } catch (e) { threw = true; } finally { window.toast = keepToast; }
      assert(threw && ro.u8[0x200] === R().u8[0x200] && !ro.dirty, 'a view-only ROM was changed');
      const keep = App.game; App.game = Object.assign({}, keep, { access: 'view', offsets: Object.assign({}, keep.offsets, { items: -1 }) });
      try { assert(App.locked('items') && !App.locked('maps') && App.locked('hebrew'), 'tab locks'); } finally { App.game = keep; }
      return '1.0: ' + Gen3Symbols._shift.BPRE0.length + ' shifts';
    });
    await test('patch files: IPS, UPS, BPS and xdelta give back the same ROM', async () => {
      const a = R().u8.slice(0, 0x40000), b = a.slice();
      for (let i = 0x1000; i < 0x1100; i++) b[i] ^= 0x5A;
      b.fill(7, 0x20000, 0x20400); const big = new Uint8Array(0x40800); big.set(b); big.fill(9, 0x40000); 
      const enc = { ups: encUPS, bps: encBPS, vcdiff: encVCD };
      for (const [f, fn] of Object.entries(enc)) {
        const p = fn(a, big), r = PatchFmt.apply(a, p);
        assert(PatchFmt.detect(p) === f, f + ': not detected');
        assert(r.data.length === big.length && r.data.every((x, i) => x === big[i]), f + ': different bytes');
        if (f !== 'vcdiff') { assert(r.srcOk && r.dstOk, f + ': checksums'); assert(PatchFmt.needs(p).srcCrc === PatchFmt.hex8(PatchFmt.crc32(a)), f + ': base CRC'); }
      }
      const rom = new Rom(a.slice().buffer, 'x.gba'); rom.write(0x3000, Uint8Array.from([1, 2, 3])); rom.u8.fill(4, 0x8000, 0x8100);
      const ips = rom.makeIPS(), r = PatchFmt.apply(a, ips);
      assert(PatchFmt.detect(ips) === 'ips' && r.data.every((x, i) => x === rom.u8[i]), 'ips: different bytes');
      return 'ok';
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
    await test('maps: the world view is the maps screen, its map list opens inside maps on their own and the world again', async () => {
      MapsTab.api.openWorld(); await wait(1200);           // (the test before ends on Blocks & tiles)
      assert(document.querySelector('.wv-maplist') && document.querySelectorAll('#main > .tabs button').length === 2, 'the world view with its map list, no map editor tab');
      const pick = async k => { const s = document.querySelector('.wv-maplist'); s.value = k; s.dispatchEvent(new Event('change')); await wait(900); };
      await pick('1.3'); const W = WorldTab._test.S;
      assert(WorldTab.active() === '1.3' && W.list.length >= 1 && W.list.every(p => p.k !== '3.0'), 'Mt. Moon on its own');
      await pick('3.0'); assert(WorldTab.active() === '3.0' && W.list.length > 10, 'the outside world again: ' + W.list.length + ' maps');
      MapsTab.api.open(3, 0, { kind: 'obj', i: 0 }); await wait(900);
      assert(W.mode === 'events' && W.selEv && W.selEv.i === 0, 'an object from another screen is selected');
      return W.list.length + ' maps in the world';
    });
    await test('world view: no warnings on the original game', async () => {
      MapsTab.api.openWorld(); await wait(1500);
      const w = (document.getElementById('wv-warn') || {}).textContent || '';
      assert(!w.trim(), w);
    });
    const click = async (tab, label, ms = 500) => { App.show(tab); await wait(300); const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes(T(label))); assert(b, 'no button ' + label); b.click(); await wait(ms); };
    await test('pokemon: the place opens on all of them; Starters & gifts from ⋯, Board goes back', async () => {
      PokemonTab.select(6); App.show('home'); await wait(200);
      $('.gb-place[data-tab=pokemon]').click(); await wait(400);
      assert($('.bd-all') && PokemonTab.sel === null, 'the Game board opens all of them');
      PokemonTab.select(6); App.show('pokemon'); await wait(300);
      assert($('.bd-node') && PokemonTab.sel === 6, 'a link still opens one');
      $('#nav [data-tab=pokemon]').click(); await wait(400);
      assert($('.bd-all'), 'the areas pill opens all of them');
      $$('#ctxpill button').find(x => x.textContent.trim() === '⋯').click(); await wait(100);
      const b = $$('button').find(x => x.textContent.includes(T('Starters & gift Pokémon'))); assert(b, 'no Starters & gift Pokémon under ⋯'); b.click(); await wait(500);
      assert($('.cols.mon2') && !$('#ctxpill [data-view=card].on') && $('.bd-ladder-fixed'), 'the place: Board not lit, a ladder');
      $('#ctxpill [data-view=card]').click(); await wait(400);
      assert($('.bd-all'), 'Board goes back to all of them');
      App.show('home');
    });
    await test('trainers: the place opens on the board of all trainers; the rival is one tile, lit, found by any battle; a click opens him, the ladder comes back', async () => {
      const A = TrainersTab._api, f0 = A.filter;
      try {
        TrainersTab.select(89); App.show('home'); await wait(200);
        $('.gb-place[data-tab=trainers]').click(); await wait(500);
        assert($('.bd-trs') && TrainersTab.view === 'all' && TrainersTab.sel === null, 'the Game board opens all of them');
        const tiles = $$('.bd-trs .bd-tt:not(.free)').length, free = $$('.bd-trs .bd-tt.free').length;
        assert(tiles > 400 && free > 50, tiles + ' trainers, ' + free + ' free slots');
        const heads = $$('.bd-trs .bd-abh b').map(x => x.textContent), subs = $$('.bd-trs .bd-abh').map(x => x.textContent);
        assert(heads[0] === Tf('Badge {n}', { n: 1 }) && heads.filter(x => x.startsWith(Tf('Badge {n}', { n: '' }).trim())).length === 8 && /BROCK/.test(subs[0]), 'eight badges, Brock first: ' + heads.join(' | '));
        assert(subs.findIndex(x => /KOGA/.test(x)) < subs.findIndex(x => /SABRINA/.test(x)) && /GIOVANNI/.test(subs[7]), 'Koga before Sabrina, Giovanni last');
        const rival = TrsBoard.people.filter(x => x.slots.includes(432));
        assert(rival.length === 1 && rival[0].n === 9 && rival[0].slots.length === 27 && $$('.bd-tt[data-tr="326"]').length === 1, 'the rival is one tile');
        assert($('.bd-tt[data-tr="326"]').classList.contains('hit') && $('.bd-tt[data-tr="326"]').closest('.bd-tg').dataset.sec === String(R().u8[App.game.mapGroups[A.battleMaps(326)[0].g][A.battleMaps(326)[0].n] + 20]), 'lit on the maps, at his first battle');
        const find = $('#ctxpill .ctx-find'); find.value = '#435'; find.dispatchEvent(new Event('input')); await wait(100);
        assert($$('.bd-tt.hit').map(x => x.dataset.tr).join() === '326', 'a later battle finds the same tile');
        find.value = ''; find.dispatchEvent(new Event('input'));
        $('#ctxpill [data-filter=leader]').click(); await wait(100);
        assert($$('.bd-tt.hit').length === 13 && $$('.bd-tt.hit.k-leader').length === 8, 'the leaders and the Elite Four: ' + $$('.bd-tt.hit').length);
        $('#ctxpill [data-filter=map]').click(); await wait(100);
        const s0 = JSON.stringify(TrsBoard.board.state()), te = $('.bd-tt[data-tr="326"]'), r = te.getBoundingClientRect(), o = { bubbles: true, clientX: r.left + 10, clientY: r.top + 10 };
        te.dispatchEvent(new PointerEvent('pointerdown', o)); te.dispatchEvent(new MouseEvent('click', o)); await wait(400);
        assert(TrainersTab.view === 'board' && TrainersTab.sel === 326 && $('.bd-meet'), 'a click opens his board');
        $$('.bd-ladder .bd-step').find(x => x.textContent === T('All trainers')).click(); await wait(400);
        assert(TrainersTab.view === 'all' && JSON.stringify(TrsBoard.board.state()) === s0, 'the ladder comes back to all of them, where it was');
        TrainersTab.select(89); App.show('trainers'); await wait(300);
        $('#nav [data-tab=trainers]').click(); await wait(400);
        assert(TrainersTab.view === 'all', 'the areas pill opens all of them');
      } finally { A.setFilter(f0); App.show('home'); }
      return 'all trainers';
    });
    await test('items and shops: the place opens on all the items, by pocket; the callout says where an item comes from; Highlight and Find; a click opens its card, the ladder comes back; all the shops in the story\'s order, Find by item, a click opens the shop', async () => {
      const A = ItemsTab._api, find = v => { const f = $('#ctxpill .ctx-find'); f.value = v; f.dispatchEvent(new Event('input')); };
      const press = (el, x = 8) => { const r = el.getBoundingClientRect(), o = { bubbles: true, clientX: r.left + x, clientY: r.top + x }; el.dispatchEvent(new PointerEvent('pointerdown', o)); el.dispatchEvent(new MouseEvent('click', o)); };
      const step = name => $$('.bd-ladder .bd-step').find(x => x.textContent === T(name));
      try {
        ItemsTab.select(13); App.show('home'); await wait(200);
        $('.gb-place[data-tab=items]').click(); await wait(500);
        assert($('.bd-its') && ItemsTab.itemView === 'all' && ItemsTab.sel === null, 'the Game board opens all the items');
        const heads = $$('.bd-its .bd-abh b').map(x => x.textContent);
        assert(heads.join('|') === ['Items', 'Key items', 'Poké Balls', 'TMs & HMs', 'Berries'].map(x => T(x)).join('|'), 'the pockets in the bag\'s order: ' + heads.join(' | '));
        assert($$('.bd-itt').length > 300 && $('.bd-tg[data-kind=med] .bd-itt[data-it="13"]') && $('.bd-tg[data-kind=stone] .bd-itt[data-it="95"]'), 'POTION with the medicine, FIRE STONE with the stones');
        $('.bd-itt[data-it="262"]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); await wait(50);
        const c = $('.bd-icall:not([hidden])');
        assert(c && c.textContent.includes('OLD ROD') && c.textContent.includes(T('Given on')) && c.textContent.includes('VERMILION CITY'), 'the callout: the OLD ROD is given in Vermilion');
        $('.bd-itt[data-it="290"]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); await wait(50);
        assert($('.bd-icall:not([hidden])').textContent.includes('DRAGON CLAW'), 'TM02 teaches DRAGON CLAW');
        $('#ctxpill button.dd').click(); await wait(50);
        $$('.bd-menu .mi').find(x => x.textContent.includes(T('Sold in shops'))).click(); await wait(100);
        const sold = new Set(A.shops().flatMap(s => s.items)).size;
        assert($$('.bd-itt.hit').length === sold && $('.bd-itt[data-it="4"]').classList.contains('hit'), 'Sold in shops lights the ' + sold + ' items on a shelf');
        $('#ctxpill button.dd').click(); await wait(50); $$('.bd-menu .mi')[0].click(); await wait(50);
        find('potion'); await wait(50);
        assert($$('.bd-itt.hit').map(x => x.dataset.it).join() === '13,20,21,22', 'Find: the four potions');
        find(''); await wait(50);
        const s0 = JSON.stringify(ItemsBoard.board.state());
        press($('.bd-itt[data-it="13"]')); await wait(400);
        assert(ItemsTab.sel === 13 && $('.tr-card') && step('Item').classList.contains('on'), 'a click opens its card, the ladder under it');
        step('All items').click(); await wait(400);
        assert(ItemsTab.itemView === 'all' && JSON.stringify(ItemsBoard.board.state()) === s0, 'the ladder comes back to all the items, where they were');
        // all the shops
        $$('#ctxpill button').find(x => x.textContent.trim() === T('Shops')).click(); await wait(400);
        assert($('.bd-shs') && ItemsTab.shopView === 'all' && ItemsTab.selShop === null && $$('.bd-shc').length === A.shops().length, 'Show: Shops opens all the shops');
        const towns = $$('.bd-shs .bd-tgh').map(x => x.textContent);
        assert(towns[0] === 'VIRIDIAN CITY' && towns.indexOf('PEWTER CITY') === 1 && towns.indexOf('CELADON CITY') < towns.indexOf('FUCHSIA CITY'), 'the towns in the story\'s order: ' + towns.slice(0, 6).join(', '));
        find('ultra ball'); await wait(50);
        const hits = $$('.bd-shc.hit').map(x => +x.dataset.shop);
        assert(hits.length && hits.length === A.shops().filter(s => s.items.includes(2)).length && $$('.bd-shc.hit .bd-shi:not(.dimi)').every(x => x.dataset.it === '2'), 'Find an item: the ' + hits.length + ' shops that sell it, the item lit on their shelves');
        find(''); await wait(50);
        const s1 = JSON.stringify(ShopsBoard.board.state());
        press($('.bd-shc[data-shop="3"]'), 30); await wait(400);
        assert(ItemsTab.selShop === 3 && $('.bd-node[data-shop="3"]'), 'a click opens the shop\'s board');
        step('All shops').click(); await wait(400);
        assert(ItemsTab.shopView === 'all' && JSON.stringify(ShopsBoard.board.state()) === s1, 'its ladder comes back to all the shops');
        $$('#ctxpill button').find(x => x.textContent.trim() === T('Items')).click(); await wait(400);
        assert(ItemsTab.itemView === 'all' && $('.bd-its'), 'Show: Items comes back to all the items');
      } finally { try { find(''); } catch (e) { /* */ } App.show('home'); }
      return 'all items, all shops';
    });
    await test('History panel: a workbench and a board make room for it, the ladder sits in the middle of what is left; its edge drags, double-click gives the usual width', async () => {
      const rtl = getComputedStyle(document.body).direction === 'rtl', side = () => $('#sidepanel').getBoundingClientRect();
      const beside = el => { const r = el.getBoundingClientRect(); return rtl ? r.left >= side().right - 1 : r.right <= side().left + 1; };
      try {
        App.show('music'); for (let i = 0; i < 50 && !$('.wb'); i++) await wait(100);
        Frame.openSide('history'); await wait(200);
        assert($('.wb') && beside($('.wb')), 'the workbench is beside the panel');
        TrainersTab.select(89); App.show('trainers'); await wait(400);
        const v = $('.bd-view').getBoundingClientRect(), l = $('.bd-ladder').getBoundingClientRect();
        assert(beside($('.bd-view')) && Math.abs((l.left + l.right) / 2 - (v.left + v.right) / 2) < 3, 'the board beside it, its ladder in the middle');
        const g = $('#sidepanel .sp-grip'), gr = g.getBoundingClientRect(), y = gr.top + 100, x0 = gr.left + 3, x1 = x0 + (rtl ? -60 : 60);
        const pe = (type, x) => g.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: 7, button: 0, isPrimary: true }));
        pe('pointerdown', x0); pe('pointermove', x1); pe('pointerup', x1); await wait(150);
        assert(Math.abs(side().width - 296) <= 1 && beside($('.bd-view')), 'narrower: ' + side().width);
        g.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); await wait(150);
        assert(Math.abs(side().width - 356) <= 1 && !localStorage.getItem('ember-side-w'), 'double-click: ' + side().width);
      } finally { Frame.closeSide(); try { localStorage.removeItem('ember-side-w'); } catch (e) { /* */ } App.show('home'); }
    });
    await test('items: shops', () => click('items', 'Shops'));
    await test('moves: TMs & tutors', () => click('moves', 'TMs, HMs & tutors'));
    await test('graphics: characters & title', () => click('graphics', '🧍 Characters & title screen'));
    await test('text: the text workbench reads every line of the game', async () => {
      App.show('text'); for (let i = 0; i < 100 && !$('.tb-row'); i++) await wait(100);
      const n = +(($('.tb-li[data-list=all] small') || {}).textContent || '0').replace(/\D/g, '');
      assert(Workbench.on && n > 8000, 'only ' + n + ' lines'); App.show('home'); return n + ' lines';
    });
    await test('game check: no errors on the original game', () => { const res = Doctor.run(); const e = res.filter(x => x.sev === 'err'); assert(!e.length, e.length + ' errors: ' + e.slice(0, 2).map(x => x.msg).join('; ')); return res.length + ' notes'; });
    await test('game check by cause: what a Pokémon came with is a note, a warning your change made counts, is marked on its family and Show opens its board; Undo takes it back', async () => {
      const st0 = History.info().cur, A = PokemonTab._api, warn = res => res.filter(x => x.sev === 'warn' || x.sev === 'err').length;
      const r0 = Doctor.run(), w0 = warn(r0);
      assert(r0.some(x => x.cat === 'Pokémon' && x.sev === 'info') && !r0.some(x => x.cat === 'Pokémon' && x.sev === 'warn'), 'the original game: Pokémon notes only');
      try {
        const ls = A.learnset(1);
        History.step('test: five level-1 moves', () => A.writeLearnset(1, [...[33, 45, 22, 73, 75].map(m => ({ lvl: 1, move: m })), ...ls.filter(x => x.lvl > 1)]));
        const r1 = Doctor.run(), it = r1.find(x => x.cat === 'Pokémon' && x.sev === 'warn');
        assert(warn(r1) === w0 + 1 && it && it.at && it.at.sp === 1, 'one more: ' + warn(r1) + ' / ' + w0);
        PokemonTab.select(6); App.show('pokemon'); await wait(200); $$('.bd-ladder .bd-step')[1].click(); await wait(300);
        assert($$('.bd-awm').length === 1 && $('.bd-ai[data-sp="1"]').closest('.bd-af').querySelector('.bd-awm'), 'the mark on its family');
        Doctor.showAt(it.at); await wait(200);
        assert($('.bd-node') && PokemonTab.sel === 1, 'Show opens its board');
        History.goTo(st0); await wait(200);
        assert(warn(Doctor.run()) === w0, 'Undo: as before');
      } finally { if (History.info().cur > st0) History.goTo(st0); App.show('home'); }
      return w0 + ' warnings, ' + r0.filter(x => x.cat === 'Pokémon').length + ' Pokémon notes';
    });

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
    // stamps (js/prefabs.js): the buildings of the game are found by their doors; a Pokémon Center placed in a town gets
    // a door into a copy of its inside (both floors), the way out leads back to that door, and undo takes it all back
    const stampCheck = (town, x, y) => {
      const list = Prefabs.harvest(), pc = list.find(s => s.kind === 'pc'), mart = list.find(s => s.kind === 'mart');
      assert(list.length >= 30 && pc && mart && pc.count >= 6 && mart.count >= 6, 'buildings ' + list.length + ', centers ' + (pc && pc.count) + ', marts ' + (mart && mart.count));
      const r = R(), k = town.join('.'), keep = r.u8.slice(), groups = G().mapGroups.map(l => l.length);
      const warps = (g, n) => events(g, n).warp.map(w => { const [wx, wy] = MapsTab.api.evXY(w); return { x: wx, y: wy, w: r.u8[w.off + 5], n: r.u8[w.off + 6], g: r.u8[w.off + 7] }; });
      const before = warps(...town).length, res = WorldTab.stamp(k, x, y, pc, { mode: 'copy' });
      assert(res.ok && res.mode === 'copy', 'placed: ' + JSON.stringify(res));
      const ws = warps(...town), d = ws[ws.length - 1], door = pc.doors[pc.doors.length - 1];
      assert(ws.length === before + pc.doors.length && d.x === x + door.x && d.y === y + door.y, 'the door');
      assert(d.n === groups[d.g] && G().mapGroups[d.g].length >= groups[d.g] + 2, 'a copy of the inside (and its upstairs)');
      const back = warps(d.g, d.n).filter(w => w.g === town[0] && w.n === town[1]);
      assert(back.length && back.every(w => w.w >= before && w.w < ws.length), 'the way out leads back to the new door');
      assert(r.u8[G().mapGroups[d.g][d.n] + 20] === r.u8[G().mapGroups[town[0]][town[1]] + 20], 'the inside has the name of the town');
      WorldTab.undo();
      assert(crc(r.u8) === crc(keep) && G().mapGroups[d.g].length === groups[d.g], 'undo');
      return list.length + ' buildings (' + pc.count + ' Pokémon Centers)';
    };
    await test('the frame: five areas with pictures from the open game, a place opens inside its area, the Game board, the Game menu, History and Check', async () => {
      const keys = Object.keys(App.navArtCache || {});
      assert(keys.length === 13, keys.length + ' pictures read from the game');
      App.show('home');
      const areas = $$('#nav [data-area]').length, pics = $$('#nav canvas.nav-art').length;
      assert(areas === 5 && pics >= 6, areas + ' areas, ' + pics + ' pictures in the areas pill');
      assert($('#brandIc canvas') && /^data:image\/png/.test($('#favicon').href), 'the Fire Stone in the gem and in the browser tab');
      assert($$('.gb-area').length === 5 && $$('.gb-place').length === 9, 'the Game board: ' + $$('.gb-area').length + ' areas, ' + $$('.gb-place').length + ' places');
      App.show('trainers');
      const cur = $('#nav .cur');
      assert(cur && cur.dataset.area === 'cast' && cur.querySelector('[data-tab=trainers].on') && cur.querySelector('[data-tab=pokemon]'), 'Cast does not open with its places');
      App.show('maps'); App.show('home');
      assert($('#nav [data-area=cast]').dataset.tab === 'trainers', 'an area does not remember its last place');
      $('#btnFile').click();
      const items = $$('.fr-pop .mi').map(b => b.textContent);
      assert(items.length >= 6 && items.some(t => t.includes(T('Download as .gba'))) && items.some(t => t.includes(T('Download as IPS'))), 'the Game menu: ' + items.length);
      Frame.closePop();
      const o = PokemonTab._api.base(1) + 1, v = R().u8[o];
      R().w8(o, v ^ 3); await wait(30);
      $('#btnHist').click();
      assert($('#sidepanel[data-kind=history]') && $$('#sidepanel .hs-row').length >= 2, 'the History panel');
      $('#btnUndo').click(); Frame.update(true);
      assert(R().u8[o] === v && !$('#backbar').hidden && $('#sidepanel .hs-row.grey'), 'stepped back: the banner and the greyed step');
      $('#backbar button').click(); Frame.update(true);
      assert(R().u8[o] === (v ^ 3) && $('#backbar').hidden, 'back to now');
      History.back(); await wait(30);
      $('#btnCheck').click();
      const n = Frame.check.res ? Frame.check.res.filter(x => x.sev === 'err' || x.sev === 'warn').length : -1;
      assert($('#sidepanel[data-kind=check]') && n >= 0, 'the Check panel');
      Frame.closeSide(); App.show('home');
      return areas + ' areas, ' + pics + ' pictures, check: ' + n + ' warnings in ' + Frame.check.ms + ' ms';
    });
    await test('tables: Moves opens as a table; the type filter, sorting, a name opens the card and the switch comes back', async () => {
      const O = App.game.offsets, mt = id => O.moveData + id * 12;
      App.show('home'); App.show('moves'); await wait(50);
      assert(DataTable.view('moves') === 'table' && $$('.dt tbody tr').length === G().movesCount - 1 && !$('#ctxpill').hidden, 'Moves is a table of every move: ' + $$('.dt tbody tr').length);
      const fire = App.getLists().types.indexOf('FIRE');
      $$('#ctxpill .td').find(b => b.title === 'FIRE').click(); await wait(30);
      const rows = $$('.dt tbody tr'), n = rows.length;
      assert(n > 5 && rows.every(tr => R().u8[mt(+tr.dataset.id) + 2] === fire) && $('#ctxpill .tsel'), 'the FIRE filter: ' + n);
      $('#ctxpill .tsel').click(); await wait(30);
      assert($$('.dt tbody tr').length === G().movesCount - 1, 'the filter cleared');
      $$('.dt th').find(th => th.dataset.k === 'b1').click();
      const p = $$('.dt tbody tr').slice(0, 6).map(tr => R().u8[mt(+tr.dataset.id) + 1]);
      assert(p.every((x, i) => !i || p[i - 1] >= x), 'sorted by power, the biggest first: ' + p);
      const first = +$('.dt tbody tr').dataset.id;
      $('.dt tbody tr .dt-name').click(); await wait(30);
      assert(DataTable.view('moves') === 'card' && MovesTab.sel === first && !$('.dt'), 'a name opens the card of that move');
      $('#ctxpill [data-view=table]').click(); await wait(30);
      assert($('.dt') && DataTable.view('moves') === 'table', 'the switch goes back to the table');
      const s = DataTable._test.state('moves'); s.sort = 'no'; s.dir = 1;
      return n + ' FIRE moves; the strongest: ' + p.join(', ');
    });
    // ---------- the gym badges (js/badges.js): the one an HM needs, 🏅 of Play from here, and both in the real game ----------
    await test('moves: an HM shows the one gym badge it needs outside battle, ticked among the eight; other moves show none', async () => {
      const want = { 148: 1, 15: 2, 19: 3, 70: 4, 57: 5, 249: 6, 127: 7 };   // pret pokefirered: Flash, Cut, Fly, Strength, Surf, Rock Smash, Waterfall
      try {
        for (const [m, n] of Object.entries(want)) {
          MovesTab.select(+m); App.show('moves'); await wait(60);
          const box = $('.mv-hmbadge'), rows = $$('.mv-hmbadge .bdg-row');
          assert(box && box.closest('details').open, 'move ' + m + ': no badge list in an open Advanced');
          const on = rows.map((r, k) => r.querySelector('input').checked ? k + 1 : 0).filter(x => x);
          assert(rows.length === 8 && on.join() === String(n) && rows.every(r => r.querySelector('input').disabled), 'move ' + m + ': ticked ' + on + ', want ' + n);
          assert(rows[n - 1].textContent.includes(Badges.name(n - 1)) && $$('.mv-hmbadge canvas.bdg-pic').length === 8, 'move ' + m + ': the badge names and pictures');
        }
        for (const m of [33, 291]) { MovesTab.select(m); App.show('moves'); await wait(60); assert(!$('.mv-hmbadge'), 'move ' + m + ' needs no badge (FireRed has no Dive outside battle)'); }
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
    await test('tables: a number typed into a cell is one History step; Esc leaves it; Tab goes to the next cell; values stop at the range', async () => {
      const O = App.game.offsets, o = O.moveData + 33 * 12, v = R().u8[o + 1], pp = R().u8[o + 4], st = History.info().cur;
      DataTable.setView('moves', 'table'); App.show('moves'); await wait(50);
      const cell = k => $('.dt tbody tr[data-id="33"] td[data-k=' + k + ']'), key = k => $('.dt-in').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
      cell('b1').click();
      assert($('.dt-in') && $('.dt-tip'), 'the cell editor and its hint');
      $('.dt-in').value = String(v + 7); key('Escape');
      assert(R().u8[o + 1] === v && !$('.dt-in') && History.info().cur === st, 'Esc changes nothing');
      cell('b1').click(); $('.dt-in').value = String(v + 7); key('Tab');
      assert(R().u8[o + 1] === v + 7 && History.info().cur === st + 1 && History.info().steps === st + 1, 'Tab keeps it, as one step');
      assert($('.dt-in') && $('.dt-in').closest('td').dataset.k === 'b3', 'Tab goes on to Accuracy');
      key('Tab'); $('.dt-in').value = '999'; key('Enter');
      assert(R().u8[o + 4] === 64 && History.info().cur === st + 2, 'PP stops at 64: ' + R().u8[o + 4]);
      assert(cell('b1').classList.contains('chg') && cell('b4').classList.contains('chg'), 'the changed values are marked');
      const lbl = History.list()[st].label;
      assert(lbl.includes('TACKLE'), 'the step names the move: ' + lbl);
      History.back(); History.back(); await wait(50);
      assert(R().u8[o + 1] === v && R().u8[o + 4] === pp, 'two Undos');
      return History.labelText(lbl);
    });
    await test('tables: Change… on the ticked rows is one step, values stop at 255, one Undo takes it all back', async () => {
      const base = PokemonTab._api.base, fire = App.getLists().types.indexOf('FIRE');
      DataTable.setView('pokemon', 'table'); App.show('pokemon'); await wait(50);
      $$('#ctxpill .td').find(b => b.title === 'FIRE').click(); await wait(30);
      const ids = $$('.dt tbody tr').map(tr => +tr.dataset.id);
      assert(ids.length >= 20 && ids.every(sp => R().u8[base(sp) + 6] === fire || R().u8[base(sp) + 7] === fire), 'FIRE Pokémon: ' + ids.length);
      $('.dt th.ck').click();
      assert($$('.dt tbody tr.sel').length === ids.length && !$('.dt-bulk').hidden, 'all ticked, the bulk bar');
      const before = ids.map(sp => R().u8[base(sp) + 4]), st = History.info().cur;
      $('.dt-bulk .pri').click(); await wait(30);
      const sel = $('.dt-form select'); sel.value = 's4'; sel.dispatchEvent(new Event('change'));
      $$('.dt-form .fr-seg button').find(b => b.textContent === '+').click();
      const val = $('.dt-val'); val.value = '200'; val.dispatchEvent(new Event('input'));
      assert($$('.dt-prev .pr').length === 6 && /255/.test($('.dt-note').textContent), 'the preview and the range');
      $('.dt-sheet .primary').click(); await wait(50);
      try {
        assert(History.info().cur === st + 1 && History.info().steps === st + 1, 'one step: ' + (History.info().cur - st));
        assert(ids.every((sp, i) => R().u8[base(sp) + 4] === Math.min(255, before[i] + 200)), 'Sp. Atk + 200 stops at 255');
        assert($('.dt-toast'), 'the toast with Undo');
      } finally { if ($('.dt-toast button')) $('.dt-toast button').click(); else History.goTo(st); await wait(50); }
      assert(ids.every((sp, i) => R().u8[base(sp) + 4] === before[i]), 'one Undo takes all ' + ids.length + ' back');
      $('#ctxpill .tsel').click(); await wait(30);
      DataTable._test.state('pokemon').sel.clear(); DataTable.setView('pokemon', 'card'); App.show('home');
      return ids.length + ' FIRE Pokémon in one step: ' + History.labelText(History.list()[st].label);
    });
    await test('tables: Items: a price is two bytes, up to 65535', async () => {
      const o = App.game.offsets.items + 13 * 44 + 16, v = R().r16(o);
      DataTable.setView('items', 'table'); App.show('items'); await wait(50);
      $('.dt tbody tr[data-id="13"] td[data-k=price]').click();
      $('.dt-in').value = '70000'; $('.dt-in').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      assert(R().r16(o) === 65535, 'the price: ' + R().r16(o));
      History.back(); await wait(30);
      assert(R().r16(o) === v, 'Undo');
      DataTable.setView('items', 'card'); App.show('home');
      return 'POTION ' + v + ' → 65535 → ' + v;
    });
    // the workbench (js/workbench.js) with the pixel editor in it (js/pixelbench.js): a Pokémon picture opens it
    await test('workbench: a stroke on a Pokémon picture is in the game at once as one History step; Undo keeps the bench open, Esc closes it', async () => {
      const at = G().offsets.frontPics + 6 * 8, p0 = R().ptr(at), st = History.info().cur;
      const dot = (x, y) => { const d = LZ.decompress(R().u8, R().ptr(at)).data, b = d[((y >> 3) * 8 + (x >> 3)) * 32 + (y & 7) * 4 + ((x & 7) >> 1)]; return x & 1 ? b >> 4 : b & 15; };
      const was = dot(10, 10);
      PokemonTab.select(6); App.show('pokemon'); await wait(30);
      PokemonTab.bench(6, 'front', false); await wait(50);
      try {
        assert(Workbench.on && $$('.wb-tray button').length >= 10 && $$('.pb-pic').length === 4 && $$('.wb-card').length >= 3, 'the bench is open');
        const B = PE_ACTIVE; B.color = was === 1 ? 2 : 1; B.stroke([[10, 10], [30, 20]]); await wait(30);
        assert(History.info().cur === st + 1, 'one step: ' + (History.info().cur - st));
        assert(/CHARIZARD/.test(History.list()[st].label), 'the step names the Pokémon: ' + History.list()[st].label);
        assert(dot(10, 10) === B.color && B.px[10 * 64 + 10] === B.color, 'the dot is in the game: ' + dot(10, 10));
        B.stroke([[20, 40], [30, 44]]); await wait(30);
        assert(History.info().cur === st + 2, 'a second stroke at once is a step of its own: ' + (History.info().cur - st));
        PE_ACTIVE.setTool('eraser');
        const undo = () => $('.wb-tray button[data-tool=undo]').click();       // the tray's Undo is History's
        undo(); await wait(30); undo(); await wait(50);
        assert(Workbench.on && History.info().cur === st, 'Undo keeps the bench open: ' + Workbench.on + ', ' + (History.info().cur - st));
        assert(R().ptr(at) === p0 && dot(10, 10) === was && PE_ACTIVE.px[10 * 64 + 10] === was, 'Undo put the picture back');
        assert(PE_ACTIVE.tool === 'eraser', 'the tool is kept: ' + PE_ACTIVE.tool);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(50);
        assert(!Workbench.on && App.tab === 'pokemon' && $('#main').textContent.includes('CHARIZARD'), 'Esc went back to the Pokémon');
      } finally { Workbench.close(true); if (History.info().cur > st) History.goTo(st); App.show('home'); }
      return 'CHARIZARD front: a stroke, Undo, Esc';
    });
    // the text workbench (js/text.js): every line as the game came and as it is now; a line is in the game when you leave it
    await test('text workbench: a line is one History step; a longer one moves to free space, Undo puts it back, the next edit fits in place', async () => {
      App.show('text'); for (let i = 0; i < 100 && !$('.tb-row'); i++) await wait(100);
      const st = History.info().cur, S = TextTab._test.state;
      try {
        $('.wb-tray button[data-tool=find]').click(); await wait(30);
        const q = $('.tb-q'); q.value = 'Wait! Don'; q.dispatchEvent(new Event('input')); await wait(400);
        const r = $('.tb-row'), id = +r.dataset.id, E = TextTab._test.entries.find(x => x.id === id), was = E.cur, at = E.rr[0];
        let ta = r.querySelector('textarea'); ta.focus(); ta.value = was + ' And this line is now much longer than it was.'; ta.dispatchEvent(new Event('change')); await wait(30);
        assert(History.info().cur === st + 1, 'one step: ' + (History.info().cur - st));
        const moved = R().ptr(at);
        assert(moved !== id && Charmap.decodeEditable(R().u8, moved, App.settings.rtl).text === ta.value, 'moved to free space with the new text');
        History.back(); await wait(50);
        ta = $('.tb-row[data-id="' + id + '"] textarea');
        assert(Workbench.on && R().ptr(at) === id && ta && ta.value === was, 'Undo: the line and its pointer are back');
        ta.focus(); ta.value = was.replace('Wait', 'Stop'); ta.dispatchEvent(new Event('change')); await wait(30);
        assert(R().ptr(at) === id && Charmap.decodeEditable(R().u8, id, App.settings.rtl).text === ta.value, 'the next edit fits in place');
        assert($('.tb-li[data-list=changed] small').textContent === '1', 'one line changed: ' + $('.tb-li[data-list=changed] small').textContent);
        ta.blur(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(50);
        assert(!Workbench.on, 'Esc closes it');
      } finally { Workbench.close(true); if (History.info().cur > st) History.goTo(st); Object.assign(S, { q: '', tool: 'edit', only: 'all' }); App.show('home'); }
      return 'moved to free space, back, in place';
    });
    await test('tracks workbench: a note is one History step written into the game; Undo reads the song again; the next edit gives back the room of the one before', async () => {
      const M = MusicTab, st = History.info().cur;
      App.show('music'); for (let i = 0; i < 60 && !$('#mu-roll'); i++) await wait(50);
      try {
        const hdr = () => R().ptr(M4A.songTable(R()) + M.song.index * 8), inRom = () => M4A.readSong(R(), M.song.index).tracks[0].events.filter(e => e.type === 'note').length;
        const free = () => { let n = 0; for (let i = R().freeStart; i < R().freeEnd; i++) if (R().u8[i] === 0xFF) n++; return n; };
        M.pick(0); await wait(30);
        const key = Math.round((M.lo + M.hi) / 2), spot = from => { let t = from; while (M.song.tracks[0].events.some(e => e.type === 'note' && e.key === key && e.t <= t + 24 && e.t + e.dur >= t)) t += 96; return t; };
        const click = t => { const cv = $('#mu-roll'), r = cv.getBoundingClientRect(), o = { bubbles: true, clientX: r.left + t * M.PX + 2, clientY: r.top + (M.hi - key) * M.RH + M.RH / 2 };
          cv.dispatchEvent(new MouseEvent('mousedown', o)); window.dispatchEvent(new MouseEvent('mouseup', o)); };
        const h0 = hdr(), n0 = inRom(), f0 = free(), t1 = spot(0);
        click(t1); await wait(30);
        assert(History.info().cur === st + 1 && hdr() !== h0 && inRom() === n0 + 1, 'the note is one step, in the game: ' + (History.info().cur - st) + ' ' + (inRom() - n0));
        History.back(); await wait(50);
        assert(Workbench.on && $('#mu-roll') && hdr() === h0 && inRom() === n0 && free() === f0, 'Undo: the song as it was, the room free again');
        assert(M.song.tracks[0].events.filter(e => e.type === 'note').length === n0, 'Undo: the workbench read the song again');
        click(t1); await wait(30); const f1 = free();
        click(spot(t1 + 96)); await wait(30);
        assert(History.info().cur === st + 2 && inRom() === n0 + 2, 'two notes, two steps: ' + (History.info().cur - st));
        assert(f1 - free() < 64, 'the second edit gave back the room of the first: ' + (f1 - free()) + ' bytes more');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(50);
        assert(!Workbench.on, 'Esc closes it');
      } finally { Workbench.close(true); if (History.info().cur > st) History.goTo(st); App.show('home'); }
      return 'step, Undo, room given back';
    });
    await test('Pokémon board: a stat typed in place is one named step; Undo keeps the Pokémon and the view; the family moves the board; Table and back', async () => {
      const st0 = History.info().cur, b = PokemonTab._api.base(6) + 1, v = R().u8[b], nm = App.getLists().species[6];
      PokemonTab.select(6); App.show('pokemon'); await wait(300);
      try {
        assert($('.bd-view') && $('.bd-name').textContent === nm && $('#main').textContent.includes(nm), 'the board of ' + nm);
        const s0 = JSON.stringify(MonBoard.board.state());
        $('button[data-edit="stat1"]').click(); await wait(30);
        const i = $('input[data-edit="stat1"]'); i.value = String(v + 5); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(80);
        const l = History.list()[st0];
        assert(History.info().cur === st0 + 1 && R().u8[b] === v + 5 && l && l.label.includes(nm), 'one step with the name: ' + (l && l.label));
        History.back(); await wait(100);
        assert(R().u8[b] === v && PokemonTab.sel === 6 && $('.bd-view') && JSON.stringify(MonBoard.board.state()) === s0, 'Undo: the same Pokémon, the same view');
        $$('.bd-mem')[0].click(); await wait(200);
        assert(PokemonTab.sel === 4 && $('.bd-mem.on') && $('.bd-mem.on').dataset.sp === '4', 'the family opens the first of the line');
        $$('.bd-ladder .bd-step')[1].click(); await wait(200);
        assert($('.bd-all') && $$('.bd-ai').length > 300, 'All Pokémon is the board of all of them');
        $('#ctxpill .seg button[data-view=table]').click(); await wait(200);
        assert(DataTable.view('pokemon') === 'table' && $('.dt-scroll'), 'Table');
        $('#ctxpill .seg button[data-view=card]').click(); await wait(200);
        assert($('.bd-all'), 'Board again: all of them');
        $$('.bd-ladder .bd-step')[2].click(); await wait(200);
        assert($('.bd-node') && PokemonTab.sel === 4, 'Family: the same Pokémon');
      } finally { if (History.info().cur > st0) History.goTo(st0); DataTable.setView('pokemon', 'card'); App.show('home'); }
      return 'step, Undo, family, table';
    });
    await test('all Pokémon board: every Pokémon once, in its family and band; a type dims the rest; dragging over a Pokémon moves the board, a click opens its board and the ladder comes back to the same view; an evolution taken away regroups, Undo puts it back', async () => {
      const st0 = History.info().cur, L = App.getLists().species, N = G().speciesCount, A = PokemonTab._api;
      const by = n => { for (let s = 1; s < N; s++) if (L[s] === n) return s; return 0; };
      const famOf = n => { const el = $('.bd-ai[data-sp="' + by(n) + '"]'), f = el && el.closest('.bd-af'); return f ? [...f.querySelectorAll('.bd-ai')].map(x => L[+x.dataset.sp]) : []; };
      const press = async (el, dx) => { const r = el.getBoundingClientRect(), x = r.left + 16, y = r.top + 16, o = (a, b) => ({ bubbles: true, clientX: a, clientY: b, button: 0 });
        el.dispatchEvent(new PointerEvent('pointerdown', o(x, y))); if (dx) window.dispatchEvent(new PointerEvent('pointermove', o(x + dx, y + dx)));
        window.dispatchEvent(new PointerEvent('pointerup', o(x + dx, y + dx))); el.dispatchEvent(new MouseEvent('click', o(x + dx, y + dx))); await wait(250); };
      const state = () => JSON.stringify(MonsBoard.board.state());
      PokemonTab.select(6); App.show('pokemon'); await wait(200);
      try {
        $$('.bd-ladder .bd-step')[1].click(); await wait(300);
        const ids = $$('.bd-ai').map(x => +x.dataset.sp), valid = []; for (let s = 1; s < N; s++) if (A.valid(s)) valid.push(s);
        assert(ids.length === valid.length && new Set(ids).size === ids.length && valid.every(s => ids.includes(s)), 'every Pokémon once: ' + ids.length + ' of ' + valid.length);
        const bands = $$('.bd-ab').map(b => b.querySelectorAll('.bd-af').length + '/' + b.querySelectorAll('.bd-ai').length);
        assert($$('.bd-af').length === 202 && bands.join() === '78/170,51/83,73/133', 'families and bands: ' + $$('.bd-af').length + ' ' + bands);
        assert(famOf('EEVEE').length === 6 && famOf('TYROGUE').length === 4 && famOf('WURMPLE').length === 5 && famOf('PICHU').join() === 'PICHU,PIKACHU,RAICHU', 'branching families are one family each');
        assert($('.bd-ai[data-sp="' + by('PICHU') + '"]').closest('.bd-ab') === $('.bd-ab'), 'PICHU sits with PIKACHU in Kanto');
        $('.bd-ai[data-sp="' + by('CHARMELEON') + '"]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); await wait(30);
        assert(!$('.bd-acall').hidden && $('.bd-acall').textContent.includes('CHARIZARD') && $$('.bd-af.on').length === 1, 'the callout of the family');
        const fire = App.getLists().types.indexOf('FIRE');
        $$('#ctxpill .td').find(d => d.title === 'FIRE').click(); await wait(100);
        let n = 0; for (const s of valid) { const b = A.base(s); if (R().u8[b + 6] === fire || R().u8[b + 7] === fire) n++; }
        assert($('.bd-all.dim') && $$('.bd-ai.hit').length === n && $('#ctxpill .tsel') && $$('.bd-anm').length > 0, 'a type: ' + $$('.bd-ai.hit').length + ' of ' + n);
        $('#ctxpill .tsel').click(); await wait(100);
        assert(!$('.bd-all.dim') && !$$('.bd-anm').length, 'the type off');
        const s0 = state(); await press($('.bd-ai[data-sp="1"]'), 60);
        assert(state() !== s0 && $('.bd-all'), 'dragging over a Pokémon moves the board');
        const s1 = state(); await press($('.bd-ai[data-sp="' + by('ODDISH') + '"]'), 0);
        assert($('.bd-node') && PokemonTab.sel === by('ODDISH'), 'a click opens its board');
        $$('.bd-ladder .bd-step')[1].click(); await wait(300);
        assert($('.bd-all') && state() === s1, 'All Pokémon again: the same view');
        const sp = by('CHARMELEON'), f0 = $$('.bd-af').length;
        History.step('test: no evolution', () => A.writeEvolutions(sp, [])); App.show('pokemon'); await wait(200);
        assert($$('.bd-af').length === f0 + 1 && famOf('CHARIZARD').join() === 'CHARIZARD', 'CHARIZARD alone');
        History.back(); await wait(200);
        assert($$('.bd-af').length === f0 && famOf('CHARIZARD').length === 3 && state() === s1, 'Undo: the family again, the same view');
      } finally { if (History.info().cur > st0) History.goTo(st0); App.show('home'); }
      return '386 in 202 families, type, drag, click, Undo';
    });
    await test('trainer board: a level typed in place is one named step; the first move picked gives the team moves in one step, Undo brings back flags, count and party; add and order are one step each; a Pokémon opens its board', async () => {
      const A = TrainersTab._api, st0 = History.info().cur, raw = id => { const b = A.base(id); return [R().u8[b], R().u8[b + 32], R().r32(b + 36)].join(); };
      const open = async id => { TrainersTab.select(id); App.show('trainers'); await wait(250); };
      const typeIn = async (k, v) => { $('button[data-edit="' + k + '"]').click(); await wait(30); const i = $('input[data-edit="' + k + '"]'); i.value = v; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(80); };
      const pick = async (sel, q) => { $(sel).click(); await wait(60); const f = $('.bd-menu-find'); f.value = q; f.dispatchEvent(new Event('input')); await wait(30); $$('.bd-menu .mi')[0].click(); await wait(150); };
      try {
        await open(414);
        const nm = Objects.trainer(414).name, v = A.info(414).team[0].lvl, s0 = JSON.stringify(TrBoard.board.state());
        assert($('.bd-view') && $('.bd-node[data-tr="414"]') && $('.bd-name').textContent === nm && $$('.bd-tm').length === A.info(414).team.length, 'the board of ' + nm);
        await typeIn('lv0', String(v + 3));
        const l = History.list()[st0];
        assert(History.info().cur === st0 + 1 && A.info(414).team[0].lvl === v + 3 && l && l.label.startsWith('Trainers · ') && l.label.includes(nm), 'one step with the name: ' + (l && l.label));
        History.back(); await wait(100);
        assert(A.info(414).team[0].lvl === v && TrainersTab.sel === 414 && $('.bd-node[data-tr="414"]') && JSON.stringify(TrBoard.board.state()) === s0, 'Undo: the same trainer, the same view');
        // a trainer without moves of its own
        let id = 0; for (let k = 1; k < TrainersTab.COUNT && !id; k++) { const t = A.info(k); if (t.flags === 0 && t.team.length >= 2 && t.team.length < 6 && A.where(k).length) id = k; }
        await open(id);
        const r0 = raw(id), n0 = A.info(id).team.length, sp0 = A.info(id).team.map(m => m.sp), c0 = History.info().cur;
        assert($('.bd-tm-mv.auto'), 'moves by level are shown greyed');
        await pick('[data-mv="0_2"]', 'thunderbolt');
        const t1 = A.info(id);
        assert(History.info().cur === c0 + 1 && (t1.flags & 1) && t1.team.length === n0 && App.getLists().moves[t1.team[0].moves[2]] === 'THUNDERBOLT', 'the first move: one step, the team has moves');
        History.back(); await wait(100);
        assert(raw(id) === r0 && $('.bd-tm-mv.auto'), 'Undo: flags, count and party as they were');
        await pick('.bd-tm-add', 'pikachu');
        assert(History.info().cur === c0 + 1 && A.info(id).team.length === n0 + 1, 'Add: one step');
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); await wait(50);
        History.back(); await wait(100);
        $('[data-ord="down0"]').click(); await wait(150);
        const o = A.info(id).team.map(m => m.sp);
        assert(History.info().cur === c0 + 1 && o[0] === sp0[1] && o[1] === sp0[0], 'Move down: one step');
        History.back(); await wait(100);
        assert(raw(id) === r0 && A.info(id).team.map(m => m.sp).join() === sp0.join(), 'Undo: the order as it was');
        const sp = +$('.bd-tm-go').dataset.sp; $('.bd-tm-go').click(); await wait(300);
        assert(App.tab === 'pokemon' && PokemonTab.sel === sp && $('.bd-node[data-sp]'), 'the Pokémon opens its board');
      } finally { if (History.info().cur > st0) History.goTo(st0); App.show('home'); }
      return 'level, first move, add, order, Pokémon';
    });
    await test('shop board: a price typed in place is one step and shows in the other shops; an item added moves the list and every script with it, Undo brings both back; order, remove and replace are one step each; the icon opens the item', async () => {
      const A = ItemsTab._api, st0 = History.info().cur, all = A.shops(), ptrs = s => s.at.map(a => R().ptr(a)).join();
      const k = all.findIndex(s => s.items.some(i => all.filter(x => x.items.includes(i)).length > 1));
      assert(k >= 0, 'no shop shares an item with another');
      const open = async j => { ItemsTab.selectShop(j); App.show('items'); await wait(250); };
      const pick = async (sel, q) => { $(sel).click(); await wait(60); const f = $('.bd-menu-find'); f.value = q; f.dispatchEvent(new Event('input')); await wait(30); $$('.bd-menu .mi')[0].click(); await wait(150); };
      try {
        await open(k);
        const s = A.shops()[k], name = ShopBoard.title(k), j = s.items.findIndex(i => all.filter(x => x.items.includes(i)).length > 1), i = s.items[j], v = R().r16(A.base(i) + 16);
        assert($('.bd-node[data-shop="' + k + '"]') && $$('.bd-si').length === s.items.length, 'the board of ' + name);
        $('button[data-edit="price' + j + '"]').click(); await wait(30);
        const inp = $('input[data-edit="price' + j + '"]'); inp.value = String(v + 7); inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(80);
        const l = History.list()[st0];
        assert(History.info().cur === st0 + 1 && R().r16(A.base(i) + 16) === v + 7 && l && l.label.startsWith('Items & shops · ' + name), 'one step with the shop: ' + (l && l.label));
        const k2 = A.shops().findIndex((x, n) => n !== k && x.items.includes(i));
        await open(k2);
        assert($('button[data-edit="price' + A.shops()[k2].items.indexOf(i) + '"]').textContent === String(v + 7), 'the other shop shows the new price');
        await open(k); const v1 = JSON.stringify(ShopBoard.board.state()); History.back(); await wait(100);
        assert(R().r16(A.base(i) + 16) === v && ItemsTab.selShop === k && $('.bd-node[data-shop="' + k + '"]') && JSON.stringify(ShopBoard.board.state()) === v1, 'Undo: the price, the same shop, the same view');
        const list0 = s.list, p0 = ptrs(s), n0 = s.items.length, items0 = s.items.join(), c0 = History.info().cur;
        await pick('.bd-si-add', 'nugget');
        const s1 = A.shops()[k];
        assert(History.info().cur === c0 + 1 && s1.items.length === n0 + 1 && s1.list !== list0 && s1.at.every(a => R().ptr(a) === s1.list) && ShopBoard.title(k) === name, 'Add: one step, the list moved and its scripts with it');
        History.back(); await wait(100);
        assert(A.shops()[k].list === list0 && ptrs(A.shops()[k]) === p0 && A.shops()[k].items.join() === items0 && $$('.bd-si').length === n0, 'Undo: the list and its scripts as they were');
        $('[data-ord="down0"]').click(); await wait(150);
        assert(History.info().cur === c0 + 1 && A.shops()[k].items[1] === s.items[0], 'Move down: one step'); History.back(); await wait(100);
        $('[data-ord="x1"]').click(); await wait(150);
        assert(History.info().cur === c0 + 1 && A.shops()[k].items.length === n0 - 1, 'Remove: one step'); History.back(); await wait(100);
        await pick('[data-pick="it0"]', 'max potion');
        assert(History.info().cur === c0 + 1 && App.getLists().items[A.shops()[k].items[0]] === 'MAX POTION', 'Replace: one step'); History.back(); await wait(100);
        assert(A.shops()[k].items.join() === items0, 'Undo: the shelf as it was');
        $('.bd-si-ic').click(); await wait(250);
        assert(App.tab === 'items' && ItemsTab.sel === s.items[0] && $('.tr-card'), 'the icon opens the item');
      } finally { if (History.info().cur > st0) History.goTo(st0); App.show('home'); }
      return 'price, add, order, remove, replace, item';
    });
    await test('story board: a level typed in place is one step named after the beat, Undo keeps the beat and the view; a line kept with Ctrl+Enter is one step; skipping a beat is one step that puts the story into the game, Undo takes both back; the plus adds your own step after it', async () => {
      const st0 = History.info().cur, m = StoryMap.get(), b = m.timeline.find(x => x.main && x.events.some(e => e.gives.some(g => g.k === 'mon' && g.lvlAt >= 0)));
      assert(b, 'no beat of the story gives a Pokémon');
      const x = b.events.flatMap(e => e.gives).find(g => g.k === 'mon' && g.lvlAt >= 0), v = R().u8[x.lvlAt];
      const hash = () => { const u = R().u8; let k = 0; for (let i = 0; i < u.length; i++) k = (k * 31 + u[i]) | 0; return k; };
      const skipped = () => ((StoryTab.story().original || {}).skip || []).includes(b.id);
      let no = null;
      try {
        StoryTab.select(b.id); App.show('story'); await wait(300);
        assert($('.bd-bnode[data-beat="' + b.id + '"]') && $$('.bd-beat').length > 0 && $$('.bd-ch').length > 1, 'the board of ' + b.title);
        $('button[data-edit="glv0_0"]').click(); await wait(30);
        const inp = $('input[data-edit="glv0_0"]'); inp.value = String(v + 3); inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(150);
        const l = History.list()[st0];
        assert(History.info().cur === st0 + 1 && R().u8[x.lvlAt] === v + 3 && l && l.label.startsWith('Story · ' + StoryBoard.label(b) + ': '), 'one step with the beat: ' + (l && l.label));
        const v1 = JSON.stringify(StoryBoard.board.state());
        History.back(); await wait(150);
        assert(R().u8[x.lvlAt] === v && StoryBoard.beat.id === b.id && JSON.stringify(StoryBoard.board.state()) === v1, 'Undo: the level, the same beat, the same view');
        const ta = $('textarea[data-line="0"]'), t0 = ta.value, h0 = hash();
        ta.value = t0 + ' Hi'; ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true })); await wait(200);
        assert(History.info().cur === st0 + 1 && $('textarea[data-line="0"]').value === t0 + ' Hi', 'a line: one step');
        History.back(); await wait(150);
        assert($('textarea[data-line="0"]').value === t0 && hash() === h0, 'Undo: the line as it was');
        $('[data-sw="skip"]').click(); await wait(400);
        assert(History.info().cur === st0 + 1 && skipped() && hash() !== h0 && StoryTab.story().meta, 'skip: one step, and in the game');
        History.back(); await wait(300);
        assert(!skipped() && hash() === h0, 'Undo: the skip list and the game as they were');
        no = m.timeline.find(x => x.main && !StoryTab._api.skippable(x, m));
        if (no) { StoryTab.select(no.id); App.show('story'); await wait(300); $('[data-sw="skip"]').click(); await wait(100); assert($('[data-sw="skip"]').disabled && History.info().cur === st0 && !((StoryTab.story().original || {}).skip || []).includes(no.id), 'a beat whose script cannot be pointed elsewhere: no switch'); }
        StoryTab.place(b.g + '.' + b.n); App.show('story'); await wait(300);
        assert(StoryBoard.beat.g === b.g && StoryBoard.beat.n === b.n && StoryTab.view === 'board', 'Story here (from a map): a beat on that map');
        StoryTab.select(b.id); App.show('story'); await wait(300);
        $('.bd-plus[data-after="' + b.id + '"]').click(); await wait(300);
        assert(StoryTab.view === 'editor' && $('.bl-pal') && StoryTab.story().chapters.some(c => c.anchor === b.id), 'the plus: your own step after it, in the editor');
        $('.bl-pal-back').click();
      } finally { StoryTab.setView('board'); if (History.info().cur > st0) History.goTo(st0); App.show('home'); }
      return StoryBoard.label(b) + ': level, line, skip' + (no ? ', not ' + no.title : '') + ', place, plus';
    });
    await test('map workbench: a stroke is one History step, two quick strokes are two; Undo keeps it open; Esc returns to the world view as it was', async () => {
      const st = History.info().cur, S = WorldTab._test.S;
      MapsTab.api.open(3, 0); await wait(900);
      const before = { panX: S.panX, panY: S.panY, zoom: S.zoom };
      try {
        assert(WorldTab.bench('paint', 'blocks') && Workbench.on && WorldTab.benchOn() && S.cv.closest('.wb'), 'the workbench opens on the selected map');
        await wait(200);
        assert(!$('#main .wv-box') && $$('#wv-pos').length === 1 && $('.wb-tray button.on').dataset.tool === 'blocks', 'one canvas, its ids in the workbench, Paint blocks chosen');
        const p = S.list.find(q => q.k === S.active), lay = R().ptr(App.game.mapGroups[3][0]), bl = R().ptr(lay + 12), w = R().r32(lay);
        const at = () => R().r16(bl + (4 * w + 4) * 2), b0 = at();
        const stroke = () => { const r = S.cv.getBoundingClientRect(), o = { bubbles: true, button: 0, clientX: r.left + ((p.x + 4.5) * 16 - S.panX) * S.zoom, clientY: r.top + ((p.y + 4.5) * 16 - S.panY) * S.zoom };
          S.cv.dispatchEvent(new MouseEvent('mousedown', o)); window.dispatchEvent(new MouseEvent('mouseup', o)); };
        S.selBlock = ((b0 & 0x3FF) + 1) & 0x3FF; stroke(); await wait(30);
        S.selBlock = ((b0 & 0x3FF) + 2) & 0x3FF; stroke(); await wait(30);
        assert(History.info().cur === st + 2 && (at() & 0x3FF) === S.selBlock, 'two strokes, two steps: ' + (History.info().cur - st));
        History.back(); await wait(50);
        assert(Workbench.on && WorldTab.benchOn() && (at() & 0x3FF) === ((b0 + 1) & 0x3FF), 'Undo: one stroke back, the workbench still open');
        $('.wb-tray button[data-tool=coll]').click(); await wait(50);
        assert(S.mode === 'coll' && $('.wb-card > .wb-ct b').textContent === T('Collision'), 'the tray changes the tool in place');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(100);
        assert(!Workbench.on && $('.wv-maplist') && S.active === '3.0' && S.mode === 'manage' && S.panX === before.panX && S.panY === before.panY && S.zoom === before.zoom, 'Esc: the world view as it was');
      } finally { Workbench.close(true); if (History.info().cur > st) History.goTo(st); App.show('home'); }
      return 'two strokes, Undo, tool, Esc';
    });
    await test('map board: the weather and a wild share are one History step each named after the map, Undo keeps the map and the view; a row of People & doors opens the workbench with it selected, Esc comes back to the board; a door\'s card opens the map it leads to', async () => {
      const st0 = History.info().cur, S = WorldTab._test.S;
      const hash = () => { const u = R().u8; let k = 0; for (let i = 0; i < u.length; i++) k = (k * 31 + u[i]) | 0; return k; };
      try {
        MapsTab.api.board(3, 0); await wait(500);
        assert($('.bd-mnode[data-map="3.0"]') && $$('.bd-room').length > 0 && $$('.bd-door').length > 0, 'the board of 3.0, its doors and where they lead');
        const o = G().mapGroups[3][0], w0 = R().u8[o + 22], h0 = hash();
        $('[data-pick="weather"]').click(); await wait(60);
        $$('.bd-menu .mi:not(.on)')[1].click(); await wait(300);
        const l = History.list()[st0];
        assert(History.info().cur === st0 + 1 && R().u8[o + 22] !== w0 && l && l.label.startsWith('Maps & Wild · ' + MapBoard.label('3.0') + ': '), 'one step: ' + (l && l.label));
        const v1 = JSON.stringify(MapBoard.board.state());
        History.back(); await wait(300);
        assert(hash() === h0 && MapBoard.cur === '3.0' && $('.bd-mnode') && JSON.stringify(MapBoard.board.state()) === v1, 'Undo: the weather, the same map, the same view');
        const hd = Wild.headers().find(x => { const w = Wild.read(x.g, x.n, 'grass'); return w && Wild.toSimple(w.slots, 'grass').length > 1 && (G().mapGroups[x.g] || [])[x.n] != null; });
        MapsTab.api.board(hd.g, hd.n); await wait(500);
        const l0 = Wild.toSimple(Wild.read(hd.g, hd.n, 'grass').slots, 'grass');
        $('button[data-edit="wp-grass-0"]').click(); await wait(30);
        const inp = $('input[data-edit="wp-grass-0"]'); inp.value = String(Math.max(5, l0[0].pct - 15)); inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(300);
        const l1 = Wild.toSimple(Wild.read(hd.g, hd.n, 'grass').slots, 'grass');
        assert(History.info().cur === st0 + 1 && l1.reduce((a, x) => a + x.pct, 0) === 100 && l1.find(x => x.sp === l0[0].sp).pct < l0[0].pct, 'a share: one step, still 100%: ' + l1.map(x => x.pct));
        History.back(); await wait(300);
        assert(hash() === h0, 'Undo: the wild table as it was');
        MapsTab.api.board(3, 0); await wait(500);
        const v2 = JSON.stringify(MapBoard.board.state());
        $('.bd-pd').click(); await wait(600);
        assert(Workbench.on && WorldTab.benchOn() && S.mode === 'events' && S.selEv, 'the workbench, with it selected');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(500);
        assert(!Workbench.on && $('.bd-mnode[data-map="3.0"]') && JSON.stringify(MapBoard.board.state()) === v2, 'Esc: the board as it was');
        const t = $('.bd-room').dataset.room; $('.bd-room').click(); await wait(500);
        assert(MapBoard.cur === t && $('.bd-mnode[data-map="' + t + '"]'), 'the board of ' + t);
      } finally { Workbench.close(true); if (History.info().cur > st0) History.goTo(st0); MapsTab.api.openWorld(); App.show('home'); }
      return 'weather, share, People & doors, a door';
    });
    await test('search: hovering a result keeps the row (so a mouse click lands), the click opens the Pokémon at the top', async () => {
      const was = App.tab; Search.open(); const inp = $('.sr-input'); inp.value = 'mew'; inp.oninput();
      const rows = $$('.sr-row'), mew = rows.find(x => x.querySelector('.sr-title').textContent === 'MEW');
      assert(mew, 'MEW is found: ' + rows.map(x => x.textContent).join(' | '));
      mew.dispatchEvent(new MouseEvent('mouseenter'));
      assert(mew.isConnected && mew.classList.contains('sel') && $$('.sr-row.sel').length === 1, 'hovering only marks the row');
      mew.click(); await new Promise(r => setTimeout(r, 300));
      assert(!$('.sr-box') && App.tab === 'pokemon' && /MEW/.test($('#main').textContent), 'the Pokémon screen with MEW');
      assert(document.scrollingElement.scrollTop === 0 && $('#main').scrollTop === 0, 'the page is not scrolled down');
      App.show(was || 'home'); return 'MEW opened by mouse';
    });
    await test('a trainer met again: the rival has 9 battles in 3 versions with their maps; another battle keeps the starter; a rematch trainer has one battle per rematch', async () => {
      const A = TrainersTab._api, m = A.meetings(432);
      assert(m && m.m.enc.length === 9 && m.m.enc.every(e => e.slots.length === 3) && m.i === 5, 'TERRY: ' + (m && m.m.enc.map(e => e.slots.length).join()));
      assert(A.battleMaps(326).length && A.battleMaps(438).length, 'the lab and the league are known');
      try {
        TrainersTab.select(432); App.show('trainers'); await wait(400);
        assert($$('.bd-meet .bd-ch').length === 9 && $('.bd-meet .bd-ch.on').dataset.meet === '5' && $$('.bd-ver').length === 3, 'the strip and the versions');
        assert(!$$('.bd-card').some(c => /free slot/.test(c.textContent)), 'not called a free slot');
        $$('.bd-ver')[1].click(); await wait(300);
        assert(TrainersTab.sel === 433, 'the second version: ' + TrainersTab.sel);
        $('.bd-meet .bd-ch[data-meet="0"]').click(); await wait(300);
        assert(TrainersTab.sel === 327, 'the first battle, the same starter: ' + TrainersTab.sel);
        const b = A.meetings(89); assert(b && b.m.enc.length === 4 && !b.m.versions, 'BEN: ' + (b && b.m.enc.length));
      } finally { App.show('home'); }
      return '9 x 3, BEN 4';
    });
    await test('search over the board of all Pokémon: it opens under its button, Pokémon come first with their icons, the board flies to the one chosen and Enter opens its board', async () => {
      const was = App.tab, W = ms => new Promise(r => setTimeout(r, ms));
      PokemonTab.select(6); App.show('pokemon'); await W(200);
      $$('.bd-ladder .bd-step')[1].click(); await W(300);
      assert($('.bd-all') && MonsBoard.on, 'the board of all Pokémon');
      const s0 = JSON.stringify(MonsBoard.board.state());
      Search.open(); const inp = $('.sr-input');
      try {
        assert($('.sr-fly'), 'the search is a popover over the board');
        const bt = $('#btnSearch').getBoundingClientRect(), bx = $('.sr-box').getBoundingClientRect();
        assert(Math.abs(bx.top - bt.bottom - 8) < 2, 'under the search button: ' + bx.top + ' / ' + bt.bottom);
        inp.value = 'char'; inp.oninput(); await W(100);
        const rows = $$('.sr-row'), names = rows.map(x => x.querySelector('.sr-title').textContent);
        assert(names[0] === 'CHARMANDER' && names[1] === 'CHARMELEON' && names[2] === 'CHARIZARD', 'Pokémon first, in Pokédex order: ' + names.slice(0, 5).join(', '));
        assert(rows[0].querySelector('canvas') && rows[0].querySelector('.sr-types'), 'an icon and the types');
        assert(JSON.stringify(MonsBoard.board.state()) !== s0, 'the board flew');
        const call = $('.bd-acall'); assert(!call.hidden && /CHARMANDER/.test(call.textContent), 'its family is shown');
        inp.onkeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' })); await W(50);
        assert($('.sr-row.sel .sr-title').textContent === 'CHARMELEON', 'the arrow chooses the next');
        inp.onkeydown(new KeyboardEvent('keydown', { key: 'Enter' })); await W(300);
        assert(!$('.sr-box') && $('.bd-node') && App.getLists().species[PokemonTab.sel] === 'CHARMELEON', 'Enter opens its board');
        // elsewhere the usual search in the middle
        App.show('items'); await W(100); Search.open();
        assert($('.sr-box') && !$('.sr-fly'), 'on another screen the search is in the middle');
      } finally { const x = $('.sr-input'); if (x) x.onkeydown(new KeyboardEvent('keydown', { key: 'Escape' })); App.show(was || 'home'); }
      return 'CHARMANDER first, flew, CHARMELEON opened';
    });
    await test('stamps: the buildings of FireRed, a Pokémon Center with its door into a copied inside', () => stampCheck([3, 0], 2, 12));
    await test('stamps: the same in Emerald', async () => {
      let b = null; try { b = await Host.readFile('Z:/Projects/Pokemon Editor/ROMs/Base/Pokemon - Emerald Version (USA, Europe).gba'); } catch (e) { /* not on this computer */ }
      if (!b || !b.length) return 'Emerald not on this computer (skipped)';
      const keep = R().u8.slice().buffer;
      await App.load(b.slice().buffer, 'em.gba');
      try { return stampCheck([0, 9], 1, 1); } finally { await App.load(keep, 'base.gba'); }
    });
    // the new-Pokémon wizard (js/monwizard.js): a picture with two shapes = front + back; a free slot becomes the new
    // Pokémon with everything the game reads for it; undo gives back the ROM as it was
    const monCheck = () => {
      const W = MonWizard.api, r = R(), keep = crc(r.u8);
      const cv = h('canvas', { width: 400, height: 200 }), c = cv.getContext('2d');
      c.fillStyle = '#fff'; c.fillRect(0, 0, 400, 200);
      for (const [x, col] of [[100, '#d04040'], [300, '#4060d0']]) { c.fillStyle = '#202020'; c.beginPath(); c.arc(x, 110, 72, 0, 7); c.fill(); c.fillStyle = col; c.beginPath(); c.arc(x, 110, 66, 0, 7); c.fill(); }
      c.fillStyle = '#fff'; c.fillRect(80, 90, 12, 12); c.fillRect(110, 90, 12, 12);
      const pic = W.pictures(cv, 'medium');
      assert(!pic.backMade && pic.front.some(v => v) && pic.back.some(v => v), 'front + back from one picture');
      const list = W.slots(), slot = list.find(s => s.free) || list.find(s => s.light);
      assert(slot, 'no free slot');
      const D = W.newDraft(); D.sp = slot.sp; D.pic = pic; D.name = 'NEWMON'; D.types = [10, 10]; W.refresh(D, 'types'); D.stage = 'first3'; W.refresh(D, 'stats');
      D.float = true; D.text = 'A test Pokémon made by the test suite. It is red and round, and it floats.';
      const sp = W.create(D), m = W.read(sp), o = G().offsets;
      assert(m.name === 'NEWMON' && m.types.join() === '10,10' && m.stats.reduce((a, b) => a + b, 0) === W.targetTotal('first3'), 'name, types, stats: ' + JSON.stringify(m));
      assert(m.learnset.length && m.learnset[0].lvl === 1, 'moves');
      assert(m.front && m.front[1] === 0 && m.elevation === 8, 'place in battle');
      if (!G().isEmerald && o.nationalDexFn >= 0 && sp > 151) assert(r.r16(o.nationalDexFn) === 0x2001, 'FireRed: the National Pokédex from the start (or it cannot evolve / show its page)');
      assert(!W.canCry(sp) || m.cry === W.cryBytes(D.cry), 'cry');
      assert(m.dex && m.dex.text.replace(/\\n|\n/g, ' ').replace(/\s+/g, ' ').startsWith('A test Pokémon made by the test suite.'), 'Pokédex text: ' + (m.dex && m.dex.text));
      const pc = PokemonTab._api.picture(sp, 'front', false);
      assert(pc && [...pc.px.subarray(0, 4096)].join() === [...pic.front].join(), 'the front picture');
      if (o.iconTable >= 0) assert(PokemonTab._api.icon(sp).px.subarray(0, 1024).some(v => v), 'the icon');
      W.undo();
      assert(crc(r.u8) === keep, 'undo');
      return slot.sp + ' (' + slot.name + ') -> NEWMON, like ' + App.getLists().species[D.tpl];
    };
    await test('pixel editor: pen, shapes, flip, turn, select, copy and paste, remove background, undo and redo', async () => {
      const W = 16, px = new Uint8Array(W * W), pal = Array.from({ length: 16 }, (_, i) => (i * 0x0842) & 0x7FFF);
      const ed = PixelEditor({ px, w: W, h: W, pal, transparent: true, zoom: 8 }); document.body.append(ed.el);
      let commits = 0; ed.onDraw(() => commits++);
      const count = v => px.filter(x => x === v).length;
      // the mouse: pointer events on the canvas
      const cv = ed.el.querySelector('canvas.editor-canvas');
      const ev = (type, x, y) => { const r = cv.getBoundingClientRect(); cv.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, buttons: 1, pointerId: 7, clientX: r.left + (x + .5) * 8, clientY: r.top + (y + .5) * 8 })); };
      const drag = (pts) => { ev('pointerdown', ...pts[0]); for (const p of pts.slice(1)) ev('pointermove', ...p); ev('pointerup', ...pts[pts.length - 1]); };
      try {
        // the pen leaves no gaps: one jump from (0,0) to (10,5) draws the 11 pixels of the line
        ed.setTool('pen'); ed.color = 3; drag([[0, 0], [10, 5]]);
        assert(count(3) === 11, 'pen line has ' + count(3) + ' pixels, expected 11');
        assert(ed.px === px, 'the editor replaced its pixel array');
        ed.undo(); assert(count(3) === 0, 'undo did not clear the stroke');
        ed.redo(); assert(px[5 * W + 10] === 3 && count(3) === 11, 'redo did not bring it back');
        ed.undo();
        // clean lines: right then down by hand leaves the diagonal, not an L
        drag([[0, 0], [1, 0], [1, 1]]); assert(count(3) === 2 && px[1] === 0, 'clean line left the corner: ' + count(3));
        ed.undo();
        // a rectangle 4x3: 10 pixels, filled 12
        ed.color = 5; ed.shape('rect', 2, 8, 5, 10); assert(count(5) === 10, 'rectangle ' + count(5));
        ed.shape('rect', 2, 8, 5, 10, true); assert(count(5) === 12, 'filled rectangle ' + count(5));
        ed.color = 3; ed.stroke([[0, 0], [10, 5]]);
        // flip twice and turn four times give back the same picture
        const before = px.slice();
        ed.flip('h'); assert(px.some((v, i) => v !== before[i]), 'flip changed nothing');
        ed.flip('h'); assert(px.every((v, i) => v === before[i]), 'flipping twice is not the same');
        for (let k = 0; k < 4; k++) ed.rotate();
        assert(px.every((v, i) => v === before[i]), 'four turns are not the same');
        // select and move one pixel right
        ed.select({ x: 2, y: 8, w: 4, h: 3 }); ed.nudge(1, 0); ed.drop();
        assert(px[8 * W + 2] === 0 && px[8 * W + 6] === 5 && count(5) === 12, 'the selection did not move');
        // copy, delete, paste back
        ed.copy(); ed.del(); assert(count(5) === 0, 'delete left pixels');
        ed.paste(); ed.drop(); assert(count(5) === 12 && px[8 * W + 6] === 5, 'paste did not bring the part back');
        // drag the selection with the mouse
        ed.select({ x: 3, y: 8, w: 4, h: 3 }); drag([[4, 9], [4, 12]]); ed.drop();
        assert(px[11 * W + 3] === 5 && px[8 * W + 3] === 0, 'dragging the selection did not move it');
        ed.select(null); ed.setTool('pen');
        // replace a colour everywhere
        ed.setTool('replace'); ed.color = 9; drag([[0, 0]]); assert(count(3) === 0 && count(9) === 11, 'replace left ' + count(3));
        // remove background: the colour around the picture becomes transparent, the inside stays
        px.fill(7); px[8 * W + 8] = 2; ed.redraw(); ed.removeBackground();
        assert(px[0] === 0 && px[8 * W + 8] === 2 && count(7) === 0, 'the background was not removed');
        ed.undo(); assert(count(7) === W * W - 1, 'undo of remove background');
        assert(commits > 10, 'onDraw fired only ' + commits + ' times');
        return commits + ' changes';
      } finally { ed.el.remove(); }
    });
    await test('new Pokémon wizard: a free slot becomes a new Pokémon (FireRed)', () => monCheck());
    await test('new Pokémon wizard: the same in Emerald', async () => {
      let b = null; try { b = await Host.readFile('Z:/Projects/Pokemon Editor/ROMs/Base/Pokemon - Emerald Version (USA, Europe).gba'); } catch (e) { /* not on this computer */ }
      if (!b || !b.length) return 'Emerald not on this computer (skipped)';
      const keep = R().u8.slice().buffer;
      await App.load(b.slice().buffer, 'em.gba');
      try { return monCheck(); } finally { await App.load(keep, 'base.gba'); }
    });

    // ---------- History (js/history.js): every change a step, back / forward, snapshots, kept beside the ROM ----------
    const histKeep = R().u8.slice().buffer, tick = () => wait(20);
    await test('History: a change is one step; typing is one step; a new edit after going back deletes the later steps', async () => {
      const b = await Host.readFile(baseRom); await App.load(b.slice().buffer, 'hist.gba');
      const o = PokemonTab._api.base(6) + 1, v = R().u8[o];
      assert(History.info().on && History.info().steps === 0, 'not a fresh history');
      R().w8(o, v + 6); await tick();
      History.label('Defense'); R().w8(o + 1, 80); await tick(); History.label('Defense'); R().w8(o + 1, 81); await tick();
      assert(History.info().steps === 2, 'typing in one field should be one step: ' + History.info().steps);
      History.back(); History.back(); assert(R().u8[o] === v && History.info().cur === 0, 'back');
      History.forward(); assert(R().u8[o] === v + 6 && R().u8[o + 1] !== 81, 'forward');
      R().w8(o + 2, 99); await tick();
      const i = History.info(); assert(i.steps === 2 && i.cur === 2 && !i.canForward, 'the greyed step was not deleted: ' + JSON.stringify(i));
      History.goTo(0); assert(crc(R().u8) === crc(b), 'the start is not the ROM as opened');
      return 'ok';
    });
    await test('History: the world view edit log, project data, a ROM grown to 32 MB, a snapshot', async () => {
      App.show('maps'); await wait(500);
      const W = WorldTab._test, n0 = W.S.log.length, o = PokemonTab._api.base(7) + 1;
      W.op('test op', () => R().w8(o, 50), { t: 'raw', label: 'test op' }); await tick();
      assert(W.S.log.length === n0 + 1, 'the op was not logged');
      History.back(); assert(W.S.log.length === n0 && R().u8[o] !== 50, 'back did not take the op off the log');
      History.forward(); assert(W.S.log.length === n0 + 1 && R().u8[o] === 50, 'forward did not put it back');
      const s = Project.getData('story', () => ({ format: 'ember-story-1', chapters: [{ id: 'a', title: 'One', steps: [] }], characters: [] }));
      const t0 = s.chapters[0].title; s.chapters[0].title = 'Changed'; Project.setData('story', s); await tick();
      History.back(); assert(Project.getData('story').chapters[0].title === t0, 'the story did not go back');
      History.forward(); assert(Project.getData('story').chapters[0].title === 'Changed', 'the story did not come forward');
      const free = R().freeStart;
      MusicTab.expandRom(); await tick(); assert(R().u8.length === 0x2000000, 'not grown');
      History.back(); assert(R().u8.length === 0x1000000 && R().freeStart === free, 'not back to 16 MB');
      const id = History.snapshot('test'), q = PokemonTab._api.base(9) + 1, v = R().u8[q];
      R().w8(q, v ^ 1); await tick(); History.restoreSnapshot(id);
      assert(R().u8[q] === v && History.info().snaps === 1, 'the snapshot did not come back');
      App.show('home');
      return History.info().steps + ' steps';
    });
    await test('History: kept, and found again when the same ROM is opened; another ROM of that name does not get it', async () => {
      const b = await Host.readFile(baseRom);
      History.persist = true;
      try {
        await DB.del('history:hist2.gba').catch(() => {});
        await App.load(b.slice().buffer, 'hist2.gba');
        const o = PokemonTab._api.base(25) + 1; R().w8(o, 77); await tick(); R().w8(o + 4, 66); await tick();
        const want = crc(R().u8); await History.save();
        await App.load(b.slice().buffer, 'hist2.gba');
        assert(History.info().steps === 2 && crc(R().u8) === want, 'not brought back: ' + JSON.stringify(History.info()));
        const other = b.slice(); other[0x100000] ^= 0xFF;
        const keepToast = window.toast; let warned = '';                  // "the old history was put aside" is expected here
        window.toast = m => { warned = m; };
        try { await App.load(other.buffer, 'hist2.gba'); } finally { window.toast = keepToast; }
        assert(warned, 'no warning that the old history was put aside');
        assert(History.info().steps === 0 && crc(R().u8) === crc(other), 'given to another ROM');
        R().w8(o + 8, 55); await tick(); await History.save();             // the other ROM gets a history of its own
        await App.load(b.slice().buffer, 'hist2.gba');                     // the first one again: they take turns, nothing lost
        assert(History.info().steps === 2 && crc(R().u8) === want, 'the first history was lost: ' + JSON.stringify(History.info()));
        await History.save();
        await App.load(other.slice().buffer, 'hist2.gba');
        assert(History.info().steps === 1 && R().u8[o + 8] === 55, 'the second history was lost: ' + JSON.stringify(History.info()));
        return 'ok';
      } finally {
        History.persist = false;
        await DB.del('history:hist2.gba').catch(() => {}); await DB.del('history:hist2.gba.old').catch(() => {});
        await App.load(histKeep, 'base.gba');
      }
    });
    await test('History: a ROM opened by its path keeps it in <rom>.history beside it, and the ROM file is never written', async () => {
      const b = await Host.readFile(baseRom), p = out + '/history-' + lang + '-' + Date.now() + '/fr.gba';
      await Host.writeFile(p, b);
      History.persist = true;
      try {
        await FileLink.openPath(p);
        assert(History.info().where === 'file' && History.info().steps === 0, 'not kept beside the file: ' + JSON.stringify(History.info()));
        const o = PokemonTab._api.base(3) + 1; R().w8(o, 99); await tick(); R().w8(o + 1, 98); await tick();
        const want = crc(R().u8); await History.save();
        assert((await Host.exists(p + '.history')).file, 'no fr.gba.history');
        assert(crc(await Host.readFile(p)) === crc(b), 'the ROM file itself was written');
        await FileLink.openPath(p);
        assert(History.info().steps === 2 && crc(R().u8) === want, 'not brought back from the file: ' + JSON.stringify(History.info()));
        return 'fr.gba.history ' + ((await Host.readFile(p + '.history')).length >> 10) + ' KB';
      } finally {
        History.persist = false; FileLink.detach();
        await App.load(histKeep, 'base.gba');
      }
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
    const tick = () => wait(20);
    await test('project: History keeps what was not saved yet, and brings it back when the project is opened again', async () => {
      History.persist = true;
      try {
        await Project.save(true); R().dirty = false; await Project.open(dir);
        const t = G().offsets.trainers + 415 * 40, v = R().u8[t + 2];
        R().w8(t + 2, v ^ 0x11); await tick(); const want = crc(R().u8);
        await History.save();
        assert((await Host.exists(dir + '/history.json')).file, 'no history.json in the project');
        R().dirty = false; await Project.open(dir);                        // reopened without "Save"
        assert(crc(R().u8) === want, 'the unsaved change did not come back: ' + JSON.stringify(History.info()));
        History.back(); assert(R().u8[t + 2] === v, 'one step back');
        History.forward(); await Project.save(true);
        return History.info().steps + ' steps';
      } finally { History.persist = false; }
    });
    await test('project: a new Pokémon survives save and reopen', async () => {
      const W = MonWizard.api, cv = h('canvas', { width: 120, height: 120 }), c = cv.getContext('2d');
      c.fillStyle = '#fff'; c.fillRect(0, 0, 120, 120); c.fillStyle = '#30a050'; c.beginPath(); c.arc(60, 64, 44, 0, 7); c.fill();
      const D = W.newDraft(); D.pic = W.pictures(cv, 'small'); D.name = 'SAVEMON'; W.create(D);
      const want = crc(R().u8), sp = D.sp; await Project.save(true); R().dirty = false; await Project.open(dir);
      assert(crc(R().u8) === want && App.getLists().species[sp] === 'SAVEMON', 'reopened ' + crc(R().u8) + ', saved ' + want);
      assert((Project.getData('monwizard', []) || []).some(m => m.sp === sp), 'the wizard list');
      return sp;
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
    if (q.get('grep')) only = new RegExp(q.get('grep'), 'i');
    try {
      if (q.get('part') !== 'B') await partA();
      if (q.get('part') !== 'A') await partB();
    } catch (e) { results.push({ name: 'suite', ok: false, msg: e.message }); }
    window.__testDone = { results, steps: window.__testSteps || [] };
  }
  return { run };
})();
