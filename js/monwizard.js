// "New Pokémon" wizard: one screen that turns a free slot into a new Pokémon - pictures from one picture (front, back,
// shared colours, menu icon, shiny colours, place in battle), name, types and balanced stats, moves like a similar
// Pokémon, evolution, Pokédex page, cry and where it lives - then writes it all at once (undo = the ROM as it was).
// FireRed / LeafGreen and Emerald. Every table it writes is checked in js/game.js; a part whose table is missing is
// left out and the checklist says so.
'use strict';

const MonWizard = (() => {
  const R = () => App.rom, O = () => App.game.offsets, A = () => PokemonTab._api, L = () => App.getLists(), N = () => App.game.speciesCount;
  const isQ = sp => sp >= 252 && sp <= 276;                     // the game's "?" slots
  // species the game treats in a special way in its code: a new Pokémon there would not work as expected
  const SPECIAL = { 201: 'its picture depends on its letter (Unown)', 303: 'the game makes it when Nincada evolves (Shedinja)',
    308: 'the game paints spots on its picture (Spinda)', 385: 'it changes form with the weather (Castform)', 410: 'its pictures and stats are special in the code (Deoxys)' };
  // species a game uses from its code, not from data the editor reads
  const CODE_USED = { fr: { 243: 'roams the land', 244: 'roams the land', 245: 'roams the land', 151: 'an event Pokémon', 249: 'an event Pokémon', 250: 'an event Pokémon', 410: 'an event Pokémon' },
    em: { 407: 'roams the land', 408: 'roams the land', 151: 'an event Pokémon', 249: 'an event Pokémon', 250: 'an event Pokémon', 409: 'an event Pokémon', 410: 'an event Pokémon' } };
  const TYPES = ['normal', 'fighting', 'flying', 'poison', 'ground', 'rock', 'bug', 'ghost', 'steel', '???', 'fire', 'water', 'grass', 'electric', 'psychic', 'ice', 'dragon', 'dark'];
  const EGG_BY_TYPE = { 1: 8, 2: 4, 3: 11, 5: 10, 6: 3, 7: 11, 8: 10, 11: 2, 12: 7, 14: 8, 16: 14 };   // otherwise Field (5)

  // ---------- which slots are free ----------
  function usage() {
    const r = R(), o = O(), use = new Map();
    const add = (sp, why) => { if (sp > 0 && sp < N()) { if (!use.has(sp)) use.set(sp, []); const l = use.get(sp); if (!l.includes(why) && l.length < 4) l.push(why); } };
    for (const hd of Wild.headers()) for (const kind of Object.keys(Wild.KINDS)) {
      const w = Wild.read(hd.g, hd.n, kind); if (!w) continue;
      for (const s of Wild.toSimple(w.slots, kind)) add(s.sp, 'lives in the wild');
    }
    if (o.trainers >= 0) for (let i = 0; i < App.game.trainerCount; i++) {
      const e = o.trainers + i * 40, size = (r.u8[e] & 1) ? 16 : 8, n = r.u8[e + 32], p = r.ptr(e + 36);
      if (p < 0 || n > 6) continue;
      for (let k = 0; k < n; k++) add(r.r16(p + k * size + 4), 'a trainer has it');
    }
    for (const x of Gifts.scan()) add(x.species, x.kind === 'gift' ? 'given in the story' : 'a battle in the story');
    // in-game trades (FireRed / LeafGreen: 9 x 60 bytes, the Pokémon you get at +12, the one asked for at +56)
    const trades = App.game.isFRLG && App.game.from11 ? App.game.from11(0x26CFFC) : -1;
    if (trades >= 0 && [0, 1, 2].every(i => r.r16(trades + i * 60 + 12) < N() && r.r16(trades + i * 60 + 56) < N()))
      for (let i = 0; i < 9; i++) { add(r.r16(trades + i * 60 + 12), 'an in-game trade'); add(r.r16(trades + i * 60 + 56), 'an in-game trade'); }
    // Emerald: the Battle Frontier and the Battle Tents (16 bytes per Pokémon)
    if (App.game.isEmerald) for (const [t, n] of [[0x5D97BC, 882], [0x5DE02C, 70], [0x5DEC28, 45], [0x5DF69C, 45]]) {
      if (![0, 1, 2].every(i => r.r16(t + i * 16) > 0 && r.r16(t + i * 16) < N())) continue;
      for (let i = 0; i < n; i++) add(r.r16(t + i * 16), 'the Battle Frontier uses it');
    }
    for (const [sp, why] of Object.entries(CODE_USED[App.game.isEmerald ? 'em' : 'fr'])) add(+sp, why);
    // a whole family is in use when one of it really is (not only in the Battle Frontier / a trade): it evolves into it / from it
    const real = sp => use.has(sp) && use.get(sp).some(w => !LIGHT.includes(w));
    for (let pass = 0; pass < 2; pass++) for (let s = 1; s < N(); s++) for (const e of A().evolutions(s)) {
      if (real(s) && !real(e.target)) add(e.target, 'its family is in the game');
      if (real(e.target) && !real(s)) add(s, 'its family is in the game');
    }
    return use;
  }
  const LIGHT = ['the Battle Frontier uses it', 'an in-game trade'];          // not "its family": one gets it by evolving
  const made = () => (Project.getData('monwizard', () => []) || []);
  // every slot that could become a new Pokémon: [{sp, name, free, why: [...], note}] - free first
  function slots() {
    const use = usage(), mine = new Set(made().map(m => m.sp)), out = [];
    for (let sp = 1; sp < N(); sp++) {
      if (SPECIAL[sp]) continue;
      const why = mine.has(sp) ? ['you made it with this wizard'] : use.get(sp) || [];
      const dn = A().dexNum(sp), q = isQ(sp) || !(dn >= 1 && dn <= 386);
      // "light": only the Battle Frontier or an in-game trade has it - a new Pokémon there shows up only in those
      const light = !q && why.length > 0 && why.every(w => LIGHT.includes(w));
      out.push({ sp, name: L().species[sp] || '#' + sp, free: !why.length && !q, light, why, q, note: q ? 'no Pokédex page, and it always has Unown\'s cry' : '' });
    }
    // FireRed / LeafGreen: the Hoenn Pokémon first (the game never shows them)
    const rank = s => (s.free ? 0 : s.light ? 1 : s.q && !s.why.length ? 2 : 3) * 1000 + (App.game.isEmerald ? 0 : s.sp >= 277 ? 0 : 500);
    return out.sort((a, b) => rank(a) - rank(b) || a.sp - b.sp);
  }

  // ---------- pictures ----------
  // the background (the colour along the border) becomes transparent; then the separate shapes are found:
  // two big ones side by side = front (left) + back (right), otherwise one front
  function split(cv) {
    const W = cv.width, H = cv.height, ctx = cv.getContext('2d'), id = ctx.getImageData(0, 0, W, H), d = id.data;
    let alpha = false; for (let i = 3; i < d.length; i += 4) if (d[i] < 128) { alpha = true; break; }
    if (!alpha) {
      const cnt = new Map(), key = i => (d[i * 4] >> 4) << 8 | (d[i * 4 + 1] >> 4) << 4 | (d[i * 4 + 2] >> 4);
      const border = []; for (let x = 0; x < W; x++) border.push(x, (H - 1) * W + x); for (let y = 0; y < H; y++) border.push(y * W, y * W + W - 1);
      for (const i of border) cnt.set(key(i), (cnt.get(key(i)) || 0) + 1);
      const bk = [...cnt].sort((a, b) => b[1] - a[1])[0][0], ref = border.find(i => key(i) === bk);
      const bg = [d[ref * 4], d[ref * 4 + 1], d[ref * 4 + 2]], seen = new Uint8Array(W * H), st = border.slice();
      const near = i => Math.abs(d[i * 4] - bg[0]) + Math.abs(d[i * 4 + 1] - bg[1]) + Math.abs(d[i * 4 + 2] - bg[2]) < 60;
      while (st.length) {
        const i = st.pop(); if (seen[i] || !near(i)) continue; seen[i] = 1; d[i * 4 + 3] = 0;
        const x = i % W, y = (i / W) | 0;
        if (x > 0) st.push(i - 1); if (x < W - 1) st.push(i + 1); if (y > 0) st.push(i - W); if (y < H - 1) st.push(i + W);
      }
      ctx.putImageData(id, 0, 0);
    }
    // shapes on a coarse grid (fast on big pictures)
    const s = Math.max(1, Math.ceil(Math.max(W, H) / 256)), gw = Math.ceil(W / s), gh = Math.ceil(H / s), m = new Uint8Array(gw * gh);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] >= 128) m[((y / s) | 0) * gw + ((x / s) | 0)] = 1;
    const lab = new Int32Array(gw * gh).fill(-1), comps = [];
    for (let i = 0; i < m.length; i++) if (m[i] && lab[i] < 0) {
      const c = { n: 0, x0: 1e9, x1: -1, y0: 1e9, y1: -1 }, st = [i]; lab[i] = comps.length;
      while (st.length) {
        const j = st.pop(), x = j % gw, y = (j / gw) | 0; c.n++; c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
          const k = yy * gw + xx; if (m[k] && lab[k] < 0) { lab[k] = comps.length; st.push(k); }
        }
      }
      comps.push(c);
    }
    if (!comps.length) throw new Error(T('The image is empty'));
    const big = comps.map((c, i) => i).filter(i => comps[i].n >= Math.max(...comps.map(c => c.n)) * 0.15).sort((a, b) => comps[b].n - comps[a].n);
    let views = [comps.map((c, i) => i)];
    if (big.length >= 2) {
      const [a, b] = [big[0], big[1]].sort((p, q) => comps[p].x0 - comps[q].x0), A0 = comps[a], B0 = comps[b];
      const overlap = Math.min(A0.x1, B0.x1) - Math.max(A0.x0, B0.x0);
      if (overlap < Math.min(A0.x1 - A0.x0, B0.x1 - B0.x0) * 0.3) {
        const cx = c => (c.x0 + c.x1) / 2, mid = (cx(A0) + cx(B0)) / 2;
        views = [comps.map((c, i) => i).filter(i => cx(comps[i]) < mid), comps.map((c, i) => i).filter(i => cx(comps[i]) >= mid)];
      }
    }
    // each view on its own canvas: only its own shapes
    return views.map(list => {
      const keep = new Set(list), out = h('canvas', { width: W, height: H }), oc = out.getContext('2d'), od = oc.createImageData(W, H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4, l = lab[((y / s) | 0) * gw + ((x / s) | 0)];
        if (l >= 0 && keep.has(l)) for (let k = 0; k < 4; k++) od.data[i + k] = d[i + k];
      }
      oc.putImageData(od, 0, 0); return out;
    });
  }
  // the opaque part of cv drawn into a 64x64 picture: at most bw x bh, centred, its lowest row at `bottom` (> 64 = cut)
  function place(cv, bw, bh, bottom, mirror) {
    const id = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height), d = id.data, W = cv.width, H = cv.height;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] >= 128) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    if (x1 < 0) throw new Error(T('The image is empty'));
    const w = x1 - x0 + 1, hh = y1 - y0 + 1, f = Math.min(bw / w, bh / hh), tw = Math.max(1, Math.round(w * f)), th = Math.max(1, Math.round(hh * f));
    const out = h('canvas', { width: 64, height: 64 }), oc = out.getContext('2d');
    oc.imageSmoothingEnabled = f < 0.75; oc.imageSmoothingQuality = 'high';
    if (mirror) { oc.translate(64, 0); oc.scale(-1, 1); }
    oc.drawImage(cv, x0, y0, w, hh, Math.floor((64 - tw) / 2), bottom - th, tw, th);
    const od = oc.getImageData(0, 0, 64, 64); for (let i = 3; i < od.data.length; i += 4) od.data[i] = od.data[i] >= 110 ? 255 : 0;
    return od;
  }
  const SIZES = { small: 40, medium: 52, big: 62 };
  // a picture (canvas) -> front + back (64x64 indices) sharing one palette of 15 colours + transparent
  function pictures(cv, size = 'medium') {
    const views = split(cv), fh = SIZES[size] || 52;
    const front = place(views[0], 62, fh, 64, false);
    const back = views[1] ? place(views[1], 64, 74, 74, false) : place(views[0], 64, 74, 74, true);
    const both = new ImageData(64, 128); both.data.set(front.data); both.data.set(back.data, 64 * 64 * 4);
    const cols = ImgTools.medianCut(both, 15); if (!cols.length) throw new Error(T('The image is empty'));
    // index 1 = the darkest colour (the outline), the rest by brightness, as the game's own palettes tend to be
    const lum = c => { const [r, g, b] = Gfx.toRGB(c); return r * 0.3 + g * 0.59 + b * 0.11; };
    const pal = [0x7FFF, ...cols.sort((a, b) => lum(a) - lum(b))]; while (pal.length < 16) pal.push(0);
    const px = ImgTools.quantize(both, pal, 1);
    return { front: px.slice(0, 4096), back: px.slice(4096), pal, backMade: !views[1] };
  }
  // shiny colours: [label, function on one colour]; the outline (very dark) colours stay
  const hsl = c => {
    const [r, g, b] = Gfx.toRGB(c).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dl = mx - mn;
    if (!dl) return [0, 0, l];
    const s = dl / (1 - Math.abs(2 * l - 1)); let hh = mx === r ? ((g - b) / dl) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4;
    return [((hh * 60) % 360 + 360) % 360, s, l];
  };
  const fromHsl = ([hh, s, l]) => {
    s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
    const C = (1 - Math.abs(2 * l - 1)) * s, X = C * (1 - Math.abs((hh / 60) % 2 - 1)), m = l - C / 2;
    const [r, g, b] = hh < 60 ? [C, X, 0] : hh < 120 ? [X, C, 0] : hh < 180 ? [0, C, X] : hh < 240 ? [0, X, C] : hh < 300 ? [X, 0, C] : [C, 0, X];
    return Gfx.fromRGB(...[r, g, b].map(v => Math.round((v + m) * 255)));
  };
  const SHINY = [['A little warmer', c => { const x = hsl(c); return fromHsl([(x[0] + 330) % 360, x[1], x[2]]); }],
    ['Other colours', c => { const x = hsl(c); return fromHsl([(x[0] + 90) % 360, x[1], x[2]]); }],
    ['Opposite colours', c => { const x = hsl(c); return fromHsl([(x[0] + 180) % 360, x[1], x[2]]); }],
    ['Golden', c => { const x = hsl(c); return fromHsl([45, Math.max(0.55, x[1]), x[2]]); }],
    ['Pale', c => { const x = hsl(c); return fromHsl([x[0], x[1] * 0.45, x[2] + (1 - x[2]) * 0.35]); }],
    ['Dark', c => { const x = hsl(c); return fromHsl([(x[0] + 250) % 360, Math.min(1, x[1] * 1.1), x[2] * 0.62]); }]];
  const shinyPal = (pal, k) => pal.map((c, i) => { if (!i) return c; const x = hsl(c); return x[2] < 0.16 ? c : SHINY[k][1](c); });

  // the menu icon: the front made 32x32 (each icon pixel = the most common colour under it), in the game's icon
  // palette (of 3) that fits it best, with a dark outline; the second frame one pixel higher (the menu's hop)
  function makeIcon(px, pal) {
    const r = R(), o = O(); if (o.iconPals < 0) return null;
    let x0 = 64, y0 = 64, x1 = -1, y1 = -1;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (px[y * 64 + x]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    if (x1 < 0) return null;
    const w = x1 - x0 + 1, hh = y1 - y0 + 1, f = Math.min(1, 28 / w, 27 / hh), tw = Math.max(1, Math.round(w * f)), th = Math.max(1, Math.round(hh * f));
    const small = new Uint8Array(tw * th);
    for (let oy = 0; oy < th; oy++) for (let ox = 0; ox < tw; ox++) {
      const sx0 = x0 + Math.floor(ox / f), sx1 = Math.max(sx0 + 1, x0 + Math.floor((ox + 1) / f)), sy0 = y0 + Math.floor(oy / f), sy1 = Math.max(sy0 + 1, y0 + Math.floor((oy + 1) / f));
      const cnt = new Uint16Array(16); let tot = 0;
      for (let y = sy0; y < Math.min(64, sy1); y++) for (let x = sx0; x < Math.min(64, sx1); x++) { cnt[px[y * 64 + x]]++; tot++; }
      if (cnt[0] * 2 > tot) continue;
      let best = 1; for (let k = 2; k < 16; k++) if (cnt[k] > cnt[best]) best = k;
      small[oy * tw + ox] = best;
    }
    const pals = [0, 1, 2].map(k => Gfx.readPal(r.u8, o.iconPals + k * 32)), rgb = pal.map(Gfx.toRGB);
    const used = new Uint32Array(16); for (const v of small) used[v]++;
    let best = null;
    pals.forEach((ip, k) => {
      const irgb = ip.map(Gfx.toRGB), map = [0]; let err = 0;
      for (let c = 1; c < 16; c++) {
        let bi = 1, bd = 1e9; for (let j = 1; j < 16; j++) { const dd = (irgb[j][0] - rgb[c][0]) ** 2 + (irgb[j][1] - rgb[c][1]) ** 2 + (irgb[j][2] - rgb[c][2]) ** 2; if (dd < bd) { bd = dd; bi = j; } }
        map.push(bi); err += bd * used[c];
      }
      if (!best || err < best.err) best = { err, k, map, ip };
    });
    const lum = best.ip.map(c => { const [a, b, cc] = Gfx.toRGB(c); return a * 0.3 + b * 0.59 + cc * 0.11; });
    let dark = 1; for (let j = 2; j < 16; j++) if (lum[j] < lum[dark]) dark = j;
    const frame = new Uint8Array(1024), ox0 = (32 - tw) >> 1, oy0 = 31 - th;
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) if (small[y * tw + x]) frame[(oy0 + y) * 32 + ox0 + x] = best.map[small[y * tw + x]];
    const ring = frame.slice();
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (!frame[y * 32 + x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const xx = x + dx, yy = y + dy; return xx >= 0 && yy >= 0 && xx < 32 && yy < 32 && frame[yy * 32 + xx]; })) ring[y * 32 + x] = dark;
    const f2 = new Uint8Array(1024); f2.set(ring.subarray(32));
    const raw = new Uint8Array(0x400); raw.set(Gfx.pixelsToTiles(ring, 32, 32)); raw.set(Gfx.pixelsToTiles(f2, 32, 32), 0x200);
    return { px: ring, raw, idx: best.k, pal: best.ip };
  }
  // {size: tiles wide << 4 | tiles high, y: how far the lowest row is above the bottom}
  function coords(px) {
    let x0 = 64, y0 = 64, x1 = -1, y1 = -1;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (px[y * 64 + x]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    if (x1 < 0) return { size: 0x88, y: 0 };
    return { size: (Math.min(8, Math.ceil((x1 - x0 + 1) / 8)) << 4) | Math.min(8, Math.ceil((y1 - y0 + 1) / 8)), y: 63 - y1 };
  }
  // the body colour (the Pokédex colour search) from the colour the front uses most
  function bodyColor(px, pal) {
    const cnt = new Uint32Array(16); for (const v of px) cnt[v]++;
    let best = -1; for (let k = 1; k < 16; k++) { const [r, g, b] = Gfx.toRGB(pal[k]); if (r + g + b < 90) continue; if (best < 0 || cnt[k] > cnt[best]) best = k; }
    if (best < 0) return 4;
    const ref = [[200, 60, 60], [60, 90, 200], [230, 210, 70], [80, 170, 80], [40, 40, 40], [150, 100, 60], [140, 80, 170], [150, 150, 150], [235, 235, 235], [240, 150, 190]];
    const c = Gfx.toRGB(pal[best]); let bi = 0, bd = 1e9;
    ref.forEach((q, i) => { const dd = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2; if (dd < bd) { bd = dd; bi = i; } });
    return bi;
  }

  // ---------- stats ----------
  // [id, label, group in PokemonTab averages (stage + f = final), catch rate, exp share of the total, EV points, growth]
  const STAGES = [['single', 'Does not evolve', '0f', 75, 0.4, 2, 0], ['first2', 'First of 2 (evolves once)', '0', 190, 0.2, 1, 0], ['second2', 'Second of 2', '1f', 75, 0.4, 2, 0],
    ['first3', 'First of 3 (like a starter)', '0', 45, 0.2, 1, 3], ['middle3', 'Middle of 3', '1', 45, 0.35, 2, 3], ['last3', 'Last of 3', '2f', 45, 0.4, 3, 3],
    ['legend', 'Legendary', null, 3, 0.55, 3, 5]];
  const FALLBACK = { '0': 300, '0f': 440, '1': 405, '1f': 480, '2f': 525 };
  // role: how the total is shared between HP, Attack, Defense, Speed, Sp. Atk, Sp. Def
  const ROLES = [['balanced', 'Balanced', [1, 1, 1, 1, 1, 1]], ['strong', 'Hits hard (Attack)', [1, 1.45, 0.95, 1.05, 0.65, 0.9]],
    ['magic', 'Special attacker (Sp. Atk)', [0.95, 0.65, 0.9, 1.05, 1.45, 1]], ['fast', 'Fast', [0.85, 1.1, 0.8, 1.55, 1, 0.8]],
    ['tough', 'Tough (Defense)', [1.05, 0.95, 1.55, 0.6, 0.75, 1.1]], ['bulky', 'Lots of HP', [1.55, 1.05, 0.95, 0.6, 0.85, 1]]];
  function targetTotal(stage) {
    const st = STAGES.find(s => s[0] === stage) || STAGES[0];
    if (!st[2]) return 580;
    const avg = A().averages(); return avg[st[2]] || FALLBACK[st[2]];
  }
  function statsFor(stage, role) {
    const t = targetTotal(stage), w = (ROLES.find(r => r[0] === role) || ROLES[0])[2], sw = w.reduce((a, b) => a + b, 0);
    const s = w.map(x => Math.max(10, Math.min(255, Math.round(t * x / sw))));
    for (let k = 0, diff = t - s.reduce((a, b) => a + b, 0); diff && k < 600; k++, diff = t - s.reduce((a, b) => a + b, 0)) {
      const i = k % 6; if (diff > 0 && s[i] < 255) s[i]++; else if (diff < 0 && s[i] > 10) s[i]--;
    }
    return s;
  }
  // the abilities most species of this type have in this game
  function abilitiesFor(type) {
    const r = R(), cnt = new Map();
    for (let s = 1; s < N(); s++) if (A().valid(s)) {
      const b = A().base(s); if (r.u8[b + 6] !== type && r.u8[b + 7] !== type) continue;
      for (const k of [22, 23]) { const a = r.u8[b + k]; if (a) cnt.set(a, (cnt.get(a) || 0) + 1); }
    }
    const list = [...cnt].sort((a, b) => b[1] - a[1]).map(x => x[0]);
    return list.length ? list : [1];
  }
  // the most similar Pokémon of the game: same types, same stage, closest total
  function similar(types, stage, total, not) {
    const r = R(), st = STAGES.find(s => s[0] === stage) || STAGES[0];
    let best = null;
    for (let s = 1; s < N(); s++) {
      if (s === not || !A().valid(s) || SPECIAL[s] || !A().learnset(s).length) continue;
      const b = A().base(s), t1 = r.u8[b + 6], t2 = r.u8[b + 7], g = A().stageOf(s), key = g.stage + (g.final ? 'f' : '');
      const same = (t1 === types[0] && t2 === types[1]) || (t1 === types[1] && t2 === types[0]);
      const score = (same ? 0 : t1 === types[0] || t2 === types[0] ? 20 : t1 === types[1] || t2 === types[1] ? 45 : 90)
        + (st[2] ? (key === st[2] ? 0 : 25) : (g.final ? 0 : 25)) + Math.abs(A().total(s) - total) / 8;
      if (!best || score < best.score) best = { s, score };
    }
    return best ? best.s : 1;
  }

  // ---------- Pokédex text ----------
  // how many lines the game's own entries have and how long they get (chars): the box the new text must fit
  let dexBox = null, dexVer = -1;
  function dexLimits() {
    if (dexBox && dexVer === App.romVersion) return dexBox;
    const r = R(), cnt = new Map(); let wide = 0;
    for (let s = 1; s < Math.min(N(), 252); s++) {
      const e = A().dexEntry(s); if (e < 0) continue;
      const p = r.ptr(e + 16); if (p < 0) continue;
      let lines = 1, cur = 0;
      for (let q = p; q < p + 400 && r.u8[q] !== 0xFF; q++) { if (r.u8[q] === 0xFE) { lines++; cur = 0; } else wide = Math.max(wide, ++cur); }
      cnt.set(lines, (cnt.get(lines) || 0) + 1);
    }
    const lines = cnt.size ? [...cnt].sort((a, b) => b[1] - a[1])[0][0] : 3;
    dexBox = { lines, width: Math.max(24, Math.min(46, wide || 40)) }; dexVer = App.romVersion; return dexBox;
  }
  // free text -> lines that fit the box (the writer's own line breaks are kept)
  function dexWrap(text) {
    const { width } = dexLimits(), out = [];
    for (const para of String(text || '').split('\n')) {
      let cur = '';
      for (const w of para.split(/\s+/).filter(Boolean)) {
        if (!cur) cur = w; else if ((cur + ' ' + w).length <= width) cur += ' ' + w; else { out.push(cur); cur = w; }
        while (cur.length > width) { out.push(cur.slice(0, width)); cur = cur.slice(width); }
      }
      if (cur || !out.length) out.push(cur);
    }
    while (out.length && !out[out.length - 1]) out.pop();
    return out;
  }
  // cry number of a species (the game's SpeciesToCryId)
  function cryId(sp) {
    if (sp - 1 <= 250) return sp - 1;
    if (sp - 1 <= 275) return 200;
    return O().cryIds >= 0 ? R().r16(O().cryIds + (sp - 277) * 2) : 200;
  }
  // the sound a species plays (its ToneData, normal + reversed), to compare two cries
  const cryBytes = sp => O().cries < 0 ? '' : [O().cries, O().criesReverse].map(t => t < 0 ? '' : [...R().u8.slice(t + cryId(sp) * 12, t + cryId(sp) * 12 + 12)].join(',')).join('|');
  const canCry = sp => !isQ(sp) && (sp >= 277 ? O().cryIds >= 0 : O().cries >= 0 && O().criesReverse >= 0);
  // where it could live: areas where Pokémon of its first type live, with their levels
  function habitats(types, stage) {
    const r = R(), out = [], early = ['first2', 'first3', 'single'].includes(stage);
    for (const hd of Wild.headers()) for (const kind of Object.keys(Wild.KINDS)) {
      const w = Wild.read(hd.g, hd.n, kind); if (!w) continue;
      const sl = Wild.toSimple(w.slots, kind), same = sl.filter(s => { const b = A().base(s.sp); return r.u8[b + 6] === types[0] || r.u8[b + 7] === types[0]; });
      if (!same.length) continue;
      const min = Math.min(...same.map(s => s.min)), max = Math.max(...same.map(s => s.max));
      out.push({ g: hd.g, n: hd.n, kind, min, max, pct: 10, n0: same.length, why: Tf('{n} Pokémon of this type live here', { n: same.length }) });
    }
    out.sort((a, b) => (early ? a.min - b.min : b.max - a.max) || b.n0 - a.n0);
    const seen = new Set();
    return out.filter(x => { const k = x.g + '.' + x.n; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
  }
  const areaName = (g, n) => Game.mapName(R(), App.game, R().u8[App.game.mapGroups[g][n] + 20]) + ' ' + g + '.' + n;

  // ---------- the National Pokédex ----------
  // FireRed / LeafGreen without it: evolutions into a Pokémon after Mew (#151) are cancelled and their Pokédex pages hidden;
  // Emerald without it: Pokédex pages of Pokémon outside the Hoenn Pokédex are hidden. A small code change
  // (IsNationalPokedexEnabled = return TRUE) opens the whole Pokédex from the start.
  const nationalOn = () => O().nationalDexFn >= 0 && R().r16(O().nationalDexFn) === 0x2001;
  function nationalNeed(D) {
    const o = O(), r = R(); if (o.nationalDexFn < 0 || nationalOn()) return '';
    const dn = A().dexNum(D.sp), page = dn >= 1 && dn <= 386;          // a "?" slot has no page to hide
    if (App.game.isEmerald) return page && o.hoennDexNums >= 0 && r.r16(o.hoennDexNums + (D.sp - 1) * 2) > 202
      ? 'Until the player has the National Pokédex, Emerald does not show its Pokédex page (it is not in the Hoenn Pokédex).' : '';
    // FireRed: the evolution check is on the species number, the Pokédex one on the Pokédex number
    const evo = (D.evoFrom && D.evoFrom.sp && D.sp > 151) || (D.evoInto && D.evoInto.sp > 151);
    return evo || (page && dn > 151)
      ? 'Until the player has the National Pokédex, FireRed does not show its Pokédex page and stops evolutions into Pokémon after Mew (#151).' : '';
  }

  // ---------- the draft ----------
  function newDraft() {
    const list = slots(), sp = (list.find(s => s.free) || list.find(s => s.light) || list[0]).sp;
    const D = { sp, name: '', pic: null, file: '', size: 'medium', shiny: 0, float: false, types: [0, 0], stage: 'first2', role: 'balanced',
      stats: null, abil: null, tpl: null, tplAuto: true, evoFrom: null, evoInto: null, national: !App.game.isEmerald, cat: '', height: 0, weight: 0, text: '', cry: null, wild: [] };
    return refresh(D);
  }
  // fill in what follows from the choices (stats, abilities, the similar Pokémon) unless the user changed it
  function refresh(D, what = 'all') {
    if (what === 'all' || what === 'stats') D.stats = statsFor(D.stage, D.role);
    if (what === 'all' || what === 'types') { const ab = abilitiesFor(D.types[0]); D.abil = [ab[0], ab[1] || ab[0]]; }
    if (D.tplAuto) D.tpl = similar(D.types, D.stage, D.stats.reduce((a, b) => a + b, 0), D.sp);
    if (D.cry == null || D.cryAuto !== false) D.cry = D.tpl;
    return D;
  }
  // what is still missing: [{id, label, ok, need (required), note}]
  function checklist(D) {
    const o = O(), dn = A().dexNum(D.sp), dexOk = A().dexEntry(D.sp) >= 0 && dn >= 1 && dn <= 386;
    let nameOk = !!D.name.trim(); try { if (nameOk && Charmap.encode(D.name, { rtl: App.settings.rtl }).length > 10) nameOk = false; } catch (e) { nameOk = false; }
    return [
      { id: 'slot', label: 'A free slot', ok: !!D.sp, need: true },
      { id: 'pic', label: 'A picture', ok: !!D.pic, need: true, note: D.pic && D.pic.backMade ? 'the back is a mirrored copy of the front' : '' },
      { id: 'name', label: 'A name (up to 10 letters)', ok: nameOk, need: true },
      { id: 'stats', label: 'Types and stats', ok: true, need: true },
      { id: 'moves', label: 'Moves', ok: !!D.tpl, need: true },
      { id: 'dex', label: 'Pokédex page', ok: dexOk && !!D.text.trim() && dexWrap(D.text).length <= dexLimits().lines, need: false,
        note: !dexOk ? 'this slot has no Pokédex page' : D.text.trim() && dexWrap(D.text).length > dexLimits().lines ? 'the text is too long' : '' },
      { id: 'cry', label: 'Cry', ok: canCry(D.sp), need: false, note: canCry(D.sp) ? '' : 'this slot always has Unown\'s cry' },
      { id: 'place', label: 'Place in battle', ok: o.frontCoords >= 0 && o.backCoords >= 0, need: false, note: o.frontCoords >= 0 ? '' : 'not found in this ROM' },
      { id: 'wild', label: 'Lives somewhere', ok: D.wild.length > 0, need: false },
      ...(nationalNeed(D) ? [{ id: 'national', label: 'In the Pokédex and evolves from the start', ok: !!D.national, need: false, note: D.national ? '' : nationalNeed(D) }] : []),
    ];
  }

  // ---------- writing ----------
  let last = null;                                              // { sp, name, snap, wild } - undo of the last creation
  const evByte = ev => ev[0] | (ev[1] << 2) | (ev[2] << 4) | (ev[3] << 6) | (ev[4] << 8) | (ev[5] << 10);
  function create(D) {
    const bad = checklist(D).filter(c => c.need && !c.ok);
    if (bad.length) throw new Error(Tf('Missing: {what}', { what: bad.map(c => T(c.label)).join(', ') }));
    if (R().readOnly) throw new Error(T('This ROM is open for viewing only.'));
    const r = R(), o = O(), sp = D.sp, tpl = D.tpl, st = STAGES.find(s => s[0] === D.stage) || STAGES[0];
    const snap = r.u8.slice(), wildOff = o.wild;
    try {
      A().setName(sp, D.name.trim());
      // base stats (28 bytes)
      const t = D.stats.reduce((a, b) => a + b, 0), d = new Uint8Array(28), dv = new DataView(d.buffer), ev = [0, 0, 0, 0, 0, 0];
      const order = D.stats.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
      ev[order[0][1]] = Math.min(3, st[5]); if (st[5] > 3) ev[order[1][1]] = st[5] - 3;
      d.set(D.stats, 0); d[6] = D.types[0]; d[7] = D.types[1];
      d[8] = st[3]; d[9] = Math.min(255, Math.round(t * st[4])); dv.setUint16(10, evByte(ev), true);
      d[16] = D.stage === 'legend' ? 255 : 127; d[17] = D.stage === 'legend' ? 120 : 20; d[18] = D.stage === 'legend' ? 0 : 70; d[19] = st[6];
      d[20] = D.stage === 'legend' ? 15 : EGG_BY_TYPE[D.types[0]] || 5; d[21] = D.stage === 'legend' ? 15 : EGG_BY_TYPE[D.types[1]] || d[20];
      d[22] = D.abil[0]; d[23] = D.abil[1]; d[24] = 0; d[25] = bodyColor(D.pic.front, D.pic.pal);
      r.write(A().base(sp), d);
      // moves: like the similar Pokémon; at least one at level 1
      const ls = A().learnset(tpl).map(m => ({ ...m }));
      if (ls.length && !ls.some(m => m.lvl <= 1)) ls[0].lvl = 1;
      A().writeLearnset(sp, ls);
      if (o.tmCompat >= 0) r.write(o.tmCompat + sp * 8, r.u8.slice(o.tmCompat + tpl * 8, o.tmCompat + tpl * 8 + 8));
      // move tutors: the table where the official version has it - only if it is that size and the game's code still points at it
      const SY = typeof Gen3Symbols !== 'undefined' && Gen3Symbols[App.game.verKey], ts = SY && SY.tables.tutorCompat, tw = App.game.isEmerald ? 4 : 2;
      const tc = ts && ts[1] === N() * tw && (ts[2] || []).some(ref => r.ptr(ref) === ts[0]) ? ts[0] : -1;
      if (tc >= 0) r.write(tc + sp * tw, r.u8.slice(tc + tpl * tw, tc + tpl * tw + tw));
      // evolution: nothing else evolves into the slot any more (but the one chosen), and its own
      for (let s = 1; s < N(); s++) if (s !== sp) {
        const ev2 = A().evolutions(s); if (!ev2.some(e => e.target === sp)) continue;
        A().writeEvolutions(s, ev2.filter(e => e.target !== sp));
      }
      if (D.evoFrom && D.evoFrom.sp && D.evoFrom.sp !== sp) {
        const ev2 = A().evolutions(D.evoFrom.sp); if (ev2.length >= 5) throw new Error(T('That Pokémon already has 5 evolutions'));
        A().writeEvolutions(D.evoFrom.sp, [...ev2, { method: 4, param: D.evoFrom.lvl, target: sp }]);
      }
      A().writeEvolutions(sp, D.evoInto && D.evoInto.sp && D.evoInto.sp !== sp ? [{ method: 4, param: D.evoInto.lvl, target: D.evoInto.sp }] : []);
      // pictures, colours, icon, place in battle
      A().savePicture(sp, 'front', D.pic.front, 'copy'); A().savePicture(sp, 'back', D.pic.back);
      A().savePalette(sp, false, D.pic.pal); A().savePalette(sp, true, shinyPal(D.pic.pal, D.shiny));
      const ic = makeIcon(D.pic.front, D.pic.pal);
      if (ic && o.iconTable >= 0) { r.wptr(o.iconTable + sp * 4, r.writeNew(ic.raw)); r.w8(o.iconPalIdx + sp, ic.idx); }
      const fc = coords(D.pic.front), bc = coords(D.pic.back);
      if (o.frontCoords >= 0) { r.w8(o.frontCoords + sp * 4, fc.size); r.w8(o.frontCoords + sp * 4 + 1, fc.y); }
      if (o.backCoords >= 0) { r.w8(o.backCoords + sp * 4, bc.size); r.w8(o.backCoords + sp * 4 + 1, bc.y); }
      if (o.elevation >= 0) r.w8(o.elevation + sp, D.float ? 8 : 0);
      if (o.footprints >= 0 && r.ptr(o.footprints + tpl * 4) >= 0) r.wptr(o.footprints + sp * 4, r.ptr(o.footprints + tpl * 4));
      // Emerald: moves in battle like the similar Pokémon
      if (o.frontAnimIds >= 0) r.w8(o.frontAnimIds + sp - 1, r.u8[o.frontAnimIds + tpl - 1]);
      if (o.animDelays >= 0) r.w8(o.animDelays + sp - 1, r.u8[o.animDelays + tpl - 1]);
      if (o.backAnimSets >= 0) r.w8(o.backAnimSets + sp, r.u8[o.backAnimSets + tpl]);
      if (o.frontAnims >= 0 && r.ptr(o.frontAnims + tpl * 4) >= 0) r.wptr(o.frontAnims + sp * 4, r.ptr(o.frontAnims + tpl * 4));
      // cry
      const src = D.cry || tpl;
      if (canCry(sp) && src) {
        if (sp >= 277) r.w16(o.cryIds + (sp - 277) * 2, cryId(src));
        else for (const t2 of [o.cries, o.criesReverse]) r.write(t2 + (sp - 1) * 12, r.u8.slice(t2 + cryId(src) * 12, t2 + cryId(src) * 12 + 12));
      }
      // Pokédex page: category, height, weight, text; the size picture like the game's Pokémon of the closest height
      const e = A().dexEntry(sp), dn = A().dexNum(sp);
      if (e >= 0 && dn >= 1 && dn <= 386) {
        const enc = s => Charmap.encode(s, { rtl: App.settings.rtl });
        const tplE = A().dexEntry(tpl), cat = D.cat.trim() ? enc(D.cat.trim()).slice(0, 11) : tplE >= 0 ? r.u8.slice(tplE, tplE + 11) : new Uint8Array(0);
        const cb = new Uint8Array(12).fill(0xFF); cb.set(cat.subarray(0, Math.min(11, cat.indexOf(0xFF) >= 0 ? cat.indexOf(0xFF) : cat.length))); r.write(e, cb);
        const hgt = Math.max(1, Math.round((D.height || defaults(D).height) * 10)), wgt = Math.max(1, Math.round((D.weight || defaults(D).weight) * 10));
        r.w16(e + 12, hgt); r.w16(e + 14, wgt);
        const lines = dexWrap(D.text.trim() || ' ').slice(0, dexLimits().lines);
        r.wptr(e + 16, r.writeNew(enc(lines.join('\n'))));
        let near = -1, nd = 1e9;
        for (let s = 1; s < 252; s++) { const q = A().dexEntry(s); if (q < 0 || s === sp) continue; const dd = Math.abs(r.r16(q + 12) - hgt); if (dd < nd) { nd = dd; near = q; } }
        const sc = App.game.isEmerald ? 22 : 26;
        if (near >= 0) r.write(e + sc, r.u8.slice(near + sc, near + sc + 8));
      }
      // the whole Pokédex from the start (if this Pokémon needs it and the user wants it)
      if (D.national && nationalNeed(D)) { r.w16(o.nationalDexFn, 0x2001); r.w16(o.nationalDexFn + 2, 0x4770); }
      // where it lives
      for (const w of D.wild) {
        const cur = Wild.read(w.g, w.n, w.kind), sl = cur ? Wild.toSimple(cur.slots, w.kind) : [];
        if (sl.some(x => x.sp === sp)) continue;
        sl.push({ sp, pct: sl.length ? 0 : 100, min: w.min, max: Math.max(w.min, w.max) }); if (sl.length > 1) Wild.setPct(sl, sl.length - 1, w.pct);
        Wild.write(w.g, w.n, w.kind, cur ? cur.rate : 21, Wild.fromSimple(sl, w.kind));
      }
    } catch (x) { restore(snap, wildOff); throw x; }
    App.lists = null; A().reset();
    const list = made().filter(m => m.sp !== sp); list.push({ sp, name: D.name.trim() }); Project.setData('monwizard', list);
    last = { sp, name: D.name.trim(), snap, wildOff, rom: r };
    return sp;
  }
  function restore(snap, wildOff) {
    const r = R(); r.u8.set(snap); r._hint = 0; O().wild = wildOff; App.lists = null; A().reset(); r.changed();
  }
  function undo() {
    if (!last || last.rom !== R()) { last = null; return false; }           // only the ROM it was made in
    restore(last.snap, last.wildOff);
    Project.setData('monwizard', made().filter(m => m.sp !== last.sp)); last = null; return true;
  }
  const defaults = D => ({ small: { height: 0.5, weight: 8 }, medium: { height: 1, weight: 30 }, big: { height: 1.8, weight: 90 } })[D.size] || { height: 1, weight: 30 };
  // everything the game reads for a species, for tests: { name, stats, types, icon, coords, elevation, cryId, dex }
  function read(sp) {
    const r = R(), o = O(), b = A().base(sp), dn = A().dexNum(sp), e = dn >= 1 && dn <= 386 && r.ptr(A().dexEntry(sp) + 16) >= 0 ? A().dexEntry(sp) : -1;
    return { name: L().species[sp], stats: [...r.u8.slice(b, b + 6)], types: [r.u8[b + 6], r.u8[b + 7]], abil: [r.u8[b + 22], r.u8[b + 23]],
      learnset: A().learnset(sp), evolutions: A().evolutions(sp), iconPal: o.iconPalIdx >= 0 ? r.u8[o.iconPalIdx + sp] : -1,
      front: o.frontCoords >= 0 ? [r.u8[o.frontCoords + sp * 4], r.u8[o.frontCoords + sp * 4 + 1]] : null,
      back: o.backCoords >= 0 ? [r.u8[o.backCoords + sp * 4], r.u8[o.backCoords + sp * 4 + 1]] : null,
      elevation: o.elevation >= 0 ? r.u8[o.elevation + sp] : -1, cryId: canCry(sp) ? cryId(sp) : -1, cry: cryBytes(sp),
      dex: e >= 0 ? { height: r.r16(e + 12), weight: r.r16(e + 14), text: Charmap.decode(r.u8, r.ptr(e + 16), 400).text } : null };
  }

  // ---------- the screen ----------
  let D = null, ver = null, done = null, showUsed = false, busy = false;
  function panel(root, back) {
    if (done && done.rom !== App.rom) done = null;                          // another game was opened
    if (!D || ver !== App.rom) { try { D = newDraft(); } catch (e) { return h('div', { class: 'panel' }, String(e.message || e)); } ver = App.rom; }
    const out = h('div', { class: 'panel monwiz', style: { flex: 1 } });
    const re = () => { const n = panel(root, back); out.replaceWith(n); };
    const lists = L(), r = R(), o = O();
    if (r.readOnly) return h('div', { class: 'panel' }, T('This ROM is open for viewing only.'));
    out.append(h('h3', {}, '✨ ' + T('New Pokémon')),
      h('p', { class: 'muted' }, T('One screen for a whole new Pokémon. Choose a picture and a name - the rest is filled in for you (stats like Pokémon of the same kind, moves like a similar Pokémon) and you can change any of it. Nothing is written until you press "Create".')));
    if (done) {
      out.append(h('div', { class: 'wizdone' },
        h('div', { class: 'row', style: { gap: '12px', alignItems: 'center' } }, PokemonTab.iconCanvas(done.sp, 64),
          h('div', {}, h('b', {}, Tf('{name} is ready (slot {sp})', { name: done.name, sp: done.sp })), h('div', { class: 'muted' }, T('Try it in a battle, or open it in the Pokémon list to change anything.')))),
        h('div', { class: 'row wrap', style: { marginTop: '10px' } },
          h('button', { class: 'primary', onclick: () => Tester.battle(done.sp) }, '⚔ ' + T('Test battle')),
          h('button', { onclick: () => { const sp = done.sp; done = null; D = null; back(sp); } }, T('Open it')),
          h('button', { onclick: () => { done = null; D = null; re(); } }, '✨ ' + T('Make another one')),
          last && last.rom === App.rom ? h('button', { onclick: () => { if (!confirm(T('Undo the new Pokémon? Changes made after it are undone too.'))) return; undo(); done = null; D = null; toast(T('Undone')); back(); } }, '↶ ' + T('Undo')) : '')));
      return out;
    }
    const sec = (title, ...kids) => h('div', { class: 'wizsec' }, h('h4', {}, T(title)), ...kids);
    const main = h('div', { class: 'wizmain' }), side = h('div', { class: 'wizside' });
    let upd = () => {};                                         // redraws the checklist
    // 1. slot
    const list = slots().filter(s => showUsed || s.free || s.light || s.sp === D.sp);
    const slotSel = h('select', { onchange: () => { D.sp = +slotSel.value; refresh(D, 'tpl'); re(); } },
      ...list.map(s => h('option', { value: s.sp }, s.sp + ': ' + s.name + (s.free ? '' : ' - ' + (s.why.length ? s.why.map(T).join(', ') : T(s.note)))))); slotSel.value = D.sp;
    const cur = slots().find(s => s.sp === D.sp);
    main.append(sec('1. Which slot it takes',
      h('div', { class: 'row wrap' }, slotSel, h('label', {}, h('input', { type: 'checkbox', checked: showUsed, onchange: e => { showUsed = e.target.checked; re(); } }), ' ' + T('show slots that are in use'))),
      h('p', { class: 'muted' }, cur && cur.free ? Tf('{name} is not in the wild, with trainers or in the story: the new Pokémon replaces it.', { name: cur.name })
        : cur && cur.light ? Tf('{name} is used only by: {why}. The new Pokémon replaces it there.', { name: cur.name, why: cur.why.map(T).join(', ') })
        : cur ? Tf('Careful: {name} is in use ({why}) - it will be replaced there too.', { name: cur.name, why: (cur.why.length ? cur.why : [cur.note]).map(T).join(', ') }) : '')));
    // 2. picture
    const pic = h('div', { class: 'row wrap', style: { gap: '14px', alignItems: 'flex-end' } });
    if (D.pic) {
      const cvs = (px, pal, w = 64, hh = 64, sc = 2) => A().spriteCanvas(px, pal, w, hh, sc);
      const ic = makeIcon(D.pic.front, D.pic.pal);
      pic.append(h('div', { class: 'piccell' }, cvs(D.pic.front, D.pic.pal), h('div', {}, T('Front'))),
        h('div', { class: 'piccell' }, cvs(D.pic.back, D.pic.pal), h('div', {}, T('Back') + (D.pic.backMade ? ' *' : ''))),
        ic ? h('div', { class: 'piccell' }, cvs(ic.px, ic.pal, 32, 32, 2), h('div', {}, T('Menu icon'))) : '');
      const shinies = h('div', { class: 'row wrap', style: { gap: '6px' } }, ...SHINY.map((s, k) => h('div', { class: 'piccell' + (D.shiny === k ? ' sel' : ''), title: T(s[0]), onclick: () => { D.shiny = k; re(); } },
        cvs(D.pic.front, shinyPal(D.pic.pal, k), 64, 64, 1), h('div', { style: { fontSize: '11px' } }, T(s[0])))));
      pic.append(h('div', {}, h('div', { class: 'muted' }, T('Shiny colours (click one)')), shinies));
    }
    const load = async file => {
      if (!file || busy) return; busy = true;
      try { const cv = await ImgTools.load(file); D.srcCv = cv; D.pic = pictures(cv, D.size); D.file = file.name; refresh(D, 'tpl'); } catch (x) { toast(x.message || String(x), 'err'); }
      busy = false; re();
    };
    main.append(sec('2. Picture',
      h('p', { class: 'muted' }, T('One picture of the Pokémon on a plain background (or a transparent PNG). If it shows the front on the left and the back on the right, both are used; otherwise the back is a mirrored copy of the front that you can redraw later. The colours are reduced to the 15 the game allows.')),
      h('div', { class: 'row wrap' },
        h('label', { class: 'btn primary' }, '🖼 ' + T(D.pic ? 'Choose another picture' : 'Choose a picture'), h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: e => load(e.target.files[0]) })),
        h('label', {}, T('Size in battle') + ' ', makeSelect2([[T('Small'), 'small'], [T('Medium'), 'medium'], [T('Big'), 'big']].map(([l, v], i) => [l, i]), ['small', 'medium', 'big'].indexOf(D.size), v => {
          D.size = ['small', 'medium', 'big'][v]; if (D.srcCv) { try { D.pic = pictures(D.srcCv, D.size); } catch (x) { toast(x.message, 'err'); } } re(); })),
        h('label', {}, h('input', { type: 'checkbox', checked: D.float, onchange: e => { D.float = e.target.checked; } }), ' ' + T('Floats in the air (the enemy one hovers)')),
        D.file ? h('span', { class: 'muted' }, D.file) : ''),
      pic));
    // 3. name, types, stats
    const nameIn = h('input', { value: D.name, dir: 'auto', maxlength: 10, style: { fontSize: '17px', width: '170px' }, oninput: () => { D.name = nameIn.value; cnt.textContent = nameIn.value.length + '/10'; upd(); } });
    const cnt = h('span', { class: 'muted' }, D.name.length + '/10');
    const typeNames = lists.types.slice(0, 18).map((t, i) => [t || TYPES[i], i]).filter(x => x[1] !== 9);
    const t1 = makeSelect2(typeNames, D.types[0], v => { const same = D.types[1] === D.types[0]; D.types[0] = v; if (same) D.types[1] = v; refresh(D, 'types'); re(); });
    const t2 = makeSelect2([[T('(only one type)'), -1], ...typeNames], D.types[1] === D.types[0] ? -1 : D.types[1], v => { D.types[1] = v < 0 ? D.types[0] : v; refresh(D, 'tpl'); re(); });
    const stageSel = makeSelect2(STAGES.map((s, i) => [T(s[1]), i]), STAGES.findIndex(s => s[0] === D.stage), v => { D.stage = STAGES[v][0]; refresh(D, 'stats'); re(); });
    const roleSel = makeSelect2(ROLES.map((s, i) => [T(s[1]), i]), ROLES.findIndex(s => s[0] === D.role), v => { D.role = ROLES[v][0]; refresh(D, 'stats'); re(); });
    const total = D.stats.reduce((a, b) => a + b, 0), avg = targetTotal(D.stage);
    const bars = h('div', { class: 'statbars' }, ...A().STATS.map((n, i) => h('div', { class: 'statbar' }, h('span', {}, T(n)),
      h('input', { type: 'number', min: 1, max: 255, value: D.stats[i], style: { width: '56px' }, onchange: e => { D.stats[i] = Math.max(1, Math.min(255, +e.target.value || 1)); refresh(D, 'tpl'); re(); } }),
      h('div', { class: 'bar' }, h('div', { style: { width: Math.min(100, D.stats[i] / 1.8) + '%', background: D.stats[i] < 50 ? '#f08030' : D.stats[i] < 90 ? '#f8d030' : D.stats[i] < 120 ? '#78c850' : '#3fa8e0' } })))));
    const abNames = lists.abilities || [];
    const abSel = k => makeSelect2(abNames.map((a, i) => [a || '#' + i, i]).filter(x => x[1] > 0), D.abil[k], v => { D.abil[k] = v; });
    main.append(sec('3. Name, type and strength',
      h('div', { class: 'row wrap' }, h('label', {}, T('Name') + ' ', nameIn), cnt, h('label', {}, T('Type') + ' ', t1), h('label', {}, T('Second type') + ' ', t2)),
      h('div', { class: 'row wrap' }, h('label', {}, T('Evolution stage') + ' ', stageSel), h('label', {}, T('Strong at') + ' ', roleSel),
        h('label', {}, T('Abilities') + ' ', abSel(0), ' ', abSel(1))),
      bars,
      h('p', { class: Math.abs(total - avg) > 60 ? 'warn' : 'muted' }, Tf('Total {t}. Pokémon of this stage in this game have about {avg}.', { t: total, avg }))));
    // 4. moves
    const tplSel = makeSelect2(lists.species.map((s, i) => [s || '#' + i, i]).filter(x => x[1] > 0 && A().valid(x[1])), D.tpl, v => { D.tpl = v; D.tplAuto = false; if (D.cryAuto !== false) D.cry = v; re(); });
    const moves = A().learnset(D.tpl);
    main.append(sec('4. Moves',
      h('div', { class: 'row wrap' }, h('label', {}, T('Learns moves like') + ' ', tplSel),
        D.tplAuto ? h('span', { class: 'muted' }, T('(chosen for you: the most similar Pokémon)')) : h('button', { onclick: () => { D.tplAuto = true; refresh(D, 'tpl'); re(); } }, T('Choose for me'))),
      h('div', { class: 'muted', style: { fontSize: '12px' } }, moves.slice(0, 20).map(m => T('Lv') + ' ' + m.lvl + ' ' + (lists.moves[m.move] || '#' + m.move)).join(' · ')),
      h('p', { class: 'muted' }, T('The level-up moves and TM / HM moves are copied; after creating you can change them in the Moves tab of the Pokémon.'))));
    // 5. evolution
    const spOpts = [[T('(none)'), 0], ...lists.species.map((s, i) => [s || '#' + i, i]).filter(x => x[1] > 0 && x[1] !== D.sp && A().valid(x[1]))];
    const lvl = (obj, key) => h('input', { type: 'number', min: 1, max: 100, value: (D[key] && D[key].lvl) || 16, style: { width: '56px' }, onchange: e => { if (D[key]) D[key].lvl = Math.max(1, Math.min(100, +e.target.value)); } });
    main.append(sec('5. Evolution',
      h('div', { class: 'row wrap' }, h('label', {}, T('Evolves from') + ' ', makeSelect2(spOpts, D.evoFrom ? D.evoFrom.sp : 0, v => { D.evoFrom = v ? { sp: v, lvl: (D.evoFrom && D.evoFrom.lvl) || 16 } : null; re(); })),
        D.evoFrom ? h('label', {}, T('at level') + ' ', lvl(D.evoFrom, 'evoFrom')) : ''),
      h('div', { class: 'row wrap' }, h('label', {}, T('Evolves into') + ' ', makeSelect2(spOpts, D.evoInto ? D.evoInto.sp : 0, v => { D.evoInto = v ? { sp: v, lvl: (D.evoInto && D.evoInto.lvl) || 32 } : null; re(); })),
        D.evoInto ? h('label', {}, T('at level') + ' ', lvl(D.evoInto, 'evoInto')) : ''),
      h('p', { class: 'muted' }, T('To make a family: create the first one, then the next one "evolves from" it.'))));
    // 6. Pokédex
    const lim = dexLimits(), dn = A().dexNum(D.sp), hasDex = A().dexEntry(D.sp) >= 0 && dn >= 1 && dn <= 386;
    const lines = dexWrap(D.text), prev = h('pre', { class: 'dexprev' + (lines.length > lim.lines ? ' bad' : ''), dir: 'auto' }, lines.join('\n') || ' ');
    const ta = h('textarea', { rows: 3, dir: 'auto', value: D.text, oninput: () => { D.text = ta.value; const l = dexWrap(D.text); prev.textContent = l.join('\n') || ' '; prev.className = 'dexprev' + (l.length > lim.lines ? ' bad' : ''); fit.textContent = Tf('{n} of {max} lines', { n: l.length, max: lim.lines }); upd(); } });
    ta.value = D.text;
    const fit = h('span', { class: 'muted' }, Tf('{n} of {max} lines', { n: lines.length, max: lim.lines }));
    const def = defaults(D);
    main.append(sec('6. Pokédex page', hasDex ? h('div', {},
      h('div', { class: 'row wrap' }, h('label', {}, T('Category') + ' ', h('input', { value: D.cat, dir: 'auto', maxlength: 11, placeholder: T('e.g. Seed'), onchange: e => { D.cat = e.target.value; } }), ' ' + T('Pokémon')),
        h('label', {}, T('Height (m)') + ' ', h('input', { type: 'number', step: 0.1, value: D.height || def.height, style: { width: '64px' }, onchange: e => { D.height = +e.target.value; } })),
        h('label', {}, T('Weight (kg)') + ' ', h('input', { type: 'number', step: 0.1, value: D.weight || def.weight, style: { width: '64px' }, onchange: e => { D.weight = +e.target.value; } }))),
      h('label', { class: 'field' }, T('What the Pokédex says about it'), ta), h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '10px' } }, prev, fit))
      : h('p', { class: 'muted' }, T('This slot has no Pokédex page (choose another slot to have one).')),
      nationalNeed(D) ? h('div', { class: 'wiznote' }, h('div', {}, T(nationalNeed(D))),
        h('label', {}, h('input', { type: 'checkbox', checked: !!D.national, onchange: e => { D.national = e.target.checked; re(); } }),
          ' ' + T('Open the whole National Pokédex from the start of the game (a small change in the game\'s code)'))) : ''));
    // 7. cry
    main.append(sec('7. Cry', canCry(D.sp)
      ? h('div', { class: 'row wrap' }, h('label', {}, T('Sounds like') + ' ', makeSelect2(lists.species.map((s, i) => [s || '#' + i, i]).filter(x => x[1] > 0 && A().valid(x[1])), D.cry || D.tpl, v => { D.cry = v; D.cryAuto = false; })),
        h('span', { class: 'muted' }, T('(hear it in the test battle)')))
      : h('p', { class: 'muted' }, T('This slot always has Unown\'s cry.'))));
    // 8. where it lives
    const hab = habitats(D.types, D.stage), inList = w => D.wild.find(x => x.g === w.g && x.n === w.n && x.kind === w.kind);
    main.append(sec('8. Where it lives (optional)',
      hab.length ? h('div', {}, ...hab.map(w => {
        const on = inList(w);
        return h('div', { class: 'row wrap', style: { gap: '6px' } },
          h('label', {}, h('input', { type: 'checkbox', checked: !!on, onchange: e => { if (e.target.checked) D.wild.push({ ...w }); else D.wild = D.wild.filter(x => x !== inList(w)); re(); } }),
            ' ' + areaName(w.g, w.n) + ' · ' + T(Wild.KINDS[w.kind].name)),
          h('span', { class: 'muted' }, w.why + ' · ' + T('levels') + ' ' + w.min + '-' + w.max),
          on ? h('span', {}, h('input', { type: 'number', min: 1, max: 50, value: on.pct, style: { width: '50px' }, onchange: e => { on.pct = Math.max(1, Math.min(50, +e.target.value)); } }), '%') : '');
      })) : h('p', { class: 'muted' }, T('No area has Pokémon of this type yet: add it later from the Pokémon\'s "Where it\'s found" tab.')),
      h('p', { class: 'muted' }, T('Areas where Pokémon of its type already live, with their levels. More areas: the "Where it\'s found" tab after creating.'))));
    // the checklist + create
    // (drawn again on its own while typing, so a click on "Create" right after typing is not lost)
    const fillSide = () => {
      const cl = checklist(D), ready = cl.every(c => !c.need || c.ok);
      side.innerHTML = '';
      side.append(h('h4', {}, T('Checklist')),
        ...cl.map(c => h('div', { class: 'wizcheck ' + (c.ok ? 'ok' : c.need ? 'need' : 'opt') }, (c.ok ? '✓ ' : c.need ? '● ' : '○ ') + T(c.label) + (c.need || c.ok ? '' : ' ' + T('(optional)')),
          c.note ? h('div', { class: 'muted', style: { fontSize: '11px' } }, T(c.note)) : '')),
        h('button', { class: 'primary', disabled: !ready, style: { width: '100%', marginTop: '10px', fontSize: '15px' }, onclick: () => {
          try { create(D); done = { sp: D.sp, name: D.name.trim(), rom: App.rom }; toast(Tf('{name} created', { name: done.name })); back(); const w = document.querySelector('.monwiz'); if (w) w.scrollIntoView({ block: 'start' }); }
          catch (x) { toast(x.message || String(x), 'err'); re(); }
        } }, '✨ ' + T('Create')),
        ready ? '' : h('p', { class: 'muted', style: { fontSize: '12px' } }, T('Fill in the ● items to create it.')));
    };
    upd = fillSide; fillSide();
    out.append(h('div', { class: 'wizcols' }, main, side));
    return out;
  }

  return { panel, api: { usage, slots, split, pictures, makeIcon, coords, statsFor, targetTotal, abilitiesFor, similar, dexLimits, dexWrap, cryId, canCry,
    habitats, cryBytes, newDraft, refresh, checklist, create, undo, read, shinyPal, SHINY, STAGES, ROLES, draft: () => D, setDraft: d => { D = d; ver = App.rom; done = null; } } };
})();
