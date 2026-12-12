// Ember Studio DS: the .nds image (NitroFS) and NARC archives, without the page (also runs in node for the tests).
// The image itself is never changed: every edit is a whole new file kept in `overrides` (file id -> bytes), and build()
// writes a new image. Unchanged files keep their place byte for byte; a changed file that still fits its old room stays
// there, a bigger one moves to the free space after the last file. The file names table (FNT) never changes, so the
// game finds every file by the same path and the same id.
// The arm9 (the game code, not a file of the FAT) is kept the same way, unpacked, under the key 'arm9': arm9Code(),
// setArm9Code(). build() writes it back in its place, packed again to exactly its old size when the game keeps it packed
// (HeartGold, SoulSilver: js/ds/blz.js), so the header and everything after the arm9 stay as they are.
'use strict';

const NDS = (() => {
  const u16 = (a, o) => a[o] | a[o + 1] << 8;
  const u32 = (a, o) => (a[o] | a[o + 1] << 8 | a[o + 2] << 16 | a[o + 3] << 24) >>> 0;
  const w16 = (a, o, v) => { a[o] = v & 255; a[o + 1] = v >> 8 & 255; };
  const w32 = (a, o, v) => { a[o] = v & 255; a[o + 1] = v >> 8 & 255; a[o + 2] = v >> 16 & 255; a[o + 3] = v >>> 24 & 255; };
  const B = () => typeof BLZ !== 'undefined' ? BLZ : require('./blz.js');

  // CRC-16 (MODBUS) as the DS header uses it, over 0x000–0x15D -> 0x15E
  function crc16(a, start, end, crc = 0xFFFF) {
    for (let i = start; i < end; i++) { crc ^= a[i]; for (let b = 0; b < 8; b++) crc = crc & 1 ? (crc >>> 1) ^ 0xA001 : crc >>> 1; }
    return crc & 0xFFFF;
  }

  class Image {
    constructor(buffer, name = 'game.nds') {
      // a plain Uint8Array view (node's Buffer.slice() would not copy, and edits are made on copies)
      this.u8 = ArrayBuffer.isView(buffer) ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength) : new Uint8Array(buffer);
      this.name = name;
      const a = this.u8;
      if (a.length < 0x200) throw new Error('Not a DS ROM: too small');
      this.title = String.fromCharCode(...a.subarray(0, 12)).replace(/\0+$/, '');
      this.code = String.fromCharCode(...a.subarray(12, 16));
      this.maker = String.fromCharCode(...a.subarray(16, 18));
      this.capacity = a[0x14];                     // chip size = 128 KB << capacity
      this.rev = a[0x1E];
      this.arm9 = { off: u32(a, 0x20), entry: u32(a, 0x24), ram: u32(a, 0x28), size: u32(a, 0x2C) };
      this.arm7 = { off: u32(a, 0x30), entry: u32(a, 0x34), ram: u32(a, 0x38), size: u32(a, 0x3C) };
      this.fntOff = u32(a, 0x40); this.fntSize = u32(a, 0x44);
      this.fatOff = u32(a, 0x48); this.fatSize = u32(a, 0x4C);
      this.ovt9 = { off: u32(a, 0x50), size: u32(a, 0x54) };
      this.used = u32(a, 0x80);
      this.headerCrcOk = crc16(a, 0, 0x15E) === u16(a, 0x15E);
      if (this.fatOff + this.fatSize > a.length || this.fntOff + this.fntSize > a.length) throw new Error('Not a DS ROM: the file tables are outside the image');
      this.count = this.fatSize >> 3;
      this.fat = [];
      for (let i = 0; i < this.count; i++) this.fat.push([u32(a, this.fatOff + i * 8), u32(a, this.fatOff + i * 8 + 4)]);
      this.overrides = new Map();
      this.readNames();
      // the arm9's module params (the 12 bytes after the arm9: DEC00621, their place, 0): +0x14 = where the packed
      // part ends in memory, 0 when the arm9 is not packed
      this.codePacked = false;
      const e = this.arm9.off + this.arm9.size;
      if (e + 12 <= a.length && u32(a, e) === 0xDEC00621) {
        const mp = u32(a, e + 4);
        if (mp + 0x18 <= this.arm9.size) { const end = u32(a, this.arm9.off + mp + 0x14); this.codePacked = end !== 0 && end - this.arm9.ram === this.arm9.size; }
      }
    }
    // the arm9 as the game runs it (unpacked): the edited copy if there is one (do not write into it: setArm9Code a copy)
    arm9Code() { return this.overrides.get('arm9') || this.originalArm9Code(); }
    originalArm9Code() {
      if (!this._code0) { const raw = this.u8.subarray(this.arm9.off, this.arm9.off + this.arm9.size); this._code0 = this.codePacked ? B().decode(raw) : raw; }
      return this._code0;
    }
    setArm9Code(bytes) {
      const o = this.originalArm9Code();
      if (bytes.length !== o.length) throw new Error('The game code cannot change its size');
      if (bytes.every((v, i) => v === o[i])) this.overrides.delete('arm9'); else this.overrides.set('arm9', bytes);
    }
    // the FNT: folders and names -> path of every file id; ids without a name are the overlays
    readNames() {
      const a = this.u8, base = this.fntOff, dirs = u16(a, base + 6);
      this.paths = new Array(this.count).fill(null);
      this.byPath = new Map();
      this.dirs = [];
      const walk = (d, prefix) => {
        const e = base + d * 8; let p = base + u32(a, e), id = u16(a, e + 4);
        this.dirs[d] = prefix;
        for (;;) {
          const t = a[p++]; if (!t) break;
          const len = t & 0x7F, nm = String.fromCharCode(...a.subarray(p, p + len)); p += len;
          if (t & 0x80) { const sub = u16(a, p) & 0xFFF; p += 2; if (sub < dirs) walk(sub, prefix + nm + '/'); }
          else { const path = prefix + nm; if (id < this.count) { this.paths[id] = path; this.byPath.set(path, id); } id++; }
        }
      };
      walk(0, '');
    }
    id(path) { const i = this.byPath.get(path.replace(/^\/+/, '')); return i == null ? -1 : i; }
    has(path) { return this.id(path) >= 0; }
    size(id) { const o = this.overrides.get(id); return o ? o.length : this.fat[id][1] - this.fat[id][0]; }
    // the bytes of a file: the edited copy if there is one, else a view into the image (do not write into it)
    file(id) {
      if (typeof id === 'string') { const i = this.id(id); if (i < 0) throw new Error('No file ' + id); id = i; }
      const o = this.overrides.get(id); if (o) return o;
      const [s, e] = this.fat[id]; return this.u8.subarray(s, e);
    }
    original(id) { const [s, e] = this.fat[id]; return this.u8.subarray(s, e); }
    set(id, bytes) {
      if (typeof id === 'string') id = this.id(id);
      if (!(id >= 0 && id < this.count)) throw new Error('Bad file id');
      const orig = this.original(id);
      if (bytes.length === orig.length && bytes.every((v, i) => v === orig[i])) this.overrides.delete(id);   // back to the original
      else this.overrides.set(id, bytes);
    }
    get dirty() { return this.overrides.size > 0; }
    // the files sorted by where they sit in the image (to know each one's room)
    _order() {
      return [...this.fat.keys()].filter(i => this.fat[i][1] > this.fat[i][0] || this.fat[i][0]).sort((x, y) => this.fat[x][0] - this.fat[y][0] || x - y);
    }
    // room of file id at its old place: up to the next thing in the image (the next file, or the end of the used part)
    _rooms() {
      const ord = this._order(), room = new Map();
      for (let k = 0; k < ord.length; k++) {
        const i = ord[k], s = this.fat[i][0];
        let next = this.used;
        for (let j = k + 1; j < ord.length; j++) if (this.fat[ord[j]][0] > s) { next = this.fat[ord[j]][0]; break; }
        room.set(i, Math.max(next, this.fat[i][1]) - s);
      }
      return room;
    }
    // a new image with every edit in it. The original image is not touched. -> { u8, moved: [ids], grew }
    build() {
      const rooms = this._rooms();
      const fat = this.fat.map(x => x.slice());
      let end = this.used, moved = [];
      const place = [];
      for (const [id, bytes] of this.overrides) {
        if (id === 'arm9') continue;
        if (bytes.length <= (rooms.get(id) || 0)) { place.push([id, fat[id][0], bytes]); fat[id] = [fat[id][0], fat[id][0] + bytes.length]; }
        else {
          const at = (end + 0x1FF) & ~0x1FF;           // a moved file starts on a 512-byte line, like the files the game came with
          place.push([id, at, bytes]); fat[id] = [at, at + bytes.length]; end = at + bytes.length; moved.push(id);
        }
      }
      const chip = 0x20000 << this.capacity;
      if (end > chip) throw new Error('The game does not fit in its cartridge size any more (' + Math.round(end / 1048576) + ' MB of ' + Math.round(chip / 1048576) + ' MB)');
      const out = new Uint8Array(Math.max(this.u8.length, end));
      out.set(this.u8);
      if (out.length > this.u8.length) out.fill(0xFF, this.u8.length);
      for (const [id, at, bytes] of place) {
        // what is left of the old room after a smaller file: the game came with 0xFF there
        const [s0, e0] = this.fat[id];
        if (at === s0 && bytes.length < e0 - s0) out.fill(0xFF, s0 + bytes.length, e0);
        out.set(bytes, at);
      }
      const code = this.overrides.get('arm9');
      if (code) out.set(this.codePacked ? B().encode(code, { keep: 0x4000, size: this.arm9.size }) : code, this.arm9.off);   // same size, same place
      for (let i = 0; i < this.count; i++) { w32(out, this.fatOff + i * 8, fat[i][0]); w32(out, this.fatOff + i * 8 + 4, fat[i][1]); }
      if (end !== this.used) w32(out, 0x80, end);
      w16(out, 0x15E, crc16(out, 0, 0x15E));
      return { u8: out, moved, grew: end - this.used };
    }
  }

  // ---------- NARC: an archive of numbered files inside one NitroFS file ----------
  // header 'NARC' FE FF 00 01 size(4) 10 00 03 00, then BTAF (FAT), BTNF (names, usually none), GMIF (the data)
  const NARC = {
    is(a) { return a && a.length >= 16 && a[0] === 0x4E && a[1] === 0x41 && a[2] === 0x52 && a[3] === 0x43; },
    parse(a) {
      if (!this.is(a)) throw new Error('Not a NARC');
      let p = u16(a, 12);                              // header size (16)
      const sec = {};
      for (let k = 0; k < 3 && p + 8 <= a.length; k++) {
        const tag = String.fromCharCode(a[p], a[p + 1], a[p + 2], a[p + 3]), size = u32(a, p + 4);
        sec[tag] = [p, size]; p += size;
      }
      if (!sec.BTAF || !sec.GMIF) throw new Error('NARC without its tables');
      const [fp] = sec.BTAF, n = u16(a, fp + 8), data = sec.GMIF[0] + 8;
      const files = [];
      for (let i = 0; i < n; i++) { const s = u32(a, fp + 12 + i * 8), e = u32(a, fp + 16 + i * 8); files.push(a.subarray(data + s, data + e)); }
      const fnt = sec.BTNF ? a.slice(sec.BTNF[0] + 8, sec.BTNF[0] + sec.BTNF[1]) : new Uint8Array([4, 0, 0, 0, 0, 0, 1, 0]);
      // the byte between files (the games use 0xFF; some tools 0x00): kept so a rebuild comes out the same
      let pad = 0xFF;
      for (let i = 0; i < n; i++) { const e = u32(a, fp + 16 + i * 8); if (e & 3) { pad = a[data + e]; break; } }
      return { files, fnt, pad, flags: u16(a, 14) };
    },
    // files: array of Uint8Array -> a new NARC (each file starts on a 4-byte line)
    build(files, opts = {}) {
      const fnt = opts.fnt || new Uint8Array([4, 0, 0, 0, 0, 0, 1, 0]), pad = opts.pad == null ? 0xFF : opts.pad;
      const n = files.length, fatSize = 12 + n * 8, fntSize = 8 + fnt.length + ((4 - (fnt.length & 3)) & 3);
      let dataLen = 0; const starts = [];
      for (const f of files) { starts.push(dataLen); dataLen += f.length; dataLen = (dataLen + 3) & ~3; }
      const gmifSize = 8 + dataLen, total = 16 + fatSize + fntSize + gmifSize;
      const out = new Uint8Array(total);
      out.set([0x4E, 0x41, 0x52, 0x43, 0xFE, 0xFF, 0x00, 0x01]); w32(out, 8, total); w16(out, 12, 16); w16(out, 14, opts.flags == null ? 3 : opts.flags);
      let p = 16;
      out.set([0x42, 0x54, 0x41, 0x46], p); w32(out, p + 4, fatSize); w16(out, p + 8, n);
      files.forEach((f, i) => { w32(out, p + 12 + i * 8, starts[i]); w32(out, p + 16 + i * 8, starts[i] + f.length); });
      p += fatSize;
      out.set([0x42, 0x54, 0x4E, 0x46], p); w32(out, p + 4, fntSize); out.set(fnt, p + 8);
      if (fntSize > 8 + fnt.length) out.fill(0xFF, p + 8 + fnt.length, p + fntSize);
      p += fntSize;
      out.set([0x47, 0x4D, 0x49, 0x46], p); w32(out, p + 4, gmifSize); p += 8;
      out.fill(pad, p);
      files.forEach((f, i) => out.set(f, p + starts[i]));
      return out;
    },
  };

  // a NARC of the image, opened for editing: arc.get(i) / arc.put(i, bytes) / arc.save() writes it back as one file
  class Arc {
    constructor(img, path) {
      this.img = img; this.path = path; this.id = img.id(path);
      if (this.id < 0) throw new Error('No file ' + path);
      this.load();
    }
    load() { const n = NARC.parse(this.img.file(this.id)); this.files = n.files.slice(); this.opts = { fnt: n.fnt, pad: n.pad, flags: n.flags }; }
    get length() { return this.files.length; }
    get(i) { return this.files[i]; }
    put(i, bytes) { this.files[i] = bytes; }
    save() { this.img.set(this.id, NARC.build(this.files, this.opts)); }
  }

  return { Image, NARC, Arc, crc16, u16, u32, w16, w32 };
})();

if (typeof module !== 'undefined') module.exports = NDS;
