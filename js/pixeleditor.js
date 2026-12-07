// The pixel editor used for every picture in the editor (Pokémon, icons, trainers, items, overworld sprites, animations).
// Tools: pen (no gaps, sizes 1-3, clean lines), eraser, fill, pick, replace a colour everywhere, line, rectangle, ellipse,
// select (move, copy / cut / paste between pictures, delete, flip, rotate, nudge with the arrows). Undo and redo cover the
// colours too. "Fewer tools" shows only the basic ones (the choice is remembered). Colour 0 of a sprite is see-through and
// is shown as a checkerboard. ed.px is always the whole picture: a selection being moved is already drawn into it.
'use strict';

const PE_CLIP = { data: null };        // copy / paste between editors (the editor is rebuilt when switching front / back)
let PE_ACTIVE = null;                  // the editor the keyboard shortcuts go to (the last one the mouse was over)

function PixelEditor(opts) {
  const { w, h: H } = opts, CLEAR = !!opts.transparent;
  let px = opts.px, pal = opts.pal.slice(), color = 1, tool = 'pen', size = 1, clean = true, filled = false;
  let zoom = opts.zoom || Math.max(2, Math.min(12, Math.floor(560 / Math.max(w, H)))), grid = w <= 128;
  let advanced = (() => { try { return localStorage.getItem('ember-pe-advanced') !== '0'; } catch (e) { return true; } })();
  let ghost = null;                    // another picture shown faintly over this one (onion skin), or null
  const undo = [], redo = [], onCommit = [], onLive = [];
  let op = null;                       // the drag in progress
  let sel = null;                      // {x, y, w, h}
  let float = null, base = null;       // a lifted selection {x, y, w, h, px} and the picture under it

  // ---------- drawing on screen ----------
  const canvas = h('canvas', { class: 'pixel editor-canvas' + (CLEAR ? ' pe-clear' : ''), width: w, height: H });
  const over = h('canvas', { class: 'gridlayer' });
  const wrap = h('div', { class: 'pe-canvas' }, canvas, over);
  const swatches = h('div', { class: 'swatches' });
  const info = h('span', { class: 'muted pe-info' });
  function draw() {
    canvas.getContext('2d').putImageData(Gfx.toImageData(px, w, H, pal, CLEAR), 0, 0);
    if (ghost) { const t = h('canvas', { width: w, height: H }); t.getContext('2d').putImageData(Gfx.toImageData(ghost, w, H, pal, true), 0, 0); const c2 = canvas.getContext('2d'); c2.globalAlpha = 0.35; c2.drawImage(t, 0, 0); c2.globalAlpha = 1; }
    canvas.style.width = w * zoom + 'px'; canvas.style.height = H * zoom + 'px';
    canvas.style.backgroundSize = Math.max(8, zoom * 2) + 'px ' + Math.max(8, zoom * 2) + 'px';
    drawOver();
  }
  function drawOver() {
    over.width = w * zoom; over.height = H * zoom;
    const g = over.getContext('2d'); g.clearRect(0, 0, over.width, over.height);
    if (grid && zoom >= 4) {
      g.strokeStyle = 'rgba(0,0,0,.12)';
      for (let x = 0; x <= w; x++) { g.beginPath(); g.moveTo(x * zoom + .5, 0); g.lineTo(x * zoom + .5, H * zoom); g.stroke(); }
      for (let y = 0; y <= H; y++) { g.beginPath(); g.moveTo(0, y * zoom + .5); g.lineTo(w * zoom, y * zoom + .5); g.stroke(); }
      g.strokeStyle = 'rgba(0,0,160,.35)';
      for (let x = 0; x <= w; x += 8) { g.beginPath(); g.moveTo(x * zoom + .5, 0); g.lineTo(x * zoom + .5, H * zoom); g.stroke(); }
      for (let y = 0; y <= H; y += 8) { g.beginPath(); g.moveTo(0, y * zoom + .5); g.lineTo(w * zoom, y * zoom + .5); g.stroke(); }
    }
    if (sel) {                                         // marching-ants style frame: white and black dashes
      const r = [sel.x * zoom + .5, sel.y * zoom + .5, sel.w * zoom - 1, sel.h * zoom - 1];
      g.lineWidth = 1; g.setLineDash([4, 4]); g.strokeStyle = '#fff'; g.strokeRect(...r);
      g.lineDashOffset = 4; g.strokeStyle = '#000'; g.strokeRect(...r); g.setLineDash([]); g.lineDashOffset = 0;
    }
  }
  let liveQueued = false;
  function changed() {                 // the picture or the colours changed: redraw now, tell live previews soon
    draw();
    if (onLive.length && !liveQueued) { liveQueued = true; requestAnimationFrame(() => { liveQueued = false; onLive.forEach(f => f(api)); }); }
  }
  const commit = () => onCommit.forEach(f => f(api));   // a finished change (a stroke, a flip, undo, a paste...)

  // ---------- undo / redo (pixels and colours) ----------
  const snap = () => ({ px: px.slice(), pal: pal.slice() });
  const same = (s) => s.pal.every((c, i) => c === pal[i]) && s.px.every((v, i) => v === px[i]);
  function pushUndo(s) { undo.push(s || snap()); if (undo.length > 100) undo.shift(); redo.length = 0; }
  function restore(s) {
    const palChanged = s.pal.some((c, i) => c !== pal[i]);
    px.set(s.px); pal = s.pal.slice(); float = base = sel = null;
    if (palChanged) { drawSw(); opts.onPal && opts.onPal(pal); }
    changed(); commit();
  }
  function doUndo() { if (op) return; if (BENCH) { drop(); return History.back(); } if (float) { float = base = null; } if (!undo.length) { sel = null; drawOver(); return; } redo.push(snap()); restore(undo.pop()); }
  function doRedo() { if (op) return; if (BENCH) { drop(); return History.forward(); } if (!redo.length) return; float = base = null; undo.push(snap()); restore(redo.pop()); }

  // ---------- colours ----------
  function drawSw() {
    swatches.innerHTML = '';
    pal.forEach((c, i) => {
      const see = CLEAR && i === 0;
      const s = h('div', { class: 'sw' + (i === color ? ' sel' : '') + (see ? ' sw-clear' : ''), style: see ? {} : { background: Gfx.hex(c) },
        title: see ? T('Transparent: paint with it to erase (the background of the picture)') : i + ': ' + Gfx.hex(c) + ' (' + T('double-click to change') + ')' }, i.toString(16).toUpperCase());
      s.onclick = () => { color = i; drawSw(); };
      if (!see) s.ondblclick = () => {
        const inp = h('input', { type: 'color', value: Gfx.hex(c) });
        let pushed = false;
        inp.oninput = () => { if (!pushed) { pushUndo(); pushed = true; } pal[i] = Gfx.fromHex(inp.value); changed(); drawSw(); opts.onPal && opts.onPal(pal); };
        inp.onchange = () => commit();
        inp.click();
      };
      swatches.append(s);
    });
  }

  // ---------- pixels ----------
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < H;
  function linePts(x0, y0, x1, y1) {  // Bresenham
    const out = [], dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) { out.push([x0, y0]); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } }
    return out;
  }
  function ellipsePts(x0, y0, x1, y1) {   // the ellipse inside a box (Zingl's algorithm)
    const out = [], set = (x, y) => out.push([x, y]);
    let a = Math.abs(x1 - x0), b = Math.abs(y1 - y0), b1 = b & 1;
    let dx = 4 * (1 - a) * b * b, dy = 4 * (b1 + 1) * a * a, err = dx + dy + b1 * a * a, e2;
    if (x0 > x1) { x0 = x1; x1 += a; } if (y0 > y1) y0 = y1;
    y0 += (b + 1) >> 1; y1 = y0 - b1; a *= 8 * a; b1 = 8 * b * b;
    do {
      set(x1, y0); set(x0, y0); set(x0, y1); set(x1, y1);
      e2 = 2 * err;
      if (e2 <= dy) { y0++; y1--; err += dy += a; }
      if (e2 >= dx || 2 * err > dy) { x0++; x1--; err += dx += b1; }
    } while (x0 <= x1);
    while (y0 - y1 <= b) { set(x0 - 1, y0); set(x1 + 1, y0++); set(x0 - 1, y1); set(x1 + 1, y1--); }
    return out;
  }
  function rectPts(x0, y0, x1, y1) {
    const out = [], [a, b] = [Math.min(x0, x1), Math.max(x0, x1)], [c, d] = [Math.min(y0, y1), Math.max(y0, y1)];
    for (let x = a; x <= b; x++) { out.push([x, c]); out.push([x, d]); }
    for (let y = c + 1; y < d; y++) { out.push([a, y]); out.push([b, y]); }
    return out;
  }
  function fillRows(pts) {             // a filled shape from its outline (rectangles and ellipses are convex)
    const rows = new Map();
    for (const [x, y] of pts) { const r = rows.get(y); if (!r) rows.set(y, [x, x]); else { r[0] = Math.min(r[0], x); r[1] = Math.max(r[1], x); } }
    const out = []; for (const [y, [a, b]] of rows) for (let x = a; x <= b; x++) out.push([x, y]);
    return out;
  }
  function floodFill(x, y, v) {
    const target = px[y * w + x]; if (target === v) return;
    const st = [[x, y]];
    while (st.length) {
      const [a, b] = st.pop();
      if (!inside(a, b) || px[b * w + a] !== target) continue;
      px[b * w + a] = v; st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]);
    }
  }
  const BRUSH = { 1: [0], 2: [0, 1], 3: [-1, 0, 1] };
  function dab(x, y, v, orig) {
    for (const oy of BRUSH[size]) for (const ox of BRUSH[size]) {
      const a = x + ox, b = y + oy; if (!inside(a, b)) continue;
      const i = b * w + a; if (orig && !orig.has(i)) orig.set(i, px[i]); px[i] = v;
    }
  }
  // the shape being dragged, with Shift = straight line (0 / 45 / 90 degrees) or square / circle
  function shapePts(o, shift) {
    let { x0, y0, x1, y1 } = o;
    if (shift) {
      const dx = x1 - x0, dy = y1 - y0, ax = Math.abs(dx), ay = Math.abs(dy);
      if (tool === 'line') { if (ax > 2 * ay) y1 = y0; else if (ay > 2 * ax) x1 = x0; else { const m = Math.max(ax, ay); x1 = x0 + Math.sign(dx) * m; y1 = y0 + Math.sign(dy) * m; } }
      else { const m = Math.max(ax, ay); x1 = x0 + (Math.sign(dx) || 1) * m; y1 = y0 + (Math.sign(dy) || 1) * m; }
    }
    let pts = tool === 'line' ? linePts(x0, y0, x1, y1) : tool === 'rect' ? rectPts(x0, y0, x1, y1) : ellipsePts(x0, y0, x1, y1);
    if (filled && tool !== 'line') pts = fillRows(pts);
    return pts;
  }

  // ---------- selection ----------
  const inSel = (x, y) => sel && x >= sel.x && y >= sel.y && x < sel.x + sel.w && y < sel.y + sel.h;
  function cut(r) {                    // the pixels of a rectangle (clipped to the picture)
    const o = new Uint8Array(r.w * r.h);
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (inside(r.x + x, r.y + y)) o[y * r.w + x] = px[(r.y + y) * w + r.x + x];
    return o;
  }
  function lift() {                    // the selection starts to float: it can move without wiping what it passes over
    if (!sel || float) return;
    pushUndo();
    float = { x: sel.x, y: sel.y, w: sel.w, h: sel.h, px: cut(sel) };
    base = px.slice();
    for (let y = 0; y < sel.h; y++) for (let x = 0; x < sel.w; x++) if (inside(sel.x + x, sel.y + y)) base[(sel.y + y) * w + sel.x + x] = 0;
  }
  function compose() {                 // picture = what was under it + the floating part (its see-through pixels show through)
    px.set(base);
    for (let y = 0; y < float.h; y++) for (let x = 0; x < float.w; x++) {
      const v = float.px[y * float.w + x], a = float.x + x, b = float.y + y;
      if ((v || !CLEAR) && inside(a, b)) px[b * w + a] = v;
    }
    sel = { x: float.x, y: float.y, w: float.w, h: float.h };
    changed();
  }
  function drop() { if (float) { float = base = null; commit(); } }      // put the floating part down
  function deselect() { drop(); sel = null; drawOver(); }
  function copySel(andDelete) {
    const r = sel || { x: 0, y: 0, w, h: H };
    PE_CLIP.data = { x: r.x, y: r.y, w: r.w, h: r.h, px: float ? float.px.slice() : cut(r), pal: pal.slice() };
    if (andDelete) delSel(); else toast(T('Copied'));
  }
  function delSel() {
    if (!sel) return;
    if (float) { px.set(base); float = base = null; }
    else { pushUndo(); for (let y = 0; y < sel.h; y++) for (let x = 0; x < sel.w; x++) if (inside(sel.x + x, sel.y + y)) px[(sel.y + y) * w + sel.x + x] = 0; }
    changed(); commit();
  }
  function paste() {
    const c = PE_CLIP.data; if (!c) { toast(T('Nothing to paste: copy a part first (select it and press Ctrl+C)'), 'err'); return; }
    drop();
    // the same colours (front and back share theirs) keep their numbers; other pictures are matched to the nearest colour
    const sameCols = c.pal.length === pal.length && c.pal.every((v, i) => v === pal[i]);
    let data = c.px.slice();
    if (!sameCols) {
      const a = c.pal.map(Gfx.toRGB), b = pal.map(Gfx.toRGB), first = CLEAR ? 1 : 0;
      data = data.map(v => { if (CLEAR && !v) return 0; let best = first, bd = 1e9; for (let k = first; k < b.length; k++) { const d = (a[v][0] - b[k][0]) ** 2 + (a[v][1] - b[k][1]) ** 2 + (a[v][2] - b[k][2]) ** 2; if (d < bd) { bd = d; best = k; } } return best; });
    }
    pushUndo(); base = px.slice();
    float = { x: Math.max(0, Math.min(c.x, w - 1)), y: Math.max(0, Math.min(c.y, H - 1)), w: c.w, h: c.h, px: data };
    setTool('select', true); compose();
  }
  // flip / rotate / nudge: the selection if there is one, else the whole picture
  function transform(kind) {
    const fl = (src, sw, sh) => {
      const o = new Uint8Array(src.length);
      for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
        const v = src[y * sw + x];
        if (kind === 'h') o[y * sw + (sw - 1 - x)] = v;
        else if (kind === 'v') o[(sh - 1 - y) * sw + x] = v;
        else o[x * sh + (sh - 1 - y)] = v;                 // 90° clockwise: the new width is the old height
      }
      return o;
    };
    if (sel) {
      lift();
      const cx = float.x + float.w / 2, cy = float.y + float.h / 2;
      float.px = fl(float.px, float.w, float.h);
      if (kind === 'r') { [float.w, float.h] = [float.h, float.w]; float.x = Math.round(cx - float.w / 2); float.y = Math.round(cy - float.h / 2); }
      compose(); return;
    }
    if (kind === 'r' && w !== H) { toast(T('Only a square picture can turn; select a square part to turn it'), 'err'); return; }
    pushUndo(); px.set(fl(px, w, H)); changed(); commit();
  }
  function nudge(dx, dy) {
    if (sel) { lift(); float.x += dx; float.y += dy; compose(); return; }
    pushUndo();
    const src = px.slice(); px.fill(0);
    for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) if (inside(x + dx, y + dy)) px[(y + dy) * w + x + dx] = src[y * w + x];
    changed(); commit();
  }
  // the colour touching the edge of the picture (its background) becomes see-through, flooding inwards from the edge
  function removeBackground() {
    const n = new Map(), edge = [];
    for (let x = 0; x < w; x++) edge.push([x, 0], [x, H - 1]);
    for (let y = 1; y < H - 1; y++) edge.push([0, y], [w - 1, y]);
    for (const [x, y] of edge) { const v = px[y * w + x]; if (v) n.set(v, (n.get(v) || 0) + 1); }
    if (!n.size) { toast(T('The background is already transparent')); return; }
    const bg = [...n.entries()].sort((a, b) => b[1] - a[1])[0][0];
    drop(); pushUndo();
    for (const [x, y] of edge) if (px[y * w + x] === bg) floodFill(x, y, 0);
    changed(); commit();
    toast(Tf('Colour {n} around the picture is now transparent (Ctrl+Z to undo)', { n: bg.toString(16).toUpperCase() }));
  }

  // ---------- the mouse / pen / touch ----------
  const at = e => { const r = canvas.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / zoom), Math.floor((e.clientY - r.top) / zoom)]; };
  function down(e) {
    if (e.button !== 0 && e.button !== 2) return;
    const [x, y] = at(e); if (!inside(x, y)) return;
    e.preventDefault(); try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* a synthetic event */ } PE_ACTIVE = api;
    if (e.button === 2 || tool === 'pick') { color = px[y * w + x]; drawSw(); op = { kind: 'pick' }; return; }
    if (tool !== 'select') drop();
    if (tool === 'pen' || tool === 'eraser') {
      op = { kind: 'stroke', before: snap(), last: [x, y], pts: [[x, y]], orig: new Map(), v: tool === 'eraser' ? 0 : color };
      dab(x, y, op.v, op.orig); changed();
    } else if (tool === 'fill' || tool === 'replace') {
      const before = snap(), t = px[y * w + x];
      if (tool === 'fill') floodFill(x, y, color); else for (let i = 0; i < px.length; i++) if (px[i] === t) px[i] = color;
      if (!same(before)) { pushUndo(before); changed(); commit(); }
    } else if (tool === 'line' || tool === 'rect' || tool === 'ellipse') {
      op = { kind: 'shape', before: snap(), x0: x, y0: y, x1: x, y1: y };
      move(e);
    } else if (tool === 'select') {
      if (inSel(x, y)) op = { kind: 'move', sx: x, sy: y, fx: 0, fy: 0, lifted: false };
      else { drop(); op = { kind: 'select', x0: x, y0: y, moved: false }; sel = { x, y, w: 1, h: 1 }; drawOver(); }
    }
  }
  function move(e) {
    let [x, y] = at(e);
    if (inside(x, y)) info.textContent = `x ${x}, y ${y}, ${T('colour')} ${px[y * w + x].toString(16).toUpperCase()}`;
    if (!op) return;
    if (op.kind === 'stroke') {
      x = Math.max(-1, Math.min(w, x)); y = Math.max(-1, Math.min(H, y));
      if (x === op.last[0] && y === op.last[1]) return;
      for (const [a, b] of linePts(op.last[0], op.last[1], x, y).slice(1)) {
        dab(a, b, op.v, op.orig); op.pts.push([a, b]);
        // clean lines: an L-shaped corner pixel between two diagonal steps goes back to what it was
        const n = op.pts.length;
        if (clean && size === 1 && n >= 3) {
          const [p, q, r] = [op.pts[n - 3], op.pts[n - 2], op.pts[n - 1]];
          if (Math.abs(p[0] - r[0]) === 1 && Math.abs(p[1] - r[1]) === 1 && (q[0] === p[0] || q[1] === p[1]) && (q[0] === r[0] || q[1] === r[1])) {
            const i = q[1] * w + q[0]; if (inside(q[0], q[1]) && op.orig.has(i)) px[i] = op.orig.get(i);
            op.pts.splice(n - 2, 1);
          }
        }
      }
      op.last = [x, y]; changed();
    } else if (op.kind === 'shape') {
      op.x1 = x; op.y1 = y; px.set(op.before.px);
      const v = color; for (const [a, b] of shapePts(op, e.shiftKey)) if (inside(a, b)) px[b * w + a] = v;
      changed();
    } else if (op.kind === 'select') {
      x = Math.max(0, Math.min(w - 1, x)); y = Math.max(0, Math.min(H - 1, y));
      if (x !== op.x0 || y !== op.y0) op.moved = true;
      sel = { x: Math.min(op.x0, x), y: Math.min(op.y0, y), w: Math.abs(x - op.x0) + 1, h: Math.abs(y - op.y0) + 1 }; drawOver();
    } else if (op.kind === 'move') {
      if (!op.lifted) { if (x === op.sx && y === op.sy) return; lift(); op.lifted = true; op.fx = float.x; op.fy = float.y; }   // a click alone moves nothing
      float.x = op.fx + x - op.sx; float.y = op.fy + y - op.sy; compose();
    }
  }
  function up() {
    const o = op; op = null; if (!o) return;
    if (o.kind === 'stroke' || o.kind === 'shape') { if (!same(o.before)) { pushUndo(o.before); commit(); } }
    else if (o.kind === 'select' && !o.moved) { sel = null; drawOver(); }
  }
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('lostpointercapture', up);
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); setZoom(zoom + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });

  // ---------- keyboard ----------
  const TOOL_KEYS = { KeyB: 'pen', KeyE: 'eraser', KeyG: 'fill', KeyI: 'pick', KeyL: 'line', KeyU: 'rect', KeyO: 'ellipse', KeyM: 'select', KeyR: 'replace' };
  let keysOn = false;
  function onKey(e) {
    if (!el.isConnected) { document.removeEventListener('keydown', onKey); keysOn = false; if (PE_ACTIVE === api) PE_ACTIVE = null; return; }
    if (PE_ACTIVE !== api || e.defaultPrevented || !(BENCH || hover || el.contains(document.activeElement))) return;   // only while the mouse is over it (or it has the focus); a workbench has only this editor
    const t = e.target, tag = t && t.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable) || (tag === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'file'].includes(t.type))) return;
    if (document.querySelector('.modal-back')) return;
    const k = e.code, ctrl = e.ctrlKey || e.metaKey;
    let done = true;
    if (ctrl && k === 'KeyZ') e.shiftKey ? doRedo() : doUndo();
    else if (ctrl && k === 'KeyY') doRedo();
    else if (ctrl && k === 'KeyC') copySel(false);
    else if (ctrl && k === 'KeyX') { if (sel) copySel(true); }
    else if (ctrl && k === 'KeyV') paste();
    else if (ctrl && k === 'KeyA') { drop(); sel = { x: 0, y: 0, w, h: H }; setTool('select', true); drawOver(); }
    else if (ctrl) done = false;
    else if ((k === 'Delete' || k === 'Backspace') && sel) delSel();
    else if (k === 'Escape' && sel) deselect();
    else if (k === 'Enter' && float) drop();
    else if (k.startsWith('Arrow') && (sel || (advanced && hover))) { const s = e.shiftKey ? 8 : 1; nudge(k === 'ArrowLeft' ? -s : k === 'ArrowRight' ? s : 0, k === 'ArrowUp' ? -s : k === 'ArrowDown' ? s : 0); }
    else if (TOOL_KEYS[k] && (advanced || BASIC.includes(TOOL_KEYS[k]))) setTool(TOOL_KEYS[k]);
    else if (k === 'BracketLeft' && advanced) setSize(size - 1);
    else if (k === 'BracketRight' && advanced) setSize(size + 1);
    else done = false;
    if (done) e.preventDefault();
  }
  const activate = () => { PE_ACTIVE = api; if (!keysOn) { document.addEventListener('keydown', onKey); keysOn = true; } };

  // ---------- the tool bar ----------
  const BASIC = ['pen', 'eraser', 'fill', 'pick'];
  const TOOLS = [['pen', '✏', 'Pen', 'B'], ['eraser', '🧽', 'Eraser', 'E'], ['fill', '🪣', 'Fill', 'G'], ['pick', '💧', 'Pick a colour', 'I'],
    ['line', '╱', 'Line', 'L'], ['rect', '▭', 'Rectangle', 'U'], ['ellipse', '◯', 'Ellipse', 'O'], ['select', '⬚', 'Select', 'M'], ['replace', '🔁', 'Replace a colour everywhere', 'R']];
  const TIPS = {
    pen: 'Draw. Right-click picks a colour.', eraser: 'Paints transparent (colour 0).', fill: 'Fills the area of one colour that you click.', pick: 'Click the picture to take its colour.',
    line: 'Drag a line. Shift = straight or 45°.', rect: 'Drag a rectangle. Shift = square.', ellipse: 'Drag an ellipse. Shift = circle.',
    select: 'Drag to select. Drag the selection to move it. Ctrl+C / Ctrl+X / Ctrl+V copy, cut and paste (also between front and back), Delete clears it, the arrows move it, Esc ends.',
    replace: 'Click a colour in the picture: every pixel of that colour becomes the chosen colour.',
  };
  const bar = h('div', { class: 'pe-bar' }), tip = h('div', { class: 'muted pe-tip' });
  // layout 'bench' (js/workbench.js): the tools become a labelled tray, the options a card; the page places the parts
  const BENCH = opts.layout === 'bench', optsEl = h('div', { class: 'pe-opts-card' });
  const SVG = {
    pen: '<path d="M3 13l.8-3.2L10.5 3a1.4 1.4 0 0 1 2 2L5.8 11.7z"/><path d="M9.5 4l2.5 2.5"/>',
    eraser: '<path d="M6.5 13.5h7"/><path d="M2.8 9.6 8.6 3.8a1.4 1.4 0 0 1 2 0l2.6 2.6a1.4 1.4 0 0 1 0 2l-5 5H5.4L2.8 10.8a.9.9 0 0 1 0-1.2z"/>',
    fill: '<path d="M3 8.5 7.5 4l4.5 4.5-4.5 4.5z"/><path d="M5.5 2l2 2"/><path d="M13.3 11.5c0 .9-.6 1.5-1.3 1.5s-1.3-.6-1.3-1.5.8-1.8 1.3-2.5c.5.7 1.3 1.6 1.3 2.5z"/>',
    pick: '<path d="M9.5 3.5l3 3"/><path d="M11 2.5a1.4 1.4 0 0 1 2 2l-1 1-2-2z"/><path d="M10 5.5 4 11.5l-1 2.5 2.5-1 6-6"/>',
    line: '<path d="M3.5 12.5l9-9"/>', rect: '<rect x="3" y="4" width="10" height="8" rx="1"/>', ellipse: '<ellipse cx="8" cy="8" rx="5.5" ry="4.2"/>',
    select: '<path d="M3 5V3h2M11 3h2v2M13 11v2h-2M5 13H3v-2M7.5 3h1M7.5 13h1M3 7.5v1M13 7.5v1"/>',
    replace: '<path d="M3 6.5A5 5 0 0 1 12 5l1 1"/><path d="M13 3v3h-3"/><path d="M13 9.5A5 5 0 0 1 4 11l-1-1"/><path d="M3 13v-3h3"/>',
    flip: '<path d="M8 2.5v11"/><path d="M5.5 5 2.5 8l3 3z"/><path d="M10.5 5l3 3-3 3z"/>', flipv: '<path d="M2.5 8h11"/><path d="M5 5.5 8 2.5l3 3z"/><path d="M5 10.5l3 3 3-3z"/>',
    turn: '<path d="M12.5 8A4.5 4.5 0 1 1 8 3.5h2"/><path d="M8.5 1.5l2 2-2 2"/>',
    undo: '<path d="M5.5 3.5 2.5 6.5l3 3"/><path d="M2.5 6.5h7a4 4 0 0 1 0 8H7"/>', redo: '<path d="m10.5 3.5 3 3-3 3"/><path d="M13.5 6.5h-7a4 4 0 0 0 0 8H9"/>',
  };
  const svgI = k => { const t = document.createElement('template'); t.innerHTML = '<svg class="i" viewBox="0 0 16 16">' + (SVG[k] || '') + '</svg>'; return t.content.firstChild; };
  const setZoom = z => { zoom = Math.max(1, Math.min(24, z)); zoomIn.value = zoom; draw(); };
  const setSize = s => { size = Math.max(1, Math.min(3, s)); buildBar(); };
  function setTool(t, keepSel) {
    if (t !== 'select' && !keepSel) deselect();
    tool = t; buildBar();
  }
  const zoomIn = h('input', { type: 'range', min: 1, max: 24, value: zoom, oninput: e => { zoom = +e.target.value; draw(); } });
  function buildBar() {
    const tb = (t, icon, name, key) => h('button', { class: 'pe-tool' + (tool === t ? ' sel' : ''), 'data-tool': t, title: T(name) + ' (' + key + ')', onclick: () => setTool(t) }, icon + ' ' + T(name));
    const shown = TOOLS.filter(([t]) => advanced || BASIC.includes(t));
    if (!shown.some(([t]) => t === tool)) tool = 'pen';
    if (BENCH) { benchBar(shown); return; }
    bar.replaceChildren(
      h('div', { class: 'row wrap pe-tools' }, ...shown.map(a => tb(...a)),
        h('span', { class: 'pe-sep' }),
        h('button', { title: T('Undo') + ' (Ctrl+Z)', onclick: doUndo }, '↶ ' + T('Undo')),
        h('button', { title: T('Redo') + ' (Ctrl+Y)', onclick: doRedo }, '↷ ' + T('Redo'))),
      h('div', { class: 'row wrap pe-opts' },
        advanced && ['pen', 'eraser'].includes(tool) ? h('label', {}, T('Size') + ' ', ...[1, 2, 3].map(s => h('button', { class: 'pe-size' + (size === s ? ' sel' : ''), onclick: () => setSize(s) }, String(s)))) : '',
        advanced && tool === 'pen' && size === 1 ? h('label', { title: T('Removes the extra corner pixel when drawing a diagonal line by hand') }, h('input', { type: 'checkbox', checked: clean, onchange: e => { clean = e.target.checked; } }), ' ' + T('Clean lines')) : '',
        advanced && (tool === 'rect' || tool === 'ellipse') ? h('label', {}, h('input', { type: 'checkbox', checked: filled, onchange: e => { filled = e.target.checked; } }), ' ' + T('Filled')) : '',
        advanced ? h('span', { class: 'row', style: { gap: '4px' } },
          h('button', { title: T('Flip left-right (the selection, or the whole picture)'), onclick: () => transform('h') }, '⇋ ' + T('Flip')),
          h('button', { title: T('Flip upside down'), onclick: () => transform('v') }, '⇵'),
          h('button', { title: T('Turn 90° (the selection, or a square picture)'), onclick: () => transform('r') }, '⟳ 90°')) : '',
        CLEAR ? h('button', { title: T('The colour around the picture becomes transparent'), onclick: removeBackground }, '🧹 ' + T('Remove background')) : '',
        h('label', {}, T('Zoom') + ' ', zoomIn),
        h('label', {}, h('input', { type: 'checkbox', checked: grid, onchange: e => { grid = e.target.checked; drawOver(); } }), ' ' + T('Grid')),
        h('button', { onclick: () => importPNG(null, !!opts.newColours) }, '📥 ' + T('Import picture')),
        h('button', { onclick: exportPNG }, '📤 ' + T('Export PNG')),
        h('button', { class: 'pe-more', onclick: () => { advanced = !advanced; try { localStorage.setItem('ember-pe-advanced', advanced ? '1' : '0'); } catch (e) { /* private mode */ } buildBar(); } },
          advanced ? '🧰 ' + T('Fewer tools') : '🧰 ' + T('More tools')),
        info));
    tip.textContent = T(TIPS[tool] || '') + (advanced ? '  ' + T('Keys: B pen, E eraser, G fill, I pick, L line, U rectangle, O ellipse, M select, R replace, [ ] size, Ctrl+Z / Ctrl+Y undo / redo, Ctrl+wheel zoom.') : '');
  }

  // the tray: tools with their names, the whole-picture actions, undo / redo; the options and files go to a card
  function benchBar(shown) {
    const tb = (t, name, key, fn) => h('button', { class: tool === t ? 'on' : '', 'data-tool': t, title: T(name) + (key ? ' (' + key + ')' : ''), onclick: fn || (() => setTool(t)) }, svgI(t), h('span', {}, T(name)));
    bar.replaceChildren(...shown.map(([t, , name, key]) => tb(t, name, key)),
      h('div', { class: 'tsep' }), h('div', { class: 'cap' }, T('Whole picture')),
      tb('flip', 'Flip', '', () => transform('h')), advanced ? tb('flipv', 'Flip upside down', '', () => transform('v')) : '',
      advanced ? tb('turn', 'Turn 90°', '', () => transform('r')) : '',
      h('div', { class: 'tsep' }), tb('undo', 'Undo', 'Ctrl+Z', doUndo), tb('redo', 'Redo', 'Ctrl+Y', doRedo));
    optsEl.replaceChildren(
      advanced && ['pen', 'eraser'].includes(tool) ? h('div', { class: 'pe-orow' }, h('span', {}, T('Size')), h('span', { class: 'row', style: { gap: '4px' } }, ...[1, 2, 3].map(s => h('button', { class: 'pe-size' + (size === s ? ' sel' : ''), onclick: () => setSize(s) }, String(s))))) : '',
      advanced && tool === 'pen' && size === 1 ? h('label', { class: 'pe-orow', title: T('Removes the extra corner pixel when drawing a diagonal line by hand') }, h('span', {}, T('Clean lines')), h('input', { type: 'checkbox', checked: clean, onchange: e => { clean = e.target.checked; } })) : '',
      advanced && (tool === 'rect' || tool === 'ellipse') ? h('label', { class: 'pe-orow' }, h('span', {}, T('Filled')), h('input', { type: 'checkbox', checked: filled, onchange: e => { filled = e.target.checked; } })) : '',
      h('div', { class: 'pe-orow' }, h('span', {}, T('Zoom')), zoomIn),
      h('label', { class: 'pe-orow' }, h('span', {}, T('Grid')), h('input', { type: 'checkbox', checked: grid, onchange: e => { grid = e.target.checked; drawOver(); } })),
      h('div', { class: 'pe-orow' }, CLEAR ? h('button', { class: 'fr-btn', title: T('The colour around the picture becomes transparent'), onclick: removeBackground }, T('Remove background')) : h('span'),
        h('button', { class: 'fr-btn', onclick: () => { advanced = !advanced; try { localStorage.setItem('ember-pe-advanced', advanced ? '1' : '0'); } catch (e) { /* private mode */ } buildBar(); } }, advanced ? T('Fewer tools') : T('More tools'))));
    tip.textContent = T(TIPS[tool] || '');
  }
  const scroll = h('div', { class: 'pe-scroll' }, wrap);
  const el = BENCH ? h('div', { class: 'pixeleditor pe-bench', tabindex: 0 }, scroll, info) : h('div', { class: 'pixeleditor', tabindex: 0 }, bar, swatches, scroll, tip);
  let hover = false;
  el.addEventListener('pointerenter', () => { hover = true; activate(); });
  el.addEventListener('pointerleave', () => { hover = false; });
  el.addEventListener('focusin', activate);

  // ---------- files ----------
  function exportPNG() {
    const c = h('canvas', { width: w, height: H }); c.getContext('2d').putImageData(Gfx.toImageData(px, w, H, pal, CLEAR), 0, 0);
    c.toBlob(b => download(b, (opts.name || 'graphic') + '.png', 'image/png'));
  }
  // a picture file -> this picture, through the import window (size, place, background, colours); takePalette = may take the file's own colours
  async function importPNG(file, takePalette = false) {
    if (!file) { file = await ImgTools.pick(); if (!file) return; }
    const res = await PixelImport.open(file, { w, h: H, pal, transparent: CLEAR, allowNew: takePalette, ground: opts.ground != null ? opts.ground : CLEAR && w === 64 });
    if (!res) return;
    drop(); sel = null; pushUndo();
    px.set(res.px);
    if (res.pal) { pal = res.pal.slice(); opts.onPal && opts.onPal(pal); }
    drawSw(); changed(); commit();
  }

  const api = {
    el, get px() { return px; }, get pal() { return pal; },
    parts: { bar, swatches, tip, opts: optsEl, info }, exportPNG,
    setPal(p) { pal = p.slice(); changed(); drawSw(); }, importPNG, redraw: () => changed(),
    setPx(p) { px = p; float = base = sel = null; undo.length = redo.length = 0; changed(); }, setGhost(g) { ghost = g; draw(); },
    onDraw(fn) { onCommit.push(fn); },                 // after each finished change
    onChange(fn) { onLive.push(fn); },                 // while drawing too (for live previews)
    // for tests and scripts
    get tool() { return tool; }, setTool, set color(c) { color = c; drawSw(); }, get color() { return color; },
    get size() { return size; }, setSize, get zoom() { return zoom; },
    get selection() { return sel && { ...sel }; }, select(r) { drop(); sel = r ? { ...r } : null; if (r) setTool('select', true); drawOver(); },
    undo: doUndo, redo: doRedo, flip: d => transform(d === 'v' ? 'v' : 'h'), rotate: () => transform('r'), nudge, copy: () => copySel(false), cut: () => copySel(true), paste, del: delSel, drop, removeBackground,
    stroke(points, t = 'pen') { setTool(t); const before = snap(), orig = new Map(); let last = null;
      for (const [x, y] of points) { for (const [a, b] of last ? linePts(last[0], last[1], x, y).slice(1) : [[x, y]]) dab(a, b, t === 'eraser' ? 0 : color, orig); last = [x, y]; }
      if (!same(before)) { pushUndo(before); changed(); commit(); } },
    shape(t, x0, y0, x1, y1, fill = false) { setTool(t); const before = snap(), f0 = filled; filled = fill; for (const [a, b] of shapePts({ x0, y0, x1, y1 }, false)) if (inside(a, b)) px[b * w + a] = color; filled = f0; if (!same(before)) { pushUndo(before); changed(); commit(); } },
    get canUndo() { return undo.length; }, get canRedo() { return redo.length; }, get advanced() { return advanced; },
  };
  buildBar(); draw(); drawSw();
  if (BENCH) activate();
  return api;
}

