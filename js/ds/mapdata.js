// Ember Studio DS: the maps of Platinum, HeartGold and SoulSilver, without the page (also runs in node for the tests).
// What is where (checked on the three US games, tests/ds/maps.js):
//   map matrices   the grid of 32×32 chunks of a place (matrix 0 = the whole region), which chunk and which map is in each cell
//   land data      one chunk: 32×32 permissions (behaviour + blocked), the buildings, the 3D model, the ground heights
//   zone events    one map's people, warps, signs and triggers, at tile coordinates of its matrix
//   map headers    24 bytes a map in the game code (arm9): matrix, events, music, weather, wild area, place name
// HeartGold / SoulSilver keep their game code packed (BLZ): it is unpacked here to read the headers; writing it is not
// supported, so their headers are read-only. Platinum's code is not packed.
//
// Edits are kept as small immutable values in img.overrides, so DSGame's History (it keeps the Map by reference) works:
//   zone events     the NARC rebuilt (it is small)
//   'maps:perm'     Map(land file -> 2048 bytes of permissions): a new Map per step, the untouched chunks shared. The
//                   land NARC is 16–19 MB: rebuilding it on every stroke would keep a copy per History step
//   'arm9:headers'  { off, bytes }: Platinum's header table
// build() is wrapped once (installBuild) to write these into the new image; the image is never changed.
'use strict';

