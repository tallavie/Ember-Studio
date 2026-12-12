// Ember Studio DS: the pixel workbench for a Pokémon's battle pictures, 0.7's "Pixel editor" (js/pixelbench.js and
// js/pixeleditor.js as they are). Opened from the Pictures card of the Family board (js/ds/monboard.js).
//
// The pictures: Front, Back, Shiny front, Shiny back, and a female front or back where the Pokémon looks different as
// a female from that side (DSGfx.monRaw decides). Shiny is the same dots with the shiny palette. A picture of the game is 160 x 80: its two
// frames side by side (the game swaps them when the Pokémon comes out). Here it is 80 x 160, the first frame on top
// and the second under it, so the thumbnails show the first frame and the brighter line at 80 is where they meet.
// The first four dots of the top row stay see-through: the game takes the picture's key from that word (js/ds/gfx.js).
//
// Every stroke is in the game at once, one step in History (game.js keeps a stroke in the 11.8 MB archive as the bytes
// it changed). Undo and Redo in the workbench go through History, stroke by stroke, as in 0.7. When History moves the
// game (the Undo pill, a step in the History panel) the workbench reads the picture again.
// Import PNG uses the picture's own colours (a new palette would also have to recolour the back and the female
// pictures, which share it): change a colour by double-clicking it.
'use strict';

