// Moves → Animation (FireRed 1.1). A move's animation is a small program (createsprite, tasks, sounds), not a list of
// pictures. Here: watching it (the move runs in a real battle in mGBA, every second frame is photographed and the
// script pointer is logged, which gives the real time of each command), its sprite sheets (shared with other moves)
// and its sounds. The layers on a timeline are in js/moveanimtl.js, which uses what this module exports.
// Own frames: a GIF becomes frames with one palette, stored uncompressed: the game copies each frame into one sprite as
// it comes (tileTag 0xFFFF + an images list, as Pokémon pictures do), so the length is limited by the ROM and not by video
// memory. Backgrounds: gBattleAnimBackgroundTable, a picture of up to 640 tiles + a 32x32 tilemap + one palette; a new
// one is added to the table (moved once to a place with room). Sounds: the first change gives the move a whole copy
// of its program (parts are shared between moves); an uploaded sound is a new entry of the song table (moved once
// too): one sample, played once. Tools: tools/move_anim_hook.py (HOOK).
'use strict';

const MoveAnim = (() => {
  const R = () => App.rom;
  const TABLE_REF = 0x725E4;                                         // gBattleAnims_Moves
  const PIC_BIAS_REF = 0x728CC, PAL_BIAS_REF = 0x728D0;              // the tables minus 10000 * 8 (loadspritegfx)
  const PIC_REFS = [0x72928, 0x72C0C];                               // gBattleAnimPicTable (unloadspritegfx and the end of a script)
  const OLD_PIC = 0x3ACC78, OLD_PAL = 0x3AD580, OLD_N = 289, TAG0 = 10000, MOVES = 355;
  const CUSTOM = TAG0 + OLD_N;                                       // tags above this one are own frames
  const HOOK = '10b5041c0b4b0421595e002901d10a4b00e00a4b201c012100f00af8201c0849084b00f005f80848e06110bc01bc0047184700bf027f03027551070829510708552707087d4a0708814f0708';
  const DUMMY_AFFINE = 0x083E7C68;
  const MAX_FRAMES = 60, RUN = Date.now().toString(36);              // several open editors share the temp folder
  let shots = null, sheetSel = null, usage = null, usageVer = -1, openSound = false;

  const supported = () => !App.game.isEmerald && R().ptr(TABLE_REF) >= 0;
  const table = () => R().ptr(TABLE_REF);
  const bytes = h2 => Uint8Array.from(h2.match(/../g).map(x => parseInt(x, 16)));

  // ---------- reading a script ----------
  // the length of each command (2, 3 and 0x1F add their arguments)
  const LEN = { 0: 3, 1: 3, 4: 2, 5: 1, 6: 1, 7: 1, 8: 1, 9: 3, 0xA: 2, 0xB: 2, 0xC: 3, 0xD: 1, 0xE: 5, 0xF: 1, 0x10: 4, 0x11: 9, 0x12: 6, 0x13: 5, 0x14: 2, 0x15: 1, 0x16: 1, 0x17: 1, 0x18: 2, 0x19: 4, 0x1A: 2,
    0x1B: 7, 0x1C: 6, 0x1D: 5, 0x1E: 3, 0x20: 1, 0x21: 8, 0x22: 2, 0x23: 2, 0x24: 5, 0x25: 4, 0x26: 7, 0x27: 7, 0x28: 2, 0x29: 1, 0x2A: 2, 0x2B: 2, 0x2C: 2, 0x2D: 2, 0x2E: 2, 0x2F: 1 };
  const JUMPS = { 0xE: [1], 0x11: [1, 5], 0x12: [2], 0x13: [1], 0x21: [4], 0x24: [1] };   // where the script pointers are
  const SOUND_OPS = new Set([9, 0x19, 0x1B, 0x1C, 0x1D, 0x26, 0x27]);
  const lenAt = p => { const r = R(), op = r.u8[p]; return op === 2 || op === 3 ? 7 + r.u8[p + 6] * 2 : op === 0x1F ? 6 + r.u8[p + 5] * 2 : LEN[op] || 0; };
  // every command reachable from a script, in address order
  function walk(start) {
    const r = R(), seen = new Map(), todo = [start];
    while (todo.length) {
      let p = todo.pop();
      for (;;) {
        if (p < 0 || p >= r.size - 8 || seen.has(p)) break;
        const op = r.u8[p], len = lenAt(p); if (!len) throw new Error('unknown command ' + op.toString(16) + ' at ' + p.toString(16));
        seen.set(p, len);
        for (const k of JUMPS[op] || []) if (op !== 0x13) todo.push(r.ptr(p + k));
        if (op === 0x13) { p = r.ptr(p + 1); continue; }
        if (op === 8 || op === 0xF || op === 0x11) break;
        p += len;
      }
    }
    return [...seen.keys()].sort((x, y) => x - y);
  }
  function parse(start) {
    const r = R(), out = { tags: [], se: null, sprites: [], tasks: [], sounds: [], bgs: [] };
    for (const p of walk(start)) {
      const op = r.u8[p];
      if (op === 0x00 && !out.tags.includes(r.r16(p + 1))) out.tags.push(r.r16(p + 1));
      if (op === 0x19 && !out.se) out.se = [r.r16(p + 1), r.u8[p + 3]];
      if (SOUND_OPS.has(op)) out.sounds.push({ at: p + 1, id: r.r16(p + 1) });
      if (op === 0x14 || op === 0x18) out.bgs.push({ at: p + 1, id: r.u8[p + 1] });
      if (op === 0x1F && r.u8[p + 5] && r.r16(p + 6) >= 100) out.sounds.push({ at: p + 6, id: r.r16(p + 6) });       // sound tasks: the first argument (below 100: a cry)
      if (op === 2 || op === 3) (op === 2 ? out.sprites : out.tasks).push({ at: r.ptr(p + 1), sub: r.u8[p + 5], args: Array.from({ length: r.u8[p + 6] }, (_, k) => r.s16(p + 7 + k * 2)) });
    }
    return out;
  }
  // a whole copy of a move's program, its jumps pointing inside the copy (commands that follow each other stay together)
  function copyScript(m) {
    const r = R(), list = walk(scriptOf(m)), at = new Map(); let n = 0;
    for (const p of list) { at.set(p, n); n += lenAt(p); }
    const out = new Uint8Array(n);
    for (const p of list) out.set(r.u8.subarray(p, p + lenAt(p)), at.get(p));
    const dv = new DataView(out.buffer), o = r.alloc(n);
    for (const p of list) for (const k of JUMPS[r.u8[p]] || []) dv.setUint32(at.get(p) + k, (0x08000000 + o + at.get(r.ptr(p + k))) >>> 0, true);
    r.write(o, out); r.wptr(table() + m * 4, o + at.get(scriptOf(m)));
  }
  const ownCopy = m => { if (scriptOf(m) === origScript(m)) copyScript(m); };
  const scriptOf = m => R().ptr(table() + m * 4);
  const picTable = () => R().ptr(PIC_REFS[0]);
  const palTable = () => R().r32(PAL_BIAS_REF) + TAG0 * 8 - 0x08000000;
  const isCustom = m => parse(scriptOf(m)).tags.some(t => t > CUSTOM);
  // the moves that load each sheet, to warn before a shared sheet changes
  function users(tag) {
    if (usageVer !== App.romVersion) { usage = new Map(); usageVer = App.romVersion; for (let m = 1; m < MOVES; m++) for (const t of parse(scriptOf(m)).tags) { if (!usage.has(t)) usage.set(t, []); usage.get(t).push(m); } }
    return usage.get(tag) || [];
  }

  // ---------- room for own tags, and the sprite callback (once) ----------
  function prepare() {
    const r = R();
    if (picTable() !== OLD_PIC) return;
    const n = OLD_N + MOVES + 1, pic = new Uint8Array(n * 8), pal = new Uint8Array(n * 8);
    pic.set(r.u8.subarray(OLD_PIC, OLD_PIC + OLD_N * 8)); pal.set(r.u8.subarray(OLD_PAL, OLD_PAL + OLD_N * 8));
    const p1 = r.writeNew(pic), p2 = r.writeNew(pal);
    r.w32(PIC_BIAS_REF, (0x08000000 + p1 - TAG0 * 8) >>> 0); r.w32(PAL_BIAS_REF, (0x08000000 + p2 - TAG0 * 8) >>> 0);
    for (const a of PIC_REFS) r.wptr(a, p1);
    r.wptr(p1 + (n - 1) * 8, r.writeNew(bytes(HOOK)));                // the last entry keeps where the callback is
  }
  const hookAt = () => R().ptr(picTable() + (OLD_N + MOVES) * 8);

  // ---------- own frames <-> the ROM: a sprite template and its tag ----------
  function readSprite(t) {
    const r = R(), tag = r.r16(t + 2), anims = r.ptr(r.ptr(t + 8)), imgs = r.ptr(t + 12), oam = r.ptr(t + 4), size = r.u8[oam + 3] >> 6 === 3 ? 64 : 32, frames = [];
    for (let i = 0; i < MAX_FRAMES + 40 && r.r16(anims + i * 4) !== 0xFFFF; i++) {
      const v = r.r16(anims + i * 4), dur = r.u8[anims + i * 4 + 2] & 63, d = r.ptr(imgs + v * 8);
      frames.push({ px: Gfx.tilesToPixels(r.u8.subarray(d, d + size * size / 2), size, size).slice(), dur });
    }
    const pd = LZ.decompress(r.u8, r.ptr(palTable() + (tag - TAG0) * 8)), out = { tag, size, frames, pal: Gfx.readPal(pd.data, 0), spin: 0, from: 100, to: 100 };
    if (r.u8[oam + 1] & 1) {                                          // turning or growing: start size, then a step each frame
      const c = r.ptr(r.ptr(t + 16)), x0 = r.s16(c), dx = r.s16(c + 8), n2 = r.u8[c + 13];
      out.spin = (r.u8[c + 12] << 24) >> 24; out.from = Math.round(x0 * 100 / 256); out.to = Math.round((x0 + dx * n2) * 100 / 256);
    }
    return out;
  }
  function freeTag() { const r = R(), pic = picTable(); for (let i = OLD_N + 1; i < OLD_N + MOVES; i++) if (r.ptr(pic + i * 8) < 0) return TAG0 + i; throw new Error(T('There is no room for more own layers')); }
  // l: { tag?, size, frames: [{px, dur}], pal, spin, from, to } -> the offset of a new sprite template
  function writeSprite(l) {
    prepare();
    const r = R(), tag = l.tag || freeTag(), bytesPer = l.size * l.size / 2, n = l.frames.length;
    const all = new Uint8Array(bytesPer * n); l.frames.forEach((f, i) => all.set(Gfx.pixelsToTiles(f.px, l.size, l.size), i * bytesPer));
    const data = r.writeNew(all), imgs = new Uint8Array(n * 8), iv = new DataView(imgs.buffer), cmds = new Uint8Array(n * 4 + 4), cv = new DataView(cmds.buffer);
    l.frames.forEach((f, i) => { iv.setUint32(i * 8, (0x08000000 + data + i * bytesPer) >>> 0, true); iv.setUint16(i * 8 + 4, bytesPer, true); cv.setUint32(i * 4, (i | (Math.max(1, Math.min(63, f.dur)) << 16)) >>> 0, true); });
    cv.setUint32(n * 4, 0xFFFF, true);
    const anims = new Uint8Array(4); new DataView(anims.buffer).setUint32(0, (0x08000000 + r.writeNew(cmds)) >>> 0, true);
    // non-affine, normal, square; the size in the top bits of attr 1, priority 1 in attr 2
    const oam = new Uint8Array(8), turn = !!l.spin || l.from !== 100 || l.to !== 100;
    new DataView(oam.buffer).setUint16(2, l.size === 64 ? 0xC000 : 0x8000, true); new DataView(oam.buffer).setUint16(4, 0x0400, true);
    let affine = DUMMY_AFFINE;
    if (turn) {                                                       // affine, double size, so that a turning picture is not cut
      oam[1] = 3;
      const T0 = Math.max(1, Math.min(255, l.frames.reduce((a, f) => a + f.dur, 0))), x0 = Math.round(l.from * 256 / 100), dx = Math.round((l.to - l.from) * 256 / 100 / T0);
      const c = new Uint8Array(24), v = new DataView(c.buffer);
      v.setInt16(0, x0, true); v.setInt16(2, x0, true);               // AFFINEANIMCMD_FRAME(x0, x0, 0, 0): the start size
      v.setInt16(8, dx, true); v.setInt16(10, dx, true); c[12] = l.spin & 255; c[13] = T0;
      v.setInt16(16, 0x7FFF, true);                                   // AFFINEANIMCMD_END
      const tb = new Uint8Array(4); new DataView(tb.buffer).setUint32(0, (0x08000000 + r.writeNew(c)) >>> 0, true);
      affine = (0x08000000 + r.writeNew(tb)) >>> 0;
    }
    // SpriteTemplate: tileTag, paletteTag, oam, anims, images, affineAnims, callback
    const tmpl = new Uint8Array(24), tv = new DataView(tmpl.buffer);
    tv.setUint16(0, 0xFFFF, true); tv.setUint16(2, tag, true);
    tv.setUint32(4, (0x08000000 + r.writeNew(oam)) >>> 0, true); tv.setUint32(8, (0x08000000 + r.writeNew(anims)) >>> 0, true);
    tv.setUint32(12, (0x08000000 + r.writeNew(imgs)) >>> 0, true); tv.setUint32(16, affine, true); tv.setUint32(20, (0x08000000 + hookAt() + 1) >>> 0, true);
    const i = tag - TAG0, pic = picTable(), pal = palTable();
    r.wptr(pic + i * 8, r.writeNew(LZ.compress(new Uint8Array(32)))); r.w16(pic + i * 8 + 4, 32); r.w16(pic + i * 8 + 6, tag);
    r.wptr(pal + i * 8, r.writeNew(LZ.compress(Gfx.palBytes(l.pal)))); r.w16(pal + i * 8 + 4, tag);
    r.dirty = true; usageVer = -1;
    return { tmpl: r.writeNew(tmpl), tag };
  }
  // the move's animation in the base game (the stage of a project)
  function origScript(m) {
    const o = R().original, a = table() + m * 4; if (!o) return scriptOf(m);
    const u = o instanceof Uint8Array ? o : new Uint8Array(o), v = (u[a] | u[a + 1] << 8 | u[a + 2] << 16 | u[a + 3] << 24) >>> 0;
    return v >= 0x08000000 && v - 0x08000000 < R().size ? v - 0x08000000 : scriptOf(m);
  }

  // ---------- GIF / picture -> frames ----------
  async function decode(file, size, cut) {
    const cvs = [], durs = [];
    if (/gif$/i.test(file.type) || /\.gif$/i.test(file.name)) {
      if (typeof ImageDecoder === 'undefined') throw new Error(T('This window cannot read GIF files'));
      const dec = new ImageDecoder({ data: await file.arrayBuffer(), type: 'image/gif' }); await dec.tracks.ready;
      const n = dec.tracks.selectedTrack.frameCount, step = Math.max(1, Math.ceil(n / MAX_FRAMES));
      for (let i = 0; i < n; i += step) {
        const { image } = await dec.decode({ frameIndex: i }), c = h('canvas', { width: image.displayWidth, height: image.displayHeight });
        c.getContext('2d').drawImage(image, 0, 0); durs.push(Math.round((image.duration || 100000) * step / 16667)); image.close(); cvs.push(c);
      }
      dec.close();
    } else { cvs.push(await ImgTools.load(file)); durs.push(30); }
    // every frame in the same square, one palette for all of them
    const W = cvs[0].width, H = cvs[0].height, sc = Math.min(size / W, size / H), w = Math.max(1, Math.round(W * sc)), h2 = Math.max(1, Math.round(H * sc));
    const small = cvs.map(c0 => {
      const c = cut ? ImgTools.removeBackground(c0) : c0, o = h('canvas', { width: size, height: size }), x = o.getContext('2d');
      x.imageSmoothingEnabled = false; x.drawImage(c, (size - w) >> 1, (size - h2) >> 1, w, h2); return o;
    });
    const all = h('canvas', { width: size * small.length, height: size }), ax = all.getContext('2d'); small.forEach((c, i) => ax.drawImage(c, i * size, 0));
    // each shade counts once: by pixels, the colour of a small frame would melt into the big ones
    const d = ImgTools.data(all).data, seen = new Set(), uniq = [];
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; const v = (d[i] & 0xF8) << 16 | (d[i + 1] & 0xF8) << 8 | d[i + 2] & 0xF8; if (!seen.has(v)) { seen.add(v); uniq.push(v >> 16, (v >> 8) & 255, v & 255, 255); } }
    const pal = [0x7FFF, ...ImgTools.medianCut({ data: uniq }, 15)]; while (pal.length < 16) pal.push(0);
    return { pal, frames: small.map((c, i) => ({ px: ImgTools.quantize(ImgTools.data(c), pal, 1), dur: Math.max(1, Math.min(63, durs[i] || 4)) })) };
  }

  // ---------- backgrounds ----------
  const BG_REF = 0x73974, OLD_BG = 0x3ADE88, BG_N = 27, BG_ROOM = 64, BG_W = 240, BG_H = 160, BG_PAL = 2 << 12;   // the picture uses palette 2
  const bgTable = () => R().ptr(BG_REF);
  function bgCount() { const r = R(), t = bgTable(); if (t === OLD_BG) return BG_N; let n = BG_N; while (n < BG_N + BG_ROOM && r.ptr(t + n * 12) >= 0) n++; return n; }
  function bgRoom() {
    const r = R(); if (bgTable() !== OLD_BG) return;
    const t = new Uint8Array((BG_N + BG_ROOM) * 12); t.set(r.u8.subarray(OLD_BG, OLD_BG + BG_N * 12));
    r.wptr(BG_REF, r.writeNew(t));
  }
  function bgCanvas(id) {
    const r = R(), e = bgTable() + id * 12, cv = h('canvas', { class: 'pixel', width: BG_W, height: BG_H });
    const g = LZ.decompress(r.u8, r.ptr(e)), p = LZ.decompress(r.u8, r.ptr(e + 4)), m = LZ.decompress(r.u8, r.ptr(e + 8)); if (!g || !p || !m) return cv;
    const pal = Gfx.readPal(p.data, 0).map(Gfx.toRGB), img = new ImageData(BG_W, BG_H), md = new DataView(m.data.buffer, m.data.byteOffset);
    for (let ty = 0; ty < 20; ty++) for (let tx = 0; tx < 30; tx++) {
      const v = md.getUint16((ty * 32 + tx) * 2, true), t = v & 0x3FF, hf = v & 0x400, vf = v & 0x800;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const sx = hf ? 7 - x : x, sy = vf ? 7 - y : y, b = g.data[t * 32 + sy * 4 + (sx >> 1)], c = sx & 1 ? b >> 4 : b & 15, q = ((ty * 8 + y) * BG_W + tx * 8 + x) * 4, col = pal[c] || [0, 0, 0];
        img.data[q] = col[0]; img.data[q + 1] = col[1]; img.data[q + 2] = col[2]; img.data[q + 3] = 255;
      }
    }
    cv.getContext('2d').putImageData(img, 0, 0); return cv;
  }
  // a picture -> a new background: 240x160, 15 colours, equal tiles once (a whole screen is 600, the room is 640)
  async function newBg(file) {
    const src = await ImgTools.load(file), cv = h('canvas', { width: BG_W, height: BG_H }), x = cv.getContext('2d'), sc = Math.max(BG_W / src.width, BG_H / src.height);
    x.drawImage(src, (BG_W - src.width * sc) / 2, (BG_H - src.height * sc) / 2, src.width * sc, src.height * sc);
    const id = ImgTools.data(cv), pal = [0, ...ImgTools.medianCut(id, 15)]; while (pal.length < 16) pal.push(0);
    const px = ImgTools.quantize(id, pal, 1), tiles = [], seen = new Map(), map = new Uint16Array(32 * 32);
    for (let ty = 0; ty < 20; ty++) for (let tx = 0; tx < 30; tx++) {
      const t = new Uint8Array(32);
      for (let y = 0; y < 8; y++) for (let k = 0; k < 8; k++) { const c = px[(ty * 8 + y) * BG_W + tx * 8 + k]; t[y * 4 + (k >> 1)] |= k & 1 ? c << 4 : c; }
      const key = t.join(); if (!seen.has(key)) { seen.set(key, tiles.length); tiles.push(t); }
      map[ty * 32 + tx] = seen.get(key) | BG_PAL;
    }
    const all = new Uint8Array(tiles.length * 32); tiles.forEach((t, i) => all.set(t, i * 32));
    bgRoom();
    const r = R(), n = bgCount(); if (n >= BG_N + BG_ROOM) throw new Error(T('There is no room for more backgrounds'));
    const e = bgTable() + n * 12;
    r.wptr(e + 4, r.writeNew(LZ.compress(Gfx.palBytes(pal)))); r.wptr(e + 8, r.writeNew(LZ.compress(new Uint8Array(map.buffer)))); r.wptr(e, r.writeNew(LZ.compress(all)));
    r.dirty = true; return n;
  }
  const bgName = id => id >= BG_N ? Tf('Uploaded background {n}', { n: id - BG_N + 1 }) : T('Background') + ' ' + id;
  const bgSelect = (cur, on) => h('select', { onchange: e => on(+e.target.value) }, ...Array.from({ length: bgCount() }, (_, k) => h('option', { value: k, selected: k === cur }, bgName(k))));
  const small = (cv, w) => { cv.style.width = w + 'px'; cv.style.imageRendering = 'pixelated'; cv.style.display = 'block'; return cv; };

  function sheetThumb(tag) {
    const r = R(), i = tag - TAG0, g = LZ.decompress(r.u8, r.ptr(picTable() + i * 8)), p = LZ.decompress(r.u8, r.ptr(palTable() + i * 8)); if (!g || !p) return null;
    const W = g.data.length >= 0x800 ? 64 : g.data.length >= 0x80 ? 32 : 16, H = Math.max(8, Math.floor(g.data.length / 32 / (W / 8)) * 8), cv = h('canvas', { class: 'pixel', width: W, height: Math.min(H, 64) });
    cv.getContext('2d').putImageData(Gfx.toImageData(Gfx.tilesToPixels(g.data, W, H).subarray(0, W * Math.min(H, 64)), W, Math.min(H, 64), Gfx.readPal(p.data, 0), true), 0, 0); return cv;
  }

  // ---------- sounds ----------
  const SONG_REFS = [0x1DD18C, 0x1DD1C0, 0x1DD20C, 0x1DD260, 0x1DD294], OLD_SONGS = 0x4A332C, ROOM = 128, RATE = 13379, MAX_SECONDS = 6;
  let audioCtx = null;
  const actx = () => audioCtx || (audioCtx = new (window.AudioContext || window.webkitAudioContext)());
  const songTable = () => M4A.songTable(R());
  function playSong(id) {
    const rr = R(), song = M4A.readSong(rr, id), tm = Synth.tempoMap(song), endSec = Math.min(tm.sec(M4A.songLength(song)), 6), n = Math.ceil(endSec * Synth.SR) + 1, L = new Float32Array(n), Rt = new Float32Array(n);
    for (const tr of song.tracks) { const o = Synth.renderTrack(rr, song, tr, tm, endSec); for (let i = 0; i < n; i++) { L[i] += o.L[i] || 0; Rt[i] += o.R[i] || 0; } }
    const c = actx(), b = c.createBuffer(2, n, Synth.SR); b.copyToChannel(L, 0); b.copyToChannel(Rt, 1);
    const src = c.createBufferSource(); src.buffer = b; src.connect(c.destination); src.start();
  }
  // room in the song table, once: the entries are copied, the game's references follow
  function songRoom() {
    const r = R(); if (r.ptr(SONG_REFS[0]) !== OLD_SONGS) return;
    const n = (M4A.songTable(r), r._songCount), t = new Uint8Array((n + ROOM) * 8);
    t.set(r.u8.subarray(OLD_SONGS, OLD_SONGS + n * 8));
    t.fill(0, n * 8);
    const o = r.writeNew(t); for (const a of SONG_REFS) r.wptr(a, o);
    r._songTable = undefined;
  }
  async function newSound(file, like) {
    const audio = await actx().decodeAudioData(await file.arrayBuffer()), sec = Math.min(audio.duration, MAX_SECONDS), n = Math.floor(sec * RATE), pcm = new Int8Array(n);
    const ch = [...Array(audio.numberOfChannels).keys()].map(k => audio.getChannelData(k)), step = audio.sampleRate / RATE; let peak = 0.001;
    const mono = new Float32Array(n);
    for (let i = 0; i < n; i++) {                                     // the mean of the source samples under each new one, so it does not alias
      const a = Math.floor(i * step), b = Math.max(a + 1, Math.floor((i + 1) * step)); let v = 0;
      for (const c of ch) { for (let k = a; k < b && k < c.length; k++) v += c[k]; }
      mono[i] = v / (ch.length * (b - a)); peak = Math.max(peak, Math.abs(mono[i]));
    }
    for (let i = 0; i < n; i++) pcm[i] = Math.max(-127, Math.min(127, Math.round(mono[i] / peak * 120)));
    songRoom();
    const r = R(), base = M4A.readSong(r, like), t = songTable(), id = r._songCount;
    if (r.ptr(t + id * 8) >= 0 || id >= 347 + ROOM) throw new Error(T('There is no room for more sounds'));
    const e = new Uint8Array([0x00, 60, 0, 0, 0, 0, 0, 0, 0xFF, 0x00, 0xFF, 0x00]); e.sampleId = 'wav';
    const vg = base.vg.map(x => new Uint8Array(x)); vg[0] = e;
    const ticks = Math.ceil(sec * 60) + 2, length = ticks + 2;       // tempo 75 (the 150 of the game): a tick is a frame
    const events = [{ t: 0, type: 'cmd', op: 0xBB, args: [75] }, { t: 0, type: 'cmd', op: 0xBD, args: [0] }, { t: 0, type: 'cmd', op: 0xBE, args: [127] }, { t: 0, type: 'cmd', op: 0xBF, args: [64] }, { t: 0, type: 'note', key: 60, vel: 127, dur: ticks }];
    r.write(t + id * 8 + 4, r.u8.slice(M4A.songTable(r) + like * 8 + 4, M4A.songTable(r) + like * 8 + 8));   // the same music player as a game sound
    M4A.writeSong(r, Object.assign({}, base, { index: id, tracks: [{ events, loopTick: null, endTick: length, offset: -1 }], vg, vgOffset: -1, samples: { wav: { pcm, rate: RATE, loopStart: 0, looped: false } } }));
    r._songTable = undefined; M4A.songTable(r);
    return id;
  }
  const FIRST_NEW = () => { const r = R(); return r.ptr(SONG_REFS[0]) === OLD_SONGS ? 1 << 30 : 347; };
  // a name for a sound: the first move that plays it
  function soundLabel(id, byMove) { const m = byMove.get(id), mv = App.getLists().moves; return id >= FIRST_NEW() ? Tf('Uploaded sound {n}', { n: id - 346 }) : m ? '#' + id + ' · ' + T('like') + ' ' + mv[m] : '#' + id; }
  const soundIds = () => M4A.songList(R(), App.game).filter(x => x.player !== 0 && x.index > 0).map(x => x.index);
  function soundMap() { const byMove = new Map(); for (let k = MOVES - 1; k >= 1; k--) for (const q of parse(origScript(k)).sounds) byMove.set(q.id, k); return byMove; }
  function soundsBox(m, rer) {
    const r = R(), L0 = M4A.songList(r, App.game).filter(x => x.player !== 0 && x.index > 0), byMove = soundMap();
    const list = parse(scriptOf(m)).sounds, changed = list.length && scriptOf(m) !== origScript(m);
    const set = (i, id) => { ownCopy(m); const q = parse(scriptOf(m)).sounds[i]; r.w16(q.at, id); r.dirty = true; usageVer = -1; rer(); };
    const opts = cur => L0.map(x => h('option', { value: x.index, selected: x.index === cur }, soundLabel(x.index, byMove)));
    const upload = cb => { const inp = h('input', { type: 'file', accept: 'audio/*,.wav,.mp3,.ogg', hidden: true, onchange: async e => {
      const f = e.target.files[0]; if (!f) return; App.busy(T('Reading the file…'));
      try { const like = list[0] ? list[0].id : (L0.find(x => byMove.has(x.index)) || L0[0]).index; cb(await newSound(f, like < 347 ? like : (L0.find(x => byMove.has(x.index)) || L0[0]).index)); toast(T('The sound was added')); }
      catch (x) { toast(x.message, 'err'); } finally { App.busy(); } } }); return inp; };
    const box = h('div', {}, h('p', { class: 'muted' }, T('The change is for this move only. An uploaded sound is mono, at 13 kHz, up to 6 seconds: each second takes about 13 KB of the ROM.')));
    if (!list.length) box.append(h('p', { class: 'muted' }, T('This animation plays no sound of its own.')));
    list.forEach((q, i) => {
      const inp = upload(id => set(i, id));
      box.append(h('div', { class: 'row wrap' }, h('b', {}, String(i + 1)),
        h('button', { title: T('Listen'), onclick: () => { try { playSong(q.id); } catch (x) { toast(x.message, 'err'); } } }, '🔊'),
        h('select', { style: { maxWidth: '260px' }, onchange: e => set(i, +e.target.value) }, ...opts(q.id)),
        h('button', { onclick: () => inp.click() }, '🎵 ' + T('Upload a sound…')), inp));
    });
    const inp0 = upload(id => { ownCopy(m); const a = new Script.Asm(); a.b(0x19).h(id).b(0); a.b(0x13).ptr(scriptOf(m)); r.wptr(table() + m * 4, a.write().off); r.dirty = true; rer(); });
    box.append(h('div', { class: 'row wrap', style: { marginTop: '6px' } },
      h('button', { onclick: () => inp0.click() }, '+ ' + T('Add a sound at the start…')), inp0,
      changed && !isCustom(m) ? h('button', { onclick: () => { r.wptr(table() + m * 4, origScript(m)); r.dirty = true; shots = null; toast(T('The original sounds are back')); rer(); } }, '↶ ' + T('Back to the original sounds')) : ''));
    return box;
  }

  // ---------- the panel ----------
  async function capture(m, rer) {          // -> shots: { urls, log: [[frame, script offset], ...] }
    if (!Host.ok) { toast(T('Showing the animation needs Ember Studio (the EXE or ember/server.py)'), 'err'); return null; }
    App.busy(T('Running the move in a battle…'));
    try {
      const V = 0x40FC, rom = Emu.testRom({ g: 3, n: 19, x: 12, y: 20, team: [{ sp: 6, lvl: 100 }], moves: [0, 1, 2, 3].map(k => [0, k, m]), flags: [0, 1, 2, 3, 4, 5, 6, 7].map(k => App.game.badgeFlag + k), prepare: rr => {
        // in this copy the move always lands: EFFECT_ALWAYS_HIT, no type
        const b = MovesTab.info(m).b; rr.w8(b, 17); rr.w8(b + 1, 40); rr.w8(b + 2, 9); rr.w8(b + 3, 100);
        const a = new Script.Asm(); Script.C.lockall(a); Script.C.setvar(a, V, 1); Script.C.wildbattle(a, 19, 2); Script.C.releaseall(a); Script.C.end(a);
        Script.addFrameScript(3, 19, V, 0, a.write().off);
      } });
      const path = joinPath(Host.info.temp, 'move_anim_' + RUN + '.gba'); await Host.writeFile(path, rom);
      const res = await Host.json('POST', '/api/tools/moveframes', { rom: path, move: m });
      if (res.error) throw new Error(res.error);
      const urls = []; for (const f of res.frames) urls.push(URL.createObjectURL(new Blob([await Host.readFile(f)], { type: 'image/png' })));
      if (shots) shots.urls.forEach(u => URL.revokeObjectURL(u));
      shots = { m, urls, cur: 0, log: res.log || [] };
      if (rer) rer();
      return shots;
    } catch (x) { toast(T(x.message), 'err'); return null; } finally { App.busy(); }
  }
  function viewer() {
    const img = h('img', { class: 'pixel', src: shots.urls[shots.cur], style: { width: '360px', imageRendering: 'pixelated', display: 'block' } });
    const label = h('span', { class: 'muted' }), show = i => { shots.cur = i; img.src = shots.urls[i]; slider.value = i; label.textContent = Tf('Frame {n} of {t}', { n: i * 2 + 1, t: shots.urls.length * 2 }); };
    const slider = h('input', { type: 'range', min: 0, max: shots.urls.length - 1, value: shots.cur, style: { width: '360px' }, oninput: e => show(+e.target.value) });
    let timer = null;
    const play = h('button', { onclick: () => { if (timer) { clearInterval(timer); timer = null; play.textContent = '▶ ' + T('Play'); return; } play.textContent = '⏸ ' + T('Stop'); timer = setInterval(() => { if (!img.isConnected) { clearInterval(timer); return; } show((shots.cur + 1) % shots.urls.length); }, 33); } }, '▶ ' + T('Play'));
    show(shots.cur);
    return h('div', {}, img, slider, h('div', { class: 'row wrap' }, play, label));
  }
  function sheetsBox(m, rer) {
    const r = R(), tags = parse(scriptOf(m)).tags.filter(t => t >= TAG0 && t < CUSTOM);
    if (!tags.length) return h('p', { class: 'muted' }, T('This animation uses no sprite sheets of its own: it works with the Pokémon, the screen and sounds.'));
    if (!tags.includes(sheetSel)) sheetSel = tags[0];
    const i = sheetSel - TAG0, pic = picTable(), pal = palTable(), size = r.r16(pic + i * 8 + 4);
    const g = LZ.decompress(r.u8, r.ptr(pic + i * 8)), p = LZ.decompress(r.u8, r.ptr(pal + i * 8));
    if (!g || !p) return h('p', { class: 'err' }, T('This picture could not be read.'));
    const W = g.data.length >= 0x800 ? 64 : g.data.length >= 0x80 ? 32 : 16, H = Math.max(8, Math.floor(g.data.length / 32 / (W / 8)) * 8);
    const ed = PixelEditor({ w: W, h: H, px: Gfx.tilesToPixels(g.data, W, H), pal: Gfx.readPal(p.data, 0), transparent: true, name: 'anim_' + sheetSel });
    const who = users(sheetSel), L0 = App.getLists().moves;
    return h('div', {}, tags.length > 1 ? h('div', { class: 'tabs small' }, ...tags.map((t, k) => h('button', { class: t === sheetSel ? 'sel' : '', onclick: () => { sheetSel = t; rer(); } }, Tf('Sheet {n}', { n: k + 1 })))) : '',
      who.length > 1 ? h('p', { class: 'warn' }, Tf('{n} moves use this sheet, and all of them will change:', { n: who.length }) + ' ' + who.slice(0, 8).map(k => L0[k]).join(', ') + (who.length > 8 ? '…' : '')) : '',
      h('button', { class: 'primary', onclick: () => {
        const d = r.writeNew(LZ.compress(Gfx.pixelsToTiles(ed.px, W, H))), q = r.writeNew(LZ.compress(Gfx.palBytes(ed.pal)));
        for (const t of [pic, OLD_PIC]) r.wptr(t + i * 8, d); for (const t of [pal, OLD_PAL]) r.wptr(t + i * 8, q);
        r.dirty = true; toast(T('Sheet saved')); rer();
      } }, '💾 ' + T('Save the sheet')), ed.el, h('div', { class: 'muted' }, W + '×' + H + ' ' + T('pixels') + ' · ' + size + ' B'));
  }
  function panel(m, rer) {
    const box = h('div', { class: 'tr-sec' }, h('h4', {}, '🎬 ' + T('Animation')));
    if (!supported()) { box.append(h('p', { class: 'muted' }, T('Editing move animations works on FireRed.'))); return box; }
    box.append(h('div', { class: 'row wrap' }, h('button', { class: 'primary', onclick: () => MoveTimeline.open(m, rer) }, '🎬 ' + T('Open on the timeline')), h('button', { onclick: () => capture(m, rer) }, '▶ ' + T('Show it in a real battle')),
      h('span', { class: 'muted' }, T('The move runs in the game and every second frame is photographed (a few seconds).'))));
    if (shots && shots.m === m) box.append(viewer());
    box.append(h('details', { class: 'hdr' }, h('summary', {}, '🎨 ' + T('The graphics of this animation')), sheetsBox(m, rer)));
    box.append(h('details', { class: 'hdr', open: openSound, ontoggle: e => { openSound = e.target.open; } }, h('summary', {}, '🔊 ' + T('Sounds of this animation')), soundsBox(m, rer)));
    return box;
  }
  return { panel, parse, walk, lenAt, scriptOf, origScript, isCustom, capture, readSprite, writeSprite, decode, sheetThumb, bgCanvas, bgCount, bgName, newBg, newSound, playSong, soundLabelFor: id => soundLabel(id, soundMap()), soundIds, supported, table, TAG0, CUSTOM, get shots() { return shots; }, set shots(v) { shots = v; }, touched: () => { usageVer = -1; } };
})();
