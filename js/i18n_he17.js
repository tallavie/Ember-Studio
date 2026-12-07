// Hebrew interface, part 17: the tables (js/table.js) for Pokémon, Moves and Items, the context pill, the Change… sheet
// (see js/i18n.js).
'use strict';
Object.assign(I18N.dicts.he, {
  // the context pill
  'View': 'תצוגה', 'Card': 'כרטיס', 'Show all': 'הצג הכול', 'Find…': 'חיפוש…',
  'One at a time, with everything about it': 'אחד בכל פעם, עם כל מה שקשור אליו',
  'All of them in rows: compare, sort, change many at once': 'כולם בשורות: להשוות, למיין, לשנות הרבה בבת אחת',
  // the table
  'Nothing matches. Clear the filter to see all.': 'אין התאמות. נקו את הסינון כדי לראות הכול.',
  'Clear the ticks': 'ניקוי הסימונים', 'Tick all the rows shown': 'סימון כל השורות המוצגות',
  'was': 'היה', 'keep': 'שמירה', 'next cell': 'התא הבא', 'leave': 'יציאה',
  '{name} goes from {min} to {max}: kept {v}': '{name} נע בין {min} ל־{max}: נשמר {v}',
  '{n} selected': '{n} נבחרו',
  // Change…
  'Change…': 'שינוי…', 'Change': 'שינוי', 'Change {n}': 'שינוי של {n}', 'Change {what}': 'שינוי של {what}',
  'Multiply: 1.1 = ten percent more': 'כפל: 1.1 = עשרה אחוזים יותר',
  'Values stop at {min} and {max}.': 'הערכים נעצרים ב־{min} וב־{max}.', '{n} of them stop there.': '{n} מהם נעצרים שם.',
  'One step in History': 'צעד אחד בהיסטוריה', 'One step in History · undo any time': 'צעד אחד בהיסטוריה · אפשר לבטל בכל רגע',
  'Show in History': 'הצג בהיסטוריה',
  // Pokémon
  'Types': 'סוגים', '{n} Pokémon': '{n} פוקימונים', '{n} {type} Pokémon': '{n} פוקימונים מסוג {type}',
  '{n} of {all} Pokémon': '{n} מתוך {all} פוקימונים',
  // Moves
  '{n} moves': '{n} מהלכים', '{n} {type} moves': '{n} מהלכים מסוג {type}', '{n} of {all} moves': '{n} מתוך {all} מהלכים',
  'Effect chance': 'סיכוי לתוספת', 'Effect %': 'תוספת %', 'Priority': 'עדיפות', 'Taught by': 'נלמד מ־',
  // Items
  '{n} items': '{n} חפצים', '{n} items in {pocket}': '{n} חפצים בכיס {pocket}', '{n} of {all} items': '{n} מתוך {all} חפצים',
  'Sells for': 'נמכר ב־',
});