const DSMaps = (() => {
  const N = typeof NDS !== 'undefined' ? NDS : require('./nds.js');
  const { u16, u32, w16, w32 } = N;
  const s16 = (a, o) => (u16(a, o) << 16) >> 16, s32 = (a, o) => u32(a, o) | 0;

  const FILES = {
    pt: { matrix: 'fielddata/mapmatrix/map_matrix.narc', land: 'fielddata/land_data/land_data.narc', events: 'fielddata/eventdata/zone_event.narc',
      area: 'fielddata/areadata/area_data.narc', mapname: 'fielddata/maptable/mapname.bin', loc: 433 },
    hgss: { matrix: 'a/0/4/1', land: 'a/0/6/5', events: 'a/0/3/2', area: 'a/0/4/2', mapname: 'fielddata/maptable/mapname.bin', loc: 279 },
  };
  const kindOf = img => img.code.startsWith('CPU') ? 'pt' : /^IP[KG]/.test(img.code) ? 'hgss' : null;
  const PERM = 'maps:perm', HDRS = 'arm9:headers';

  // ---------- the game code ----------
  // the module params of the arm9 (magic 0xDEC00621 0x2106C0DE at +0x1C): where the packed part ends (0 = not packed)
  function moduleParams(a) {
    for (let o = 0x1C; o + 8 <= Math.min(a.length, 0x8000); o += 4) if (u32(a, o) === 0xDEC00621 && u32(a, o + 4) === 0x2106C0DE) return o - 0x1C;
    return -1;
  }
  // BLZ (backwards LZ, the DS SDK's packer): the footer is u32 (packed length | header length << 24), u32 growth
  function blz(a) {
    const end = a.length, inc = u32(a, end - 4);
    if (!inc) return a.slice();
    const hdr = a[end - 5], enc = u32(a, end - 8) & 0xFFFFFF, dec = end - enc;
    if (hdr < 8 || enc > end || dec < 0) throw new Error('The game code is packed in a way Ember Studio DS does not know');
    const out = new Uint8Array(end + inc); out.set(a.subarray(0, dec));
    let p = end - hdr, r = out.length;
    while (r > dec) {
      if (p <= dec) throw new Error('The packed game code ends too soon');
      const f = a[--p];
      for (let m = 0x80; m && r > dec; m >>= 1) {
        if (!(f & m)) { out[--r] = a[--p]; continue; }
        const hi = a[--p], lo = a[--p], v = hi << 8 | lo, d = (v & 0xFFF) + 3;
        for (let n = (v >> 12) + 3; n > 0 && r > dec; n--) { r--; out[r] = out[r + d]; }
      }
    }
    if (p !== dec) throw new Error('The packed game code did not unpack cleanly');   // the packed bytes end exactly where the unpacked ones start
    return out;
  }
  // the arm9 as the game runs it -> { u8, packed }
  const codeCache = new WeakMap();
  function code(img) {
    if (codeCache.has(img)) return codeCache.get(img);
    const i9 = img.arm9, a = img.u8.subarray(i9.off, i9.off + i9.size), mp = moduleParams(a);
    const end = mp >= 0 ? u32(a, mp + 0x14) : 0;
    let r;
    if (!end) r = { u8: a, packed: false };
    else { const n = end - i9.ram, un = blz(a.subarray(0, n)), all = new Uint8Array(un.length + a.length - n); all.set(un); all.set(a.subarray(n), un.length); r = { u8: all, packed: true }; }
    codeCache.set(img, r);
    return r;
  }

  // ---------- map headers ----------
  const HDR = {
    pt: [['area', 0, 1], ['objects', 1, 1], ['matrix', 2, 2], ['script', 4, 2], ['levelScript', 6, 2], ['text', 8, 2], ['musicDay', 10, 2], ['musicNight', 12, 2],
      ['wild', 14, 2], ['events', 16, 2], ['loc', 18, 1], ['popup', 19, 1], ['weather', 20, 1], ['camera', 21, 1], ['flags', 22, 2]],
    hgss: [['wild', 0, 1], ['area', 1, 1], ['bits2', 2, 2], ['matrix', 4, 2], ['script', 6, 2], ['levelScript', 8, 2], ['text', 10, 2], ['musicDay', 12, 2],
      ['musicNight', 14, 2], ['events', 16, 2], ['loc', 18, 1], ['b19', 19, 1], ['bits', 20, 4]],
  };
  const NONE = { pt: 0xFFFF, hgss: 0xFF };
  function readHeader(kind, a, o) {
    const h = {};
    for (const [k, at, n] of HDR[kind]) h[k] = n === 1 ? a[o + at] : n === 2 ? u16(a, o + at) : u32(a, o + at);
    if (kind === 'pt') { h.mapType = h.flags & 0x7F; h.battleBG = (h.flags >> 7) & 0x1F; h.fly = !!(h.flags & 0x8000); }
    else { h.weather = (h.bits >>> 1) & 0x7F; h.mapType = (h.bits >>> 8) & 0xF; h.camera = (h.bits >>> 12) & 0x3F; h.battleBG = (h.bits >>> 20) & 0x1F; h.fly = !!(h.bits & 0x10000000); }
    if (h.wild === NONE[kind]) h.wild = -1;
    return h;
  }
  function encodeHeader(kind, h) {
    const a = new Uint8Array(24), v = Object.assign({}, h);
    if (v.wild === -1) v.wild = NONE[kind];
    if (kind === 'hgss') v.bits = ((v.bits & ~(0x7F << 1)) | ((v.weather & 0x7F) << 1)) >>> 0;
    for (const [k, at, n] of HDR[kind]) { const x = v[k] >>> 0; if (n === 1) a[at] = x & 255; else if (n === 2) w16(a, at, x); else w32(a, at, x); }
    return a;
  }
  // the header table, found by its shape: music in 1000–1300 and every number inside its file (one record a map:
  // the count is the length of mapname.bin / 16)
  function findHeaders(kind, a, lim, count) {
    const mus = v => v >= 1000 && v <= 1300;
    const ok = o => {
      const h = readHeader(kind, a, o);
      return mus(h.musicDay) && mus(h.musicNight) && h.events < lim.events && h.matrix < lim.matrix && h.area < lim.area && (h.wild < 0 || h.wild < lim.wild);
    };
    for (let s = 0; s + count * 24 <= a.length; s += 4) {
      if (!ok(s)) continue;
      let n = 1; while (n < count && ok(s + n * 24)) n++;
      if (n === count) return s;
    }
    return -1;
  }

  // ---------- map matrix ----------
  function parseMatrix(a) {
    const w = a[0], h = a[1], n = w * h, nl = a[4];
    const m = { w, h, name: String.fromCharCode(...a.subarray(5, 5 + nl)), headers: null, alt: null, land: [] };
    let p = 5 + nl;
    if (a[2]) { m.headers = []; for (let i = 0; i < n; i++) m.headers.push(u16(a, p + i * 2)); p += n * 2; }
    if (a[3]) { m.alt = Array.from(a.subarray(p, p + n)); p += n; }
    for (let i = 0; i < n; i++) m.land.push(u16(a, p + i * 2));
    if (p + n * 2 !== a.length) throw new Error('A map matrix that is not the size it should be');
    return m;
  }
  function encodeMatrix(m) {
    const n = m.w * m.h, a = new Uint8Array(5 + m.name.length + (m.headers ? n * 2 : 0) + (m.alt ? n : 0) + n * 2);
    a[0] = m.w; a[1] = m.h; a[2] = m.headers ? 1 : 0; a[3] = m.alt ? 1 : 0; a[4] = m.name.length;
    for (let i = 0; i < m.name.length; i++) a[5 + i] = m.name.charCodeAt(i);
    let p = 5 + m.name.length;
    if (m.headers) { m.headers.forEach((v, i) => w16(a, p + i * 2, v)); p += n * 2; }
    if (m.alt) { a.set(m.alt, p); p += n; }
    m.land.forEach((v, i) => w16(a, p + i * 2, v));
    return a;
  }

  // ---------- land data (one chunk) ----------
  const PROP = 48;
  const permAt = (kind, a) => kind === 'hgss' ? 20 + u16(a, 18) : 16;
  function parseLand(kind, a) {
    const sz = [u32(a, 0), u32(a, 4), u32(a, 8), u32(a, 12)];
    let p = 16, sound = null;
    if (kind === 'hgss') { if (u16(a, 16) !== 0x1234) throw new Error('A chunk without its 0x1234 mark'); sound = a.subarray(20, 20 + u16(a, 18)); p = 20 + sound.length; }
    const L = { sound, permAt: p, perm: a.subarray(p, p + sz[0]), props: [], propsTail: null, model: null, bdhc: null };
    p += sz[0];
    for (let i = 0; i < Math.floor(sz[1] / PROP); i++, p += PROP) {
      L.props.push({ model: u32(a, p), x: s32(a, p + 4), y: s32(a, p + 8), z: s32(a, p + 12), rx: s32(a, p + 16), ry: s32(a, p + 20), rz: s32(a, p + 24),
        sx: s32(a, p + 28), sy: s32(a, p + 32), sz: s32(a, p + 36), d0: u32(a, p + 40), d1: u32(a, p + 44) });
    }
    L.propsTail = a.subarray(p, p + sz[1] % PROP); p += sz[1] % PROP;   // one Platinum chunk (506) has 146 bytes of buildings: 3 and 2 more
    L.model = a.subarray(p, p + sz[2]); p += sz[2];
    L.bdhc = a.subarray(p, p + sz[3]); p += sz[3];
    if (sz[0] !== 2048 || p !== a.length) throw new Error('A chunk that is not the size it should be');
    return L;
  }
  function encodeLand(kind, L) {
    const tail = L.propsTail ? L.propsTail.length : 0, head = kind === 'hgss' ? 20 + L.sound.length : 16;
    const a = new Uint8Array(head + L.perm.length + L.props.length * PROP + tail + L.model.length + L.bdhc.length);
    w32(a, 0, L.perm.length); w32(a, 4, L.props.length * PROP + tail); w32(a, 8, L.model.length); w32(a, 12, L.bdhc.length);
    if (kind === 'hgss') { w16(a, 16, 0x1234); w16(a, 18, L.sound.length); a.set(L.sound, 20); }
    let p = head; a.set(L.perm, p); p += L.perm.length;
    for (const q of L.props) { [q.model, q.x, q.y, q.z, q.rx, q.ry, q.rz, q.sx, q.sy, q.sz, q.d0, q.d1].forEach((v, k) => w32(a, p + k * 4, v >>> 0)); p += PROP; }
    if (tail) { a.set(L.propsTail, p); p += tail; }
    a.set(L.model, p); p += L.model.length; a.set(L.bdhc, p);
    return a;
  }

  // ---------- zone events ----------
  // the fields of each kind of event, in their order in the file (all u16 but the ones marked)
  const EV = {
    bg: { size: 20, f: [['script', 0], ['type', 2], ['x', 4, 4], ['z', 8, 4], ['y', 12, 4], ['dir', 16], ['pad', 18]] },
    obj: { size: 32, f: [['id', 0], ['gfx', 2], ['move', 4], ['trainer', 6], ['flag', 8], ['script', 10], ['dir', 12, 2, true], ['p0', 14], ['p1', 16], ['p2', 18],
      ['rx', 20, 2, true], ['rz', 22, 2, true], ['x', 24], ['z', 26], ['y', 28, 4]] },
    warp: { size: 12, f: [['x', 0], ['z', 2], ['header', 4], ['anchor', 6], ['y', 8, 4]] },
    trig: { size: 16, f: [['script', 0], ['x', 2], ['z', 4], ['w', 6], ['l', 8], ['y', 10], ['value', 12], ['var', 14]] },
  };
  const KINDS = ['bg', 'obj', 'warp', 'trig'];
  function parseEvents(a) {
    const E = {}; let p = 0;
    for (const k of KINDS) {
      const n = u32(a, p), { size, f } = EV[k]; p += 4; E[k] = [];
      if (p + n * size > a.length) throw new Error('An events file that is not the size it should be');
      for (let i = 0; i < n; i++, p += size) {
        const e = {};
        for (const [name, at, b = 2, signed] of f) e[name] = b === 4 ? s32(a, p + at) : signed ? s16(a, p + at) : u16(a, p + at);
        E[k].push(e);
      }
    }
    if (p !== a.length) throw new Error('An events file with bytes after its events');
    return E;
  }
  function encodeEvents(E) {
    let n = 16; for (const k of KINDS) n += E[k].length * EV[k].size;
    const a = new Uint8Array(n); let p = 0;
    for (const k of KINDS) {
      const { size, f } = EV[k]; w32(a, p, E[k].length); p += 4;
      for (const e of E[k]) { for (const [name, at, b = 2] of f) { const v = e[name] | 0; if (b === 4) w32(a, p + at, v >>> 0); else w16(a, p + at, v & 0xFFFF); } p += size; }
    }
    return a;
  }

  // ---------- names (the decompilations' names; the game's own text comes from the ROM) ----------
  const BEH = {
    pt: { 0x00: 'Ground', 0x02: 'Tall grass', 0x03: 'Very tall grass', 0x08: 'Cave floor', 0x0B: 'Old Chateau floor', 0x0C: 'Mountain floor',
      0x10: 'River water', 0x13: 'Waterfall', 0x15: 'Sea water', 0x16: 'Puddle', 0x17: 'Shallow water', 0x1D: 'Puddle (no splash)', 0x20: 'Ice', 0x21: 'Sand',
      0x2C: 'Reflective floor', 0x2D: 'No Explorer Kit', 0x30: 'Blocks going east', 0x31: 'Blocks going west', 0x32: 'Blocks going north', 0x33: 'Blocks going south',
      0x34: 'Blocks north and east', 0x35: 'Blocks north and west', 0x36: 'Blocks south and east', 0x37: 'Blocks south and west',
      0x38: 'Ledge: jump east', 0x39: 'Ledge: jump west', 0x3A: 'Ledge: jump north', 0x3B: 'Ledge: jump south',
      0x40: 'Slide east', 0x41: 'Slide west', 0x42: 'Slide north', 0x43: 'Slide south', 0x49: 'Blocks north and south', 0x4A: 'Blocks east and west',
      0x4B: 'Rock Climb (north–south)', 0x4C: 'Rock Climb (east–west)', 0x56: 'Pastoria Gym: high', 0x57: 'Pastoria Gym: middle', 0x58: 'Pastoria Gym: low',
      0x59: 'Height from the 3D ground', 0x5A: 'Jump two north', 0x5B: 'Jump two south', 0x5C: 'Jump two west', 0x5D: 'Jump two east',
      0x5E: 'Stairs warp (east)', 0x5F: 'Stairs warp (west)', 0x62: 'Entrance warp (east)', 0x63: 'Entrance warp (west)', 0x64: 'Entrance warp (north)', 0x65: 'Entrance warp (south)',
      0x67: 'Warp panel', 0x69: 'Door', 0x6A: 'Escalator (turns)', 0x6B: 'Escalator', 0x6C: 'Warp (east)', 0x6D: 'Warp (west)', 0x6E: 'Warp (north)', 0x6F: 'Warp (south)',
      0x70: 'Bridge start', 0x71: 'Bridge', 0x72: 'Bridge over a cave', 0x73: 'Bridge over water', 0x74: 'Bridge over sand', 0x75: 'Bridge over snow',
      0x76: 'Bike bridge (north–south)', 0x77: 'Bike bridge (north–south) over grass', 0x78: 'Bike bridge (north–south) over water', 0x79: 'Bike bridge (north–south) over sand',
      0x7A: 'Bike bridge (east–west)', 0x7B: 'Bike bridge (east–west) over grass', 0x7C: 'Bike bridge (east–west) over water', 0x7D: 'Bike bridge (east–west) over sand',
      0x80: 'Table', 0x83: 'PC', 0x85: 'Town map', 0x86: 'TV', 0xA0: 'Berry patch', 0xA1: 'Deep snow', 0xA2: 'Deeper snow', 0xA3: 'Deepest snow',
      0xA4: 'Mud', 0xA5: 'Deep mud', 0xA6: 'Mud with grass', 0xA7: 'Deep mud with grass', 0xA8: 'Shallow snow', 0xA9: 'Snow with shadows',
      0xD7: 'Bike ramp (east)', 0xD8: 'Bike ramp (west)', 0xD9: 'Bike slope top', 0xDA: 'Bike slope bottom', 0xDB: 'Bike parking',
      0xE0: 'Small bookshelf', 0xE1: 'Bookshelf', 0xE2: 'Bookshelf 2', 0xE4: 'Trash can', 0xE5: 'Mart shelf', 0xEA: 'Small bookshelf 2', 0xEB: 'Mart shelf 2', 0xEC: 'Mart shelf 3' },
    hgss: { 0x00: 'Ground', 0x02: 'Tall grass', 0x03: 'Very tall grass', 0x06: 'Headbutt tree', 0x08: 'Cave floor', 0x10: 'River water', 0x11: 'Whirlpool',
      0x13: 'Waterfall', 0x15: 'Sea water', 0x16: 'Puddle', 0x17: 'Shallow water', 0x1D: 'Puddle (no splash)', 0x20: 'Ice', 0x21: 'Sand', 0x2C: 'Magma', 0x2D: 'Reflective floor',
      0x38: 'Ledge: jump east', 0x39: 'Ledge: jump west', 0x3A: 'Ledge: jump north', 0x3B: 'Ledge: jump south', 0x3C: 'Ladder (north)', 0x3D: 'Ladder (south)', 0x3E: 'Ladder (down)',
      0x40: 'Slide east', 0x41: 'Slide west', 0x42: 'Slide north', 0x43: 'Slide south', 0x4B: 'Rock Climb (north–south)', 0x4C: 'Rock Climb (east–west)', 0x4D: 'Stop sliding',
      0x5E: 'Stairs warp (east)', 0x5F: 'Stairs warp (west)', 0x62: 'Entrance warp (east)', 0x63: 'Entrance warp (west)', 0x64: 'Entrance warp (north)', 0x65: 'Entrance warp (south)',
      0x67: 'Warp panel', 0x69: 'Door', 0x6A: 'Escalator (turns)', 0x6B: 'Escalator', 0x6C: 'Warp (east)', 0x6D: 'Warp (west)', 0x6E: 'Warp (north)', 0x6F: 'Warp (south)',
      0x83: 'PC', 0x85: 'Town map', 0x86: 'TV', 0xA4: 'Mud', 0xA8: 'Snow', 0xE0: 'Small bookshelf', 0xE1: 'Bookshelf', 0xE2: 'Bookshelf 2', 0xE4: 'Trash can',
      0xE5: 'Mart shelf', 0xEA: 'Small bookshelf 2', 0xEB: 'Mart shelf 2', 0xEC: 'Mart shelf 3' },
  };
  const hex2 = v => v.toString(16).toUpperCase().padStart(2, '0');
  const behName = (kind, b) => BEH[kind][b] || 'Behaviour ' + hex2(b);
  // the colour group of a behaviour (the map is drawn by these): the numbers differ between the two games
  function behGroup(kind, b) {
    const named = BEH[kind][b] != null;
    if (b === 0) return 'ground';
    if (b === 2 || (kind === 'pt' && b === 0xA6)) return 'grass';
    if (b === 3 || (kind === 'pt' && b === 0xA7)) return 'tallgrass';
    if (kind === 'hgss' && b === 6) return 'tree';
    if (b === 0x15) return 'sea';
    if (b === 0x10 || b === 0x11 || b === 0x13 || b === 0x17) return 'water';
    if (b === 0x16 || b === 0x1D) return 'puddle';
    if (b === 0x20) return 'ice';
    if (b === 0x21) return 'sand';
    if (b === 0x08 || b === 0x0B || b === 0x0C) return 'cave';
    if (b >= 0x38 && b <= 0x3B || (kind === 'pt' && b >= 0x5A && b <= 0x5D)) return 'ledge';
    if (kind === 'pt' && (b >= 0x30 && b <= 0x37 || b === 0x49 || b === 0x4A)) return 'wall';
    if (b >= 0x40 && b <= 0x43 || (kind === 'hgss' && b === 0x4D)) return 'slide';
    if (b === 0x4B || b === 0x4C) return 'climb';
    if (b === 0x5E || b === 0x5F || b >= 0x62 && b <= 0x6F && named || (kind === 'hgss' && b >= 0x3C && b <= 0x3E)) return 'warp';
    if (kind === 'pt' && b >= 0x70 && b <= 0x7D) return 'bridge';
    if (kind === 'pt' && b >= 0xA1 && b <= 0xA3 || b === 0xA8) return 'snow';             // 0xA9 is named for snow but used in Twinleaf and at Lake Verity
    if (b === 0xA4 || (kind === 'pt' && b === 0xA5)) return 'mud';
    if (kind === 'hgss' && b === 0x2C) return 'magma';
    if (kind === 'pt' && b === 0xA0) return 'berry';
    if (kind === 'pt' && b >= 0xD7 && b <= 0xDB) return 'bike';
    if (b === 0x80 || b === 0x83 || b === 0x85 || b === 0x86 || b >= 0xE0 && b <= 0xEC && named) return 'thing';
    return 'other';
  }
  const WEATHER = {
    pt: { 0: 'Clear', 1: 'Cloudy', 2: 'Rain', 3: 'Heavy rain', 4: 'Thunderstorm', 5: 'Snow', 6: 'Heavy snow', 7: 'Blizzard', 8: 'Clear (8)', 9: 'Ashfall',
      10: 'Sandstorm', 11: 'Hail', 12: 'Spirits', 13: 'Clear (13)', 14: 'Fog', 15: 'Deep fog', 16: 'Dark: needs Flash',
      32: 'Route 212 south (changes over the year)', 33: 'Route 213 (changes over the year)', 34: 'Route 216 (changes over the year)',
      35: 'Acuity Lakefront (changes over the year)', 36: 'Snowpoint City (changes over the year)' },
    hgss: { 0: 'Sunny', 1: 'Rain', 2: 'Heavy rain', 3: 'Thunderstorm', 5: 'Snow', 6: 'Blizzard', 7: 'Sandstorm', 8: 'Diamond dust', 11: 'Dark: needs Flash', 12: 'Dark: needs Flash (2)', 13: 'Low light' },
  };
  const weatherName = (kind, v) => WEATHER[kind][v] || 'Weather ' + v;
  const MAPTYPE = { pt: ['None', 'Town or city', 'Outdoors', 'Cave', 'Indoors', 'Pokémon Center', 'Underground'], hgss: ['None', 'Town or city', 'Route', 'Cave', 'Indoors', 'Pokémon Center', 'Underground'] };
  const CAMERA = ['Default', 'Pastoria Gym', 'Zoomed in', 'Canalave Gym', 'Indoors (flat)', 'Spear Pillar', 'Mt. Coronet south', 'Mt. Coronet north', 'Stark Mountain room 2',
    'Oreburgh Gym', 'Veilstone Gym', 'A little zoomed out', 'Cave', 'Iron Island cave', 'Hall of Origin', 'Lake Acuity'];
  const DIRS = ['up', 'down', 'left', 'right'];
  // Platinum's movement types (the decompilation's names; HeartGold / SoulSilver have no names for them yet)
  const MOVES_PT = ['Stands still', 'Player', 'Looks around', 'Wanders around', 'Wanders up and down', 'Wanders left and right', 'Looks up and left', 'Looks up and right',
    'Looks down and left', 'Looks down and right', 'Looks up, down and left', 'Looks up, down and right', 'Looks up, left and right', 'Looks down, left and right',
    'Looks up', 'Looks down', 'Looks left', 'Looks right', 'Turns counterclockwise', 'Turns clockwise', 'Walks back and forth'];
  const moveName = (kind, v) => kind === 'pt' && MOVES_PT[v] ? MOVES_PT[v] : kind === 'pt' && v >= 21 && v <= 44 ? 'Walks a square (' + v + ')' : kind === 'pt' && v === 45 ? 'Looks up and down'
    : kind === 'pt' && v === 46 ? 'Looks left and right' : kind === 'pt' && v === 48 ? 'Follows the player' : 'Movement ' + v;
  const BGTYPE = ['Facing it', 'Sign', 'Hidden item'];

  // ---------- the build wrapper: the string keys of img.overrides written into the new image ----------
  function writePerms(img, out, perms) {
    const kind = kindOf(img); if (!kind) return;
    const id = img.id(FILES[kind].land), s = u32(out, img.fatOff + id * 8), e = u32(out, img.fatOff + id * 8 + 4);
    const files = N.NARC.parse(out.subarray(s, e)).files;
    for (const [i, p] of perms) {
      const f = files[i];
      if (!f || u32(f, 0) !== p.length) throw new Error('Map chunk ' + i + ' is not where it should be');
      f.set(p, permAt(kind, f));                     // f is a view into the new image
    }
  }
  function installBuild() {
    const P = N.Image.prototype;
    if (P.build.dsKeys) return;
    const base = P.build;
    const build = function () {
      const own = [...this.overrides.keys()].filter(k => typeof k === 'string' && (k === PERM || k.startsWith('arm9:')));
      if (!own.length) return base.call(this);
      const kept = own.map(k => [k, this.overrides.get(k)]);
      for (const k of own) this.overrides.delete(k);
      try {
        const out = base.call(this);
        for (const [k, v] of kept) {
          if (k === PERM) writePerms(this, out.u8, v);
          else {
            if (code(this).packed) throw new Error('This game keeps its code packed: Ember Studio DS cannot write it');
            if (v.off < 0 || v.off + v.bytes.length > this.arm9.size) throw new Error('A change outside the game code');
            out.u8.set(v.bytes, this.arm9.off + v.off);
          }
        }
        return out;
      } finally { for (const [k, v] of kept) this.overrides.set(k, v); }
    };
    build.dsKeys = true;
    P.build = build;
  }
  installBuild();

  // ---------- the maps of one open game ----------
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  class Maps {
    constructor(g) {
      this.g = g; this.img = g.img; this.kind = kindOf(g.img);
      if (!this.kind) throw new Error('Not a game with maps Ember Studio DS knows');
      this.F = FILES[this.kind];
      for (const k of ['matrix', 'land', 'events', 'area', 'mapname']) if (!this.img.has(this.F[k])) throw new Error('This ROM has no ' + this.F[k]);
      const mn = this.img.file(this.F.mapname);
      this.ids = []; for (let i = 0; i < mn.length / 16; i++) this.ids.push(String.fromCharCode(...mn.subarray(i * 16, i * 16 + 16)).replace(/\0[\s\S]*$/, ''));
      this.code = code(this.img);
      const lim = { events: this.arcOf('events').length, matrix: this.arcOf('matrix').length, area: this.arcOf('area').length, wild: g.encCount };
      this.tableOff = findHeaders(this.kind, this.code.u8, lim, this.ids.length);
      if (this.tableOff < 0) throw new Error('The map headers were not found in the game code');
      this.cache = new Map();
    }
    get count() { return this.ids.length; }
    get writable() { return !this.code.packed; }         // the headers: Platinum only
    // a NARC of the game as it is now (parsed again when its file changed)
    arcOf(k) {
      const id = this.img.id(this.F[k]), o = this.img.overrides.get(id) || null;
      this._arcs = this._arcs || {};
      let c = this._arcs[k];
      if (!c || c.o !== o) { const n = N.NARC.parse(this.img.file(id)); c = this._arcs[k] = { o, id, files: n.files, opts: { fnt: n.fnt, pad: n.pad, flags: n.flags } }; }
      return c.files;
    }
    memo(key, dep, fn) { const c = this.cache.get(key); if (c && c.dep === dep) return c.v; const v = fn(); this.cache.set(key, { dep, v }); return v; }

    // ---------- headers ----------
    table() { const o = this.img.overrides.get(HDRS); return o ? o.bytes : this.code.u8.subarray(this.tableOff, this.tableOff + this.count * 24); }
    headers() {
      const t = this.table();
      return this.memo('headers', t, () => this.ids.map((id, i) => Object.assign(readHeader(this.kind, t, i * 24), { i, id })));
    }
    header(i) { return this.headers()[i]; }
    places() { return this.g.lines(this.F.loc); }
    placeName(i) { const h = this.header(i); return (h && this.places()[h.loc]) || '—'; }
    // what a person or sign of map i says: the first message its script shows and waits on (Platinum: command 0x2C
    // with the line, then 0x31; HeartGold and SoulSilver: 0x2D, then 0x32), or a sign's board text (0x39 then 0x3A and
    // the line; HGSS 0x3A, 0x3B), from the map's text; looked for up to where the next script starts. Scripts of other files
    // (numbers past the map's own) and scripts that only talk through other commands give ''
    says(i, script) {
      const h = this.header(i); if (!h || !script || !this.g.lines) return '';
      const S = this._scr || (this._scr = N.NARC.parse(this.img.file(this.kind === 'pt' ? 'fielddata/script/scr_seq.narc' : 'a/0/1/2')).files);
      const d = S[h.script]; if (!d) return '';
      const v = new DataView(d.buffer, d.byteOffset, d.byteLength), at = [];
      for (let p = 0; p + 4 <= d.length && v.getUint16(p, true) !== 0xFD13; p += 4) at.push(p + 4 + v.getInt32(p, true));
      if (script > at.length) return '';
      let o = at[script - 1];
      const stop = Math.min(d.length, o + 400, ...at.filter(x => x > o));       // the next script starts there
      for (let k = 0; k < 8 && o >= 0 && o + 6 <= d.length; k++) {        // the usual opening (a sound, lock, face the player), then a jump
        const c = v.getUint16(o, true);
        if (c === 0x49 || c === 0x4B) o += 4; else if (c === 0x60 || c === 0x61 || c === 0x68) o += 2; else if (c === 0x16) o += 6 + v.getInt32(o + 2, true); else break;
      }
      if (o < 0 || o >= d.length) return '';
      const end = o < at[script - 1] || o > stop ? Math.min(d.length, o + 400, ...at.filter(x => x > o)) : stop, op = this.kind === 'pt' ? 0x2C : 0x2D, wait = op + 5;
      let lines; try { lines = this.g.lines(h.text); } catch (e) { return ''; }
      for (let p = o; p + 5 <= end; p++) {                  // a whole pattern before the end
        if (d[p] === op && d[p + 1] === 0 && d[p + 3] === wait && d[p + 4] === 0 && d[p + 2] < lines.length) return lines[d[p + 2]];
        // a sign's board text: 0x3A then 0x3B and the line (Platinum one lower: 0x39, 0x3A)
        if (d[p] === op + 13 && d[p + 1] === 0 && d[p + 2] === op + 14 && d[p + 3] === 0 && d[p + 4] < lines.length) return lines[d[p + 4]];
      }
      return '';
    }
    // a header field changed (Platinum): one new table in 'arm9:headers'. Call inside a History step.
    setHeader(i, k, v) {
      if (!this.writable) throw new Error('HeartGold and SoulSilver keep their game code packed: map headers can only be read here');
      const h = Object.assign({}, this.header(i)); h[k] = v;
      if (k === 'mapType') h.flags = (h.flags & ~0x7F) | (v & 0x7F);
      const t = this.table().slice(), b = encodeHeader(this.kind, h);
      if (same(b, t.subarray(i * 24, i * 24 + 24))) return false;
      t.set(b, i * 24);
      this.img.overrides.set(HDRS, { off: this.tableOff, bytes: t });
      return true;
    }

    // ---------- matrices ----------
    matrix(i) { const f = this.arcOf('matrix'); return this.memo('mx' + i, f, () => parseMatrix(f[i])); }
    get matrixCount() { return this.arcOf('matrix').length; }
    // the cells of map (header) i in its matrix: those with its number in the matrix's header table, else every cell
    cells(i) {
      const h = this.header(i), m = this.matrix(h.matrix), out = [];
      for (let c = 0; c < m.w * m.h; c++) if (m.land[c] !== 0xFFFF && (!m.headers || m.headers[c] === i)) out.push(c);
      return out;
    }
    // which maps show each land file (to warn that a chunk is shared): land -> [header numbers]
    landUsers() {
      return this.memo('landUsers', this.table(), () => {
        const by = new Map(), add = (l, i) => { if (!by.has(l)) by.set(l, new Set()); by.get(l).add(i); };
        const byMx = new Map(); this.headers().forEach(h => { if (!byMx.has(h.matrix)) byMx.set(h.matrix, []); byMx.get(h.matrix).push(h.i); });
        for (const [mi, hs] of byMx) {
          if (mi >= this.matrixCount) continue;
          const m = this.matrix(mi);
          for (let c = 0; c < m.w * m.h; c++) { const l = m.land[c]; if (l === 0xFFFF) continue; if (m.headers) { if (hs.includes(m.headers[c])) add(l, m.headers[c]); } else for (const i of hs) add(l, i); }
        }
        return by;
      });
    }

    // ---------- chunks ----------
    get landCount() { return this.arcOf('land').length; }
    land(l) { const f = this.arcOf('land'); return this.memo('land' + l, f, () => parseLand(this.kind, f[l])); }
    // the permissions of chunk l as they are now (2048 bytes: behaviour, flags; row by row)
    perm(l) { const o = this.img.overrides.get(PERM); return (o && o.get(l)) || this.land(l).perm; }
    // new permissions for some chunks: Map(l -> 2048 bytes). Call inside a History step. -> changed or not
    setPerms(edits) {
      const cur = this.img.overrides.get(PERM), m = new Map(cur || []);
      let changed = false;
      for (const [l, p] of edits) {
        if (p.length !== 2048) throw new Error('Permissions are 2048 bytes');
        if (same(p, this.perm(l))) continue;
        changed = true;
        if (same(p, this.land(l).perm)) m.delete(l); else m.set(l, p);
      }
      if (!changed) return false;
      if (m.size) this.img.overrides.set(PERM, m); else this.img.overrides.delete(PERM);
      return true;
    }

    // ---------- events ----------
    get eventCount() { return this.arcOf('events').length; }
    events(e) { const f = this.arcOf('events'); return this.memo('ev' + e, f, () => parseEvents(f[e])); }
    // events file e written back (a copy changed by the caller). Call inside a History step. -> changed or not
    setEvents(e, E) {
      const b = encodeEvents(E), f = this.arcOf('events');
      if (same(b, f[e])) return false;
      if (b.length >= 2048) throw new Error('The game cannot load this many events on one map');
      const c = this._arcs.events, files = f.slice(); files[e] = b;
      this.img.set(c.id, N.NARC.build(files, c.opts));
      return true;
    }
    // how many times the scripts of map i move the person with this id (command 0x5E, the id, then where the steps are)
    movesOf(i, id) {
      const h = this.header(i); if (!h) return 0;
      this.says(i, 1); const d = this._scr && this._scr[h.script]; if (!d) return 0;
      let n = 0;
      for (let p = 0; p + 8 <= d.length; p++) if (d[p] === 0x5E && d[p + 1] === 0 && (d[p + 2] | d[p + 3] << 8) === id) { const t = p + 8 + (d[p + 4] | d[p + 5] << 8 | d[p + 6] << 16 | d[p + 7] << 24); if (t > 0 && t < d.length) n++; }
      return n;
    }
    // the maps that use events file e (one file can serve two maps)
    eventUsers(e) { return this.headers().filter(h => h.events === e).map(h => h.i); }
    // the doors of every events file that lead into file e (to a map that uses it) at its door number from or past `from`:
    // [{ file, index, anchor }]. A door's anchor is a place in the list of doors of the file it leads into
    incoming(e, from = 0) {
      const users = new Set(this.eventUsers(e)), out = [];
      for (let f = 0; f < this.eventCount; f++) {
        let E; try { E = this.events(f); } catch (er) { continue; }
        E.warp.forEach((w, j) => { if (users.has(w.header) && w.anchor >= from && w.anchor < 0x100) out.push({ file: f, index: j, anchor: w.anchor }); });
      }
      return out;
    }
  }

  const games = new WeakMap();
  const of = g => { let m = games.get(g); if (!m) { m = new Maps(g); games.set(g, m); } return m; };

  return { FILES, PERM, HDRS, EV, KINDS, kindOf, moduleParams, blz, code, readHeader, encodeHeader, findHeaders, parseMatrix, encodeMatrix, parseLand, encodeLand,
    parseEvents, encodeEvents, permAt, behName, behGroup, BEH, weatherName, WEATHER, MAPTYPE, CAMERA, DIRS, moveName, BGTYPE, installBuild, Maps, of };
})();

if (typeof module !== 'undefined') module.exports = DSMaps;
