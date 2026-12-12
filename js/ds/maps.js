// World › Maps (Ember Studio DS): the region of the game on the 0.7 board, and one map on the 0.7 workbench.
//   Region   matrix 0 (the whole region) drawn from the game: every tile coloured by its ground type, blocked tiles dark,
//            the borders between maps, people and doors as dots, the place names. Pan and zoom like every board. A click
//            picks a map (the floating "This map" card), a double click or the ladder's Editor opens it.
//   Editor   the workbench: the map's chunks and a dimmed ring of its neighbours. Tools: Collision and Ground types
//            (paint; one stroke = one History step), People & doors (drag to move, edit what each one is), Map header
//            (name, music, weather, wild area; Platinum only, HeartGold / SoulSilver keep their game code packed).
// The data is js/ds/mapdata.js. A chunk can be shared by several maps and an events file by two: the cards say so.
// Where you look (pan, zoom, tool, selection) lives here, not in the page: DS.redraw empties the screen on every Undo.
'use strict';

const DSMapsUI = (() => {
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstChild; };
  const ico = p => svg('<svg class="i" viewBox="0 0 16 16">' + p + '</svg>');
  const IC = {
    coll: '<circle cx="8" cy="8" r="5.5"/><path d="m4.2 11.8 7.6-7.6"/>',
    beh: '<path d="M2 13.5h12M4 13.5c0-3 .6-5.5 2-7.5M8 13.5c0-3.5.4-6.5 1.6-9M12 13.5c0-2.6-.8-4.8-2.2-6.6"/>',
    person: '<circle cx="8" cy="5" r="2.5"/><path d="M3 13.5c.6-2.6 2.6-4 5-4s4.4 1.4 5 4"/>',
    header: '<path d="M3.5 2.5h6l3 3v8h-9z"/><path d="M6 7.5h4.5M6 10h4.5M6 12.5h2.5"/>',
    fit: '<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/>',
    door: '<path d="M4 14V2.5h8V14M2.5 14h11"/><circle cx="9.6" cy="8.4" r=".7"/>',
    go: '<path d="M6 3.5 10.5 8 6 12.5"/>',
    warn: '<path d="M8 2 14.5 13.5h-13z"/><path d="M8 6.5v3.2M8 11.6v.1"/>',
  };
  const ltr = s => '⁦' + s + '⁩';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- colours: the ground types by group (the same numbers mean different things in the two games) ----------
  const GC = { ground: '#6F7B63', grass: '#4FA35A', tallgrass: '#2F7D3E', tree: '#2E5B37', sea: '#2C5A97', water: '#3F7FCB', puddle: '#5F8FB5', ice: '#A4D6E8',
    sand: '#CDB77C', cave: '#7C6651', ledge: '#B5894A', wall: '#8A8F96', slide: '#8BB7C8', climb: '#93705A', warp: '#E7C04A', bridge: '#9D7B57', snow: '#E4ECF0',
    mud: '#6E5036', magma: '#C9542F', berry: '#A3588E', bike: '#998CD0', thing: '#7E8B98', other: '#868B92' };
  const GN = { ground: 'Ground', grass: 'Tall grass', tallgrass: 'Very tall grass', tree: 'Headbutt tree', sea: 'Sea', water: 'Water', puddle: 'Puddle', ice: 'Ice',
    sand: 'Sand', cave: 'Cave or mountain floor', ledge: 'Ledge', wall: 'One-way edge', slide: 'Slide', climb: 'Rock Climb', warp: 'Door or warp', bridge: 'Bridge',
    snow: 'Snow', mud: 'Mud', magma: 'Magma', berry: 'Berry patch', bike: 'Bike ramp', thing: 'Furniture', other: 'Other' };
  const EVC = { obj: '#F06BA8', warp: '#46C36F', bg: '#A27BE0', trig: '#E5A93C' };
  const EVN = { obj: ['Person', 'People'], warp: ['Door', 'Doors'], bg: ['Sign', 'Signs'], trig: ['Trigger', 'Triggers'] };
  const ORDER = ['obj', 'warp', 'bg', 'trig'];             // the order a click finds them in (people on top)
  const BG = [20, 22, 24];
  const rgbOf = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const PAL = {};
  // per game: the colour of every behaviour, open and blocked, and dimmed (a neighbour's chunk)
  function pal(kind) {
    if (PAL[kind]) return PAL[kind];
    const P = { open: new Uint8Array(768), shut: new Uint8Array(768), dimOpen: new Uint8Array(768), dimShut: new Uint8Array(768) };
    const mix = (c, t, a) => c.map((v, i) => Math.round(v * (1 - a) + t[i] * a));
    for (let b = 0; b < 256; b++) {
      const c = rgbOf(GC[DSMaps.behGroup(kind, b)]), s = mix(c, [27, 29, 32], .62);
      P.open.set(c, b * 3); P.shut.set(s, b * 3); P.dimOpen.set(mix(c, BG, .6), b * 3); P.dimShut.set(mix(s, BG, .6), b * 3);
    }
    return (PAL[kind] = P);
  }

  // ---------- what this place remembers (not the page: it is drawn again on every Undo) ----------
  // look, k and alpha are how the map is shown (kept from one game to the next): the game's look or the ground types,
  // slanted (k = 0.5) or flat (0), and how strongly a paint tool's colours cover the map
  const S = { g: null, sel: null, rsel: null, click: { i: -1, t: 0 }, views: {}, tool: 'coll', block: true, size: 1, beh: 0, ev: null, hide: {}, B: null, keep: null, center: null,
    look: 'game', k: 0.5, alpha: 0.55, level: 'region', kindSel: null, mapOf: null, MB: null };
  const M = () => DSMaps.of(DS.g);
  function reset() {
    Object.assign(S, { g: DS.g, sel: null, rsel: null, click: { i: -1, t: 0 }, views: {}, tool: 'coll', block: true, size: 1, beh: 0, ev: null, hide: {}, B: null, keep: null, center: null,
      level: 'region', kindSel: null, mapOf: null, MB: null });
    W = null; RC = null; if (RM) RM.stop = true; RM = null;
  }
  const home = m => { const id = m.kind === 'pt' ? 'T01' : 'T20'; const h0 = m.headers().find(h => h.id === id); return h0 ? h0.i : 0; };
  const label = (m, i) => m.placeName(i) + ' ' + m.header(i).id;
  // a person's look as the game draws it (ds-mons' DSGfx.overworld, js/ds/gfx.js: the one overworld reader), else a 3D
  // model below, else null (berry soil, a look set by a variable). A canvas is made once per frame DSGfx gives (it gives
  // the same object until the model archive changes)
  const OWC = new WeakMap();
  const owPic = (m, gfx, dir) => { try { return typeof DSGfx !== 'undefined' && DSGfx.overworld ? DSGfx.overworld(m.g, gfx, { dir: dir & 3 }) : null; } catch (e) { return null; } };
  const owSprite = (m, gfx, dir) => {
    const pic = owPic(m, gfx, dir); if (!pic) return owModel(m, gfx);
    let c = OWC.get(pic); if (!c) { c = DSGfx.canvas(pic, 0, 'ds-ow'); OWC.set(pic, c); }
    return c;
  };
  // Platinum's signs, the book and the Elite Four door are 3D models in mmodel.narc (board_a–f, book, door) reached by a
  // table of their own: drawn with the map's rasterizer, slanted as the map, into a canvas laid out like a sprite's (the
  // tile's centre 8 pixels above the bottom middle)
  const PT3D = { 91: 429, 92: 430, 93: 431, 94: 432, 95: 433, 96: 434, 183: 427, 209: 436 };
  const M3D = new WeakMap();
  function owModel(m, gfx) {
    if (m.kind !== 'pt' || !(gfx in PT3D) || typeof DSMapRender === 'undefined') return null;
    const k = S.k, all = M3D.get(m) || (M3D.set(m, new Map()), M3D.get(m)), key = gfx + ':' + k;
    if (all.has(key)) return all.get(key);
    let cv = null;
    try {
      const arc = m._mm || (m._mm = NDS.NARC.parse(m.img.file('data/mmodel/mmodel.narc')).files);
      const md = DSMapRender.of(m).model(arc[PT3D[gfx]], [], -1, 'mm' + PT3D[gfx]);
      if (md) {
        const P = md.me.pos; let x1 = 0, y0 = 0;
        for (let i = 0; i < P.length; i += 3) { x1 = Math.max(x1, Math.abs(P[i])); y0 = Math.min(y0, P[i + 2] - k * P[i + 1]); }
        const half = Math.ceil(x1) + 1, top = Math.ceil(-y0) + 1, w = half * 2, hh = top + 8;
        const B = DSMapRender.target(w, hh), V = { ppu: 1, k, X0: -half, Z0: -top };
        DSMapRender.drawMesh(B, md.me, md.mats, 0, 0, 0, V, 0); DSMapRender.drawMesh(B, md.me, md.mats, 0, 0, 0, V, 1);
        cv = h('canvas', { class: 'pixel ds-pic', width: w, height: hh });
        cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(B.px.buffer), w, hh), 0, 0);
      }
    } catch (e) { console.warn('A 3D object of the map was not drawn', gfx, e); }
    all.set(key, cv);
    return cv;
  }
  const owThumb = (m, gfx, dir, cls) => {
    const sp = owSprite(m, gfx, dir); if (!sp) return null;
    const c = h('canvas', { class: 'pixel mp-ow ' + (cls || ''), width: sp.width, height: sp.height }); c.getContext('2d').drawImage(sp, 0, 0); return c;
  };
  // the Sprite menu: every overworld sprite with its picture (facing down), drawn a few at a time so the menu opens at once
  function spriteItems(m, cur, go) {
    const items = Object.entries(DSMapSprites[m.kind]).map(([id, n]) => ({ label: n, game: true, end: id, on: +id === cur, find: n + ' ' + id, go: () => go(+id),
      pic: h('canvas', { class: 'pixel mp-ow mp-owm', width: 32, height: 32 }), id: +id }));
    let k = 0;
    const pump = () => {
      if (!items.length || k > 0 && !document.querySelector('.bd-menu')) return;      // the menu was closed
      for (const end = Math.min(items.length, k + 24); k < end; k++) {
        const sp = owSprite(m, items[k].id, 1), c = items[k].pic;
        if (sp) { c.width = sp.width; c.height = sp.height; c.getContext('2d').drawImage(sp, 0, 0); } else c.classList.add('none');
      }
      if (k < items.length) setTimeout(pump, 0);
    };
    setTimeout(pump, 0);
    return items;
  }
  // what an item ball or a hidden item gives (js/ds/mapitems.js), or null
  const ballOf = (m, e) => { try { return typeof DSMapItems !== 'undefined' ? DSMapItems.ball(m, e) : null; } catch (x) { return null; } };
  const hiddenOf = (m, e) => { try { return typeof DSMapItems !== 'undefined' ? DSMapItems.hidden(m, e) : null; } catch (x) { return null; } };
  const itName = (m, i, n) => (m.g.itemNames[i] || '#' + i) + (n > 1 ? ' ×' + n : '');
  const itIcon = (m, i) => { try { return typeof DSItems !== 'undefined' && DSItems.iconCanvas ? DSItems.iconCanvas(m.g, i) : null; } catch (x) { return null; } };
  // a trainer person's class and name ("Youngster Tristan"), as js/ds/trainers.js shows them, or ''
  const trName = (m, id) => {
    try { const g = m.g, X = typeof DSTrainers !== 'undefined' ? DSTrainers : null, sh = s => X ? X.shown(s) : (s || '');
      return (sh(g.trClasses[g.trainer(id).cls]) + ' ' + sh(g.trainerName(id))).trim(); } catch (x) { return ''; }
  };
  const evName = (m, k, e) => {
    if (k === 'obj') {
      const b = ballOf(m, e); if (b) return T('Item ball') + ': ' + itName(m, b.item, b.qty);
      const mo = DSMapMons.monOf(m, S.sel, e); if (mo) return T('A Pokémon') + ': ' + monName(m, mo.species) + ' ' + T('Lv') + ' ' + mo.level;
      const t = trainerOf(m, e), tn = t && trName(m, t); if (tn) return T('Trainer') + ': ' + tn;
      return DSMapSprites[m.kind][e.gfx] || 'Sprite ' + e.gfx;
    }
    if (k === 'bg' && e.type === 2) { const x = hiddenOf(m, e); if (x) return T('Hidden item') + ': ' + itName(m, x.item, x.qty); }
    return k === 'warp' ? '→ ' + (m.header(e.header) ? label(m, e.header) : '#' + e.header)
      : k === 'bg' ? (DSMaps.BGTYPE[e.type] || 'Type ' + e.type) + ' · script ' + e.script : 'Script ' + e.script + ' · ' + e.w + '×' + e.l;
  };

  // ========== the region (matrix 0) ==========
  const K = 2, SC = 4, RT = 4;                                 // overlay pixels a tile; board pixels a tile; map pixels a tile
  let RC = null, RM = null;
  // the region as the game draws it (js/ds/maprender.js), RT pixels a tile. Until a chunk is drawn its ground-type
  // colours stand in for it; chunks are drawn north to south, a few at a time, so the page stays quick
  function regionMap(m) {
    if (RM && RM.g === DS.g && RM.k === S.k) {
      const mx = m.matrix(0), old = RM.mx;                  // a cell given to another map (or Undo): only it is drawn again
      if (old !== mx) { RM.mx = mx; for (let c = 0; c < mx.w * mx.h; c++) if (mx.land[c] !== old.land[c] || (mx.headers && mx.headers[c] !== old.headers[c])) RM.redo(c); }
      return RM;
    }
    if (RM) RM.stop = true;
    const mx = m.matrix(0), Wt = mx.w * 32, Ht = mx.h * 32, P = pal(m.kind);
    const cv = h('canvas', { class: 'mp-rg mp-rgmap', width: Wt * RT, height: Ht * RT }), ctx = cv.getContext('2d');
    const ph = h('canvas', { width: Wt, height: Ht }), pc = ph.getContext('2d'), id = pc.createImageData(Wt, Ht), d = id.data, queue = [];
    for (let c = 0; c < mx.w * mx.h; c++) {
      const l = mx.land[c]; if (l === 0xFFFF || l >= m.landCount) continue;
      queue.push(c);
      const p = m.perm(l), cx = c % mx.w, cz = (c / mx.w) | 0;
      for (let t = 0; t < 1024; t++) { const b = p[t * 2], o = ((cz * 32 + (t >> 5)) * Wt + cx * 32 + (t & 31)) * 4; d[o] = P.dimOpen[b * 3]; d[o + 1] = P.dimOpen[b * 3 + 1]; d[o + 2] = P.dimOpen[b * 3 + 2]; d[o + 3] = 255; }
    }
    pc.putImageData(id, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(ph, 0, 0, Wt * RT, Ht * RT);
    const R = { g: DS.g, k: S.k, mx, cv, total: queue.length, done: 0, failed: 0, stop: false, prog: null, made: new Map() };
    const RR = DSMapRender.of(m);
    const one = c => {
      const X = R.mx, l = X.land[c], a = RR.areaFor(0, c, X.headers ? X.headers[c] : 0), key = l + ':' + a;
      if (l === 0xFFFF || l >= m.landCount) return;
      let piece = R.made.get(key);
      if (!piece) {                                          // drawn at twice the size and shrunk: no shimmer
        const r = RR.render(l, a, { k: R.k, ppu: RT / 8, nocache: true }), s = DSMapRender.shrink(r, 2);
        const pcv = h('canvas', { width: s.w, height: s.h }); pcv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(s.px.buffer), s.w, s.h), 0, 0);
        piece = { cv: pcv, ox: r.ox / 2, oy: r.oy / 2 }; R.made.set(key, piece);
      }
      const x = (c % mx.w) * 32 * RT, y = ((c / mx.w) | 0) * 32 * RT;
      ctx.clearRect(x, y, 32 * RT, 32 * RT); ctx.drawImage(piece.cv, Math.round(x - piece.ox), Math.round(y - piece.oy));
    };
    const pump = () => {
      if (R.stop) return;
      const t0 = performance.now();
      while (queue.length && performance.now() - t0 < 24) { const c = queue.shift(); try { one(c); } catch (e) { R.failed++; console.warn('A chunk of the region was not drawn', e); } R.done++; }
      if (R.prog && R.prog.isConnected) R.prog.textContent = queue.length ? Tf('Drawing the map: {n} of {t} chunks', { n: R.done, t: R.total }) : '';
      if (queue.length) setTimeout(pump, 0); else R.made = null;
    };
    R.redo = c => { if (!R.made) R.made = new Map(); if (!queue.length) setTimeout(pump, 0); queue.push(c); R.total++; };
    setTimeout(pump, 30);
    return (RM = R);
  }
  // what goes over it: the borders between maps, the people, doors, signs and triggers (and the ground types if asked)
  function regionImage(m) {
    const img = DS.g.img, key = [DS.g, S.look, img.overrides.get(DSMaps.PERM) || null, img.overrides.get(img.id(m.F.events)) || null, img.overrides.get(img.id(m.F.matrix)) || null];
    if (RC && RC.key.every((v, i) => v === key[i])) return RC;
    const mx = m.matrix(0), Wt = mx.w * 32, Ht = mx.h * 32, P = pal(m.kind), used = {};
    const cv = h('canvas', { class: 'mp-rg mp-rgo', width: Wt * K, height: Ht * K }), ctx = cv.getContext('2d');
    if (S.look === 'types') {
      const id = ctx.createImageData(Wt * K, Ht * K), d = id.data, rw = Wt * K;
      for (let c = 0; c < mx.w * mx.h; c++) {
        const l = mx.land[c]; if (l === 0xFFFF || l >= m.landCount) continue;
        const p = m.perm(l), cx = c % mx.w, cz = (c / mx.w) | 0;
        for (let t = 0; t < 1024; t++) {
          const b = p[t * 2], src = p[t * 2 + 1] & 0x80 ? P.shut : P.open, x = cx * 32 + (t & 31), z = cz * 32 + (t >> 5);
          const gname = DSMaps.behGroup(m.kind, b); used[gname] = (used[gname] || 0) + 1;
          for (let dy = 0; dy < K; dy++) { let o = ((z * K + dy) * rw + x * K) * 4; for (let dx = 0; dx < K; dx++, o += 4) { d[o] = src[b * 3]; d[o + 1] = src[b * 3 + 1]; d[o + 2] = src[b * 3 + 2]; d[o + 3] = 255; } }
        }
      }
      ctx.putImageData(id, 0, 0);
    }
    // the borders between maps, then the people, doors, signs and triggers of every map on the region
    if (mx.headers) {
      ctx.fillStyle = S.look === 'game' ? 'rgba(8,9,10,.55)' : 'rgba(8,9,10,.85)';
      const at = (x, z) => x < 0 || z < 0 || x >= mx.w || z >= mx.h || mx.land[z * mx.w + x] === 0xFFFF ? -1 : mx.headers[z * mx.w + x];
      for (let z = 0; z < mx.h; z++) for (let x = 0; x < mx.w; x++) {
        const a = at(x, z); if (a < 0) continue;
        if (at(x + 1, z) >= 0 && at(x + 1, z) !== a) ctx.fillRect((x + 1) * 32 * K - 1, z * 32 * K, 2, 32 * K);
        if (at(x, z + 1) >= 0 && at(x, z + 1) !== a) ctx.fillRect(x * 32 * K, (z + 1) * 32 * K - 1, 32 * K, 2);
      }
    }
    const seen = new Set();
    for (const hd of m.headers()) {
      if (hd.matrix !== 0 || seen.has(hd.events) || hd.events >= m.eventCount) continue;
      seen.add(hd.events);
      const E = m.events(hd.events);
      for (const k of ['trig', 'bg', 'warp', 'obj']) {
        for (const e of E[k]) if (e.x < Wt && e.z < Ht) { ctx.fillStyle = 'rgba(10,11,12,.7)'; ctx.fillRect(e.x * K - 1, e.z * K - 1, K + 2, K + 2); ctx.fillStyle = EVC[k]; ctx.fillRect(e.x * K, e.z * K, K, K); }
      }
    }
    return (RC = { key, cv, Wt, Ht, used });
  }
  // the map under a tile of the region (-1: none)
  function regionHdr(m, tx, tz) {
    const mx = m.matrix(0); if (!mx.headers || tx < 0 || tz < 0 || tx >= mx.w * 32 || tz >= mx.h * 32) return -1;
    const c = (tz >> 5) * mx.w + (tx >> 5); return mx.land[c] === 0xFFFF ? -1 : mx.headers[c];
  }
  function drawRegion(root) {
    const m = M(), mx = m.matrix(0), R = regionImage(m), RG = regionMap(m);
    if (S.sel == null) S.sel = home(m);
    // the map shown chosen on the region: the one chosen, or (back from a house or a cave) the place it is in
    let rs = S.sel; const hs = m.header(rs);
    if (!hs || hs.matrix !== 0 || !m.cells(rs).length) { const o = hs && m.headers().find(h0 => h0.loc === hs.loc && h0.matrix === 0 && m.cells(h0.i).length); rs = o ? o.i : (S.rsel != null ? S.rsel : home(m)); }
    S.rsel = rs;
    const keep = S.B ? S.B.state() : S.keep;
    DSFrame.context([DataTable.lab('Find a map'), finder(m), h('span', { class: 'cnt' }, Tf('{n} maps', { n: m.count })),
      m.writable ? null : h('span', { class: 'lab ds-hint' }, T('HeartGold and SoulSilver: map headers can only be read'))]);
    const host = h('div', { class: 'bd-host mp-host' }); root.append(host);
    let B = null;
    B = Board.create(host, { pad: Board.pad, onZoom: z => { if (B) B.world.style.setProperty('--inv', 1 / z); host.classList.toggle('mp-far', z < .5); host.classList.toggle('mp-near', z * SC >= RT); } });
    S.B = B;
    for (const cv of [RG.cv, R.cv]) {                        // the same canvases as the last board: put() keeps a placed element where it was
      cv.style.width = R.Wt * SC + 'px'; cv.style.height = R.Ht * SC + 'px';
      cv.remove(); B.put(cv, 0, 0);
    }
    // place names: one a name, in the middle of all its chunks (towns stay when zoomed out)
    const by = new Map();
    for (const hd of m.headers()) {
      if (hd.matrix !== 0) continue;
      const cells = m.cells(hd.i); if (!cells.length) continue;
      const nm = m.placeName(hd.i); let g = by.get(nm); if (!g) by.set(nm, g = { n: 0, x: 0, z: 0, town: false });
      for (const c of cells) { g.n++; g.x += (c % mx.w) * 32 + 16; g.z += ((c / mx.w) | 0) * 32 + 16; }
      if (hd.mapType === 1) g.town = true;
    }
    for (const [nm, g] of by) B.put(h('div', { class: 'mp-lbl' + (g.town ? ' town' : '') }, h('bdi', { dir: 'auto' }, txt(nm))), g.x / g.n * SC, g.z / g.n * SC);
    // the chosen map
    for (const c of m.cells(rs)) B.put(h('div', { class: 'mp-cell', style: { width: 32 * SC + 'px', height: 32 * SC + 'px' } }), (c % mx.w) * 32 * SC, ((c / mx.w) | 0) * 32 * SC);
    // where it meets its neighbours (0.7's Connections): each seam drawn, the neighbour's name at its middle
    for (const [o, s] of seamsOf(m, rs)) {
      for (const [x0, z0, x1, z1] of s.edges) B.put(h('div', { class: 'mp-seam', 'data-to': o, style: { width: Math.max(x1 - x0, 0) * SC + 'px', height: Math.max(z1 - z0, 0) * SC + 'px' } }), x0 * SC, z0 * SC);
      const mid = s.edges.reduce((a, [x0, z0, x1, z1]) => [a[0] + (x0 + x1) / 2, a[1] + (z0 + z1) / 2], [0, 0]).map(v => v / s.edges.length * SC);
      B.put(h('div', { class: 'mp-seam-tag', 'data-to': o }, h('bdi', { dir: 'auto' }, txt(m.placeName(o))), h('small', {}, txt(' ' + m.header(o).id))), mid[0], mid[1]);
    }
    // Move borders: each cell beside the chosen map that is not its own; green it can take it, red it cannot (the tip says why)
    const near = S.cells ? new Map(DSMapCells.around(m, rs).map(t => [t.c, t])) : new Map();
    for (const [c, t] of near) B.put(h('div', { class: 'mp-take' + (t.why ? ' no' : ''), style: { width: 32 * SC + 'px', height: 32 * SC + 'px' } }, t.why ? null : h('span', {}, txt('+'))), (c % mx.w) * 32 * SC, ((c / mx.w) | 0) * 32 * SC);
    host.append(thisCard(m, rs), legend(m, R, RG));
    B.view.append(Board.ladder([
      { name: 'Game', go: () => DS.show('home') },
      { name: 'Region', on: true },
      { name: 'Map', title: T('The chosen map with everything on it'), go: () => goMap(rs) },
      { name: 'Editor', title: T('Paint and place on the chosen map'), go: () => openBench(rs) }], B));
    // a click picks a map, a second click on it opens it; the tip says which map is under the pointer
    const tip = h('div', { class: 'mp-tip', hidden: true }); host.append(tip);
    const tileAt = e => { const r = R.cv.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * R.Wt), Math.floor((e.clientY - r.top) / r.height * R.Ht)]; };
    let down = null;
    const last = S.click;                                    // kept here: the first click draws the board again
    B.view.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; tip.hidden = true; }, true);
    B.view.addEventListener('pointermove', e => {
      if (e.buttons) return;
      const [x, z] = tileAt(e), i = regionHdr(m, x, z), t = near.get((z >> 5) * mx.w + (x >> 5));
      if ((i < 0 || !m.header(i)) && !t) { tip.hidden = true; return; }
      tip.replaceChildren(h('bdi', { dir: 'auto' }, txt(m.header(i) ? m.placeName(i) : T('Between places'))), h('small', {}, txt(m.header(i) ? ' ' + m.header(i).id : '')),
        ...(t ? [h('div', { class: 'mp-tip-take' + (t.why ? ' no' : '') }, txt(t.why ? T(t.why) : Tf('Click: make it part of {map}', { map: m.placeName(rs) })))] : []));
      tip.hidden = false; Object.assign(tip.style, { left: e.clientX + 14 + 'px', top: e.clientY + 16 + 'px' });
    });
    B.view.addEventListener('pointerleave', () => { tip.hidden = true; });
    acceptDrops(B.view, e => { const [x, z] = tileAt(e), i = regionHdr(m, x, z); return i > 0 && m.header(i) ? { i, x, z } : null; });   // 0: the filler between places
    B.view.addEventListener('click', e => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5 || e.target.closest('.bd-ladder')) return;
      const [x, z] = tileAt(e), i = regionHdr(m, x, z), t = near.get((z >> 5) * mx.w + (x >> 5));
      if (t) { takeCell(m, rs, t); return; }
      if (i < 0 || !m.header(i)) return;
      const now = Date.now();
      if (last.i === i && now - last.t < 450) { last.i = -1; goMap(i); return; }
      last.i = i; last.t = now;
      if (rs !== i) { S.sel = i; DS.sel.maps = i; DS.show('maps'); }
    });
    // where it looks: as before (an edit, Undo, back from the editor), else the whole region; a map found is centred
    const P = Board.pad(), vw = B.view.clientWidth, vh = B.view.clientHeight - P.t - P.b;
    if (keep && !S.center) B.setState(keep);
    else {
      const z = keep ? keep.z : clamp(Math.min((vw - 380) / (R.Wt * SC), (vh - 30) / (R.Ht * SC)), .22, 1.8);
      let cx = R.Wt * SC / 2, cz = R.Ht * SC / 2;
      const ch = S.center != null && m.header(S.center) && m.header(S.center).matrix === 0 ? m.cells(S.center) : [];
      if (ch.length) { cx = ch.reduce((a, c) => a + (c % mx.w) * 32 + 16, 0) / ch.length * SC; cz = ch.reduce((a, c) => a + ((c / mx.w) | 0) * 32 + 16, 0) / ch.length * SC; }
      B.setState({ x: (vw - 330) / 2 - cx * z, y: P.t + vh / 2 - cz * z, z, fitted: false });   // the middle of what the card leaves
    }
    S.center = null; S.keep = B.state();
    B.world.style.setProperty('--inv', 1 / B.zoom); host.classList.toggle('mp-far', B.zoom < .5); host.classList.toggle('mp-near', B.zoom * SC >= RT);
  }
  // the context pill: find a map by its name, its code (T01R0202) or its number
  function finder(m) {
    let first = null;
    const inp = DataTable.find('', q => {
      q = q.trim().toLowerCase(); first = null;
      if (!q) { Board.closeMenu(); return; }
      const out = h0 => h0.matrix === 0 && m.cells(h0.i).length ? 0 : 1;
      let hits = m.headers().filter(h0 => h0.id.toLowerCase() === q || String(h0.i) === q || m.placeName(h0.i).toLowerCase().includes(q) || h0.id.toLowerCase().startsWith(q));
      hits = hits.map((h0, k) => [h0, k]).sort((a, b) => ((b[0].id.toLowerCase() === q) - (a[0].id.toLowerCase() === q)) || out(a[0]) - out(b[0]) || a[1] - b[1]).map(x => x[0]).slice(0, 40);
      first = hits[0] || null;
      Board.menu(inp, hits.map(h0 => ({ label: m.placeName(h0.i), game: true, sub: out(h0) ? T('inside') : '', end: h0.id, go: () => pickMap(h0.i) })), { focus: false });
    });
    inp.placeholder = T('Place, code or number…');
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && first) { e.preventDefault(); Board.closeMenu(); pickMap(first.i); } });
    return inp;
  }
  // a map found or clicked in a list: on the region it is centred and chosen; a map inside (a house, a cave) opens
  function pickMap(i) {
    const m = M(), hd = m.header(i); if (!hd) return;
    if (W) { Workbench.close(true); leftBench(); }
    goMap(i);
  }
  // the floating card of the chosen map
  function thisCard(m, i) {
    const hd = m.header(i);
    const card = h('div', { class: 'bd-card mp-this' });
    if (!hd) { card.append(h('div', { class: 'bd-ct' }, h('b', {}, T('This map'))), h('p', { class: 'muted' }, T('Click a map on the region.'))); return card; }
    const E = hd.events < m.eventCount ? m.events(hd.events) : { obj: [], warp: [], bg: [], trig: [] };
    const kv = (a, b) => h('div', { class: 'mp-kv' }, h('span', {}, T(a)), h('b', {}, b));
    const inside = m.headers().filter(h0 => h0.loc === hd.loc && h0.matrix !== 0);
    card.append(h('div', { class: 'bd-ct' }, h('b', {}, T('This map')), h('small', {}, txt(hd.id + ' · #' + i))),
      h('div', { class: 'mp-name' }, h('bdi', { dir: 'auto' }, txt(m.placeName(i)))),
      h('div', { class: 'mp-counts' }, ...kindCounts(m, E).map(([k, base, n]) => h('span', { title: T(KINDS.find(x => x[0] === k)[1]) }, h('i', { style: { background: EVC[base] } }), txt(n + ' '), T(n === 1 ? KIND1[k] : k === 'item' ? 'Item balls' : KINDS.find(x => x[0] === k)[1]).toLowerCase()))),
      kv('Weather', txt(DSMaps.weatherName(m.kind, hd.weather))),
      kv('Music', txt(hd.musicDay === hd.musicNight ? '#' + hd.musicDay : '#' + hd.musicDay + ' / #' + hd.musicNight)),
      kv('Wild Pokémon', hd.wild < 0 ? T('none') : h('button', { class: 'mp-link', onclick: () => DS.open('wild', hd.wild) }, txt(T('area') + ' #' + hd.wild), ico(IC.go))),
      kv('Chunks', txt(m.cells(i).length || T('none of its own'))));
    const seams = [...seamsOf(m, i)];
    if (seams.length) {
      card.append(h('div', { class: 'mp-cap' }, T('Joined to'), h('small', {}, txt(seams.length))));
      const glow = (o, on) => document.querySelectorAll('.mp-seam[data-to="' + o + '"], .mp-seam-tag[data-to="' + o + '"]').forEach(el => el.classList.toggle('hot', on));
      card.append(h('div', { class: 'mp-joins' }, ...seams.map(([o, s]) => h('button', { class: 'mp-join', type: 'button', title: T('Pick it on the region'),
        onmouseenter: () => glow(o, true), onmouseleave: () => glow(o, false), onclick: () => { S.sel = o; DS.sel.maps = o; DS.show('maps'); } },
        h('span', { class: 'mp-join-dir' }, txt([...s.dirs].map(d => T(d)).join(' · '))), h('bdi', { dir: 'auto' }, txt(m.placeName(o))),
        h('small', {}, txt(s.edges.length === 1 ? T('1 cell') : Tf('{n} cells', { n: s.edges.length })))))));
    }
    if (hd.matrix === 0 && m.matrix(0).headers && i > 0) {
      card.append(h('button', { class: 'fr-btn mp-borders' + (S.cells ? ' on' : ''), type: 'button', 'aria-pressed': String(!!S.cells),
        onclick: () => { S.cells = !S.cells; DS.show('maps'); } }, txt(S.cells ? T('Done moving borders') : T('Move borders'))));
      if (S.cells) card.append(h('p', { class: 'wb-hint' }, txt(Tf('Click a cell marked + beside {map} to make it part of {map}: its wild Pokémon, music and weather then reach there. A red cell cannot change hands: the tip says why. One step in History each.', { map: m.placeName(i) }))));
    }
    if (inside.length) {
      card.append(h('div', { class: 'mp-cap' }, T('Inside'), h('small', {}, txt(inside.length))));
      const box = h('div', { class: 'mp-inside' }, ...inside.slice(0, 16).map(h0 => h('button', { class: 'mp-chip', title: T('Open the map'), onclick: () => goMap(h0.i) }, ico(IC.door), txt(h0.id))));
      if (inside.length > 16) box.append(h('span', { class: 'muted' }, txt('+' + (inside.length - 16))));
      card.append(box);
    }
    card.append(h('div', { class: 'mp-opens' }, h('button', { class: 'fr-btn pri mp-open', onclick: () => goMap(i) }, T('Open the map')),
      h('button', { class: 'fr-btn mp-open', onclick: () => openBench(i) }, ico(IC.coll), T('Editor'))),
      h('div', { class: 'wb-hint' }, T('Double-click a map to open it. Drag to move around, the wheel zooms.')),
      libCard(m));
    return card;
  }
  // the corner of the region: how it looks (the game's look or the ground types, slanted or flat) and what the dots are
  function legend(m, R, RG) {
    const groups = S.look === 'types' ? Object.entries(R.used).sort((a, b) => b[1] - a[1]).slice(0, 9).map(x => x[0]) : [];
    const pick = (v, l, title, on, set) => h('button', { class: on ? 'on' : '', title: T(title), onclick: () => { set(v); DS.show('maps'); } }, T(l));
    RG.prog = h('span', { class: 'mp-prog' }, RG.done < RG.total ? txt(Tf('Drawing the map: {n} of {t} chunks', { n: RG.done, t: RG.total })) : null);
    return h('div', { class: 'mp-legend' },
      h('div', { class: 'mp-seg mp-look' },
        pick('game', 'Game look', 'The map as the game draws it', S.look === 'game', v => { S.look = v; }),
        pick('types', 'Ground types', 'Every tile coloured by its ground type', S.look === 'types', v => { S.look = v; })),
      h('div', { class: 'mp-seg mp-look' },
        pick(0.5, 'Slanted', 'Houses and trees stand up, like in the game', S.k > 0, v => { S.k = v; }),
        pick(0, 'Flat', 'Straight down: on hills the tiles line up with the ground', S.k === 0, v => { S.k = v; })),
      ...groups.map(g => h('span', {}, h('i', { style: { background: GC[g] } }), T(GN[g]))),
      groups.length ? h('span', {}, h('i', { class: 'shut' }), T('Blocked (darker)')) : null,
      ...ORDER.map(k => h('span', {}, h('i', { class: 'dot', style: { background: EVC[k] } }), T(EVN[k][1]))),
      RG.prog);
  }

  // ========== the editor (the workbench) ==========
  const TOOLS = [['coll', 'Collision', 'coll'], ['beh', 'Ground types', 'beh'], ['events', 'People & doors', 'person'], ['header', 'Map header', 'header']];
  const TOOL_NOTE = { coll: 'where the player can walk', beh: 'grass, water, doors…', events: 'drag one to move it', header: 'what the game knows of this map' };
  let W = null;
  const benchOn = () => !!(W && W.stage.isConnected);
  // o (optional, for other screens): { obj: n } or { ev: { k, i } } opens People & doors with that event chosen and in view
  function openBench(i, o) {
    const m = M(); if (i == null || !m.header(i)) return;
    if (S.sel !== i) S.ev = null;
    S.sel = i; DS.sel.maps = i;
    const want = o && (o.ev || (o.obj != null ? { k: 'obj', i: o.obj } : null));
    const e = want && (m.events(m.header(i).events)[want.k] || [])[want.i];
    if (e) { S.tool = 'events'; S.ev = { k: want.k, i: want.i }; S.kindF = null; }
    const focus = () => { if (e) requestAnimationFrame(() => { if (benchOn() && S.sel === i) { centreOn(e.x, e.z); draw(); } }); };
    if (benchOn()) { benchUpdate(); focus(); return; }
    Board.closeMenu();
    const cv = h('canvas', { class: 'mp-cv', tabindex: 0 });
    W = { cv, ctx: cv.getContext('2d'), crumb: h('span', { class: 'mp-crumb' }), job: h('span', {}), stage: h('div', { class: 'wb-map' }),
      pos: h('div', { class: 'mp-pos' }), warn: h('div', { class: 'wb-map-warn' }), base: null, A: null, space: false };
    W.tray = h('div', {}, h('div', { class: 'cap' }, T('Paint')), ...TOOLS.slice(0, 2).map(toolBtn), h('div', { class: 'tsep' }), h('div', { class: 'cap' }, T('Place')), ...TOOLS.slice(2).map(toolBtn));
    W.zoom = h('div', { class: 'mp-zoom' },
      h('button', { title: 'Zoom out', onclick: () => zoomAt(view().z / 1.25) }, '−'),
      h('button', { title: 'Show the whole map', onclick: () => { delete S.views[S.sel]; draw(); } }, ico(IC.fit)),
      h('button', { title: 'Zoom in', onclick: () => zoomAt(view().z * 1.25) }, '+'));
    W.mini = h('canvas', { class: 'mp-mini', title: T('The whole area: click or drag to look there') });
    // the ladder (as 0.7's editor): back to the map, the region or the game
    const ladder = Board.ladder([
      { name: 'Game', go: () => { Workbench.close(); DS.show('home'); } },
      { name: 'Region', title: T('Every map of the region'), go: () => { const i = S.sel, m = M(); if (m.header(i).matrix === 0 && m.cells(i).length) S.center = i; S.level = 'region'; Workbench.close(); } },
      { name: 'Map', title: T('This map with everything on it'), go: () => { S.level = 'map'; Workbench.close(); } },
      { name: 'Editor', on: true }]);
    W.box = h('div', { class: 'mp-box' }, cv, W.pos, W.zoom, W.mini, ladder);
    const miniGo = e => { const r = W.mini.getBoundingClientRect(), s = W.miniS || 1, v = view(), tx = (e.clientX - r.left) / s, tz = (e.clientY - r.top) / s;
      v.x = W.box.clientWidth / 2 - tx * v.z; v.y = W.box.clientHeight / 2 - tz * v.z; S.views[S.sel] = v; draw(); };
    W.mini.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); W.mini.setPointerCapture(e.pointerId); miniGo(e); });
    W.mini.addEventListener('pointermove', e => { if (e.buttons) miniGo(e); });
    W.stage.append(W.box, W.warn);
    W.cards = h('div', { class: 'mp-cards' });
    const ui = Workbench.open({ back: 'Maps', crumb: [W.crumb, W.job], status: '', tray: W.tray, stage: W.stage, inspector: [W.cards],
      onClose: () => { leftBench(); DS.show('maps'); },
      onKey: e => {
        if (e.key === 'Escape' && document.querySelector('.bd-menu')) { Board.closeMenu(); return true; }
        if (e.key === 'Escape' && (S.stroke || S.drag)) { S.stroke = null; S.drag = null; buildBase(); draw(); return true; }
        return false;
      },
      refresh: () => benchUpdate() });
    W.ui = ui;
    bindCanvas(cv);
    W.ro = new ResizeObserver(() => draw()); W.ro.observe(W.box);
    W.keys = e => { if (e.code === 'Space' && !(e.target.closest && e.target.closest('input, textarea, select'))) { W.space = e.type === 'keydown'; W.cv.classList.toggle('pan', W.space); if (e.type === 'keydown') e.preventDefault(); } };
    window.addEventListener('keydown', W.keys); window.addEventListener('keyup', W.keys);
    benchUpdate(); focus();
  }
  const toolBtn = ([k, name, ic]) => h('button', { 'data-tool': k, onclick: () => { S.tool = k; benchUpdate(); } }, ico(IC[ic]), h('span', {}, T(name)));
  // the workbench is gone (Back, Esc, another place): its listeners go with it
  function leftBench() {
    if (!W) return;
    if (W.ro) W.ro.disconnect();
    window.removeEventListener('keydown', W.keys); window.removeEventListener('keyup', W.keys);
    W = null; S.stroke = null; S.drag = null; S.pan = null;
  }
  // which part of the matrix the editor shows: the map's chunks and one chunk round them
  function area(m, i) {
    const hd = m.header(i), mx = m.matrix(hd.matrix), own = new Set(m.cells(i));
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    const grow = (cx, cy) => { x0 = Math.min(x0, cx); y0 = Math.min(y0, cy); x1 = Math.max(x1, cx); y1 = Math.max(y1, cy); };
    for (const c of own) grow(c % mx.w, (c / mx.w) | 0);
    if (!own.size && hd.events < m.eventCount) { const E = m.events(hd.events); for (const k of ORDER) for (const e of E[k]) if (e.x >= 0 && e.z >= 0 && (e.x >> 5) < mx.w && (e.z >> 5) < mx.h) grow(e.x >> 5, e.z >> 5); }
    if (x1 < 0) return { mx, mi: hd.matrix, own, empty: true };
    const fit = { x0, y0, x1, y1 };
    x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(mx.w - 1, x1 + 1); y1 = Math.min(mx.h - 1, y1 + 1);
    return { mx, mi: hd.matrix, own, x0, y0, x1, y1, cw: x1 - x0 + 1, ch: y1 - y0 + 1, fit };
  }
  const permOf = (m, l) => (S.stroke && S.stroke.edits.get(l)) || m.perm(l);
  // what a paint tool lays over the map, one pixel a tile (drawn bigger by draw()): Collision tints blocked tiles red and
  // open ones a little blue; Ground types colours every type but plain ground. The other tools lay nothing
  // Slanted, the map shows ground at height y that much further north (k y / 16 tiles): the tool's colours, the people
  // and the pointer go with it, by the ground's height under each tile (the chunk's BDHC; a tile with none takes the
  // height most of its chunk has). Flat: nothing moves.
  function liftGrid() {
    const A = W.A; W.lift = null; W.maxLift = 0;
    if (!A || A.empty || !(S.k > 0)) return;
    const m = M(), RR = DSMapRender.of(m), w = A.cw * 32, L = new Float32Array(w * A.ch * 32);
    let any = false, mx = 0;
    for (let cy = A.y0; cy <= A.y1; cy++) for (let cx = A.x0; cx <= A.x1; cx++) {
      const l = A.mx.land[cy * A.mx.w + cx]; if (l === 0xFFFF || l >= m.landCount) continue;
      const g = RR.ground(l), count = new Map(); let common = 0, best = 0;
      for (let t = 0; t < 1024; t++) if (g[t] === g[t]) { const n = (count.get(g[t]) || 0) + 1; count.set(g[t], n); if (n > best) { best = n; common = g[t]; } }
      const ox = (cx - A.x0) * 32, oz = (cy - A.y0) * 32;
      for (let t = 0; t < 1024; t++) {
        const y = g[t] === g[t] ? g[t] : common, v = S.k * y / 16;
        L[(oz + (t >> 5)) * w + ox + (t & 31)] = v; if (v) any = true; mx = Math.max(mx, Math.abs(v));
      }
    }
    if (any) { W.lift = L; W.maxLift = mx; }
  }
  const liftAt = (lx, lz) => { const L = W.lift, A = W.A; if (!L || lx < 0 || lz < 0 || lx >= A.cw * 32 || lz >= A.ch * 32) return 0; return L[lz * A.cw * 32 + lx]; };
  function buildBase() {
    const A = W.A; if (A.empty || (S.tool !== 'coll' && S.tool !== 'beh')) { W.base = null; return; }
    const m = M(), P = pal(m.kind), w = A.cw * 32, hh = A.ch * 32, coll = S.tool === 'coll';
    if (!W.flat || W.flat.width !== w || W.flat.height !== hh) W.flat = h('canvas', { width: w, height: hh });
    const ctx = W.flat.getContext('2d'), id = ctx.createImageData(w, hh), d = id.data;
    for (let cy = A.y0; cy <= A.y1; cy++) for (let cx = A.x0; cx <= A.x1; cx++) {
      const c = cy * A.mx.w + cx, l = A.mx.land[c]; if (l === 0xFFFF || l >= m.landCount) continue;
      const p = permOf(m, l), ox = (cx - A.x0) * 32, oz = (cy - A.y0) * 32;
      for (let t = 0; t < 1024; t++) {
        const b = p[t * 2], shut = p[t * 2 + 1] & 0x80, o = ((oz + (t >> 5)) * w + ox + (t & 31)) * 4;
        if (coll) { if (shut) { d[o] = 232; d[o + 1] = 64; d[o + 2] = 64; d[o + 3] = 255; } else { d[o] = 70; d[o + 1] = 150; d[o + 2] = 255; d[o + 3] = 96; } }
        else if (b) { d[o] = P.open[b * 3]; d[o + 1] = P.open[b * 3 + 1]; d[o + 2] = P.open[b * 3 + 2]; d[o + 3] = 255; }
      }
    }
    ctx.putImageData(id, 0, 0);
    if (!W.lift) { W.base = W.flat; return; }
    // lifted: each tile drawn R pixels a side, moved north by its lift, north to south so the nearer one covers
    const R = 8;
    if (!W.big || W.big.width !== w * R || W.big.height !== hh * R) W.big = h('canvas', { width: w * R, height: hh * R });
    const bx = W.big.getContext('2d'); bx.clearRect(0, 0, w * R, hh * R);
    for (let lz = 0; lz < hh; lz++) for (let lx = 0; lx < w; lx++) {
      const o = (lz * w + lx) * 4; if (!d[o + 3]) continue;
      bx.fillStyle = 'rgba(' + d[o] + ',' + d[o + 1] + ',' + d[o + 2] + ',' + (d[o + 3] / 255) + ')';
      bx.fillRect(lx * R, Math.round((lz - W.lift[lz * w + lx]) * R), R, R);
    }
    W.base = W.big;
  }
  // the map as the game draws it, 16 pixels a tile: the chunks of the editor's area, put down north to south as they come
  function buildMap() {
    const A = W.A; if (A.empty) { if (W.map) W.map.stop = true; W.map = null; return; }
    const m = M(), key = [S.sel, S.k, A.mi, A.x0, A.y0, A.x1, A.y1].join(':');
    if (W.map && W.map.key === key) return;
    if (W.map) W.map.stop = true;
    const cv = h('canvas', { width: A.cw * 512, height: A.ch * 512 }), ctx = cv.getContext('2d'), tmp = h('canvas');
    const RR = DSMapRender.of(m), queue = [];
    for (let cy = A.y0; cy <= A.y1; cy++) for (let cx = A.x0; cx <= A.x1; cx++) { const c = cy * A.mx.w + cx; if (A.mx.land[c] !== 0xFFFF && A.mx.land[c] < m.landCount) queue.push(c); }
    const J = W.map = { key, cv, stop: false, total: queue.length, done: 0, failed: 0 }, sel = S.sel, k = S.k;
    const pump = () => {
      if (J.stop || !W || W.map !== J) return;
      const c = queue.shift();
      try {
        const r = RR.render(A.mx.land[c], RR.areaFor(A.mi, c, A.mx.headers ? A.mx.headers[c] : sel), { k, ppu: 1 });
        tmp.width = r.w; tmp.height = r.h; tmp.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.px.buffer), r.w, r.h), 0, 0);
        const x = ((c % A.mx.w) - A.x0) * 512, y = (((c / A.mx.w) | 0) - A.y0) * 512;
        ctx.clearRect(x, y, 512, 512); ctx.drawImage(tmp, x - r.ox, y - r.oy);
      } catch (e) { J.failed++; console.warn('A chunk of the map was not drawn', e); }
      J.done++;
      if (W.prog && W.prog.isConnected) W.prog.textContent = J.done < J.total ? Tf('drawing {n} of {t}', { n: J.done, t: J.total }) : J.failed ? Tf('{n} chunks could not be drawn', { n: J.failed }) : '';
      draw();
      if (queue.length) setTimeout(pump, 0);
    };
    setTimeout(pump, 0);
  }
  // pan and zoom of the editor, per map: the first look fits the map (a room: its walls)
  function view() {
    if (S.views[S.sel]) return S.views[S.sel];
    const A = W.A, bw = W.box.clientWidth || 900, bh = W.box.clientHeight || 600;
    if (!A || A.empty) return { z: 16, x: 0, y: 0 };
    let fx0 = (A.fit.x0 - A.x0) * 32, fz0 = (A.fit.y0 - A.y0) * 32, fx1 = (A.fit.x1 - A.x0 + 1) * 32, fz1 = (A.fit.y1 - A.y0 + 1) * 32;
    if (A.own.size === 1 && A.mi !== 0) {                   // a room: the part with walls or something on it
      const m = M(), l = A.mx.land[[...A.own][0]], p = l < m.landCount ? m.perm(l) : null; let a = 99, b = 99, c = -1, e = -1;
      if (p) for (let t = 0; t < 1024; t++) if (p[t * 2 + 1] & 0x80 || p[t * 2]) { const x = t & 31, z = t >> 5; a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); e = Math.max(e, z); }
      if (c >= 0) { const ox = fx0, oz = fz0; fx0 = ox + a; fz0 = oz + b; fx1 = ox + c + 1; fz1 = oz + e + 1; }
    }
    const z = clamp(Math.min((bw - 48) / (fx1 - fx0), (bh - 48) / (fz1 - fz0)), 3, 44);
    const v = { z, x: bw / 2 - (fx0 + fx1) / 2 * z, y: bh / 2 - (fz0 + fz1) / 2 * z };
    if (W.box.clientWidth) S.views[S.sel] = v;
    return v;
  }
  function zoomAt(z, px, py) {
    const v = view(); z = clamp(z, 2, 64);
    if (px == null) { px = W.box.clientWidth / 2; py = W.box.clientHeight / 2; }
    v.x = px - (px - v.x) * z / v.z; v.y = py - (py - v.y) * z / v.z; v.z = z; S.views[S.sel] = v; draw();
  }
  // everything of the workbench that follows the map and the tool, drawn again in place (an edit, Undo, another map)
  function benchUpdate() {
    if (!benchOn()) return;
    const m = M(), i = S.sel, hd = m.header(i);
    if (!hd) { Workbench.close(); return; }
    W.A = area(m, i);
    W.crumb.replaceChildren(h('bdi', { dir: 'auto', class: 'g' }, txt(m.placeName(i))), h('small', { class: 'mp-id' }, txt(' ' + hd.id)));
    W.job.textContent = T(TOOLS.find(t => t[0] === S.tool)[1]);
    W.tray.querySelectorAll('button[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === S.tool));
    const A = W.A, shared = A.empty ? 0 : [...A.own].filter(c => (m.landUsers().get(A.mx.land[c]) || new Set()).size > 1).length;
    Workbench.status([A.empty ? T('no chunk of its own') : Tf('{w} × {h} chunks', { w: A.fit.x1 - A.fit.x0 + 1, h: A.fit.y1 - A.fit.y0 + 1 }),
      shared ? Tf('{n} shared with other maps', { n: shared }) : '', T('every stroke is one step in History')].filter(Boolean).map(x => '⁨' + x + '⁩').join(' · '));
    W.cv.dataset.tool = S.tool;
    liftGrid(); buildBase(); buildMap(); cards(); draw();
  }
  // ---------- drawing the stage ----------
  function draw() {
    if (!benchOn()) return;
    const cv = W.cv, ctx = W.ctx, dpr = window.devicePixelRatio || 1, bw = W.box.clientWidth, bh = W.box.clientHeight;
    if (!bw || !bh) return;
    if (cv.width !== Math.round(bw * dpr) || cv.height !== Math.round(bh * dpr)) { cv.width = Math.round(bw * dpr); cv.height = Math.round(bh * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, bw, bh); ctx.imageSmoothingEnabled = false;
    const A = W.A;
    W.warn.textContent = A.empty ? T('This map has no chunk of its own in its matrix and no people or doors to show. Its header is in Map header.') : '';
    if (A.empty) return;
    const m = M(), v = view(), z = v.z, w = A.cw * 32, hh = A.ch * 32, paint = S.tool === 'coll' || S.tool === 'beh';
    // the map (smoothed only when it is drawn smaller than it is), the tool's colours over it, the neighbours dimmed
    if (W.map) { ctx.imageSmoothingEnabled = z < 16; ctx.drawImage(W.map.cv, v.x, v.y, w * z, hh * z); ctx.imageSmoothingEnabled = false; }
    if (W.base) { ctx.globalAlpha = S.alpha; ctx.drawImage(W.base, v.x, v.y, w * z, hh * z); ctx.globalAlpha = 1; }
    ctx.fillStyle = 'rgba(15,16,18,.55)';
    for (let cy = A.y0; cy <= A.y1; cy++) for (let cx = A.x0; cx <= A.x1; cx++) if (!A.own.has(cy * A.mx.w + cx)) ctx.fillRect(v.x + (cx - A.x0) * 32 * z, v.y + (cy - A.y0) * 32 * z, 32 * z, 32 * z);
    const tx0 = clamp(Math.floor(-v.x / z), 0, w), tx1 = clamp(Math.ceil((bw - v.x) / z), 0, w), tz0 = clamp(Math.floor(-v.y / z), 0, hh), tz1 = clamp(Math.ceil((bh - v.y) / z), 0, hh);
    const tileP = (lx, lz) => { const cx = A.x0 + (lx >> 5), cy = A.y0 + (lz >> 5), l = A.mx.land[cy * A.mx.w + cx]; return l === 0xFFFF || l >= m.landCount ? null : [permOf(m, l), ((lz & 31) * 32 + (lx & 31)) * 2, A.own.has(cy * A.mx.w + cx)]; };
    // Collision: blocked tiles hatched; the paint tools: the tile grid when close enough. Then the chunks' edges, the map's own edge
    if (S.tool === 'coll' && z >= 7) {
      ctx.beginPath();
      for (let lz = tz0; lz < tz1; lz++) for (let lx = tx0; lx < tx1; lx++) {
        const p = tileP(lx, lz); if (!p || !(p[0][p[1] + 1] & 0x80)) continue;
        const x = v.x + lx * z, y = v.y + (lz - liftAt(lx, lz)) * z; ctx.moveTo(x + 1, y + z - 1); ctx.lineTo(x + z - 1, y + 1);
        if (z >= 14) { ctx.moveTo(x + 1, y + 1); ctx.lineTo(x + z - 1, y + z - 1); }
      }
      ctx.strokeStyle = 'rgba(0,0,0,.42)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    if (paint && z >= 10 && W.lift) {                      // on lifted ground each tile's own top and left edge
      ctx.beginPath();
      for (let lz = Math.max(0, tz0 - Math.ceil(W.maxLift) - 1); lz < Math.min(hh, tz1 + Math.ceil(W.maxLift) + 1); lz++) for (let lx = tx0; lx < tx1; lx++) {
        const x = Math.round(v.x + lx * z) + .5, y = Math.round(v.y + (lz - liftAt(lx, lz)) * z) + .5;
        ctx.moveTo(x, y + z); ctx.lineTo(x, y); ctx.lineTo(x + z, y);
      }
      ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1; ctx.stroke();
    } else if (paint && z >= 10) {
      ctx.beginPath();
      for (let lx = tx0; lx <= tx1; lx++) { const x = Math.round(v.x + lx * z) + .5; ctx.moveTo(x, v.y + tz0 * z); ctx.lineTo(x, v.y + tz1 * z); }
      for (let lz = tz0; lz <= tz1; lz++) { const y = Math.round(v.y + lz * z) + .5; ctx.moveTo(v.x + tx0 * z, y); ctx.lineTo(v.x + tx1 * z, y); }
      ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.beginPath();
    for (let c = 0; c <= A.cw; c++) { const x = Math.round(v.x + c * 32 * z) + .5; ctx.moveTo(x, v.y); ctx.lineTo(x, v.y + hh * z); }
    for (let c = 0; c <= A.ch; c++) { const y = Math.round(v.y + c * 32 * z) + .5; ctx.moveTo(v.x, y); ctx.lineTo(v.x + w * z, y); }
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath();
    const own = (cx, cy) => A.own.has(cy * A.mx.w + cx) && cx >= A.x0 && cx <= A.x1 && cy >= A.y0 && cy <= A.y1;
    for (const c of A.own) {
      const cx = c % A.mx.w, cy = (c / A.mx.w) | 0, x = v.x + (cx - A.x0) * 32 * z, y = v.y + (cy - A.y0) * 32 * z, s = 32 * z;
      if (!own(cx, cy - 1)) { ctx.moveTo(x, y); ctx.lineTo(x + s, y); }
      if (!own(cx, cy + 1)) { ctx.moveTo(x, y + s); ctx.lineTo(x + s, y + s); }
      if (!own(cx - 1, cy)) { ctx.moveTo(x, y); ctx.lineTo(x, y + s); }
      if (!own(cx + 1, cy)) { ctx.moveTo(x + s, y); ctx.lineTo(x + s, y + s); }
    }
    ctx.strokeStyle = 'rgba(244,196,48,.95)'; ctx.lineWidth = 2; ctx.stroke();
    // the value of each tile printed on it when there is room (as 0.7): × on a blocked tile, a ground type's number
    if (paint && z >= 24) {
      ctx.font = '600 ' + Math.round(z * .34) + 'px ui-monospace, Consolas, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const ml = Math.ceil(W.maxLift || 0) + 1;
      for (let lz = Math.max(0, tz0 - ml); lz < Math.min(hh, tz1 + ml); lz++) for (let lx = tx0; lx < tx1; lx++) {
        const c = (A.y0 + (lz >> 5)) * A.mx.w + A.x0 + (lx >> 5); if (!A.own.has(c)) continue;
        const l = A.mx.land[c]; if (l === 0xFFFF || l >= m.landCount) continue;
        const p = permOf(m, l), o = ((lz & 31) * 32 + (lx & 31)) * 2;
        const t = S.tool === 'coll' ? (p[o + 1] & 0x80 ? '×' : '') : p[o] ? p[o].toString(16).toUpperCase().padStart(2, '0') : '';
        if (!t) continue;
        const x = v.x + (lx + .5) * z, y = v.y + (lz - liftAt(lx, lz) + .5) * z;
        if (y < -z || y > bh + z) continue;
        ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillText(t, x + 1, y + 1); ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fillText(t, x, y);
      }
    }
    nameTabs(ctx, m, A, v, z);
    drawMini(v, bw, bh);
    if (W.zseg && W.zseg.isConnected) { const now = zoomNow(); [...W.zseg.children].forEach((b, n) => b.classList.toggle('on', ZSTOPS[n] === now)); }
    // people, doors, signs and triggers (all of them in People & doors; dimmer under the paint tools)
    const hd = m.header(S.sel), E = hd.events < m.eventCount ? m.events(hd.events) : null, ox = A.x0 * 32, oz = A.y0 * 32;
    if (E) {
      const a0 = S.tool === 'events' || S.tool === 'header' ? 1 : S.evOn === false ? 0 : .55;
      // the chosen person's walking range: the tiles it may wander to round where it stands
      const P = S.ev && S.ev.k === 'obj' ? E.obj[S.ev.i] : null;
      if (P && (P.rx > 0 || P.rz > 0) && P.rx < 64 && P.rz < 64) {
        const px = S.drag && S.drag.k === 'obj' && S.drag.i === S.ev.i ? S.drag.at[0] : P.x, pz = S.drag && S.drag.k === 'obj' && S.drag.i === S.ev.i ? S.drag.at[1] : P.z;
        const x = v.x + (px - P.rx - ox) * z, y = v.y + (pz - P.rz - oz - liftAt(px - ox, pz - oz)) * z, w = (P.rx * 2 + 1) * z, hh = (P.rz * 2 + 1) * z;
        ctx.fillStyle = 'rgba(64,160,255,.22)'; ctx.fillRect(x, y, w, hh);
        ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(120,190,255,.9)'; ctx.lineWidth = 1.5; ctx.strokeRect(x + .75, y + .75, w - 1.5, hh - 1.5); ctx.setLineDash([]);
      }
      for (const k of ['trig', 'bg', 'warp', 'obj']) {
        const at = E[k].map((e, n) => (S.drag && S.drag.k === k && S.drag.i === n) ? [S.drag.at[0], S.drag.at[1], n] : [e.x, e.z, n]);
        if (k === 'obj') at.sort((a, b) => a[1] - b[1] || a[2] - b[2]);    // people further south stand in front
        for (const [ex, ez, n] of at) {
          const x = v.x + (ex - ox) * z, y = v.y + (ez - oz - liftAt(ex - ox, ez - oz)) * z, sel = S.ev && S.ev.k === k && S.ev.i === n;
          ctx.globalAlpha = S.kindF && evKind(m, k, E[k][n]) !== S.kindF && !sel ? a0 * .25 : a0;     // a chip chosen: the others dimmed
          mark(ctx, k, E[k][n], x, y, z, sel, m);
        }
      }
      ctx.globalAlpha = 1;
    }
    // the brush under the pointer
    if (S.hover && (S.tool === 'coll' || S.tool === 'beh') && !W.space) {
      const [lx, lz] = S.hover, n = S.size, a = -((n - 1) >> 1);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(v.x + (lx + a) * z + .5, v.y + (lz + a - liftAt(lx, lz)) * z + .5, n * z - 1, n * z - 1);
    }
  }
  // the minimap (bottom right, as 0.7): the editor's whole area small, the neighbours dimmed, the part on screen framed
  function drawMini(v, bw, bh) {
    const A = W.A, c = W.mini; if (!c) return;
    const w = A.cw * 32, hh = A.ch * 32, s = Math.min(170 / w, 120 / hh), cw = Math.round(w * s), ch = Math.round(hh * s);
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    const x = c.getContext('2d'); x.fillStyle = '#16181A'; x.fillRect(0, 0, cw, ch);
    if (W.map) { x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(W.map.cv, 0, 0, cw, ch); }
    x.fillStyle = 'rgba(15,16,18,.55)';
    for (let cy = A.y0; cy <= A.y1; cy++) for (let cx = A.x0; cx <= A.x1; cx++) if (!A.own.has(cy * A.mx.w + cx)) x.fillRect((cx - A.x0) * 32 * s, (cy - A.y0) * 32 * s, 32 * s, 32 * s);
    const z = v.z, fx = -v.x / z * s, fy = -v.y / z * s, fw = bw / z * s, fh = bh / z * s;
    x.strokeStyle = '#F4C430'; x.lineWidth = 1.5; x.strokeRect(fx + .75, fy + .75, fw - 1.5, fh - 1.5);
    W.miniS = s;
    c.hidden = fx <= 0 && fy <= 0 && fx + fw >= cw && fy + fh >= ch;      // everything is on screen: no need
  }
  // what a person or sign says (its first line, on one line), under its name in the list
  function sayLine(m, k, e) {
    if ((k !== 'obj' && k !== 'bg') || (k === 'obj' && e.trainer)) return null;
    let t = ''; try { t = m.says(S.sel, e.script); } catch (er) { t = ''; }
    t = t.replace(/\\[rnf]|[\r\n\f]+/g, ' ').replace(/\s+/g, ' ').trim();
    return t ? h('small', { class: 'mp-say', title: t }, txt(t)) : null;
  }
  // the map's name on a yellow tab at its north-west corner (as 0.7 does), each neighbour's on a dark one at its own
  function nameTabs(ctx, m, A, v, z) {
    if (z < 2.5 || S.names === false) return;
    const tab = (x, y, text, mine) => {
      ctx.font = '600 11px system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      const tw = ctx.measureText(text).width + 12;
      ctx.fillStyle = mine ? 'rgba(244,196,48,.96)' : 'rgba(20,22,24,.8)'; ctx.fillRect(x, y, tw, 18);
      ctx.fillStyle = mine ? '#1B1C1E' : '#D3D7DB'; ctx.fillText(text, x + 6, y + 9.5);
    };
    if (A.mx.headers) {
      const first = new Map();
      for (let cy = A.y0; cy <= A.y1; cy++) for (let cx = A.x0; cx <= A.x1; cx++) {
        const c = cy * A.mx.w + cx; if (A.own.has(c) || A.mx.land[c] === 0xFFFF) continue;
        if (!first.has(A.mx.headers[c])) first.set(A.mx.headers[c], [cx, cy]);
      }
      for (const [i, [cx, cy]] of first) if (m.header(i)) tab(v.x + (cx - A.x0) * 32 * z + 3, v.y + (cy - A.y0) * 32 * z + 3, m.placeName(i) + '  ' + m.header(i).id, false);
    }
    let nw = null;
    for (const c of A.own) { const cx = c % A.mx.w, cy = (c / A.mx.w) | 0; if (!nw || cy < nw[1] || (cy === nw[1] && cx < nw[0])) nw = [cx, cy]; }
    if (nw) tab(v.x + (nw[0] - A.x0) * 32 * z + 1, v.y + (nw[1] - A.y0) * 32 * z + 1, m.placeName(S.sel) + '  ' + m.header(S.sel).id, true);
  }
  // one event on the stage: a person a circle (with the way it faces), a door a square, a sign a diamond, a trigger its area
  function mark(ctx, k, e, x, y, z, sel, m) {
    const c = EVC[k], s = Math.max(5, z * .72), cx = x + z / 2, cy = y + z / 2;
    // close enough: a person is their sprite (32 game pixels on a 16-pixel tile), feet on the tile, over a ring of the kind's colour
    const sp = k === 'obj' && z >= 8 && m ? owSprite(m, e.gfx, e.dir) : null;
    if (sp) {
      const f = z / 16, w = sp.width * f, hh = sp.height * f;
      ctx.beginPath(); ctx.ellipse(cx, y + z * .8, z * .42, z * .2, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fill(); ctx.lineWidth = sel ? 2.5 : 1.5; ctx.strokeStyle = sel ? '#fff' : c; ctx.stroke();
      ctx.drawImage(sp, Math.round(cx - w / 2), Math.round(y + z - hh), Math.round(w), Math.round(hh));
      if (sel) { ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.strokeRect(x + 1, y + 1, z - 2, z - 2); }
      return;
    }
    ctx.lineWidth = sel ? 2.5 : 1.2; ctx.strokeStyle = sel ? '#fff' : 'rgba(0,0,0,.6)';
    if (k === 'trig') {
      ctx.fillStyle = 'rgba(229,169,60,.28)'; ctx.fillRect(x, y, Math.max(1, e.w) * z, Math.max(1, e.l) * z);
      ctx.setLineDash([4, 3]); ctx.strokeStyle = sel ? '#fff' : c; ctx.strokeRect(x + .5, y + .5, Math.max(1, e.w) * z - 1, Math.max(1, e.l) * z - 1); ctx.setLineDash([]);
      return;
    }
    ctx.fillStyle = c; ctx.beginPath();
    if (k === 'obj') ctx.arc(cx, cy, s / 2, 0, Math.PI * 2);
    else if (k === 'warp') ctx.rect(cx - s / 2, cy - s / 2, s, s);
    else { ctx.moveTo(cx, cy - s / 2); ctx.lineTo(cx + s / 2, cy); ctx.lineTo(cx, cy + s / 2); ctx.lineTo(cx - s / 2, cy); ctx.closePath(); }
    ctx.fill(); ctx.stroke();
    if (k === 'obj' && z >= 12 && e.dir >= 0 && e.dir < 4) {      // a notch on the side it faces
      const [dx, dy] = [[0, -1], [0, 1], [-1, 0], [1, 0]][e.dir], r = s / 2;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx + dx * r * .55, cy + dy * r * .55, Math.max(1.5, r * .22), 0, Math.PI * 2); ctx.fill();
    }
    if (k === 'warp' && z >= 14) { ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.font = '600 ' + Math.round(s * .55) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(e.anchor), cx, cy + .5); }
  }
  // ---------- the pointer on the stage ----------
  function tileOf(e) {
    const r = W.cv.getBoundingClientRect(), v = view(), A = W.A;
    const fz = (e.clientY - r.top - v.y) / v.z, lx = Math.floor((e.clientX - r.left - v.x) / v.z);
    let lz = Math.floor(fz);
    if (W.lift && lx >= 0 && lx < A.cw * 32) {                // the southernmost tile whose lifted square is under the pointer
      for (let tz = Math.min(A.ch * 32 - 1, Math.floor(fz + W.maxLift)); tz >= Math.max(0, Math.floor(fz - W.maxLift) - 1); tz--) {
        const top = tz - liftAt(lx, tz); if (fz >= top && fz < top + 1) { lz = tz; break; }
      }
    }
    return { lx, lz, gx: lx + A.x0 * 32, gz: lz + A.y0 * 32, inside: lx >= 0 && lz >= 0 && lx < A.cw * 32 && lz < A.ch * 32 };
  }
  function eventAt(gx, gz) {
    const m = M(), hd = m.header(S.sel); if (hd.events >= m.eventCount) return null;
    const E = m.events(hd.events);
    for (const k of ORDER) {
      if (S.hide[k]) continue;
      for (let n = E[k].length - 1; n >= 0; n--) { const e = E[k][n]; if (k === 'trig' ? gx >= e.x && gz >= e.z && gx < e.x + Math.max(1, e.w) && gz < e.z + Math.max(1, e.l) : e.x === gx && e.z === gz) return { k, i: n }; }
    }
    return null;
  }
  function bindCanvas(cv) {
    cv.addEventListener('contextmenu', e => e.preventDefault());
    acceptDrops(cv, e => { if (!W || W.A.empty) return null; const t = tileOf(e); return t.inside ? { i: S.sel, x: t.gx, z: t.gz } : null; });
    cv.addEventListener('wheel', e => { e.preventDefault(); if (W.A.empty) return; const r = cv.getBoundingClientRect(); zoomAt(view().z * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    cv.addEventListener('pointerdown', e => {
      if (!W || W.A.empty) return;
      cv.focus();
      const t = tileOf(e), v = view();
      const pan = () => { S.pan = { x: e.clientX - v.x, y: e.clientY - v.y }; cv.setPointerCapture(e.pointerId); cv.classList.add('panning'); };
      if (e.button === 1 || (e.button === 0 && W.space)) { e.preventDefault(); pan(); return; }
      if (S.tool === 'coll' || S.tool === 'beh') {
        if (!t.inside) { if (e.button === 0) pan(); return; }
        if (e.altKey || (S.tool === 'beh' && e.button === 2)) { pickTile(t); return; }
        S.stroke = { edits: new Map(), last: null, block: e.button === 2 ? !S.block : S.block };
        cv.setPointerCapture(e.pointerId);
        paintAt(t); return;
      }
      if (S.tool === 'events') {
        const hit = t.inside ? eventAt(t.gx, t.gz) : null;
        S.ev = hit; cards();
        if (hit && e.button === 0) { const ev = M().events(M().header(S.sel).events)[hit.k][hit.i]; S.drag = { k: hit.k, i: hit.i, from: [ev.x, ev.z], off: [t.gx - ev.x, t.gz - ev.z], at: [ev.x, ev.z] }; cv.setPointerCapture(e.pointerId); }
        else if (e.button === 0) pan();
        draw(); return;
      }
      if (e.button === 0) pan();
    });
    cv.addEventListener('pointermove', e => {
      if (!W || W.A.empty) return;
      const t = tileOf(e);
      if (S.pan) { const v = view(); v.x = e.clientX - S.pan.x; v.y = e.clientY - S.pan.y; S.views[S.sel] = v; draw(); return; }
      S.hover = t.inside ? [t.lx, t.lz] : null;
      if (S.stroke) paintAt(t);
      else if (S.drag) { const at = [t.gx - S.drag.off[0], t.gz - S.drag.off[1]]; if (at[0] !== S.drag.at[0] || at[1] !== S.drag.at[1]) { S.drag.at = at; draw(); } }
      else draw();
      posText(t);
    });
    const up = e => {
      if (!W) return;
      if (S.pan) { S.pan = null; cv.classList.remove('panning'); return; }
      if (S.stroke) { const st = S.stroke; S.stroke = null; commitStroke(st); return; }
      if (S.drag) {
        const d = S.drag; S.drag = null;
        if (d.at[0] !== d.from[0] || d.at[1] !== d.from[1]) setEv(d.k, d.i, { x: d.at[0], z: d.at[1] }, Tf('moved {what} to {x}, {z}', { what: T(EVN[d.k][0]).toLowerCase() + ' ' + (d.i + 1), x: d.at[0], z: d.at[1] }));
        else draw();
      }
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => { if (!W) return; S.hover = null; posText(null); draw(); });
  }
  // the line under the pointer: where, what ground, open or blocked, who stands there
  function posText(t) {
    if (!W) return;
    if (!t || !t.inside) { W.pos.textContent = ''; return; }
    const m = M(), A = W.A, cx = A.x0 + (t.lx >> 5), cy = A.y0 + (t.lz >> 5), l = A.mx.land[cy * A.mx.w + cx];
    const parts = ['x ' + t.gx + ', z ' + t.gz];
    if (l !== 0xFFFF && l < m.landCount) {
      const p = permOf(m, l), o = ((t.lz & 31) * 32 + (t.lx & 31)) * 2;
      parts.push(DSMaps.behName(m.kind, p[o]) + ' (' + p[o].toString(16).toUpperCase().padStart(2, '0') + ')', p[o + 1] & 0x80 ? T('blocked') : T('open'));
      if (!A.own.has(cy * A.mx.w + cx)) { const hs = A.mx.headers ? A.mx.headers[cy * A.mx.w + cx] : -1; parts.push(hs >= 0 && m.header(hs) ? T('next map') + ': ' + label(m, hs) : T('not this map')); }
    }
    const hit = eventAt(t.gx, t.gz); if (hit) { const hd = m.header(S.sel); parts.push(T(EVN[hit.k][0]) + ' ' + (hit.i + 1) + ': ' + evName(m, hit.k, m.events(hd.events)[hit.k][hit.i])); }
    W.pos.textContent = parts.join(' · ');
  }
  // Alt-click (or a right click with Ground types): read a tile into the brush
  function pickTile(t) {
    const m = M(), A = W.A, l = A.mx.land[(A.y0 + (t.lz >> 5)) * A.mx.w + A.x0 + (t.lx >> 5)]; if (l === 0xFFFF || l >= m.landCount) return;
    const p = m.perm(l), o = ((t.lz & 31) * 32 + (t.lx & 31)) * 2;
    if (S.tool === 'beh') S.beh = p[o]; else S.block = !!(p[o + 1] & 0x80);
    cards(); draw();
  }
  // one stroke: the tiles under the brush, a line between moves so a fast stroke has no holes; only the map's own chunks
  function paintAt(t) {
    const st = S.stroke, pts = [];
    if (st.last) { let [x0, z0] = st.last; const dx = Math.abs(t.lx - x0), dz = -Math.abs(t.lz - z0), sx = x0 < t.lx ? 1 : -1, sz = z0 < t.lz ? 1 : -1; let err = dx + dz; for (let n = 0; n < 512; n++) { pts.push([x0, z0]); if (x0 === t.lx && z0 === t.lz) break; const e2 = 2 * err; if (e2 >= dz) { err += dz; x0 += sx; } if (e2 <= dx) { err += dx; z0 += sz; } } }
    else pts.push([t.lx, t.lz]);
    st.last = [t.lx, t.lz];
    const m = M(), A = W.A, n = S.size, a = -((n - 1) >> 1); let any = false;
    for (const [px, pz] of pts) for (let dz = 0; dz < n; dz++) for (let dx = 0; dx < n; dx++) {
      const lx = px + a + dx, lz = pz + a + dz;
      if (lx < 0 || lz < 0 || lx >= A.cw * 32 || lz >= A.ch * 32) continue;
      const c = (A.y0 + (lz >> 5)) * A.mx.w + A.x0 + (lx >> 5); if (!A.own.has(c)) continue;
      const l = A.mx.land[c]; if (l === 0xFFFF || l >= m.landCount) continue;
      if (!st.edits.has(l)) st.edits.set(l, m.perm(l).slice());
      const p = st.edits.get(l), o = ((lz & 31) * 32 + (lx & 31)) * 2;
      if (S.tool === 'coll') { const v = st.block ? p[o + 1] | 0x80 : p[o + 1] & 0x7F; if (v !== p[o + 1]) { p[o + 1] = v; any = true; } }
      else if (p[o] !== S.beh) { p[o] = S.beh; any = true; }
    }
    if (any) buildBase();
    draw();
  }
  function commitStroke(st) {
    const m = M(); let n = 0;
    for (const [l, p] of st.edits) { const o = m.perm(l); for (let k = 0; k < 2048; k += 2) if (p[k] !== o[k] || p[k + 1] !== o[k + 1]) n++; }
    if (!n) { buildBase(); draw(); return; }
    const what = S.tool === 'coll' ? (n === 1 ? (st.block ? T('blocked 1 tile') : T('opened 1 tile')) : Tf(st.block ? 'blocked {n} tiles' : 'opened {n} tiles', { n }))
      : Tf('{n} tiles of {what}', { n, what: DSMaps.behName(m.kind, S.beh) });
    DS.step(label(m, S.sel) + ': ' + what, () => m.setPerms(st.edits));
    benchUpdate();
  }
  // an event changed: one History step (the events file is written again)
  function setEv(k, n, fields, what) {
    const m = M(), hd = m.header(S.sel), E = JSON.parse(JSON.stringify(m.events(hd.events)));
    Object.assign(E[k][n], fields);
    DS.step(label(m, S.sel) + ': ' + what, () => m.setEvents(hd.events, E));
    benchUpdate();
  }

  // ---------- adding and taking away: one History step each ----------
  // a person that can be copied: no trainer, item ball, hidden item or other numbered script (copies would share them)
  const plain = e => !e.trainer && (e.script < 3000 || e.script === 0xFFFF);
  const clone = o => JSON.parse(JSON.stringify(o));
  // where a new one stands: next to the chosen one, else the middle of the view; always on a chunk of the map
  function newTile(E) {
    const A = W.A, v = view(), ox = A.x0 * 32, oz = A.y0 * 32, c = S.ev && E[S.ev.k] && E[S.ev.k][S.ev.i];
    const cell = (x, z) => (z >> 5) * A.mx.w + (x >> 5), mine = c0 => A.own.size ? A.own.has(c0) : A.mx.land[c0] !== 0xFFFF;
    let x = c ? c.x + 1 : Math.floor((W.box.clientWidth / 2 - v.x) / v.z) + ox, z = c ? c.z : Math.floor((W.box.clientHeight / 2 - v.y) / v.z) + oz;
    if (x < 0 || z < 0 || x >= A.mx.w * 32 || z >= A.mx.h * 32 || !mine(cell(x, z))) {
      const c0 = A.own.size ? [...A.own][0] : A.mx.land.findIndex(l => l !== 0xFFFF);
      x = (c0 % A.mx.w) * 32 + 16; z = ((c0 / A.mx.w) | 0) * 32 + 16;
    }
    return [x, z];
  }
  // the ground's height at tile x, z of map i (the bench's map when not given), from its matrix's chunk
  function groundAt(m, x, z, i = S.sel) {
    const mx = m.matrix(m.header(i).matrix); if (x < 0 || z < 0 || x >= mx.w * 32 || z >= mx.h * 32) return NaN;
    const l = mx.land[(z >> 5) * mx.w + (x >> 5)];
    return l === 0xFFFF || l >= m.landCount ? NaN : DSMapRender.of(m).ground(l)[(z & 31) * 32 + (x & 31)];
  }
  const nextId = E => E.obj.reduce((a, o) => Math.max(a, o.id), -1) + 1;
  // after something was put on map i: chosen in the editor when the editor shows that map, else the region drawn again
  const placed = (i, k) => { if (benchOn() && S.sel === i) { S.ev = { k: 'obj', i: k }; S.kindF = null; benchUpdate(); } else { S.sel = i; DS.sel.maps = i; DS.show('maps'); } };

  // ---------- Drag onto the map (0.7's library): an item becomes an item ball, a trainer a trainer person ----------
  // A list beside the region and in the editor's People & doors; a row dropped on the region or on the editor's map is
  // put on the map under the pointer, at that tile, as + Item ball / + Trainer would (one History step)
  const DRAG = 'application/x-ember-ds';
  const LIB = { kind: 'item', q: '', open: true };
  const itemIds = m => (typeof DSItems !== 'undefined' && DSItems.ids ? DSItems.ids(m.g) : m.g.itemNames.map((n, j) => j).filter(j => m.g.itemNames[j] && !/^\?+$/.test(m.g.itemNames[j].trim()))).filter(j => j > 0);
  function libCard(m, cls) {
    const list = h('div', { class: 'mp-lib-list' }), tabs = h('div', { class: 'mp-seg mp-lib-tabs' });
    const fill = () => {
      list.replaceChildren(); const q = LIB.q.trim().toLowerCase(); let n = 0;
      const row = (id, name, pic, extra) => {
        if (q && !name.toLowerCase().includes(q) && String(id) !== q) return;
        if (n++ >= 120) return;
        const el = h('div', { class: 'mp-lib-row', draggable: 'true', title: T('Drag onto the map'), 'data-lib': LIB.kind + ':' + id }, pic || h('span', { class: 'mp-lib-pic' }), h('bdi', { dir: 'auto' }, txt(name)), h('small', {}, txt(extra)));
        el.addEventListener('dragstart', e => { e.dataTransfer.setData(DRAG, JSON.stringify({ kind: LIB.kind, id })); e.dataTransfer.effectAllowed = 'copy'; });
        list.append(el);
      };
      if (LIB.kind === 'mon') for (const s of DSMapMons.standing(m)) { let pic = null; try { pic = owThumb(m, s.gfx, 1); } catch (x) { /* no picture */ } row(s.species, monName(m, s.species), pic, T('Lv') + ' ' + DSMapMons.LEVEL); }
      else if (LIB.kind === 'item') for (const j of itemIds(m)) row(j, m.g.itemNames[j] || '#' + j, itIcon(m, j), '#' + j);
      else for (const t of trainerIds(m)) {
        let pic = null; try { const at = trainerLook(m, t); pic = owThumb(m, m.events(at.file).obj[at.i].gfx, 1); } catch (x) { /* no picture */ }
        row(t, trName(m, t) || '#' + t, pic, (isDouble(m, t) ? T('double') + ' · ' : '') + '#' + t);
      }
      if (n > 120) list.append(h('div', { class: 'wb-hint' }, Tf('{n} more: search to find them', { n: n - 120 })));
      if (!n) list.append(h('div', { class: 'wb-hint' }, T('Nothing found.')));
    };
    for (const [k, l] of [['mon', 'A Pokémon'], ['item', 'Item'], ['trainer', 'Trainer']]) tabs.append(h('button', { class: k === LIB.kind ? 'on' : '', type: 'button', 'data-lib-kind': k,
      onclick: () => { LIB.kind = k; [...tabs.children].forEach(b => b.classList.toggle('on', b.dataset.libKind === k)); fill(); } }, T(l)));
    const find = h('input', { type: 'search', class: 'mp-lib-find', placeholder: T('Search…'), value: LIB.q, oninput: e => { LIB.q = e.target.value; fill(); } });
    fill();
    const d = h('details', { class: 'mp-lib' + (cls ? ' ' + cls : ''), open: LIB.open, ontoggle: e => { LIB.open = e.target.open; } },
      h('summary', {}, T('Drag onto the map')),
      h('div', { class: 'wb-hint' }, T('A Pokémon stands there and battles when talked to (gone once beaten, caught or fled from), an item becomes an item ball, a trainer a trainer who battles (a double battle: its two people). Each has a script of its own; one step each in History.')),
      tabs, find, list);
    return d;
  }
  // drops: where(e) -> { i, x, z } (the map and the tile under the pointer) or null
  function acceptDrops(el, where) {
    el.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes(DRAG)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    el.addEventListener('drop', e => {
      const raw = e.dataTransfer.getData(DRAG); if (!raw) return;
      e.preventDefault(); e.stopPropagation();
      const m = M(), p = where(e), d = JSON.parse(raw);
      if (!p || !m.header(p.i)) { no('Drop it on a map.'); return; }
      if (d.kind === 'item') placeBall(m, p.i, p.x, p.z, d.id);
      else if (d.kind === 'trainer') placeTrainer(m, p.i, p.x, p.z, d.id);
      else if (d.kind === 'mon') placeMon(m, p.i, p.x, p.z, d.id);
    });
  }
  const no = msg => { toast(T(msg), 'err'); return false; };
  function addEv(k) {
    const m = M(), hd = m.header(S.sel); if (hd.events >= m.eventCount) return no('This map has no events file.');
    const E = clone(m.events(hd.events)), [x, z] = newTile(E), ch = S.ev && S.ev.k === k ? E[k][S.ev.i] : null;
    let e;
    if (k === 'obj') {
      const id = E.obj.reduce((a, o) => Math.max(a, o.id), -1) + 1;
      if (E.obj.length >= 56 || id >= 0xF0) return no('The game cannot show more people on one map.');
      const src = (ch && plain(ch) ? ch : null) || E.obj.find(plain);
      // nobody to copy: a person with no script (0xFFFF, as some of the game's own) in the first person-like sprite
      const all = Object.entries(DSMapSprites[m.kind]);
      let gfx = 0;
      for (const w of ['youngster', 'lass', 'woman', 'man', 'girl', 'boy']) { const f = all.find(([id, n]) => new RegExp(w + '\\d*$', 'i').test(n) && !/baby|follower|\bmon\b/i.test(n) && owSprite(m, +id, 1)); if (f) { gfx = +f[0]; break; } }
      e = Object.assign(src ? clone(src) : { gfx, move: 0, script: 0xFFFF, dir: 1, p0: 0, p1: 0, p2: 0, rx: 0, rz: 0, y: 0 }, { id, flag: 0, trainer: 0, x, z });
      const y = groundAt(m, x, z); if (y === y) e.y = Math.round(y * 4096);
    } else if (k === 'bg') {
      const sign = b => b.type !== 2 && b.script < 8000;           // never a hidden item: its flag comes from its script
      const src = (ch && sign(ch) ? ch : null) || E.bg.find(sign);
      if (!src) return no('A new sign copies a sign of this map, and it has none to copy.');
      e = Object.assign(clone(src), { x, z });
    } else if (k === 'warp') {
      const src = ch || E.warp[0];
      e = src ? Object.assign(clone(src), { x, z }) : { x, z, header: S.sel, anchor: 0, y: 0 };
    } else {
      const src = ch || E.trig[0];       // var 0 reads as the number 0, never 1: it does nothing until its variable and value are set
      e = { script: src ? src.script : 1, x, z, w: 1, l: 1, y: src ? src.y : 0, value: 1, var: 0 };
    }
    E[k].push(e);
    if (DS.step(label(m, S.sel) + ': ' + Tf('new {what}', { what: T(EVN[k][0]).toLowerCase() }), () => m.setEvents(hd.events, E))) { S.ev = { k, i: E[k].length - 1 }; S.kindF = null; }
    benchUpdate();
    return true;
  }
  // a new item ball (as 0.7's + Item ball): a script and a flag of its own (js/ds/mapitems.js), a Potion to start with;
  // never a copy of another ball, which would share its script and flag
  function addBall() {
    const m = M(), hd = m.header(S.sel); if (hd.events >= m.eventCount) return no('This map has no events file.');
    const [x, z] = newTile(clone(m.events(hd.events)));
    return placeBall(m, S.sel, x, z, 17);
  }
  // a new item ball giving one of item on map i at tile x, z (+ Item ball, and an item dropped on a map)
  const monName = (m, sp) => (m.g.species[sp] || '#' + sp);
  // a Pokémon that stands there (0.7's legendary): a person showing it, a hide flag and a script of its own (mapmons.js)
  function placeMon(m, i, x, z, sp) {
    const hd = m.header(i); if (hd.events >= m.eventCount) return no('This map has no events file.');
    const E = m.events(hd.events), id = nextId(E);
    if (E.obj.length >= 56 || id >= 0xF0) return no('The game cannot show more people on one map.');
    if (!DSMapItems.freeFlags(m).length) return no('No free flag is left for it.');
    const o = { id, x, z }, y = groundAt(m, x, z, i); if (y === y) o.y = Math.round(y * 4096);
    let k = -1;
    if (DS.step(label(m, i) + ': ' + Tf('{name} stands here now', { name: monName(m, sp) }), () => { k = DSMapMons.addMon(m, i, o, { species: sp }); }) && k >= 0) placed(i, k);
    else benchUpdate();
    return k >= 0;
  }
  function placeBall(m, i, x, z, item) {
    const hd = m.header(i); if (hd.events >= m.eventCount) return no('This map has no events file.');
    const E = m.events(hd.events), id = nextId(E);
    if (E.obj.length >= 56 || id >= 0xF0) return no('The game cannot show more people on one map.');
    if (!DSMapItems.freeFlags(m).length) return no('No free flag is left for a new item ball.');
    const o = { id, x, z }, y = groundAt(m, x, z, i); if (y === y) o.y = Math.round(y * 4096);
    let k = -1;
    if (DS.step(label(m, i) + ': ' + Tf('new item ball: {item}', { item: itName(m, item) }), () => { k = DSMapItems.addBall(m, hd.events, o, { item, qty: 1 }); }) && k >= 0) placed(i, k);
    else benchUpdate();
    return k >= 0;
  }
  // a new trainer person (as 0.7's + Trainer): the trainer is picked from a menu; the person copies how the game shows
  // that trainer elsewhere (or another of its class, or the first trainer), standing still, never hidden by a flag
  function addTrainer(btn) {
    const m = M(), hd = m.header(S.sel); if (hd.events >= m.eventCount) return no('This map has no events file.');
    Board.menu(btn, trainerItems(m, 0, t => { const [x, z] = newTile(clone(m.events(hd.events))); placeTrainer(m, S.sel, x, z, t); }), { find: true });
    return true;
  }
  // how the game shows trainer t on a map (the person to copy: { file, i }): that trainer elsewhere (each of a pair: the
  // 3000 one and the 5000 one), else another of the class, else the first trainer person
  function trainerLook(m, t, second) {
    const U = DSMapItems.users(m).trainers, cls = tid => { try { return m.g.trainer(tid).cls; } catch (x) { return -1; } };
    const mineOf = l => l.find(a => (m.events(a.file).obj[a.i].script >= 5000) === !!second) || l[0];
    if (U.has(t)) return mineOf(U.get(t));
    const c = cls(t); for (const [tid, l] of U) if (cls(tid) === c) return mineOf(l);
    return U.values().next().value[0];
  }
  // a new trainer person for trainer t on map i at tile x, z (a double battle: its two people side by side)
  function placeTrainer(m, i, x, z, t) {
    const hd = m.header(i); if (hd.events >= m.eventCount) return no('This map has no events file.');
    {
      const E = m.events(hd.events), N = clone(E), two = isDouble(m, t);
      let id = nextId(E);
      if (E.obj.length + (two ? 2 : 1) > 56 || id + (two ? 1 : 0) >= 0xF0) return no('The game cannot show more people on one map.');
      const make = (second, dx) => {
        const at = trainerLook(m, t, second), o = Object.assign(clone(m.events(at.file).obj[at.i]), { id: id++, x: x + dx, z, flag: 0, script: (second ? 5000 : 3000) + t - 1, rx: 0, rz: 0 });
        if (!o.trainer) o.trainer = 1; if (!o.p0) o.p0 = 3;
        const y = groundAt(m, o.x, z, i); if (y === y) o.y = Math.round(y * 4096);
        N.obj.push(o);
      };
      make(false, 0); if (two) make(true, 1);
      if (DS.step(label(m, i) + ': ' + Tf('new trainer: {who}', { who: trName(m, t) }), () => m.setEvents(hd.events, N))) { placed(i, E.obj.length); return true; }
      benchUpdate();
      return false;
    }
  }
  // a door other doors lead to is not taken away (they would lead nowhere); doors past it are renumbered in the same step
  function doorsInto(m, i, n) { const hd = m.header(i); return m.incoming(hd.events, n).filter(r => r.anchor === n && !(r.file === hd.events && r.index === n)); }
  function deleteEv() {
    const m = M(), hd = m.header(S.sel), { k, i } = S.ev, E = clone(m.events(hd.events)), what = T(EVN[k][0]).toLowerCase() + ' ' + (i + 1);
    const files = new Map([[hd.events, E]]);
    if (k === 'warp' && doorsInto(m, S.sel, i).length) return no('Other doors lead to this one. Point them somewhere else first.');
    // a double battle's two people go together: one left alone crashes the game when it spots the player
    const tid = k === 'obj' ? trainerOf(m, E.obj[i]) : 0, pair = tid && isDouble(m, tid) ? pairOf(E, tid) : [i];
    if (!pair.includes(i)) pair.push(i);
    for (const j of pair.sort((a, b) => b - a)) E[k].splice(j, 1);
    const also = pair.length > 1 ? ' · ' + T('and its double battle partner') : '';
    if (k === 'warp') {
      for (const r of m.incoming(hd.events, i + 1)) {
        let j = r.index; if (r.file === hd.events) { if (j === i) continue; if (j > i) j--; }
        let F = files.get(r.file); if (!F) files.set(r.file, F = clone(m.events(r.file)));
        F.warp[j].anchor--;
      }
    }
    const more = files.size - 1;
    if (DS.step(label(m, S.sel) + ': ' + Tf('{what} deleted', { what }) + also + (more ? ' · ' + Tf('doors of {n} other maps renumbered', { n: more }) : ''), () => { for (const [f, F] of files) m.setEvents(f, F); })) S.ev = null;
    benchUpdate();
    return true;
  }

  // ---------- the inspector cards ----------
  function cards() {
    if (!benchOn()) return;
    const a = document.activeElement, fk = a && a.dataset && a.dataset.k, tops = [...W.cards.querySelectorAll('.mp-scroll')].map(e => e.scrollTop);
    const m = M(), out = [];
    if (S.tool === 'coll') out.push(collCard());
    else if (S.tool === 'beh') out.push(behCard(m));
    else if (S.tool === 'events') { out.push(eventsCard(m)); if (S.ev) { const t = trainerCard(m), c = evCard(m); if (t) out.push(t); if (c) out.push(c); } out.push(h('div', { class: 'wb-card' }, libCard(m, 'in-bench'))); }
    else out.push(headerCard(m));
    out.push(viewCard(), mapCard(m));
    W.cards.replaceChildren(...out);
    W.cards.querySelectorAll('.mp-scroll').forEach((e, i) => { if (tops[i] != null) e.scrollTop = tops[i]; });
    if (fk) { const e = W.cards.querySelector('[data-k="' + fk + '"]'); if (e) e.focus(); }
  }
  const seg = (items, cur, set) => h('div', { class: 'mp-seg' }, ...items.map(([v, l, title]) => h('button', { class: v === cur ? 'on' : '', title: title || '', onclick: () => { set(v); cards(); draw(); } }, T(l))));
  const row = (label, ...kids) => h('div', { class: 'mp-row' }, h('span', {}, T(label)), ...kids);
  const ZSTOPS = ['fit', 16, 32, 48];
  const zoomNow = () => S.views[S.sel] ? Math.round(view().z) : 'fit';
  // how the map is shown: slanted like the game or flat, and how strongly the paint tool's colours cover it
  function viewCard() {
    const J = W.map, paint = S.tool === 'coll' || S.tool === 'beh';
    W.prog = h('span', {}, txt(J && J.done < J.total ? Tf('drawing {n} of {t}', { n: J.done, t: J.total }) : J && J.failed ? Tf('{n} chunks could not be drawn', { n: J.failed }) : ''));
    const op = h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(S.alpha * 100), 'data-k': 'view-alpha', title: T('How strongly the colours cover the map'),
      oninput: e => { S.alpha = e.target.value / 100; draw(); } });
    return Workbench.card('View', W.prog,
      row('Look', seg([[0.5, 'Slanted', 'Houses and trees stand up, like in the game'], [0, 'Flat', 'Straight down: on hills the tiles line up with the ground']], S.k, v => { S.k = v; liftGrid(); buildBase(); buildMap(); draw(); })),
      paint ? row(S.tool === 'coll' ? 'Collision colours' : 'Type colours', op) : null,
      row('Zoom', W.zseg = seg(ZSTOPS.map(v => [v, v === 'fit' ? 'Fit' : v / 16 + ':1', v === 'fit' ? 'The whole map' : v === 16 ? 'One tile is 16 pixels, as on the DS' : '']),
        zoomNow(), v => { if (v === 'fit') delete S.views[S.sel]; else zoomAt(v); })),
      row('Map names', seg([[true, 'Show'], [false, 'Hide']], S.names !== false, v => { S.names = v; })),
      paint ? row('People & doors', seg([[true, 'Show'], [false, 'Hide']], S.evOn !== false, v => { S.evOn = v; })) : null,
      h('div', { class: 'wb-hint' }, T('The map is drawn from the game: its 3D ground, buildings and textures. On hills the slanted view lifts the ground a little to the north; Flat shows every tile where it is.')));
  }
  function collCard() {
    return Workbench.card('Collision', T(TOOL_NOTE.coll),
      seg([[true, 'Block', 'The player cannot walk here'], [false, 'Open', 'The player can walk here']], S.block, v => { S.block = v; }),
      row('Brush', seg([[1, '1'], [2, '2'], [3, '3']], S.size, v => { S.size = v; })),
      h('div', { class: 'mp-swatches' }, h('span', {}, h('i', { class: 'open' }), T('open')), h('span', {}, h('i', { class: 'shut' }), T('blocked'))),
      h('div', { class: 'wb-hint' }, T('Drag to paint. The right button paints the other way, Alt-click reads a tile. Space or the middle button and drag moves the map; the wheel zooms.')));
  }
  function behCard(m) {
    const A = W.A, count = new Map();
    if (!A.empty) for (const c of A.own) { const l = A.mx.land[c]; if (l === 0xFFFF || l >= m.landCount) continue; const p = m.perm(l); for (let t = 0; t < 2048; t += 2) count.set(p[t], (count.get(p[t]) || 0) + 1); }
    const here = [...count.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
    const named = Object.keys(DSMaps.BEH[m.kind]).map(Number).filter(b => !count.has(b)).sort((a, b) => a - b);
    const item = b => h('button', { class: 'mp-beh' + (b === S.beh ? ' on' : ''), onclick: () => { S.beh = b; cards(); } },
      h('i', { style: { background: GC[DSMaps.behGroup(m.kind, b)] } }), h('span', {}, txt(DSMaps.behName(m.kind, b))),
      h('small', {}, txt((count.has(b) ? count.get(b) + ' · ' : '') + b.toString(16).toUpperCase().padStart(2, '0'))));
    return Workbench.card('Ground types', txt(DSMaps.behName(m.kind, S.beh)),
      h('div', { class: 'mp-scroll mp-behs' }, h('div', { class: 'mp-cap' }, T('On this map')), ...here.map(item), h('div', { class: 'mp-cap' }, T('More')), ...named.map(item)),
      h('div', { class: 'wb-hint' }, T('Choose a type and drag on the map. A right click reads a tile. Blocked or open stays as it was: that is Collision.')));
  }
  function eventsCard(m) {
    const hd = m.header(S.sel);
    if (hd.events >= m.eventCount) return Workbench.card('People & doors', '', h('div', { class: 'wb-hint' }, T('This map has no events file.')));
    const E = m.events(hd.events), users = m.eventUsers(hd.events).filter(i => i !== S.sel);
    const list = h('div', { class: 'mp-scroll mp-evs' }), all = [];
    for (const k of ORDER) E[k].forEach((e, n) => all.push({ k, n, e, kind: evKind(m, k, e) }));
    const count = t => all.filter(x => x.kind === t).length;
    if (S.kindF && !count(S.kindF)) S.kindF = null;
    const chip = (t, l, n) => h('button', { class: 'bd-pdp' + (S.kindF === t ? ' on' : ''), type: 'button', onclick: () => { S.kindF = t; cards(); draw(); } }, T(l), h('b', {}, txt(n)));
    const chips = h('div', { class: 'bd-pdk mp-chips' }, chip(null, 'All', all.length), ...KINDS.filter(([t]) => count(t)).map(([t, l]) => chip(t, l, count(t))));
    for (const { k, n, e } of all.filter(x => !S.kindF || x.kind === S.kindF)) list.append(h('button', { class: 'mp-ev' + (S.ev && S.ev.k === k && S.ev.i === n ? ' on' : ''), onclick: () => { S.ev = { k, i: n }; centreOn(e.x, e.z); cards(); draw(); } },
      (k === 'obj' && owThumb(m, e.gfx, 1)) || h('i', { class: 'k-' + k, style: { background: EVC[k] } }), h('span', {}, h('bdi', { dir: 'auto' }, txt(evName(m, k, e))), sayLine(m, k, e)), h('small', {}, txt(e.x + ', ' + e.z))));
    return Workbench.card('People & doors', T(TOOL_NOTE.events), chips,
      users.length ? h('div', { class: 'wb-hint warn' }, ico(IC.warn), txt(' '), Tf('These are also the people and doors of {maps}: a change here is a change there.', { maps: users.map(i => label(m, i)).join(', ') })) : null,
      E.obj.length + E.warp.length + E.bg.length + E.trig.length ? list : h('div', { class: 'wb-hint' }, T('Nobody and nothing here.')),
      h('div', { class: 'wb-hint' }, T('Click one to see what it is, drag it to move it. A new one copies the chosen one (or the first of its kind) and stands next to it. A save made on this map keeps its people as they were: changes show after leaving the map and coming back.')),
      h('div', { class: 'mp-adds' }, ...[['obj', 'Person'], ['trainer', 'Trainer'], ['ball', 'Item ball'], ['bg', 'Sign'], ['warp', 'Door'], ['trig', 'Trigger']].map(([k, l]) => h('button', { class: 'fr-btn', type: 'button', 'data-act': 'add-' + k, onclick: ev => k === 'ball' ? addBall() : k === 'trainer' ? addTrainer(ev.currentTarget) : addEv(k) }, '+ ', T(l)))));
  }
  function centreOn(gx, gz) {
    const v = view(), A = W.A, bw = W.box.clientWidth, bh = W.box.clientHeight, x = v.x + (gx - A.x0 * 32 + .5) * v.z, y = v.y + (gz - A.y0 * 32 + .5) * v.z;
    if (x < 40 || y < 40 || x > bw - 40 || y > bh - 40) { v.x += bw / 2 - x; v.y += bh / 2 - y; S.views[S.sel] = v; }
  }
  const sel = (opts, v, onset, k) => {
    const s = h('select', { 'data-k': k, dir: 'ltr', onchange: () => onset(+s.value) });
    let has = false;
    for (const [val, l] of opts) { s.append(h('option', { value: val }, txt(l))); if (val === v) has = true; }
    if (!has) s.append(h('option', { value: v }, txt('#' + v)));
    s.value = v; return s;
  };
  function evCard(m) {
    const hd = m.header(S.sel), E = m.events(hd.events), { k, i } = S.ev, e = E[k] && E[k][i];
    if (!e) { S.ev = null; return null; }
    const set = (f, what) => v => setEv(k, i, { [f]: v }, T(EVN[k][0]).toLowerCase() + ' ' + (i + 1) + ': ' + T(what));
    const num = (f, what, min, max) => DS.num(e[f], min, max, set(f, what), 'ev-' + f);
    const rows = [];
    const it = k === 'obj' ? ballOf(m, e) : k === 'bg' ? hiddenOf(m, e) : null;
    if (it) rows.push(...itemRows(m, hd, k, i, e, it));
    const mo = k === 'obj' ? DSMapMons.monOf(m, S.sel, e) : null;
    if (mo) rows.push(...monRows(m, hd, i, e, mo));
    if (k === 'obj') {
      const nm = DSMapSprites[m.kind][e.gfx] || 'Sprite ' + e.gfx;
      const btn = h('button', { class: 'mp-pickbtn', 'data-k': 'ev-gfx', onclick: () => Board.menu(btn, spriteItems(m, e.gfx, v => set('gfx', 'sprite')(v)), { find: true }) },
        owThumb(m, e.gfx, e.dir, 'big'), h('bdi', { dir: 'auto' }, txt(nm)), h('small', {}, txt('#' + e.gfx)));
      rows.push(row('Sprite', btn),
        row('Moves', m.kind === 'pt' ? sel(Array.from({ length: 55 }, (_, n) => [n, DSMaps.moveName('pt', n)]), e.move, set('move', 'movement'), 'ev-move') : num('move', 'movement', 0, 65535)),
        row('Faces', sel(DSMaps.DIRS.map((d, n) => [n, T(d)]), e.dir, set('dir', 'direction'), 'ev-dir')),
        row('Script', num('script', 'script', 0, 65535)),
        row('Hidden by flag', num('flag', 'flag', 0, 65535)),
        ...(trainerOf(m, e) ? trainerRows(m, hd, i, e) : []),
        row('Trainer type', num('trainer', 'trainer type', 0, 65535)),
        ...(e.trainer || trainerOf(m, e) ? [row('Sees you from', num('p0', 'sight', 0, 15), T('tiles'))] : []),
        row('Walks within', num('rx', 'range', -32768, 32767), txt('×'), num('rz', 'range', -32768, 32767)));
    } else if (k === 'warp') {
      const to = m.header(e.header);
      const btn = h('button', { class: 'mp-pickbtn', 'data-k': 'ev-header', onclick: () => Board.menu(btn, m.headers().map(h0 => ({ label: m.placeName(h0.i), game: true, end: h0.id, on: h0.i === e.header, find: m.placeName(h0.i) + ' ' + h0.id + ' ' + h0.i, go: () => set('header', 'where it leads')(h0.i) })), { find: true }) },
        h('bdi', { dir: 'auto' }, txt(to ? m.placeName(e.header) : '#' + e.header)), h('small', {}, txt(to ? to.id : '')));
      rows.push(row('Leads to', btn), row('Arrives at door', num('anchor', 'door it arrives at', 0, 65535)));
      if (to) rows.push(h('button', { class: 'fr-btn mp-go', onclick: () => openBench(e.header) }, ico(IC.door), Tf('Open {map}', { map: label(m, e.header) })));
    } else if (k === 'bg') {
      rows.push(row('Kind', sel(DSMaps.BGTYPE.map((t, n) => [n, T(t)]), e.type, set('type', 'kind'), 'ev-type')), row('Script', num('script', 'script', 0, 65535)));
    } else {
      rows.push(row('Script', num('script', 'script', 0, 65535)), row('Size', num('w', 'width', 1, 255), txt('×'), num('l', 'length', 1, 255)),
        row('When variable', num('var', 'variable', 0, 65535)), row('is', num('value', 'value', 0, 65535)));
    }
    const moveTo = f => v => { const x = f === 'x' ? v : e.x, z = f === 'z' ? v : e.z; setEv(k, i, { [f]: v }, Tf('moved {what} to {x}, {z}', { what: T(EVN[k][0]).toLowerCase() + ' ' + (i + 1), x, z })); };
    rows.push(row('Tile', DS.num(e.x, -32768, 65535, moveTo('x'), 'ev-x'), txt(','), DS.num(e.z, -32768, 65535, moveTo('z'), 'ev-z')));
    // before it is taken away: what would break
    const notes = [];
    let canDel = true;
    if (k === 'obj') { const n = m.movesOf(S.sel, e.id); if (n) notes.push(Tf('This map\'s scripts move this person ({n} times). Deleting it can stop the game when one of them runs; Undo puts it back.', { n })); }
    if (k === 'warp') {
      const into = doorsInto(m, S.sel, i);
      if (into.length) { canDel = false; notes.push(Tf('Doors lead here from {maps}. Point them somewhere else before deleting this one.', { maps: [...new Set(into.flatMap(r => m.eventUsers(r.file)))].map(x => label(m, x)).join(', ') })); }
      const A = W.A, l = A.mx.land[(e.z >> 5) * A.mx.w + (e.x >> 5)], b = l !== 0xFFFF && l < m.landCount ? m.perm(l)[((e.z & 31) * 32 + (e.x & 31)) * 2] : -1;
      if (b >= 0 && DSMaps.behGroup(m.kind, b) !== 'warp') notes.push(Tf('A door works on a tile with a door, stairs or mat ground type. This tile is {beh}: set one in Ground types.', { beh: DSMaps.behName(m.kind, b) }));
    }
    if (k === 'trig' && e.var === 0 && e.value !== 0) notes.push(T('Variable 0 is read as the number 0, so this trigger never runs until its variable and value are set.'));
    return Workbench.card(EVN[k][0] + ' ' + (i + 1), txt(k === 'obj' ? 'id ' + e.id : ''), evHead(m, k, e), ...rows,
      ...notes.map(t => h('div', { class: 'wb-hint mp-warn' }, txt(t))),
      h('div', { class: 'mp-adds' }, h('button', { class: 'fr-btn danger', type: 'button', 'data-act': 'delete', disabled: !canDel, onclick: () => deleteEv() }, T('Delete'))));
  }
  // what an item ball or hidden item gives: the item (a menu of every item, with its icon) and how many; then whether
  // its flag or script is its own. A ball's numbers are in the item scripts' file; a hidden item's in the game code
  // (Platinum; HeartGold and SoulSilver keep that packed, so there it is read only, like the map headers)
  // which trainer a trainer person battles (script 3000 + id - 1, 5000 + id - 1 for a double battle's second), as 0.7's
  // Trainer row; the game remembers a beaten trainer by its number, so the same trainer on two maps is beaten on both
  // A trainer the game can show on a map has the texts its battle reads (pokeplatinum / pokeheartgold trainer_data.c):
  // 0, 1, 2 (before, during, after) for one trainer; 3 to 6 and 7 to 10 for a double battle, which is two people: script
  // 3000 + id - 1 and its partner 5000 + id - 1 on the same map (without the partner the game crashes when it spots
  // the player). Every trainer the game itself stands on a map passes; the others are rematches, story battles, unused.
  const isDouble = (m, t) => { try { return !!m.g.trainer(t).double; } catch (x) { return false; } };
  function trainerOK(m, t) {
    if (typeof DSTrainers === 'undefined' || !DSTrainers.lines) return DSMapItems.users(m).trainers.has(t);
    try { const ks = new Set(DSTrainers.lines(m.g, t).map(x => x.kind)); return (isDouble(m, t) ? [3, 4, 5, 6, 7, 8, 9, 10] : [0, 1, 2]).every(k => ks.has(k)); } catch (x) { return false; }
  }
  // the menu of trainers: only those that can stand on a map; dbl true / false keeps to double / single battles. Those
  // on no map yet are marked: mostly trainers the game never uses (no other person shares their number)
  const trainerIds = (m, cur, dbl) => { const out = []; for (let t = 1; t < (m.g.trainerCount || 0); t++) if (t === cur || (trainerOK(m, t) && (dbl == null || isDouble(m, t) === dbl))) out.push(t); return out; };
  function trainerItems(m, cur, go, dbl) {
    const out = [], on = DSMapItems.users(m).trainers;
    for (const t of trainerIds(m, cur, dbl)) {
      const nm = trName(m, t) || '#' + t;
      out.push({ label: nm + (isDouble(m, t) ? ' · ' + T('double battle') : '') + (on.has(t) ? '' : ' · ' + T('on no map')), game: true, end: '#' + t, find: nm + ' ' + t, on: t === cur, go: () => go(t) });
    }
    return out;
  }
  // the people on this map who battle as trainer id (a double battle's two)
  const pairOf = (E, id) => E.obj.map((o, j) => [o, j]).filter(([o]) => DSMapItems.trainerOf(o) === id).map(([, j]) => j);
  function trainerRows(m, hd, i, e) {
    const id = trainerOf(m, e), dbl = isDouble(m, id), E = m.events(hd.events), mine = dbl ? pairOf(E, id) : [i];
    const pick = t => {
      if (t === id) return;
      const N = clone(E); for (const j of mine) N.obj[j].script = (N.obj[j].script >= 5000 ? 5000 : 3000) + t - 1;
      DS.step(label(m, S.sel) + ': ' + T('Person') + ' ' + (i + 1) + ': ' + ltr(trName(m, id) + ' → ' + trName(m, t)), () => m.setEvents(hd.events, N));
      benchUpdate();
    };
    const btn = h('button', { class: 'mp-pickbtn', 'data-k': 'ev-trainer', onclick: () => Board.menu(btn, trainerItems(m, id, pick, dbl), { find: true }) },
      h('bdi', { dir: 'auto' }, txt(trName(m, id) || '#' + id)), h('small', {}, txt('#' + id)));
    const others = (DSMapItems.users(m).trainers.get(id) || []).filter(x => !(x.file === hd.events && mine.includes(x.i)));
    const maps = [...new Set(others.flatMap(x => m.eventUsers(x.file)))].map(x => label(m, x)).join(', '), who = trName(m, id);
    const hint = (cls, msg) => h('div', { class: 'wb-hint' + (cls ? ' ' + cls : '') }, cls ? ico(IC.warn) : '', cls ? txt(' ') : '', msg);
    return [row('Trainer', btn),
      dbl ? (mine.length === 2 ? hint('', Tf('A double battle: people {a} and {b} on this map battle together, and change together.', { a: mine[0] + 1, b: mine[1] + 1 }))
        : hint('warn', T('A double battle needs its two people on this map (scripts 3000 + and 5000 + the number): with one alone the game crashes when it spots the player.'))) : null,
      others.length ? hint('', Tf('{who} also stands on {maps}: the game remembers a beaten trainer by number, so beating one counts for both.', { who, maps }))
        : null].filter(Boolean);
  }
  // a Pokémon that stands there (made by Drag onto the map): which one and its level, written in its script; another
  // Pokémon also gets its picture
  function monRows(m, hd, i, e, mo) {
    const what = T('A Pokémon') + ' ' + (i + 1);
    const put = (v, words) => {
      DS.step(label(m, S.sel) + ': ' + what + ': ' + words, () => {
        DSMapMons.setMon(m, S.sel, e, v);
        if (v.species != null) { const E = clone(m.events(hd.events)); E.obj[i].gfx = DSMapMons.gfxOf(m, v.species); m.setEvents(hd.events, E); }
      });
      benchUpdate();
    };
    const btn = h('button', { class: 'mp-pickbtn', 'data-k': 'ev-mon', onclick: () => Board.menu(btn, DSMapMons.standing(m).map(s => ({ label: monName(m, s.species), game: true,
      end: '#' + s.species, find: monName(m, s.species) + ' ' + s.species, on: s.species === mo.species, go: () => put({ species: s.species }, monName(m, s.species)) })), { find: true }) },
      h('bdi', { dir: 'auto' }, txt(monName(m, mo.species))), h('small', {}, txt('#' + mo.species)));
    return [row('Pokémon', btn), row('Level', DS.num(mo.level, 1, 100, v => put({ level: v }, Tf('level {n}', { n: v })), 'ev-mon-level')),
      h('p', { class: 'wb-hint' }, txt(T('Talking to it: its cry, then a wild battle. Beaten, caught or fled from, it is gone for good (its own flag); if the player loses, it is back.')))];
  }
  function itemRows(m, hd, k, i, e, it) {
    const MI = DSMapItems, ball = k === 'obj', ro = !ball && !MI.hiddenWritable(m);
    const what = (ball ? T('Item ball') : T('Hidden item')) + ' ' + (i + 1);
    const put = (v, words) => { DS.step(label(m, S.sel) + ': ' + what + ': ' + words, () => ball ? MI.setBall(m, e, v) : MI.setHidden(m, e, v)); benchUpdate(); };
    const ids = typeof DSItems !== 'undefined' && DSItems.ids ? DSItems.ids(m.g) : m.g.itemNames.map((n, j) => j).filter(j => j > 0 && m.g.itemNames[j] && !/^\?+$/.test(m.g.itemNames[j].trim()));
    const btn = h('button', { class: 'mp-pickbtn', 'data-k': 'ev-item', disabled: ro, onclick: () => Board.menu(btn, ids.filter(j => j > 0).map(j => ({ label: m.g.itemNames[j] || '#' + j, game: true,
      pic: itIcon(m, j) || '', end: '#' + j, find: (m.g.itemNames[j] || '') + ' ' + j, on: j === it.item,
      go: () => j !== it.item && put({ item: j }, ltr(itName(m, it.item) + ' → ' + itName(m, j))) })), { find: true }) },
      itIcon(m, it.item) || '', h('bdi', { dir: 'auto' }, txt(itName(m, it.item))), h('small', {}, txt('#' + it.item)));
    const qty = DS.num(it.qty, 1, 99, v => put({ qty: v }, Tf('how many: {a} → {b}', { a: it.qty, b: v })), 'ev-qty');
    if (ro) qty.disabled = true;
    const out = [row('Item', btn), row('How many', qty)];
    const u = MI.users(m), mapsOf = list => [...new Set(list.flatMap(x => m.eventUsers(x.file)))].map(x => label(m, x)).join(', ');
    const others = ((ball ? u.balls : u.hidden).get(e.script) || []).filter(x => !(x.file === hd.events && x.i === i));
    if (ball) {
      const mates = (u.flags.get(e.flag) || []).filter(x => !(x.file === hd.events && x.i === i));
      out.push(!e.flag ? h('div', { class: 'wb-hint warn' }, ico(IC.warn), txt(' '), T('It has no picked-up flag: it comes back every time the map is entered.'))
        : mates.length ? h('div', { class: 'wb-hint warn' }, ico(IC.warn), txt(' '), Tf('Remembers it was picked up with flag {f}, which {n} other people use too ({maps}): picking one up hides the others.', { f: e.flag, n: mates.length, maps: mapsOf(mates) }))
        : h('div', { class: 'wb-hint' }, Tf('Remembers it was picked up with flag {f} (only this ball uses it).', { f: e.flag })));
      // a flag of its own (from the flags the game leaves unused), or a script of its own (one more at the end of the
      // item scripts' file, giving what it gives now), each one History step
      const own = (words, fn) => { DS.step(label(m, S.sel) + ': ' + what + ': ' + words, fn); benchUpdate(); };
      if (!e.flag || mates.length) out.push(h('button', { class: 'fr-btn', type: 'button', 'data-act': 'own-flag', onclick: () => {
        const f = MI.freeFlags(m)[0]; if (f == null) return no('No free flag is left for a new item ball.');
        own(Tf('flag {a} → {b}', { a: e.flag, b: f }), () => { const E = clone(m.events(hd.events)); E.obj[i].flag = f; m.setEvents(hd.events, E); });
      } }, T('Give it its own flag')));
      if (others.length) out.push(h('button', { class: 'fr-btn', type: 'button', 'data-act': 'own-script', onclick: () =>
        own(T('a script of its own'), () => { const n = MI.addBallScript(m, it.item, it.qty), E = clone(m.events(hd.events)); E.obj[i].script = MI.BALL + n; m.setEvents(hd.events, E); })
      }, T('Give it its own script')));
    } else out.push(h('div', { class: 'wb-hint' }, Tf('Number {n} of the game\'s hidden items: the game remembers it was found by that number.', { n: it.n })));
    if (others.length) out.push(h('div', { class: 'wb-hint warn' }, ico(IC.warn), txt(' '), Tf('{maps} give the same, from the same script: a change here is a change there.', { maps: mapsOf(others) })));
    if (ro) out.push(h('div', { class: 'wb-hint warn' }, ico(IC.warn), txt(' '), T('HeartGold and SoulSilver keep their game code packed, and the hidden items are in it: here they can only be read.')));
    return out;
  }
  function headerCard(m) {
    const i = S.sel, hd = m.header(i), ro = !m.writable;
    const set = (f, what) => v => { DS.step(label(m, i) + ': ' + T(what), () => m.setHeader(i, f, v)); benchUpdate(); };
    const lock = el => { if (ro) el.disabled = true; return el; };
    const places = m.places(), W8 = DSMaps.WEATHER[m.kind];
    const rows = [
      row('Place name', lock(sel(places.map((n, k) => [k, n || '#' + k]), hd.loc, set('loc', 'place name'), 'hd-loc'))),
      row('Music by day', lock(DS.num(hd.musicDay, 0, 65535, set('musicDay', 'music by day'), 'hd-md'))),
      row('Music by night', lock(DS.num(hd.musicNight, 0, 65535, set('musicNight', 'music by night'), 'hd-mn'))),
      row('Weather', lock(sel(Object.entries(W8).map(([v, n]) => [+v, T(n)]), hd.weather, set('weather', 'weather'), 'hd-w'))),
      row('Wild Pokémon', lock(DS.num(hd.wild, -1, DS.g.encCount - 1, set('wild', 'wild area'), 'hd-wild')),
        hd.wild >= 0 ? h('button', { class: 'mp-link', title: T('Open this area in Wild Pokémon'), onclick: () => DS.open('wild', hd.wild) }, ico(IC.go)) : null),
      row('Kind of map', lock(sel(DSMaps.MAPTYPE[m.kind].map((n, k) => [k, T(n)]), hd.mapType, set('mapType', 'kind of map'), 'hd-type'))),
    ];
    if (m.kind === 'pt') {
      const flag = (bit, name) => h('label', { class: 'ds-sw' }, lock(h('input', { type: 'checkbox', checked: !!(hd.flags & bit), onchange: ev => set('flags', name)(ev.target.checked ? hd.flags | bit : hd.flags & ~bit) })), T(name));
      rows.push(row('Camera', lock(sel(DSMaps.CAMERA.map((n, k) => [k, T(n)]), hd.camera, set('camera', 'camera'), 'hd-cam'))),
        row('Battle background', lock(DS.num(hd.battleBG, 0, 31, v => set('flags', 'battle background')((hd.flags & ~(0x1F << 7)) | (v << 7)), 'hd-bbg'))),
        h('div', { class: 'mp-flags' }, flag(1 << 12, 'Bike'), flag(1 << 13, 'Running'), flag(1 << 14, 'Escape Rope'), flag(1 << 15, 'Fly')));
    }
    const kv = (a, b) => h('div', { class: 'mp-kv' }, h('span', {}, T(a)), h('b', {}, txt(b)));
    return Workbench.card('Map header', txt(hd.id + ' · #' + i),
      ro ? h('div', { class: 'wb-hint warn' }, ico(IC.warn), txt(' '), T('HeartGold and SoulSilver keep their game code packed, and the map headers are in it: here they can only be read. Collision, ground types, people and doors are written.')) : null,
      ...rows,
      h('div', { class: 'mp-cap' }, T('Where its parts are')),
      kv('Matrix', '#' + hd.matrix + (W.A.mx ? ' · ' + W.A.mx.w + ' × ' + W.A.mx.h : '')), kv('Events file', '#' + hd.events), kv('Scripts', '#' + hd.script),
      kv('Level scripts', '#' + hd.levelScript), kv('Text', '#' + hd.text), kv('Area (buildings, light)', '#' + hd.area));
  }
  function mapCard(m) {
    const i = S.sel, hd = m.header(i), A = W.A, users = m.landUsers(), warns = [];
    if (!A.empty) {
      const lands = [...new Set([...A.own].map(c => A.mx.land[c]))];
      for (const l of lands) {
        const others = [...(users.get(l) || [])].filter(x => x !== i);
        if (others.length) warns.push(h('div', { class: 'wb-hint warn' }, ico(IC.warn), txt(' '), Tf('Chunk {n} is also part of {maps}: what you paint shows there too.', { n: l, maps: others.slice(0, 3).map(x => label(m, x)).join(', ') + (others.length > 3 ? ' ' + Tf('and {n} more', { n: others.length - 3 }) : '') })));
      }
    }
    const doors = hd.events < m.eventCount ? [...new Set(m.events(hd.events).warp.map(w => w.header))].filter(x => m.header(x)) : [];
    return Workbench.card('This map', txt(hd.id + ' · #' + i),
      h('div', { class: 'mp-name' }, h('bdi', { dir: 'auto' }, txt(m.placeName(i)))),
      ...warns,
      doors.length ? h('div', { class: 'mp-cap' }, T('Its doors lead to')) : null,
      doors.length ? h('div', { class: 'mp-inside' }, ...doors.map(x => h('button', { class: 'mp-chip', title: label(m, x), onclick: () => openBench(x) }, ico(IC.door), h('bdi', { dir: 'auto' }, txt(m.placeName(x) === m.placeName(i) ? m.header(x).id : m.placeName(x)))))) : null,
      hd.matrix === 0 && m.cells(i).length ? h('button', { class: 'fr-btn mp-go', onclick: () => { S.center = i; S.level = 'region'; Workbench.close(); } }, T('Show it on the region')) : null);
  }

  // ========== the map (the ladder's Map, as 0.7): the map as the game draws it with its people on it, its cards round
  // it (Map on the start side; People & doors and Wild Pokémon on the end side), the maps its doors lead to under it with
  // a line from each door. A click on a person, door, sign or trigger opens it in the editor ==========
  const PICS = new Map();                                     // pictures drawn or being drawn: 'map:k' -> job (the last 24)
  const BRUSH = '<path d="M3 13h2.5l7-7L10 3.5l-7 7z"/><path d="m8.8 4.7 2.5 2.5"/>';
  const GLY = { warp: IC.door, bg: '<path d="M3 3.5h10v6H3zM8 9.5V14"/>', trig: '<path d="M9 1.5 4 9h4l-1 5.5L12 7H8z"/>', obj: IC.person };
  // the tiles of its matrix a map shows: its chunks (none of its own: where its people are); a room the part with walls
  // or things in it and a tile round it
  function cropOf(m, i) {
    const A = area(m, i); if (A.empty) return null;
    let tx0 = A.fit.x0 * 32, tz0 = A.fit.y0 * 32, tx1 = (A.fit.x1 + 1) * 32, tz1 = (A.fit.y1 + 1) * 32;
    const cells = A.own.size ? [...A.own] : [];
    if (!cells.length) for (let cy = A.fit.y0; cy <= A.fit.y1; cy++) for (let cx = A.fit.x0; cx <= A.fit.x1; cx++) if (A.mx.land[cy * A.mx.w + cx] !== 0xFFFF) cells.push(cy * A.mx.w + cx);
    if (cells.length === 1 && A.mi !== 0) {
      const l = A.mx.land[cells[0]], p = l < m.landCount ? m.perm(l) : null; let a = 99, b = 99, c = -1, e = -1;
      if (p) for (let t = 0; t < 1024; t++) if (p[t * 2 + 1] & 0x80 || p[t * 2]) { const x = t & 31, z = t >> 5; a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); e = Math.max(e, z); }
      if (c >= 0) { const ox = tx0, oz = tz0; tx0 = ox + Math.max(0, a - 1); tz0 = oz + Math.max(0, b - 1); tx1 = ox + Math.min(32, c + 2); tz1 = oz + Math.min(32, e + 2); }
    }
    return { A, cells: cells.sort((x, y) => x - y), tx0, tz0, tx1, tz1, w: tx1 - tx0, h: tz1 - tz0 };
  }
  // the picture of map i as the game draws it, 16 pixels a tile, drawn a chunk at a time (north to south); slanted, a
  // strip on top for what stands up on the north edge. job.ons are told after each chunk
  function picture(m, i) {
    const key = i + ':' + S.k + ':' + m.img.code;
    if (PICS.has(key)) { const J = PICS.get(key); PICS.delete(key); PICS.set(key, J); return J; }
    const C = cropOf(m, i); if (!C) return null;
    const top = S.k > 0 ? 40 : 0, cv = h('canvas', { width: C.w * 16, height: C.h * 16 + top }), ctx = cv.getContext('2d'), tmp = h('canvas');
    const RR = DSMapRender.of(m), A = C.A, k = S.k;
    const queue = C.cells.filter(c => { const x = (c % A.mx.w) * 32, z = ((c / A.mx.w) | 0) * 32; return A.mx.land[c] < m.landCount && x < C.tx1 && x + 32 > C.tx0 && z < C.tz1 && z + 32 > C.tz0; });
    const J = { key, cv, C, top, total: queue.length, done: 0, ons: new Set(), stop: false };
    PICS.set(key, J);
    while (PICS.size > 24) { const [k0, j0] = PICS.entries().next().value; j0.stop = true; PICS.delete(k0); }
    const pump = () => {
      if (J.stop || !queue.length) return;
      const c = queue.shift();
      try {
        const r = RR.render(A.mx.land[c], RR.areaFor(A.mi, c, A.mx.headers ? A.mx.headers[c] : i), { k, ppu: 1 });
        tmp.width = r.w; tmp.height = r.h; tmp.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.px.buffer), r.w, r.h), 0, 0);
        const x = ((c % A.mx.w) * 32 - C.tx0) * 16, y = (((c / A.mx.w) | 0) * 32 - C.tz0) * 16 + top;
        ctx.clearRect(x, y, 512, 512); ctx.drawImage(tmp, x - r.ox, y - r.oy);
      } catch (e) { console.warn('A chunk of the map was not drawn', e); }
      J.done++; J.ons.forEach(f => f());
      if (queue.length) setTimeout(pump, 0);
    };
    setTimeout(pump, 0);
    return J;
  }
  // where an event stands on a picture: x, y of its tile's top left (slanted: lifted by the ground's height there)
  function picAt(m, J, gx, gz) {
    const C = J.C, A = C.A; let lift = 0;
    if (S.k > 0) {
      const cx = gx >> 5, cz = gz >> 5;
      if (cx >= 0 && cz >= 0 && cx < A.mx.w && cz < A.mx.h) { const l = A.mx.land[cz * A.mx.w + cx]; if (l !== 0xFFFF && l < m.landCount) { const y = DSMapRender.of(m).ground(l)[(gz & 31) * 32 + (gx & 31)]; if (y === y) lift = S.k * y; } }
    }
    return [(gx - C.tx0) * 16, (gz - C.tz0) * 16 + J.top - lift];
  }
  // the people (as their sprites, north to south), the signs and the triggers on the picture; doors are buttons over it
  function paintEvents(m, i, J, ctx) {
    const hd = m.header(i); if (hd.events >= m.eventCount) return;
    const E = m.events(hd.events);
    ctx.lineWidth = 1.5;
    for (const e of E.trig) { const [x, y] = picAt(m, J, e.x, e.z); ctx.setLineDash([4, 3]); ctx.strokeStyle = EVC.trig; ctx.strokeRect(x + .75, y + .75, Math.max(1, e.w) * 16 - 1.5, Math.max(1, e.l) * 16 - 1.5); ctx.setLineDash([]); }
    for (const e of E.bg) { const [x, y] = picAt(m, J, e.x, e.z); ctx.fillStyle = EVC.bg; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.moveTo(x + 8, y + 2); ctx.lineTo(x + 14, y + 8); ctx.lineTo(x + 8, y + 14); ctx.lineTo(x + 2, y + 8); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    for (const e of E.obj.slice().sort((a, b) => a.z - b.z)) {
      const [x, y] = picAt(m, J, e.x, e.z), sp = owSprite(m, e.gfx, e.dir);
      if (sp) ctx.drawImage(sp, Math.round(x + 8 - sp.width / 2), Math.round(y + 16 - sp.height));
      else { ctx.fillStyle = EVC.obj; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.arc(x + 8, y + 8, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    }
  }
  // what is under a point of the picture, by where each is drawn (lifted by the ground's height): a person by its
  // sprite or tile (the one in front first), a door or sign by its tile, a trigger by its rectangle
  function eventAtPx(m, i, J, px, py) {
    const hd = m.header(i); if (hd.events >= m.eventCount) return null;
    const E = m.events(hd.events), inR = (x, y, w, hh) => px >= x && py >= y && px < x + w && py < y + hh;
    const objs = E.obj.map((e, n) => [e, n]).sort((a, b) => b[0].z - a[0].z);
    for (const [e, n] of objs) {
      const [x, y] = picAt(m, J, e.x, e.z), sp = owSprite(m, e.gfx, e.dir);
      if (inR(x, y, 16, 16) || (sp && inR(x + 8 - sp.width / 2, y + 16 - sp.height, sp.width, sp.height))) return { k: 'obj', i: n };
    }
    for (const k of ['warp', 'bg']) { const n = E[k].findIndex(e => { const [x, y] = picAt(m, J, e.x, e.z); return inR(x, y, 16, 16); }); if (n >= 0) return { k, i: n }; }
    const t = E.trig.findIndex(e => { const [x, y] = picAt(m, J, e.x, e.z); return inR(x, y, Math.max(1, e.w) * 16, Math.max(1, e.l) * 16); });
    return t >= 0 ? { k: 'trig', i: t } : null;
  }
  const toBench = (i, tool, ev) => { S.tool = tool; if (ev !== undefined) S.ev = ev; openBench(i); };
  const goMap = i => { S.level = 'map'; S.sel = i; DS.sel.maps = i; DS.show('maps'); };
  // the node: the map itself, its name on top with Paint and build
  function mapNode(m, i, J) {
    const hd = m.header(i), C = J.C, sc = clamp(Math.min(720 / J.cv.width, 560 / J.cv.height), .2, 2);
    const cv = h('canvas', { class: 'bd-mpic', width: J.cv.width, height: J.cv.height });
    cv.style.width = Math.round(J.cv.width * sc) + 'px'; cv.style.height = Math.round(J.cv.height * sc) + 'px';
    const prog = h('small', { class: 'bd-mtip' });
    const paint = () => {
      if (!cv.isConnected && J.done > 0 && cv._drawn) { J.ons.delete(paint); return; }
      const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height); c.drawImage(J.cv, 0, 0); paintEvents(m, i, J, c); cv._drawn = true;
      prog.textContent = J.done < J.total ? Tf('drawing {n} of {t}', { n: J.done, t: J.total }) : '';
    };
    J.ons.add(paint); paint();
    let down = null;
    const at = e => { const b = cv.getBoundingClientRect(); return eventAtPx(m, i, J, (e.clientX - b.left) / b.width * cv.width, (e.clientY - b.top) / b.height * cv.height); };
    cv.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    cv.addEventListener('click', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return; const ev = at(e); if (ev) toBench(i, 'events', ev); });
    cv.addEventListener('mousemove', e => { const ev = at(e); cv.classList.toggle('on-ev', !!ev); cv.title = ev ? T(EVN[ev.k][0]) + ': ' + evName(m, ev.k, m.events(hd.events)[ev.k][ev.i]) : ''; });
    const more = h('button', { class: 'bd-btn sq', type: 'button', title: T('More') }, '⋯');
    more.onclick = () => Board.menu(more, [
      hd.matrix === 0 && m.cells(i).length ? { label: T('Show it on the region'), go: () => { S.level = 'region'; S.center = i; DS.show('maps'); } } : null,
      { label: T('Collision'), sub: T('where the player can walk'), go: () => toBench(i, 'coll') },
      { label: T('Ground types'), sub: T('grass, water, doors…'), go: () => toBench(i, 'beh') },
      { label: T('Map header'), sub: T('what the game knows of this map'), go: () => toBench(i, 'header') }].filter(Boolean));
    const node = h('div', { class: 'bd-mnode mp-mnode', 'data-map': i },
      h('div', { class: 'bd-mhead' },
        h('bdi', { dir: 'auto', class: 'bd-mname g' }, txt(m.placeName(i))), h('small', {}, txt(ltr(C.w + ' × ' + C.h) + ' · ' + hd.id + ' · #' + i)),
        h('span', { class: 'sp' }), prog,
        h('button', { class: 'bd-btn', type: 'button', 'data-act': 'paint', onclick: () => toBench(i, S.tool === 'header' ? 'coll' : S.tool) }, ico(BRUSH), T('Paint and place')), more),
      h('div', { class: 'bd-mbox' }, cv));
    node._pic = cv; node._sc = sc;
    return node;
  }
  // Map: the name it shows, the maps joined to it, music, weather, wild area; the header itself is edited in the editor
  // where map i meets its neighbours on the region (matrix 0): neighbour -> { dirs, edges: [[x0, z0, x1, z1] in tiles] };
  // the filler between places (map 0) and cells with nothing are no neighbour
  function seamsOf(m, i) {
    const hd = m.header(i), out = new Map(); if (!hd || hd.matrix !== 0) return out;
    const mx = m.matrix(0); if (!mx.headers) return out;
    const D = [[0, -1, 'north'], [0, 1, 'south'], [-1, 0, 'west'], [1, 0, 'east']];
    for (const c of m.cells(i)) {
      const cx = c % mx.w, cz = (c / mx.w) | 0;
      for (const [dx, dz, nm] of D) {
        const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= mx.w || z >= mx.h) continue;
        const o = mx.headers[z * mx.w + x]; if (mx.land[z * mx.w + x] === 0xFFFF || o === i || !o || !m.header(o)) continue;
        let s = out.get(o); if (!s) out.set(o, s = { dirs: new Set(), edges: [] });
        s.dirs.add(nm);
        const X = cx * 32, Z = cz * 32;
        s.edges.push(nm === 'north' ? [X, Z, X + 32, Z] : nm === 'south' ? [X, Z + 32, X + 32, Z + 32] : nm === 'west' ? [X, Z, X, Z + 32] : [X + 32, Z, X + 32, Z + 32]);
      }
    }
    return out;
  }
  // map i takes cell t.c of the region from its neighbour (or from the land between places): one step in History
  function takeCell(m, i, t) {
    if (t.why) return no(t.why);
    const from = t.from && m.header(t.from) ? m.placeName(t.from) : T('the land between places');
    if (DS.step(label(m, i) + ': ' + Tf('takes a cell from {map}', { map: from }), () => DSMapCells.take(m, i, t.c))) DS.show('maps');
    return true;
  }
  function joinsOf(m, i) {
    const hd = m.header(i); if (hd.matrix !== 0) return [];
    const mx = m.matrix(0), out = new Map(), D = [[0, -1, 'north'], [0, 1, 'south'], [-1, 0, 'west'], [1, 0, 'east']];
    for (const c of m.cells(i)) {
      const cx = c % mx.w, cz = (c / mx.w) | 0;
      for (const [dx, dz, nm] of D) {
        const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= mx.w || z >= mx.h) continue;
        const o = mx.headers[z * mx.w + x]; if (mx.land[z * mx.w + x] === 0xFFFF || o === i || !o || !m.header(o) || out.has(o)) continue;   // 0: the filler between places
        out.set(o, nm);
      }
    }
    return [...out].map(([o, dir]) => ({ i: o, dir }));
  }
  function boardMapCard(m, i) {
    const hd = m.header(i), joins = joinsOf(m, i), kv = (a, ...b) => h('div', { class: 'bd-kv' }, h('span', {}, T(a)), ...b);
    const inside = hd.matrix === 0 ? [] : m.headers().filter(h0 => h0.loc === hd.loc && h0.matrix === 0 && m.cells(h0.i).length);
    return Board.card('Map', txt(hd.id + ' · #' + i),
      kv('Name', h('bdi', { dir: 'auto', class: 'g' }, txt(m.placeName(i)))),
      joins.length ? h('div', { class: 'bd-kv bd-kv-wrap' }, h('span', {}, T('Joined to')), h('span', { class: 'bd-joins' }, ...joins.slice(0, 6).map(j => h('button', { class: 'bd-join', type: 'button', onclick: () => goMap(j.i) },
        h('small', {}, T(j.dir)), h('bdi', { dir: 'auto', class: 'g' }, txt(m.placeName(j.i))))))) : null,
      inside.length ? kv('In', h('button', { class: 'bd-join', type: 'button', onclick: () => goMap(inside[0].i) }, h('bdi', { dir: 'auto', class: 'g' }, txt(m.placeName(inside[0].i))))) : null,
      kv('Music', txt(hd.musicDay === hd.musicNight ? '#' + hd.musicDay : Tf('#{a} by day, #{b} at night', { a: hd.musicDay, b: hd.musicNight }))),
      kv('Weather', txt(DSMaps.weatherName(m.kind, hd.weather))),
      kv('Wild Pokémon', hd.wild < 0 || hd.wild >= DS.g.encCount ? h('small', {}, T('none here')) : h('button', { class: 'bd-link', type: 'button', onclick: () => DS.open('wild', hd.wild) }, txt(T('area') + ' #' + hd.wild), ico(IC.go))),
      h('div', { class: 'bd-foot' }, h('small', { class: 'bd-cap' }, m.writable ? T('Name, music, weather and more: in Map header.') : T('HeartGold and SoulSilver: map headers can only be read.')),
        h('button', { class: 'bd-link', type: 'button', onclick: () => toBench(i, 'header') }, T('Map header'), ico(IC.go))));
  }
  // the trainer a person is (as js/ds/trainers.js reads it): script 3000 + id - 1, or 5000 + id - 1 for the second
  // person of a double battle; 0 for anyone else
  const trainerOf = (m, e) => {
    const s = e.script, id = s >= 3000 && s < 5000 ? s - 2999 : s >= 5000 && s < 7000 ? s - 4999 : 0;
    return id > 0 && id < (m.g.trainerCount || 0) ? id : 0;
  };
  // the chosen person's trainer as ds-trainers' small card (DSTrBoard.mini: class picture, name, the line before the
  // battle, the team in short, Open the trainer), as 0.7 shows it under the person
  function trainerCard(m) {
    if (!S.ev || S.ev.k !== 'obj' || typeof DSTrBoard === 'undefined' || !DSTrBoard.mini) return null;
    const e = (m.events(m.header(S.sel).events).obj || [])[S.ev.i], id = e && trainerOf(m, e); if (!id) return null;
    let c = null; try { c = DSTrBoard.mini(id); } catch (x) { console.error(x); }
    return c;
  }
  // People & doors: what is on the map by kind, the first of them; a click opens one in the editor
  const evKind = (m, k, e) => {
    if (k !== 'obj') return k === 'warp' ? 'door' : k === 'bg' ? (e.type === 2 ? 'hidden' : 'sign') : 'trigger';
    const nm = (DSMapSprites[m.kind][e.gfx] || '').toLowerCase();
    return ballOf(m, e) || /item ball|poke ?ball|monstarball/.test(nm) ? 'item' : /sign|board|post|mailbox/.test(nm) ? 'sign' : e.trainer || trainerOf(m, e) ? 'trainer' : 'person';
  };
  const KINDS = [['person', 'People'], ['trainer', 'Trainers'], ['item', 'Items'], ['sign', 'Signs'], ['hidden', 'Hidden items'], ['door', 'Doors'], ['trigger', 'Triggers']];
  const KIND1 = { person: 'Person', trainer: 'Trainer', item: 'Item ball', sign: 'Sign', hidden: 'Hidden item', door: 'Door', trigger: 'Trigger' };
  // how many of each kind a map has (the region's This map card, as 0.7 counts trainers and item balls apart):
  // [kind, its event type for the colour, n], only the kinds it has; nobody at all reads as 0 people
  function kindCounts(m, E) {
    const n = new Map();
    for (const k of ORDER) for (const e of E[k]) { const kd = evKind(m, k, e), c = n.get(kd); if (c) c[1]++; else n.set(kd, [k, 1]); }
    const out = KINDS.filter(([kd]) => n.has(kd)).map(([kd]) => [kd, n.get(kd)[0], n.get(kd)[1]]);
    return out.length ? out : [['person', 'obj', 0]];
  }
  // the top of the chosen event's card (as 0.7): its picture, what kind it is, its name and what it says
  function evHead(m, k, e) {
    const kind = evKind(m, k, e), it = k === 'obj' ? ballOf(m, e) : k === 'bg' ? hiddenOf(m, e) : null;
    const pic = k === 'obj' ? owThumb(m, e.gfx, e.dir, 'head') : it ? itIcon(m, it.item) : null;
    const tr = k === 'obj' && !it ? trainerOf(m, e) : 0, tn = tr ? trName(m, tr) : '';
    const name = it ? itName(m, it.item, it.qty) : tn ? tn : k === 'obj' ? (DSMapSprites[m.kind][e.gfx] || 'Sprite ' + e.gfx)
      : k === 'warp' ? '→ ' + (m.header(e.header) ? label(m, e.header) : '#' + e.header)
      : k === 'bg' ? T(DSMaps.BGTYPE[e.type] || 'Sign') + ' · ' + Tf('script {n}', { n: e.script }) : Tf('{w} × {l} tiles · script {n}', { w: e.w, l: e.l, n: e.script });
    let say = ''; if (!it && (k === 'obj' || k === 'bg')) { try { say = (m.says(S.sel, e.script) || '').replace(/\\[rnf]|[\r\n\f]+/g, ' ').replace(/\s+/g, ' ').trim(); } catch (x) { say = ''; } }
    return h('div', { class: 'mp-evhead' },
      h('div', { class: 'mp-evpic' }, pic || ico(k === 'warp' ? IC.door : k === 'obj' ? IC.person : IC.go)),
      h('div', { class: 'mp-evtx' }, h('small', { class: 'mp-evk' }, T(KIND1[kind] || 'Person')), h('bdi', { class: 'mp-evn', dir: 'auto' }, txt(name)),
        say ? h('div', { class: 'mp-evq', title: say }, h('bdi', { dir: 'auto' }, txt('“' + say + '”'))) : ''));
  }
  function boardPeopleCard(m, i) {
    const hd = m.header(i);
    if (hd.events >= m.eventCount) return Board.card('People & doors', '', h('div', { class: 'bd-empty' }, T('This map has no events file.')));
    const E = m.events(hd.events), all = [];
    for (const k of ORDER) E[k].forEach((e, n) => all.push({ k, n, e, kind: evKind(m, k, e) }));
    const count = t => all.filter(x => x.kind === t).length;
    if (S.kindSel && !count(S.kindSel)) S.kindSel = null;
    const list = all.filter(x => !S.kindSel || x.kind === S.kindSel), show = list.slice(0, 7), rest = list.length - show.length;
    const pills = h('div', { class: 'bd-pdk' }, ...KINDS.filter(([t]) => count(t)).map(([t, l]) => h('button', { class: 'bd-pdp' + (S.kindSel === t ? ' on' : ''), type: 'button',
      onclick: () => { S.kindSel = S.kindSel === t ? null : t; DS.show('maps'); } }, T(l), h('b', {}, txt(count(t))))));
    const icon = x => (x.k === 'obj' && owThumb(m, x.e.gfx, 1)) || ico(GLY[x.k]);
    const row = x => h('button', { class: 'bd-pd', type: 'button', onclick: () => toBench(i, 'events', { k: x.k, i: x.n }) },
      h('span', { class: 'bx' }, icon(x)), h('bdi', { dir: 'auto', class: 't' }, txt(evName(m, x.k, x.e))), h('small', {}, txt(ltr(x.e.x + ', ' + x.e.z))));
    return Board.card('People & doors', txt(Tf('{n} on this map', { n: all.length })),
      all.length ? pills : h('div', { class: 'bd-empty' }, T('Nobody and nothing on this map.')),
      h('div', { class: 'bd-pdl' }, ...show.map(row)),
      rest > 0 ? h('button', { class: 'bd-more', type: 'button', onclick: () => toBench(i, 'events') }, txt(Tf('and {n} more', { n: rest })), h('small', {}, T('in the editor'))) : null,
      // as 0.7: a way to add one from here (the editor's People & doors has the buttons)
      h('button', { class: 'bd-add mp-addrow', type: 'button', 'data-act': 'add', onclick: () => toBench(i, 'events', null) }, txt('+ ' + T('Add…')), h('small', {}, T('a person, sign, door or trigger'))));
  }
  // Wild Pokémon: the area's kinds of encounter (the first three), each Pokémon with its share and levels
  function boardWildCard(m, i) {
    const hd = m.header(i), g = DS.g;
    if (hd.wild < 0 || hd.wild >= g.encCount) return Board.card('Wild Pokémon', '', h('div', { class: 'bd-empty' }, T('No wild Pokémon here.')));
    const e = g.encounters(hd.wild), sp = g.species, secs = [];
    const used = e.groups.filter(gr => gr.slots.some(s => s.species && s.species < sp.length));
    for (const gr of used.slice(0, 3)) {
      const by = new Map();
      for (const s of gr.slots) {
        if (!s.species || s.species >= sp.length) continue;
        const lo = s.min || 0, hi = s.max || s.min || 0, o = by.get(s.species) || { pct: 0, lo: 999, hi: 0 };
        o.pct += s.pct || 0; o.lo = Math.min(o.lo, lo || 999); o.hi = Math.max(o.hi, hi); by.set(s.species, o);
      }
      const rows = [...by].sort((a, b) => b[1].pct - a[1].pct).slice(0, 5).map(([s, o]) => {
        const pic = typeof DSGfx !== 'undefined' && DSGfx.monIcon ? DSGfx.monIcon(g, s, 0) : null;
        if (pic) pic.style.width = pic.style.height = '32px';
        return h('div', { class: 'bd-wr' }, h('span', { class: 'bd-wic' }, pic || ''), h('bdi', { dir: 'auto', class: 'g mp-wn' }, txt(sp[s])),
          h('small', { class: 'mp-wp' }, txt(o.pct ? o.pct + '%' : '')), h('small', { class: 'mp-wl' }, txt(o.hi ? T('Lv') + ' ' + (o.lo < o.hi ? o.lo + '–' + o.hi : o.hi) : '')));
      });
      secs.push(h('div', { class: 'bd-ws' }, h('div', { class: 'bd-wh' }, h('b', {}, T(gr.label)), by.size > 5 ? h('small', {}, txt(Tf('and {n} more', { n: by.size - 5 }))) : null), ...rows));
    }
    return Board.card('Wild Pokémon', txt(T('area') + ' #' + hd.wild), ...secs,
      used.length > 3 ? h('div', { class: 'bd-say' }, txt(Tf('and {n} more kinds of encounter', { n: used.length - 3 }))) : null,
      h('div', { class: 'bd-foot' }, h('small', { class: 'bd-cap' }, T('Change them in Wild Pokémon.')), h('button', { class: 'bd-link', type: 'button', onclick: () => DS.open('wild', hd.wild) }, T('Wild Pokémon'), ico(IC.go))));
  }
  // where the doors lead: one card a map (its picture, name, how many doors), a line from each door to it
  function doorsOut(m, i) {
    const hd = m.header(i); if (hd.events >= m.eventCount) return [];
    const by = new Map();
    for (const w of m.events(hd.events).warp) {
      if (w.header === i || !m.header(w.header)) continue;
      if (!by.has(w.header)) by.set(w.header, { i: w.header, doors: [], x: w.x, z: w.z });
      const d = by.get(w.header); d.doors.push(w); if (w.x < d.x || (w.x === d.x && w.z < d.z)) { d.x = w.x; d.z = w.z; }
    }
    return [...by.values()].sort((a, b) => a.x - b.x || a.z - b.z);
  }
  function roomCard(m, t) {
    const J = picture(m, t.i), box = h('span', { class: 'bx' });
    if (J) {
      const s = Math.min(166 / J.cv.width, 86 / J.cv.height), cv = h('canvas', { width: Math.max(1, Math.round(J.cv.width * s)), height: Math.max(1, Math.round(J.cv.height * s)) });
      const paint = () => { if (!cv.isConnected && cv._drawn) { J.ons.delete(paint); return; } const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.clearRect(0, 0, cv.width, cv.height); c.drawImage(J.cv, 0, 0, cv.width, cv.height); cv._drawn = true; };
      J.ons.add(paint); paint(); box.append(cv);
    }
    const sub = [t.doors.length > 1 ? Tf('{n} doors', { n: t.doors.length }) : T('1 door')];
    const hd = m.header(t.i); if (hd.events < m.eventCount) { const n = m.events(hd.events).obj.length; if (n) sub.push(n === 1 ? T('1 person') : Tf('{n} people', { n })); }
    return h('button', { class: 'bd-card bd-room', type: 'button', onclick: () => goMap(t.i) }, box,
      h('span', { class: 'bd-rt' }, h('bdi', { dir: 'auto', class: 'g' }, txt(m.placeName(t.i))), h('small', {}, txt(hd.id))), h('small', {}, txt(sub.join(' · '))));
  }
  function drawMapBoard(root) {
    const m = M(), i = S.sel, hd = m.header(i);
    if (S.mapOf !== i) { S.kindSel = null; S.mapOf = i; }
    DSFrame.context([DataTable.lab('Find a map'), finder(m), h('span', { class: 'cnt' }, Tf('{n} maps', { n: m.count }))]);
    const host = h('div', { class: 'bd-host mp-host mp-mapb' }); root.append(host);
    const keep = S.MB && S.MB.i === i && S.MB.k === S.k ? S.MB.B.state() : null;
    const B = Board.create(host, { pad: Board.pad });
    S.MB = { i, k: S.k, B };
    const J = picture(m, i);
    if (!J) {
      B.put(Board.card('Map', txt(hd.id), h('div', { class: 'bd-empty' }, T('This map has no chunk of its own in its matrix and no people or doors to show. Its header is in Map header.')),
        h('div', { class: 'bd-foot' }, h('button', { class: 'bd-link', type: 'button', onclick: () => toBench(i, 'header') }, T('Map header'), ico(IC.go)))), 0, 0);
    } else {
      const nd = mapNode(m, i, J); B.put(nd, 0, 0);
      const box = { x: 0, y: 0, w: nd.offsetWidth, h: nd.offsetHeight };
      const cMap = boardMapCard(m, i), cPeople = boardPeopleCard(m, i), cWild = boardWildCard(m, i);
      const tall = (els, gap) => els.reduce((a, el) => { B.world.append(el); return a + el.offsetHeight + gap; }, -gap);
      const hs = tall([cMap], 18), he = tall([cPeople, cWild], 18);
      const yS = B.column('start', [cMap], box, 18, Math.min(0, (box.h - hs) / 2));
      const yE = B.column('end', [cPeople, cWild], box, 18, Math.min(0, (box.h - he) / 2));
      B.link(cMap, nd); B.link(cPeople, nd); B.link(cWild, nd);
      // the maps its doors lead to, under it in the order of their doors (west to east), a line from each door
      const outs = doorsOut(m, i), MAX = 6, shown = outs.slice(0, MAX), rest = outs.slice(MAX);
      const cards = shown.map(t => roomCard(m, t));
      let moreCard = null;
      if (rest.length) {
        moreCard = h('button', { class: 'bd-card bd-room more', type: 'button' }, h('b', {}, txt(Tf('and {n} more', { n: rest.length }))), h('small', {}, T('other maps its doors lead to')));
        moreCard.onclick = () => Board.menu(moreCard, rest.map(t => ({ label: m.placeName(t.i), game: true, end: m.header(t.i).id, go: () => goMap(t.i) })));
      }
      const row = [...cards, moreCard].filter(Boolean);
      if (row.length) {
        row.forEach(el => B.world.append(el));
        const wide = row.reduce((a, el) => a + el.offsetWidth + 16, -16) > box.w + 100;
        B.row('below', B.rtl ? row.slice().reverse() : row, wide ? Object.assign({}, box, { h: Math.max(box.h, yS - 18, yE - 18) }) : box, 16);
        const pic = nd._pic, sc = nd._sc, s = Math.max(10, 16 * sc);
        shown.forEach((t, j) => t.doors.forEach(d => {
          const [px, py] = picAt(m, J, d.x, d.z);
          const mk = h('button', { class: 'bd-door', type: 'button', title: Tf('Door to {map}', { map: label(m, t.i) }), onclick: () => goMap(t.i) });
          mk.style.width = mk.style.height = s + 'px';
          B.put(mk, nd.offsetLeft + pic.offsetLeft + px * sc + (16 * sc - s) / 2, nd.offsetTop + pic.offsetTop + py * sc + (16 * sc - s) / 2);
          B.link(mk, cards[j], 'relation');
        }));
      }
    }
    B.view.append(Board.ladder([
      { name: 'Game', go: () => DS.show('home') },
      { name: 'Region', title: T('Every map of the region'), go: () => { S.level = 'region'; if (hd.matrix === 0 && m.cells(i).length) S.center = i; DS.show('maps'); } },
      { name: 'Map', on: true },
      { name: 'Editor', title: T('Paint and place on this map'), go: () => openBench(i) }], B));
    if (keep) B.setState(keep); else B.fit(null);
    B.drawLinks();
  }

  // ---------- the place ----------
  function screen(root) {
    if (S.g !== DS.g) reset();
    if (benchOn()) { benchUpdate(); return; }
    let m;
    try { m = M(); } catch (e) { root.append(h('div', { class: 'panel err' }, T(e.message))); return; }
    if (DS.sel.maps != null && S.sel == null) S.sel = DS.sel.maps;
    if (S.level === 'map' && S.sel != null && m.header(S.sel)) drawMapBoard(root);
    else { S.level = 'region'; drawRegion(root); }
  }
  // another screen opens a map on one of its events (ds-items' shops board: the mart clerk), as a click in the list does
  const openAt = (i, ev) => { if (!benchOn()) DS.show('maps'); openBench(i, { ev }); };
  return { screen, openBench, openAt, pickMap, close: () => { if (W) { Workbench.close(true); leftBench(); } }, get open() { return benchOn(); } };
})();

DS.screens.maps = function (root) { DSMapsUI.screen(root); };
// another place closes the editor (the workbench is not in #main); Search finds maps by name and code
(() => {
  const show0 = DS.show;
  DS.show = function (tab) { if (tab !== 'maps') DSMapsUI.close(); return show0.call(this, tab); };
  const search0 = DS.searchAll;
  DS.searchAll = function (q) {
    const res = search0.call(this, q), ql = q.trim().toLowerCase();
    if (!ql || !this.g) return res;
    let m; try { m = DSMaps.of(this.g); } catch (e) { return res; }
    const first = [], more = [], seen = new Set();
    for (const hd of m.headers()) {
      const nm = m.placeName(hd.i), e = { tab: 'maps', title: nm + ' · ' + hd.id, sub: '#' + hd.i + ' · ' + T('Map'), go: () => { this.show('maps'); DSMapsUI.pickMap(hd.i); } };
      if (hd.id.toLowerCase() === ql) first.push(e);
      else if (hd.matrix === 0 && !seen.has(nm) && nm.toLowerCase().includes(ql) && m.cells(hd.i).length) { seen.add(nm); e.title = nm; more.push(e); }
    }
    return [...first, ...res, ...more].slice(0, 60);
  };
})();
