// Keeps the editor in step with the .gba file on disk: the file opened with "Open a ROM file" (in Ember Studio by its
// path, in Chrome / Edge with the File System Access API) or dropped on the page is watched; when it changes (e.g.
// build.py rebuilt it) the editor reloads it - or, if you made changes since, asks first (export map changes / download
// your version / load the new file / keep yours).
// The file itself is never written: your changes are kept by History (js/history.js), next to it as <file>.history
// when the editor knows the path, else in the browser.
'use strict';

const FileLink = {
  handle: null, path: null, stamp: null, timer: null, prompting: false,
  supported: typeof window.showOpenFilePicker === 'function',

  async pick() {
    if (Host.ok) {                                                 // Ember Studio: a real path, so the history can sit beside the file
      const p = await Host.dialog('open', T('Open a ROM file'), { filters: [['GBA ROM', ['*.gba', '*.bin']]] });
      if (p) await this.openPath(p);
      return;
    }
    let hd;
    try { [hd] = await window.showOpenFilePicker({ types: [{ description: 'GBA ROM', accept: { 'application/octet-stream': ['.gba', '.bin'] } }] }); }
    catch (e) { return; }                                          // cancelled
    const f = await hd.getFile();
    await App.openFile(f, hd);
  },
  async openPath(p) {
    if (App.rom && Project.cur && App.rom.dirty && !(await ask(T('Discard unsaved changes to the current ROM?'), { danger: true }))) return;
    await History.save();
    const bytes = await Host.readFile(p), name = p.split(/[\\/]/).pop();
    await App.load(bytes.buffer, name, null, { fromDisk: true, path: p });
    await this.attachPath(p);
    toast(T('Loaded') + ' ' + name);
  },
  async stat() {
    if (this.path) { try { return await Host.json('GET', '/api/stat?path=' + Host.q(this.path)); } catch (e) { return null; } }
    if (!this.handle) return null;
    try { if ((await this.handle.queryPermission({ mode: 'read' })) !== 'granted') return null; const f = await this.handle.getFile(); return { t: f.lastModified, s: f.size, f }; }
    catch (e) { return null; }
  },
  async attachPath(p) {
    this.detach(); this.path = p;
    const st = await this.stat(); this.stamp = st ? { t: st.t, s: st.s } : null;
    this.timer = setInterval(() => this.check(), 2000);
    this.ui();
  },
  async attach(handle, file, stamp) {
    this.detach(); this.handle = handle;
    this.stamp = stamp || (file ? { t: file.lastModified, s: file.size } : null);
    DB.put('handle', handle).catch(() => {});
    this.timer = setInterval(() => this.check(), 2000);
    this.ui();
  },
  detach() { this.handle = null; this.path = null; this.stamp = null; clearInterval(this.timer); this.ui(); },
  name() { return this.path ? this.path.split(/[\\/]/).pop() : this.handle ? this.handle.name : ''; },
  ui() { const w = $('#watching'); if (w) w.textContent = this.name() ? '👁 watching ' + this.name() : ''; },
  async check() {
    if ((!this.handle && !this.path) || this.prompting || document.hidden) return;
    const st = await this.stat(); if (!st) return;
    if (!this.stamp) { this.stamp = { t: st.t, s: st.s }; return; }
    if (st.t === this.stamp.t && st.s === this.stamp.s) return;
    this.stamp = { t: st.t, s: st.s };
    if (!App.rom || !App.rom.dirty) { await this.reload(st); toast(this.name() + ' changed on disk: reloaded'); return; }
    this.dialog(st);
  },
  async reload(st) {
    const tab = App.tab;
    await History.save();
    if (this.path) { const b = await Host.readFile(this.path); await App.load(b.buffer, this.name(), null, { fromDisk: true, path: this.path }); }
    else { const f = st && st.f ? st.f : await this.handle.getFile(); await App.load(await f.arrayBuffer(), f.name, null, { fromDisk: true }); }
    App.show(tab);
  },
  dialog(st) {
    this.prompting = true;
    const worldEdits = typeof WorldTab !== 'undefined' && WorldTab._test ? WorldTab._test.S.log.length : 0;
    const close = () => { back.remove(); this.prompting = false; };
    const done = h('div', { class: 'ok', style: { minHeight: '18px' } });
    const back = h('div', { class: 'modal-back' }, h('div', { class: 'panel modal' },
      h('h3', {}, this.name() + ' changed on disk'),
      h('p', {}, 'The file was changed outside the editor (for example build.py rebuilt it), and you have unsaved changes here. What do you want to do with your changes?'),
      h('div', { class: 'col' },
        worldEdits ? h('button', { onclick: () => { WorldTab.exportEdits(); done.textContent = '✓ map changes exported (world_edits.json). After loading the new file: World view → Import edits re-applies them.'; } },
          '📤 Export my map changes (' + worldEdits + ' edits) for build.py') : '',
        h('button', { onclick: () => { App.download(); App.rom.dirty = true; done.textContent = '✓ your version was downloaded as a copy'; } }, '💾 Save my version as a copy (.gba download)'),
        h('button', { class: 'primary', onclick: async () => { close(); await this.reload(st); toast(T('Loaded the new file. Your changes stay in the old history beside it (.history.old).')); } }, '🔄 Load the new file (my unsaved changes are dropped)'),
        h('button', { onclick: () => { close(); toast('Kept your version. The editor will ask again on the next change of the file.'); } }, 'Keep working on my version')),
      done));
    document.body.append(back);
  },
};

// Ctrl+S: a project is saved; a ROM needs nothing, History keeps every change
window.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && App.rom) {
    e.preventDefault();
    if (typeof Project !== 'undefined' && Project.cur) Project.save();
    else toast(T('Every change is kept in History. To get a game file: Download as .gba.'));
  }
});
