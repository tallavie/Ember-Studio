// Hebrew interface, part 16: the frame of the Board design (js/frame.js): the five areas, the Game pill and menu, the
// History and Check panels, Game settings, the Game board and the start screen (see js/i18n.js).
'use strict';
Object.assign(I18N.dicts.he, {
  // the five areas
  'Cast': 'דמויות', 'Look & Sound': 'מראה וקול',
  'Where the game happens': 'איפה שהמשחק קורה', 'What happens, in order': 'מה קורה, לפי הסדר', 'Who is in it': 'מי משתתף בו',
  'What you find and use': 'מה מוצאים ומשתמשים בו', 'How it looks and sounds': 'איך הוא נראה ונשמע',
  'Game fonts': 'הגופנים של המשחק', 'About this game': 'על המשחק הזה', 'Open a game': 'פתיחת משחק',
  'The whole game': 'כל המשחק', 'Back to the game board': 'חזרה ללוח המשחק', 'Search': 'חיפוש',
  // the Game pill
  'History': 'היסטוריה', 'Play the game': 'שחק', 'Build & play': 'בנייה ומשחק', 'Guide': 'מדריך',
  'Every edit is in the game at once · History keeps every step': 'כל שינוי נכנס מיד למשחק · ההיסטוריה שומרת כל צעד',
  'Undo: {what} (Ctrl+Z)': 'ביטול: {what} (Ctrl+Z)', 'The game: History, downloads, settings': 'המשחק: היסטוריה, הורדות, הגדרות',
  'You are looking at the game as it was at {time} · step {n} of {all}': 'אתם רואים את המשחק כמו שהיה ב-{time} · צעד {n} מתוך {all}',
  'You are looking at the game as you opened it · step 0 of {all}': 'אתם רואים את המשחק כמו שפתחתם אותו · צעד 0 מתוך {all}',
  'Back to now': 'חזרה לעכשיו',
  // the Game menu
  'Your changes live in {file}': 'השינויים שלכם שמורים ב-{file}', 'Your changes live in the project': 'השינויים שלכם שמורים בפרויקט',
  'Your changes live in this browser': 'השינויים שלכם שמורים בדפדפן הזה', 'Changes are not kept (test mode)': 'השינויים לא נשמרים (מצב בדיקה)',
  'a project': 'פרויקט', 'stays as it was': 'נשאר כמו שהיה', 'Watching {file} for changes': 'עוקב אחרי שינויים ב-{file}',
  '{n} snapshots': '{n} צילומי מצב', 'Take the game out of the editor': 'להוציא את המשחק מהעורך',
  'A new .gba file with all your changes': 'קובץ ‎.gba חדש עם כל השינויים',
  'a new file with all your changes; {file} is never changed': 'קובץ חדש עם כל השינויים; {file} לא משתנה אף פעם',
  'a small patch file: share this instead of the ROM': 'קובץ תיקון קטן: אותו משתפים במקום ה-ROM',
  'Project': 'פרויקט', 'Save project': 'שמירת הפרויקט', 'everything is saved': 'הכול שמור', 'Build': 'בנייה',
  'Game settings…': 'הגדרות המשחק…', 'Game language, fonts, the editor': 'שפת המשחק, גופנים, העורך',
  'what kind of ROM it is, its tables and what changed': 'איזה ROM זה, הטבלאות שלו ומה השתנה', 'Open another game…': 'פתיחת משחק אחר…',
  // Game settings
  'Settings': 'הגדרות', 'This game': 'המשחק הזה', 'Game language': 'שפת המשחק', 'The editor': 'העורך', 'Editor language': 'שפת העורך',
  'Hebrew works with FireRed (US) v1.1 and Emerald (US). This ROM is': 'עברית עובדת עם FireRed (US) v1.1 ועם Emerald (US). ה-ROM הזה הוא',
  'Hebrew is in this game.': 'יש עברית במשחק הזה.',
  'Its fonts have Hebrew letters, text runs right to left, and the naming screen has a Hebrew keyboard. To take it out, step back in History.':
    'בגופנים שלו יש אותיות עבריות, הטקסט רץ מימין לשמאל, ובמסך בחירת השם יש מקלדת עברית. כדי להוציא אותה, חוזרים צעד אחורה בהיסטוריה.',
  'An older Hebrew patch is in this game.': 'יש במשחק הזה גרסה ישנה של תיקון העברית.', 'Hebrew is not in this game yet.': 'עדיין אין עברית במשחק הזה.',
  "Turning it on adds Hebrew letters to the game's {n} fonts, makes text run right to left, and gives the naming screen a Hebrew keyboard. English letters are kept.":
    'ההפעלה מוסיפה אותיות עבריות ל-{n} הגופנים של המשחק, גורמת לטקסט לרוץ מימין לשמאל ומוסיפה מקלדת עברית למסך בחירת השם. האותיות האנגליות נשארות.',
  'Turn on Hebrew': 'הפעלת עברית', 'Update Hebrew': 'עדכון העברית', 'one step in History · undo any time': 'צעד אחד בהיסטוריה · אפשר לבטל בכל רגע',
  'Show the steps': 'הצגת השלבים', 'Draw or fix a letter, Hebrew letters, the naming-screen keyboard': 'ציור או תיקון של אות, אותיות עבריות, המקלדת של מסך השם',
  '{n} fonts': '{n} גופנים', 'Hebrew is on. To get the game: Download as .gba.': 'העברית הופעלה. כדי לקבל את המשחק: הורדה כקובץ ‎.gba.',
  // the History panel
  'Only {what}': 'רק {what}', 'Snapshots': 'צילומי מצב', 'click one to go back to it': 'לחיצה חוזרת אליו',
  'The game as you opened it': 'המשחק כמו שפתחתם אותו', 'the original ROM': 'ה-ROM המקורי', 'Delete this snapshot': 'מחיקת צילום המצב',
  'Delete the snapshot "{name}"? The steps stay in History.': 'למחוק את צילום המצב "{name}"? הצעדים נשארים בהיסטוריה.',
  'A name for this moment': 'שם לרגע הזה', 'Keep': 'שמירה', 'New snapshot': 'צילום מצב חדש', 'names this moment': 'נותן שם לרגע הזה',
  'A new edit here deletes the {n} greyed steps. To keep them, go back to now and make a snapshot first.':
    'שינוי חדש כאן מוחק את {n} הצעדים האפורים. כדי לשמור אותם, חוזרים לעכשיו ויוצרים קודם צילום מצב.',
  'newest at the bottom': 'החדשים למטה', 'Nothing changed here yet.': 'עוד לא השתנה כאן כלום.',
  'No changes yet. Every change you make shows up here, and you can go back to any of them.': 'עוד אין שינויים. כל שינוי שתעשו יופיע כאן, ואפשר לחזור לכל אחד מהם.',
  'Today': 'היום', 'Greyed: not in the game you see now': 'אפור: לא נמצא במשחק שאתם רואים עכשיו',
  'Kept in {file} next to the ROM': 'נשמר ב-{file} ליד ה-ROM', 'Kept in the project (history.json)': 'נשמר בפרויקט (history.json)', 'Not kept (test mode)': 'לא נשמר (מצב בדיקה)',
  '{n} changes': '{n} שינויים', 'Step back': 'צעד אחורה', 'Step forward': 'צעד קדימה',
  // Check
  'Check the game for problems': 'בדיקת המשחק לבעיות', 'The game changed since the last check: open to check again': 'המשחק השתנה מאז הבדיקה האחרונה: פותחים כדי לבדוק שוב',
  '{n} things worth a look': '{n} דברים שכדאי להסתכל עליהם', 'Nothing worth a look': 'אין משהו שצריך להסתכל עליו',
  'A view-only ROM is not checked.': 'ROM לצפייה בלבד לא נבדק.', '{n} of them can stop the game.': '{n} מהם יכולים לעצור את המשחק.',
  'Nothing here stops the game from running.': 'שום דבר כאן לא עוצר את המשחק.', 'Also noted ({n})': 'עוד הערות ({n})',
  'Walks the world like a player, HM by HM.': 'עובר בעולם כמו שחקן, HM אחרי HM.', 'Open the full check': 'פתיחת הבדיקה המלאה',
  // the Game board
  'This is the whole game. Click a place to open it.': 'זה כל המשחק. לוחצים על מקום כדי לפתוח אותו.',
  '1 place': 'מקום אחד', '{n} places': '{n} מקומות', 'On every map': 'בכל מפה', 'People & doors': 'אנשים ודלתות',
  '{n} maps: the outdoor ones and the rooms inside them': '{n} מפות: אלה שבחוץ והחדרים שבתוכן', 'The maps and the rooms inside them': 'המפות והחדרים שבתוכן',
  '{n} chapters, in order': '{n} פרקים, לפי הסדר', 'Plan what happens, step by step': 'מתכננים מה קורה, צעד אחרי צעד',
  'Every line the game says, in two languages': 'כל שורה שהמשחק אומר, בשתי שפות',
  '{n} Pokémon in evolution families': '{n} פוקימונים במשפחות התפתחות', 'Every Pokémon': 'כל הפוקימונים',
  'Who you battle, their teams, where they stand': 'מול מי נלחמים, הקבוצות שלהם, איפה הם עומדים',
  '{n} items, and the shops that sell them': '{n} חפצים, והחנויות שמוכרות אותם', 'Every item, and the shops that sell them': 'כל החפצים, והחנויות שמוכרות אותם',
  '{n} moves: who learns them, by level, TM or tutor': '{n} מהלכים: מי לומד אותם, לפי רמה, TM או מורה', 'What Pokémon learn, by level, TM or tutor': 'מה פוקימונים לומדים, לפי רמה, TM או מורה',
  'Sprites, icons, the title screen: one pixel editor': 'דמויות, סמלים, מסך הפתיחה: עורך פיקסלים אחד', 'Songs, and the maps where they play': 'שירים, והמפות שבהן הם מתנגנים',
  'beats happen here': 'כאן קורים האירועים', 'trainers stand here': 'כאן עומדים המאמנים', 'battles and gifts': 'קרבות ומתנות',
  'shops are here': 'כאן נמצאות החנויות', 'songs play here': 'כאן מתנגנים השירים', 'items and moves have pictures': 'לחפצים ולמהלכים יש תמונות',
  'Where did the screens go?': 'לאן הלכו המסכים?', 'nine keep their name inside an area · three moved to the Game pill': 'תשעה שומרים על השם שלהם בתוך אזור · שלושה עברו לפס המשחק',
  'this board': 'הלוח הזה', 'Game menu › Game settings': 'תפריט המשחק › הגדרות המשחק', 'the Check button, top': 'כפתור הבדיקה, למעלה',
  'Game menu › About this game': 'תפריט המשחק › על המשחק הזה',
  // the start screen
  'Your file stays as it is: every change is kept beside it, and you download a new .gba when you want.': 'הקובץ שלכם נשאר כמו שהוא: כל שינוי נשמר לידו, ומורידים ‎.gba חדש מתי שרוצים.',
  'Your file stays as it is: every change is kept in this browser, and you download a new .gba when you want.': 'הקובץ שלכם נשאר כמו שהוא: כל שינוי נשמר בדפדפן הזה, ומורידים ‎.gba חדש מתי שרוצים.',
  'Open your own FireRed (US) v1.1 or Emerald (US) ROM above. It stays on your computer: nothing is uploaded. Every change is kept in this browser; get the game with "Download as .gba" or as an IPS patch.':
    'פותחים למעלה ROM משלכם של FireRed (US) v1.1 או Emerald (US). הוא נשאר במחשב שלכם: שום דבר לא עולה לרשת. כל שינוי נשמר בדפדפן הזה; את המשחק מקבלים עם "הורדה כקובץ ‎.gba" או כתיקון IPS.',
  'Recent ROM files': 'קובצי ROM אחרונים', 'Continue where you left off': 'להמשיך מאיפה שהפסקתם',
});
