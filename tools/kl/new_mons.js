// Kachol-Lavan: the four new starter families (Z:\Projects\Pokemon Editor\Kachol Lavan\Docs\פוקימונים-חדשים.md), written over Hoenn Pokémon the game never
// uses: name, stats, types, abilities, moves, evolutions, TMs, pictures, palettes, icon, picture positions, Pokédex.
// The pictures come from art/mons/new_mons_gfx.json (make_mons.py). The cry stays the one of the slot.
//   eval(await Host.readText('Z:/Projects/Pokemon Editor/editor/tools/kl/new_mons.js')); await newMons()
window.newMons = async function (which = 'starters') {
  const r = App.rom, O = App.game.offsets, A = PokemonTab._api;
  const gfx = await Host.readJSON('Z:/Projects/Pokemon Editor/editor/tools/kl/art/mons/new_mons_gfx.json');
  const FRONT_COORDS = 0x234A3C, BACK_COORDS = 0x235EDC, ELEVATION = 0x23A074;      // FireRed (US) v1.1
  const T = { normal: 0, fighting: 1, flying: 2, poison: 3, ground: 4, rock: 5, bug: 6, ghost: 7, steel: 8, fire: 10, water: 11, grass: 12, electric: 13, psychic: 14, ice: 15, dragon: 16, dark: 17 };
  // moves (Gen 3 numbers)
  const MV = { pound: 1, payDay: 6, gust: 16, sandAttack: 28, headbutt: 29, tackle: 33, bodySlam: 34, takeDown: 36, doubleEdge: 38, leer: 43, bite: 44, growl: 45, roar: 46,
    thundershock: 84, thunderbolt: 85, thunderWave: 86, thunder: 87, earthquake: 89, agility: 97, quickAttack: 98, nightShade: 101, screech: 103, harden: 106, confuseRay: 109,
    defenseCurl: 111, curse: 174, spite: 180, mudSlap: 189, destinyBond: 194, rollout: 205, spark: 209, magnitude: 222, dragonBreath: 225, ironTail: 231, metalClaw: 232,
    crunch: 242, shadowBall: 247, willOWisp: 261, charge: 268, superpower: 276, brickBreak: 280, meteorMash: 309, astonish: 310, airCutter: 314, odorSleuth: 316,
    metalSound: 319, skyUppercut: 327, aerialAce: 332, ironDefense: 334, howl: 336, dragonClaw: 337, bulkUp: 339, voltTackle: 344, dragonDance: 349,
    viceGrip: 11, guillotine: 12, swordsDance: 14, wingAttack: 17, stomp: 23, bubbleBeam: 61, peck: 64, drillPeck: 65, dig: 91, mirrorMove: 119, bubble: 145, crabhammer: 152,
    rockSlide: 157, protect: 182, sandstorm: 201, stockpile: 254, spitUp: 255, swallow: 256, featherDance: 297,
    scratch: 10, bind: 20, hornAttack: 30, tailWhip: 39, poisonSting: 40, pinMissile: 42, supersonic: 48, ember: 52, flamethrower: 53, waterGun: 55,
    hydroPump: 56, surf: 57, psybeam: 60, absorb: 71, megaDrain: 72, leechSeed: 73, growth: 74, razorLeaf: 75, solarBeam: 76, poisonPowder: 77, stunSpore: 78,
    sleepPowder: 79, stringShot: 81, fireSpin: 83, rockThrow: 88, toxic: 92, confusion: 93, psychic: 94, thrash: 37, sludge: 124, fireBlast: 126, swift: 129,
    amnesia: 133, furySwipes: 154, rest: 156, slash: 163, thief: 168, faintAttack: 185, sludgeBomb: 188, gigaDrain: 202, furyCutter: 210, pursuit: 228,
    synthesis: 235, rainDance: 240, ancientPower: 246, fakeOut: 252, taunt: 269, ingrain: 275, snatch: 289, camouflage: 293, overheat: 315, rockTomb: 317,
    silverWind: 318, bulletSeed: 331, covet: 343, magicalLeaf: 345, waterSport: 346, calmMind: 347, waterPulse: 352,
    skyAttack: 143, sunnyDay: 241, futureSight: 248, aromatherapy: 312, cosmicPower: 322, waterSpout: 323, sheerCold: 329, leafBlade: 348 };
  const AB = { levitate: 26, keenEye: 51, intimidate: 22, sturdy: 5, pickup: 53, static: 9, lightningRod: 31, sandVeil: 8, waterAbsorb: 11, shellArmor: 75, hyperCutter: 52,
    naturalCure: 30, clearBody: 29, poisonPoint: 38, swiftSwim: 33, chlorophyll: 34, waterVeil: 41, thickFat: 47, colorChange: 16, rockHead: 69, flashFire: 18, runAway: 50, shieldDust: 19, compoundEyes: 14 };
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
  // the rest of the regional families (Z:\Projects\Pokemon Editor\Kachol Lavan\Art\NEW POKEMON) and three new ones: the fennec, the scorpion, the butterfly
  const F3 = [
    { key: 'lionfish', slots: [330, 331], names: ['קוצית', 'אריון-ים'], evo: [30],
      types: [['water', 'poison'], ['water', 'poison']], abil: [['poisonPoint', 'swiftSwim'], ['poisonPoint', 'swiftSwim']], egg: [12, 12], color: 0, float: [6, 6],
      catch: [190, 75], exp: [61, 165], gender: 127, growth: 0,
      stats: [[45, 50, 45, 60, 55, 45], [70, 85, 65, 85, 80, 70]], ev: [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 0, 0]],
      learn: [[1, 'bubble'], [1, 'poisonSting'], [6, 'supersonic'], [10, 'waterGun'], [15, 'bite'], [20, 'sludge'], [25, 'bubbleBeam'], [31, 'waterPulse'], [38, 'sludgeBomb'], [45, 'hydroPump']],
      tms: [], dex: [['דג אריה', 0.4, 4, 'שוחה בין האלמוגים בשונית של\nאילת. הקוצים הצבעוניים שלו\nמזהירים: לא לגעת!'],
        ['דג אריה', 1.2, 28, 'כשהוא פורש את הסנפירים, הם\nנראים כמו רעמה של אריה.\nהעוקץ שלו כואב מאוד.']] },
    { key: 'starling', slots: [358, 359], names: ['טריסטרון', 'חטפנית'], evo: [32],
      types: [['dark', 'flying'], ['dark', 'flying']], abil: [['pickup', 'keenEye'], ['pickup', 'keenEye']], egg: [4, 4], color: 4, float: [0, 0],
      catch: [190, 75], exp: [56, 158], gender: 127, growth: 0,
      stats: [[45, 55, 40, 65, 40, 40], [70, 90, 60, 100, 60, 60]], ev: [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 0, 0]],
      learn: [[1, 'peck'], [1, 'growl'], [6, 'quickAttack'], [10, 'thief'], [15, 'pursuit'], [20, 'wingAttack'], [26, 'faintAttack'], [32, 'covet'], [38, 'aerialAce'], [44, 'snatch'], [50, 'drillPeck']],
      tms: [], dex: [['זרזיר', 0.3, 1.4, 'מסתובב בפסגת מצדה ומחכה\nשמישהו יוציא חטיף. הכנפיים\nהכתומות שלו מסנוורות.'],
        ['גנב', 0.8, 12, 'חוטף תיקים, כובעים וחטיפים\nמתיירים, ושומר הכל בשק.\nאף אחד לא יודע איפה הקן.']] },
    { key: 'date', slots: [298, 299], names: ['תמרון', 'דקלאי'], evo: [32],
      types: [['grass', 'ground'], ['grass', 'ground']], abil: [['chlorophyll'], ['chlorophyll']], egg: [7, 7], color: 5, float: [0, 0],
      catch: [190, 75], exp: [60, 165], gender: 127, growth: 3,
      stats: [[55, 55, 60, 30, 50, 50], [90, 90, 95, 40, 75, 80]], ev: [[0, 0, 1, 0, 0, 0], [0, 0, 2, 0, 0, 0]],
      learn: [[1, 'absorb'], [1, 'growth'], [6, 'sandAttack'], [10, 'razorLeaf'], [15, 'mudSlap'], [20, 'magicalLeaf'], [25, 'bulletSeed'], [30, 'megaDrain'], [36, 'dig'], [42, 'solarBeam'], [48, 'earthquake']],
      tms: [], dex: [['תמר', 0.6, 12, 'עץ תמר קטן מבקעת הירדן.\nבקיץ צומח לו אשכול תמרים,\nוהוא שומר אותו בקנאות.'],
        ['דקל', 2.4, 150, 'השורשים שלו מגיעים עמוק\nלמים מתחת למדבר. התמרים\nשלו הכי מתוקים בארץ.']] },
    { key: 'tilapia', slots: [323, 324], names: ['אמנונון', 'מפלסון'], evo: [33],
      types: [['water'], ['water']], abil: [['swiftSwim', 'waterVeil'], ['swiftSwim', 'waterVeil']], egg: [12, 12], color: 7, float: [6, 6],
      catch: [190, 75], exp: [61, 170], gender: 127, growth: 0,
      stats: [[50, 45, 50, 55, 50, 50], [85, 70, 85, 75, 80, 85]], ev: [[1, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0]],
      learn: [[1, 'tackle'], [1, 'waterSport'], [6, 'waterGun'], [11, 'bubble'], [16, 'rainDance'], [21, 'bubbleBeam'], [27, 'amnesia'], [33, 'waterPulse'], [39, 'rest'], [45, 'surf'], [52, 'hydroPump']],
      tms: [], dex: [['אמנון', 0.4, 3, 'הדג הכי מפורסם בכנרת.\nהדייגים בטבריה אומרים שהוא\nמבין עברית.'],
        ['מפלס', 1.3, 36, 'הקו על הגוף שלו עולה ויורד\nכמו מפלס הכנרת. כשהקו נמוך,\nכל הארץ דואגת.']] },
    { key: 'olive', slots: [344, 345], names: ['זיתון', 'זיתן'], evo: [34],
      types: [['grass', 'rock'], ['grass', 'rock']], abil: [['sturdy', 'chlorophyll'], ['sturdy', 'chlorophyll']], egg: [7, 10], color: 7, float: [0, 0],
      catch: [190, 75], exp: [60, 170], gender: 127, growth: 3,
      stats: [[55, 50, 70, 25, 45, 55], [85, 85, 110, 35, 70, 95]], ev: [[0, 0, 1, 0, 0, 0], [0, 0, 2, 0, 0, 0]],
      learn: [[1, 'absorb'], [1, 'harden'], [6, 'leechSeed'], [11, 'rockThrow'], [16, 'razorLeaf'], [21, 'ingrain'], [27, 'rockTomb'], [33, 'gigaDrain'], [39, 'ancientPower'], [45, 'rockSlide'], [52, 'synthesis']],
      tms: [], dex: [['זית', 0.7, 30, 'שתיל של עץ זית מגבעות הגליל.\nהוא זז רק בלילה, ולאט מאוד.'],
        ['זית עתיק', 3.0, 400, 'עץ זית בן אלפי שנים. הפנים\nבגזע שלו זוכרות את כל מי\nשישב בצל שלו.']] },
    { key: 'boar', slots: [351, 352], names: ['בריזיר', 'כרמלזיר'], evo: [34],
      types: [['normal', 'ground'], ['normal', 'ground']], abil: [['thickFat', 'pickup'], ['thickFat', 'pickup']], egg: [5, 5], color: 5, float: [0, 0],
      catch: [190, 75], exp: [58, 168], gender: 127, growth: 0,
      stats: [[55, 65, 50, 45, 30, 40], [90, 105, 85, 70, 45, 65]], ev: [[0, 1, 0, 0, 0, 0], [0, 2, 0, 0, 0, 0]],
      learn: [[1, 'tackle'], [1, 'tailWhip'], [6, 'mudSlap'], [11, 'headbutt'], [16, 'hornAttack'], [21, 'takeDown'], [27, 'dig'], [33, 'thrash'], [40, 'earthquake'], [47, 'doubleEdge']],
      tms: [], dex: [['חזיר בר', 0.6, 25, 'יורד מהכרמל בלילה ומחטט\nבפחים של חיפה. התושבים כבר\nהתרגלו אליו.'],
        ['חזיר בר', 1.4, 120, 'הניבים שלו הופכים פח זבל\nבמכה אחת. בשכונות בחיפה\nהוא נחשב לשכן ותיק.']] },
    { key: 'cat', slots: [315, 316], names: ['פחתול', 'שליט הפחים'], evo: [36],
      types: [['normal', 'dark'], ['normal', 'dark']], abil: [['pickup', 'intimidate'], ['intimidate', 'pickup']], egg: [5, 5], color: 5, float: [0, 0],
      catch: [190, 75], exp: [55, 165], gender: 127, growth: 4,
      stats: [[45, 55, 40, 65, 35, 40], [75, 95, 65, 105, 55, 70]], ev: [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 0, 0]],
      learn: [[1, 'scratch'], [1, 'growl'], [6, 'bite'], [10, 'fakeOut'], [15, 'furySwipes'], [21, 'faintAttack'], [27, 'screech'], [33, 'slash'], [40, 'taunt'], [47, 'crunch']],
      tms: [], dex: [['חתול רחוב', 0.4, 4, 'חתול רחוב ישראלי. הוא מגיע\nלכל פח בשכונה לפני משאית\nהזבל.'],
        ['מלך הפחים', 1.2, 30, 'כל חתולי הרחוב בשכונה עובדים\nבשבילו. הפח הכי גבוה הוא\nהכיסא שלו.']] },
    { key: 'cham', slots: [317, 386, 387], names: ['זיקיתון', 'קשתון', 'קשתית'],
      types: [['normal'], ['normal', 'water'], ['normal', 'psychic']], abil: [['colorChange'], ['colorChange'], ['colorChange']], egg: [5, 5], color: 9, float: [0, 0, 0],
      catch: [190, 75, 75], exp: [60, 170, 170], genders: [127, 0, 254], growth: 4,
      stats: [[50, 45, 45, 55, 50, 55], [80, 85, 75, 85, 80, 75], [75, 60, 70, 90, 100, 85]], ev: [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 0, 0], [0, 0, 0, 1, 1, 0]],
      // a stone each: the Sun Stone (93) for the male form, the Moon Stone (94) for the female form (renamed stones and the
      // one-gender rule come with the code patch)
      evos: [[{ method: 7, param: 93, target: 386 }, { method: 7, param: 94, target: 387 }], [], []],
      learnBy: [
        [[1, 'tackle'], [1, 'tailWhip'], [5, 'bind'], [9, 'swift'], [14, 'camouflage'], [19, 'waterGun'], [24, 'psybeam'], [30, 'faintAttack'], [36, 'slash']],
        [[1, 'tackle'], [1, 'bind'], [1, 'waterGun'], [1, 'swift'], [30, 'waterPulse'], [36, 'slash'], [42, 'surf'], [48, 'doubleEdge'], [55, 'hydroPump']],
        [[1, 'tackle'], [1, 'bind'], [1, 'psybeam'], [1, 'swift'], [30, 'confusion'], [36, 'calmMind'], [42, 'psychic'], [48, 'amnesia'], [55, 'rest']]],
      tms: [], dex: [['זיקית', 0.4, 3, 'העור שלו מחליף את כל צבעי\nהקשת לפי מצב הרוח. אין שני\nזיקיתונים עם אותם צבעים.'],
        ['זיקית', 1.3, 26, 'הרעמה שלו בכל צבעי הקשת.\nבכל יוני הוא מוביל את\nהחגיגות בחוף תל אביב.'],
        ['זיקית', 1.2, 22, 'הסנפיר השקוף שלה מפזר אור\nבכל צבעי הקשת. כולם עוצרים\nלהסתכל כשהיא עוברת.']] },
    { key: 'lion', slots: [337, 338], names: ['אריון', 'אריאבן'], evo: [40],
      types: [['rock', 'normal'], ['rock', 'normal']], abil: [['intimidate', 'rockHead'], ['intimidate', 'rockHead']], egg: [5, 10], color: 2, float: [0, 0],
      catch: [120, 45], exp: [66, 196], gender: 127, growth: 5,
      stats: [[60, 65, 65, 40, 40, 50], [95, 110, 110, 60, 60, 85]], ev: [[0, 0, 1, 0, 0, 0], [0, 1, 2, 0, 0, 0]],
      learn: [[1, 'tackle'], [1, 'leer'], [6, 'roar'], [11, 'rockThrow'], [16, 'bite'], [21, 'headbutt'], [27, 'rockTomb'], [33, 'crunch'], [39, 'rockSlide'], [45, 'takeDown'], [51, 'ancientPower'], [58, 'doubleEdge']],
      tms: [], dex: [['אריה', 0.8, 60, 'גור אריה מאבן ירושלמית.\nבלילה הוא שומר על החומות\nושואג על הכוכבים.'],
        ['אריה', 1.9, 380, 'האריה מסמל העיר. אומרים שכל\nעוד הוא עומד על החומה,\nירושלים תהיה שלמה.']] },
    { key: 'fennec', slots: [288, 289], names: ['שועלון', 'שועליש'], evo: [28],
      types: [['fire'], ['fire']], abil: [['flashFire', 'runAway'], ['flashFire', 'runAway']], egg: [5, 5], color: 2, float: [0, 0],
      catch: [190, 75], exp: [60, 165], gender: 127, growth: 0,
      stats: [[45, 50, 40, 70, 55, 40], [70, 80, 60, 105, 90, 65]], ev: [[0, 0, 0, 1, 0, 0], [0, 0, 0, 2, 0, 0]],
      learn: [[1, 'scratch'], [1, 'tailWhip'], [5, 'ember'], [9, 'quickAttack'], [14, 'bite'], [19, 'fireSpin'], [25, 'agility'], [31, 'flamethrower'], [38, 'willOWisp'], [45, 'fireBlast'], [52, 'overheat']],
      tms: [], dex: [['פנק', 0.4, 2, 'שועל מדבר קטן. האוזניים\nהגדולות שלו שומעות חיפושית\nזוחלת מתחת לחול.'],
        ['שועל אש', 1.0, 15, 'בלילות קרים במדבר האוזניים\nשלו בוערות ומחממות את כל\nהגורים סביבו.']] },
    { key: 'scorp', slots: [390, 391], names: ['עקרבון', 'עקרבן'], evo: [30],
      types: [['poison', 'ground'], ['poison', 'ground']], abil: [['poisonPoint'], ['poisonPoint']], egg: [3, 3], color: 4, float: [0, 0],
      catch: [190, 75], exp: [58, 165], gender: 127, growth: 0,
      stats: [[45, 60, 60, 45, 30, 45], [70, 95, 95, 70, 50, 75]], ev: [[0, 0, 1, 0, 0, 0], [0, 1, 1, 0, 0, 0]],
      learn: [[1, 'poisonSting'], [1, 'harden'], [6, 'sandAttack'], [10, 'furyCutter'], [15, 'mudSlap'], [20, 'pinMissile'], [26, 'toxic'], [32, 'slash'], [38, 'sludgeBomb'], [44, 'swordsDance'], [50, 'earthquake']],
      tms: [], dex: [['עקרב', 0.3, 2, 'מתחבא מתחת לאבנים בנגב ביום,\nויוצא לצוד בלילה. כדאי\nלנער נעליים בבוקר.'],
        ['עקרב', 1.1, 32, 'השריון השחור שלו מבריק\nבאור הירח. העוקץ שלו יכול\nלהפיל גמל.']] },
    { key: 'fly', slots: [290, 292], names: ['פרפרון', 'פרפרים'], evo: [10],
      types: [['bug'], ['bug', 'flying']], abil: [['shieldDust'], ['compoundEyes']], egg: [3, 3], color: 3, float: [0, 8],
      catch: [255, 45], exp: [54, 160], gender: 127, growth: 0,
      stats: [[45, 30, 35, 45, 20, 25], [65, 45, 50, 90, 90, 70]], ev: [[1, 0, 0, 0, 0, 0], [0, 0, 0, 1, 2, 0]],
      learnBy: [
        [[1, 'tackle'], [1, 'stringShot'], [7, 'harden']],
        [[1, 'gust'], [10, 'confusion'], [13, 'poisonPowder'], [14, 'stunSpore'], [15, 'sleepPowder'], [18, 'supersonic'], [23, 'silverWind'], [28, 'psybeam'], [34, 'psychic'], [40, 'gigaDrain']]],
      tms: [], dex: [['זחל', 0.3, 3, 'זוחל על העלים בגליל ואוכל\nבלי הפסקה. אחרי כמה ימים\nהוא מתעטף בגולם.'],
        ['פרפר', 1.0, 3, 'הכנפיים שלו בצבע של עלי\nאביב. באביב, להקות שלו\nממלאות את השמיים.']] },
  ];
  const evByte = ev => ev[0] | (ev[1] << 2) | (ev[2] << 4) | (ev[3] << 6) | (ev[4] << 8) | (ev[5] << 10);
  const enc = s => Charmap.encode(s, { rtl: App.settings.rtl });
  const px = a => Uint8Array.from(a);
  const report = [];
  // the five legendaries of the main story: one stage each, no gender, hard to catch
  const leg = (key, slot, name, types, abil, color, float, stats, ev, learn, dex) => ({ key, slots: [slot], names: [name], types: [types], abil: [abil], egg: [15, 15], color, float: [float],
    catch: [3], exp: [220], gender: 255, growth: 5, stats: [stats], ev: [ev], learn, tms: [], dex: [dex] });
  const F4 = [
    leg('tsedek', 401, 'צדקון', ['rock', 'flying'], ['rockHead', 'keenEye'], 5, 0, [90, 115, 105, 90, 80, 100], [0, 1, 2, 0, 0, 0],
      [[1, 'rockThrow'], [1, 'leer'], [10, 'gust'], [20, 'rockTomb'], [30, 'ancientPower'], [40, 'rockSlide'], [50, 'aerialAce'], [60, 'roar'], [70, 'skyAttack']],
      ['שומר המגדל', 3.0, 520, 'נבנה מאבני המצודה העתיקה\nבמגדל צדק. הוא שומר על\nמעיינות הירקון כבר מאות שנים.']),
    leg('sunrise', 408, 'זריחון', ['fire', 'rock'], ['flashFire'], 0, 0, [85, 110, 90, 105, 105, 85], [0, 1, 0, 1, 1, 0],
      [[1, 'ember'], [1, 'rockThrow'], [10, 'hornAttack'], [20, 'fireSpin'], [30, 'rockTomb'], [40, 'flamethrower'], [50, 'rockSlide'], [60, 'sunnyDay'], [70, 'overheat']],
      ['זריחה', 1.9, 210, 'הקרניים שלו זוהרות בצבעי\nהזריחה מעל ים המלח. רואים\nאותו רק בפסגת מצדה עם שחר.']),
    leg('ammon', 403, 'אמוניטון', ['rock', 'psychic'], ['levitate'], 6, 8, [80, 70, 115, 75, 130, 110], [0, 0, 1, 0, 2, 0],
      [[1, 'confusion'], [1, 'rockThrow'], [10, 'ancientPower'], [20, 'rockTomb'], [30, 'psychic'], [40, 'cosmicPower'], [50, 'rockSlide'], [60, 'futureSight'], [70, 'amnesia']],
      ['אמוניט', 2.2, 450, 'ישן אלפי שנים בקיר האמוניטים\nבמכתש רמון. מתעורר רק בלילות\nשבהם רואים את כל הכוכבים.']),
    leg('salt', 402, 'מלחיתן', ['water', 'rock'], ['clearBody'], 8, 10, [110, 90, 110, 60, 100, 110], [2, 0, 1, 0, 0, 0],
      [[1, 'waterGun'], [1, 'rockThrow'], [10, 'bubbleBeam'], [20, 'rockTomb'], [30, 'surf'], [40, 'rockSlide'], [50, 'amnesia'], [60, 'waterSpout'], [70, 'sheerCold']],
      ['לווייתן מלח', 6.0, 900, 'עשוי גבישי מלח, וצף בלי מאמץ\nבמים הכי מלוחים בעולם. עמודי\nהמלח בים הם הסנפירים שלו.']),
    leg('crane', 407, 'עגורית', ['grass', 'flying'], ['naturalCure'], 7, 10, [90, 100, 80, 115, 100, 95], [0, 0, 0, 2, 1, 0],
      [[1, 'gust'], [1, 'absorb'], [10, 'razorLeaf'], [20, 'aerialAce'], [30, 'gigaDrain'], [40, 'aromatherapy'], [50, 'leafBlade'], [60, 'skyAttack'], [70, 'synthesis']],
      ['מלכת עגורים', 2.4, 60, 'מובילה את נדידת העגורים\nהגדולה בכל סתיו. הלהקה\nנוחתת בחולה רק כשהיא מרשה.']),
  ];
  const LIST = which === 'regional' ? F2 : which === 'more' ? F3 : which === 'legends' ? F4 : F;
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
      d[16] = f.genders ? f.genders[i] : f.gender ?? 31; d[17] = 20; d[18] = 70; d[19] = f.growth ?? 3; d[20] = f.egg[0]; d[21] = f.egg[1];
      d[22] = AB[f.abil[i][0]]; d[23] = AB[f.abil[i][1] || f.abil[i][0]]; d[24] = 0; d[25] = f.color;
      r.write(b, d);
      // learnBy: each slot its own list (a family that splits in two); otherwise one list for the line
      A.writeLearnset(sp, f.learnBy ? f.learnBy[i].map(([l, m]) => ({ lvl: l, move: MV[m] })) : moves(f.learn, st));
      A.writeEvolutions(sp, f.evos ? f.evos[i] : i < f.slots.length - 1 ? [{ method: 4, param: (f.evo || [16, 36])[i], target: f.slots[i + 1] }] : []);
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
