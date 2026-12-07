// The pixel workbench (spec 5.3, mockup c3): one picture on the stage, its sister pictures under it (front, back,
// shiny…), the colours, the tool's options and the files on the end side. There is no Save: every finished stroke
// (and every colour change or import) is written into the game at once, as one step in History.
'use strict';

const PixelBench = (() => {
  // o: { back: 'Pokémon' (where Back goes), file: 'CHARIZARD' (export name), thing: { name, pic } (crumb),
  //      pictures: [{ k, label, read() -> { px, pal, w, h }, write(px, pal), set: 'normal' | 'shiny' }], cur: k,
  //      label: pic -> History step name, sets: [['normal', 'Normal'], ['shiny', 'Shiny']] (optional),
  //      notes: [[label, value]…] (colour rules), importNote, importPNG(pic, ed) (optional: the place's own import),
  //      side(pic, ed) -> [cards], action: node, onClose() }
  function open(o) {
    let cur = o.pictures.find(p => p.k === o.cur) || o.pictures[0];
    const go = k => { const p = o.pictures.find(x => x.k === k); if (p && p !== cur) { cur = p; mount(); } };
    function thumb(p, d) {
      const c = h('canvas', { class: 'pixel', width: d.w, height: Math.min(d.h, d.w) });
      c.getContext('2d').putImageData(Gfx.toImageData(d.px.subarray(0, d.w * Math.min(d.h, d.w)), d.w, Math.min(d.h, d.w), d.pal, true), 0, 0);
      return c;
    }
    function mount() {
      const d = cur.read();
      if (!d) { toast(T('This picture was not found in the game.'), 'err'); return; }
      // the same picture again (History moved the game): keep the tool, colour, size and zoom
      const was = S && S.ed && S.cur === cur ? S.ed : null;
      const ed = PixelEditor({ px: d.px, w: d.w, h: d.h, pal: d.pal, transparent: true, layout: 'bench', ground: cur.ground, name: (o.file || 'picture') + '_' + cur.k, zoom: was ? was.zoom : undefined });
      if (was) { ed.setTool(was.tool); ed.setSize(was.size); ed.color = was.color; }
      const thumbs = new Map();
      const strip = h('div', { class: 'pb-strip' }, ...o.pictures.map(p => {
        const pd = p === cur ? d : p.read(), cv = pd ? thumb(p, pd) : h('span');
        thumbs.set(p.k, { cv, d: pd });
        return h('button', { class: 'pb-pic' + (p === cur ? ' on' : ''), 'data-pic': p.k, onclick: () => go(p.k) }, cv, h('span', {}, T(p.label)));
      }));
      // while drawing: this picture's thumbnail and the pictures that share its colours follow
      const follow = () => {
        for (const p of o.pictures) {
          const t = thumbs.get(p.k); if (!t || !t.d || !t.cv.getContext) continue;
          const same = p === cur, sharesPal = (p.set || 'normal') === (cur.set || 'normal');
          if (!same && !sharesPal) continue;
          const px = same ? ed.px : t.d.px, hh = Math.min(t.d.h, t.d.w);
          t.cv.getContext('2d').putImageData(Gfx.toImageData(px.subarray(0, t.d.w * hh), t.d.w, hh, ed.pal, true), 0, 0);
        }
      };
      ed.onChange(follow);
      ed.onDraw(() => {
        try { History.step(o.label(cur), () => cur.write(ed.px, ed.pal), true); } catch (x) { console.error(x); toast(x.message, 'err'); }
        follow(); if (o.after) o.after(cur, ed);
      });
      const seg = o.sets ? h('div', { class: 'fr-seg pb-sets' }, ...o.sets.map(([k, l]) => h('button', { class: (cur.set || 'normal') === k ? 'on' : '',
        onclick: () => { const twin = o.pictures.find(p => p.set === k && p.kind === cur.kind); if (twin) go(twin.k); } }, T(l)))) : '';
      const colours = Workbench.card('Colours', Tf('{n}, read from this picture', { n: ed.pal.length }), seg, ed.parts.swatches,
        h('div', { class: 'wb-hint' }, T('Click a colour to draw with it, double-click to change it.')),
        ...(o.notes || []).map(([a, b]) => h('div', { class: 'wb-row' }, h('span', {}, T(a)), h('small', {}, T(b)))));
      const tools = Workbench.card('Tool', '', ed.parts.opts, ed.parts.tip);
      const files = Workbench.card('Bring a picture in', '',
        h('div', { class: 'row', style: { gap: '6px' } },
          h('button', { class: 'fr-btn pri', onclick: async () => { if (o.importPNG) { if (await o.importPNG(cur, ed)) mount(); } else ed.importPNG(null, false); } }, T('Import PNG…')),
          h('button', { class: 'fr-btn', onclick: () => ed.exportPNG() }, T('Export PNG'))),
        o.importNote ? h('div', { class: 'wb-hint' }, T(o.importNote)) : '');
      const stage = h('div', { class: 'pb-stage' }, ed.el,
        h('div', { class: 'wb-hint pb-size' }, Tf('{w} × {h} dots · the brighter lines are the game\'s 8 × 8 tiles', { w: d.w, h: d.h })),
        strip, o.stripNote ? h('div', { class: 'wb-hint' }, T(o.stripNote)) : '');
      Workbench.open({ back: o.back, crumb: [o.thing.pic || '', h('b', { class: 'g' }, h('bdi', { dir: 'auto' }, document.createTextNode(o.thing.name))), h('span', {}, T(cur.label)), T('Draw')],
        status: T('Every stroke is in the game already'), action: o.action ? o.action(cur) : '',
        tray: ed.parts.bar, stage, inspector: [colours, tools, files, ...(o.side ? o.side(cur, ed) : [])], onClose: o.onClose, refresh: () => mount() });
      S.ed = ed; S.cur = cur;
    }
    let S = null;
    S = { go, reload: () => mount() };
    mount();
    return S;
  }
  return { open };
})();
