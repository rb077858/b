# Firebase - משותף לכל המאגר

פרויקט Firebase אחד (`reembir-b-b65b76`) משרת את כל התיקיות במאגר.

| קובץ | תפקיד |
|---|---|
| `config.js` | אתחול Firebase. כל דף מייבא ממנו: `import { db } from "../firebase/config.js"` |
| `firestore.rules` | חוקי אבטחה: קריאה ציבורית ל-`sites/*`, כתיבה רק ל-rb077858@gmail.com. כולל גם את האוספים `rm_*` של "שותפים לחדר" (ראו `bchira/README.md`) |
| (אוספים `ch_*`) | "תורנויות חדר": חדרים ותורנויות. האתר עבר למאגר 5 ב-14.12.2026 והנתונים הועתקו לשם; מה שכאן נשאר כגיבוי |
| (אוסף `memes`) | הממים שנשלחו מ-`memes/`: כל אחד יוצר, רק אדמין קורא/עורך/מוחק (ראו `memes/README.md`) |
| (אוסף `kr_rooms`) | קופה ראשית: חדרי צפייה משותפת ומסך ענק. בלי התחברות - מי שיש לו את הקישור (מזהה אקראי). אי אפשר לרשום את כל החדרים, ואי אפשר להחליף את יוצר החדר (ראו `kupa-rashit/README.md`). משמש גם את "מסך גדול" (`big-screen/`) |
| (`hg_*` collections) | Raffles (`hagrala/`): no sign-up, anonymous sign-in + management key in the link (see `hagrala/README.md`) |
| (אוסף `cd_users`) | כרטיס: דמי כיס והוצאות. כל משתמש Google רואה וכותב רק את `cd_users/<uid>` ואת התנועות שלו (ראו `card/README.md`) |
| `rules-test/` | בדיקות לחוקים מול אמולטור |

## מבנה הנתונים
- `sites/<שם-תיקייה>` - ההגדרות של כל פרויקט (למשל `sites/kupa-rashit`)
- `sites/<שם-תיקייה>/history/*` - גרסאות קודמות (אדמין בלבד)

## ניהול
פאנל הניהול של קופה ראשית: `https://reembir.com/b/kupa-rashit/admin/` (כניסה עם Google).
הכתובת הישנה `reembir.com/b/admin/` מעבירה אליו אוטומטית.

## פריסת חוקים מחדש
```
npx firebase-tools deploy --only firestore:rules
```

> **14.12.2026:** "תורנויות חדר" (`ch_*`, `sites/cheder`) ו"שותפים לחדר" (`rm_*`) עברו למאגר 5 ולפרויקט ה-Firebase שלו. הנתונים שלהם הועתקו לשם ולא נמחקו מכאן, והחוקים שלהם כאן לא השתנו, כך שהעותק הזה נשאר גיבוי.
