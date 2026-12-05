// Kachol-Lavan: the chameleon of Tel Aviv (317) evolves by gender (Z:\Projects\Pokemon Editor\Kachol Lavan\Docs\פוקימונים-חדשים.md, family 11):
// a male with the Pride Stone -> 386, a female with the Rainbow Stone -> 387. Each stone does nothing on the other gender.
//   1. the gender-stone patch (gender_stone.py): evolution methods 16 = stone, males only / 17 = stone, females only
//   2. two new items in free slots 99 and 100, made like the Fire Stone, with their own icons (the Water Stone's shape,
//      pride-flag stripes / a pale crystal with a rainbow across it)
//   3. 317's evolutions, and both stones in the Tel Aviv mart
//   eval(await Host.readText('Z:/Projects/Pokemon Editor/editor/tools/kl/cham_stones.js')); chamStones()
window.chamStones = function () {
  const r = App.rom, O = App.game.offsets, rep = [];
  const PRIDE = 99, RAINBOW = 100, TPL = 95, SHAPE = 97, CHAM = 317, MALE = 386, FEMALE = 387;
  // 1. the hook (gender_stone.py, position independent) and the jump at 0x080431A0
  const HOOK = '0888072804d010280ad0112808d003e048884a46904201d0124800471248004748884a469042f7d10ab44046002100220e4b00f016f80abc0006000e1c227a4308b40b4bd21808bc127cff2ae4d0904203d308881028e1d0dee708881128ddd0dae71847ad31040891310408fdfb0308f4472508';
  const code = Uint8Array.from(HOOK.match(/../g).map(x => parseInt(x, 16)));
  let hook = -1;
  if (r.r16(0x431A0) === 0x4801 && r.r16(0x431A2) === 0x4700) { hook = r.r32(0x431A8) - 0x08000001; rep.push('patch already there'); }
  else {
    if (r.r16(0x431A0) !== 0x8808 || r.r16(0x431A2) !== 0x2807) throw new Error('unexpected code at 0x080431A0');
    hook = r.writeNew(code, 4);
    if (hook & 3) throw new Error('hook not aligned');
    const j = new Uint8Array(12), dv = new DataView(j.buffer);
    dv.setUint16(0, 0x4801, true); dv.setUint16(2, 0x4700, true); dv.setUint16(4, 0x46C0, true); dv.setUint16(6, 0x46C0, true);
    dv.setUint32(8, (0x08000000 + hook + 1) >>> 0, true);
    r.write(0x431A0, j);
    rep.push('gender-stone hook at ' + hook.toString(16));
  }
  // 2. the stones
  const base = i => O.items + i * 44;
  const enc = s => Charmap.encode(s, { rtl: App.settings.rtl });
  const textAt = s => { const e = enc(s), d = new Uint8Array(e.length + 1); d.set(e); d[e.length] = 0xFF; return r.writeNew(d); };
  const icon = (stripes) => {
    const g = LZ.decompress(r.u8, r.ptr(O.itemIcons + SHAPE * 8)), p = LZ.decompress(r.u8, r.ptr(O.itemIcons + SHAPE * 8 + 4));
    const px = Gfx.tilesToPixels(g.data, 24, 24), op = Gfx.readPal(p.data, 0);
    const lum = c => (c & 31) * 3 + ((c >> 5) & 31) * 6 + ((c >> 10) & 31);
    const used = [...new Set(px)].filter(v => v), dark = used.reduce((a, v) => lum(op[v]) < lum(op[a]) ? v : a, used[0]);
    const ls = used.filter(v => v !== dark).map(v => lum(op[v])).sort((a, b) => a - b), mid = ls[ls.length >> 1], top = ls[ls.length - 1];
    let x0 = 24, y0 = 24, x1 = 0, y1 = 0;
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (px[y * 24 + x]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const HUES = [[228, 3, 3], [255, 140, 0], [255, 237, 0], [0, 128, 38], [36, 64, 142], [115, 41, 130]];
    const c555 = ([R, G, B]) => (R >> 3) | ((G >> 3) << 5) | ((B >> 3) << 10);
    const mix = (c, w, t) => c.map((v, i) => Math.round(v + (w[i] - v) * t));
    // 0 transparent, 1 outline, 2-7 the six colours, 8-13 the same lighter, 14 a white shine
    const pal = [0x7FFF, c555([40, 32, 48])];
    for (const hc of HUES) pal.push(c555(stripes ? hc : mix(hc, [255, 255, 255], 0.45)));
    for (const hc of HUES) pal.push(c555(mix(hc, [255, 255, 255], stripes ? 0.4 : 0.7)));
    pal.push(0x7FFF); while (pal.length < 16) pal.push(0);
    const out = new Uint8Array(24 * 24);
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
      const v = px[y * 24 + x]; if (!v) continue;
      if (v === dark) { out[y * 24 + x] = 1; continue; }
      const L0 = lum(op[v]);
      const band = stripes ? Math.min(5, Math.floor((y - y0) * 6 / (y1 - y0 + 1)))
        : Math.min(5, Math.floor(((x - x0) + (y - y0)) * 6 / (x1 - x0 + y1 - y0 + 2)));
      out[y * 24 + x] = L0 >= top ? 14 : L0 > mid ? 8 + band : 2 + band;
    }
    return { px: out, pal };
  };
  const make = (id, name, desc, stripes) => {
    const src = r.u8.slice(base(TPL), base(TPL) + 44), nm = new Uint8Array(14);
    nm.set(enc(name).slice(0, 13)); src.set(nm, 0);
    new DataView(src.buffer).setUint16(14, id, true);
    r.write(base(id), src);
    r.wptr(base(id) + 20, textAt(desc));
    const fx = ItemFx.readEffect(TPL); if (fx) ItemFx.writeEffect(id, fx);
    const ic = icon(stripes);
    r.wptr(O.itemIcons + id * 8, r.writeNew(LZ.compress(Gfx.pixelsToTiles(ic.px, 24, 24))));
    r.wptr(O.itemIcons + id * 8 + 4, r.writeNew(LZ.compress(Gfx.palBytes(ic.pal))));
    rep.push('item ' + id + ' ' + name);
  };
  make(PRIDE, 'אבן הגאווה', 'אבן בצבעי דגל הגאווה.\\nמפתחת זיקיתון זכר.', true);
  make(RAINBOW, 'אבן הקשת', 'גביש שמפזר את צבעי הקשת.\\nמפתח זיקיתון נקבה.', false);
  // 3. evolutions and the shop
  const ev = O.evolutions + CHAM * 40, e = new Uint8Array(40), dv = new DataView(e.buffer);
  [[16, PRIDE, MALE], [17, RAINBOW, FEMALE]].forEach(([m, it, to], k) => { dv.setUint16(k * 8, m, true); dv.setUint16(k * 8 + 2, it, true); dv.setUint16(k * 8 + 4, to, true); });
  r.write(ev, e);
  const shop = ItemsTab.shops().find(s => s.where.some(w => w.g === 6 && w.n === 3));
  if (shop && !shop.items.includes(PRIDE)) {
    const items = shop.items.concat([PRIDE, RAINBOW]), arr = new Uint8Array(items.length * 2 + 2), sv = new DataView(arr.buffer);
    items.forEach((v, k) => sv.setUint16(k * 2, v, true));
    const dest = r.writeNew(arr); for (const a of shop.at) r.wptr(a, dest);
    rep.push('Tel Aviv mart: ' + items.length + ' items');
  }
  App.lists = null; r.dirty = true;
  return rep;
};
'chamStones ready';
