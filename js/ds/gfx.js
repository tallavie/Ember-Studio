// Ember Studio DS: the pictures of the game, read from the ROM when they are shown (also runs in node for the tests).
// Nothing here is kept in the editor: every picture comes from the user's own ROM. Written: a Pokémon's battle pictures
// and their two palettes (monRaw / monWrite, for the pixel workbench of js/ds/monpix.js); the rest is read only.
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
//   overworld        Platinum data/mmodel/mmodel.narc, HGSS a/0/8/1: one NSBTX a sprite (decoded by nitro.js of the
//                    maps branch), which file a sprite number uses is the game's table in its field overlay; HGSS's
//                    following Pokémon by three tables in arm9. See "overworld" below.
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
//   DSGfx.owCanvas(sprite, { dir, frame, shiny, raw, size })    a map sprite (the u16 at +2 of a zone event person),
//                                             facing dir 0 up, 1 down (default), 2 left, 3 right; frame within the
//                                             direction (0 standing; walking 1 and 3 for people, 1 for followers);
//                                             size: its width on the page (default 64)
//   DSGfx.overworldPic(g, sprite, o)          the same at the game's size, or null (the trainers screen, the maps)
//   DSGfx.overworld(g, sprite, o)             { w, h, rgba, member, frame, frames, perDir, shiny } or null
//   DSGfx.overworldInfo(g, sprite), DSGfx.overworldIds(g)       about a sprite; every sprite number of the game
//   DSGfx.followerId(g, species, { form, female })              HGSS: the sprite of a Pokémon following you
'use strict';

