// Hebrew interface, part 14: the pixel editor's tools and the picture import window (js/pixeleditor.js; see js/i18n.js).
'use strict';
Object.assign(I18N.dicts.he, {
  // the map list beside the world view (js/world.js)
  'Show the map list': 'הצגת רשימת המפות', 'Hide the map list': 'הסתרת רשימת המפות', 'On the map you can also drag it to another spot.': 'במפה אפשר גם לגרור אותו למקום אחר.',
  // the Objects window: a tab for each kind
  '⚔ Trainers': '⚔ מאמנים', '● Item balls': '● כדורי חפץ', '📋 Signs': '📋 שלטים', '✨ Hidden items': '✨ חפצים נסתרים', '🚪 Doors': '🚪 דלתות', '⚡ Triggers': '⚡ טריגרים',
  'Nothing of this kind on this map yet.': 'אין עדיין דבר כזה במפה הזו.',
  'Pen': 'עט', 'Eraser': 'מחק', 'Fill': 'מילוי', 'Pick a colour': 'דגימת צבע', 'Line': 'קו', 'Rectangle': 'מלבן', 'Ellipse': 'אליפסה', 'Select': 'בחירה',
  'Replace a colour everywhere': 'החלפת צבע בכל התמונה', 'Clean lines': 'קווים נקיים', 'Filled': 'מלא',
  'Flip': 'היפוך', 'Remove background': 'הסרת רקע', 'Import picture': 'ייבוא תמונה', 'More tools': 'עוד כלים', 'Fewer tools': 'פחות כלים', 'Zoom': 'זום', 'Grid': 'רשת',
  'colour': 'צבע', 'Copied': 'הועתק', 'Not saved yet': 'עוד לא נשמר',
  'Removes the extra corner pixel when drawing a diagonal line by hand': 'מוחק את הפיקסל המיותר בפינה כשמציירים ביד קו אלכסוני',
  'Flip left-right (the selection, or the whole picture)': 'היפוך ימין-שמאל (של הבחירה, או של כל התמונה)', 'Flip upside down': 'היפוך למעלה-למטה',
  'Turn 90° (the selection, or a square picture)': 'סיבוב 90° (של הבחירה, או של תמונה ריבועית)',
  'The colour around the picture becomes transparent': 'הצבע שמסביב לתמונה הופך לשקוף',
  'Transparent: paint with it to erase (the background of the picture)': 'שקוף: מציירים בו כדי למחוק (הרקע של התמונה)',
  'Draw. Right-click picks a colour.': 'ציור. קליק ימני דוגם צבע.', 'Paints transparent (colour 0).': 'צובע בשקוף (צבע 0).',
  'Fills the area of one colour that you click.': 'ממלא את האזור בצבע אחד שלוחצים עליו.', 'Click the picture to take its colour.': 'לוחצים על התמונה כדי לקחת ממנה צבע.',
  'Drag a line. Shift = straight or 45°.': 'גוררים קו. Shift = ישר או 45°.', 'Drag a rectangle. Shift = square.': 'גוררים מלבן. Shift = ריבוע.', 'Drag an ellipse. Shift = circle.': 'גוררים אליפסה. Shift = עיגול.',
  'Drag to select. Drag the selection to move it. Ctrl+C / Ctrl+X / Ctrl+V copy, cut and paste (also between front and back), Delete clears it, the arrows move it, Esc ends.':
    'גוררים כדי לבחור, וגוררים את הבחירה כדי להזיז אותה. Ctrl+C / Ctrl+X / Ctrl+V מעתיקים, גוזרים ומדביקים (גם בין החזית לגב). Delete מנקה, החצים מזיזים, Esc מסיים.',
  'Click a colour in the picture: every pixel of that colour becomes the chosen colour.': 'לוחצים על צבע בתמונה: כל הפיקסלים בצבע הזה הופכים לצבע שבחרתם.',
  'Keys: B pen, E eraser, G fill, I pick, L line, U rectangle, O ellipse, M select, R replace, [ ] size, Ctrl+Z / Ctrl+Y undo / redo, Ctrl+wheel zoom.':
    'מקשים: B עט, E מחק, G מילוי, I דגימה, L קו, U מלבן, O אליפסה, M בחירה, R החלפה, [ ] גודל, Ctrl+Z / Ctrl+Y ביטול / חזרה על פעולה, Ctrl+גלגלת זום.',
  'Nothing to paste: copy a part first (select it and press Ctrl+C)': 'אין מה להדביק: קודם מעתיקים חלק (בוחרים אותו ולוחצים Ctrl+C)',
  'Only a square picture can turn; select a square part to turn it': 'רק תמונה ריבועית יכולה להסתובב. בחרו חלק ריבועי כדי לסובב אותו',
  'The background is already transparent': 'הרקע כבר שקוף',
  'Colour {n} around the picture is now transparent (Ctrl+Z to undo)': 'צבע {n} שמסביב לתמונה הוא עכשיו שקוף (Ctrl+Z לביטול)',
  // the import window
  'Import a picture': 'ייבוא תמונה', 'Result': 'התוצאה', 'The original picture': 'התמונה המקורית', 'Remove the plain background around it': 'להסיר את הרקע האחיד שמסביב',
  'Fit': 'התאמה לגודל', 'Original size': 'הגודל המקורי', 'Sharp pixels (the picture is already pixel art)': 'פיקסלים חדים (התמונה כבר פיקסל ארט)',
  'Position': 'מיקום', 'Standing on the bottom': 'עומד על הקרקע', 'In the middle': 'באמצע', 'At the top': 'למעלה', 'Shift it': 'הזזה', 'Colours': 'צבעים',
  'Its own colours (up to 15; replaces the colours of this picture)': 'הצבעים של התמונה עצמה (עד 15, במקום הצבעים של התמונה הזו)',
  'The colours this picture has now': 'הצבעים שיש לתמונה עכשיו',
  'It is drawn with the colours this picture has now (they are shared, so they stay).': 'היא מצוירת בצבעים שיש לתמונה עכשיו (הם משותפים, אז הם נשארים).',
  'The picture has {n} colours; the game allows {max}, so similar colours are joined.': 'בתמונה יש {n} צבעים, והמשחק מרשה {max}, אז צבעים דומים מתאחדים.',
  '{n} colours': '{n} צבעים', 'Use it': 'להשתמש בה',
});
