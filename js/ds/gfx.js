// Ember Studio DS: the pictures of the game, read from the ROM when they are shown (also runs in node for the tests).
// Nothing here is kept in the editor: every picture comes from the user's own ROM. Read only in this version.
//
//   battle pictures  Platinum poketool/pokegra/pl_pokegra.narc, HGSS a/0/0/4: 6 files a species, [female back,
//                    male back, female front, male front, palette, shiny palette]. Each picture is 160x80, 4 bits a
//                    pixel, in rows (not tiles): two 80x80 frames side by side. A Pokémon of one gender (or none) has
//                    the other gender's files empty.
//   menu icons       Platinum poketool/icongra/pl_poke_icon.narc, HGSS a/0/2/0: one palette file (3 palettes are
//                    used), then from file 7 one icon a number (species 0..493, the eggs, then the forms): 32x64 in
//                    8x8 tiles, two 32x32 frames. Which palette each icon uses is a byte table in the game code (arm9),
//                    found when it is needed (HGSS keep their arm9 packed: unpacked here, see arm9()). A form of
//                    Deoxys, Unown, Burmy, Wormadam, Shellos, Gastrodon, Giratina, Shaymin and Rotom (HGSS: also
//                    Castform and Cherrim) has its own icon, see FORM_ICONS.
//   animation        Platinum poketool/poke_edit/pl_poke_data.narc, HGSS a/1/8/0: one file, 89 bytes a species: front
//                    then back, each [cry delay, move, start delay, 10 steps of (frame, ticks - 1, x, unused)]; a frame
//                    of -1 ends, -2 or less goes back to step (-frame - 2) until it was reached "ticks" times. A tick
//                    is 1/30 s. The preview plays the frame changes and the x shifts (not "move": another animation the game
//                    picks by that number).
//   trainer classes  Platinum poketool/trgra/trfgra.narc, HGSS a/0/5/8: 5 files a class; the picture shown is file 4,
//                    the flat "scan" picture (160x80 in rows, the left 80x80 is used), with the palette of file 1.
//                    The battle itself builds the trainer from file 0's tiles with the cells and animation of files
//                    2 and 3, so the pose there can differ (seen in melonDS: Platinum's Barry, class 63).
//   The pixels of battle and trainer pictures are scrambled: each 16-bit word is XORed with a number that changes
//   word by word (x = x * 0x41C64E6D + 0x6073). Forward ('f'): it starts from the first word and walks to the end
//   (Pokémon of the three games, Platinum's trainers). Backward ('b'): from the last word to the first (trainers of
//   HeartGold and SoulSilver). Which archive uses which is fixed below; tests/ds/gfx.js checks it against every file.
//
// Use (the trainers screen and others):
//   DSGfx.iconCanvas(species, 32, form)       a menu icon (32x32), as a <canvas>; form 0 or one without an icon of
//                                             its own shows the species' icon
//   DSGfx.trainerCanvas(trainerClass, 80)     a trainer class's picture (80x80, the scan picture)
//   DSGfx.monCanvas(species, { back, shiny, female, size })
// They draw from the game open in DS (DS.g). A picture that cannot be read gives an empty canvas, never an error.
//   DSGfx.trainerPic(g, cls), DSGfx.monIcon(g, species, form), DSGfx.monPic(g, species, form)
//                                             the same for a given game, at the game's size; null when there is no
//                                             picture (the names the trainers screen calls)
'use strict';

