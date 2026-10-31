// Moves → Animation (FireRed 1.1). A move's animation is a small program (createsprite, tasks, sounds), not a list of
// pictures, so there are three parts here:
//   - watch it: the move runs in a real battle in mGBA and every second frame is photographed; a slider walks them;
//   - its graphics: the sprite sheets the program loads (shared with other moves that use them);
//   - own frames: a GIF (or a picture) becomes frames of 32x32 or 64x64 with one palette, edited one by one with a time for
//     each. They are stored uncompressed: the game copies each frame into one sprite as it comes (tileTag 0xFFFF +
//     an images list, as Pokémon pictures do), so the length is limited by the ROM and not by video memory.
// The move's new script: loadspritegfx (a small empty sheet + the palette), the first sound of the old animation,
// createsprite, optionally the target's shake, waitforvisualfinish, end. Tools: tools/move_anim_hook.py (HOOK).
'use strict';

const MoveAnim = (() => {
  const R = () => App.rom;
  const TABLE_REF = 0x725E4;                                         // gBattleAnims_Moves
  const PIC_BIAS_REF = 0x728CC, PAL_BIAS_REF = 0x728D0;              // the tables minus 10000 * 8 (loadspritegfx)
  const PIC_REFS = [0x72928, 0x72C0C];                               // gBattleAnimPicTable (unloadspritegfx and the end of a script)
  const OLD_PIC = 0x3ACC78, OLD_PAL = 0x3AD580, OLD_N = 289, TAG0 = 10000, MOVES = 355;
  const CUSTOM = TAG0 + OLD_N;                                       // own tag of a move: CUSTOM + move
  const TASK_SHAKE = 0x08098A0D, SHAKE_ARGS = [1, 3, 0, 6, 1];       // AnimTask_ShakeMon, as Pound
  const HOOK = '10b5041c0b4b0421595e002901d10a4b00e00a4b201c012100f00af8201c0849084b00f005f80848e06110bc01bc0047184700bf027f03027551070829510708552707087d4a0708814f0708';
  const DUMMY_AFFINE = 0x083E7C68;
  const MAX_FRAMES = 60;
  let shots = null, own = null, sheetSel = null, usage = null, usageVer = -1;

  const supported = () => !App.game.isEmerald && R().ptr(TABLE_REF) >= 0;
  const table = () => R().ptr(TABLE_REF);
  const bytes = h2 => Uint8Array.from(h2.match(/../g).map(x => parseInt(x, 16)));

  // ---------- reading a script ----------
  const LEN = { 0: 3, 1: 3, 4: 2, 5: 1, 6: 1, 7: 1, 9: 3, 0xA: 2, 0xB: 1, 0xC: 3, 0xD: 1, 0x10: 4, 0x14: 2, 0x15: 1, 0x16: 1, 0x17: 1, 0x18: 2, 0x19: 4, 0x1A: 2, 0x1B: 7, 0x1C: 6, 0x1D: 5, 0x1E: 3, 0x20: 1, 0x22: 2, 0x23: 1 };
  function parse(start) {
    const r = R(), out = { tags: [], se: null, sprites: [], tasks: [] }, seen = new Set();
    const go = p0 => {
      let p = p0;
      for (let n = 0; n < 500 && p >= 0 && p < r.size - 8; n++) {
        if (seen.has(p)) return; seen.add(p);
        const op = r.u8[p];
        if (op === 0x00 && !out.tags.includes(r.r16(p + 1))) out.tags.push(r.r16(p + 1));
        if (op === 0x19 && !out.se) out.se = [r.r16(p + 1), r.u8[p + 3]];
        if (op === 0x02 || op === 0x03) { const c = r.u8[p + 6]; (op === 2 ? out.sprites : out.tasks).push({ at: r.ptr(p + 1), sub: r.u8[p + 5], args: Array.from({ length: c }, (_, k) => r.s16(p + 7 + k * 2)) }); p += 7 + c * 2; continue; }
        if (op === 0x1F) { p += 6 + r.u8[p + 5] * 2; continue; }
        if (op === 0x08 || op === 0x0F) return;
        if (op === 0x0E) { go(r.ptr(p + 1)); p += 5; continue; }
        if (op === 0x13) { p = r.ptr(p + 1); continue; }
        if (op === 0x11) { go(r.ptr(p + 1)); go(r.ptr(p + 5)); return; }
        if (op === 0x12) { go(r.ptr(p + 2)); p += 6; continue; }
        if (op === 0x21) { go(r.ptr(p + 4)); p += 8; continue; }
        if (op === 0x24) { go(r.ptr(p + 1)); p += 5; continue; }
        const l = LEN[op]; if (!l) return; p += l;
      }
    };
    go(start); return out;
  }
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

  // ---------- own frames <-> the ROM ----------
  function readOwn(m) {
    const r = R(), p = parse(scriptOf(m)), tag = p.tags.find(t => t > CUSTOM), sp = p.sprites[0]; if (!tag || !sp) return null;
    const t = sp.at, anims = r.ptr(r.ptr(t + 8)), imgs = r.ptr(t + 12), size = r.u8[r.ptr(t + 4) + 3] >> 6 === 3 ? 64 : 32, frames = [];
    for (let i = 0; i < MAX_FRAMES + 40 && r.r16(anims + i * 4) !== 0xFFFF; i++) {
      const v = r.r16(anims + i * 4), dur = r.u8[anims + i * 4 + 2] & 63, d = r.ptr(imgs + v * 8);
      frames.push({ px: Gfx.tilesToPixels(r.u8.subarray(d, d + size * size / 2), size, size).slice(), dur });
    }
    const pd = LZ.decompress(r.u8, r.ptr(palTable() + (tag - TAG0) * 8));
    return { m, size, frames, pal: Gfx.readPal(pd.data, 0), onTarget: !!sp.args[2], x: sp.args[0], y: sp.args[1], shake: p.tasks.length > 0, cur: 0 };
  }
  function writeOwn(s) {
    const r = R(), m = s.m, tag = CUSTOM + m, bytesPer = s.size * s.size / 2, n = s.frames.length;
    const old = parse(origScript(m));
    prepare();
    const all = new Uint8Array(bytesPer * n); s.frames.forEach((f, i) => all.set(Gfx.pixelsToTiles(f.px, s.size, s.size), i * bytesPer));
    const data = r.writeNew(all), imgs = new Uint8Array(n * 8), iv = new DataView(imgs.buffer), cmds = new Uint8Array(n * 4 + 4), cv = new DataView(cmds.buffer);
    s.frames.forEach((f, i) => { iv.setUint32(i * 8, (0x08000000 + data + i * bytesPer) >>> 0, true); iv.setUint16(i * 8 + 4, bytesPer, true); cv.setUint32(i * 4, (i | (Math.max(1, Math.min(63, f.dur)) << 16)) >>> 0, true); });
    cv.setUint32(n * 4, 0xFFFF, true);
    const anims = new Uint8Array(4); new DataView(anims.buffer).setUint32(0, (0x08000000 + r.writeNew(cmds)) >>> 0, true);
    // non-affine, normal, square; the size in the top bits of attr 1, priority 1 in attr 2
    const oam = new Uint8Array(8); new DataView(oam.buffer).setUint16(2, s.size === 64 ? 0xC000 : 0x8000, true); new DataView(oam.buffer).setUint16(4, 0x0400, true);
    // SpriteTemplate: tileTag, paletteTag, oam, anims, images, affineAnims, callback
    const tmpl = new Uint8Array(24), tv = new DataView(tmpl.buffer);
    tv.setUint16(0, 0xFFFF, true); tv.setUint16(2, tag, true);
    tv.setUint32(4, (0x08000000 + r.writeNew(oam)) >>> 0, true); tv.setUint32(8, (0x08000000 + r.writeNew(anims)) >>> 0, true);
    tv.setUint32(12, (0x08000000 + r.writeNew(imgs)) >>> 0, true); tv.setUint32(16, DUMMY_AFFINE, true); tv.setUint32(20, (0x08000000 + hookAt() + 1) >>> 0, true);
    return finish(s, tag, r.writeNew(tmpl), old);
  }
  // the tables' entries and the script
  function finish(s, tag, tmpl, old) {
    const r = R(), i = tag - TAG0, pic = picTable(), pal = palTable();
    r.wptr(pic + i * 8, r.writeNew(LZ.compress(new Uint8Array(32)))); r.w16(pic + i * 8 + 4, 32); r.w16(pic + i * 8 + 6, tag);
    r.wptr(pal + i * 8, r.writeNew(LZ.compress(Gfx.palBytes(s.pal)))); r.w16(pal + i * 8 + 4, tag);
    const a = new Script.Asm();
    a.b(0x00).h(tag);
    if (old.se) a.b(0x19).h(old.se[0]).b(old.se[1]);
    a.b(0x02).ptr(tmpl).b(2, 4).h(s.x & 0xFFFF).h(s.y & 0xFFFF).h(s.onTarget ? 1 : 0).h(0);
    if (s.shake) { a.b(0x03).w(TASK_SHAKE).b(2, SHAKE_ARGS.length); for (const v of SHAKE_ARGS) a.h(v); }
    a.b(0x05, 0x08);
    r.wptr(table() + s.m * 4, a.write().off);
    r.dirty = true; usageVer = -1;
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

  // ---------- the panel ----------
  async function capture(m, rer) {
    if (!Host.ok) { toast(T('Showing the animation needs Ember Studio (the EXE or ember/server.py)'), 'err'); return; }
    App.busy(T('Running the move in a battle…'));
    try {
      const V = 0x40FC, rom = Emu.testRom({ g: 3, n: 19, x: 12, y: 20, team: [{ sp: 6, lvl: 100 }], moves: [0, 1, 2, 3].map(k => [0, k, m]), flags: [0, 1, 2, 3, 4, 5, 6, 7].map(k => App.game.badgeFlag + k), prepare: rr => {
        // in this copy the move always lands: EFFECT_ALWAYS_HIT, no type
        const b = MovesTab.info(m).b; rr.w8(b, 17); rr.w8(b + 1, 40); rr.w8(b + 2, 9); rr.w8(b + 3, 100);
        const a = new Script.Asm(); Script.C.lockall(a); Script.C.setvar(a, V, 1); Script.C.wildbattle(a, 19, 2); Script.C.releaseall(a); Script.C.end(a);
        Script.addFrameScript(3, 19, V, 0, a.write().off);
      } });
      const path = joinPath(Host.info.temp, 'move_anim.gba'); await Host.writeFile(path, rom);
      const res = await Host.json('POST', '/api/tools/moveframes', { rom: path, move: m });
      if (res.error) throw new Error(res.error);
      const urls = []; for (const f of res.frames) urls.push(URL.createObjectURL(new Blob([await Host.readFile(f)], { type: 'image/png' })));
      if (shots) shots.urls.forEach(u => URL.revokeObjectURL(u));
      shots = { m, urls, cur: 0 };
      rer();
    } catch (x) { toast(T(x.message), 'err'); } finally { App.busy(); }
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
  function ownBox(m, rer) {
    if (!own || own.m !== m) own = isCustom(m) ? readOwn(m) : null;
    const pick = h('input', { type: 'file', accept: 'image/gif,image/png,image/jpeg', hidden: true, onchange: async e => {
      const f = e.target.files[0]; if (!f) return;
      App.busy(T('Reading the file…'));
      try {
        const size = own ? own.size : +sizeSel.value, d = await decode(f, size, cutBox.checked);
        own = { m, size, frames: d.frames, pal: d.pal, onTarget: own ? own.onTarget : true, x: 0, y: 0, shake: own ? own.shake : MovesTab.info(m).power > 0, cur: 0 };
        toast(Tf('{n} frames were read: check them, then press Save', { n: d.frames.length })); rer();
      } catch (x) { toast(x.message, 'err'); } finally { App.busy(); }
    } });
    const sizeSel = h('select', {}, h('option', { value: 64 }, '64×64'), h('option', { value: 32 }, '32×32')), cutBox = h('input', { type: 'checkbox', checked: true });
    const up = h('div', { class: 'row wrap' }, h('button', { class: 'primary', onclick: () => pick.click() }, '🖼 ' + T('Upload a GIF or a picture…')), pick,
      own ? '' : h('label', {}, T('Size') + ' ', sizeSel), h('label', {}, cutBox, ' ' + T('Remove the background')));
    if (!own) return h('div', {}, h('p', { class: 'muted' }, T('The GIF replaces the whole animation: its frames play on the Pokémon you choose, in one palette of 15 colours.')), up);
    const s = own, f = s.frames[s.cur], ed = PixelEditor({ w: s.size, h: s.size, px: f.px, pal: s.pal, transparent: true, zoom: s.size === 64 ? 6 : 12, name: 'move_' + m + '_' + (s.cur + 1) });
    const keepPal = () => { s.pal = ed.pal.slice(); }, go = i => { keepPal(); s.cur = Math.max(0, Math.min(s.frames.length - 1, i)); rer(); };
    const total = s.frames.reduce((a, x) => a + x.dur, 0);
    return h('div', {}, up,
      h('div', { class: 'row wrap', style: { marginTop: '6px' } }, h('input', { type: 'range', min: 0, max: s.frames.length - 1, value: s.cur, style: { width: '260px' }, onchange: e => go(+e.target.value) }),
        h('b', {}, Tf('Frame {n} of {t}', { n: s.cur + 1, t: s.frames.length })), h('button', { onclick: () => go(s.cur - 1) }, '◀'), h('button', { onclick: () => go(s.cur + 1) }, '▶')),
      h('div', { class: 'row wrap' },
        h('label', {}, T('Time of this frame') + ' ', h('input', { type: 'number', min: 1, max: 63, value: f.dur, style: { width: '60px' }, onchange: e => { f.dur = Math.max(1, Math.min(63, +e.target.value || 1)); keepPal(); rer(); } }), ' ' + T('game frames (60 = a second)')),
        h('button', { onclick: () => { s.frames.splice(s.cur + 1, 0, { px: f.px.slice(), dur: f.dur }); go(s.cur + 1); } }, T('Copy this frame')),
        s.frames.length > 1 ? h('button', { class: 'mu-x', onclick: () => { s.frames.splice(s.cur, 1); go(s.cur); } }, T('Delete this frame')) : ''),
      ed.el,
      h('div', { class: 'row wrap' },
        h('label', {}, T('Shown on') + ' ', h('select', { onchange: e => { s.onTarget = e.target.value === '1'; } }, h('option', { value: 1, selected: s.onTarget }, T('the target')), h('option', { value: 0, selected: !s.onTarget }, T('the attacker')))),
        h('label', {}, h('input', { type: 'checkbox', checked: s.shake, onchange: e => { s.shake = e.target.checked; } }), ' ' + T('The target shakes')),
        h('span', { class: 'muted' }, Tf('{f} frames · {s} seconds', { f: s.frames.length, s: (total / 60).toFixed(1) }))),
      h('div', { class: 'row wrap', style: { marginTop: '6px' } },
        h('button', { class: 'primary', onclick: () => { keepPal(); try { writeOwn(s); shots = null; toast(T('The animation was saved')); rer(); } catch (x) { toast(x.message, 'err'); } } }, '💾 ' + T('Save the animation')),
        isCustom(m) ? h('button', { onclick: async () => { if (!(await ask(T('Go back to the original animation of this move?')))) return; R().wptr(table() + m * 4, origScript(m)); R().dirty = true; own = null; shots = null; usageVer = -1; toast(T('The original animation is back')); rer(); } }, '↶ ' + T('Back to the original animation')) : ''));
  }
  function panel(m, rer) {
    const box = h('div', { class: 'tr-sec' }, h('h4', {}, '🎬 ' + T('Animation')));
    if (!supported()) { box.append(h('p', { class: 'muted' }, T('Editing move animations works on FireRed.'))); return box; }
    box.append(h('div', { class: 'row wrap' }, h('button', { onclick: () => capture(m, rer) }, '▶ ' + T('Show it in a real battle')),
      h('span', { class: 'muted' }, T('The move runs in the game and every second frame is photographed (a few seconds).'))));
    if (shots && shots.m === m) box.append(viewer());
    box.append(h('details', { class: 'hdr', open: !!(own && own.m === m) }, h('summary', {}, '🎞 ' + T('Own frames (GIF)')), ownBox(m, rer)));
    box.append(h('details', { class: 'hdr' }, h('summary', {}, '🎨 ' + T('The graphics of this animation')), sheetsBox(m, rer)));
    return box;
  }
  return { panel, parse, scriptOf, readOwn, supported, _test: { decode, writeOwn, get own() { return own; } } };
})();