const DSGfx = (() => {
  const N = typeof NDS !== 'undefined' ? NDS : require('./nds.js');
  const { u16, u32 } = N;

  // ---------- where the pictures are ----------
  const PT = {
    mons: 'poketool/pokegra/pl_pokegra.narc', forms: 'poketool/pokegra/pl_otherpoke.narc', formPal: 0, icons: 'poketool/icongra/pl_poke_icon.narc', trainers: 'poketool/trgra/trfgra.narc',
    anim: 'poketool/poke_edit/pl_poke_data.narc',
    scramble: { mons: 'f', trainers: 'f' }, iconPalAt: 0xF0780,      // where Platinum (Rev 1) keeps the icon palette table: a hint, checked
    ow: { arc: 'data/mmodel/mmodel.narc', ov: 5, at: 0x2BC34, wide: true },   // the sprite table: {u32 id, u32 file}
    marks: 'battle/graphic/pl_batt_obj.narc',                         // the type and move-kind icons (TYPE_MARKS)
  };
  const HGSS = {
    mons: 'a/0/0/4', forms: 'a/1/1/4', formPal: 4, icons: 'a/0/2/0', trainers: 'a/0/5/8', anim: 'a/1/8/0',
    scramble: { mons: 'f', trainers: 'b' }, iconPalAt: 0xFFC10,      // in the unpacked arm9
    ow: { arc: 'a/0/8/1', ov: 1, at: 0x21BA8, wide: false, first: 1 }, // the sprite table: {u16 id, u16 file, u16 flags}, from id 1
    follow: { lut: 0xFF088, formMax: 0xFE8D4, female: 0xFECAE },     // species -> following Pokémon, in the unpacked arm9
    marks: 'a/0/0/8',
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

  // ---------- the game code (arm9), unpacked (HeartGold and SoulSilver pack it) ----------
  // img.arm9Code() (nds.js): the edited copy or the original, unpacked by blz.js; a new object after each change
  function arm9(img) {
    const st = S(img), u8 = img.arm9Code();
    if (!st.arm9 || st.arm9.u8 !== u8) st.arm9 = { u8, packed: !!img.codePacked };
    return st.arm9;
  }
  const blzLib = () => typeof BLZ !== 'undefined' ? BLZ : require('./blz.js');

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
  // ---------- Pokémon with forms ----------
  // The game draws these species from another archive (Platinum poketool/pokegra/pl_otherpoke.narc, HGSS a/1/1/4),
  // every form, the first one too: their files in the main archive are not what a battle shows (the decompilations,
  // BuildPokemonSpriteTemplate / GetMonSpriteCharAndPlttNarcIdsEx, switch on the species alone).
  // [species, first picture, pictures, first palette (Platinum; HGSS 4 more: Pichu's pictures come before them), palettes]
  //   pictures 'p': back and front a form, form by form; 'f': the backs of every form, then the fronts
  //   palettes 'p': normal and shiny a form; '1': one pair for every form; 'n': the normal ones of every form, then the
  //   shiny ones
  // The number of forms is the room up to the next species (2 pictures a form); 132-133 are the eggs; the pictures end
  // where the palettes start (tests/ds/gfx.js checks the sums against the archive).
  const FORM_PICS = [[386, 0, 'p', 154, '1'], [201, 8, 'p', 156, '1'], [351, 64, 'f', 158, 'n'], [412, 72, 'p', 166, 'p'],
    [413, 78, 'p', 172, 'p'], [422, 84, 'f', 178, 'p'], [423, 88, 'f', 182, 'p'], [421, 92, 'f', 186, 'n'], [493, 96, 'p', 190, 'p'],
    [-1, 132], [492, 134, 'p', 228, 'p'], [479, 138, 'p', 232, 'p'], [487, 150, 'p', 244, 'p']];
  const FORM_PICS_HGSS = [[172, 154, 'p', 248, 'p']];          // Pichu (the spiky-eared one)
  const formTabs = {};
  function formTable(g) {
    if (formTabs[g.key]) return formTabs[g.key];
    const P = GAMES[g.key], list = FORM_PICS.concat(g.key === 'pt' ? [] : FORM_PICS_HGSS), t = new Map();
    const end = 154 + P.formPal;
    list.forEach((z, i) => { if (z[0] < 0) return; const next = i + 1 < list.length ? list[i + 1][1] : end;
      t.set(z[0], { sp: z[0], c: z[1], lay: z[2], p: z[3] + P.formPal, pr: z[4], n: (next - z[1]) / 2 }); });
    return (formTabs[g.key] = t);
  }
  // the files of a form species' picture: { arc, pic, pal, shinyPal, form } (a form past the last is the first, as the game does)
  function formFiles(g, sp, back, form) {
    const P = GAMES[g.key], z = P && P.forms && formTable(g).get(sp); if (!z) return null;
    const f = form > 0 && form < z.n ? form : 0, fr = back ? 0 : 1;
    const pic = z.c + (z.lay === 'p' ? fr + f * 2 : fr * z.n + f);
    const pal = s => z.p + (z.pr === '1' ? s : z.pr === 'n' ? s * z.n + f : s + f * 2);
    return { arc: P.forms, pic, pal: pal(0), shinyPal: pal(1), form: f, forms: z.n };
  }
  function formCount(g, sp) { const z = GAMES[g.key] && GAMES[g.key].forms && formTable(g).get(sp); return z ? z.n : 1; }

  function mon(g, sp, o = {}) {
    const P = GAMES[g.key]; if (!P || !(sp > 0 && sp < SPECIES)) return null;
    const ff = formFiles(g, sp, o.back, o.form | 0);
    if (ff) return picture(g.img, ff.arc, ff.pic, o.shiny ? ff.shinyPal : ff.pal, { mode: P.scramble.mons, frame: o.frame });
    const e = narc(g.img, P.mons); if (!e || !e.files) return null;
    const b = sp * 6 + (o.back ? 0 : 2), has = i => !!(e.files[i] && e.files[i].length);
    const px = o.female && has(b) ? b : has(b + 1) ? b + 1 : b;
    const pic = picture(g.img, P.mons, px, sp * 6 + (o.shiny ? 5 : 4), { mode: P.scramble.mons, frame: o.frame });
    return pic && o.form ? Object.assign({}, pic, { form: 0, fallback: true }) : pic;
  }
  // ---------- changing a battle picture (the pixel workbench, js/ds/monpix.js) ----------
  // The file a picture is: the male one, or the only one a Pokémon of one gender has; female only where both exist
  // and differ, side by side (Scyther, Torchic, Chimecho, Buizel and Floatzel differ only from behind; Pikachu and
  // others only from the front)
  const sameBytes = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  function monFile(e, sp, back, female) {
    const b = sp * 6 + (back ? 0 : 2), has = i => !!(e.files[i] && e.files[i].length);
    if (female) return has(b) && has(b + 1) && !sameBytes(e.files[b], e.files[b + 1]) ? b : -1;
    return has(b + 1) ? b + 1 : has(b) ? b : -1;
  }
  // the inverse of unscramble: the same stream of numbers, started from seed. Plain word 0 must be 0: the game takes
  // its key from the first scrambled word, so that word is the seed itself.
  function scramble(plain, seed, mode) {
    const out = plain.slice(), n = out.length >> 1;
    let x = seed & 0xFFFF;
    for (let k = 0; k < n; k++) {
      const i = (mode === 'b' ? n - 1 - k : k) * 2, v = (out[i] | out[i + 1] << 8) ^ (x & 0xFFFF);
      out[i] = v & 255; out[i + 1] = v >> 8;
      x = (Math.imul(x, 0x41C64E6D) + 0x6073) >>> 0;
    }
    return out;
  }
  // monRaw(g, sp, { back, female }) -> { px (160x80, one byte a dot, frame 0 on the left), w, h, pal, shinyPal (16 BGR555
  // each), file } or null when the Pokémon has no such picture
  // the files a picture is: { arc, f (picture), pal, shinyPal } or null; a form species from its forms archive
  function monWhere(g, sp, o) {
    const P = GAMES[g.key], ff = formFiles(g, sp, o.back, o.form | 0);
    if (ff) return o.female ? null : { arc: ff.arc, f: ff.pic, pal: ff.pal, shinyPal: ff.shinyPal, form: ff.form };
    const e = narc(g.img, P.mons); if (!e || !e.files) return null;
    const f = monFile(e, sp, o.back, o.female); return f < 0 ? null : { arc: P.mons, f, pal: sp * 6 + 4, shinyPal: sp * 6 + 5, main: true };
  }
  function monRaw(g, sp, o = {}) {
    const P = GAMES[g.key]; if (!P || !(sp > 0 && sp < SPECIES)) return null;
    const w = monWhere(g, sp, o); if (!w) return null;
    const e = narc(g.img, w.arc); if (!e || !e.files || !e.files[w.f] || !e.files[w.f].length) return null;
    const c = ncgr(e.files[w.f]);
    if (c.bpp !== 4 || !c.rows || c.tw * 8 !== 160 || c.th * 8 !== 80) throw new Error('Not a 160 × 80 picture');
    const pal = k => { const a = Array.from(nclr(e.files[k]).subarray(0, 16), v => v & 0x7FFF); while (a.length < 16) a.push(0); return a; };
    return { px: pixels(unscramble(c.data, P.scramble.mons), 160, 80, true), w: 160, h: 80, pal: pal(w.pal), shinyPal: pal(w.shinyPal), file: w.f, arc: w.arc };
  }
  // monWrite(g, sp, { back, female }, px, pal, shiny): the picture's dots (160x80 as monRaw gives them) and the normal or
  // the shiny palette, into the game. The first four dots of the top row stay see-through (the key word above). It keeps
  // the picture's own key, so a picture written back unchanged is the same bytes. "Front" of a Pokémon whose female
  // file is the same picture writes both, so the females in the game change too. Only those files change: the archive
  // is copied with them in place (the sizes stay), not built again (11.8 MB).
  function monWrite(g, sp, o, px, pal, shiny) {
    const P = GAMES[g.key]; if (!P || !(sp > 0 && sp < SPECIES)) throw new Error('No such Pokémon');
    const w = monWhere(g, sp, o); if (!w) throw new Error('This Pokémon has no such picture');
    const e = narc(g.img, w.arc); if (!e || !e.files) throw new Error('The pictures of the game were not found');
    const f = w.f;
    const pic = e.files[f].slice(), c = ncgr(pic);
    if (c.bpp !== 4 || !c.rows || c.tw * 8 !== 160 || c.th * 8 !== 80 || c.data.length < 6400) throw new Error('Not a 160 × 80 picture');
    const plain = new Uint8Array(c.data.length);
    for (let i = 4; i < 160 * 80; i++) plain[i >> 1] |= (i & 1) ? (px[i] & 15) << 4 : px[i] & 15;
    if (P.scramble.mons !== 'f') throw new Error('Pictures scrambled from the end are not written');
    c.data.set(scramble(plain, u16(c.data, 0), 'f'));
    const out = [[f, pic]], twin = w.main && f === sp * 6 + (o.back ? 1 : 3) ? f - 1 : -1;
    if (!o.female && twin >= 0 && e.files[twin] && e.files[twin].length && sameBytes(e.files[twin], e.files[f])) out.push([twin, pic]);
    if (pal) {
      const k = shiny ? w.shinyPal : w.pal, pb = e.files[k].slice(), s = u16(pb, 12), at = s + 8 + u32(pb, s + 20);
      if (at + 32 > pb.length) throw new Error('A palette shorter than 16 colours');
      for (let i = 0; i < 16; i++) { const v = (pal[i] || 0) & 0x7FFF; pb[at + i * 2] = v & 255; pb[at + i * 2 + 1] = v >> 8; }
      out.push([k, pb]);
    }
    patch(g.img, w.arc, out);
  }
  // ---------- writing a menu icon (by its icon number: iconNumber) ----------
  // 32 × 64 dots (frame 0 on top) in 8 × 8 tiles, 4 a row, not scrambled; its colours are one of the 3 palettes of 16
  // that every icon shares (the number is a byte a icon in the game code: iconPals). Only the dots are written here.
  function iconRaw(g, n) {
    const P = GAMES[g.key]; if (!P) return null;
    const e = narc(g.img, P.icons), count = e && e.files ? e.files.length - ICON0 : 0;
    if (!(n > 0 && n < count)) return null;
    const f = e.files[ICON0 + n]; if (!f || !f.length) return null;
    const c = ncgr(f); if (c.bpp !== 4 || c.data.length < 1024) return null;
    const t = iconPals(g), pn = t ? t.pals[n] : 0, colours = nclr(e.files[0]);
    const pal = Array.from({ length: 16 }, (_, i) => colours[pn * 16 + i] || 0);
    return { px: pixels(c.data.subarray(0, 1024), 32, 64, false, 4), w: 32, h: 64, pal, pn, palettes: Math.floor(colours.length / 16), palFound: !!t, file: ICON0 + n };
  }
  function iconWrite(g, n, px) {
    const P = GAMES[g.key], r = iconRaw(g, n); if (!P || !r) throw new Error('This icon was not found in the game');
    const e = narc(g.img, P.icons), pic = e.files[r.file].slice(), c = ncgr(pic), data = new Uint8Array(1024);
    for (let t = 0; t < 32; t++) {                     // the inverse of pixels(data, 32, 64, false, 4)
      const x0 = (t % 4) * 8, y0 = (t >> 2) * 8;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x += 2) data[t * 32 + y * 4 + (x >> 1)] = (px[(y0 + y) * 32 + x0 + x] & 15) | (px[(y0 + y) * 32 + x0 + x + 1] & 15) << 4;
    }
    if (sameBytes(c.data.subarray(0, 1024), data)) return false;
    c.data.set(data); patch(g.img, P.icons, [[r.file, pic]]); return true;
  }
  // which of the 3 palettes an icon uses: one byte in the game code (Platinum; HGSS keep it packed: g.arm9Writable)
  function iconPalSet(g, n, pn) {
    const t = iconPals(g); if (!t) throw new Error('The icon palette table was not found in the game code');
    if (!(n >= 0 && n < t.pals.length) || !(pn >= 0 && pn <= 2)) throw new Error('No such icon or palette');
    if (t.pals[n] === pn) return false;
    g.editArm9(c => { c[t.at + n] = pn; }); return true;
  }

  // put members of a NARC of the image: in place when every one keeps its size, else the NARC is built again
  function patch(img, path, list) {
    const id = img.id(path), cur = img.file(id), n = N.NARC.parse(cur);
    if (list.every(([i, b]) => n.files[i] && n.files[i].length === b.length)) {
      const out = cur.slice();
      for (const [i, b] of list) out.set(b, n.files[i].byteOffset - cur.byteOffset);
      img.set(id, out);
    } else {
      const files = n.files.slice(); for (const [i, b] of list) files[i] = b;
      img.set(id, N.NARC.build(files, { fnt: n.fnt, pad: n.pad, flags: n.flags }));
    }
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
  // ---------- changing a trainer class's picture (the pixel workbench, js/ds/monpix.js) ----------
  // File 0 holds the battle frames one after the other, not scrambled. A frame is laid out by the class's cells (file
  // 2): for nearly every class six blocks (64 × 64, two 16 × 32 on its right, two 32 × 16 under it, 16 × 16 in the
  // corner), 3200 bytes; a few are narrower. The layout is read from the first cell that has blocks. One class (102 in
  // the three games) draws blocks over each other with a second palette: its battle frames are not changed here, its
  // lists picture is. File 1 has the colours. File 4 is the picture the lists show (the left 80 × 80 of a scrambled
  // 160 × 80): in most classes the same as battle frame 1, written with it then (linked).
  const OBJ = [[[8, 8], [16, 16], [32, 32], [64, 64]], [[16, 8], [32, 8], [32, 16], [64, 32]], [[8, 16], [8, 32], [16, 32], [32, 64]]];
  function trLayout(f2) {   // -> { blocks: [[x, y, w, h, byte]], size } or null
    if (!f2 || f2.length < 32 || tag(f2, 0) !== 'RECN') return null;
    const s = u16(f2, 12); if (tag(f2, s) !== 'KBEC') return null;
    const nc = u16(f2, s + 8), es = u16(f2, s + 10) & 1 ? 16 : 8, off = s + 8 + u32(f2, s + 12), oam = off + nc * es;
    for (let i = 0; i < nc; i++) {
      const c = off + i * es, no = u16(f2, c), oo = u32(f2, c + 4); if (!no) continue;
      const bl = [];
      for (let k = 0; k < no; k++) {
        const p = oam + oo + k * 6; if (p + 6 > f2.length) return null;
        const a0 = u16(f2, p), a1 = u16(f2, p + 2), a2 = u16(f2, p + 4);
        if (a0 & 0x2300 || a1 & 0x3000 || a2 >> 12) return null;          // 256 colours, turned, flipped or another palette
        const sh = OBJ[a0 >> 14]; if (!sh) return null;
        const [w, h] = sh[a1 >> 14]; let y = a0 & 255, x = a1 & 511; if (y >= 128) y -= 256; if (x >= 256) x -= 512;
        bl.push([x, y, w, h, (a2 & 1023) * 64]);
      }
      const mx = Math.min(...bl.map(b => b[0])), my = Math.min(...bl.map(b => b[1]));
      for (const b of bl) { b[0] -= mx; b[1] -= my; if (b[0] + b[2] > 80 || b[1] + b[3] > 80) return null; }
      const cover = new Uint8Array(6400), bytes = new Uint8Array(bl.reduce((a, b) => Math.max(a, b[4] + b[2] * b[3] / 2), 0));
      for (const [x, y, w, h, t] of bl) {
        for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (cover[yy * 80 + xx]++) return null;   // blocks over each other
        for (let b = t; b < t + w * h / 2; b++) if (bytes[b]++) return null;
      }
      return { blocks: bl, size: bytes.length };
    }
    return null;
  }
  function trTiles(L, cb) { for (const [bx, by, bw, bh, at] of L.blocks) { const tw = bw >> 3; for (let t = 0; t < tw * (bh >> 3); t++) cb(at + t * 32, bx + (t % tw) * 8, by + Math.floor(t / tw) * 8); } }
  function trLay(L, data, at) {
    const px = new Uint8Array(6400);
    trTiles(L, (o, tx, ty) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x += 2) { const b = data[at + o + y * 4 + (x >> 1)]; px[(ty + y) * 80 + tx + x] = b & 15; px[(ty + y) * 80 + tx + x + 1] = b >> 4; } });
    return px;
  }
  function trUnlay(L, px, into, at) {
    trTiles(L, (o, tx, ty) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x += 2) into[at + o + y * 4 + (x >> 1)] = (px[(ty + y) * 80 + tx + x] & 15) | (px[(ty + y) * 80 + tx + x + 1] & 15) << 4; });
  }
  // trainerRaw(g, cls) -> { frames: [80 × 80 dots…], scan (the lists' picture), linked, pal (16 BGR555) } or null
  function trainerRaw(g, cls) {
    const P = GAMES[g.key]; if (!P || !(cls >= 0)) return null;
    const e = narc(g.img, P.trainers); if (!e || !e.files || cls * 5 + 4 >= e.files.length) return null;
    const f0 = e.files[cls * 5], f1 = e.files[cls * 5 + 1], f4 = e.files[cls * 5 + 4];
    if (!f0 || !f0.length || !f1 || !f4 || !f4.length) return null;
    const c4 = ncgr(f4); if (c4.bpp !== 4 || !c4.rows || c4.tw * 8 !== 160 || c4.th * 8 !== 80) return null;
    const c0 = ncgr(f0), L = c0.bpp === 4 ? trLayout(e.files[cls * 5 + 2]) : null;
    const n = L && c0.data.length % L.size === 0 ? c0.data.length / L.size : 0;
    const frames = Array.from({ length: n }, (_, k) => trLay(L, c0.data, k * L.size));
    const all = pixels(unscramble(c4.data, P.scramble.trainers), 160, 80, true), scan = new Uint8Array(6400);
    for (let y = 0; y < 80; y++) scan.set(all.subarray(y * 160, y * 160 + 80), y * 80);
    const colours = nclr(f1), pal = Array.from({ length: 16 }, (_, i) => colours[i] || 0);
    return { frames, scan, linked: n > 0 && sameBytes(frames[0], scan), pal, mode: P.scramble.trainers, layout: L, battle: n > 0 };
  }
  // trainerWrite(g, cls, { frame: k } | { scan: true }, px (80 × 80), pal or null) -> changed? Battle frame 1 of a linked
  // class writes the lists' picture too. Platinum's lists picture keeps its first four dots see-through (its key).
  function trainerWrite(g, cls, o, px, pal) {
    const P = GAMES[g.key], r = trainerRaw(g, cls); if (!r) throw new Error('This trainer picture was not found');
    const e = narc(g.img, P.trainers), list = [];
    const toScan = o.scan || (o.frame === 0 && r.linked);
    if (o.scan == null && !(o.frame >= 0 && o.frame < r.frames.length)) throw new Error('No such frame');
    if (toScan && r.mode === 'f') { px = px.slice(); px.fill(0, 0, 4); }
    if (!o.scan) {
      const f0 = e.files[cls * 5].slice(), c0 = ncgr(f0);
      trUnlay(r.layout, px, c0.data, o.frame * r.layout.size);
      if (!sameBytes(f0, e.files[cls * 5])) list.push([cls * 5, f0]);
    }
    if (toScan) {
      const f4 = e.files[cls * 5 + 4].slice(), c4 = ncgr(f4), n = c4.data.length;
      const plain = unscramble(c4.data, r.mode);
      for (let y = 0; y < 80; y++) for (let x = 0; x < 80; x++) { const i = y * 160 + x, b = i >> 1; plain[b] = i & 1 ? (plain[b] & 15) | (px[y * 80 + x] & 15) << 4 : (plain[b] & 0xF0) | (px[y * 80 + x] & 15); }
      c4.data.set(scramble(plain, r.mode === 'b' ? u16(c4.data, n - 2) : u16(c4.data, 0), r.mode));
      if (!sameBytes(f4, e.files[cls * 5 + 4])) list.push([cls * 5 + 4, f4]);
    }
    if (pal) {
      const f1 = e.files[cls * 5 + 1].slice(), s = u16(f1, 12), at = s + 8 + u32(f1, s + 20);
      for (let i = 0; i < 16; i++) { const v = (pal[i] || 0) & 0x7FFF; f1[at + i * 2] = v & 255; f1[at + i * 2 + 1] = v >> 8; }
      if (!sameBytes(f1, e.files[cls * 5 + 1])) list.push([cls * 5 + 1, f1]);
    }
    if (!list.length) return false;
    patch(g.img, P.trainers, list); return true;
  }
  function trainerCount(g) { const P = GAMES[g.key], e = P && narc(g.img, P.trainers); return e && e.files ? Math.floor(e.files.length / 5) : 0; }

  // ---------- the type and move-kind icons of the battle screen and the bag (32x16) ----------
  // One archive (Platinum battle/graphic/pl_batt_obj.narc, HGSS a/0/0/8), the same file numbers in both games (the
  // decomps' TypeIcon tables): file 74 the palette (3 palettes of 16), one LZ-packed picture a type (Normal .. Dark,
  // ??? = 9) and a kind (Physical, Special, Status), each with the palette it uses.
  const TYPE_MARKS = { pal: 74,
    types: [234, 225, 227, 235, 229, 237, 231, 228, 238, 236, 226, 241, 233, 222, 223, 230, 221, 224], typePal: [0, 0, 1, 1, 0, 0, 2, 1, 0, 2, 0, 1, 2, 0, 1, 1, 2, 0],
    kinds: [244, 246, 245], kindPal: [0, 1, 0] };
  // LZ77 (the 0x10 kind of the DS BIOS): -> the bytes, or null when it is not one
  function lz10(a) {
    if (!a || a.length < 4 || a[0] !== 0x10) return null;
    const n = a[1] | a[2] << 8 | a[3] << 16, out = new Uint8Array(n); let i = 4, o = 0;
    while (o < n && i < a.length) {
      const f = a[i++];
      for (let b = 7; b >= 0 && o < n; b--) {
        if (f >> b & 1) { if (i + 1 >= a.length) return null; const x = a[i++], y = a[i++], len = (x >> 4) + 3, d = ((x & 15) << 8 | y) + 1; if (d > o) return null; for (let k = 0; k < len && o < n; k++, o++) out[o] = out[o - d]; }
        else out[o++] = a[i++];
      }
    }
    return o === n ? out : null;
  }
  // one icon: k = 'types' or 'kinds', i its number -> { w: 32, h: 16, px, pal } or null; read once per state of the archive
  function mark(g, k, i) {
    const P = GAMES[g.key], e = P && P.marks && narc(g.img, P.marks), id = TYPE_MARKS[k][i];
    if (!e || !e.files || id == null) return null;
    if (!e.marks) e.marks = new Map();
    const key = k + i; if (e.marks.has(key)) return e.marks.get(key);
    let pic = null;
    try {
      const f = e.files[id], pf = e.files[TYPE_MARKS.pal], c = ncgr(lz10(f) || f), cols = nclr(lz10(pf) || pf);
      if (c.data.length >= 256) pic = { w: 32, h: 16, px: pixels(c.data, 32, 16, c.rows, 4), pal: rgba(cols, TYPE_MARKS[k === 'types' ? 'typePal' : 'kindPal'][i] * 16) };
    } catch (err) { warn('icon ' + key + ': ' + err.message); }
    e.marks.set(key, pic);
    return pic;
  }
  const typeIcon = (g, t) => mark(g, 'types', t), kindIcon = (g, c) => mark(g, 'kinds', c);

  // ---------- overworld: the people and Pokémon on the maps, and HeartGold / SoulSilver's following Pokémon ----------
  // A map person's sprite number (the u16 at +2 of a zone event person) -> a file of the model archive, by the game's
  // own table in its field overlay (Platinum overlay 5: {u32 id, u32 file}; HGSS overlay 1: {u16 id, u16 file, u16
  // flags}; to an id 0xFFFF). The file is an NSBTX: frames of 32x32 (64x64 for big ones) in 16 colours, named
  // "<name>.<n>". By n they come in four groups, facing up, down, left, right: 16 or more frames: 4 a direction (the
  // first standing, the second and fourth walking; past the 16th: running, riding); 12: 3; 8: 2 (the followers); 4: 1;
  // anything else is one picture. Palette 0, and for a follower palette 1 is its shiny colours. Decoded by nitro.js
  // (global Nitro, from the maps branch): without it every call here gives null, and nothing of that is kept.
  // The overlay itself: the table entry of overlay n, its file (an edited one if there is), BLZ-unpacked when marked
  function overlay(img, n) {
    const a = img.u8, t = img.ovt9; if (!t || !t.size) return null;
    for (let o = t.off; o + 32 <= t.off + t.size; o += 32) {
      if (u32(a, o) !== n) continue;
      const fid = u32(a, o + 0x18), packed = a[o + 0x1F] & 1, over = img.overrides.get(fid), s = S(img);
      let e = over ? s.edited.get(over) : s.orig.get('ov' + n);
      if (!e) {
        const b = img.file(fid);
        e = { u8: b };
        if (packed) try { e.u8 = blzLib().decode(b) || b; } catch (err) { e.u8 = b; }   // an edited overlay may be stored unpacked
        if (over) s.edited.set(over, e); else s.orig.set('ov' + n, e);
      }
      return e;
    }
    return null;
  }
  // the sprite table -> { map: Map(id -> file), at } or null; at the known place if it is there, else wherever in the
  // overlay it starts with 24 ids in a row (Platinum from 0, HGSS from 1: its player, 0, comes later) and runs on to
  // its 0xFFFF with every file inside the archive. The game looks an id up from the start, so the first one counts.
  function owTable(g) {
    const O = GAMES[g.key] && GAMES[g.key].ow; if (!O) return null;
    const ov = overlay(g.img, O.ov), arc = narc(g.img, O.arc), st = S(g.img);
    if (!ov || !arc || !arc.files) return null;
    if (st.owTab && st.owTab.ov === ov && st.owTab.n === arc.files.length) return st.owTab.t;   // a sprite drawn again keeps the archive's size: the table stands
    const b = ov.u8, n = arc.files.length, step = O.wide ? 8 : 6, first = O.first || 0;
    const read = p => {
      for (let k = 0; k < 24; k++) if (u16(b, p + k * step) !== first + k || (O.wide && u16(b, p + k * step + 2))) return null;
      const map = new Map();
      for (; p + step <= b.length; p += step) {
        const id = u16(b, p); if (id === 0xFFFF) break;
        const f = O.wide ? u32(b, p + 4) : u16(b, p + 2);
        if ((O.wide && u16(b, p + 2)) || f >= n) return null;
        if (!map.has(id)) map.set(id, f);
      }
      return map.size >= 300 ? map : null;
    };
    let t = null;
    if (O.at + 24 * step <= b.length) { const m = read(O.at); if (m) t = { map: m, at: O.at }; }
    for (let p = 0; !t && p + 24 * step <= b.length; p += O.wide ? 4 : 2) { const m = read(p); if (m) t = { map: m, at: p }; }
    if (!t) warn('the overworld sprite table was not found');
    st.owTab = { ov, n: arc.files.length, t };
    return t;
  }
  const nitro = () => (typeof Nitro !== 'undefined' && Nitro) || null;
  // one sprite's file, read once per state of the archive -> { member, name, T, order (texture indexes by n), per } or null
  function owFile(g, id) {
    const Nx = nitro(), t = Nx && owTable(g); if (!t) return null;
    const m = t.map.get(id); if (m == null) return null;
    const e = narc(g.img, GAMES[g.key].ow.arc);
    if (!e.ow) e.ow = new Map();
    if (e.ow.has(m)) return e.ow.get(m);
    let x = null;
    try {
      const f = e.files[m];
      if (f && f.length > 16 && tag(f, 0) === 'BTX0') {
        const T = Nx.btx(f);
        if (T && T.tex.length) {
          const num = s => { const v = parseInt(s.slice(s.lastIndexOf('.') + 1), 10); return isNaN(v) ? 1e9 : v; };
          const order = T.tex.map((x, i) => [i, num(x.name)]).sort((p, q) => p[1] - q[1] || p[0] - q[0]).map(z => z[0]);
          const k = order.length;
          x = { member: m, name: T.pal[0] ? T.pal[0].name : T.tex[0].name.replace(/\.\d+$/, ''), T, order, per: k >= 16 ? 4 : k % 4 ? 0 : k / 4, pics: new Map() };
        }
      }
    } catch (err) { warn('overworld file ' + m + ': ' + err.message); x = null; }
    e.ow.set(m, x);
    return x;
  }
  // a frame -> { w, h, rgba (Uint32Array, 0xAABBGGRR, 0 = see-through), id, member, frame, frames, perDir, shiny } or null.
  // o: dir 0 up, 1 down (the default), 2 left, 3 right; frame within the direction (wraps); raw: a frame by its place
  // in the whole file instead; shiny: the second palette, when there is one.
  // The palette: the one named after the texture ("<texture>_pl", as the berry trees and the town signs and walls have
  // them: e.g. Platinum 203's wall uses t5_o01_c_pl, not the first palette), else the first (the second when shiny)
  function overworld(g, id, o = {}) {
    const x = g && owFile(g, id); if (!x) return null;
    const n = x.order.length, dir = (o.dir == null ? 1 : o.dir | 0) & 3;
    const k = o.raw != null ? Math.max(0, Math.min(n - 1, o.raw | 0)) : x.per ? dir * x.per + (((o.frame | 0) % x.per) + x.per) % x.per : 0;
    const pi = o.shiny && x.T.pal.length > 1 ? 1 : 0, key = k + ',' + pi;
    if (x.pics.has(key)) return x.pics.get(key);
    let pic = null;
    try {
      const tn = x.T.tex[x.order[k]] && x.T.tex[x.order[k]].name, own = tn && x.T.palBy && x.T.palBy.has(tn + '_pl') ? tn + '_pl' : null;
      const d = nitro().decode(x.T, x.order[k], own != null && !pi ? own : x.T.pal.length ? pi : null);
      if (d) pic = { w: d.w, h: d.h, rgba: d.px, id, member: x.member, frame: k, frames: n, perDir: x.per, shiny: pi === 1 };
    } catch (err) { warn('overworld file ' + x.member + ': ' + err.message); }
    x.pics.set(key, pic);
    return pic;
  }
  // ---------- changing a sprite (the pixel workbench, js/ds/monpix.js) ----------
  // owRaw(g, id) -> { member, ids (every sprite id drawn from this file), w, h, per, frames, pals, shiny } or null. Read
  // fresh each time (the file changes under it). frames, in the game's order: { k, ti, off, dirs, pal (its palette's
  // data offset), first (false: its dots are an earlier frame's, the game shows that one again) }. pals: Map(offset ->
  // { colours: 16 BGR555, n: how many the file really has (8 in some) }). shiny: the second palette's offset (the
  // followers), or -1. Only sprites of 16-colour textures with a see-through colour 0.
  function owRaw(g, id) {
    const Nx = nitro(), t = Nx && owTable(g); if (!t) return null;
    const m = t.map.get(id); if (m == null) return null;
    const e = narc(g.img, GAMES[g.key].ow.arc), f = e.files[m];
    if (!f || f.length < 16 || tag(f, 0) !== 'BTX0') return null;
    const T = Nx.btx(f); if (!T || !T.tex.length || !T.tex.every(x => x.fmt === 3 && x.c0) || !T.pal.length) return null;
    const x = owFile(g, id); if (!x) return null;
    const block = u16(f, T.t + 0x30) << 3, offs = [...new Set(T.pal.map(q => q.off))].sort((a, b) => a - b);
    const pals = new Map();
    for (const [i, o] of offs.entries()) {
      const end = i + 1 < offs.length ? offs[i + 1] : block, n = Math.max(0, Math.min(16, (end - o) >> 1));
      pals.set(o, { colours: Array.from({ length: 16 }, (_, c) => c < n ? u16(f, T.pdata + o + c * 2) : 0), n });
    }
    const own = T.tex.some(z => T.palBy.has(z.name + '_pl')), seen = new Set(), per = x.per;
    const frames = x.order.map((ti, k) => {
      const z = T.tex[ti], pl = T.palBy.has(z.name + '_pl') ? T.pal[T.palBy.get(z.name + '_pl')].off : T.pal[0].off;
      const fr = { k, ti, off: z.off, pal: pl, first: !seen.has(z.off), dir: per && k < 4 * per ? Math.floor(k / per) : -1 };
      seen.add(z.off); return fr;
    });
    const shiny = !own && T.pal.length > 1 && T.pal[1].off !== T.pal[0].off ? T.pal[1].off : -1;
    const ids = [...t.map.entries()].filter(([, v]) => v === m).map(([k]) => k);
    return { member: m, ids, w: T.tex[0].w, h: T.tex[0].h, per, frames, pals, shiny };
  }
  // the dots of one frame (by its data offset) -> w*h colour numbers
  function owDots(g, id, off) {
    const r = owRaw(g, id); if (!r) return null;
    const f = narc(g.img, GAMES[g.key].ow.arc).files[r.member], T = nitro().btx(f), at = T.data + off, n = r.w * r.h, px = new Uint8Array(n);
    for (let i = 0; i < n; i++) px[i] = (f[at + (i >> 1)] >> ((i & 1) * 4)) & 15;
    return px;
  }
  // owWrite(g, id, dots: [[frame data offset, w*h numbers]...], pal: [offset, 16 colours] or null) -> changed?
  // Only the colours the file has are written (a palette of 8 keeps its 8).
  function owWrite(g, id, dots, pal) {
    const r = owRaw(g, id); if (!r) throw new Error('This sprite cannot be changed here');
    const e = narc(g.img, GAMES[g.key].ow.arc), f = e.files[r.member].slice(), T = nitro().btx(f), n = r.w * r.h;
    const offs = new Set(r.frames.map(z => z.off));
    for (const [off, px] of dots) {
      if (!offs.has(off) || px.length !== n) throw new Error('Not a frame of this sprite');
      const at = T.data + off;
      for (let i = 0; i < n; i += 2) f[at + (i >> 1)] = (px[i] & 15) | (px[i + 1] & 15) << 4;
    }
    if (pal) {
      const q = r.pals.get(pal[0]); if (!q) throw new Error('Not a palette of this sprite');
      for (let c = 0; c < q.n; c++) { const v = (pal[1][c] || 0) & 0x7FFF; f[T.pdata + pal[0] + c * 2] = v & 255; f[T.pdata + pal[0] + c * 2 + 1] = v >> 8; }
    }
    if (sameBytes(f, e.files[r.member])) return false;
    patch(g.img, GAMES[g.key].ow.arc, [[r.member, f]]); return true;
  }
  // about a sprite without its pictures -> { id, member, name, frames, perDir, palettes, w, h } or null
  function overworldInfo(g, id) {
    const x = g && owFile(g, id); if (!x) return null;
    const t = x.T.tex[x.order[0]];
    return { id, member: x.member, name: x.name, frames: x.order.length, perDir: x.per, palettes: x.T.pal.length, w: t.w, h: t.h };
  }
  // every sprite number the game's table knows, in order (some have no pictures: signposts are 3D models, and the
  // "VAR" sprites are set by the scripts)
  function overworldIds(g) { const t = g && owTable(g); return t ? [...t.map.keys()].sort((a, b) => a - b) : []; }

  // HeartGold / SoulSilver: a Pokémon -> the sprite number of it following you, by the game's three tables in arm9
  // (as FollowMon_GetSpriteID): 428 + model[species]; a female with a picture of her own +1, else + the form when the
  // species has that many. Platinum has none (null).
  const FOLLOW0 = 428, FOLLOW_LAST = 993;
  function followTables(g) {
    const F = GAMES[g.key] && GAMES[g.key].follow; if (!F) return null;
    const a = arm9(g.img).u8, st = S(g.img);
    if (st.follow && st.follow.a === a) return st.follow.t;
    const rd = (at, n) => at >= 0 && at + 2 * n <= a.length ? Array.from({ length: n }, (_, k) => u16(a, at + 2 * k)) : null;
    const isLut = v => v && v[0] === 0 && v[1] === 0 && v[2] === 1 && v.every((x, i) => !i || x >= v[i - 1]) && v[493] <= FOLLOW_LAST - FOLLOW0;
    const isForm = v => v && v.every(x => x <= 31) && v[200] === 27 && v[492] >= 1;                 // Unown, Arceus
    const isFem = v => v && v.every(x => x <= 1) && v[2] === 1 && v[24] === 1;                       // Venusaur, Pikachu
    // at the known place, else searched (pre: a quick look at a few entries before reading all of them)
    const find = (at, n, ok, pre) => { let v = rd(at, n); if (ok(v)) return v; for (let p = 0; p + 2 * n <= a.length; p += 2) if (pre(p) && ok(v = rd(p, n))) return v; return null; };
    const lut = find(F.lut, 494, isLut, p => !u16(a, p) && !u16(a, p + 2) && u16(a, p + 4) === 1 && u16(a, p + 6) === 2);
    const formMax = lut && find(F.formMax, 493, isForm, p => u16(a, p + 400) === 27 && u16(a, p + 984) >= 1);
    const fem = formMax && find(F.female, 493, isFem, p => u16(a, p + 4) === 1 && u16(a, p + 48) === 1 && !u16(a, p));
    const t = fem ? { lut, formMax, fem } : null;
    if (!t) warn('the following Pokémon tables were not found');
    st.follow = { a, t };
    return t;
  }
  function followerId(g, sp, o = {}) {
    const t = g && followTables(g); if (!t || !(sp >= 1 && sp <= 493)) return null;
    let id = FOLLOW0 + t.lut[sp];
    if (o.female && t.fem[sp - 1]) id += 1;
    else { const f = o.form | 0; if (f > 0 && f <= t.formMax[sp - 1]) id += f; }
    return id > FOLLOW_LAST ? FOLLOW0 : id;
  }
  function followerHasFemale(g, sp) { const t = g && followTables(g); return !!(t && sp >= 1 && sp <= 493 && t.fem[sp - 1]); }

  // ---------- on the page ----------
  // a picture -> RGBA bytes (index 0 see-through)
  function toRGBA(pic) {
    if (pic.rgba) return new Uint8ClampedArray(pic.rgba.buffer, pic.rgba.byteOffset, pic.rgba.byteLength);   // overworld: already colours (a view, never changed)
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
  // a map sprite walking on the spot: its two frames in turn, 8 ticks each (none when the system asks for less motion);
  // it stops by itself once the canvas has left the page
  function walk(c, f0, f1) {
    if (!f1 || f1 === f0 || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    const ctx = c.getContext('2d'), frames = [dataOf(f0), dataOf(f1)];
    let k = 0, started = false, waits = 0;
    const step = () => {
      if (!c.isConnected) { if (started || ++waits > 8) return; } else started = true;   // never shown (replaced first): stop too
      if (started) ctx.putImageData(frames[++k & 1], 0, 0);
      setTimeout(step, 8 * TICK);
    };
    setTimeout(step, 8 * TICK);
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
  // a map sprite (the trainer boards, the maps): standing, facing down unless o says; 32x32 or 64x64
  function overworldPic(g, id, o = {}) { return orNull(g, () => overworld(g, id, o), 'ds-ow'); }
  // the game's type icon (0 Normal .. 17 Dark) and move-kind icon (0 Physical, 1 Special, 2 Status), 32x16
  function typeCanvas(t, size = 32) { const g = G(); return canvas(g && safe(() => typeIcon(g, t)), size, 'ds-mark'); }
  function kindCanvas(c, size = 32) { const g = G(); return canvas(g && safe(() => kindIcon(g, c)), size, 'ds-mark'); }
  function owCanvas(id, o = {}) { const g = G(); return canvas(g && safe(() => overworld(g, id, o)), o.size || 64, 'ds-ow'); }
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
      drawFollow();
    };
    // HeartGold / SoulSilver: the Pokémon as it follows you, walking where it faces (shiny and female as the switches
    // above say); a click turns it. Hidden in Platinum, and until nitro.js is there.
    const follow = h('div', { class: 'ds-mpic-follow', hidden: true });
    const TURN = [2, 3, 0, 1];                            // down -> left -> up -> right -> down (dir: 0 up, 1 down, 2 left, 3 right)
    let fdir = 1;
    const drawFollow = () => {
      const id = safe(() => followerId(g, sp, { female: view.female })), o = { dir: fdir, shiny: view.shiny };
      const f0 = id != null ? safe(() => overworld(g, id, Object.assign({ frame: 0 }, o))) : null;
      follow.hidden = !f0; if (!f0) return follow.replaceChildren();
      const c = canvas(f0, 64, 'ds-ow');                  // 32x32 twice as big; the big ones (64x64) as they are
      c.title = T('Click to turn it');
      c.addEventListener('click', () => { fdir = TURN[fdir]; drawFollow(); });
      follow.replaceChildren(c, h('small', {}, T('Following you')));
      walk(c, f0, safe(() => overworld(g, id, Object.assign({ frame: 1 }, o))));
    };
    const seg = list => h('div', { class: 'seg' }, ...list.map(([label, on, set]) => h('button', { class: on ? 'on' : '', onclick: () => { set(); draw(); } }, T(label))));
    const name = () => (g.species[sp] || 'pokemon' + sp).toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_' + (view.back ? 'back' : 'front') + (view.shiny ? '_shiny' : '') + (view.female && fem ? '_female' : '') + '.png';
    const ic = h('div', { class: 'ds-mpic-icon', title: T('Menu icon') }, iconCanvas(sp, 32), h('small', {}, T('Icon')));
    const save = h('button', { class: 'fr-btn ds-mini', title: T('The picture as it is shown, 80 × 80, as a PNG file'), onclick: () => savePNG(safe(() => mon(g, sp, opts())), name()) }, Frame.icon('down'), T('Save as PNG'));
    // Draw: the pixel workbench on the picture shown (js/ds/monpix.js), as 0.7's "Draw on this picture"
    const drawBtn = typeof DSMonPix !== 'undefined' ? h('button', { class: 'fr-btn ds-mini ds-mpic-draw', title: T('The pixel workbench, on the picture shown'),
      onclick: () => DSMonPix.open(sp, (view.back ? 'back' : 'front') + (view.female && fem ? 'F' : '') + (view.shiny ? 'S' : '')) }, T('Draw on this picture')) : null;
    draw();
    return h('div', { class: 'ds-mhead' },
      h('div', { class: 'ds-mpic-col' }, box, segs, h('div', { class: 'ds-mpic-foot' }, ic, save, drawBtn), follow),
      h('div', { class: 'ds-mhead-main' }, ...kids));
  }

  return { GAMES, SPECIES, ICON0, FORM_ICONS, FORM_ICONS_HGSS, ncgr, nclr, rgba, unscramble, scramble, pixels, arm9, narc, mon, monRaw, monWrite, animation, animFrames, hasFemale, icon, iconNumber, iconPals, findIconPals, iconRaw, iconWrite, iconPalSet, trainer, trainerCount,
    trainerRaw, trainerWrite, formFiles, formCount, FORM_PICS, TYPE_MARKS, lz10, typeIcon, kindIcon, typeCanvas, kindCanvas, overlay, owTable, overworld, overworldInfo, overworldIds, owRaw, owDots, owWrite, followTables, followerId, followerHasFemale,
    toRGBA, canvas, player, monCanvas, iconCanvas, trainerCanvas, trainerPic, monIcon, monPic, overworldPic, owCanvas, savePNG, monHead, view };
})();

if (typeof module !== 'undefined') module.exports = DSGfx;
