// Hebrew interface, part 20: the tracks workbench (js/music_ui.js: the layers, the piano roll, the song, the imports)
// (see js/i18n.js).
'use strict';
Object.assign(I18N.dicts.he, {
  // the tray and the bar
  'Draw notes': 'ציור תווים', 'Erase': 'מחיקה', 'Events': 'אירועים', 'Instruments': 'כלים', 'Tracks': 'רצועות',
  'bar {n} of {m}': 'תיבה {n} מתוך {m}', '{n} bars': '{n} תיבות', 'bars': 'תיבות', 'loops to bar {n}': 'חוזר לתיבה {n}', 'no loop': 'בלי לולאה',
  'rendering…': 'מכין את הצליל…', 'sound': 'צליל', '{n} layers': '{n} שכבות', '{n} songs': '{n} שירים',
  'Click a note to choose it, drag it to move it, drag its right edge to make it longer. Delete removes it.':
    'לחיצה על תו בוחרת אותו, גרירה מזיזה אותו, וגרירת הקצה הימני מאריכה אותו. Delete מסיר אותו.',
  'Click an empty place to add a note and drag to make it longer. Drag a note to move it; right-click removes it.':
    'לחיצה על מקום ריק מוסיפה תו, וגרירה מאריכה אותו. גרירת תו מזיזה אותו; לחיצה ימנית מסירה אותו.',
  'Click a note or drag over notes to remove them.': 'לחיצה על תו או גרירה מעל תווים מסירה אותם.',
  // the layers
  'Mute': 'השתקה', 'Solo': 'סולו', '{n} notes': '{n} תווים', 'the other layers in grey': 'שאר השכבות באפור',
  'Layer {n}': 'שכבה {n}', 'This song has no layers.': 'לשיר הזה אין שכבות.', 'Volume': 'עוצמת קול', 'Left or right': 'שמאל או ימין',
  '64 = middle': '64 = באמצע', 'Shift pitch': 'הזזת גובה', 'half steps': 'חצאי טונים', 'Delete a layer': 'מחיקת שכבה',
  'M mutes a layer, S plays it alone. The green line is where the song loops back to, the red line is its end.':
    'M משתיק שכבה, S מנגן רק אותה. הקו הירוק הוא המקום שהשיר חוזר אליו, והקו האדום הוא הסוף שלו.',
  // the song
  'Previous song': 'השיר הקודם', 'Next song': 'השיר הבא', 'Find a song (a map, a number)': 'חיפוש שיר (מפה, מספר)', 'music only': 'רק מוזיקה',
  'Loop from bar': 'לולאה מתיבה', 'Loop': 'לולאה', 'Echo': 'הד', 'Plays on': 'מתנגן במפות',
  'Up to {n} sampled notes at once (the game mixes {m})': 'עד {n} תווים מדוגמים בבת אחת (המשחק מערבב {m})',
  'The game mixes at most {n} sampled notes at a time (square, wave and noise layers are extra). Beyond that, notes get cut.':
    'המשחק מערבב לכל היותר {n} תווים מדוגמים בבת אחת (שכבות ריבוע, גל ורעש הן בנוסף). מעבר לזה תווים נקטעים.',
  'More than {n} layers: the game ignores the rest': 'יותר מ־{n} שכבות: המשחק מתעלם מהשאר',
  'Instruments at {a}, shared by {n} songs': 'הכלים ב־{a}, משותפים ל־{n} שירים', 'Loop while playing': 'לולאה בזמן ניגון',
  // the notes and the events (also the names of the steps in History)
  'Add a note': 'הוספת תו', 'Move a note': 'הזזת תו', 'Note length': 'אורך תו', 'Remove a note': 'הסרת תו', 'Remove notes': 'הסרת תווים',
  'Events of layer {n}': 'האירועים של שכבה {n}', 'command': 'פקודה', 'held': 'מוחזק', 'Add an event': 'הוספת אירוע', 'Remove an event': 'הסרת אירוע',
  // the instruments
  'Instruments of this song': 'הכלים של השיר הזה', 'show all slots': 'הצגת כל המשבצות', 'Drum kit {n}': 'ערכת תופים {n}',
  'layers {list}': 'שכבות {list}', 'loops': 'בלולאה', 'recording': 'הקלטה',
  'A changed set of instruments is written as a new copy for this song only. Attack, decay, sustain, release: samples 0-255, square and wave 0-7 (sustain 0-15).':
    'סט כלים ששונה נכתב כעותק חדש לשיר הזה בלבד. התקפה, דעיכה, החזקה ושחרור: דגימות 0-255, ריבוע וגל 0-7 (החזקה 0-15).',
  // bringing music in
  'Bring music in': 'הכנסת מוזיקה', 'Import MIDI…': 'ייבוא MIDI…', 'Import WAV or MP3…': 'ייבוא WAV או MP3…', 'Import MIDI': 'ייבוא MIDI',
  'An import takes the place of this song in the game, as one step in History.': 'ייבוא מחליף את השיר הזה במשחק, כצעד אחד בהיסטוריה.',
  'Imported {name}: {n} layers': 'יובא {name}: {n} שכבות', 'MIDI import failed': 'ייבוא ה־MIDI נכשל', 'Could not read {name}': 'לא ניתן לקרוא את {name}',
  'A recording for song {n}': 'הקלטה לשיר {n}',
  "The recording becomes 8-bit mono at the chosen rate (the format of the game's own samples) and plays as one long note, so in the game it sounds like the recording at lower quality. {d} s, {r} Hz, {c} channel(s).":
    'ההקלטה הופכת ל־8 ביט מונו בקצב שנבחר (הפורמט של הדגימות של המשחק עצמו) ומתנגנת כתו ארוך אחד, ולכן במשחק היא נשמעת כמו ההקלטה באיכות נמוכה יותר. {d} שניות, {r} הרץ, {c} ערוצים.',
  'Start (s)': 'התחלה (שניות)', 'End (s)': 'סוף (שניות)', 'Rate': 'קצב', 'loop, from (s)': 'לולאה, מ־(שניות)', '8000 Hz (smallest)': '8000 Hz (הכי קטן)',
  'Size {a} MB · largest free block {b} MB': 'גודל {a} MB · הגוש הפנוי הגדול ביותר {b} MB', 'not enough space: make the ROM bigger': 'אין מספיק מקום: צריך להגדיל את ה־ROM',
  'Make the ROM 32 MB': 'הגדלת ה־ROM ל־32 MB', 'ROM made bigger (32 MB)': 'ה־ROM הוגדל (32 MB)', 'The end must be after the start': 'הסוף חייב להיות אחרי ההתחלה',
  'Not enough free space: make the ROM bigger first': 'אין מספיק מקום פנוי: קודם צריך להגדיל את ה־ROM', 'Import a recording': 'ייבוא הקלטה',
  'The recording is in the game. Press Play to hear the 8-bit version.': 'ההקלטה במשחק. לחצו על ניגון כדי לשמוע את גרסת ה־8 ביט.',
  'Put it in the game': 'הכנסה למשחק', '{name} is in the game as song {n}': '{name} נמצא במשחק בתור שיר {n}',
});
