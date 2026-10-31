// Moves → the animation on a timeline, built like the scene editor: a stage above, layers below, clips that are
// dragged in time (one unit = one game frame). A program with no branches is read into clips; the times come from a real
// battle (the log of the script pointer, js/moveanim.js), because a "wait until it is over" says nothing about how long.
// Saving writes a plain program again: all commands in time order with delays between them, one wait at the end.
// A two-turn move (Fly) has a timeline for each turn. Twenty-one moves branch in ways that cannot be laid on one line:
// their timeline starts empty and replaces the animation.
'use strict';

const MoveTimeline = (() => {
  const R = () => App.rom;
  const TO_FRAMES = 60, PX = 4, LEFT = 180, BR = new Set([0x12, 0x21, 0x24]), WAITS = new Set([4, 5, 0x16, 0x17, 0x20]), SOUND = new Set([9, 0x19, 0x1B, 0x1C, 0x1D, 0x26, 0x27]);
  const COL = { own: '#16a34a', sprite: '#d97706', effect: '#7c3aed', bg: '#0284c7', sound: '#a855f7' };
  const FX = { 0x08098A0C: 'The Pokémon shakes', 0x08098B30: 'The Pokémon shakes', 0x080BA80C: 'A flash of colour on the Pokémon' }, COLOUR = new Set([0x080B99E8, 0x080B9A90]);
  const SHAKE = [0x08098A0D, [1, 3, 0, 6, 1]], FLASH = [0x080BA80D, [4, 2, 0, 7, 32767]];
  const SPOT = { target: [176, 40], attacker: [72, 80] };
  const task = (ptr, args) => { const b = new Uint8Array(7 + args.length * 2), v = new DataView(b.buffer); b[0] = 3; v.setUint32(1, ptr, true); b[5] = 2; b[6] = args.length; args.forEach((a, i) => v.setInt16(7 + i * 2, a, true)); return b; };
  let nextId = 1;

  // ---------- a program -> nodes on one line ----------
  function subIsLine(p, seen = new Set()) {
    const r = R();
    for (let n = 0; n < 300; n++) {
      if (seen.has(p)) return false; seen.add(p);
      const op = r.u8[p]; if (BR.has(op) || op === 0x11) return false;
      if (op === 0xF) return true; if (op === 8) return false;
      if (op === 0xE && !subIsLine(r.ptr(p + 1), seen)) return false;
      if (op === 0x13) { p = r.ptr(p + 1); continue; }
      p += MoveAnim.lenAt(p);
    }
    return false;
  }
  function line(start, stopAtReturn) {
    const r = R(), out = [], seen = new Set(); let p = start;
    for (let n = 0; n < 500; n++) {
      if (seen.has(p)) return null; seen.add(p);
      const op = r.u8[p], len = MoveAnim.lenAt(p);
      if (op === 8 || (stopAtReturn && op === 0xF)) return { nodes: out };
      if (BR.has(op)) return null;
      if (op === 0x11) return { nodes: out, two: [r.ptr(p + 1), r.ptr(p + 5)] };
      if (op === 0x13) { p = r.ptr(p + 1); continue; }
      if (op === 0xE) {
        const t = r.ptr(p + 1);
        if (subIsLine(t)) { const s = line(t, true); if (!s) return null; out.push(...s.nodes); } else out.push({ p, len, block: t });
        p += len; continue;
      }
      out.push({ p, len }); p += len;
    }
    return null;
  }
  // nodes -> clips. times: Map(offset -> frame) from the battle, or nothing (then each wait counts for half a second)
  function toItems(nodes, times) {
    const r = R(), items = [], tags = []; let t = 0, open = [];
    let last = -1; nodes.forEach((n, i) => { if (r.u8[n.p] === 5) last = i; });
    const body = last >= 0 ? nodes.slice(0, last) : nodes, tailN = last >= 0 ? nodes.slice(last + 1) : [];
    const raw = n => r.u8.slice(n.p, n.p + n.len), add = o => { o.id = nextId++; items.push(o); return o; };
    for (const n of body) {
      if (times && times.has(n.p)) t = Math.max(t, times.get(n.p));
      const op = r.u8[n.p];
      if (n.block) {
        const bgs = MoveAnim.parse(n.block).bgs;
        add(bgs.length ? { kind: 'bg', t, bg: bgs[0].id, raw: raw(n), sides: bgs.length } : { kind: 'setup', t, raw: raw(n) });
      } else if (op === 0) { if (!tags.includes(r.r16(n.p + 1))) tags.push(r.r16(n.p + 1)); }
      else if (op === 4) { if (!times) t += r.u8[n.p + 1]; }
      else if (op === 5) { if (!times) t += 30; const end = t; open.forEach(o => { o.dur = Math.max(8, end - o.t); }); open = []; }
      else if (WAITS.has(op)) { /* the times hold them */ }
      else if (op === 0x14 || op === 0x18) add({ kind: 'bg', t, bg: r.u8[n.p + 1], raw: raw(n) });
      else if (op === 0x15) add({ kind: 'bgEnd', t });
      else if (SOUND.has(op)) add({ kind: 'sound', t, raw: raw(n), dur: 12 });
      else if (op === 3) open.push(add({ kind: 'effect', t, raw: raw(n), dur: 24 }));
      else if (op === 2) {
        const tp = r.ptr(n.p + 1), tag = r.r16(tp + 2);
        if (tag > MoveAnim.CUSTOM) {
          const s = MoveAnim.readSprite(tp), A = i => r.s16(n.p + 7 + i * 2);
          add(Object.assign(s, { kind: 'own', t, x: A(0), y: A(1), onTarget: !!A(2), tmpl: tp, cur: 0 }));
        } else open.push(add({ kind: 'sprite', t, raw: raw(n), tag: r.r16(tp), dur: 24 }));
      } else add({ kind: 'setup', t, raw: raw(n) });
    }
    const tail = []; let bgEndInTail = false;
    let end = t + 40;
    if (last >= 0 && times && times.has(nodes[last].p)) { end = Math.max(t, times.get(nodes[last].p)); }
    open.forEach(o => { o.dur = Math.max(8, end - o.t); });
    for (const n of tailN) { if (r.u8[n.p] === 0x15) { bgEndInTail = true; if (times && times.has(n.p)) end = times.get(n.p); } else tail.push(...r.u8.slice(n.p, n.p + n.len)); }
    if (bgEndInTail) add({ kind: 'bgEnd', t: end, inTail: true });
    return { items, tail, tags };
  }
  function load(m) {
    const start = MoveAnim.scriptOf(m), sh = MoveAnim.shots, log = sh && sh.m === m ? sh.log : null;
    const L = line(start), times = log && log.length ? new Map() : null;
    if (times) log.forEach(([f, o], i) => { if (!times.has(o)) times.set(o, log[i + 1] ? log[i + 1][0] : f); });    // the pointer waits on a command until it runs
    if (!L) return { parts: [{ name: '', items: [], tail: [], tags: [] }], prefix: [], replaced: true };
    if (L.two) {
      const pre = toItems(L.nodes, null), parts = L.two.map((a, i) => { const q = line(a); return Object.assign(q ? toItems(q.nodes, i === 0 ? times : null) : { items: [], tail: [], tags: [] }, { name: Tf('Turn {n}', { n: i + 1 }) }); });
      return { parts, prefix: pre.items.flatMap(o => o.raw ? [...o.raw] : []), preTags: pre.tags };
    }
    return { parts: [Object.assign(toItems(L.nodes, times), { name: '' })], prefix: [] };
  }

  // ---------- clips -> a program ----------
  function build(part) {
    const out = [], tags = [...part.tags], items = part.items.filter(o => !o.inTail).map((o, i) => ({ o, i })).sort((a, b) => a.o.t - b.o.t || a.i - b.i).map(x => x.o);
    for (const o of part.items) if (o.kind === 'own') {
      if (o.changed || !o.tmpl) { const w = MoveAnim.writeSprite(o); o.tmpl = w.tmpl; o.tag = w.tag; o.changed = false; }
      if (!tags.includes(o.tag)) tags.push(o.tag);
    }
    if (tags.length > 8) throw new Error(T('The game can load eight sheets at most in one animation'));
    for (const t of tags) out.push(0, t & 255, t >> 8);
    let now = 1 + tags.length * 3, timedEnd = false;                   // loading a sheet takes three frames (measured in the game)
    for (const o of items) {
      let gap = Math.round(o.t) - now;
      while (gap > 0) { const d = Math.min(gap, 255); out.push(4, d); gap -= d; now += d; }
      if (o.kind === 'own') { const a = [o.x, o.y, o.onTarget ? 1 : 0, 0], v = 0x08000000 + o.tmpl; out.push(2, v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24, 2, 4); for (const q of a) out.push(q & 255, (q >> 8) & 255); }
      else if (o.kind === 'bg') { if (o.raw && o.raw[0] === 0xE) out.push(...o.raw); else out.push(o.raw ? o.raw[0] : 0x18, o.bg); }
      else if (o.kind === 'bgEnd') { out.push(0x15); timedEnd = true; }
      else out.push(...o.raw);
    }
    out.push(5);
    if (part.items.some(o => o.inTail)) out.push(0x15);
    out.push(...part.tail);
    if ((timedEnd || part.items.some(o => o.inTail)) && !part.tail.includes(0x17)) out.push(0x17);
    out.push(8);
    return Uint8Array.from(out);
  }
  function save(E) {
    const r = R(); let off;
    if (E.parts.length > 1) {
      const a = r.writeNew(build(E.parts[0])), b = r.writeNew(build(E.parts[1])), head = [...(E.preTags || []).flatMap(t => [0, t & 255, t >> 8]), ...E.prefix, 0x11];
      for (const q of [a, b]) { const v = 0x08000000 + q; head.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24); }
      off = r.writeNew(Uint8Array.from(head));
    } else off = r.writeNew(build(E.parts[0]));
    r.wptr(MoveAnim.table() + E.m * 4, off); r.dirty = true; MoveAnim.touched();
  }

  // ---------- the editor ----------
  const totalOf = E => { const its = part(E).items; return Math.max(120, ...its.map(o => o.t + durOf(o, E) + 30)); };
  const part = E => E.parts[E.part];
  function durOf(o, E) {
    if (o.kind === 'own') return o.frames.reduce((a, f) => a + f.dur, 0);
    if (o.kind === 'bg') { const e = endOf(o, E); return e ? Math.max(8, e.t - o.t) : 60; }
    return o.dur || 16;
  }
  const endOf = (o, E) => part(E).items.filter(q => q.kind === 'bgEnd' && q.t >= o.t).sort((a, b) => a.t - b.t)[0];
  function nameOf(o) {
    if (o.kind === 'own') return T('Your frames');
    if (o.kind === 'bg') return MoveAnim.bgName(o.bg);
    if (o.kind === 'sound') return '🔊 #' + (o.raw[1] | o.raw[2] << 8);
    if (o.kind === 'sprite') return T('A sprite');
    const v = new DataView(o.raw.buffer, o.raw.byteOffset).getUint32(1, true) & ~1;
    if (o.raw[0] === 2) { const r = R(), c = r.r32(v - 0x08000000 + 20) & ~1; return T(COLOUR.has(c) ? 'The screen changes colour' : 'A special effect'); }
    return T(FX[v] || 'A special effect');
  }
  function rowsOf(E) {
    const its = part(E).items, rows = [];
    its.filter(o => o.kind === 'own').forEach((o, i) => rows.push({ key: 'own' + o.id, label: '🎞 ' + T('Your frames') + ' ' + (i + 1), items: [o] }));
    const tags = [...new Set(its.filter(o => o.kind === 'sprite').map(o => o.tag))];
    tags.forEach(t => rows.push({ key: 'sp' + t, label: '✨ ' + T('A sprite'), tag: t, items: its.filter(o => o.kind === 'sprite' && o.tag === t) }));
    const fx = its.filter(o => o.kind === 'effect'); if (fx.length) rows.push({ key: 'fx', label: '💥 ' + T('Effects'), items: fx });
    rows.push({ key: 'bg', label: '🌄 ' + T('Background'), items: its.filter(o => o.kind === 'bg') });
    rows.push({ key: 'snd', label: '🔊 ' + T('Sounds'), items: its.filter(o => o.kind === 'sound') });
    return rows;
  }
  async function open(m, rer) {
    const name = App.getLists().moves[m];
    if (!MoveAnim.shots || MoveAnim.shots.m !== m) await MoveAnim.capture(m);
    const E = Object.assign(load(m), { m, part: 0, t: 0, sel: null, zoom: 1, dirty: false, undo: [] });
    const cv = h('canvas', { class: 'cs-map', width: 240, height: 160, style: { width: '480px', height: '320px' } }), props = h('div', { class: 'cs-props' }), tlScroll = h('div', { class: 'cs-tl-scroll' }), timeLabel = h('span', { class: 'cs-time' });
    const hint = h('div', { class: 'cs-hint muted' }, T('Drag a clip to move it in time. Drag the end of a background to change how long it stays. Your frames can also be dragged on the picture above.'));
    const imgs = new Map(), shot = i => { const s = MoveAnim.shots; if (!s) return null; const u = s.urls[Math.max(0, Math.min(s.urls.length - 1, i))]; if (!imgs.has(u)) { const im = new Image(); im.onload = () => drawStage(); im.src = u; imgs.set(u, im); } return imgs.get(u); };
    const snap = () => { E.undo.push(E.parts.map(p => p.items.map(o => Object.assign({}, o)))); if (E.undo.length > 40) E.undo.shift(); };
    const touched = () => { E.dirty = true; refresh(); };
    let timer = null;
    const stop = () => { if (timer) { clearInterval(timer); timer = null; playBtn.textContent = '▶ ' + T('Play'); } };
    const frameCanvases = new Map();
    function spriteCv(o, f) {
      const key = o.id + ':' + f + ':' + o.frames[f].px.reduce((a, v, i) => (a + v * (i + 1)) | 0, 0) + ':' + o.pal.join();
      if (!frameCanvases.has(key)) { const c = h('canvas', { width: o.size, height: o.size }); c.getContext('2d').putImageData(Gfx.toImageData(o.frames[f].px, o.size, o.size, o.pal, true), 0, 0); frameCanvases.set(key, c); }
      return frameCanvases.get(key);
    }
    function drawStage() {
      const x = cv.getContext('2d'), t = E.t; x.imageSmoothingEnabled = false; x.fillStyle = '#334'; x.fillRect(0, 0, 240, 160);
      const real = !E.dirty && E.parts.length === 1 && MoveAnim.shots && MoveAnim.shots.m === m;
      const im = shot(real ? Math.round(t / 2) : 0); if (im && im.complete && im.naturalWidth) x.drawImage(im, 0, 0, 240, 160);
      if (real) return;
      const its = part(E).items;
      for (const o of its) if (o.kind === 'bg' && t >= o.t && t < o.t + durOf(o, E)) { x.globalAlpha = 0.75; x.drawImage(MoveAnim.bgCanvas(o.bg), 0, 0); x.globalAlpha = 1; }
      for (const o of its) {
        const age = t - o.t; if (age < 0 || age >= durOf(o, E)) continue;
        if (o.kind === 'own') {
          let f = 0, a = age; while (f < o.frames.length - 1 && a >= o.frames[f].dur) { a -= o.frames[f].dur; f++; }
          const sp = SPOT[o.onTarget ? 'target' : 'attacker'], k = (o.from + (o.to - o.from) * age / durOf(o, E)) / 100;
          x.save(); x.translate(sp[0] + o.x, sp[1] + o.y); x.rotate(-o.spin * age * Math.PI * 2 / 256); x.scale(k, k); x.drawImage(spriteCv(o, f), -o.size / 2, -o.size / 2); x.restore();
        } else if (o.kind === 'sprite') { const c = MoveAnim.sheetThumb(o.tag); if (c) { x.globalAlpha = 0.8; x.drawImage(c, 176 - c.width / 2, 40 - c.height / 2); x.globalAlpha = 1; } }
      }
    }
    // the stage: your frames can be dragged
    cv.onmousedown = e => {
      const rc = cv.getBoundingClientRect(), sc = 240 / rc.width, its = part(E).items.filter(o => o.kind === 'own' && E.t >= o.t && E.t < o.t + durOf(o, E));
      const px = (e.clientX - rc.left) * sc, py = (e.clientY - rc.top) * sc;
      const o = its.find(q => { const sp = SPOT[q.onTarget ? 'target' : 'attacker']; return Math.abs(px - sp[0] - q.x) < q.size / 2 && Math.abs(py - sp[1] - q.y) < q.size / 2; }); if (!o) return;
      snap(); E.sel = o.id; const x0 = o.x, y0 = o.y, sx = e.clientX, sy = e.clientY;
      const mv = ev => { o.x = Math.round(x0 + (ev.clientX - sx) * sc); o.y = Math.round(y0 + (ev.clientY - sy) * sc); E.dirty = true; drawStage(); };
      const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); refresh(); };
      window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
    };
    function seek(t) { E.t = Math.max(0, Math.round(t)); drawStage(); timeLabel.textContent = Tf('Frame {n}', { n: E.t }) + ' · ' + (E.t / TO_FRAMES).toFixed(2) + ' s'; const ph = tlScroll.querySelector('.cs-playhead'); if (ph) ph.style.left = (LEFT + E.t * PX * E.zoom) + 'px'; }
    function dragClip(e, o, el, grip) {
      e.stopPropagation(); e.preventDefault(); E.sel = o.id; drawProps(); tlScroll.querySelectorAll('.cs-clip.sel').forEach(c => c.classList.remove('sel')); el.classList.add('sel');
      const px = PX * E.zoom, sx = e.clientX, end = o.kind === 'bg' ? endOf(o, E) : null, t0 = o.t, e0 = end ? end.t : 0; let moved = false;
      const mv = ev => {
        const d = Math.round((ev.clientX - sx) / px); if (!d && !moved) return;
        if (!moved) { snap(); moved = true; }
        if (grip && end) { end.t = Math.max(o.t + 4, e0 + d); end.inTail = false; el.style.width = (end.t - o.t) * px + 'px'; }
        else { o.t = Math.max(0, t0 + d); el.style.left = o.t * px + 'px'; if (end && !end.inTail) end.t = Math.max(o.t + 4, e0 + d); }
        E.dirty = true; drawStage();
      };
      const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); if (moved) refresh(); };
      window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
    }
    function drawTimeline() {
      const px = PX * E.zoom, len = totalOf(E), W = len * px, sc = tlScroll.scrollLeft;
      tlScroll.innerHTML = '';
      const grid = h('div', { class: 'cs-grid', style: { width: (LEFT + W) + 'px' } }); grid.style.setProperty('--z', E.zoom * 2 / 3);
      const ruler = h('div', { class: 'cs-track cs-ruler', style: { width: W + 'px' } });
      for (let i = 0; i <= len; i += 10) ruler.append(h('div', { class: 'cs-tick' + (i % 60 ? '' : ' big'), style: { left: i * px + 'px' } }, i % 30 ? '' : String(i)));
      const scrub = ev => seek((ev.clientX - ruler.getBoundingClientRect().left) / px);
      ruler.onmousedown = e => { stop(); scrub(e); const mv = ev => scrub(ev), up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); }; window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up); };
      grid.append(h('div', { class: 'cs-row cs-head' }, h('div', { class: 'cs-who' }, h('b', {}, T('Layers'))), ruler));
      for (const row of rowsOf(E)) {
        const track = h('div', { class: 'cs-track', style: { width: W + 'px' } }), icon = row.tag ? MoveAnim.sheetThumb(row.tag) : null;
        for (const o of row.items) {
          const k = o.kind, d = durOf(o, E), el = h('div', { class: 'cs-clip' + (o.id === E.sel ? ' sel' : ''), title: nameOf(o), style: { left: o.t * px + 'px', width: Math.max(10, d * px) + 'px', background: COL[k] || '#64748b' } }, nameOf(o));
          if (k === 'bg') { const g = h('div', { class: 'cs-grip', title: T('Drag to make it longer or shorter') }); g.onmousedown = e => dragClip(e, o, el, true); el.append(g); }
          el.onmousedown = e => dragClip(e, o, el);
          track.append(el);
        }
        if (icon) { icon.className = 'pixel cs-icon'; icon.style.width = icon.style.height = '32px'; }
        grid.append(h('div', { class: 'cs-row' }, h('div', { class: 'cs-who' }, icon || '', h('span', { dir: 'auto' }, row.label)), track));
      }
      grid.append(h('div', { class: 'cs-playhead', style: { left: (LEFT + E.t * px) + 'px' } }));
      tlScroll.append(grid); tlScroll.scrollLeft = sc;
    }
    const num = (label, v, min, max, on) => h('label', { class: 'field' }, label, h('input', { type: 'number', value: v, min, max, style: { width: '76px' }, onchange: e => { snap(); on(Math.max(min, Math.min(max, +e.target.value || 0))); touched(); } }));
    function drawProps() {
      props.innerHTML = ''; const o = part(E).items.find(q => q.id === E.sel);
      if (!o) { props.append(h('h3', {}, name), h('p', { class: 'muted' }, E.replaced ? T('This move branches in a way that cannot be laid on one line: this timeline starts empty and replaces its animation.') : T('Click a clip to change it, or add a layer from the buttons above.'))); return; }
      props.append(h('h3', { dir: 'auto' }, nameOf(o)), num(T('Starts at frame'), o.t, 0, 1200, v => { o.t = v; }));
      if (o.kind === 'sound') {
        const id = o.raw[1] | o.raw[2] << 8, pick = h('input', { type: 'file', accept: 'audio/*,.wav,.mp3,.ogg', hidden: true, onchange: async e => { const f = e.target.files[0]; if (!f) return; App.busy(T('Reading the file…')); try { const n = await MoveAnim.newSound(f, id < 347 ? id : MoveAnim.soundIds()[0]); snap(); o.raw[1] = n & 255; o.raw[2] = n >> 8; toast(T('The sound was added')); touched(); } catch (x) { toast(x.message, 'err'); } finally { App.busy(); } } });
        props.append(h('label', { class: 'field' }, T('Sound'), h('select', { style: { maxWidth: '240px' }, onchange: e => { snap(); const n = +e.target.value; o.raw[1] = n & 255; o.raw[2] = n >> 8; touched(); } }, ...E.soundList().map(([n, l]) => h('option', { value: n, selected: n === id }, l)))),
          h('div', { class: 'row wrap' }, h('button', { onclick: () => { try { MoveAnim.playSong(id); } catch (x) { toast(x.message, 'err'); } } }, '🔊 ' + T('Listen')), h('button', { onclick: () => pick.click() }, '🎵 ' + T('Upload a sound…')), pick));
      } else if (o.kind === 'bg') {
        const pick = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => { const f = e.target.files[0]; if (!f) return; App.busy(T('Reading the file…')); try { const n = await MoveAnim.newBg(f); snap(); o.bg = n; if (o.raw && o.raw[0] === 0xE) o.raw = null; touched(); toast(T('The new background was added')); } catch (x) { toast(x.message, 'err'); } finally { App.busy(); } } });
        const c = MoveAnim.bgCanvas(o.bg); c.style.width = '220px'; c.style.imageRendering = 'pixelated';
        props.append(h('label', { class: 'field' }, T('Background'), h('select', { onchange: e => { snap(); o.bg = +e.target.value; if (o.raw && o.raw[0] === 0xE) o.raw = null; touched(); } }, ...Array.from({ length: MoveAnim.bgCount() }, (_, k) => h('option', { value: k, selected: k === o.bg }, MoveAnim.bgName(k))))), c,
          o.sides > 1 ? h('p', { class: 'muted' }, T('The game picks one of several backgrounds here, by the side of the battle. Choosing one uses it for both sides.')) : '',
          h('button', { onclick: () => pick.click() }, '🌄 ' + T('Upload a background…')), pick);
      } else if (o.kind === 'own') ownProps(o);
      else if (o.raw && (o.raw[0] === 2 || o.raw[0] === 3)) {
        const v = new DataView(o.raw.buffer, o.raw.byteOffset);
        props.append(h('details', { class: 'hdr' }, h('summary', {}, T('Values')), h('p', { class: 'muted' }, T('What each value means changes from effect to effect: try and look.')), h('div', { class: 'row wrap' }, ...Array.from({ length: o.raw[6] }, (_, k) => h('input', { type: 'number', value: v.getInt16(7 + k * 2, true), style: { width: '70px' }, onchange: e => { snap(); v.setInt16(7 + k * 2, +e.target.value || 0, true); touched(); } })))));
      }
      if (o.kind !== 'setup') props.append(h('div', { style: { marginTop: '10px' } }, h('button', { class: 'mu-x', onclick: () => {
        snap(); const list = part(E).items, e2 = o.kind === 'bg' ? endOf(o, E) : null; part(E).items = list.filter(q => q !== o && q !== e2); E.sel = null; touched();
      } }, '✕ ' + T('Remove from the timeline'))));
    }
    function ownProps(o) {
      const f = o.frames[o.cur] || o.frames[0], ed = PixelEditor({ w: o.size, h: o.size, px: f.px, pal: o.pal, transparent: true, zoom: o.size === 64 ? 4 : 8, name: 'move_frame' });
      const keep = () => { o.pal = ed.pal.slice(); o.changed = true; };
      ed.onDraw(() => { keep(); E.dirty = true; drawStage(); });
      const go = i => { keep(); o.cur = Math.max(0, Math.min(o.frames.length - 1, i)); drawProps(); };
      props.append(
        h('label', { class: 'field' }, T('Shown on'), h('select', { onchange: e => { snap(); o.onTarget = e.target.value === '1'; touched(); } }, h('option', { value: 1, selected: o.onTarget }, T('the target')), h('option', { value: 0, selected: !o.onTarget }, T('the attacker')))),
        num('X', o.x, -240, 240, v => { o.x = v; }), num('Y', o.y, -160, 160, v => { o.y = v; }),
        h('label', { class: 'field' }, T('Turning'), h('select', { onchange: e => { snap(); o.spin = +e.target.value; o.changed = true; touched(); } }, ...[[0, 'None'], [4, 'Slow'], [10, 'Fast'], [-4, 'Slow, the other way'], [-10, 'Fast, the other way']].map(([v, l]) => h('option', { value: v, selected: v === o.spin }, T(l))))),
        num(T('Size at the start') + ' %', o.from, 25, 300, v => { o.from = v; o.changed = true; }), num(T('Size at the end') + ' %', o.to, 25, 300, v => { o.to = v; o.changed = true; }),
        h('div', { class: 'row wrap' }, h('input', { type: 'range', min: 0, max: o.frames.length - 1, value: o.cur, style: { width: '150px' }, onchange: e => go(+e.target.value) }), h('b', {}, Tf('Frame {n} of {t}', { n: o.cur + 1, t: o.frames.length }))),
        num(T('Time of this frame'), f.dur, 1, 63, v => { f.dur = v; o.changed = true; }),
        h('div', { class: 'row wrap' }, h('button', { onclick: () => { snap(); o.frames.splice(o.cur + 1, 0, { px: f.px.slice(), dur: f.dur }); o.changed = true; go(o.cur + 1); E.dirty = true; drawTimeline(); } }, T('Copy this frame')),
          o.frames.length > 1 ? h('button', { class: 'mu-x', onclick: () => { snap(); o.frames.splice(o.cur, 1); o.changed = true; go(o.cur); E.dirty = true; drawTimeline(); } }, T('Delete this frame')) : ''), ed.el);
    }
    const addItem = o => { snap(); o.id = nextId++; o.t = E.t; part(E).items.push(o); E.sel = o.id; touched(); };
    const gifPick = h('input', { type: 'file', accept: 'image/gif,image/png,image/jpeg', hidden: true, onchange: async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return; App.busy(T('Reading the file…'));
      try { const d = await MoveAnim.decode(f, 64, true); addItem({ kind: 'own', size: 64, frames: d.frames, pal: d.pal, onTarget: true, x: 0, y: 0, spin: 0, from: 100, to: 100, cur: 0, changed: true }); } catch (x) { toast(x.message, 'err'); } finally { App.busy(); }
    } });
    const addBg = () => { addItem({ kind: 'bg', bg: 4 }); const o = part(E).items[part(E).items.length - 1]; const q = { kind: 'bgEnd', t: o.t + 60, id2: 0 }; q.id = nextId++; part(E).items.push(q); refresh(); };
    E.soundList = () => { if (!E._sl) E._sl = MoveAnim.soundIds().map(n => [n, MoveAnim.soundLabelFor(n)]); return E._sl; };
    const playBtn = h('button', { onclick: () => { if (timer) { stop(); return; } if (E.t >= totalOf(E) - 2) E.t = 0; playBtn.textContent = '⏸ ' + T('Stop'); timer = setInterval(() => { if (E.t >= totalOf(E)) { stop(); return; } seek(E.t + 1); }, 1000 / 60); } }, '▶ ' + T('Play'));
    const close = () => { stop(); back.remove(); window.removeEventListener('keydown', onKey); if (rer) rer(); };
    const doSave = async () => {
      stop();
      try { save(E); E.dirty = false; MoveAnim.shots = null; await MoveAnim.capture(m); const n = load(m); E.parts = n.parts; E.prefix = n.prefix; E.preTags = n.preTags; E.part = Math.min(E.part, n.parts.length - 1); E.sel = null; E.undo = []; imgs.clear(); toast(T('The animation was saved')); refresh(); }
      catch (x) { toast(x.message, 'err'); }
    };
    const back = h('div', { class: 'cs-back' }, h('div', { class: 'cs-win' },
      h('div', { class: 'cs-top' }, h('b', { dir: 'auto' }, '🎬 ' + name), playBtn, timeLabel,
        ...(E.parts.length > 1 ? E.parts.map((p, i) => h('button', { class: 'tl-turn' + (i === E.part ? ' sel' : ''), onclick: e => { E.part = i; E.sel = null; e.target.parentNode.querySelectorAll('.tl-turn').forEach((b, k) => b.classList.toggle('sel', k === i)); refresh(); } }, p.name)) : []),
        h('span', { class: 'muted' }, '+ ' + T('Add a layer') + ':'),
        h('button', { onclick: () => gifPick.click() }, '🎞 ' + T('GIF or picture')), gifPick, h('button', { onclick: addBg }, '🌄 ' + T('Background')),
        h('button', { onclick: () => addItem({ kind: 'sound', raw: Uint8Array.from([0x19, E.soundList()[0][0] & 255, E.soundList()[0][0] >> 8, 0]), dur: 12 }) }, '🔊 ' + T('Sound')),
        h('button', { onclick: () => addItem({ kind: 'effect', raw: task(...SHAKE), dur: 24 }) }, '💥 ' + T('Shake')), h('button', { onclick: () => addItem({ kind: 'effect', raw: task(...FLASH), dur: 24 }) }, '⚡ ' + T('Flash')),
        h('span', { style: { flex: 1 } }),
        h('button', { title: 'Ctrl+Z', onclick: () => undo() }, '↶'),
        h('button', { title: T('Zoom out'), onclick: () => { E.zoom = Math.max(0.4, E.zoom / 1.25); drawTimeline(); } }, '−'), h('button', { title: T('Zoom in'), onclick: () => { E.zoom = Math.min(4, E.zoom * 1.25); drawTimeline(); } }, '+'),
        MoveAnim.scriptOf(m) !== MoveAnim.origScript(m) ? h('button', { onclick: async () => { if (!(await ask(T('Go back to the original animation of this move?')))) return; R().wptr(MoveAnim.table() + m * 4, MoveAnim.origScript(m)); R().dirty = true; MoveAnim.shots = null; MoveAnim.touched(); close(); open(m, rer); } }, '↶ ' + T('Back to the original animation')) : '',
        h('button', { class: 'primary', onclick: doSave }, '💾 ' + T('Save and show in a real battle')), h('button', { onclick: close }, '✕ ' + T('Close'))),
      h('div', { class: 'cs-main' }, h('div', { class: 'cs-mapbox' }, cv), props),
      h('div', { class: 'cs-tlbox' }, tlScroll, hint)));
    function undo() { const u = E.undo.pop(); if (!u) return; u.forEach((items, i) => { E.parts[i].items = items; }); E.dirty = true; refresh(); }
    const onKey = e => { if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); undo(); } };
    window.addEventListener('keydown', onKey);
    function refresh() { drawTimeline(); drawProps(); drawStage(); seek(E.t); }
    document.body.append(back); refresh();
    return E;
  }
  return { open, load, build };
})();
