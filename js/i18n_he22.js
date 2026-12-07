// Hebrew interface, part 22: the board (js/board.js) and Cast › Pokémon as a board (js/monboard.js)
// (see js/i18n.js).
'use strict';
Object.assign(I18N.dicts.he, {
  // the board, the ladder, menus
  'Board': 'לוח', 'All Pokémon': 'כל הפוקימונים', 'Family': 'משפחה', 'Editor': 'עורך', 'Every Pokémon in a table': 'כל הפוקימונים בטבלה',
  'Every field of this Pokémon': 'כל השדות של הפוקימון הזה', 'The board of the Pokémon you opened last': 'הלוח של הפוקימון שפתחת אחרון', 'Zoom out': 'התרחקות', 'Zoom in': 'התקרבות', 'Not built yet': 'עוד לא נבנה', 'Nothing matches': 'אין התאמות',
  // the node
  'Click to change': 'לחיצה לשינוי', 'Click to rename': 'לחיצה לשינוי השם', 'Name {a}': 'שם {a}', 'One type only': 'סוג אחד בלבד', 'Change the type': 'שינוי הסוג',
  'Add a second type': 'הוספת סוג שני', 'More': 'עוד', 'Full editor': 'העורך המלא', 'every field, TMs & HMs, animation': 'כל השדות, TM ו־HM, הנפשה',
  'Start from template…': 'להתחיל מתבנית…', 'Show on the world map': 'הצגה על מפת העולם', 'The one before': 'הקודם', 'The next one': 'הבא',
  'Test in battle': 'בדיקה בקרב', 'History of this Pokémon': 'ההיסטוריה של הפוקימון',
  // Basics
  'Drag to change': 'גרירה לשינוי', '≈{n} is usual for {what}': '≈{n} רגיל ל{what}',
  'a first stage': 'שלב ראשון', 'a second stage': 'שלב שני', 'a third stage': 'שלב שלישי',
  'a first stage that does not evolve': 'שלב ראשון שלא מתפתח', 'a second stage that does not evolve': 'שלב שני שלא מתפתח', 'a third stage that does not evolve': 'שלב שלישי שלא מתפתח',
  'Change the ability': 'שינוי היכולת', 'like a legendary': 'כמו אגדי', 'hard to catch': 'קשה לתפוס', 'medium': 'בינוני', 'common': 'נפוץ', 'very easy': 'קל מאוד',
  'growth, eggs, gender, EXP, held items': 'גדילה, ביצים, מין, ניסיון, חפצים מוחזקים',
  'Stat total {t} is much higher than similar Pokémon (≈{avg}).': 'סך הנתונים {t} גבוה בהרבה מפוקימונים דומים (≈{avg}).',
  'Stat total {t} is much lower than similar Pokémon (≈{avg}).': 'סך הנתונים {t} נמוך בהרבה מפוקימונים דומים (≈{avg}).',
  // Moves
  'The game keeps only the last 4 moves of level 1: this one is dropped': 'המשחק שומר רק את 4 המהלכים האחרונים של רמה 1: המהלך הזה נשמט',
  'Change the move': 'שינוי המהלך', '{move} removed': '{move} הוסר', 'Add a move': 'הוספת מהלך', '{move} added': '{move} נוסף', '{n} by level': '{n} לפי רמה',
  'No moves by level.': 'אין מהלכים לפי רמה.', 'TMs and HMs': 'TM ו־HM',
  // Family
  'Open its board': 'פתיחת הלוח שלו', 'The level it evolves at': 'הרמה שבה הוא מתפתח', 'evolves at level {a}': 'מתפתח ברמה {a}', 'Add an evolution': 'הוספת התפתחות',
  'Does not evolve': 'לא מתפתח', 'Evolution line': 'קו ההתפתחות', 'Friendship': 'חברות', 'Trade': 'החלפה', 'Beauty': 'יופי',
  'Evolves at level {n} but appears in the wild from level {m} ({where}).': 'מתפתח ברמה {n} אבל מופיע בטבע כבר מרמה {m} ({where}).',
  // Appears in
  'Appears in': 'איפה הוא מופיע', 'Wild areas': 'אזורי טבע', 'Gifts & fixed battles': 'מתנות וקרבות קבועים', 'In the wild in {n} places': 'בטבע ב־{n} מקומות',
  'Not in the wild.': 'לא נמצא בטבע.', 'Evolves from': 'מתפתח מ־', 'at level {n}': 'ברמה {n}',
  // Pokédex
  'No. {n}': 'מס׳ {n}', 'No Pokédex entry for this Pokémon.': 'אין לפוקימון הזה ערך בפוקידקס.', 'Category': 'קטגוריה', 'Height (m)': 'גובה (מ׳)', 'Weight (kg)': 'משקל (ק״ג)',
  'Height': 'גובה', 'Weight': 'משקל', 'Too long (max 11)': 'ארוך מדי (עד 11)', 'Click to change (Ctrl+Enter keeps it)': 'לחיצה לשינוי (Ctrl+Enter שומר)', 'Pokédex entry': 'הערך בפוקידקס',
  // Pictures
  'Pixel editor': 'עורך הפיקסלים', 'The menu icon (in the full editor)': 'אייקון התפריט (בעורך המלא)',
});
