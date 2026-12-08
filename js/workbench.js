// The workbench (spec 5.3): the one focused full editor, a sheet over the place you came from. One template for every
// job: a bar (‹ back · Esc · crumb · one status line · one action), a labelled tool tray on the start edge, the stage
// in the middle (the only part that differs: pixels, text rows, tracks, a map) and inspector cards on the end side.
// Today's editors are mounted into it as they are; the workbench only places their parts.
// Back (or Esc) returns to the place's current view: there is no board node to shrink to until the boards are built.
'use strict';

const Workbench = (() => {
  let S = null;
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const BACK = '<svg class="i" viewBox="0 0 16 16"><path d="m10 3.5-4.5 4.5 4.5 4.5"/></svg>';
  const CHEV = '<svg class="i chev" viewBox="0 0 16 16"><path d="m6 3.5 4.5 4.5L6 12.5"/></svg>';
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };

  // o: { back: 'Pokémon' (where Back goes, a screen name), crumb: [node | game text…] (the last one is the job),
  //      status: string, action: node, tray: node, stage: node, inspector: [node…], onClose(), onKey(e) -> handled }
  function open(o) {
    close(true);
    const status = h('span', { class: 'wb-status' }, o.status || '');
    const crumb = h('span', { class: 'wb-crumb' });
    let pic = true;                                          // no chevron after the thing's picture
    (o.crumb || []).filter(c => c != null && c !== '').forEach((c, i, a) => {
      if (!pic) crumb.append(svg(CHEV));
      const node = c.nodeType ? c : (i === a.length - 1 ? h('b', {}, txt(c)) : h('span', {}, txt(c)));
      pic = !!(c.nodeType && /^(CANVAS|IMG)$/.test(c.tagName));
      crumb.append(node);
    });
    const bar = h('div', { class: 'wb-bar' },
      h('button', { class: 'wb-back', title: 'Back (Esc)', onclick: () => close() }, svg(BACK), T(o.back || 'Back')), h('kbd', {}, 'Esc'),
      crumb, h('span', { class: 'sp' }), status, o.action || '');
    const tray = h('div', { class: 'wb-tray' }, o.tray || ''), stage = h('div', { class: 'wb-stage' }, o.stage || '');
    const insp = h('div', { class: 'wb-insp' }, ...(o.inspector || []));
    tray.hidden = !o.tray; insp.hidden = !(o.inspector && o.inspector.length);
    tray.querySelectorAll('button').forEach(b => { if (!b.title) b.title = b.textContent.trim(); });   // with History open in a narrow window the tray shows icons only
    const el = h('div', { class: 'wb', role: 'dialog', 'aria-label': T('Workbench') }, bar, tray, stage, insp);
    document.body.append(el); document.body.classList.add('fr-wb');
    S = { el, o, status, stage, insp, tray };
    document.addEventListener('keydown', key, true);
    return S;
  }
  function key(e) {
    if (!S) return;
    if (S.o.onKey && S.o.onKey(e)) return;
    if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.modal-back')) return;
    const t = e.target; if (t && t.closest && t.closest('input, textarea, select, [contenteditable]')) return;
    e.preventDefault(); e.stopPropagation(); close();
  }
  // close(true) from App.show: the screen is being drawn anyway, so the editor's onClose is not called
  function close(quiet) {
    if (!S) return;
    const o = S.o; S.el.remove(); S = null;
    document.body.classList.remove('fr-wb'); document.removeEventListener('keydown', key, true);
    if (!quiet && o.onClose) { try { o.onClose(); } catch (x) { console.error(x); } }
  }
  const status = s => { if (S) S.status.textContent = s; };
  // History moved the game (Undo from the Game pill, a step in the History panel): the editor reads the game again;
  // an editor that cannot closes the workbench and the place is drawn again
  function refresh() {
    if (!S) return;
    if (S.o.refresh) { try { S.o.refresh(); return; } catch (x) { console.error(x); } }
    close();
  }
  // an inspector card: a title (and a quiet note on the end side), then its rows
  const card = (title, note, ...kids) => h('div', { class: 'wb-card' }, h('div', { class: 'wb-ct' }, h('b', {}, T(title)), note ? h('small', {}, note) : ''), ...kids);
  return { open, close, refresh, status, card, get on() { return !!S; }, get el() { return S && S.el; } };
})();
