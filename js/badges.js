// The eight gym badges: their names in the base games (a hack may call them otherwise: the number is what the game
// checks), their pictures (FireRed: the trainer card's sheet, see js/items.js) and what each one does in the game's
// code (pret pokefirered / pokeemerald):
// - an HM works outside battle only with its own badge, not after a number of gyms: the party menu asks for
//   FlagGet(FLAG_BADGE01_GET + field move), Surf on the water and the Cut / Rock Smash / Strength scripts ask for the
//   same badge (party_menu.c, field_control_avatar.c, data/scripts/field_moves.inc);
// - Pokémon of another trainer obey up to level 10, 30 with badge 2, 50 with badge 4, 70 with badge 6, and all of
//   them with badge 8 (battle_util.c, IsMonDisobedient).
'use strict';

const Badges = (() => {
  const G = () => App.game;
  const NAMES = {
    fr: ['Boulder Badge', 'Cascade Badge', 'Thunder Badge', 'Rainbow Badge', 'Soul Badge', 'Marsh Badge', 'Volcano Badge', 'Earth Badge'],
    em: ['Stone Badge', 'Knuckle Badge', 'Dynamo Badge', 'Heat Badge', 'Balance Badge', 'Feather Badge', 'Mind Badge', 'Rain Badge'],
  };
  // the moves the game uses outside battle as HMs (sFieldMoves); the badge of each is App.game.hmBadge
  const HM_MOVES = { 15: 'cut', 19: 'fly', 57: 'surf', 70: 'strength', 127: 'waterfall', 148: 'flash', 249: 'smash', 291: 'dive' };
  const HM_NAMES = { cut: 'Cut', fly: 'Fly', surf: 'Surf', strength: 'Strength', flash: 'Flash', smash: 'Rock Smash', waterfall: 'Waterfall', dive: 'Dive' };
  const isHm = key => key !== 'dive' || G().isEmerald;                // FireRed has no Dive outside battle

  const name = k => T(NAMES[G().isEmerald ? 'em' : 'fr'][k]);
  const pic = k => typeof ItemsTab !== 'undefined' && ItemsTab.badgePic ? ItemsTab.badgePic(k) : null;
  // the HM a move is outside battle ('cut', 'surf'…) or null
  function hmOf(m) { const k = HM_MOVES[m]; return k && isHm(k) ? k : null; }
  // the badge (1-8) a move needs before it can be used outside battle, or 0
  const badgeFor = m => { const k = hmOf(m); return k ? G().hmBadge[k] || 0 : 0; };
  // what badge k (0-7) does: the HM it lets the player use outside battle, how far Pokémon of another trainer obey
  function does(k) {
    const n = k + 1, out = [];
    for (const [key, b] of Object.entries(G().hmBadge)) if (b === n && isHm(key)) out.push(T(HM_NAMES[key]));
    if (n === 8) out.push(T('every Pokémon obeys'));
    else if (n % 2 === 0) out.push(Tf('traded Pokémon obey up to lv {n}', { n: [30, 50, 70][n / 2 - 1] }));
    return out.join(' · ');
  }
  // one badge as a line: tick, picture, "Badge n · name" and what it does. Without onchange the tick only shows.
  function row(k, checked, onchange, extra) {
    const p = pic(k);
    return h('label', { class: 'bdg-row' + (checked ? ' on' : '') + (onchange ? '' : ' ro') },
      h('input', { type: 'checkbox', checked, disabled: !onchange, onchange: onchange ? e => onchange(e.target.checked) : null }),
      p ? (p.classList.add('bdg-pic'), p) : h('span', { class: 'bdg-pic bdg-num' }, String(k + 1)),
      h('span', { dir: 'auto' }, Tf('Badge {n}', { n: k + 1 }) + ' · ' + name(k)),
      extra ? h('small', { class: 'muted' }, extra) : '');
  }
  return { name, pic, hmOf, badgeFor, does, row, HM_NAMES };
})();
