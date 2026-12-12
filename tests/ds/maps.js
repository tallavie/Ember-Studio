// node tests/ds/maps.js <rom.nds>... : the maps of the game are read and written back the same.
// 1) the header table is found (one record a map) and every header, matrix, chunk and events file written back from what
//    was read is byte for byte the same; 2) an edit of permissions, events or a header changes only its own bytes in the
//    built game, Undo takes it back, and the permissions written at build time equal a rebuilt land NARC.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..', 'js', 'ds');
const NDS = require(path.join(root, 'nds.js')), DSText = require(path.join(root, 'text.js'));
global.NDS = NDS; global.DSText = DSText;
const DSGame = require(path.join(root, 'game.js'));
const DSMaps = require(path.join(root, 'mapdata.js'));
const DSMapItems = require(path.join(root, 'mapitems.js')), DSMapSprites = require(path.join(root, 'mapsprites.js')), DSMapCells = require(path.join(root, 'mapcells.js'));
global.DSMapItems = DSMapItems; global.DSGfx = require(path.join(root, 'gfx.js'));
const DSMapMons = require(path.join(root, 'mapmons.js'));

let fails = 0;
const check = (ok, what) => { if (!ok) { fails++; console.log('  FAIL ' + what); } return ok; };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
// the byte ranges where two images differ: [[start, end)...]
function diff(a, b) {
  if (a.length !== b.length) return [[-1, -1]];
  const out = []; let s = -1;
  for (let i = 0; i < a.length; i++) { if (a[i] !== b[i]) { if (s < 0) s = i; } else if (s >= 0) { out.push([s, i]); s = -1; } }
  if (s >= 0) out.push([s, a.length]);
  return out;
}
const inFile = (img, id, ranges) => { const [s, e] = img.fat[id]; return ranges.every(([a, b]) => a >= s && b <= e); };

