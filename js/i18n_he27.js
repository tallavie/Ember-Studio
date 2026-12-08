// Hebrew interface, part 27: the boards of all of them: Pokémon, trainers, items and shops (see js/i18n.js).
'use strict';
Object.assign(I18N.dicts.he, {
  // the bands
  'Kanto': 'קאנטו', 'Johto': 'ג׳וטו', 'Hoenn': 'הואן', 'Others': 'אחרים',
  'families that start at {r}': 'משפחות שמתחילות ב־{r}', 'families with no Pokédex number up to 386': 'משפחות בלי מספר פוקידקס עד 386',
  '{f} families, {n} Pokémon': '{f} משפחות, {n} פוקימונים',
  // the callout
  '1 thing to check': 'דבר אחד לבדוק', '{n} things to check': '{n} דברים לבדוק',
  'Click a Pokémon to open its board': 'לחיצה על פוקימון פותחת את הלוח שלו',
  '1 note the game came with': 'הערה אחת שהמשחק הגיע איתה', '{n} notes the game came with': '{n} הערות שהמשחק הגיע איתן',
  'Game check lists them as notes': 'בדיקת המשחק מציגה אותן כהערות', 'Something to check: point at it': 'יש מה לבדוק: הצביעו עליו',
  // Search
  'fly the board to it': 'מעבירים את הלוח אליו',
  // Game check
  'the game came like this': 'המשחק הגיע כך',
  // the context pill
  'Highlight': 'הדגשה', 'Light up some Pokémon, dim the rest': 'להאיר חלק מהפוקימונים ולעמעם את השאר', 'Nothing': 'כלום',
  'Starters & gift Pokémon': 'התחלתיים ופוקימוני מתנה',
  'Find a Pokémon: its name or number (Enter opens the first)': 'חיפוש פוקימון לפי שם או מספר (Enter פותח את הראשון)',
  'change who gives which Pokémon': 'לשנות מי נותן איזה פוקימון', 'where they stand and at what level': 'איפה הם עומדים ובאיזו רמה',
  'a step-by-step wizard': 'אשף צעד אחר צעד',
  '{n} Pokémon in {f} families': '{n} פוקימונים ב־{f} משפחות', '{n} Pokémon in 1 family': '{n} פוקימונים במשפחה אחת',
  // the ladder
  'Every Pokémon of the game, in families': 'כל הפוקימונים של המשחק, במשפחות', 'Every field of the Pokémon you opened last': 'כל השדות של הפוקימון שפתחת אחרון',
  // found by the Hebrew pass: words that were put together before they were looked up
  'Hebrew glyphs in font: {f}': 'אותיות עבריות בגופן: {f}', 'Hebrew glyphs written to {f}': 'האותיות העבריות נכתבו לגופן {f}',
  'glyphs at {at}': 'אותיות ב־{at}', 'Normal copy': 'רגיל (עותק)', 'Naming-screen keyboard': 'המקלדת של מסך מתן השם', 'badge {n}': 'תג {n}', 'Block': 'בלוק',
  'Layout shared with {n} other map(s): resizing gives this map its own copy': 'הפריסה משותפת עם עוד {n} מפות: שינוי גודל ייתן למפה הזו עותק משלה',
  // the guide's History picture: the name of its snapshot
  'Before the gyms': 'לפני המכונים',
  'runs when var {v} = {n}': 'רץ כשהמשתנה {v} = {n}', 'World view (all connected maps)': 'תצוגת עולם (כל המפות המחוברות)',
  // the new-map form of the world view: the name a new map gets when none is typed
  'Name in the game': 'שם במשחק', 'NEW TOWN': 'עיר חדשה', 'NEW ROUTE': 'דרך חדשה',
  // a trainer met more than once (js/trboard.js)
  'Every time you meet them': 'כל הפעמים שפוגשים אותם', '{n} battles': '{n} קרבות', 'Their starter': 'הפוקימון ההתחלתי שלהם', 'Rematch': 'קרב חוזר',
  "The battle starts from the map's story (a step on a spot, or after a talk), not from a person standing there.": 'הקרב מתחיל מהעלילה של המפה (צעד על משבצת, או אחרי שיחה), ולא מאדם שעומד שם.',
  // the edge of the History / Check panel
  'Drag to make it wider or narrower · double-click: the usual width': 'גררו כדי להרחיב או לצמצם · לחיצה כפולה: הרוחב הרגיל',
  // the board of all trainers
  '{n} trainers': '{n} מאמנים', '1 trainer': 'מאמן אחד', 'First battle': 'הקרב הראשון', 'Last battle': 'הקרב האחרון', '{n} versions': '{n} גרסאות',
  'Up to level {n}': 'עד רמה {n}', 'Above level {n}': 'מעל רמה {n}', 'After the last badge': 'אחרי התג האחרון', 'Not on any map': 'לא באף מפה',
  'No map starts their battle, as far as the program can read': 'אף מפה לא מתחילה את הקרב שלהם, ככל שהתוכנה יכולה לקרוא',
  'No name: room for a new trainer': 'בלי שם: מקום למאמן חדש', 'Free slot #{n}: click to make a new trainer here': 'מקום פנוי #{n}: לחיצה יוצרת כאן מאמן חדש',
  'Click to open their board': 'לחיצה פותחת את הלוח שלהם',
  'Find a trainer: name, class, number or map (Enter opens the first)': 'חיפוש מאמן: שם, מחלקה, מספר או מפה (Enter פותח את הראשון)',
  'The board of the trainer you opened last': 'הלוח של המאמן שפתחת אחרון', 'Every field of the trainer you opened last': 'כל השדות של המאמן שפתחת אחרון',

  // Things › Items & shops: all the items (js/itemsboard.js) and all the shops (js/shopsboard.js)
  'All items': 'כל החפצים', 'Every item of the game, by pocket': 'כל החפצים של המשחק, לפי כיס', 'Every shop of the game, by town': 'כל החנויות של המשחק, לפי עיר',
  'The item you opened last': 'החפץ שפתחת אחרון', 'The shop you opened last': 'החנות שפתחת אחרונה', 'every item in a list': 'כל החפצים ברשימה',
  '1 item': 'חפץ אחד', '1 shop': 'חנות אחת', '{n} shops': '{n} חנויות', '{t} places · {n} shops': '{t} מקומות · {n} חנויות',
  'Medicine': 'תרופות', 'Evolution stones': 'אבני התפתחות', 'Held by Pokémon': 'פוקימון מחזיק בהם', 'Other items': 'חפצים אחרים', 'No pocket': 'בלי כיס',
  'Light up some items, dim the rest': 'להאיר חלק מהחפצים ולעמעם את השאר', 'Sold in shops': 'נמכרים בחנויות', 'Lying on the maps': 'מונחים על המפות',
  'Given in the story': 'ניתן בעלילה', 'None of these': 'אף אחד מאלה',
  'Name or #…': 'שם או #…', 'Find an item: its name or number (Enter opens the first)': 'חיפוש חפץ: שם או מספר (Enter פותח את הראשון)',
  'Find the shops of a town, or the shops that sell an item (Enter opens the first)': 'חיפוש החנויות של עיר, או החנויות שמוכרות חפץ (Enter פותח את הראשונה)',
  'No price': 'בלי מחיר', 'Teaches {move}': 'מלמד את {move}', 'Lying on': 'מונח ב', 'Given on': 'ניתן ב', '1 hidden': 'אחד מוסתר', '{n} hidden': '{n} מוסתרים',
  'Not in a shop, not lying on a map, and no script the program can read gives it': 'לא בחנות, לא מונח על מפה, ואף סקריפט שהתוכנה יודעת לקרוא לא נותן אותו',
  'Click to open it': 'לחיצה פותחת אותו', 'Click to open the shop': 'לחיצה פותחת את החנות',
  'In the order of the story': 'לפי סדר העלילה', 'From the cheapest shelf to the dearest': 'מהמדף הזול ביותר ליקר ביותר',
});