// ---------- the import window: a picture file -> w x h indexed pixels ----------
const PixelImport = (() => {
  // colour distance that follows the eye a little better than plain RGB ("redmean")
  const dist = (a, b) => { const rm = (a[0] + b[0]) / 2, dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2]; return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db; };
  function quantize(id, pal, first) {
    const d = id.data, out = new Uint8Array(id.width * id.height), rgb = pal.map(Gfx.toRGB), memo = new Map();
    for (let i = 0; i < out.length; i++) {
      if (first && d[i * 4 + 3] < 128) { out[i] = 0; continue; }
      const key = (d[i * 4] << 16) | (d[i * 4 + 1] << 8) | d[i * 4 + 2];
      let best = memo.get(key);
      if (best == null) { let bd = 1e12; best = first; for (let k = first; k < rgb.length; k++) { const dd = dist(rgb[k], [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]); if (dd < bd) { bd = dd; best = k; } } memo.set(key, best); }
      out[i] = best;
    }
    return out;
  }
  const countColours = id => { const s = new Set(), d = id.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 128) s.add((d[i] & 0xF8) << 16 | (d[i + 1] & 0xF8) << 8 | (d[i + 2] & 0xF8)); return s.size; };

  // o: {w, h, pal, transparent, allowNew, ground}; resolves {px, pal (new colours or null)} or null (cancelled)
  async function open(file, o) {
    const src = await ImgTools.load(file);
    const hasAlpha = (() => { const d = ImgTools.data(src).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 128) return true; return false; })();
    const S = { bg: o.transparent && !hasAlpha, scale: 1, smooth: true, anchor: o.ground ? 'bottom' : 'center', dx: 0, dy: 0, own: !!o.allowNew };
    let cut = null;                                     // the picture without its background, cropped to what is left
    function prepare() {
      let cv = h('canvas', { width: src.width, height: src.height }); cv.getContext('2d').drawImage(src, 0, 0);
      if (S.bg) cv = ImgTools.removeBackground(cv);
      const id = ImgTools.data(cv), d = id.data, W = cv.width, HH = cv.height;
      let x0 = W, y0 = HH, x1 = -1, y1 = -1;
      for (let y = 0; y < HH; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] >= 128) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
      if (x1 < 0) { x0 = y0 = 0; x1 = W - 1; y1 = HH - 1; }
      cut = { cv, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    }
    const fitScale = () => { const m = o.ground ? 2 : 0; return Math.min((o.w - m) / cut.w, (o.h - m) / cut.h); };
    prepare(); S.scale = fitScale();
    function result() {
      const tw = Math.max(1, Math.round(cut.w * S.scale)), th = Math.max(1, Math.round(cut.h * S.scale));
      const out = h('canvas', { width: o.w, height: o.h }), oc = out.getContext('2d');
      oc.imageSmoothingEnabled = S.smooth && S.scale < 1; oc.imageSmoothingQuality = 'high';
      const x = Math.floor((o.w - tw) / 2) + S.dx;
      const y = (S.anchor === 'bottom' ? o.h - 1 - th : S.anchor === 'top' ? 0 : Math.floor((o.h - th) / 2)) + S.dy;
      oc.drawImage(cut.cv, cut.x, cut.y, cut.w, cut.h, x, y, tw, th);
      const id = oc.getImageData(0, 0, o.w, o.h);
      for (let i = 3; i < id.data.length; i += 4) id.data[i] = id.data[i] >= 128 ? 255 : 0;
      const first = o.transparent ? 1 : 0;
      let pal = o.pal.slice(), newPal = null;
      if (S.own) {
        const cols = ImgTools.medianCut(id, 16 - first);
        newPal = o.transparent ? [o.pal[0], ...cols] : cols.slice();
        while (newPal.length < 16) newPal.push(0);
        pal = newPal;
      }
      return { px: quantize(id, pal, first), pal: newPal, colours: countColours(id), usePal: pal };
    }

    return new Promise(resolve => {
      const scaleIn = h('input', { type: 'range', min: 5, max: 400, value: Math.round(S.scale * 100) });
      const scaleTxt = h('span', { class: 'muted' });
      const preview = h('canvas', { class: 'pixel pe-clear', width: o.w, height: o.h });
      const k = Math.max(1, Math.min(6, Math.floor(256 / Math.max(o.w, o.h))));
      preview.style.width = o.w * k + 'px'; preview.style.height = o.h * k + 'px'; preview.style.backgroundSize = Math.max(8, k * 2) + 'px ' + Math.max(8, k * 2) + 'px';
      const orig = h('canvas', { class: 'pixel' }); { const s = Math.min(1, 160 / Math.max(src.width, src.height)); orig.width = Math.round(src.width * s); orig.height = Math.round(src.height * s); orig.getContext('2d').drawImage(src, 0, 0, orig.width, orig.height); }
      const note = h('div', { class: 'muted' });
      let last = null, queued = false;
      const redraw = () => {
        if (queued) return; queued = true;
        requestAnimationFrame(() => {
          queued = false; last = result();
          preview.getContext('2d').putImageData(Gfx.toImageData(last.px, o.w, o.h, last.usePal, o.transparent), 0, 0);
          scaleTxt.textContent = Math.round(S.scale * 100) + '%';
          const max = 16 - (o.transparent ? 1 : 0);
          note.textContent = last.colours > max ? Tf('The picture has {n} colours; the game allows {max}, so similar colours are joined.', { n: last.colours, max }) : Tf('{n} colours', { n: last.colours });
        });
      };
      const num = (key, lo, hi) => h('input', { type: 'number', value: S[key], min: lo, max: hi, style: { width: '64px' }, oninput: e => { S[key] = +e.target.value || 0; redraw(); } });
      scaleIn.oninput = () => { S.scale = +scaleIn.value / 100; redraw(); };
      const close = v => { back.remove(); document.removeEventListener('keydown', key); resolve(v); };
      const key = e => { if (e.key === 'Escape') close(null); };
      document.addEventListener('keydown', key);
      const radio = (name, val, label, on) => h('label', {}, h('input', { type: 'radio', name, checked: on, onchange: () => { S.own = val; redraw(); } }), ' ' + T(label));
      const win = h('div', { class: 'modal panel pe-import' },
        h('h3', {}, T('Import a picture')),
        h('div', { class: 'row wrap', style: { alignItems: 'flex-start', gap: '16px' } },
          h('div', {}, h('div', { class: 'muted' }, T('Result')), preview, h('div', { class: 'muted', style: { marginTop: '8px' } }, T('The original picture')), orig),
          h('div', { class: 'pe-import-opts' },
            o.transparent ? h('label', {}, h('input', { type: 'checkbox', checked: S.bg, onchange: e => { S.bg = e.target.checked; prepare(); S.scale = fitScale(); scaleIn.value = Math.round(S.scale * 100); redraw(); } }), ' ' + T('Remove the plain background around it')) : '',
            h('div', {}, h('b', {}, T('Size')), ' ', scaleIn, ' ', scaleTxt, ' ',
              h('button', { onclick: () => { S.scale = fitScale(); scaleIn.value = Math.round(S.scale * 100); redraw(); } }, T('Fit')),
              h('button', { onclick: () => { S.scale = 1; scaleIn.value = 100; redraw(); } }, T('Original size'))),
            h('label', {}, h('input', { type: 'checkbox', checked: !S.smooth, onchange: e => { S.smooth = !e.target.checked; redraw(); } }), ' ' + T('Sharp pixels (the picture is already pixel art)')),
            h('div', {}, h('b', {}, T('Position')), ' ', (() => { const sl = h('select', { onchange: () => { S.anchor = sl.value; redraw(); } }, h('option', { value: 'bottom' }, 'Standing on the bottom'), h('option', { value: 'center' }, 'In the middle'), h('option', { value: 'top' }, 'At the top')); sl.value = S.anchor; return sl; })(),
              ' ', T('Shift it'), ' ↔ ', num('dx', -o.w, o.w), ' ↕ ', num('dy', -o.h, o.h)),
            h('div', {}, h('b', {}, T('Colours')),
              o.allowNew ? h('div', {}, radio('pe-cols', true, 'Its own colours (up to 15; replaces the colours of this picture)', S.own), h('br'), radio('pe-cols', false, 'The colours this picture has now', !S.own))
                : h('div', { class: 'muted' }, T('It is drawn with the colours this picture has now (they are shared, so they stay).'))),
            note)),
        h('div', { class: 'row', style: { justifyContent: 'flex-end', gap: '8px', marginTop: '12px' } },
          h('button', { onclick: () => close(null) }, T('Cancel')),
          h('button', { class: 'primary', onclick: () => { const r = last || result(); close({ px: r.px, pal: r.pal }); } }, T('Use it'))));
      const back = h('div', { class: 'modal-back', onclick: e => { if (e.target === back) close(null); } }, win);
      document.body.append(back); redraw();
    });
  }
  return { open };
})();
