// Hebrew interface of Ember Studio DS (ds.html). The English text is the key (see js/i18n.js).
'use strict';
Object.assign(I18N.dicts.he, {
  // the bar
  'Preview': 'טרום-גרסה', 'Open a game': 'פתיחת משחק', 'Download as .nds': 'הורדה כ-‎.nds', 'Language': 'שפה',
  'Undo': 'ביטול', 'Redo': 'חזרה', 'Undo (Ctrl+Z)': 'ביטול (Ctrl+Z)', 'Redo (Ctrl+Y)': 'חזרה (Ctrl+Y)', 'Undone': 'בוטל', 'Redone': 'הוחזר',
  'Pokémon': 'פוקימונים', 'Moves': 'מהלכים', 'Trainers': 'מאמנים', 'Wild Pokémon': 'פוקימוני בר', 'Text': 'טקסט',
  '{n} files changed': '{n} קבצים השתנו', 'Find…': 'חיפוש…', 'Error': 'שגיאה', 'Yes': 'כן', 'Cancel': 'ביטול',
  // start
  'Ember Studio for DS games': 'Ember Studio למשחקי DS',
  'Edit Pokémon, moves, trainers, wild Pokémon and all the text of the Gen 4 DS games. Every change can be undone, and "Download as .nds" writes a new game file: your ROM is never changed.':
    'עריכת פוקימונים, מהלכים, מאמנים, פוקימוני בר וכל הטקסט של משחקי הדור הרביעי ב-DS. כל שינוי אפשר לבטל, ו"הורדה כ-‎.nds" כותבת קובץ משחק חדש: הרום שלכם לא משתנה אף פעם.',
  'Drop a DS ROM here, or': 'גררו לכאן רום של DS, או', 'English (US) versions. The ROM stays on your computer.': 'הגרסאות באנגלית (ארה״ב). הרום נשאר במחשב שלכם.',
  'Preview: the games this version writes were checked byte by byte (everything you did not change stays exactly the same), but not yet played in a DS emulator. Keep a copy of your ROM and test your game before you share it.':
    'טרום-גרסה: המשחקים שהגרסה הזאת כותבת נבדקו בית אחר בית (כל מה שלא שיניתם נשאר בדיוק אותו דבר), אבל עוד לא שוחקו באמולטור DS. שמרו עותק של הרום ובדקו את המשחק לפני שאתם משתפים אותו.',
  'Not in this version yet': 'עוד לא בגרסה הזאת',
  'Maps, scripts, pictures, music, the starters and TM lists (they live in the game code), Hebrew inside the game, and playing from the editor.':
    'מפות, סקריפטים, תמונות, מוזיקה, פוקימוני הפתיחה ורשימות ה-TM (הם נמצאים בקוד המשחק), עברית בתוך המשחק, ומשחק ישר מהעורך.',
  // opening and saving
  'Opening…': 'פותח…', 'Building the game…': 'בונה את המשחק…', 'Writing…': 'כותב…', '{game} is open': '{game} פתוח',
  'Close this game? Changes you did not download are lost.': 'לסגור את המשחק? שינויים שלא הורדתם יאבדו.',
  'Choose another name: the original game is never overwritten.': 'בחרו שם אחר: המשחק המקורי לא נדרס אף פעם.',
  'Saved {file}': 'נשמר {file}', '{n} file(s) grew and moved to the free space at the end of the game': '{n} קבצים גדלו ועברו לשטח הפנוי בסוף המשחק',
  'This ROM differs from the original game in: {w}. Check what you see before you change it.': 'הרום הזה שונה מהמשחק המקורי ב: {w}. בדקו את מה שמוצג לפני שמשנים.',
  'Switching the language reloads the editor, and changes you did not download are lost. Continue?': 'החלפת שפה טוענת את העורך מחדש, ושינויים שלא הורדתם יאבדו. להמשיך?',
  // errors from the game files
  'This is not Pokémon Platinum, HeartGold or SoulSilver (header code {code}). Ember Studio DS knows these three for now.': 'זה לא Pokémon Platinum,‏ HeartGold או SoulSilver. כרגע Ember Studio DS מכיר את שלושת אלה.',
  'Not a DS ROM: too small': 'זה לא רום של DS: הקובץ קטן מדי', 'Not a DS ROM: the file tables are outside the image': 'זה לא רום של DS: טבלאות הקבצים מחוץ לקובץ',
  '7 evolutions at most': '7 אבולוציות לכל היותר',
  // Pokémon
  'name': 'שם', 'Base stats': 'נתוני בסיס', 'Total': 'סך הכול', 'HP': 'HP', 'Attack': 'התקפה', 'Defense': 'הגנה', 'Sp. Atk': 'התקפה מיוחדת', 'Sp. Def': 'הגנה מיוחדת', 'Speed': 'מהירות',
  'Basics': 'בסיס', 'Type 1': 'סוג 1', 'Type 2': 'סוג 2', 'Ability 1': 'יכולת 1', 'Ability 2': 'יכולת 2', 'Held item (50%)': 'חפץ מוחזק (50%)', 'Held item (5%)': 'חפץ מוחזק (5%)',
  'type': 'סוג', 'ability': 'יכולת', 'held item': 'חפץ מוחזק', 'gender': 'מין', 'growth': 'גדילה', 'friendship': 'חברות', 'egg cycles': 'מחזורי ביצה', 'egg group': 'קבוצת ביצים',
  'catch rate': 'סיכוי תפיסה', 'base experience': 'ניסיון בסיס', 'flee rate': 'סיכוי בריחה', 'effort points': 'נקודות מאמץ',
  'Catching and growing': 'תפיסה וגדילה', 'Catch rate': 'סיכוי תפיסה', 'Base experience': 'ניסיון בסיס', 'Growth': 'גדילה', 'Gender': 'מין', 'Friendship': 'חברות',
  'Egg cycles': 'מחזורי ביצה', 'Egg group 1': 'קבוצת ביצים 1', 'Egg group 2': 'קבוצת ביצים 2', 'Safari flee rate': 'סיכוי בריחה בספארי',
  'Effort points it gives (0–3)': 'נקודות מאמץ שהוא נותן (0–3)',
  'Always male': 'תמיד זכר', '7 male : 1 female': '7 זכרים : נקבה 1', '3 male : 1 female': '3 זכרים : נקבה 1', '1 male : 1 female': 'זכר 1 : נקבה 1',
  '1 male : 3 female': 'זכר 1 : 3 נקבות', '1 male : 7 female': 'זכר 1 : 7 נקבות', 'Always female': 'תמיד נקבה', 'No gender': 'בלי מין',
  'Medium Fast': 'בינונית-מהירה', 'Erratic': 'לא סדירה', 'Fluctuating': 'משתנה', 'Medium Slow': 'בינונית-איטית', 'Fast': 'מהירה', 'Slow': 'איטית',
  'Monster': 'מפלצת', 'Water 1': 'מים 1', 'Bug': 'חרק', 'Flying': 'מעופף', 'Field': 'שדה', 'Fairy': 'פיה', 'Grass': 'עשב', 'Human-Like': 'דמוי אדם', 'Water 3': 'מים 3',
  'Mineral': 'מינרל', 'Amorphous': 'חסר צורה', 'Water 2': 'מים 2', 'Ditto': 'דיטו', 'Dragon': 'דרקון', 'Undiscovered': 'לא ידוע',
  'Evolutions': 'אבולוציות', 'How': 'איך', 'Needs': 'צריך', 'Becomes': 'הופך ל', 'Remove': 'הסרה', 'Does not evolve.': 'לא מתפתח.', 'Add an evolution': 'הוספת אבולוציה',
  'evolution': 'אבולוציה', 'evolution removed': 'אבולוציה הוסרה', 'evolution added': 'אבולוציה נוספה',
  'Friendship, day': 'חברות, ביום', 'Friendship, night': 'חברות, בלילה', 'Level': 'רמה', 'Trade': 'החלפה', 'Trade holding': 'החלפה כשהוא מחזיק', 'Use item': 'שימוש בחפץ',
  'Level, Atk > Def': 'רמה, התקפה > הגנה', 'Level, Atk = Def': 'רמה, התקפה = הגנה', 'Level, Atk < Def': 'רמה, התקפה < הגנה', 'Level, personality 1': 'רמה, אישיות 1', 'Level, personality 2': 'רמה, אישיות 2',
  'Level (Ninjask)': 'רמה (Ninjask)', 'Level (Shedinja)': 'רמה (Shedinja)', 'Beauty': 'יופי', 'Use item, male': 'שימוש בחפץ, זכר', 'Use item, female': 'שימוש בחפץ, נקבה',
  'Hold item, day': 'מחזיק חפץ, ביום', 'Hold item, night': 'מחזיק חפץ, בלילה', 'Knows move': 'יודע מהלך', 'With Pokémon in party': 'עם פוקימון בקבוצה',
  'Level, male': 'רמה, זכר', 'Level, female': 'רמה, נקבה', 'Level at Mt. Coronet': 'רמה בהר קורונט', 'Level near Moss Rock': 'רמה ליד סלע הטחב', 'Level near Ice Rock': 'רמה ליד סלע הקרח',
  'Moves it learns by level': 'מהלכים שהוא לומד לפי רמה', 'Move': 'מהלך', 'Add a move': 'הוספת מהלך', '20 moves at most': '20 מהלכים לכל היותר', 'Sort by level': 'מיון לפי רמה',
  'level-up moves': 'מהלכי רמה', 'move removed': 'מהלך הוסר', 'move added': 'מהלך נוסף', 'sorted by level': 'מוין לפי רמה',
  'TMs and HMs it can learn': 'TM ו-HM שהוא יכול ללמוד', 'Which move each TM teaches lives in the game code: not editable in this version.': 'איזה מהלך כל TM מלמד נמצא בקוד המשחק: אי אפשר לערוך את זה בגרסה הזאת.',
  // moves
  'In battle': 'בקרב', 'Type': 'סוג', 'Kind': 'סוג מהלך', 'Power': 'עוצמה', 'Accuracy': 'דיוק', 'PP': 'PP', 'Priority': 'עדיפות', 'Extra effect chance %': 'סיכוי לאפקט נוסף %',
  'Physical': 'פיזי', 'Special': 'מיוחד', 'Status': 'מצב', 'kind': 'סוג מהלך', 'power': 'עוצמה', 'accuracy': 'דיוק', 'priority': 'עדיפות', 'effect chance': 'סיכוי לאפקט',
  'Description': 'תיאור', 'description': 'תיאור', 'A new line: Enter. The game shows it in the bag and the summary screens.': 'שורה חדשה: Enter. המשחק מציג את זה בתיק ובמסכי הסיכום.',
  'Advanced': 'מתקדם', 'Effect number': 'מספר אפקט', 'Who it hits (number)': 'במי הוא פוגע (מספר)', 'Flags': 'דגלים', 'effect': 'אפקט', 'target': 'מטרה', 'flags': 'דגלים',
  // trainers
  'The trainer': 'המאמן', 'Class': 'סוג מאמן', 'Double battle': 'קרב כפול', 'Two Pokémon at once': 'שני פוקימונים בבת אחת', 'AI flags': 'דגלי בינה',
  'Battle item': 'חפץ לקרב', 'class': 'סוג מאמן', 'double battle': 'קרב כפול', 'AI': 'בינה', 'battle items': 'חפצים לקרב',
  'Moves chosen here': 'מהלכים שנבחרים כאן', 'Held items': 'חפצים מוחזקים', 'moves chosen here': 'מהלכים שנבחרים כאן', 'held items': 'חפצים מוחזקים',
  'Team': 'קבוצה', 'Strength (0–255)': 'חוזק (0–255)', 'Held item': 'חפץ מוחזק', 'Moves: the ones it knows at this level.': 'מהלכים: אלה שהוא יודע ברמה הזאת.',
  'Add a Pokémon': 'הוספת פוקימון', 'Pokémon removed': 'פוקימון הוסר', 'Pokémon added': 'פוקימון נוסף', 'level': 'רמה', 'strength': 'חוזק', 'moves': 'מהלכים',
  // wild
  'Wild Pokémon area': 'אזור פוקימוני בר', "Area numbers are the game's own; the list shows the first Pokémon of each area. Which map uses an area is in the map headers (next version).":
    'המספרים של האזורים הם של המשחק עצמו; הרשימה מציגה את הפוקימונים הראשונים בכל אזור. איזו מפה משתמשת באיזה אזור כתוב בכותרות המפות (בגרסה הבאה).',
  'How often (0 = never)': 'כמה פעמים (0 = אף פעם)', 'replaces a slot': 'מחליף משבצת', 'rate': 'תדירות',
  'Grass': 'עשב', 'Swarm': 'נחיל', 'Day': 'יום', 'This letter cannot be in a trainer name': 'האות הזאת לא יכולה להיות בשם של מאמן', 'Night': 'לילה', 'Poké Radar': 'מכ״ם פוקי',
  'Ruby in the GBA slot': 'Ruby בחריץ ה-GBA', 'Sapphire in the GBA slot': 'Sapphire בחריץ ה-GBA', 'Emerald in the GBA slot': 'Emerald בחריץ ה-GBA',
  'FireRed in the GBA slot': 'FireRed בחריץ ה-GBA', 'LeafGreen in the GBA slot': 'LeafGreen בחריץ ה-GBA',
  'Surfing': 'גלישה', 'Old Rod': 'חכה ישנה', 'Good Rod': 'חכה טובה', 'Super Rod': 'חכת על', 'Rock Smash': 'ניפוץ סלעים',
  'Grass, morning': 'עשב, בוקר', 'Grass, day': 'עשב, יום', 'Grass, night': 'עשב, לילה', 'Hoenn sound (radio)': 'צלילי הואן (רדיו)', 'Sinnoh sound (radio)': 'צלילי סינו (רדיו)',
  // text
  'Pokémon names': 'שמות פוקימונים', 'Move names': 'שמות מהלכים', 'Item names': 'שמות חפצים', 'Abilities': 'יכולות', 'Types': 'סוגים', 'Trainer classes': 'סוגי מאמנים', 'Trainer names': 'שמות מאמנים',
  'Find in all the text…': 'חיפוש בכל הטקסט…', '{n} lines found': 'נמצאו {n} שורות', 'Text bank': 'קובץ טקסט', '{n} lines': '{n} שורות',
  "\\n is a new line, \\r goes on to the next box after a button press, \\f clears the box. [0100 …] are the game's codes (names, numbers, colours): keep them as they are.":
    'מעבר שורה הוא שורה חדשה, ‎\\r ממשיך לחלון הבא אחרי לחיצה, ‎\\f מנקה את החלון. [0100 …] הם קודים של המשחק (שמות, מספרים, צבעים): השאירו אותם כמו שהם.',
  'A name here can be {n} letters at most': 'שם כאן יכול להיות עד {n} אותיות',
  'Showing the first {n} lines. Use Find to reach the others.': 'מוצגות {n} השורות הראשונות. לשאר אפשר להגיע עם החיפוש.',
});