for (const f of process.argv.slice(2)) {
  const t0 = Date.now();
  const img = new NDS.Image(fs.readFileSync(f), path.basename(f));
  const g = DSGame.detect(img), M = DSMaps.of(g), kind = M.kind;
  console.log(`== ${g.name} (${img.code}): ${M.count} maps, code ${img.codePacked ? 'packed (BLZ, ' + img.arm9Code().length + ' bytes unpacked)' : 'not packed'}, headers at arm9+0x${M.tableOff.toString(16)}`);

  // ---------- the headers ----------
  const hs = M.headers();
  check(hs.length === img.file(DSMaps.FILES[kind].mapname).length / 16, 'one header a map');
  let bad = 0;
  for (const h of hs) if (!same(DSMaps.encodeHeader(kind, h), M.table().subarray(h.i * 24, h.i * 24 + 24))) bad++;
  check(bad === 0, 'headers written back differ: ' + bad);
  { let n = 0, got = 0, sn = 0, sg = 0;      // people and signs with a script of their map's own file: most say a line found this way
    for (const h of hs) {
      if (h.events >= M.eventCount) continue;
      const E = M.events(h.events);
      for (const e of E.obj) if (e.script && !e.trainer && e.script < 1000) { n++; if (M.says(h.i, e.script)) got++; }
      for (const b of E.bg) if (b.type !== 2 && b.script < 8000) { sn++; if (M.says(h.i, b.script)) sg++; }
    }
    check(n > 500 && got / n > 0.55, 'people who say a line: ' + got + ' of ' + n);
    check(sn > 300 && sg / sn > 0.6, 'signs with their text: ' + sg + ' of ' + sn); }
  if (kind === 'pt') {
    const t = hs[411];
    check(t.id === 'T01' && M.placeName(411) === 'Twinleaf Town' && t.matrix === 0 && t.events === 390, 'Twinleaf: ' + JSON.stringify(t));
    // the same table game.js finds for the wild areas
    const areas = g.areaNames(), tw = areas && areas.get(t.wild);
    check(!!tw && tw.includes('Twinleaf Town'), 'Twinleaf\'s wild area');
    // what a person says: the Collector by the player's house (script 5) says line 11 of Twinleaf's text
    check(/^Technology just blows me away/.test(M.says(411, 5)), 'the Collector\'s line: ' + M.says(411, 5).slice(0, 40));
  } else {
    const nb = hs.find(h => h.id === 'T20');
    check(!!nb && M.placeName(nb.i) === 'New Bark Town' && nb.matrix === 0, 'New Bark Town: ' + JSON.stringify(nb));
    check(hs.some(h => h.weather === 1 && /Route 33/.test(M.placeName(h.i))), 'Route 33 rains');
  }

  // ---------- every matrix, chunk and events file written back the same ----------
  const mx = M.arcOf('matrix'); bad = 0;
  for (let i = 0; i < mx.length; i++) if (!same(DSMaps.encodeMatrix(DSMaps.parseMatrix(mx[i])), mx[i])) bad++;
  check(bad === 0, 'matrices written back differ: ' + bad + ' of ' + mx.length);
  const ld = M.arcOf('land'); bad = 0; let props = 0;
  for (let i = 0; i < ld.length; i++) { const L = DSMaps.parseLand(kind, ld[i]); props += L.props.length; if (!same(DSMaps.encodeLand(kind, L), ld[i])) bad++; }
  check(bad === 0, 'chunks written back differ: ' + bad + ' of ' + ld.length);
  const ev = M.arcOf('events'); bad = 0; let nev = 0;
  for (let i = 0; i < ev.length; i++) { const E = DSMaps.parseEvents(ev[i]); nev += DSMaps.KINDS.reduce((a, k) => a + E[k].length, 0); if (!same(DSMaps.encodeEvents(E), ev[i])) bad++; }
  check(bad === 0, 'events files written back differ: ' + bad + ' of ' + ev.length);
  console.log(`  ${mx.length} matrices, ${ld.length} chunks (${props} buildings), ${ev.length} events files (${nev} events): written back byte for byte`);

  // every map's cells and events are inside its matrix
  bad = 0; let noCells = 0;
  for (const h of hs) { if (h.matrix >= M.matrixCount || h.events >= M.eventCount) { bad++; continue; } if (!M.cells(h.i).length) noCells++; }
  check(bad === 0, 'headers pointing outside their files: ' + bad);

  // ---------- an edit of permissions ----------
  const home = kind === 'pt' ? 411 : hs.find(h => h.id === 'T20').i;
  const cell = M.cells(home)[0], l = M.matrix(hs[home].matrix).land[cell];
  const p0 = M.perm(l).slice(), p1 = p0.slice();
  const at = (5 * 32 + 7) * 2;                        // tile (7, 5) of the chunk: blocked, and tall grass
  p1[at] = 2; p1[at + 1] ^= 0x80;
  g.change('perm', () => M.setPerms(new Map([[l, p1]])));
  check(g.undo.length === 1 && same(M.perm(l), p1), 'the permission edit is a History step');
  const out1 = img.build().u8;
  const d1 = diff(out1, img.u8);
  check(d1.length === 1 && d1[0][1] - d1[0][0] <= 2 && inFile(img, img.id(DSMaps.FILES[kind].land), d1), 'a permission edit changes 2 bytes of land data: ' + JSON.stringify(d1.slice(0, 4)));
  // the same as rebuilding the land NARC with the edited chunk
  {
    const id = img.id(DSMaps.FILES[kind].land), n = NDS.NARC.parse(img.file(id)), files = n.files.slice(), c = files[l].slice();
    c.set(p1, DSMaps.permAt(kind, c)); files[l] = c;
    const img2 = new NDS.Image(img.u8, 'ref'); img2.set(id, NDS.NARC.build(files, { fnt: n.fnt, pad: n.pad, flags: n.flags }));
    check(same(img2.build().u8, out1), 'permissions written at build time = a rebuilt land NARC');
  }
  g.back();
  check(same(M.perm(l), p0) && !img.overrides.has(DSMaps.PERM), 'Undo takes the permissions back');
  check(diff(img.build().u8, img.u8).length === 0, 'after Undo the game builds as it came');
  g.forward();
  check(same(M.perm(l), p1), 'Redo puts them back');
  g.goTo(0);

  // ---------- an edit of events: one person moved ----------
  const e = hs[home].events, E = JSON.parse(JSON.stringify(M.events(e)));
  check(E.obj.length > 0, 'the home town has people');
  E.obj[0].x += 1; E.obj[0].z -= 1;
  g.change('move', () => M.setEvents(e, E));
  check(M.events(e).obj[0].x === E.obj[0].x && M.events(e).obj[0].z === E.obj[0].z, 'the person moved');
  const d2 = diff(img.build().u8, img.u8);
  check(d2.length >= 1 && inFile(img, img.id(DSMaps.FILES[kind].events), d2) && d2.reduce((a, [s, t]) => a + t - s, 0) <= 4, 'moving a person changes only its x and z: ' + JSON.stringify(d2.slice(0, 4)));
  g.goTo(0);
  check(!img.overrides.size, 'back to the game as it came');

  // ---------- an edit of a header ----------
  if (M.writable) {
    const w0 = hs[home].weather;
    g.change('weather', () => M.setHeader(home, 'weather', 2));
    check(M.header(home).weather === 2, 'the weather changed');
    const d3 = diff(img.build().u8, img.u8), want = img.arm9.off + M.tableOff + home * 24 + 20;
    check(d3.length === 1 && d3[0][0] === want && d3[0][1] === want + 1, 'a header edit changes one byte of the game code: ' + JSON.stringify(d3));
    g.back();
    check(M.header(home).weather === w0 && diff(img.build().u8, img.u8).length === 0, 'Undo takes the header back');
    g.goTo(0);
  } else {
    let threw = false; try { g.change('weather', () => M.setHeader(home, 'weather', 2)); } catch (x) { threw = true; }
    check(threw && !img.overrides.size, 'HeartGold / SoulSilver headers are read-only');
  }
  // ---------- item balls and hidden items: every one found, an edit changes only its own bytes ----------
  {
    const I = DSMapItems, SC = img.id(DSMaps.FILES[kind].scripts);
    let balls = 0, ballMiss = 0, hid = 0, hidMiss = 0, nameNoData = 0, dataNoName = 0, firstBall = null, firstHid = null;
    const isBallName = gfx => /item ball|poke ?ball|monstarball/i.test(DSMapSprites[kind][gfx] || '');
    for (let f = 0; f < M.eventCount; f++) {
      let E; try { E = M.events(f); } catch (x) { continue; }
      for (const o of E.obj) {
        const b = I.ball(M, o);
        if (o.script >= I.BALL && o.script < I.HIDDEN) { balls++; if (!b) ballMiss++; else if (!firstBall) firstBall = { f, o }; }
        if (isBallName(o.gfx) && !b) nameNoData++; if (b && !isBallName(o.gfx)) dataNoName++;
      }
      for (const bg of E.bg) if (bg.type === 2) { hid++; const x = I.hidden(M, bg); if (!x) hidMiss++; else if (!firstHid) firstHid = { f, bg, x }; }
    }
    const T9 = I.hiddenTable(M);
    check(balls > 200 && ballMiss === 0, `item balls: ${ballMiss} of ${balls} people with an item script not read`);
    check(hid > 200 && hidMiss === 0 && T9, `hidden items: ${hidMiss} of ${hid} not in the table`);
    // a ball gives something else: only its two numbers in the scripts' file change; Undo takes it back
    const b0 = I.ball(M, firstBall.o), it = b0.item === 17 ? 18 : 17;
    g.change('ball', () => I.setBall(M, firstBall.o, { item: it, qty: 3 }));
    const b1 = I.ball(M, firstBall.o);
    check(b1.item === it && b1.qty === 3, 'the ball gives the new item');
    const d4 = diff(img.build().u8, img.u8);
    check(d4.length >= 1 && inFile(img, SC, d4) && d4.reduce((a, [s, t]) => a + t - s, 0) <= 4, 'a ball edit changes only its item and count: ' + JSON.stringify(d4.slice(0, 4)));
    g.back();
    check(I.ball(M, firstBall.o).item === b0.item && !img.overrides.size && diff(img.build().u8, img.u8).length === 0, 'Undo takes the ball back');
    g.goTo(0);
    // a hidden item: Platinum writes the table entry in the game code; HeartGold / SoulSilver keep it packed (read only)
    if (I.hiddenWritable(M)) {
      const x0 = firstHid.x, it2 = x0.item === 17 ? 18 : 17;
      g.change('hidden', () => I.setHidden(M, firstHid.bg, { item: it2, qty: 2 }));
      const x1 = I.hidden(M, firstHid.bg), d5 = diff(img.build().u8, img.u8), at = img.arm9.off + x0.at;
      check(x1.item === it2 && x1.qty === 2, 'the hidden item gives the new item');
      check(d5.length >= 1 && d5.every(([s, t]) => s >= at && t <= at + 3), 'a hidden item edit changes only its entry: ' + JSON.stringify(d5));
      g.back();
      check(I.hidden(M, firstHid.bg).item === x0.item && diff(img.build().u8, img.u8).length === 0, 'Undo takes the hidden item back');
      g.goTo(0);
    } else {
      let threw = false; try { g.change('hidden', () => I.setHidden(M, firstHid.bg, { item: 18, qty: 2 })); } catch (x) { threw = true; }
      check(threw && !img.overrides.size, 'HeartGold / SoulSilver hidden items are read-only');
    }
    // the fullest events file takes new item balls until the game's limit (2048 bytes, the buffer the game reads it
    // into): then it refuses, and the refused step leaves nothing behind (its new script neither)
    {
      const A = M.arcOf('events'); let big = 0; A.forEach((d, f) => { if (d.length > A[big].length) big = f; });
      const fill = (what, add) => {
        let threw = null, fitted = 0, clean = true;
        for (let n = 0; n < 60 && !threw; n++) {
          const before = new Map(img.overrides);
          try { g.change('fill', () => add(n)); fitted++; }
          catch (e) { threw = e; clean = before.size === img.overrides.size && [...before].every(([k, v]) => img.overrides.get(k) === v); }
        }
        g.goTo(0);
        return { threw, fitted, clean: clean && !img.overrides.size };
      };
      const p = fill('people', n => { const E = JSON.parse(JSON.stringify(M.events(big))); E.obj.push(Object.assign({}, E.obj[0], { id: 100 + n, flag: 0, script: 0xFFFF })); M.setEvents(big, E); });
      check(p.threw && /cannot load/.test(p.threw.message) && p.clean, 'the fullest map (' + A[big].length + ' bytes) refuses a person after ' + p.fitted + ' more, and keeps nothing of the refused one');
      const free = I.freeFlags(M).length, b = fill('balls', n => I.addBall(M, hs[home].events, { id: 100 + n, x: n, z: 0 }, { item: 17, qty: 1 }));
      check(b.threw && /free flag/.test(b.threw.message) && b.fitted === free && b.clean, 'new balls stop when the ' + free + ' free flags are used, leaving nothing behind');
    }
    // the trainers on the maps (People & doors' Trainer row and + Trainer): every one is a trainer of the game
    {
      const T = I.users(M).trainers; let people = 0; for (const l of T.values()) people += l.length;
      check(T.size > 300 && [...T.keys()].every(t => t > 0 && t < g.trainerCount), 'trainers on the maps: ' + T.size + ' trainers, ' + people + ' people');
    }
    // a new item ball: a script of its own at the end of the item scripts' file and a free flag; every old ball still
    // gives what it gave; the built game reads the same; Undo takes all of it back
    {
      const before = []; for (let f = 0; f < M.eventCount; f++) for (const o of M.events(f).obj) { const b = I.ball(M, o); if (b) before.push(b.item * 100 + b.qty); }
      const free = I.freeFlags(M), ef = hs[home].events, n0 = M.events(ef).obj.length;
      check(free.length > 0 && free.every(f => I.FREE[kind].includes(f)), 'free flags for a new ball: ' + free.length);
      let k = -1;
      g.change('new ball', () => { k = I.addBall(M, ef, { id: 200, x: 5, z: 5 }, { item: 50, qty: 2 }); });
      const nb = M.events(ef).obj[k], b = I.ball(M, nb);
      check(k === n0 && b && b.item === 50 && b.qty === 2 && nb.flag === free[0] && nb.gfx === 87, 'the new ball gives 2 Rare Candy with flag ' + nb.flag + ' (script ' + nb.script + ')');
      const after = []; for (let f = 0; f < M.eventCount; f++) for (const o of M.events(f).obj) { const x = I.ball(M, o); if (x && o !== nb) after.push(x.item * 100 + x.qty); }
      check(after.length === before.length && after.every((v, j) => v === before[j]), 'every old ball still gives what it gave');
      check(!I.freeFlags(M).includes(nb.flag), 'its flag is no longer offered');
      const out = img.build().u8, img2 = new NDS.Image(out, 'built.nds'), g2 = DSGame.detect(img2), M2 = DSMaps.of(g2), b2 = I.ball(M2, M2.events(ef).obj[k]);
      check(b2 && b2.item === 50 && b2.qty === 2, 'the built game has the new ball and its script');
      const EVF = img.id(DSMaps.FILES[kind].events); let other = 0;
      for (let id = 0; id < img.fat.length; id++) if (id !== SC && id !== EVF && !same(img2.file(id), img.file(id))) other++;
      check(other === 0 && same(img2.arm9Code(), img.arm9Code()), 'only the scripts and events files change: ' + other + ' other files differ');
      g.back();
      check(!img.overrides.size && diff(img.build().u8, img.u8).length === 0, 'Undo takes the new ball back');
      g.goTo(0);
    }
    // Move borders: a map takes a cell beside it from the land between places (map 0); one u16 of the region's matrix
    // changes, nothing else; a cell with another map's events in it is refused and leaves nothing; Undo is clean
    {
      const C = DSMapCells, mx = M.matrix(0), MXF = img.id(DSMaps.FILES[kind].matrix);
      let take = null, refuse = null;
      for (const hd of hs) {
        if (hd.matrix !== 0 || !hd.i) continue;
        for (const t of C.around(M, hd.i)) {
          if (!take && !t.why && t.from === 0) take = { b: hd.i, t };
          if (!refuse && /stop working/.test(t.why)) refuse = { b: hd.i, t };
        }
        if (take && refuse) break;
      }
      check(take && refuse, 'a cell a map can take (' + (take && M.placeName(take.b)) + ') and one it cannot (' + (refuse && M.placeName(refuse.b)) + ')');
      if (take && refuse) {
        let threw = null; try { g.change('refused cell', () => C.take(M, refuse.b, refuse.t.c)); } catch (e) { threw = e; }
        check(threw && /stop working/.test(threw.message) && !img.overrides.size, 'a cell with another map\'s events in it is refused and leaves nothing');
        const n0 = M.cells(take.b).length, was = M.arcOf('matrix')[0];
        g.change('take a cell', () => C.take(M, take.b, take.t.c));
        const mx2 = M.matrix(0), d = diff(M.arcOf('matrix')[0], was);
        check(mx2.headers[take.t.c] === take.b && M.cells(take.b).length === n0 + 1 && mx2.land.every((v, c) => v === mx.land[c]), 'the map now owns the cell, every chunk stays');
        const nb = d.reduce((a, [s0, e]) => a + e - s0, 0);
        check(d.length === 1 && nb >= 1 && nb <= 2, 'one u16 of the region\'s matrix changed: ' + nb + ' bytes');
        const img2 = new NDS.Image(img.build().u8, 'built.nds'); let other = 0;
        for (let id = 0; id < img.fat.length; id++) if (id !== MXF && !same(img2.file(id), img.file(id))) other++;
        check(other === 0 && same(img2.arm9Code(), img.arm9Code()) && DSMaps.of(DSGame.detect(img2)).matrix(0).headers[take.t.c] === take.b, 'only the matrix file changes, and the built game reads it: ' + other + ' other files differ');
        g.back();
        check(!img.overrides.size && M.cells(take.b).length === n0 && diff(img.build().u8, img.u8).length === 0, 'Undo gives the cell back');
        g.goTo(0);
        let can = 0, cells = 0; for (const hd of hs) if (hd.matrix === 0 && hd.i) for (const t of C.around(M, hd.i)) { cells++; if (!t.why) can++; }
        console.log(`  borders: ${M.placeName(take.b)} takes a cell from the land between places (one u16 of the matrix); ${can} of ${cells} cells beside a map can change hands; ${M.placeName(refuse.b)} is refused one`);
      }
    }
    // a Pokémon that stands there (Drag onto the map): a script of its own at the end of the map's scripts file, a free
    // flag; every other script of that file is the same; it reads back; its level and species change in place; only
    // the scripts and events files change; Undo is clean
    {
      const st = DSMapMons.standing(M), hi = hs[home].i, hd = M.header(hi), sp = kind === 'pt' ? 487 : 143;
      check(st.length === (kind === 'pt' ? 36 : 493) && st.every(x => x.gfx > 0), 'Pokémon that can stand on a map: ' + st.length);
      const was = M.arcOf('scripts')[hd.script], N = DSMapItems.starts(was).length, flag = DSMapItems.freeFlags(M)[0];
      let k = -1; g.change('a Pokémon', () => { k = DSMapMons.addMon(M, hi, { id: 201, x: 6, z: 6 }, { species: sp }); });
      const o = M.events(hd.events).obj[k], mo = DSMapMons.monOf(M, hi, o), now = M.arcOf('scripts')[hd.script];
      check(mo && mo.species === sp && mo.level === 30 && mo.flag === flag && o.flag === flag && o.script === N + 1 && o.gfx === DSMapMons.gfxOf(M, sp), 'the new Pokémon reads back: ' + JSON.stringify(mo) + ', script ' + o.script);
      check(same(now.subarray(N * 4 + 4, was.length + 4), was.subarray(N * 4)) && DSMapItems.starts(now).slice(0, N).every((a, j) => a === DSMapItems.starts(was)[j] + 4), 'every other script of the map is unchanged');
      g.change('its level', () => DSMapMons.setMon(M, hi, o, { level: 50, species: st[0].species }));
      const m2 = DSMapMons.monOf(M, hi, o), d2 = diff(M.arcOf('scripts')[hd.script], now).reduce((a, [s0, e]) => a + e - s0, 0);
      check(m2 && m2.level === 50 && m2.species === st[0].species && d2 <= 6, 'level and species change in place: ' + d2 + ' bytes');
      const img2 = new NDS.Image(img.build().u8, 'built.nds'), M2 = DSMaps.of(DSGame.detect(img2)), EVF = img.id(DSMaps.FILES[kind].events);
      let other = 0; for (let id = 0; id < img.fat.length; id++) if (id !== SC && id !== EVF && !same(img2.file(id), img.file(id))) other++;
      const b2 = DSMapMons.monOf(M2, hi, M2.events(hd.events).obj[k]);
      check(b2 && b2.level === 50 && other === 0 && same(img2.arm9Code(), img.arm9Code()), 'the built game reads it, only the scripts and events files change: ' + other + ' other files differ');
      g.back(); g.back();
      check(!img.overrides.size && diff(img.build().u8, img.u8).length === 0, 'Undo takes the Pokémon back');
      g.goTo(0);
      console.log(`  a Pokémon on a map: ${st.length} can stand there; ${M.placeName(hi)} gets one with script ${o.script} and flag ${flag}`);
    }
    console.log(`  items: ${balls} item balls (file ${I.ballFile(M)}), ${hid} hidden items (table at arm9+0x${T9.at.toString(16)}, ${T9.count} entries); sprite named a ball without an item script ${nameNoData}, item script on another sprite ${dataNoName}`);
  }
  console.log(`  edits: permissions, events and headers change only their own bytes; Undo and Redo work (${noCells} maps have no cell of their own) · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
console.log(fails ? fails + ' FAILED' : 'all good');
process.exit(fails ? 1 : 0);
