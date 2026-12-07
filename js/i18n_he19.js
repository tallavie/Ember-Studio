// Hebrew interface, part 19: the text workbench (js/text.js: the lines, find and replace, the name tables)
// (see js/i18n.js).
'use strict';
Object.assign(I18N.dicts.he, {
  // the tray, the lists and the columns
  'Edit lines': 'עריכת שורות', 'Find': 'חיפוש', 'Find and replace': 'חיפוש והחלפה', 'Lines': 'שורות',
  'All text in the game': 'כל הטקסט במשחק', 'Said in the message box': 'נאמר בחלון ההודעות', 'Still in English': 'עדיין באנגלית',
  'Has Hebrew': 'יש בו עברית', 'Changed': 'שונה', 'Too wide for the box': 'רחב מדי לחלון', 'Names of Pokémon, moves, items': 'שמות של פוקימונים, מהלכים וחפצים',
  'As the game came': 'כמו שהמשחק הגיע', 'In the game now': 'במשחק עכשיו', 'No lines here.': 'אין כאן שורות.',
  'Reading every line of the game…': 'קורא כל שורה במשחק…', 'page {n} of {m}': 'עמוד {n} מתוך {m}',
  '{n} lines': '{n} שורות', '{n} changed': '{n} שונו', 'Game settings': 'הגדרות המשחק',
  // a line
  'fits the {b} px box': 'נכנס לחלון של {b} פיקסלים', '{n} px too wide for the box': 'רחב מהחלון ב־{n} פיקסלים',
  '{n} of {m} bytes': '{n} מתוך {m} בתים', 'moves to free space': 'יעבור למקום פנוי',
  // find and replace
  'Find in the text or an address…': 'חיפוש בטקסט או כתובת…', 'Replace with…': 'להחליף ב…', 'Whole words': 'מילים שלמות',
  'A Hebrew prefix (ו ב כ ל מ ש ה) stays in front of the word': 'אות שימוש (ו ב כ ל מ ש ה) נשארת לפני המילה',
  'Replace': 'החלפה', 'Replace in {n} lines': 'החלפה ב־{n} שורות', 'Not changed: {n}': 'לא שונו: {n}',
  // the inspector
  'In the message box': 'בחלון ההודעות', '{w} of {b} px wide': 'רוחב {w} מתוך {b} פיקסלים',
  'Not said in the message box (a menu, a name or a description): the box width does not apply.': 'לא נאמר בחלון ההודעות (תפריט, שם או תיאור): רוחב החלון לא חל עליו.',
  'This line': 'השורה הזאת', 'In the ROM at': 'ב־ROM בכתובת', 'Pointers to it': 'מצביעים אליה', 'Room': 'מקום', '{m} bytes': '{m} בתים',
  'Another line starts inside this one, so a change always moves it to free space.': 'שורה אחרת מתחילה בתוך השורה הזאת, ולכן כל שינוי מעביר אותה למקום פנוי.',
  'Longer text moves to free space by itself.': 'טקסט ארוך יותר עובר למקום פנוי לבד.', 'Back to how the game came': 'חזרה למה שהיה במשחק',
  'How text is written': 'איך הטקסט נכתב', 'Writing direction': 'כיוון הכתיבה', 'Left to right': 'משמאל לימין',
  'Right to left (Hebrew in the game)': 'מימין לשמאל (עברית במשחק)', 'Stored reversed (no Hebrew patch)': 'שמור הפוך (בלי טלאי עברית)',
  'Hebrew is not turned on in this game yet.': 'העברית עוד לא מופעלת במשחק הזה.', 'Right-align in the box': 'יישור לימין בחלון', 'Message box width': 'רוחב חלון ההודעות',
  'Translation file': 'קובץ תרגום', 'Import translations…': 'ייבוא תרגומים…', 'Read every line again': 'לקרוא שוב כל שורה',
  'A JSON file of the changed lines, by their address in the game. Importing puts them in the game as one step.': 'קובץ JSON של השורות ששונו, לפי הכתובת שלהן במשחק. ייבוא מכניס אותן למשחק כצעד אחד.',
  '{n} lines imported': 'יובאו {n} שורות',
  // the name tables
  '{n} names · each has room for {m} letters and cannot move': '{n} שמות · לכל אחד יש מקום ל־{m} אותיות והוא לא יכול לזוז',
  'Too long: {n} of {m} letters': 'ארוך מדי: {n} מתוך {m} אותיות', 'Hebrew names applied: {n}': 'הוחלו שמות בעברית: {n}', '{n} too long (skipped)': '{n} ארוכים מדי (דולגו)',
});
