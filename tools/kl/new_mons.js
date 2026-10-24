// Kachol-Lavan: the four new starter families (D:\GBA\פוקימונים-חדשים.md), written over Hoenn Pokémon the game never
// uses: name, stats, types, abilities, moves, evolutions, TMs, pictures, palettes, icon, picture positions, Pokédex.
// The pictures come from art/mons/new_mons_gfx.json (make_mons.py). The cry stays the one of the slot.
//   eval(await Host.readText('D:/GBA/editor/tools/kl/new_mons.js')); await newMons()
window.newMons = async function (which = 'starters') {
  const r = App.rom, O = App.game.offsets, A = PokemonTab._api;
  const gfx = await Host.readJSON('D:/GBA/editor/tools/kl/art/mons/new_mons_gfx.json');
  const FRONT_COORDS = 0x234A3C, BACK_COORDS = 0x235EDC, ELEVATION = 0x23A074;      // FireRed (US) v1.1
  const T = { normal: 0, fighting: 1, flying: 2, poison: 3, ground: 4, rock: 5, bug: 6, ghost: 7, steel: 8, fire: 10, water: 11, grass: 12, electric: 13, psychic: 14, ice: 15, dragon: 16, dark: 17 };
  // moves (Gen 3 numbers)
  const MV = { pound: 1, payDay: 6, gust: 16, sandAttack: 28, headbutt: 29, tackle: 33, bodySlam: 34, takeDown: 36, doubleEdge: 38, leer: 43, bite: 44, growl: 45, roar: 46,
    thundershock: 84, thunderbolt: 85, thunderWave: 86, thunder: 87, earthquake: 89, agility: 97, quickAttack: 98, nightShade: 101, screech: 103, harden: 106, confuseRay: 109,
    defenseCurl: 111, curse: 174, spite: 180, mudSlap: 189, destinyBond: 194, rollout: 205, spark: 209, magnitude: 222, dragonBreath: 225, ironTail: 231, metalClaw: 232,
    crunch: 242, shadowBall: 247, willOWisp: 261, charge: 268, superpower: 276, brickBreak: 280, meteorMash: 309, astonish: 310, airCutter: 314, odorSleuth: 316,
    metalSound: 319, skyUppercut: 327, aerialAce: 332, ironDefense: 334, howl: 336, dragonClaw: 337, bulkUp: 339, voltTackle: 344, dragonDance: 349,
    viceGrip: 11, guillotine: 12, swordsDance: 14, wingAttack: 17, stomp: 23, bubbleBeam: 61, peck: 64, drillPeck: 65, dig: 91, mirrorMove: 119, bubble: 145, crabhammer: 152,
    rockSlide: 157, protect: 182, sandstorm: 201, stockpile: 254, spitUp: 255, swallow: 256, featherDance: 297 };
  const AB = { levitate: 26, keenEye: 51, intimidate: 22, sturdy: 5, pickup: 53, static: 9, lightningRod: 31, sandVeil: 8, waterAbsorb: 11, shellArmor: 75, hyperCutter: 52 };
  // learnset of a family: [level, move, from stage]. Later stages learn the same moves a little later.
  let evoAt = [16, 36];
  const moves = (list, stage) => {
    const out = [];
    for (const [lvl, m, from = 1] of list) {
      if (stage < from) continue;
      let l = lvl; if (stage >= 2 && lvl > evoAt[0] && from < 2) l += 2; if (stage >= 3 && lvl > evoAt[1] && from < 3) l += 4;
      out.push({ lvl: Math.min(100, l), move: MV[m] });
    }
    return out;
  };
  const F = [
    { key: 'bag', slots: [361, 362, 378], names: ['שקיתון', 'רשרשון', 'סופשקית'],
      types: [['ghost'], ['ghost'], ['ghost', 'flying']], abil: [['levitate'], ['levitate'], ['levitate']], egg: [11, 11], color: 8, float: [10, 10, 6],
      stats: [[40, 35, 35, 70, 75, 55], [55, 45, 45, 90, 95, 75], [70, 60, 55, 115, 130, 95]], ev: [[0, 0, 0, 0, 1, 0], [0, 0, 0, 0, 2, 0], [0, 0, 0, 0, 3, 0]],
      learn: [[1, 'astonish'], [1, 'growl'], [5, 'gust'], [9, 'spite'], [13, 'nightShade'], [17, 'confuseRay'], [22, 'airCutter'], [28, 'curse'], [33, 'shadowBall'], [36, 'aerialAce', 3], [39, 'willOWisp'], [45, 'destinyBond']],
      tms: [], dex: [['שקית', 0.4, 0.1, 'נולד בסוף יום שוק. אם שומעים\nרשרוש בלילה, הוא מחפש עץ\nלנוח עליו.'],
        ['רשרוש', 0.9, 0.5, 'כמה שקיתונים שהסתבכו זה בזה.\nהם מתווכחים בלי סוף לאן\nהרוח תיקח אותם.'],
        ['סערה', 2.0, 1.2, 'סערה של שקיות עם פרצוף.\nכשהוא עובר בעיר, כל הכביסה\nשעל החבלים נעלמת.']] },
    { key: 'dog', slots: [370, 371, 372], names: ['גוריון', 'כנעני', 'נוטרן'],
      types: [['normal'], ['normal'], ['normal', 'fighting']], abil: [['keenEye'], ['keenEye'], ['intimidate']], egg: [5, 5], color: 5, float: [0, 0, 0],
      stats: [[50, 65, 48, 60, 45, 50], [65, 82, 60, 78, 55, 65], [85, 115, 80, 95, 65, 90]], ev: [[0, 1, 0, 0, 0, 0], [0, 2, 0, 0, 0, 0], [0, 3, 0, 0, 0, 0]],
      learn: [[1, 'tackle'], [1, 'growl'], [7, 'mudSlap'], [10, 'bite'], [13, 'quickAttack'], [16, 'headbutt'], [20, 'odorSleuth'], [24, 'takeDown'], [28, 'howl'], [32, 'crunch'], [36, 'brickBreak', 3], [37, 'bodySlam'], [43, 'doubleEdge'], [44, 'bulkUp', 3], [50, 'superpower', 3], [55, 'skyUppercut', 3]],
      tms: [7, 30], dex: [['גור', 0.4, 6, 'גור עם אוזניים ענקיות ששומע\nכל רשרוש במדבר. נאמן רק למי\nשמנצח אותו בריצה.'],
        ['כלב', 0.8, 20, 'חי במדבר אלפי שנים לפני שהיו\nערים. הוא שומר על השכונה\nגם כשאף אחד לא ביקש.'],
        ['שומר', 1.5, 55, 'הצעיף שלו מתנופף גם כשאין\nרוח. אומרים שאף פעם לא נטש\nמישהו שסמך עליו.']] },
    { key: 'coin', slots: [382, 383, 384], names: ['שקלון', 'קופסון', 'כספתון'],
      types: [['steel'], ['steel'], ['steel', 'ground']], abil: [['pickup'], ['sturdy'], ['sturdy']], egg: [10, 5], color: 7, float: [0, 0, 0],
      stats: [[50, 50, 80, 30, 50, 54], [65, 70, 105, 35, 60, 70], [90, 105, 135, 40, 70, 90]], ev: [[0, 0, 1, 0, 0, 0], [0, 0, 2, 0, 0, 0], [0, 0, 3, 0, 0, 0]],
      learn: [[1, 'tackle'], [1, 'defenseCurl'], [6, 'payDay'], [10, 'metalClaw'], [14, 'rollout'], [19, 'headbutt'], [23, 'ironDefense'], [28, 'metalSound'], [33, 'ironTail'], [36, 'magnitude', 3], [38, 'takeDown'], [42, 'meteorMash', 3], [44, 'doubleEdge'], [50, 'earthquake', 3]],
      tms: [], dex: [['מטבע', 0.3, 8, 'בכל פעם שהמחירים עולים, הוא\nמתכרבל לכדור ולא יוצא עד\nשהם יורדים.'],
        ['חיסכון', 0.7, 45, 'אוסף מטבעות מהרצפה ושומר\nאותם בבטן. זליכה טוען שזה\nהפתרון ליוקר המחיה.'],
        ['כספת', 1.6, 320, 'כספת מהלכת שאף אחד לא הצליח\nלפתוח. הוא זוכר כל שקל\nשמישהו חייב לו.']] },
    { key: 'gecko', slots: [277, 278, 279], names: ['שממיתון', 'זרמית', 'ברקודיל'],
      types: [['electric'], ['electric'], ['electric', 'dragon']], abil: [['static'], ['static'], ['lightningRod']], egg: [1, 14], color: 2, float: [0, 0, 0],
      stats: [[40, 45, 40, 75, 65, 44], [55, 60, 50, 100, 85, 55], [70, 85, 65, 125, 115, 70]], ev: [[0, 0, 0, 1, 0, 0], [0, 0, 0, 2, 0, 0], [0, 0, 0, 1, 2, 0]],
      learn: [[1, 'pound'], [1, 'growl'], [6, 'thundershock'], [10, 'quickAttack'], [14, 'thunderWave'], [18, 'spark'], [22, 'charge'], [27, 'screech'], [32, 'agility'], [36, 'dragonBreath', 3], [38, 'thunderbolt'], [42, 'dragonClaw', 3], [45, 'thunder'], [48, 'voltTackle', 3], [55, 'dragonDance', 3]],
      tms: [1], tmFrom: 338, dex: [['שממית', 0.3, 1.5, 'נדבק לקיר ליד המנורה בלילות\nקיץ. כשיש הפסקת חשמל, מישהו\nבטח ראה שממיתון רעב.'],
        ['זרם', 0.8, 9, 'רץ על קירות ותקרות מהר יותר\nמזרם בחוט. הניצוצות שלו\nמאירים חדר שלם.'],
        ['ברק', 1.8, 70, 'הרכס על הגב שלו טוען את עצמו\nבסערות. אומרים שהוא יכול\nלהאיר עיר שלמה לילה אחד.']] },
  ];
  const F2 = [
    { key: 'hoopoe', slots: [304, 305, 310], names: ['דוכיפית', 'דוכיפתון', 'דוכימלך'], evo: [18, 36],
      types: [['normal', 'flying'], ['normal', 'flying'], ['normal', 'flying']], abil: [['keenEye'], ['keenEye'], ['intimidate', 'keenEye']], egg: [4, 4], color: 5, float: [0, 0, 0],
      catch: [255, 120, 45], exp: [55, 113, 172], gender: 127, growth: 3,
      stats: [[40, 45, 40, 56, 35, 35], [63, 60, 55, 71, 50, 50], [83, 85, 75, 101, 70, 70]], ev: [[0, 0, 0, 1, 0, 0], [0, 0, 0, 2, 0, 0], [0, 0, 0, 3, 0, 0]],
      learn: [[1, 'tackle'], [5, 'sandAttack'], [9, 'gust'], [13, 'quickAttack'], [17, 'peck'], [21, 'wingAttack'], [27, 'featherDance'], [33, 'agility'], [36, 'aerialAce', 3], [40, 'drillPeck'], [47, 'mirrorMove']],
      tms: [], dex: [['דוכיפת', 0.3, 1.8, 'הציפור הלאומית. הכתר שלה\nסגור כשהיא רגועה, ונפתח רק\nכשהיא מופתעת.'],
        ['דוכיפת', 0.8, 9, 'כשהיא כועסת, הכתר נפתח כמו\nמניפה. היא מגינה על הקן שלה\nמכל מי שמתקרב.'],
        ['מלך', 1.6, 39, 'הכתר שלו פתוח תמיד, ועליו\nאומרים שהוא נבחר להיות\nהציפור של כל הארץ.']] },
    { key: 'camel', slots: [339, 340], names: ['גמלון', 'דבשתן'], evo: [30],
      types: [['ground'], ['ground']], abil: [['sandVeil', 'waterAbsorb'], ['sandVeil', 'waterAbsorb']], egg: [5, 5], color: 5, float: [0, 0],
      catch: [190, 75], exp: [61, 161], gender: 127, growth: 0,
      stats: [[60, 60, 55, 35, 30, 45], [95, 95, 90, 50, 45, 80]], ev: [[1, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0]],
      learn: [[1, 'tackle'], [5, 'sandAttack'], [9, 'mudSlap'], [13, 'stomp'], [17, 'stockpile'], [17, 'swallow'], [17, 'spitUp'], [22, 'magnitude'], [27, 'takeDown'], [33, 'dig'], [39, 'rockSlide'], [45, 'earthquake'], [50, 'sandstorm']],
      tms: [], dex: [['גמל', 0.9, 40, 'גמל קטן ועקשן. הוא לא זז\nממקומו עד שמישהו מציע לו\nמשהו טעים.'],
        ['דבשת', 2.0, 240, 'הדבשת שלו שומרת מים לשבוע\nשלם. בסופות חול הוא עומד\nבלי לזוז, כמו סלע.']] },
    { key: 'crab', slots: [326, 327], names: ['מכולון', 'מנופרטן'], evo: [28],
      types: [['water', 'steel'], ['water', 'steel']], abil: [['shellArmor', 'hyperCutter'], ['shellArmor', 'hyperCutter']], egg: [9, 9], color: 0, float: [0, 0],
      catch: [190, 75], exp: [62, 161], gender: 127, growth: 0,
      stats: [[45, 70, 80, 35, 40, 50], [65, 105, 120, 50, 60, 75]], ev: [[0, 0, 1, 0, 0, 0], [0, 2, 0, 0, 0, 0]],
      learn: [[1, 'bubble'], [1, 'harden'], [5, 'viceGrip'], [10, 'leer'], [14, 'metalClaw'], [19, 'bubbleBeam'], [24, 'protect'], [30, 'ironDefense'], [34, 'crabhammer'], [40, 'swordsDance'], [46, 'guillotine']],
      tms: [], dex: [['נזיר', 0.5, 25, 'סרטן נזיר שגר במכולה שנפלה\nמאונייה בנמל אשדוד. הוא לא\nמוכן לצאת ממנה.'],
        ['מנוף', 1.4, 180, 'הצבתות שלו מרימות מכולות\nשלמות. עובדי הנמל אומרים\nשהוא עובד מהר מכולם.']] },
  ];
  const evByte = ev => ev[0] | (ev[1] << 2) | (ev[2] << 4) | (ev[3] << 6) | (ev[4] << 8) | (ev[5] << 10);
  const enc = s => Charmap.encode(s, { rtl: App.settings.rtl });
  const px = a => Uint8Array.from(a);
  const report = [];
  const LIST = which === 'regional' ? F2 : F;
  for (const f of LIST) {
    evoAt = f.evo || [16, 36];
    // the slot that came before the family (Shuppet before Banette) must not evolve into it any more
    for (let s = 1; s < App.game.speciesCount; s++) if (!f.slots.includes(s)) {
      const ev = A.evolutions(s); if (ev.some(e => f.slots.includes(e.target))) A.writeEvolutions(s, ev.filter(e => !f.slots.includes(e.target)));
    }
    f.slots.forEach((sp, i) => {
      const st = i + 1, g = gfx[f.key + st];
      A.setName(sp, f.names[i]);
      // base stats (28 bytes)
      const b = A.base(sp), d = new Uint8Array(28), dv = new DataView(d.buffer);
      d.set(f.stats[i], 0); d[6] = T[f.types[i][0]]; d[7] = T[f.types[i][1] || f.types[i][0]];
      d[8] = (f.catch || [45, 45, 45])[i]; d[9] = (f.exp || [64, 142, 239])[i]; dv.setUint16(10, evByte(f.ev[i]), true);
      d[16] = f.gender ?? 31; d[17] = 20; d[18] = 70; d[19] = f.growth ?? 3; d[20] = f.egg[0]; d[21] = f.egg[1];
      d[22] = AB[f.abil[i][0]]; d[23] = AB[f.abil[i][1] || f.abil[i][0]]; d[24] = 0; d[25] = f.color;
      r.write(b, d);
      A.writeLearnset(sp, moves(f.learn, st));
      A.writeEvolutions(sp, i < f.slots.length - 1 ? [{ method: 4, param: (f.evo || [16, 36])[i], target: f.slots[i + 1] }] : []);
      // TMs: the slot's own, or another Pokémon's (the gecko takes Manectric's), plus the family's extra ones
      if (f.tmFrom) r.write(O.tmCompat + sp * 8, r.u8.slice(O.tmCompat + f.tmFrom * 8, O.tmCompat + f.tmFrom * 8 + 8));
      for (const t of f.tms) if (t !== 1 || st === 3) r.u8[O.tmCompat + sp * 8 + (t >> 3)] |= 1 << (t & 7);
      // pictures
      A.savePicture(sp, 'front', px(g.front), 'copy'); A.savePicture(sp, 'back', px(g.back));
      A.savePalette(sp, false, g.pal.map(c => (c[0] >> 3) | ((c[1] >> 3) << 5) | ((c[2] >> 3) << 10)));
      A.savePalette(sp, true, g.shiny.map(c => (c[0] >> 3) | ((c[1] >> 3) << 5) | ((c[2] >> 3) << 10)));
      const ic = Uint8Array.from(g.icon.match(/../g).map(x => parseInt(x, 16)));
      r.wptr(O.iconTable + sp * 4, r.writeNew(ic)); r.u8[O.iconPalIdx + sp] = g.iconPal;
      r.u8[FRONT_COORDS + sp * 4] = g.frontCoords[0]; r.u8[FRONT_COORDS + sp * 4 + 1] = g.frontCoords[1];
      r.u8[BACK_COORDS + sp * 4] = g.backCoords[0]; r.u8[BACK_COORDS + sp * 4 + 1] = g.backCoords[1];
      r.u8[ELEVATION + sp] = f.float[i];
      // Pokédex
      const e = A.dexEntry(sp);
      if (e >= 0) {
        const [cat, hgt, wgt, desc] = f.dex[i];
        const cb = new Uint8Array(12).fill(0xFF); cb.set(enc(cat).slice(0, 11)); r.write(e, cb);
        r.w16(e + 12, Math.round(hgt * 10)); r.w16(e + 14, Math.round(wgt * 10));
        r.wptr(e + 16, r.writeNew(enc(desc)));
      }
      report.push(sp + ' ' + f.names[i] + ' dex ' + A.dexNum(sp));
    });
  }
  App.lists = null; r.dirty = true;
  return report;
};
'newMons ready';