const DSGfx = (() => {
  const N = typeof NDS !== 'undefined' ? NDS : require('./nds.js');
  const { u16, u32 } = N;

  // ---------- where the pictures are ----------
  const PT = {
    mons: 'poketool/pokegra/pl_pokegra.narc', icons: 'poketool/icongra/pl_poke_icon.narc', trainers: 'poketool/trgra/trfgra.narc',
    anim: 'poketool/poke_edit/pl_poke_data.narc',
    scramble: { mons: 'f', trainers: 'f' }, iconPalAt: 0xF0780,      // where Platinum (Rev 1) keeps the icon palette table: a hint, checked
  };
  const HGSS = {
    mons: 'a/0/0/4', icons: 'a/0/2/0', trainers: 'a/0/5/8', anim: 'a/1/8/0',
    scramble: { mons: 'f', trainers: 'b' }, iconPalAt: 0xFFC10,      // in the unpacked arm9
  };
  const GAMES = { pt: PT, hg: HGSS, ss: HGSS };
  const SPECIES = 494;                                    // 0..493 (0 is no Pokémon: its pictures are noise)
  const ICON0 = 7;                                        // the first icon file; icons 494 and 495 are the two eggs

  // ---------- the file formats ----------
  const tag = (a, o) => String.fromCharCode(a[o], a[o + 1], a[o + 2], a[o + 3]);
  // NCGR (RGCN): the pixels. -> { tw, th (in 8x8 tiles; 0xFFFF when the game sizes it itself), bpp, rows, data }
  function ncgr(a) {
    if (!a || a.length < 0x30 || tag(a, 0) !== 'RGCN') throw new Error('Not a picture (NCGR)');
    const s = u16(a, 12);
    if (tag(a, s) !== 'RAHC') throw new Error('NCGR without its pixels');
    const size = u32(a, s + 24), at = s + 8 + u32(a, s + 28);
    if (at + size > a.length) throw new Error('NCGR shorter than it says');
    return { th: u16(a, s + 8), tw: u16(a, s + 10), bpp: u32(a, s + 12) === 4 ? 8 : 4, rows: u32(a, s + 20) === 1, data: a.subarray(at, at + size) };
  }
  // NCLR (RLCN): the colours, BGR555 (a file may say it is longer than it is: what is there is read)
  function nclr(a) {
    if (!a || a.length < 0x28 || tag(a, 0) !== 'RLCN') throw new Error('Not a palette (NCLR)');
    const s = u16(a, 12);
    if (tag(a, s) !== 'TTLP') throw new Error('NCLR without its colours');
    const at = s + 8 + u32(a, s + 20), n = Math.max(0, Math.min(u32(a, s + 16), a.length - at) >> 1);
    const out = new Uint16Array(n);
    for (let i = 0; i < n; i++) out[i] = u16(a, at + i * 2);
    return out;
  }
  // BGR555 -> RGBA (as a little-endian Uint32 for ImageData); index 0 of every palette is see-through
  const c5 = v => (v << 3) | (v >> 2);
  function rgba(colors, from = 0) {
    const out = new Uint32Array(16);
    for (let i = 1; i < 16; i++) { const v = colors[from + i] || 0; out[i] = (0xFF000000 | c5(v >> 10 & 31) << 16 | c5(v >> 5 & 31) << 8 | c5(v & 31)) >>> 0; }
    return out;
  }
  // the scrambled pixels -> plain (a new array): mode 'f' forward from the first word, 'b' backward from the last
  function unscramble(data, mode) {
    const out = data.slice(), n = out.length >> 1;
    if (!n || (mode !== 'f' && mode !== 'b')) return out;
    let x = mode === 'f' ? u16(out, 0) : u16(out, (n - 1) * 2);
    for (let k = 0; k < n; k++) {
      const i = (mode === 'f' ? k : n - 1 - k) * 2, v = (out[i] | out[i + 1] << 8) ^ (x & 0xFFFF);
      out[i] = v & 255; out[i + 1] = v >> 8;
      x = (Math.imul(x, 0x41C64E6D) + 0x6073) >>> 0;
    }
    return out;
  }
  // 4 bits a pixel -> one byte a pixel. rows: in rows of w pixels; else 8x8 tiles, tw tiles a row
  function pixels(data, w, h, rows, tw) {
    const px = new Uint8Array(w * h);
    if (rows) { for (let i = 0; i < w * h && (i >> 1) < data.length; i++) { const b = data[i >> 1]; px[i] = i & 1 ? b >> 4 : b & 15; } return px; }
    for (let t = 0; t * 32 < data.length; t++) {
      const x0 = (t % tw) * 8, y0 = Math.floor(t / tw) * 8; if (y0 >= h) break;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x += 2) { const b = data[t * 32 + y * 4 + (x >> 1)]; px[(y0 + y) * w + x0 + x] = b & 15; px[(y0 + y) * w + x0 + x + 1] = b >> 4; }
    }
    return px;
  }
  // the left (frame 0) or right (frame 1) half of a two-frame picture
  function crop(px, w, x0, y0, cw, ch) {
    const out = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++) out.set(px.subarray((y0 + y) * w + x0, (y0 + y) * w + x0 + cw), y * cw);
    return out;
  }

  // ---------- the game code (arm9), unpacked when it is packed (HeartGold / SoulSilver) ----------
  // The module params at the end of the start-up code: [.., compressed end (RAM address), sdk, 0xDEC00621, 0x2106C0DE].
  // A packed arm9 is backward LZ ("BLZ"): its last 8 bytes say how long the packed part is, how long its footer is and
  // how much bigger it gets; it is read from the end to the start.
  function blz(a, end) {
    const lh = u32(a, end - 8), grow = u32(a, end - 4), foot = lh >>> 24, packed = lh & 0xFFFFFF;
    if (packed > end || foot > packed || foot < 8) throw new Error('BLZ footer does not fit');
    const out = new Uint8Array(end + grow);
    out.set(a.subarray(0, end));
    let s = end - foot, d = end + grow;
    const stop = end - packed;
    while (s > stop) {
      let f = a[--s];
      for (let i = 0; i < 8 && s > stop; i++, f <<= 1) {
        if (f & 0x80) {
          const v = a[--s] << 8 | a[--s], len = (v >> 12) + 3, back = (v & 0xFFF) + 3;
          if (d - len < stop || d - 1 + back >= out.length) throw new Error('BLZ copy outside the code');
          for (let j = 0; j < len; j++, d--) out[d - 1] = out[d - 1 + back];
        } else out[--d] = a[--s];
      }
    }
    if (d !== stop) throw new Error('BLZ did not end where its footer says');
    return out;
  }
  function arm9(img) {
    const st = S(img);
    // once the shared arm9 code of the ds-items branch is merged (img.arm9Code(): unpacked, the edited copy or the
    // original), read through it; until then, the game code as it is in the ROM, unpacked here
    if (typeof img.arm9Code === 'function') {
      const u8 = img.arm9Code();
      if (!st.arm9 || st.arm9.u8 !== u8) st.arm9 = { u8, packed: !!img.codePacked };
      return st.arm9;
    }
    if (st.arm9Raw) { if (st.arm9Raw.error) throw st.arm9Raw.error; return st.arm9Raw; }   // a failed unpack is not tried again
    const a = img.u8.subarray(img.arm9.off, img.arm9.off + img.arm9.size);
    let out = { u8: a, packed: false };
    for (let i = 0; i + 8 <= Math.min(a.length, 0x8000); i += 4) {
      if (u32(a, i) !== 0xDEC00621 || u32(a, i + 4) !== 0x2106C0DE) continue;
      const end = u32(a, i - 8);                        // compressed static end, as a RAM address; 0 = not packed
      if (end) { try { out = { u8: blz(a, end - img.arm9.ram), packed: true }; } catch (err) { st.arm9Raw = { error: err }; throw err; } }
      break;
    }
    return (st.arm9Raw = out);
  }

  // ---------- reading once ----------
  // Everything read is kept per ROM (two games open one after the other never mix) and per state of each file: an
  // edited file is a new object in img.overrides, so a change (or its Undo) reads again by itself.
  const store = new WeakMap();
  function S(img) { let s = store.get(img); if (!s) store.set(img, s = { orig: new Map(), edited: new WeakMap() }); return s; }
  function narc(img, path) {
    const id = img.id(path); if (id < 0) return null;
    const s = S(img), over = img.overrides.get(id);
    let e = over ? s.edited.get(over) : s.orig.get(id);
    if (!e) {
      e = { files: null, pics: new Map() };
      try { e.files = N.NARC.parse(img.file(id)).files; } catch (err) { warn(path + ': ' + err.message); }
      if (over) s.edited.set(over, e); else s.orig.set(id, e);
    }
    return e;
  }
  const warned = new Set();
  function warn(m) { if (!warned.has(m)) { warned.add(m); if (typeof console !== 'undefined') console.warn('Ember Studio DS pictures: ' + m); } }
  // one picture: file px (scrambled with mode), its palette file pal (palette number pn), cut to the frame
  function picture(img, path, px, pal, o) {
    const e = narc(img, path); if (!e || !e.files) return null;
    const key = [px, pal, o.pn || 0, o.mode || '', o.frame || 0, o.kind].join(',');
    if (e.pics.has(key)) return e.pics.get(key);
    let pic = null;
    try {
      const f = e.files[px];
      if (f && f.length) {
        const c = ncgr(f), colors = nclr(e.files[pal]);
        if (c.bpp !== 4) throw new Error('not 16 colours');
        const data = o.mode ? unscramble(c.data, o.mode) : c.data;
        if (o.kind === 'icon') {                          // 32x64 in tiles, 4 a row: frame 0 on top
          const all = pixels(data, 32, 64, false, 4);
          pic = { w: 32, h: 32, px: crop(all, 32, 0, (o.frame ? 32 : 0), 32, 32), pal: rgba(colors, (o.pn || 0) * 16) };
        } else {                                          // 160x80 in rows: frame 0 on the left
          const w = c.tw * 8, h = c.th * 8;
          if (!c.rows || w !== 160 || h !== 80) throw new Error('picture of ' + w + 'x' + h);
          const all = pixels(data, w, h, true);
          pic = { w: 80, h: 80, px: crop(all, w, o.frame ? 80 : 0, 0, 80, 80), pal: rgba(colors, 0) };
        }
      }
    } catch (err) { warn(path + ' #' + px + ': ' + err.message); pic = null; }
    e.pics.set(key, pic);
    return pic;
  }

  // ---------- Pokémon ----------
  // o: { back, shiny, female, form, frame }. A Pokémon of one gender shows the one it has. Forms are not read in this
  // version: a form asks for the base picture and says so (fallback: true).
  function mon(g, sp, o = {}) {
    const P = GAMES[g.key]; if (!P || !(sp > 0 && sp < SPECIES)) return null;
    const e = narc(g.img, P.mons); if (!e || !e.files) return null;
    const b = sp * 6 + (o.back ? 0 : 2), has = i => !!(e.files[i] && e.files[i].length);
    const px = o.female && has(b) ? b : has(b + 1) ? b + 1 : b;
    const pic = picture(g.img, P.mons, px, sp * 6 + (o.shiny ? 5 : 4), { mode: P.scramble.mons, frame: o.frame });
    return pic && o.form ? Object.assign({}, pic, { form: 0, fallback: true }) : pic;
  }
  // How the two frames of a battle picture are played when the Pokémon comes out (its summary, a battle): one file
  // (Platinum poketool/poke_edit/pl_poke_data.narc, HGSS a/1/8/0) of 89 bytes a species: front, then back, each
  // [u8 cry delay, u8 movement (the squash / hop scripts of pokeanime: not played here), u8 delay before it starts, then
  // 10 steps of (s8 frame, u8 time, s8 x shift, s8 y (not used by the game))], then 3 bytes for the shadow. A step is
  // shown for time + 1 ticks of the game (about 30 a second). Frame -1 ends (back to frame 0, no shift); -2 and below
  // go back to step (-frame - 2) until that step has been reached `time` times in all.
  // -> { delay, move, steps: [{ frame, ticks, x }] } or null
  const s8 = v => v > 127 ? v - 256 : v;
  function animation(g, sp, back) {
    const P = GAMES[g.key]; if (!P || !(sp > 0 && sp < SPECIES)) return null;
    const e = narc(g.img, P.anim), a = e && e.files && e.files[0];
    if (!a || a.length < (sp + 1) * 89) return null;
    const r = sp * 89 + (back ? 43 : 0), steps = [], seen = {};
    for (let i = 0, n = 0; i < 10 && n < 100; n++) {
      const o = r + 3 + i * 4, f = s8(a[o]), t = a[o + 1];
      if (f === -1) break;
      if (f <= -2) { seen[i] = (seen[i] || 0) + 1; if (!t || seen[i] >= t) { seen[i] = 0; i++; } else i = Math.min(9, -f - 2); continue; }
      steps.push({ frame: f > 1 ? 0 : f, ticks: t + 1, x: s8(a[o + 2]) }); i++;
    }
    return steps.length ? { delay: a[r + 2], move: a[r + 1], steps } : null;
  }

  // does this Pokémon look different as a female (its own female pictures, not the male ones again)?
  // the two pictures the animation swaps: a second frame with no pixels (Unown, Burmy and Wormadam keep theirs with
  // the forms) is the first one again, so the picture does not vanish while it plays
  function animFrames(g, sp, o = {}) {
    const f0 = mon(g, sp, Object.assign({}, o, { frame: 0 })), f1 = mon(g, sp, Object.assign({}, o, { frame: 1 }));
    return [f0, f1 && f1.px.some(v => v) ? f1 : f0];
  }
  function hasFemale(g, sp) {
    const P = GAMES[g.key]; if (!P || !(sp > 0 && sp < SPECIES)) return false;
    const e = narc(g.img, P.mons); if (!e || !e.files) return false;
    const k = 'female' + sp; if (e.pics.has(k)) return e.pics.get(k);
    const f = e.files[sp * 6 + 2], m = e.files[sp * 6 + 3];
    const r = !!(f && m && f.length && m.length && (f.length !== m.length || f.some((v, i) => v !== m[i])));
    e.pics.set(k, r); return r;
  }

  // ---------- menu icons ----------
  // the palette of each icon: a byte table in the game code, one byte 0-2 an icon. The address of the three US games
  // is a hint, checked (see findIconPals); if it does not hold, the code is searched for the start the games have (no
  // Pokémon, the Bulbasaur, Charmander and Squirtle lines); if that is not there either, every icon gets palette 0.
  const PAL_START = [0, 1, 1, 1, 0, 0, 0, 0, 2, 2];
  // code a, n icons, the hint -> where the table starts, or -1
  function findIconPals(a, n, hint) {
    if (!(n > PAL_START.length)) return -1;
    // strict (searching the whole code): the start of the games; at the hint each of the 3 palettes is used by at least
    // a twentieth of the icons instead (so an edited value at the start does not lose the table; zeros do not pass)
    const ok = (at, strict) => {
      if (!(at >= 0) || at + n > a.length) return false;
      if (strict) for (let k = 0; k < PAL_START.length; k++) if (a[at + k] !== PAL_START[k]) return false;
      const use = [0, 0, 0];
      for (let k = 0; k < n; k++) { const v = a[at + k]; if (v > 2) return false; use[v]++; }
      return strict || use.every(u => u >= n / 20);
    };
    if (ok(hint, false)) return hint;
    for (let i = 0; i + n <= a.length; i++) if (a[i] === 0 && a[i + 1] === 1 && ok(i, true)) return i;
    return -1;
  }
  function iconPals(g) {
    const P = GAMES[g.key], st = S(g.img); if (!P) return null;
    let a = null, out = null;
    try { a = arm9(g.img).u8; } catch (err) { warn('icon palettes: ' + err.message); }
    if (st.iconPals !== undefined && st.iconPalsOf === a) return st.iconPals;     // read again only for other code
    try {
      const e = narc(g.img, P.icons), n = e && e.files ? e.files.length - ICON0 : 0, at = a ? findIconPals(a, n, P.iconPalAt) : -1;
      if (at >= 0) out = { at, pals: a.slice(at, at + n) }; else if (a) warn('the icon palette table was not found: icons use palette 0');
    } catch (err) { warn('icon palettes: ' + err.message); }
    st.iconPalsOf = a;
    return (st.iconPals = out);
  }
  // icon number: species 1..493 as they are, 494 the egg, 495 the Manaphy egg, then the forms. A form f (1, 2, ...) of
  // these species is icon base + f - 1 (as the games pick them); any other form, or one past the last, shows the
  // species' own icon, as in the game (Castform, Cherrim and Arceus have one icon; HeartGold and SoulSilver add icons
  // for Castform's and Cherrim's battle forms).
  const FORM_ICONS = { 386: [496, 3], 201: [500, 27], 412: [527, 2], 413: [529, 2], 422: [531, 1], 423: [532, 1], 487: [533, 1], 492: [534, 1], 479: [535, 5] };
  const FORM_ICONS_HGSS = { 351: [540, 3], 421: [543, 1] };
  function iconNumber(g, sp, form) {
    const t = form > 0 && (FORM_ICONS[sp] || (g.key !== 'pt' && FORM_ICONS_HGSS[sp]));
    return t && form <= t[1] ? t[0] + form - 1 : sp;
  }
  function icon(g, sp, o = {}) {
    const P = GAMES[g.key]; if (!P) return null;
    const e = narc(g.img, P.icons), count = e && e.files ? e.files.length - ICON0 : 0;
    const n = o.egg ? (sp === 490 ? 495 : 494) : sp > 0 && sp < SPECIES ? iconNumber(g, sp, o.form | 0) : -1;
    if (!(n > 0 && n < count)) return null;
    const t = iconPals(g), pn = t ? t.pals[n] : 0;
    const pic = picture(g.img, P.icons, ICON0 + n, 0, { kind: 'icon', pn, frame: o.frame });
    return pic && !t ? Object.assign({}, pic, { fallback: true }) : pic;
  }

  // ---------- trainer classes ----------
  function trainer(g, cls, o = {}) {
    const P = GAMES[g.key]; if (!P || !(cls >= 0)) return null;
    const e = narc(g.img, P.trainers); if (!e || !e.files || cls * 5 + 4 >= e.files.length) return null;
    return picture(g.img, P.trainers, cls * 5 + 4, cls * 5 + 1, { mode: P.scramble.trainers, frame: o.frame });
  }
  function trainerCount(g) { const P = GAMES[g.key], e = P && narc(g.img, P.trainers); return e && e.files ? Math.floor(e.files.length / 5) : 0; }

  // ---------- on the page ----------
  // a picture -> RGBA bytes (index 0 see-through)
  function toRGBA(pic) {
    const out = new Uint32Array(pic.w * pic.h);
    for (let i = 0; i < out.length; i++) out[i] = pic.px[i] ? pic.pal[pic.px[i]] : 0;
    return new Uint8ClampedArray(out.buffer);
  }
  const imgData = new WeakMap();
  function dataOf(pic) { let d = imgData.get(pic); if (!d) { d = new ImageData(toRGBA(pic), pic.w, pic.h); imgData.set(pic, d); } return d; }
  // a <canvas> of the picture, size = its width on the page (pixels stay sharp); no picture: an empty one, same size
  function canvas(pic, size, cls) {
    const w = pic ? pic.w : 1, hgt = pic ? pic.h : 1, c = document.createElement('canvas');
    c.width = w; c.height = hgt; c.className = 'pixel ds-pic' + (cls ? ' ' + cls : '') + (pic ? '' : ' none');
    if (size) { c.style.width = size + 'px'; c.style.height = Math.round(size * hgt / w) + 'px'; }
    if (pic) c.getContext('2d').putImageData(dataOf(pic), 0, 0);
    return c;
  }
  // Plays a Pokémon's animation on its canvas c (shown `scale` times bigger): after the game's delay the steps, then
  // back to frame 0; again after a rest while the canvas is on the page (once, on a click, if the system asks for less
  // motion). A click plays it from the start.
  const TICK = 1000 / 30;                                 // a tick of the game's main loop (two screen frames)
  function player(c, f0, f1, an, scale) {
    if (!an || !f0) return;
    const ctx = c.getContext('2d'), frames = [dataOf(f0), f1 ? dataOf(f1) : dataOf(f0)];
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let timer = null, run = 0;
    const show = (f, x) => { ctx.putImageData(frames[f] || frames[0], 0, 0); c.style.transform = x ? 'translateX(' + x * scale + 'px)' : ''; };
    const play = auto => {
      const my = ++run; clearTimeout(timer); let k = -1;
      const next = () => {
        if (my !== run || !c.isConnected) return;
        if (++k >= an.steps.length) { show(0, 0); if (!calm) timer = setTimeout(() => play(true), 2400); return; }
        const s = an.steps[k]; show(s.frame, s.x); timer = setTimeout(next, s.ticks * TICK);
      };
      show(0, 0);
      if (auto && calm) return;
      timer = setTimeout(next, Math.max(an.delay * TICK, auto ? 250 : 0));
    };
    c.title = T('Click to play its animation again');
    c.classList.add('ds-anim');
    c.addEventListener('click', () => play(false));
    play(true);
  }
  const G = () => (typeof DS !== 'undefined' && DS.g) || null;
  const safe = f => { try { return f(); } catch (err) { warn(err.message); return null; } };
  function monCanvas(sp, o = {}) { const g = G(); return canvas(g && safe(() => mon(g, sp, o)), o.size || 160, 'ds-mon'); }
  function iconCanvas(sp, size = 32, form = 0) { const g = G(); return canvas(g && safe(() => icon(g, sp, { form })), size, 'ds-icon'); }
  function trainerCanvas(cls, size = 80) { const g = G(); return canvas(g && safe(() => trainer(g, cls)), size, 'ds-trainer'); }
  // the names the trainers screen calls (ds-trainers, js/ds/trboard.js): the game is given, null when there is no
  // picture (the screen then draws its own placeholder); the canvas is at the game's size, the screen's CSS sizes it
  const orNull = (g, f, cls) => { const pic = g && safe(f); return pic ? canvas(pic, 0, cls) : null; };
  function trainerPic(g, cls) { return orNull(g, () => trainer(g, cls), 'ds-trainer'); }              // 80x80
  function monIcon(g, sp, form = 0) { return orNull(g, () => icon(g, sp, { form }), 'ds-icon'); }      // 32x32
  function monPic(g, sp, form = 0) { return orNull(g, () => mon(g, sp, { form }), 'ds-mon'); }         // 80x80, front
  // the picture as a PNG file (its own size), for "Save as PNG"
  function savePNG(pic, name) {
    if (!pic) return;
    const c = canvas(pic);
    c.toBlob(b => { if (b) download(b, name, 'image/png'); }, 'image/png');
  }

  // ---------- the Pokémon card: the picture box at the start of the card ----------
  // the way the picture is shown stays as it was when you go to another Pokémon
  const view = { back: false, shiny: false, female: false };
  function monHead(sp, ...kids) {
    const g = G(); if (!g) return h('div', { class: 'ds-mhead' }, ...kids);
    const fem = safe(() => hasFemale(g, sp)), box = h('div', { class: 'ds-mpic' });
    const opts = () => ({ back: view.back, shiny: view.shiny, female: view.female && fem });
    const segs = h('div', { class: 'ds-mpic-segs' });
    const draw = () => {
      const o = opts(), c = monCanvas(sp, Object.assign({ size: 160 }, o));
      box.replaceChildren(c);
      safe(() => player(c, ...animFrames(g, sp, o), animation(g, sp, o.back), 2));
      segs.replaceChildren(...[
        seg([['Front', !view.back, () => { view.back = false; }], ['Back', view.back, () => { view.back = true; }]]),
        seg([['Normal', !view.shiny, () => { view.shiny = false; }], ['Shiny', view.shiny, () => { view.shiny = true; }]]),
        fem ? seg([['Male', !view.female, () => { view.female = false; }], ['Female', view.female, () => { view.female = true; }]]) : null].filter(Boolean));
    };
    const seg = list => h('div', { class: 'seg' }, ...list.map(([label, on, set]) => h('button', { class: on ? 'on' : '', onclick: () => { set(); draw(); } }, T(label))));
    const name = () => (g.species[sp] || 'pokemon' + sp).toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_' + (view.back ? 'back' : 'front') + (view.shiny ? '_shiny' : '') + (view.female && fem ? '_female' : '') + '.png';
    const ic = h('div', { class: 'ds-mpic-icon', title: T('Menu icon') }, iconCanvas(sp, 32), h('small', {}, T('Icon')));
    const save = h('button', { class: 'fr-btn ds-mini', title: T('The picture as it is shown, 80 × 80, as a PNG file'), onclick: () => savePNG(safe(() => mon(g, sp, opts())), name()) }, Frame.icon('down'), T('Save as PNG'));
    draw();
    return h('div', { class: 'ds-mhead' },
      h('div', { class: 'ds-mpic-col' }, box, segs, h('div', { class: 'ds-mpic-foot' }, ic, save)),
      h('div', { class: 'ds-mhead-main' }, ...kids));
  }

  return { GAMES, SPECIES, ICON0, FORM_ICONS, FORM_ICONS_HGSS, ncgr, nclr, rgba, unscramble, pixels, blz, arm9, narc, mon, animation, animFrames, hasFemale, icon, iconNumber, iconPals, findIconPals, trainer, trainerCount,
    toRGBA, canvas, monCanvas, iconCanvas, trainerCanvas, trainerPic, monIcon, monPic, savePNG, monHead, view };
})();

if (typeof module !== 'undefined') module.exports = DSGfx;
