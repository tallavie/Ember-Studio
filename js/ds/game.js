// Ember Studio DS: which game this is, where its tables are, and reading / writing them (Pokémon, moves, learnsets,
// evolutions, trainers, wild Pokémon, text). Every place below was checked against the three games' own data
// (tests/ds/game.js): Bulbasaur 45/49/49/45/65/65, Pound 40/100/35, the name banks by their first lines.
// Every change goes through DSGame.change(label, fn): the files it touched are kept before / after, for Undo.
'use strict';

const DSGame = (() => {
  const N = typeof NDS !== 'undefined' ? NDS : require('./nds.js');
  const X = typeof DSText !== 'undefined' ? DSText : require('./text.js');
  const { u16, u32, w16, w32 } = N;

  // per game: the files and the message banks (line 1 of each bank checked in detect())
  const PT = {
    key: 'pt', name: 'Pokémon Platinum', enc: 'pt',
    files: { personal: 'poketool/personal/pl_personal.narc', moves: 'poketool/waza/pl_waza_tbl.narc', learn: 'poketool/personal/wotbl.narc',
      evo: 'poketool/personal/evo.narc', trdata: 'poketool/trainer/trdata.narc', trpoke: 'poketool/trainer/trpoke.narc',
      enc: 'fielddata/encountdata/pl_enc_data.narc', msg: 'msgdata/pl_msg.narc', items: 'itemtool/itemdata/pl_item_data.narc' },
    banks: { species: 412, moves: 647, items: 392, abilities: 610, types: 624, trClasses: 619, trNames: 618 },
  };
  const HGSS = {
    enc: 'hgss',
    files: { personal: 'a/0/0/2', moves: 'a/0/1/1', learn: 'a/0/3/3', evo: 'a/0/3/4', trdata: 'a/0/5/5', trpoke: 'a/0/5/6', msg: 'a/0/2/7', items: 'a/0/1/7' },
    banks: { species: 237, moves: 750, items: 222, abilities: 720, types: 735, trClasses: 730, trNames: 729 },
  };
  // HeartGold and SoulSilver carry both wild tables; each game reads its own (checked: Growlithe vs Vulpix, tests/ds/game.js)
  const HG = Object.assign({}, HGSS, { key: 'hg', name: 'Pokémon HeartGold', files: Object.assign({}, HGSS.files, { enc: 'a/0/3/7' }) });
  const SS = Object.assign({}, HGSS, { key: 'ss', name: 'Pokémon SoulSilver', files: Object.assign({}, HGSS.files, { enc: 'a/1/3/6' }) });

  const TYPES_FALLBACK = ['Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', '???', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark'];

  // the record layouts
  const PERSONAL = [                                    // 44 bytes per Pokémon
    ['hp', 0], ['atk', 1], ['def', 2], ['spe', 3], ['spa', 4], ['spd', 5], ['type1', 6], ['type2', 7], ['catch', 8], ['exp', 9],
    ['evs', 10, 2], ['item1', 12, 2], ['item2', 14, 2], ['gender', 16], ['egg', 17], ['friend', 18], ['growth', 19],
    ['egg1', 20], ['egg2', 21], ['ab1', 22], ['ab2', 23], ['flee', 24], ['color', 25],
  ];
  const MOVE = [                                        // 16 bytes per move
    ['effect', 0, 2], ['cat', 2], ['power', 3], ['type', 4], ['acc', 5], ['pp', 6], ['chance', 7], ['target', 8, 2],
    ['prio', 10, 1, true], ['flags', 11], ['cEffect', 12], ['cType', 13],
  ];
  const get = (a, [_, o, n = 1, signed]) => { const v = n === 2 ? u16(a, o) : n === 4 ? u32(a, o) : a[o]; return signed && v > 127 ? v - 256 : v; };
  const put = (a, [_, o, n = 1], v) => { v = +v | 0; if (n === 2) w16(a, o, v); else if (n === 4) w32(a, o, v); else a[o] = v & 255; };
  const readRec = (a, L) => { const r = {}; for (const f of L) r[f[0]] = get(a, f); return r; };

  const EVS = ['hp', 'atk', 'def', 'spe', 'spa', 'spd'];  // two bits each in personal.evs

  // evolution methods (the games' order); kind of the number after it
  const EVO = [
    ['—', ''], ['Friendship', ''], ['Friendship, day', ''], ['Friendship, night', ''], ['Level', 'level'], ['Trade', ''],
    ['Trade holding', 'item'], ['Use item', 'item'], ['Level, Atk > Def', 'level'], ['Level, Atk = Def', 'level'], ['Level, Atk < Def', 'level'],
    ['Level, personality 1', 'level'], ['Level, personality 2', 'level'], ['Level (Ninjask)', 'level'], ['Level (Shedinja)', 'level'],
    ['Beauty', 'number'], ['Use item, male', 'item'], ['Use item, female', 'item'], ['Hold item, day', 'item'], ['Hold item, night', 'item'],
    ['Knows move', 'move'], ['With Pokémon in party', 'species'], ['Level, male', 'level'], ['Level, female', 'level'],
    ['Level at Mt. Coronet', 'level'], ['Level near Moss Rock', 'level'], ['Level near Ice Rock', 'level'],
  ];

  // a NARC opened from the image, re-read after Undo
  class Table {
    constructor(g, path) { this.g = g; this.path = path; this.arc = new N.Arc(g.img, path); }
    get length() { return this.arc.length; }
    get(i) { return this.arc.get(i); }
    // a changed copy of member i, saved into the image at once
    edit(i, fn) { const c = this.arc.get(i).slice(); const r = fn(c); this.arc.put(i, r instanceof Uint8Array ? r : c); this.arc.save(); this.g.touched(this.path); }
    reload() { this.arc.load(); }
  }

  class Game {
    constructor(img, def) {
      this.img = img; this.def = def; this.key = def.key; this.name = def.name; this.code = img.code;
      this.t = {}; for (const [k, p] of Object.entries(def.files)) this.t[k] = new Table(this, p);
      this.cache = {}; this.undo = []; this.redo = []; this.listeners = [];
    }
    // ---------- text ----------
    bank(b) {
      if (!this.cache['b' + b]) { const d = X.decode(this.t.msg.get(b)); this.cache['b' + b] = d; }
      return this.cache['b' + b];
    }
    // the lines of a bank as text (a packed 9-bit line is unpacked for showing)
    lines(b) {
      const k = 'L' + b; if (this.cache[k]) return this.cache[k];
      return (this.cache[k] = this.bank(b).lines.map(cs => X.toText(cs[0] === X.COMP ? unpack(cs) : cs)));
    }
    line(b, i) { const L = this.lines(b); return L[i] == null ? '' : L[i]; }
    setLine(b, i, s) {
      const d = this.bank(b), lines = d.lines.slice();
      const was = d.lines[i];
      lines[i] = was && was[0] === X.COMP ? pack(X.fromText(s)) : X.textLine(s);   // a packed line (trainer names) stays packed
      this.t.msg.edit(b, () => X.encode({ seed: d.seed, lines }));
      delete this.cache['b' + b]; delete this.cache['L' + b];
    }
    names(kind) { return this.lines(this.def.banks[kind]); }
    // the longest line a bank came with: names are kept within it (the game copies them into fixed-size places)
    maxLen(b) {
      const k = 'M' + b; if (this.cache[k]) return this.cache[k];
      const d = X.decode(N.NARC.parse(this.img.original(this.t.msg.arc.id)).files[b]);
      return (this.cache[k] = Math.max(1, ...d.lines.map(cs => (cs[0] === X.COMP ? unpack(cs) : cs).filter(c => c !== X.END).length)));
    }
    get species() { return this.names('species'); }
    get moveNames() { return this.names('moves'); }
    get itemNames() { return this.names('items'); }
    get abilities() { return this.names('abilities'); }
    get types() { const t = this.names('types'); return TYPES_FALLBACK.map((x, i) => t[i] || x); }
    get banksCount() { return this.t.msg.length; }

    // ---------- Pokémon ----------
    get monCount() { return Math.min(this.t.personal.length, this.species.length); }
    mon(i) {
      const a = this.t.personal.get(i), r = readRec(a, PERSONAL);
      r.ev = EVS.map((_, k) => (r.evs >> (k * 2)) & 3);
      r.tm = []; for (let k = 0; k < 128; k++) if (a[28 + (k >> 3)] >> (k & 7) & 1) r.tm.push(k);
      return r;
    }
    setMon(i, key, v) {
      this.t.personal.edit(i, a => {
        const k = EVS.indexOf(key.replace(/^ev_/, ''));
        if (key.startsWith('ev_') && k >= 0) { const e = u16(a, 10) & ~(3 << (k * 2)) | ((Math.max(0, Math.min(3, v)) & 3) << (k * 2)); w16(a, 10, e); return; }
        const f = PERSONAL.find(x => x[0] === key); if (!f) throw new Error('No field ' + key); put(a, f, v);
      });
    }
    learnset(i) {
      const a = this.t.learn.get(i), out = [];
      for (let o = 0; o + 1 < a.length; o += 2) { const v = u16(a, o); if (v === 0xFFFF) break; out.push({ move: v & 0x1FF, level: v >> 9 }); }
      return out;
    }
    setLearnset(i, list) {
      const L = list.slice();                           // the order is kept: a few the games came with are not by level
      const n = L.length * 2 + 2, a = new Uint8Array((n + 3) & ~3);
      L.forEach((e, k) => w16(a, k * 2, (e.move & 0x1FF) | ((Math.max(1, Math.min(100, e.level)) & 0x7F) << 9)));
      w16(a, L.length * 2, 0xFFFF);
      this.t.learn.edit(i, () => a);
    }
    evolutions(i) {
      const a = this.t.evo.get(i), out = [];
      for (let k = 0; k < 7; k++) { const m = u16(a, k * 6), p = u16(a, k * 6 + 2), s = u16(a, k * 6 + 4); if (m) out.push({ method: m, param: p, species: s }); }
      return out;
    }
    setEvolutions(i, list) {
      if (list.length > 7) throw new Error('7 evolutions at most');
      this.t.evo.edit(i, a => { a.fill(0, 0, 42); list.forEach((e, k) => { w16(a, k * 6, e.method); w16(a, k * 6 + 2, e.param); w16(a, k * 6 + 4, e.species); }); });
    }
    // ---------- moves ----------
    get moveCount() { return Math.min(this.t.moves.length, this.moveNames.length); }
    move(i) { return readRec(this.t.moves.get(i), MOVE); }
    setMove(i, key, v) { const f = MOVE.find(x => x[0] === key); this.t.moves.edit(i, a => put(a, f, v)); }

    // ---------- trainers ----------
    get trainerCount() { return this.t.trdata.length; }
    trainer(i) {
      const a = this.t.trdata.get(i);
      const t = { flags: a[0], cls: a[1], count: a[3], items: [u16(a, 4), u16(a, 6), u16(a, 8), u16(a, 10)], ai: u32(a, 12), double: a[16] === 2 };
      t.moves = !!(t.flags & 1); t.held = !!(t.flags & 2);
      t.team = this.team(i, t);
      return t;
    }
    slotSize(flags) { return 6 + (flags & 2 ? 2 : 0) + (flags & 1 ? 8 : 0) + 2; }
    team(i, t) {
      const a = this.t.trpoke.get(i), sz = this.slotSize(t.flags), out = [];
      for (let k = 0; k < t.count && (k + 1) * sz <= a.length; k++) {
        const o = k * sz, sp = u16(a, o + 4); let p = o + 6;
        const m = { iv: a[o], abil: a[o + 1], level: u16(a, o + 2), species: sp & 0x3FF, form: sp >> 10, item: 0, moves: null, seal: 0 };
        if (t.flags & 2) { m.item = u16(a, p); p += 2; }
        if (t.flags & 1) { m.moves = [u16(a, p), u16(a, p + 2), u16(a, p + 4), u16(a, p + 6)]; p += 8; }
        m.seal = u16(a, p);
        out.push(m);
      }
      return out;
    }
    // write a trainer: its header (flags, class, count, items, AI, double) and the whole team
    setTrainer(i, t) {
      const flags = (t.moves ? 1 : 0) | (t.held ? 2 : 0), team = t.team.slice(0, 6), sz = this.slotSize(flags);
      const p = new Uint8Array((Math.max(1, team.length) * sz + 3) & ~3);   // no Pokémon: one empty slot, as the game came
      team.forEach((m, k) => {
        const o = k * sz; let q = o + 6;
        p[o] = m.iv & 255; p[o + 1] = m.abil & 255; w16(p, o + 2, Math.max(1, Math.min(100, m.level))); w16(p, o + 4, (m.species & 0x3FF) | ((m.form || 0) << 10));
        if (flags & 2) { w16(p, q, m.item || 0); q += 2; }
        if (flags & 1) { const mv = m.moves || [0, 0, 0, 0]; for (let j = 0; j < 4; j++) w16(p, q + j * 2, mv[j] || 0); q += 8; }
        w16(p, q, m.seal || 0);
      });
      this.t.trpoke.edit(i, () => p);
      this.t.trdata.edit(i, a => {
        a[0] = flags; a[1] = t.cls; a[3] = team.length;
        for (let k = 0; k < 4; k++) w16(a, 4 + k * 2, (t.items || [])[k] || 0);
        w32(a, 12, t.ai >>> 0); a[16] = t.double ? 2 : 0;
      });
    }
    trainerName(i) { return this.line(this.def.banks.trNames, i); }
    get trClasses() { return this.names('trClasses'); }

    // ---------- wild Pokémon ----------
    get encCount() { return this.t.enc.length; }
    // the areas as lists of slots: { group, label, slots: [{ species, min, max, pct }] } and the rates
    encounters(i) {
      const a = this.t.enc.get(i);
      return this.def.enc === 'pt' ? encPt(a) : encHG(a);
    }
    // Platinum: the place names of each wild area, from the map headers in the game code (24 bytes a map: music day /
    // night at +10/+12, wild area at +14, place name at +18; found by shape, 593 maps). HeartGold / SoulSilver keep
    // their code packed: no names there yet. -> Map(area -> [names])
    areaNames() {
      if (this.cache.areas !== undefined) return this.cache.areas;
      let out = null;
      if (this.key === 'pt') {
        const i9 = this.img.arm9, a = this.img.u8.subarray(i9.off, i9.off + i9.size), r = o => a[o] | a[o + 1] << 8, mus = v => v >= 1000 && v <= 1300;
        let best = null;
        for (let s = 0; s + 24 * 100 < a.length; s += 2) {
          if (!mus(r(s + 10))) continue;
          let n = 0; while (s + (n + 1) * 24 <= a.length) { const o = s + n * 24, w = r(o + 14); if (mus(r(o + 10)) && mus(r(o + 12)) && (w === 0xFFFF || w < this.encCount)) n++; else break; }
          if (n >= 400 && (!best || n > best.n)) best = { s, n };
        }
        if (best) {
          const loc = this.lines(433); out = new Map();
          for (let k = 0; k < best.n; k++) { const o = best.s + k * 24, w = r(o + 14), nm = loc[a[o + 18]]; if (w === 0xFFFF || !nm) continue; if (!out.has(w)) out.set(w, []); if (!out.get(w).includes(nm)) out.get(w).push(nm); }
        }
      }
      return (this.cache.areas = out);
    }
    setSlot(i, at, v) {                                 // at = a field address from encounters(): [offset, bytes]
      this.t.enc.edit(i, a => { if (at[1] === 4) w32(a, at[0], v); else if (at[1] === 2) w16(a, at[0], v); else a[at[0]] = v; });
    }

    // ---------- the game code (arm9) ----------
    // the arm9 unpacked, as the game runs it (read only: change it with editArm9). HeartGold and SoulSilver keep it
    // packed; build() packs it again to exactly its old size (js/ds/blz.js). Changing it there stays off until the
    // games are tested in melonDS with it (DSGame.packedCode)
    arm9() { return this.img.arm9Code(); }
    get arm9Writable() { return !this.img.codePacked || DSGame.packedCode; }
    editArm9(fn) {
      if (!this.arm9Writable) throw new Error('HeartGold and SoulSilver keep this in their packed game code: changing it is not switched on yet (not tested in the game)');
      const c = this.img.arm9Code().slice(); fn(c); this.img.setArm9Code(c);
    }

    // ---------- undo ----------
    // one step: whatever fn changed, as one Undo; meta (the place it was made in, for History) is kept with it.
    // A step keeps the files as they were before and after it. A big file (BIG and more) that kept its size is kept as
    // the runs of bytes that changed instead (step.runs: [id, [[at, old, now]…]]): a picture drawn stroke by stroke in
    // the 11.8 MB picture archive would otherwise keep 11.8 MB a stroke. Going back or forward puts those bytes into a
    // copy of the file as it is then (steps are undone in order, so it is the file the step left).
    change(label, fn, meta) {
      const before = new Map(this.img.overrides);
      try { fn(); } catch (e) { this.img.overrides = before; this.reload(); throw e; }
      const after = new Map(this.img.overrides);
      if (sameMap(before, after)) return;
      const step = Object.assign({ label, before, after, at: Date.now() }, meta);
      for (const id of new Set([...before.keys(), ...after.keys()])) {
        if (typeof id !== 'number' || before.get(id) === after.get(id)) continue;
        const a = before.get(id) || this.img.original(id), b = after.get(id) || this.img.original(id);
        if (a.length !== b.length || a.length < BIG) continue;
        const runs = diffRuns(a, b);
        if (runs.length) (step.runs || (step.runs = [])).push([id, runs]);
        before.delete(id); after.delete(id);
      }
      if (!step.runs && sameMap(before, after)) return;        // written again as it was (a stroke that changed nothing)
      this.undo.push(step); this.redo.length = 0; this.emit();
    }
    // the files as they were before (side 'before') or after (side 'after') step s
    restore(s, side) {
      const big = (s.runs || []).map(([id, runs]) => {
        const c = this.img.file(id).slice();
        for (const [at, old, now] of runs) c.set(side === 'before' ? old : now, at);
        return [id, c];
      });
      this.img.overrides = new Map(s[side]);
      for (const [id, c] of big) this.img.set(id, c);
    }
    back() { const s = this.undo.pop(); if (!s) return null; this.redo.push(s); this.restore(s, 'before'); this.reload(); this.emit(); return s.label; }
    forward() { const s = this.redo.pop(); if (!s) return null; this.undo.push(s); this.restore(s, 'after'); this.reload(); this.emit(); return s.label; }
    // History: every step in order (the undone ones after the current one), and going to any of them at once
    steps() { return this.undo.concat(this.redo.slice().reverse()); }
    goTo(n) {
      n = Math.max(0, Math.min(this.undo.length + this.redo.length, n));
      if (n === this.undo.length) return;
      while (this.undo.length > n) { const s = this.undo.pop(); this.redo.push(s); this.restore(s, 'before'); }
      while (this.undo.length < n) { const s = this.redo.pop(); this.undo.push(s); this.restore(s, 'after'); }
      this.reload(); this.emit();
    }
    reload() { for (const t of Object.values(this.t)) t.reload(); this.cache = {}; }
    touched() { }
    onChange(f) { this.listeners.push(f); }
    emit() { for (const f of this.listeners) try { f(); } catch (e) { console.error(e); } }
    get changed() { return this.img.overrides.size; }
  }
  function sameMap(a, b) { if (a.size !== b.size) return false; for (const [k, v] of a) if (b.get(k) !== v) return false; return true; }
  // a numeric file of at least BIG bytes that keeps its size is kept in a step as the bytes that changed (the 11.8 MB
  // battle pictures, the 585 KB menu icons: a stroke keeps a few bytes, not another copy of the archive)
  const BIG = 256 << 10;
  // the bytes that differ between a and b (the same length), as [at, old, now] runs; runs closer than 16 bytes join
  function diffRuns(a, b) {
    const runs = [], n = a.length;
    for (let i = 0; i < n; i++) {
      if (a[i] === b[i]) continue;
      let e = i + 1, gap = 0;
      for (let j = i + 1; j < n && gap < 16; j++) { if (a[j] !== b[j]) { e = j + 1; gap = 0; } else gap++; }
      runs.push([i, a.slice(i, e), b.slice(i, e)]); i = e;
    }
    return runs;
  }

  // a 9-bit packed line (0xF100, then 15 bits per word, lowest first, 0x1FF ends) -> its characters
  function unpack(cs) {
    const out = []; let acc = 0, bits = 0;
    for (let i = 1; i < cs.length; i++) {
      acc |= (cs[i] & 0x7FFF) << bits; bits += 15;    // 15 bits of each word
      while (bits >= 9) { const c = acc & 0x1FF; acc >>>= 9; bits -= 9; if (c === 0x1FF) return out.concat([X.END]); out.push(c); }
    }
    return out;
  }

  // characters -> a packed line: 9 bits a letter, then 0x1FF, 15 bits a word, the last word filled with 1s; a last word
  // of only 1s is left out (checked: every packed trainer name of the three games comes back the same)
  function pack(chars) {
    const w = [X.COMP]; let acc = 0, bits = 0;
    for (const c of chars.concat([0x1FF])) {
      if (c > 0x1FF) throw new Error('This letter cannot be in a trainer name');
      acc |= c << bits; bits += 9;
      while (bits >= 15) { w.push(acc & 0x7FFF); acc >>>= 15; bits -= 15; }
    }
    if (bits > 0) w.push((acc | (0x7FFF << bits)) & 0x7FFF);
    if (w.length > 2 && w[w.length - 1] === 0x7FFF) w.pop();
    w.push(X.END);
    return w;
  }

  // Platinum: rates and slots as u32 (grass: level, species), water slots (max, min, pad, species)
  function encPt(a) {
    const g = [], S = (label, slots) => g.push({ label, slots });
    const grass = [20, 20, 10, 10, 10, 10, 5, 5, 4, 4, 1, 1];
    S('Grass', grass.map((pct, k) => ({ pct, species: u32(a, 8 + k * 8), lv: [4 + k * 8, 4], spAt: [8 + k * 8, 4], min: u32(a, 4 + k * 8) })));
    const two = (label, o, n, rep) => S(label, Array.from({ length: n }, (_, k) => ({ species: u32(a, o + k * 4), spAt: [o + k * 4, 4], replaces: rep && rep[k] })));
    two('Swarm', 100, 2, ['20%', '20%']); two('Day', 108, 2, ['10%', '10%']); two('Night', 116, 2, ['10%', '10%']);
    two('Poké Radar', 124, 4, ['10%', '10%', '1%', '1%']);
    two('Ruby in the GBA slot', 164, 2); two('Sapphire in the GBA slot', 172, 2); two('Emerald in the GBA slot', 180, 2);
    two('FireRed in the GBA slot', 188, 2); two('LeafGreen in the GBA slot', 196, 2);
    const water = (label, o, pcts) => S(label, pcts.map((pct, k) => ({ pct, max: a[o + 4 + k * 8], min: a[o + 5 + k * 8], maxAt: [o + 4 + k * 8, 1], minAt: [o + 5 + k * 8, 1], species: u32(a, o + 8 + k * 8), spAt: [o + 8 + k * 8, 4] })));
    water('Surfing', 204, [60, 30, 5, 4, 1]); water('Old Rod', 292, [60, 30, 5, 4, 1]); water('Good Rod', 336, [40, 40, 15, 4, 1]); water('Super Rod', 380, [40, 40, 15, 4, 1]);
    const rates = { Grass: [0, 4], Surfing: [204, 4], 'Old Rod': [292, 4], 'Good Rod': [336, 4], 'Super Rod': [380, 4] };
    return { groups: g, rates: Object.fromEntries(Object.entries(rates).map(([k, at]) => [k, { v: u32(a, at[0]), at }])) };
  }
  // HeartGold / SoulSilver: u8 rates, grass levels u8 ×12, species u16 for morning / day / night, then water slots (min, max, u16)
  function encHG(a) {
    const g = [], S = (label, slots) => g.push({ label, slots });
    const pcts = [20, 20, 10, 10, 10, 10, 5, 5, 4, 4, 1, 1];
    [['Grass, morning', 20], ['Grass, day', 44], ['Grass, night', 68]].forEach(([label, o]) =>
      S(label, pcts.map((pct, k) => ({ pct, min: a[8 + k], lv: [8 + k, 1], species: u16(a, o + k * 2), spAt: [o + k * 2, 2] }))));
    const two = (label, o, n) => S(label, Array.from({ length: n }, (_, k) => ({ species: u16(a, o + k * 2), spAt: [o + k * 2, 2] })));
    two('Hoenn sound (radio)', 92, 2); two('Sinnoh sound (radio)', 96, 2);
    const water = (label, o, ps) => S(label, ps.map((pct, k) => ({ pct, min: a[o + k * 4], max: a[o + 1 + k * 4], minAt: [o + k * 4, 1], maxAt: [o + 1 + k * 4, 1], species: u16(a, o + 2 + k * 4), spAt: [o + 2 + k * 4, 2] })));
    water('Surfing', 100, [60, 30, 5, 4, 1]); water('Rock Smash', 120, [90, 10]); water('Old Rod', 128, [40, 40, 15, 4, 1]);
    water('Good Rod', 148, [40, 40, 15, 4, 1]); water('Super Rod', 168, [40, 40, 15, 4, 1]);
    two('Swarm', 188, 4);
    const rates = { 'Grass, morning': [0, 1], Surfing: [1, 1], 'Rock Smash': [2, 1], 'Old Rod': [3, 1], 'Good Rod': [4, 1], 'Super Rod': [5, 1] };
    return { groups: g, rates: Object.fromEntries(Object.entries(rates).map(([k, at]) => [k, { v: a[at[0]], at }])) };
  }

  // which game: by the header, then proven by the data (a ROM whose tables are not where they should be is refused)
  function detect(img) {
    const c3 = img.code.slice(0, 3);
    const def = c3 === 'CPU' ? PT : c3 === 'IPK' ? HG : c3 === 'IPG' ? SS : null;
    if (!def) throw new Error('This is not Pokémon Platinum, HeartGold or SoulSilver (header code ' + img.code + '). Ember Studio DS knows these three for now.');
    if (img.code[3] !== 'E') throw new Error('Only the English (US) versions for now: this ROM is ' + img.code + '.');
    for (const p of Object.values(def.files)) if (!img.has(p)) throw new Error('This ROM has no ' + p + ': it may be a hack that moved its files.');
    const g = new Game(img, def);
    const why = [];
    const b = g.mon(1); if (!(b.hp === 45 && b.atk === 49 && b.def === 49 && b.spe === 45 && b.spa === 65 && b.spd === 65)) why.push('Bulbasaur');
    const m = g.move(1); if (!(m.power === 40 && m.acc === 100 && m.pp === 35)) why.push('Pound');
    if (g.species[1] !== 'BULBASAUR') why.push('species names');
    if (g.moveNames[1] !== 'Pound') why.push('move names');
    g.changedFromOriginal = why;                       // a hack may change these: kept as a note, not refused
    return g;
  }

  return { detect, EVO, EVS, PERSONAL, MOVE, unpack, pack, Game, packedCode: false };
})();

if (typeof module !== 'undefined') module.exports = DSGame;
