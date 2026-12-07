// History: every change made in the editor, as steps you can go back and forward through, plus snapshots.
// - A step is found by comparing the ROM with a shadow copy when an edit is over (the end of the event, or
//   History.end() for longer actions), so every write is caught, also the ones that do not go through Rom.write.
//   A step keeps only the bytes it changed (before and after), the project data it changed (story, scripts…)
//   and the entries it added to the world view's edit log.
// - Going back greys the later steps; a new edit then deletes them, like Photoshop. Snapshots are made by hand.
// - The original .gba is never written. The history is kept next to it (<rom>.history), in the project
//   (history.json) or, in a plain browser, in IndexedDB; opening the same ROM again brings the steps back.
'use strict';

const History = (() => {
  const FORMAT = 'ember-history-1';
  const S = {
    rom: null, shadow: null, steps: [], cur: 0, snaps: [], hash: 0, baseHash: 0, baseSize: 0, store: null,
    pending: false, group: 0, label: null, applying: false, nextId: 1,
    data: new Map(), touched: new Set(), lists: new Map(),
    saveTimer: null, saving: false, unsaved: false, listeners: [], persist: true, warned: false,
  };
  // a step's name: 'Pokémon · CHARIZARD' = the screen (translated) · the thing, as the game spells it
  const tr = s => { if (typeof T !== 'function') return s; const [a, ...b] = String(s).split(' · '); return [T(a), ...b].join(' · '); };

  // ---------- a hash that can follow small edits: the sum of one mixed value per byte ----------
  function mix(i, b) {
    let x = Math.imul(i + 1, 0x9E3779B1) ^ Math.imul(b + 1, 0x85EBCA77);
    x ^= x >>> 15; x = Math.imul(x, 0x2C1B3C6D); x ^= x >>> 12; x = Math.imul(x, 0x297A2D39); x ^= x >>> 15;
    return x;
  }
  function hashAll(u8) { let s = 0; for (let i = 0, n = u8.length; i < n; i++) s = (s + mix(i, u8[i])) | 0; return s >>> 0; }
  function hashRuns(h, runs) {
    let s = h | 0;
    for (const [o, a, b] of runs) {
      if (a) for (let i = 0; i < a.length; i++) s = (s - mix(o + i, a[i])) | 0;
      if (b) for (let i = 0; i < b.length; i++) s = (s + mix(o + i, b[i])) | 0;
    }
    return s >>> 0;
  }

  // ---------- what changed: the shadow copy against the ROM now ----------
  // -> [[offset, oldBytes | null, newBytes | null]]; null = the bytes are not there (the ROM grew or shrank)
  function diffRuns(a, b) {
    const n = Math.min(a.length, b.length), runs = [];
    const aligned = !(a.byteOffset & 3) && !(b.byteOffset & 3);
    const W = aligned ? n >> 2 : 0;
    if (W) {
      const a32 = new Uint32Array(a.buffer, a.byteOffset, W), b32 = new Uint32Array(b.buffer, b.byteOffset, W);
      let w = 0;
      while (w < W) {
        if (a32[w] === b32[w]) { w++; continue; }
        let e = w + 1, gap = 0;
        while (e < W && gap < 4) { if (a32[e] === b32[e]) gap++; else gap = 0; e++; }
        let s = w * 4, end = (e - gap) * 4;
        while (a[s] === b[s]) s++;
        while (a[end - 1] === b[end - 1]) end--;
        runs.push([s, a.slice(s, end), b.slice(s, end)]);
        w = e - gap;
      }
    }
    for (let j = W * 4; j < n; j++) {
      if (a[j] === b[j]) continue;
      let e = j + 1; while (e < n && a[e] !== b[e]) e++;
      runs.push([j, a.slice(j, e), b.slice(j, e)]); j = e;
    }
    if (b.length > n) runs.push([n, null, b.slice(n)]);
    if (a.length > n) runs.push([n, a.slice(n), null]);
    return runs;
  }

  // ---------- recording ----------
  function schedule() {
    if (S.pending || S.group || S.applying || !S.rom) return;
    S.pending = true;
    setTimeout(() => { if (S.pending) close(); }, 0);
  }
  function defaultLabel() {
    if (typeof App !== 'undefined' && App.stepLabel) { try { const l = App.stepLabel(); if (l) return l; } catch (e) { /* the screen does not know */ } }
    const t = typeof App !== 'undefined' && App.tabs && App.tabs[App.tab];
    return t ? t[0].replace(/^\p{Extended_Pictographic}\S* /u, '') : 'Editor';
  }
  function listDiff() {
    const ops = [];
    for (const [key, L] of S.lists) {
      let now; try { now = L.ad.get() || []; } catch (e) { continue; }
      const m = L.mirror || [];
      let p = 0; while (p < m.length && p < now.length && m[p] === now[p]) p++;
      if (p === m.length && p === now.length) continue;
      ops.push([key, m.slice(p), now.slice(p)]);
      L.mirror = now.slice();
    }
    return ops;
  }
  function dataDiff() {
    const ops = [];
    for (const name of S.touched) {
      const v = typeof Project !== 'undefined' && Project.peekData ? Project.peekData(name) : undefined;
      const now = v === undefined ? null : JSON.stringify(v), old = S.data.has(name) ? S.data.get(name) : null;
      if (now !== old) { ops.push([name, old, now]); S.data.set(name, now); }
    }
    S.touched.clear();
    return ops;
  }
  function romFields(r) { return { freeStart: r.freeStart, freeEnd: r.freeEnd }; }
  function close() {
    S.pending = false;
    const solo = S.solo; if (!S.group) S.solo = false;
    if (S.group || !S.rom || S.applying) return;
    const r = S.rom, before = S.shadow.length;
    const runs = diffRuns(S.shadow, r.u8), d = dataDiff(), L = listDiff();
    if (!runs.length && !d.length && !L.length) { S.label = null; return; }
    const step = { id: S.nextId++, l: S.label || defaultLabel(), t: typeof App !== 'undefined' ? App.tab : '', at: Date.now(), r: runs, d, L, n: r.u8.length };
    if (r.u8.length !== before) { step.z = { from: before, to: r.u8.length, f0: S.fields || romFields(r), f1: romFields(r) }; S.shadow = new Uint8Array(r.u8); }
    else for (const [o, , b] of runs) S.shadow.set(b, o);
    S.fields = romFields(r);
    step.h = S.hash = hashRuns(S.hash, runs);
    S.label = null;
    const cut = S.cur < S.steps.length;
    if (cut) S.steps.length = S.cur;                                 // a new edit after going back deletes the later steps
    const prev = S.steps[S.cur - 1];
    if (!cut && !solo && prev && canMerge(prev, step)) merge(prev, step);
    else { S.steps.push(step); S.cur = S.steps.length; }
    changed();
  }
  // typing in one field makes one step, not one per key: the same label, within 1.5 s, inside the bytes the last step touched
  function canMerge(p, s) {
    if (p.l !== s.l || p.t !== s.t || s.at - p.at > 1500 || p.z || s.z || p.L.length || s.L.length) return false;
    return s.r.every(([o, a, b]) => a && b && p.r.some(([po, pa, pb]) => pa && pb && o >= po && o + b.length <= po + pb.length));
  }
  function merge(p, s) {
    for (const [o, , b] of s.r) { const q = p.r.find(([po, pa, pb]) => pa && pb && o >= po && o + b.length <= po + pb.length); q[2].set(b, o - q[0]); }
    for (const [name, old, now] of s.d) { const q = p.d.find(x => x[0] === name); if (q) q[2] = now; else p.d.push([name, old, now]); }
    p.at = s.at; p.h = s.h; p.n = s.n;
  }

  // ---------- going back and forward ----------
  function resize(to) {
    const r = S.rom, len = r.u8.length;
    if (to === len) return;
    if (to < len) r.u8 = r.u8.slice(0, to);
    else { const n = new Uint8Array(to).fill(0xFF); n.set(r.u8); r.u8 = n; }
  }
  function applyStep(st, back) {
    const r = S.rom, target = st.z ? (back ? st.z.from : st.z.to) : r.u8.length;
    if (target > r.u8.length) resize(target);
    if (back) { for (let i = st.r.length - 1; i >= 0; i--) { const [o, a] = st.r[i]; if (a) r.u8.set(a, o); } }
    else for (const [o, , b] of st.r) if (b) r.u8.set(b, o);
    if (target < r.u8.length) resize(target);
    if (st.z) { Object.assign(r, back ? st.z.f0 : st.z.f1); S.fields = romFields(r); S.shadow = new Uint8Array(r.u8); }
    else for (const [o, a, b] of st.r) S.shadow.set(r.u8.subarray(o, o + (b || a).length), o);
    for (const [name, a, b] of st.d) {
      const v = back ? a : b;
      if (typeof Project !== 'undefined' && Project.putData) Project.putData(name, v == null ? undefined : JSON.parse(v));
      S.data.set(name, v);
    }
    for (const [key, removed, added] of st.L) {
      const L = S.lists.get(key); if (!L) continue;
      try { if (back) { L.ad.pop(added.length); L.ad.push(removed); } else { L.ad.pop(removed.length); L.ad.push(added); } L.mirror = (L.ad.get() || []).slice(); }
      catch (e) { console.warn('history list', key, e); }
    }
  }
  function moveTo(n) {
    n = Math.max(0, Math.min(S.steps.length, n));
    if (n === S.cur) return false;
    S.applying = true;
    try {
      while (S.cur > n) { applyStep(S.steps[S.cur - 1], true); S.cur--; }
      while (S.cur < n) { applyStep(S.steps[S.cur], false); S.cur++; }
      S.hash = S.cur ? S.steps[S.cur - 1].h : S.baseHash;
      S.rom.changed();
    } finally { S.applying = false; }
    return true;
  }
  function flush() { if (S.pending) close(); }
  function after() {
    changed();
    if (typeof App !== 'undefined' && App.afterHistory) { try { App.afterHistory(); } catch (e) { console.error(e); } }
  }
  function back() {
    flush(); if (!S.rom || S.group) return false;
    if (!S.cur) { toast(tr('Nothing to undo')); return false; }
    const l = S.steps[S.cur - 1].l;
    moveTo(S.cur - 1); after(); toast(tr('Undone') + ': ' + tr(l));
    return true;
  }
  function forward() {
    flush(); if (!S.rom || S.group) return false;
    if (S.cur >= S.steps.length) { toast(tr('Nothing to redo')); return false; }
    moveTo(S.cur + 1); after(); toast(tr('Redone') + ': ' + tr(S.steps[S.cur - 1].l));
    return true;
  }
  function goTo(n) { flush(); if (!S.rom || S.group) return false; const moved = moveTo(n); if (moved) after(); return moved; }

  // ---------- snapshots (made by hand only) ----------
  function snapshot(name) {
    flush(); if (!S.rom) return null;
    const r = S.rom, runs = diffRuns(r.original, r.u8).map(([o, , b]) => [o, null, b]);
    const s = { id: S.nextId++, name: name || tr('Snapshot') + ' ' + new Date().toLocaleTimeString(), at: Date.now(), size: r.u8.length, r: runs,
      d: [...S.data.entries()], L: [...S.lists].map(([k, L]) => [k, (L.mirror || []).slice()]), h: S.hash, f: romFields(r) };
    S.snaps.push(s); changed();
    return s.id;
  }
  function restoreSnapshot(id) {
    flush(); if (!S.rom || S.group) return false;
    const s = S.snaps.find(x => x.id === id); if (!s) return false;
    const r = S.rom, o = r.original, t = new Uint8Array(s.size).fill(0xFF);
    t.set(o.subarray(0, Math.min(o.length, s.size)));
    for (const [off, , b] of s.r) if (b) t.set(b, off);
    begin(tr('Back to the snapshot') + ': ' + s.name);
    try {
      if (t.length !== r.u8.length) r.u8 = t; else r.u8.set(t);
      Object.assign(r, s.f);
      const names = new Set([...S.data.keys(), ...s.d.map(x => x[0])]);
      for (const name of names) {
        const e = s.d.find(x => x[0] === name), v = e ? e[1] : null;
        if (typeof Project !== 'undefined' && Project.putData) Project.putData(name, v == null ? undefined : JSON.parse(v));
        S.touched.add(name);
      }
      for (const [k, list] of s.L) { const L = S.lists.get(k); if (L) { try { L.ad.pop((L.ad.get() || []).length); L.ad.push(list); } catch (e) { console.warn(e); } } }
      r.changed();
    } finally { end(); }
    after();
    return true;
  }
  function deleteSnapshot(id) { const i = S.snaps.findIndex(x => x.id === id); if (i < 0) return false; S.snaps.splice(i, 1); changed(); return true; }

  // ---------- grouping and labels ----------
  function begin(label) { flush(); S.group++; if (label) S.label = label; }
  function end() { if (S.group > 0 && --S.group === 0) close(); }
  function label(l, solo) { if (S.rom) { S.label = l; if (solo) S.solo = true; } }   // solo: the edit being made now is a step of its own
  // solo: never merged into the step before (a stroke of the pen is a step of its own, typing is not)
  function step(l, fn, solo) { begin(l); if (solo) S.solo = true; try { return fn(); } finally { end(); } }

  // ---------- project data and lists ----------
  function seedData(name, v) { if (S.rom && !S.data.has(name)) S.data.set(name, v === undefined ? null : JSON.stringify(v)); }
  function touchData(name) { if (!S.rom || S.applying) return; S.touched.add(name); schedule(); }
  // the world view's edit log (saved with a project): ad = { get() -> array, pop(n), push(array) }
  function trackList(key, ad) { S.lists.set(key, { ad, mirror: S.rom ? (ad.get() || []).slice() : [] }); }

  // ---------- keeping it: next to the ROM, in the project or in the browser ----------
  function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  function unb64(s) { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; }
  function enc(u8) {                                                  // long runs of one byte (free space) as [byte, count]
    if (!u8) return null;
    const out = []; let lit = -1, i = 0;
    while (i < u8.length) {
      let j = i + 1; while (j < u8.length && u8[j] === u8[i]) j++;
      if (j - i >= 32) { if (lit >= 0) { out.push(b64(u8.subarray(lit, i))); lit = -1; } out.push([u8[i], j - i]); }
      else if (lit < 0) lit = i;
      i = j;
    }
    if (lit >= 0) out.push(b64(u8.subarray(lit)));
    return out;
  }
  function dec(parts) {
    if (!parts) return null;
    const chunks = parts.map(p => typeof p === 'string' ? unb64(p) : new Uint8Array(p[1]).fill(p[0]));
    const u = new Uint8Array(chunks.reduce((a, c) => a + c.length, 0)); let o = 0;
    for (const c of chunks) { u.set(c, o); o += c.length; }
    return u;
  }
  const serRuns = runs => runs.map(([o, a, b]) => [o, enc(a), enc(b)]), deRuns = runs => runs.map(([o, a, b]) => [o, dec(a), dec(b)]);
  function serialize() {
    return JSON.stringify({
      format: FORMAT, name: S.rom.name, saved: new Date().toISOString(), base: { h: S.baseHash, n: S.baseSize }, cur: S.cur, next: S.nextId,
      steps: S.steps.map(s => Object.assign({}, s, { r: serRuns(s.r) })),
      snaps: S.snaps.map(s => Object.assign({}, s, { r: serRuns(s.r) })),
    });
  }
  async function readStore(st, suffix = '') {
    try {
      if (st.kind === 'file') { if (!(await Host.exists(st.path + suffix)).file) return null; return JSON.parse(await Host.readText(st.path + suffix)); }
      if (st.kind === 'idb') { const v = await DB.get(st.key + suffix); return v ? JSON.parse(v) : null; }
    } catch (e) { console.warn('history: could not read', e); }
    return null;
  }
  async function writeStore(st, text, suffix = '') {
    if (st.kind === 'file') await Host.writeFile(st.path + suffix, text);
    else if (st.kind === 'idb') await DB.put(st.key + suffix, text);
  }
  function scheduleSave() {
    if (!S.persist || !S.store || !S.rom) return;
    if (!S.steps.length && !S.snaps.length && !S.forceSave) return;
    S.unsaved = true; clearTimeout(S.saveTimer);
    S.saveTimer = setTimeout(save, 1200);
  }
  async function save() {
    clearTimeout(S.saveTimer);
    if (!S.persist || !S.store || !S.rom) return;
    if (!S.steps.length && !S.snaps.length && !S.forceSave) { S.unsaved = false; return; }   // nothing to keep: no empty file beside every ROM
    if (S.saving) { S.saveTimer = setTimeout(save, 300); return; }
    S.saving = true; S.unsaved = false;
    const st = S.store;
    try { await writeStore(st, serialize()); S.warned = false; S.forceSave = false; }
    catch (e) { console.warn('history: could not save', e); S.unsaved = true; if (!S.warned) { S.warned = true; toast(tr('Could not keep the history') + ': ' + e.message, 'err'); } }
    finally { S.saving = false; }
  }
  // where a ROM's history lives: a project, the .gba file's folder (the EXE knows the path), or the browser
  function storeFor(rom, opts = {}) {
    if (opts.project) return { kind: 'file', path: joinPath(opts.project, 'history.json'), where: 'project' };
    if (opts.path) return { kind: 'file', path: opts.path + '.history', where: 'file' };
    return { kind: 'idb', key: 'history:' + rom.name, where: 'browser' };
  }

  // ---------- a ROM was opened ----------
  // finds the opened ROM in its saved history (the start, or any step) and moves to where you were
  async function attach(rom, opts = {}) {
    clearTimeout(S.saveTimer);
    if (S.rom && S.unsaved && S.store) { try { await writeStore(S.store, serialize()); } catch (e) { console.warn(e); } }
    Object.assign(S, { rom: null, shadow: null, steps: [], cur: 0, snaps: [], pending: false, group: 0, label: null, applying: false, store: null, nextId: 1, unsaved: false, forceSave: false, fields: null });
    S.data.clear(); S.touched.clear();
    if (!rom || rom.readOnly) { changed(); return { restored: 0 }; }
    S.rom = rom; S.shadow = new Uint8Array(rom.u8); S.fields = romFields(rom);
    S.hash = S.baseHash = hashAll(rom.u8); S.baseSize = rom.u8.length;
    if (typeof Project !== 'undefined' && Project.eachData) Project.eachData((k, v) => S.data.set(k, v === undefined ? null : JSON.stringify(v)));
    for (const L of S.lists.values()) { try { L.mirror = (L.ad.get() || []).slice(); } catch (e) { L.mirror = []; } }
    rom.onChange(() => { if (S.rom === rom && !S.applying) schedule(); });
    const st = S.persist ? storeFor(rom, opts) : null;
    let restored = 0, archived = false;
    // where the opened game is in a saved history: the step it was left on, else the latest step with the same bytes, else -1
    const where = saved => {
      if (!saved || saved.format !== FORMAT || !Array.isArray(saved.steps)) return -1;
      const hs = [saved.base.h, ...saved.steps.map(s => s.h)], ns = [saved.base.n, ...saved.steps.map(s => s.n)];
      const here = k => hs[k] === S.hash && ns[k] === rom.u8.length;
      if (here(saved.cur)) return saved.cur;
      for (let i = hs.length - 1; i >= 0; i--) if (here(i)) return i;
      return -1;
    };
    const valid = x => x && x.format === FORMAT && Array.isArray(x.steps) && (x.steps.length || (x.snaps || []).length);
    if (st) {
      let saved = await readStore(st);
      if (S.rom !== rom) return { restored: 0 };                     // another game was opened meanwhile
      if (valid(saved) && where(saved) < 0) {
        // not this game's history. Two ROMs of one name (a clean one and a patched one) take turns: the one put aside
        // last may be this game's, so they swap. Otherwise the other history goes aside without covering an older one.
        const old = await readStore(st, '.old');
        if (S.rom !== rom) return { restored: 0 };
        try {
          if (where(old) >= 0) { await writeStore(st, JSON.stringify(saved), '.old'); saved = old; S.forceSave = true; }
          else { await writeStore(st, JSON.stringify(saved), valid(old) ? '.old-' + Date.now() : '.old'); saved = null; archived = true; }
        } catch (e) { console.warn(e); saved = null; }
      }
      if (valid(saved)) {
        const steps = saved.steps.map(s => Object.assign({}, s, { r: deRuns(s.r), d: s.d || [], L: s.L || [] }));
        const k = where(saved);
        if (k >= 0) {
          S.steps = steps; S.cur = k; S.baseHash = saved.base.h; S.baseSize = saved.base.n; S.nextId = saved.next || steps.length + 1;
          S.snaps = (saved.snaps || []).map(s => Object.assign({}, s, { r: deRuns(s.r) }));
          if (saved.cur !== k) {
            moveTo(saved.cur);
            const real = hashAll(rom.u8);
            if (real !== S.hash) { console.warn('history: the replayed game differs from the saved one'); S.hash = real; }
          }
          restored = S.cur;
        }
      }
    }
    S.store = st;
    changed(false);
    if (archived) S.forceSave = true;
    if (S.forceSave) scheduleSave();
    return { restored, steps: S.steps.length, archived, where: st && st.where };
  }
  function detach() { clearTimeout(S.saveTimer); Object.assign(S, { rom: null, shadow: null, steps: [], cur: 0, snaps: [], store: null }); changed(); }

  // ---------- telling the screens ----------
  function changed(save = true) { if (save) scheduleSave(); for (const f of S.listeners) { try { f(); } catch (e) { console.error(e); } } }
  function onChange(f) { S.listeners.push(f); }
  function info() {
    return { on: !!S.rom, steps: S.steps.length, cur: S.cur, canBack: S.cur > 0, canForward: S.cur < S.steps.length, snaps: S.snaps.length,
      where: S.store ? S.store.where : null, path: S.store && S.store.path, unsaved: S.unsaved || S.saving || S.pending };
  }
  function list() { return S.steps.map((s, i) => ({ i, id: s.id, label: s.l, tab: s.t, at: s.at, done: i < S.cur, bytes: s.r.reduce((a, [, x, y]) => a + (y || x || []).length, 0) })); }
  function snaps() { return S.snaps.map(s => ({ id: s.id, name: s.name, at: s.at })); }

  return {
    attach, detach, back, forward, goTo, flush, begin, end, step, label, snapshot, restoreSnapshot, deleteSnapshot,
    seedData, touchData, trackList, onChange, info, list, snaps, save, storeFor, labelText: tr,
    get pendingSave() { return S.unsaved || S.saving || S.pending; },
    set persist(v) { S.persist = !!v; }, get persist() { return S.persist; },
    _test: { S, hashAll, diffRuns, enc, dec, close },
  };
})();
