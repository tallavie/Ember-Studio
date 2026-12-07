// Hebrew interface, part 18: the workbench (js/workbench.js) and the pixel workbench (js/pixelbench.js), the Pokémon
// pictures and the Graphics screen that open it (see js/i18n.js).
'use strict';
Object.assign(I18N.dicts.he, {
  // the workbench
  'Workbench': 'שולחן עבודה', 'Back (Esc)': 'חזרה (Esc)', 'Draw': 'ציור',
  'Every stroke is in the game already': 'כל משיכה כבר נמצאת במשחק',
  // the pixel workbench
  'Tool': 'כלי', 'Whole picture': 'כל התמונה', 'Turn 90°': 'סיבוב 90°', 'Shiny': 'שייני',
  '{n}, read from this picture': '{n}, נקראו מהתמונה הזאת',
  'Click a colour to draw with it, double-click to change it.': 'לחיצה על צבע מציירת בו, לחיצה כפולה משנה אותו.',
  'First colour': 'הצבע הראשון', 'see-through in the game': 'שקוף במשחק', 'Front and back': 'מלפנים ומאחור', 'share these colours': 'משתמשים באותם צבעים',
  'Bring a picture in': 'הבאת תמונה', 'Import PNG…': 'ייבוא PNG…', 'Export PNG': 'ייצוא PNG',
  '64 × 64, up to 15 colours and see-through. A new front picture recolours the back to match and makes a shiny set.':
    '64 × 64, עד 15 צבעים ושקוף. תמונה חדשה מלפנים צובעת מחדש את התמונה מאחור כדי שיתאימו, ויוצרת צבעי שייני.',
  'The four pictures of this Pokémon, at the size the game shows them': 'ארבע התמונות של הפוקימון הזה, בגודל שהמשחק מציג אותן',
  "{w} × {h} dots · the brighter lines are the game's 8 × 8 tiles": '{w} × {h} נקודות · הקווים הבהירים הם האריחים של המשחק, 8 × 8',
  'This picture was not found in the game.': 'התמונה הזאת לא נמצאה במשחק.',
  'See it in a battle': 'לראות בקרב', 'Shiny colours': 'צבעי שייני',
  // the Pokémon pictures and the Graphics screen
  'Pictures (click one to draw on it)': 'תמונות (לחיצה על תמונה פותחת אותה לציור)', 'Draw on it in the workbench': 'ציור עליה בשולחן העבודה',
  'Draw on this picture': 'ציור על התמונה הזאת', 'Import PNG (automatic)': 'ייבוא PNG (אוטומטי)',
  'Click a picture to draw on it. Every stroke is in the game at once (History keeps every step).': 'לחיצה על תמונה פותחת אותה לציור. כל משיכה נכנסת למשחק מיד (ההיסטוריה שומרת כל צעד).',
  'Shiny = normal colours shifted by': 'שייני = הצבעים הרגילים מוזזים ב־',
  "Imported with the Pokémon's current colours": 'יובא עם הצבעים הנוכחיים של הפוקימון',
  'New front picture (15 colours). The back was recoloured to its palette and a shiny palette was made (adjust it under "Shiny front").':
    'תמונה חדשה מלפנים (15 צבעים). התמונה מאחור נצבעה מחדש בצבעים שלה ונוצרו צבעי שייני (אפשר לכוונן אותם ב"שייני מלפנים").',
});