const DSMonPix = (() => {
  const G = () => DS.g;
  let B = null;                                        // the open workbench (PixelBench's state), or null

  // the game's 160 x 80 (frames side by side) <-> the workbench's 80 x 160 (one over the other)
  function stack(px) {
    const out = new Uint8Array(80 * 160);
    for (let y = 0; y < 80; y++) { out.set(px.subarray(y * 160, y * 160 + 80), y * 80); out.set(px.subarray(y * 160 + 80, y * 160 + 160), (80 + y) * 80); }
    return out;
  }
  function side(px) {
    const out = new Uint8Array(160 * 80);
    for (let y = 0; y < 80; y++) { out.set(px.subarray(y * 80, y * 80 + 80), y * 160); out.set(px.subarray((80 + y) * 80, (81 + y) * 80), y * 160 + 80); }
    return out;
  }
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  const name = sp => { const g = G(); return (g && g.species[sp]) || '#' + sp; };

  // the pictures of one Pokémon, as PixelBench wants them
  function pictures(sp) {
    const g = G(), out = [];
    for (const female of [false, true]) for (const shiny of [false, true]) for (const back of [false, true]) {
      if (!DSGfx.monRaw(g, sp, { back, female })) continue;
      const kind = (back ? 'back' : 'front') + (female ? 'F' : '');
      const label = (shiny ? 'Shiny ' : '') + (female ? 'female ' : '') + (back ? 'back' : 'front');
      out.push({ k: kind + (shiny ? 'S' : ''), kind, set: shiny ? 'shiny' : 'normal', ground: true, back, female, shiny,
        label: label[0].toUpperCase() + label.slice(1),
        read: () => { if (G() !== g) return null; const r = DSGfx.monRaw(g, sp, { back, female }); return r && { px: stack(r.px), pal: shiny ? r.shinyPal : r.pal, w: 80, h: 160 }; },
        write: (px, pal) => { if (G() !== g) throw new Error('Another game is open now: this picture was not written'); DSGfx.monWrite(g, sp, { back, female }, side(px), pal, shiny); } });
    }
    // Front, Back, Shiny front, Shiny back (as 0.7), then the female ones
    return out.sort((a, b) => (a.female - b.female) || (a.shiny - b.shiny) || (a.back - b.back));
  }

  // the two frames as the game shows them (side by side, at their size), following the strokes
  function battleCard(p, ed) {
    const cv = h('canvas', { class: 'pixel ds-pb-frames', width: 160, height: 80 });
    const draw = () => cv.getContext('2d').putImageData(Gfx.toImageData(side(ed.px), 160, 80, ed.pal, true), 0, 0);
    draw(); ed.onChange(draw);
    return Workbench.card('In battle', T('the two frames'), h('div', { class: 'ds-pb-battle' + (p.back ? ' back' : '') }, cv),
      h('div', { class: 'wb-hint' }, T(p.back ? 'The back, as your Pokémon shows it. The game swaps the two frames when it comes out.' : 'The front, as the other side shows it. The game swaps the two frames when it comes out.')));
  }

  // a picture file -> this picture (both frames), in its own colours; one step in History
  async function importPicture(sp, p, file) {
    try {
      const d = p.read(); if (!d) return false;
      // 80 × 160 (what Export PNG gives) is the two frames dot for dot, each dot taken to its nearest colour; any other
      // size goes through the import window and becomes both frames
      let px = null, both = false;
      try { const cv = await ImgTools.load(file); if (cv.width === 80 && cv.height === 160) { px = ImgTools.quantize(ImgTools.data(cv), d.pal, 1); both = true; } } catch (e) { /* the import window says what is wrong */ }
      if (!px) {
        const res = await PixelImport.open(file, { w: 80, h: 80, pal: d.pal, transparent: true, allowNew: false, ground: true });
        if (!res) return false;
        px = new Uint8Array(80 * 160); px.set(res.px.subarray(0, 6400)); px.set(res.px.subarray(0, 6400), 6400);
      }
      History.step('Pokémon · ' + name(sp) + ': ' + T(p.label) + ' · ' + T('Import PNG'), () => p.write(px, d.pal));
      toast(T(both ? 'Imported as the two frames, in the picture\'s own colours' : 'Imported as both frames, in the picture\'s own colours'));
      return true;
    } catch (x) { toast(x.message, 'err'); return false; }
  }

  // History moved the game while the workbench is open: read the picture again (the strokes made here leave the game
  // as the editor has it, so they do not reload it)
  const watched = new WeakSet();
  function watch(g) {
    if (watched.has(g)) return; watched.add(g);
    g.onChange(() => {
      if (!B) return;
      if (!B.ed || !B.cur || !B.ed.el || !B.ed.el.isConnected) { B = null; return; }   // closed without onClose (another workbench, a new screen)
      if (G() !== g) return;
      let d = null; try { d = B.cur.read(); } catch (e) { console.error(e); }
      if (!d) { Workbench.close(); return; }
      if (!same(d.px, B.ed.px) || !same(d.pal, B.ed.pal)) B.reload();
    });
  }

  // open the workbench on one picture: k = 'front' | 'back' | 'frontS' | 'backS' | 'frontF' …
  function open(sp, k = 'front') {
    const g = G(); if (!g || typeof PixelBench === 'undefined') return null;
    let pics;
    try { pics = pictures(sp); } catch (e) { toast(e.message, 'err'); return null; }
    if (!pics.length) { toast(T('This picture was not found in the game.'), 'err'); return null; }
    watch(g);
    const nm = name(sp);
    B = PixelBench.open({
      back: 'Pokémon', file: nm, thing: { name: nm, pic: DSGfx.iconCanvas(sp, 24) },
      pictures: pics, cur: [k, k.replace('F', ''), pics[0].k].find(x => pics.some(p => p.k === x)),   // a female picture only one side has: the other side's picture
      label: p => 'Pokémon · ' + nm + ': ' + T(p.label),
      sets: [['normal', 'Normal'], ['shiny', 'Shiny']],
      notes: [['First colour', 'see-through in the game'], ['Front and back', 'share these colours'], ['Top left', 'its first four dots stay see-through']],
      importNote: '80 × 80, see-through around it: it becomes both frames. 80 × 160 (what Export PNG gives) comes back as its two frames. In this picture\'s colours (double-click a colour to change it).',
      stripNote: 'Each picture is its two frames, the first on top; the game swaps them when the Pokémon comes out',
      importPNG: async p => { const f = await ImgTools.pick(); return f ? importPicture(sp, p, f) : false; },
      side: (p, ed) => [battleCard(p, ed)],
      onClose: () => { B = null; DS.show('pokemon'); },
    });
    return B;
  }

  // ---------- the menu icon: a workbench of its own, as 0.7 keeps it apart from the battle pictures ----------
  // 32 × 64: its two frames, the first on top. Its colours are one of the 3 palettes every icon shares: they are not
  // changed here; the icon picks another of the three (a byte in the game code: Platinum).
  // the forms with an icon of their own (DSGfx.FORM_ICONS): their names, the first being the base form's
  const FORMS = { 201: ['A', ...'BCDEFGHIJKLMNOPQRSTUVWXYZ!?'], 386: ['Normal', 'Attack', 'Defense', 'Speed'], 412: ['Plant Cloak', 'Sandy Cloak', 'Trash Cloak'],
    413: ['Plant Cloak', 'Sandy Cloak', 'Trash Cloak'], 422: ['West Sea', 'East Sea'], 423: ['West Sea', 'East Sea'], 487: ['Altered', 'Origin'], 492: ['Land', 'Sky'],
    479: ['Rotom', 'Heat', 'Wash', 'Frost', 'Fan', 'Mow'], 351: ['Normal', 'Sunny', 'Rainy', 'Snowy'], 421: ['Overcast', 'Sunshine'] };
  function iconPictures(sp) {
    const g = G(), t = DSGfx.FORM_ICONS[sp] || (g.key !== 'pt' && DSGfx.FORM_ICONS_HGSS[sp]), names = FORMS[sp] || [];
    const out = [];
    for (let f = 0; f <= (t ? t[1] : 0); f++) { const p = iconPicture(sp, f, t ? 'Menu icon · ' + (names[f] || 'form ' + f) : 'Menu icon'); if (p.read()) out.push(p); }
    return out;
  }
  // each icon its own set: a form may use another of the three palettes
  function iconPicture(sp, f = 0, label = 'Menu icon') {
    const g = G(), n = DSGfx.iconNumber(g, sp, f);
    return { k: f ? 'icon' + f : 'icon', kind: 'icon', set: 'i' + n, label, ground: false, n,
      read: () => { if (G() !== g) return null; const r = DSGfx.iconRaw(g, n); return r && { px: r.px, pal: r.pal, w: 32, h: 64 }; },
      write: px => { if (G() !== g) throw new Error('Another game is open now: this picture was not written'); DSGfx.iconWrite(g, n, px); } };
  }
  function iconCard(sp, p, ed) {
    const g = G(), r = DSGfx.iconRaw(g, p.n), nm = name(sp);
    // no double-click on a colour: the three palettes belong to every icon
    ed.parts.swatches.addEventListener('dblclick', e => { e.stopPropagation(); toast(T('These colours are shared by every Pokémon icon: pick one of the three palettes instead')); }, true);
    requestAnimationFrame(() => { const t = ed.parts.swatches.nextElementSibling; if (t && t.classList.contains('wb-hint')) t.textContent = T('Click a colour to draw with it.'); });
    const can = r && r.palFound && g.arm9Writable;
    const all = r ? DSGfx.nclr(DSGfx.narc(g.img, DSGfx.GAMES[g.key].icons).files[0]) : [];
    const strip = k => { const c = h('canvas', { class: 'pixel ds-pb-ipal', width: 16, height: 1 }), id = c.getContext('2d').createImageData(16, 1);
      for (let i = 0; i < 16; i++) { const v = all[k * 16 + i] || 0, c5 = x => (x << 3) | (x >> 2); id.data.set([c5(v & 31), c5(v >> 5 & 31), c5(v >> 10 & 31), i ? 255 : 0], i * 4); }
      c.getContext('2d').putImageData(id, 0, 0); return c; };
    const pals = h('div', { class: 'ds-pb-ipals' }, ...[0, 1, 2].map(k => h('button', { class: 'fr-btn' + (r && r.pn === k ? ' on' : ''), disabled: !can || null,
      title: T(can ? 'Draw this icon with these colours' : 'Not in this game'),
      onclick: () => History.step('Pokémon · ' + nm + ': ' + T(p.label) + ' · ' + T('palette') + ' ' + k, () => DSGfx.iconPalSet(g, p.n, k)) }, h('b', {}, String(k)), strip(k))));
    const cv = h('canvas', { class: 'pixel ds-pb-menu', width: 64, height: 32 });
    const draw = () => { const both = new Uint8Array(64 * 32); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { both[y * 64 + x] = ed.px[y * 32 + x]; both[y * 64 + 32 + x] = ed.px[(32 + y) * 32 + x]; }
      cv.getContext('2d').putImageData(Gfx.toImageData(both, 64, 32, ed.pal, true), 0, 0); };
    draw(); ed.onChange(draw);
    return Workbench.card('Palette', T('one of the three every icon shares'), pals,
      h('div', { class: 'wb-hint' }, T(!r || !r.palFound ? 'The palette table was not found in the game code: the colours shown may not be the ones the game uses.'
        : g.arm9Writable ? 'The palette is a byte in the game code; the colours themselves are the same for every icon.'
        : 'HeartGold and SoulSilver keep this in their packed game code: picking another palette is not switched on yet.')),
      h('div', { class: 'ds-pb-field' }, cv), h('div', { class: 'wb-hint' }, T('In the menu: the two frames, side by side')));
  }
  async function importIcon(sp, p, file) {
    try {
      const d = p.read(); if (!d) return false;
      let px = null;
      try { const cv = await ImgTools.load(file); if (cv.width === 32 && cv.height === 64) px = ImgTools.quantize(ImgTools.data(cv), d.pal, 1); } catch (e) { /* the import window says what is wrong */ }
      if (!px) {
        const res = await PixelImport.open(file, { w: 32, h: 32, pal: d.pal, transparent: true, allowNew: false, ground: false });
        if (!res) return false;
        px = new Uint8Array(32 * 64); px.set(res.px.subarray(0, 1024)); px.set(res.px.subarray(0, 1024), 1024);
      }
      History.step('Pokémon · ' + name(sp) + ': ' + T(p.label) + ' · ' + T('Import PNG'), () => p.write(px));
      toast(T('Imported, in the icon\'s own colours'));
      return true;
    } catch (x) { toast(x.message, 'err'); return false; }
  }
  function openIcon(sp, k = 'icon') {
    const g = G(); if (!g || typeof PixelBench === 'undefined') return null;
    const pics = iconPictures(sp); if (!pics.length) { toast(T('This picture was not found in the game.'), 'err'); return null; }
    watch(g);
    const nm = name(sp);
    B = PixelBench.open({
      back: 'Pokémon', file: nm, thing: { name: nm, pic: DSGfx.iconCanvas(sp, 24) },
      pictures: pics, cur: pics.some(p => p.k === k) ? k : pics[0].k,
      label: p => 'Pokémon · ' + nm + ': ' + T(p.label),
      notes: [['First colour', 'see-through in the game'], ['These colours', 'every icon shares them: pick a palette below']],
      importNote: '32 × 32: it becomes both frames. 32 × 64 (what Export PNG gives) comes back as its two frames. In the icon\'s colours.',
      stripNote: 'The two frames, the first on top; the menu moves between them',
      importPNG: async q => { const f = await ImgTools.pick(); return f ? importIcon(sp, q, f) : false; },
      side: (q, ed) => [iconCard(sp, q, ed)],
      onClose: () => { B = null; DS.show('pokemon'); },
    });
    return B;
  }

  // another screen (a top-bar tab): the workbench goes quietly, as 0.7's App.show closes it
  function close() { if (B && B.ed && B.ed.el && B.ed.el.isConnected) Workbench.close(true); B = null; }

  return { open, openIcon, close, pictures, stack, side, get on() { return !!(B && B.ed && B.ed.el && B.ed.el.isConnected); } };
})();
