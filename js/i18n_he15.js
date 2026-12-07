// Hebrew interface, part 15: History (js/history.js) and the two downloads that replace saving (see js/i18n.js).
'use strict';
Object.assign(I18N.dicts.he, {
  // the bar in the header and Ctrl+Z / Ctrl+Y
  'Step back (Ctrl+Z)': 'צעד אחורה (Ctrl+Z)', 'Step forward (Ctrl+Y)': 'צעד קדימה (Ctrl+Y)',
  'step {n} of {all}': 'צעד {n} מתוך {all}', '{n} steps': '{n} צעדים',
  'Kept next to the ROM': 'נשמר ליד קובץ ה-ROM', 'Kept in the project': 'נשמר בפרויקט', 'Kept in this browser': 'נשמר בדפדפן הזה',
  'Nothing to redo': 'אין מה לבצע שוב', 'Redone': 'בוצע שוב',
  'Snapshot': 'צילום מצב', 'Back to the snapshot': 'חזרה לצילום המצב',
  'Could not keep the history': 'לא הצלחנו לשמור את ההיסטוריה',
  '{n} changes from last time are back (History)': '{n} השינויים מהפעם הקודמת חזרו (היסטוריה)',
  'History: back to step {n} of {all}': 'היסטוריה: חזרה לצעד {n} מתוך {all}',
  'This ROM is not the one its history was made on: the old history was put aside': 'זה לא ה-ROM שעליו נוצרה ההיסטוריה שלו: ההיסטוריה הישנה הועברה הצידה',
  'Hebrew patch': 'הוספת עברית', 'Editor': 'עורך',
  // downloads instead of saving
  'Download as .gba': 'הורדה כקובץ ‎.gba', 'Download as IPS': 'הורדה כקובץ IPS',
  'A new .gba file with all your changes. Your original file is never changed.': 'קובץ ‎.gba חדש עם כל השינויים. הקובץ המקורי לא משתנה אף פעם.',
  'A small patch file with all your changes (share this instead of the ROM)': 'קובץ תיקון קטן עם כל השינויים (אותו משתפים במקום ה-ROM)',
  '● not saved in the project yet': '● עדיין לא נשמר בפרויקט',
  'Every change is kept in History. To get a game file: Download as .gba.': 'כל שינוי נשמר בהיסטוריה. כדי לקבל קובץ משחק: הורדה כקובץ ‎.gba.',
  'Loaded the new file. Your changes stay in the old history beside it (.history.old).': 'הקובץ החדש נטען. השינויים שלכם נשארים בהיסטוריה הישנה שלידו (‎.history.old).',
  'Open a ROM file': 'פתיחת קובץ ROM', 'Loaded': 'נטען',
});
