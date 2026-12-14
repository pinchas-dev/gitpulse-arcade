# GitPulse Arcade — מדריך הגשה למורה: ניתוח מלא של הקוד, התקנה ושיתוף בכיתה

מסמך זה נכתב כדי שניתן יהיה להציג ולהסביר למורה **בדיוק מה כתוב בכל קובץ בפרויקט**, איך כל פונקציה עובדת, ואיך כל תלמיד או מורה יכולים לראות את הקוד ולהריץ את התוסף על המחשב שלהם.

---

## 1. רעיון הפרויקט בקצרה

**GitPulse Arcade** הוא תוסף (Extension) ל-**Visual Studio Code** ללא תלויות חיצוניות (`dependency-free`), שנכתב ב-JavaScript טהור, HTML, CSS, SVG ו-HTML5 Canvas.

התוסף מספק שלושה רכיבים משולבים:
1. **גרף קומיטים אינטראקטיבי (Git Graph):** קורא את היסטוריית ה-Git האמיתית של הפרויקט ומצייר גרף צבעוני של קומיטים, ענפים (`branches`) ומיזוגים (`merges`), כולל סינון וחיפוש בזמן אמת.
2. **הסבר מושגי Git בעברית (`Commit Inspector`):** בלחיצה על כל קומיט בגרף מוצגים הקבצים שהשתנו בו והסבר פדגוגי בעברית על המושג הרלוונטי (`Initial commit`, `Commit`, `Branch point`, `Merge`).
3. **זיהוי חי של `git add` ו-`git commit` + משחק הארקייד `Bug Blaster`:** התוסף רץ ברקע ומנטר את מצב ה-Git כל 2 שניות. ברגע שמתבצע `git add` (שינוי חדש ב-staging) או `git commit` חדש, חלונית התוסף קופצת אוטומטית ופותחת את המשחק. בביצוע `commit` מופיעים גם באנר `COMBO`, קונפטי וריענון של הגרף.

---

## 2. מה יש בתיקיית הפרויקט? (רשימת הקבצים המלאה)

| קובץ | גודל / אורך | תפקיד בפרויקט |
| :--- | :--- | :--- |
| `package.json` | 46 שורות | קובץ ההגדרות (Manifest) של התוסף עבור VS Code. |
| `extension.js` | 357 שורות | קוד ה-Backend של התוסף (רץ ב-Node.js בתוך Extension Host של VS Code). |
| `media/webview.html` | 648 שורות | קוד ה-Frontend המלא: ממשק הגרף (SVG), ה-Inspector בעברית, והמשחק (Canvas). |
| `media/gitpulse.svg` | 8 שורות | אייקון וקטורי בצבעי ניאון המוצג בכותרת של Source Control. |
| `.gitignore` | 5 שורות | קובץ הגדרות Git שמחריג קבצים זמניים וחבילות `.vsix` מהיסטוריית הקומיטים. |
| `README.md` | ~35 שורות | דף פתיחה קצר באנגלית ובעברית לתיאור התוסף. |
| `EXPLANATION.md` | מסמך זה | מסמך ההסבר המפורט של הקוד והוראות ההתקנה וההגשה. |
| `gitpulse-arcade-1.0.0.vsix` | ~23 KB | חבילת ההתקנה הארוזה שאפשר לשלוח ולהתקין ב-VS Code בלחיצת כפתור. |

---

## 3. הסבר מדויק על מה שכתוב בכל קובץ

### א. הקובץ `package.json` (46 שורות)
קובץ ה-JSON שמספר ל-VS Code איך לטעון את התוסף ואיזה פקודות וכפתורים הוא מוסיף:
* **שורות 1–14:** מידע כללי (`name: "gitpulse-arcade"`, `displayName: "GitPulse Arcade"`, `version: "1.0.0"`, `engines.vscode: "^1.80.0"`).
* **שורות 15–18 (`activationEvents`):**
  * `"onStartupFinished"` — מורה ל-VS Code להפעיל את התוסף אוטומטית ברקע מיד כשהעורך מסיים לעלות (כדי שמעקב ה-Git יעבוד מההתחלה, גם לפני שפתחו ידנית את הגרף).
  * `"onCommand:gitpulse.openGraph"` — מפעיל את התוסף גם בהרצת הפקודה ידנית.
* **שורה 19 (`main`):** מצביעה על `"./extension.js"` כנקודת הכניסה של הקוד.
* **שורות 20–29 (`contributes.commands`):** רושמת את הפקודה `gitpulse.openGraph` תחת השם `"GitPulse: Open Interactive Git Graph & Arcade"` עם האייקון `media/gitpulse.svg`.
* **שורות 31–41 (`contributes.menus.scm/title`):** מוסיפה כפתור קיצור דרך בסרגל העליון של חלונית **Source Control** כאשר הפרויקט משתמש ב-Git (`"when": "scmProvider == git"`).
* **שורות 43–45 (`scripts.check`):** פקודת בדיקת תחביר (`node --check extension.js`).

---

### ב. הקובץ `extension.js` (357 שורות) — הלוגיקה בצד VS Code
קובץ זה רץ בסביבת Node.js של VS Code (`Extension Host`), מריץ פקודות Git בקריאה בלבד, ומנהל את החלונית (`WebviewPanel`).

#### 1. הרצת Git ותפיסת מצב נוכחי (`שורות 1–46`)
* **`POLL_INTERVAL_MS = 2000`** (שורה 6): קבוע שקובע כל כמה מילישניות בודקים שינויים ב-Git (כל 2 שניות).
* **`runGit(cwd, args)`** (שורות 8–24):
  * עוטפת את `child_process.execFile('git', args, ...)` בתוך `Promise`.
  * משתמשת ב-`execFile` (ולא `exec`) כדי למנוע פתיחת Shell מיותר ולהימנע מסיכוני הזרקת פקודות, ומגדירה `windowsHide: true` כדי שלא יקפצו חלונות CMD ב-Windows.
* **`getGitActivitySnapshot(cwd)`** (שורות 26–46):
  * מריצה במקביל (`Promise.all`) שלוש פקודות קריאה:
    1. `git rev-parse HEAD` — מחזירה את ה-hash של הקומיט האחרון (ואם הריפוזיטורי חדש ללא קומיט עדיין, תופסת את השגיאה ומחזירה מחרוזת ריקה במקום לקרוס).
    2. `git diff --cached --name-status` — רשימת הקבצים שנמצאים ב-staging (`staged`).
    3. `git diff --cached --raw` — מידע גולמי כולל מזהי Blob של הקבצים ב-staging (כך שגם אם קובץ שוּנה ונעשה עליו `git add` שוב, החתימה תשתנה).
  * מחשבת חתימת `SHA-256` (`stagedSignature`) באמצעות `crypto.createHash('sha256')` על התוכן של `stagedChanges` ו-`stagedDiff`, ומחזירה אובייקט `{ head, stagedChanges, stagedSignature }`.

#### 2. קריאת היסטוריית הקומיטים ונתוני דמו (`שורות 48–120`)
* **`demoCommits()`** (שורות 48–79): מחזירה מערך של 3 קומיטים פיקטיביים לדוגמה (עם ענף מתפצל), למקרה שהמשתמש פתח את התוסף בלי תיקיית Git או בריפוזיטורי ריק.
* **`parseGitLog(output)`** (שורות 81–98):
  * מפרקת את הפלט הגולמי של `git log` לפי תווי בקרה מיוחדים: `\x1e` (Record Separator — מפריד בין קומיטים) ו-`\x1f` (Unit Separator — מפריד בין שדות). שימוש בתווים האלה מונע שגיאות פירוק גם כשבהודעת הקומיט יש פסיקים, נקודותיים או תווים בעברית.
  * מחזירה עבור כל קומיט: `hash`, מערך `parents`, `author`, `date`, מערך `refs` (שמות ענפים/HEAD), `message`, ורשימת `files`.
* **`getRepositoryData(cwd)`** (שורות 100–120):
  * מריצה `git log --all --date=iso-strict --format=%x1e%H%x1f%P%x1f%an%x1f%aI%x1f%D%x1f%s --name-only --no-renames`.
  * מחשבת `fileCount` (כמות הקבצים הייחודיים בהיסטוריה) דרך `Set`, ומחזירה `{ commits, demo: false, fileCount }`. אם התיקייה אינה ריפוזיטורי Git, מחזירה את נתוני הדמו (`demo: true`).

#### 3. טעינת ה-HTML ואיתור התיקייה הפעילה (`שורות 122–143`)
* **`getWebviewHtml(webview, extensionUri)`** (שורות 122–128):
  * קוראת את `media/webview.html`, יוצרת `nonce` אקראי באורך 16 בתים (`crypto.randomBytes(16).toString('base64')`), ומחליפה את `{{cspSource}}` ו-`{{nonce}}` בתבנית ה-HTML לצורכי אבטחת Content Security Policy.
* **`getTargetCwd(currentCwd)`** (שורות 130–143):
  * בודקת את הקובץ הפעיל כרגע בעורך (`vscode.window.activeTextEditor`) כדי לדעת מאיזו תיקיית Workspace הגיע; אם אין קובץ טקסט ממוקד (למשל כשהפוקוס עבר לחלונית ה-Webview או לטרמינל), שומרת על `currentCwd` אם הוא עדיין פתוח ב-Workspace, ואחרת לוקחת את התיקייה הראשונה ב-`workspaceFolders`.

#### 4. הפעלת התוסף, מעקב הרקע ותקשורת עם החלונית (`שורות 145–357`)
הפונקציה **`activate(context)`** היא הלב של התוסף:
* יוצרת ערוץ לוגים בשם `'GitPulse Arcade'` (`createOutputChannel`) ומגדירה משתני מצב פנימיים: `panel`, `webviewReady`, `pendingMessages`, `pendingPanelCreation`, `activeCwd`, `currentSnapshot`, `pollInProgress`, `watchWarningShown`.
* **`postToWebview(message)`** (שורות 158–167): אם ה-Webview כבר שלח `'ready'` — מעבירה את ההודעה מיד (`panel.webview.postMessage`); אחרת שומרת אותה בתור `pendingMessages` כדי שהודעות לא יאבדו בזמן שהחלונית נטענת.
* **`sendHistory(targetCwd)`** (שורות 169–178): טוענת את ההיסטוריה מ-`getRepositoryData` (או נתוני דמו) ושולחת הודעת `{ type: 'history', ... }`.
* **`ensurePanel(targetCwd, options)`** (שורות 180–246):
  * מונעת פתיחת חלונות כפולים בעזרת `pendingPanelCreation`.
  * אם החלונית כבר פתוחה — מציגה/מקפיצה אותה קדימה עם `panel.reveal(..., preserveFocus)`.
  * אם החלונית סגורה — יוצרת אותה עם `vscode.window.createWebviewPanel`, כולל `enableScripts: true` ו-`retainContextWhenHidden: true` (ששומר את מצב המשחק והגרף גם כשעוברים לטאב אחר).
  * מאזינה להודעות מה-Webview (`onDidReceiveMessage`): בהודעת `'ready'` מסמנת `webviewReady = true` ושולחת את כל ההודעות שחיכו בתור; בהודעת `'refresh'` טוענת היסטוריה מחדש.
  * מאזינה לסגירת החלונית (`onDidDispose`) ומאפסת את `panel` ו-`webviewReady`.
* **`initSnapshot(cwd)` ו-`syncWatchedCwd(nextCwd)`** (שורות 248–274): לוקחות תמונת מצב התחלתית (baseline) של Git בלי להקפיץ משחק בטעינה ראשונית, ומעדכנות אם המשתמש פתח תיקייה חדשה.
* **`pollGitActivity()`** (שורות 276–324):
  * רצה כל 2 שניות באמצעות `setInterval` (שורות 327–330).
  * משווה את ה-snapshot החדש לקודם:
    * אם `snapshot.head !== previous.head` (וגם קיים `snapshot.head`): זוהה **`commit` חדש** -> רושמת ל-OutputChannel, פותחת/מקפיצה את החלונית, מרעננת היסטוריה ושולחת `{ type: 'gitActivity', kind: 'commit', signature: 'commit:...' }`.
    * אחרת, אם `snapshot.stagedSignature !== previous.stagedSignature` ויש תוכן ב-`snapshot.stagedChanges`: זוהה **`add` חדש** (שינוי חדש ב-staging) -> רושמת ל-OutputChannel, פותחת/מקפיצה את החלונית ושולחת `{ type: 'gitActivity', kind: 'add', signature: 'add:...' }`.
* **מאזיני סביבה ופקודה (שורות 332–352):** מאזינה לשינויים בתיקיות ה-Workspace (`onDidChangeWorkspaceFolders`), למעבר בין עורכים (`onDidChangeActiveTextEditor`), ורושמת את הפקודה `gitpulse.openGraph`.
* **`deactivate()`** (שורה 355): ניקוי הטיימר וערוץ הפלט מבוצע אוטומטית דרך `context.subscriptions`.

---

### ג. הקובץ `media/webview.html` (648 שורות) — הממשק, הגרף והמשחק
זהו קובץ HTML עצמאי שמכיל גם את ה-CSS, גם את ה-SVG של הגרף, וגם את מנוע המשחק ב-JavaScript.

#### 1. אבטחה ועיצוב (`שורות 1–114`)
* **שורה 6 (`Content-Security-Policy`):** מדיניות אבטחה מחמירה (`default-src 'none'`), שמאפשרת טעינת סגנונות וסקריפטים **רק** עם ה-`nonce` האקראי שהוזרק על ידי `extension.js`.
* **שורות 8–113 (`<style>`):**
  * הגדרת ערכת צבעי Dark Neon (`--bg: #090b12`, `--cyan: #31e7ff`, `--pink: #ff4fd8`, `--green: #4effa1`, `--amber: #ffc857`).
  * עיצוב שלד האפליקציה (`.hero`, `.stats`, `.toolbar`, `.graph-layout` עם גלילה ב-`.graph-scroll` והגדרת `.graph` ללא `height: 100%` כדי שהגלילה האנכית תציג את כל הקומיטים בצורה קריאה).
  * אנימציית `@keyframes fall` לקונפטי, והגדרת `.game-modal` כשכבת Overlay ממורכזת (`position: fixed; inset: 0; z-index: 30; display: none`) שהופכת גלויה כשמוסיפים לה את המחלקה `.open`.

#### 2. שלד הדף (`שורות 115–152`)
* **כותרת עליונה (`header.topline`):** לוגו, סטטוס ריפוזיטורי (`#repoStatus`), וכפתור הפעלה ידני למשחק (`#playButton`).
* **נתונים (`section.hero`):** סופרים (`#commitCount`, `#branchCount`, `#streakCount`).
* **סרגל חיפוש (`div.toolbar`):** תיבת חיפוש (`#search`) לסינון לפי קובץ, מחבר, ענף או הודעה.
* **אזור הגרף (`section.graph-layout`):** משמאל `<svg id="graph">` לגרף הקומיטים, ומימין `<aside id="inspector">` להסבר בעברית.
* **חגיגה ומודאל משחק:** `#combo` לבאנר עליון, ו-`#gameModal` שבתוכו `<canvas id="gameCanvas">`, תצוגת ניקוד (`#score`, `#bestScore`) וכפתור `#closeGame`.

#### 3. גרף ה-SVG וה-Inspector בעברית (`שורות 153–341`)
* **`branchName(ref)` ו-`branchColor(name)`** (שורות 169–176): מנקות תחיליות כמו `HEAD -> ` / `origin/` ומחשבות Hash דטרמיניסטי משם הענף לבחירת צבע קבוע מתוך 6 צבעי ניאון.
* **`conceptFor(commit, childCount)`** (שורות 184–189): קובעת איזה הסבר מושגי להציג בעברית:
  * אם `commit.parents.length > 1` -> **מיזוג (Merge)**
  * אם `childCount > 1` -> **פיצול ענף (Branch point)**
  * אם `!commit.parents.length` -> **קומיט ראשון (Initial commit)**
  * אחרת -> **קומיט (Commit)**
* **`renderInspector(commit)`** (שורות 190–210): מציגה בכתיבה בטוחה (`textContent`, למניעת XSS מתוך הודעות קומיט) את הכותרת, ה-hash המקוצר, המחבר, התאריך, רשימת הענפים, ההסבר בעברית ורשימת הקבצים שהשתנו.
* **`renderGraph()`** (שורות 211–294):
  * עוברת על כל הקומיטים מהחדש לישן ומחשבת לכל קומיט מסלול אופקי (`laneX` בעזרת `pendingParents`, כך שההורה הראשון ממשיך באותו קו והורים נוספים של מיזוג מקבלים מסלול חדש).
  * קובעת `viewBox`, `height` ו-`style.height = graphHeight + 'px'` לפי מספר הקומיטים (`top * 2 + commits.length * rowHeight`).
  * מציירת קווי חיבור עקומים (`<path>` עם עקומת Bézier) בצבע הענף בין כל קומיט להוריו.
  * מציירת שורות קליקות (`<g class="commit-row">`) עם עיגול, כותרת, תאריך ותגיות ענפים, ומסמנת שורות תואמות/עמומות לפי תיבת החיפוש (`#search`).
* **`updateHistory(data)`** (שורות 295–307): מעדכנת את המונים ואת `gameSeed = Math.max(1, commits.length * 7 + repoFileCount * 3)` שמכוון את קושי המשחק לפי גודל הפרויקט.
* **`window.addEventListener('message', ...)`** (שורות 309–322):
  * ב-`history`: מפעילה `updateHistory(data)`.
  * ב-`gitActivity`: בודקת ש-`data.signature !== lastHandledSignature` כדי לא להקפיץ פעמיים את אותו אירוע; אם `kind === 'commit'` קוראת ל-`celebrate()` (מעלה `streak` ויוצרת 32 חלקיקי קונפטי); אם `kind === 'add'` מציגה את הבאנר `'STAGED CHANGES DETECTED · BUG BLASTER READY'`; ובשני המקרים מפעילה `openGame()`.

#### 4. מנוע המשחק `Bug Blaster` (`שורות 342–646`)
* **`openGame()` ו-`closeGame()`** (שורות 368–392):
  * `openGame()` מוסיפה את `.open` ל-`#gameModal`, מאפסת ניקוד וקליעים, טוענת שיא שמור מ-`localStorage.getItem('gitpulseBest')`, מכוונת את רזולוציית ה-Canvas לפי `window.devicePixelRatio` (`resizeCanvas()`), ומפעילה את `requestAnimationFrame(gameLoop)`.
  * `closeGame()` עוצרת את האנימציה, מסירה את `.open` כדי לחשוף את גרף הקומיטים מתחת, ומאפסת את `lastHandledSignature = null` כדי שהאירוע הבא יוכל לפתוח את המשחק שוב.
* **`spawnHazard(width)`** (שורות 402–411): יוצרת בראש המסך אובייקט חדש — בהסתברות 58% **באג אדום** (`type: 'bug'`) ובהסתברות 42% **כדור קומיט ירוק** (`type: 'orb'`), במהירות שמושפעת מ-`gameSeed`.
* **`drawMascot(timestamp)`** (שורות 412–561): מציירת על ה-Canvas דמות של חתול ניאון עם אנימציות מתמטיות (`Math.sin`) לזנב מתנדנד, אוזניים זזות, מצמוץ עיניים, להבת סילון וניצוצות.
* **`gameLoop(timestamp)`** (שורות 562–633):
  * מנרמלת מהירות תנועה לפי זמן אמיתי (`factor = delta / 16.67`) כדי שהמשחק ירוץ באותו קצב בכל מסך.
  * מזיזה את החתול עם מקשי החצים (`ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`) ויורה לייזרים עם מקש הרווח (`' '`) במרווח של 220ms.
  * מחשבת התנגשויות (`Math.hypot`):
    * פגיעת שחקן בכדור ירוק (`orb`): `+10` נקודות.
    * פגיעת שחקן בבאג אדום (`bug`): `-5` נקודות.
    * פגיעת קליע בבאג אדום (`bug`): `+25` נקודות.
* **שורה 645:** `vscode.postMessage({ type: 'ready' });` — מודיעה ל-`extension.js` שהסקריפט עלה ואפשר לשלוח את כל ההודעות הממתינות.

---

### ד. הקבצים `media/gitpulse.svg` ו-`.gitignore`
* **`media/gitpulse.svg` (8 שורות):** אייקון וקטורי בגודל 16×16 המצייר ענף מתפצל ומתאחד בצבעי תכלת, ורוד וירוק ניאון.
* **`.gitignore` (5 שורות):** מונע הכנסת קבצים זמניים וחבילות `.vsix` לקומיטים של Git (`.vscode-test/`, `*.vsix`, `node_modules/`, `.DS_Store`, `Thumbs.db`).

---

## 4. איך להעלות את הפרויקט לאינטרנט כדי שכולם יראו ויוכלו להוריד (GitHub)

המקום הכי נכון ומקובל להעלות אליו את הפרויקט כדי **להפנות אליו את המורה ואת כל הכיתה בקישור אחד** הוא **GitHub** (ריפוזיטורי ציבורי + קישור הורדה לקובץ ההתקנה `.vsix` דרך **GitHub Releases**).

### שלב 1: יצירת ריפוזיטורי חדש ב-GitHub
1. היכנסו ל-[github.com](https://github.com) ולחצו על **`+`** בפינה העליונה -> **`New repository`**.
2. תנו שם לפרויקט, למשל: `gitpulse-arcade`.
3. בחרו **`Public`** (כדי שכל תלמיד והמורה יוכלו להיכנס לקישור בלי הרשאות מיוחדות).
4. **אל תסמנו** הוספת `README` או `.gitignore` (כי כבר יש אותם בפרויקט).
5. לחצו **`Create repository`** והעתיקו את כתובת ה-HTTPS שמופיעה (למשל `https://github.com/<USERNAME>/gitpulse-arcade.git`).

### שלב 2: שמירת הקוד והעלאה ל-GitHub מהתיקייה במחשב
פתחו טרמינל בתוך תיקיית הפרויקט `C:\Users\User\Desktop\gitpulse-arcade` והריצו:

```bash
git add README.md EXPLANATION.md package.json extension.js media/webview.html
git commit -m "feat: background Git watcher, scrollable graph, and full Hebrew guide"
git remote add origin https://github.com/<USERNAME>/gitpulse-arcade.git
git push -u origin main
```

*(הערה: הקובץ `gitpulse-arcade-1.0.0.vsix` מוחרג מ-Git בגלל `.gitignore`, וזה תקין — מעלים אותו בשלב הבא ב-Releases).*

### שלב 3: צירוף קובץ ההתקנה (`.vsix`) להורדה ישירה לכל הכיתה
1. בדף הריפוזיטורי שלכם ב-GitHub, לחצו בצד ימין על **`Releases`** -> **`Create a new release`**.
2. בשדה `Tag` כתבו `v1.0.0`, ובכותרת `GitPulse Arcade v1.0.0`.
3. גררו לאזור הקבצים למטה (`Attach binaries by dropping them here`) את הקובץ **`gitpulse-arcade-1.0.0.vsix`** מתוך התיקייה במחשב.
4. לחצו **`Publish release`**.

עכשיו יש לכם **קישור אחד** (`https://github.com/<USERNAME>/gitpulse-arcade`) שאפשר לשלוח למורה ולכיתה:
* המורה רואה בדף הראשי את כל הקבצים והקוד ואת `EXPLANATION.md` לקריאה ישירה בדפדפן.
* כל אחד בכיתה יכול להוריד את `gitpulse-arcade-1.0.0.vsix` מלשונית **Releases** ולהתקין אותו ב-VS Code תוך 30 שניות.

---

## 5. הוראות התקנה והרצה לכיתה ולמורה (אצלם במחשב)

דרישות מקדימות אצל כל משתמש: **VS Code** (גרסה 1.80+) ו-**Git** מותקן במחשב.

### שיטה 1: התקנה מקובץ ה-`.vsix` (מומלץ לכיתה ולמורה)
1. מורידים את הקובץ **`gitpulse-arcade-1.0.0.vsix`** (מדף ה-Releases ב-GitHub או מקובץ שנשלח לכיתה).
2. פותחים את **VS Code** -> נכנסים ללשונית **Extensions** (`Ctrl + Shift + X`).
3. לוחצים בפינה העליונה של חלונית התוספים על **`...`** -> **`Install from VSIX...`** ובוחרים את הקובץ.
   *(לחלופין בטרמינל: `code --install-extension gitpulse-arcade-1.0.0.vsix --force`)*.
4. מרעננים את VS Code (`Ctrl + Shift + P` -> **`Developer: Reload Window`**) או פותחים את VS Code מחדש.

### שיטה 2: הרצה ישירה מתוך קוד המקור (`F5`)
1. משכפלים/מורידים את הפרויקט מ-GitHub (`git clone ...`) ופותחים את תיקיית `gitpulse-arcade` ב-**VS Code**.
2. לוחצים **`F5`** — נפתח חלון **Extension Development Host** שבו התוסף פעיל ישירות מתוך הקוד (אין צורך ב-`npm install`).

### איך בודקים את התוסף בפעולה?
1. פותחים ב-VS Code תיקיית פרויקט כלשהי עם Git (לפחות קומיט אחד).
2. **פתיחת הגרף:** לוחצים על האייקון של **GitPulse** בראש לשונית **Source Control**, או `Ctrl + Shift + P` -> **`GitPulse: Open Interactive Git Graph & Arcade`**.
3. **הקפצת המשחק ב-`git add`:** משנים שורה בקובץ, שומרים (`Ctrl + S`), ומריצים `git add .` (או `+` ב-Source Control) — תוך עד 2 שניות המשחק **Bug Blaster** קופץ אוטומטית.
4. **צפייה בוויזואליזציה:** לוחצים **`Esc`** (או **`Close · Esc`**) לסגירת חלון המשחק ורואים את הגרף והסברי המושגים בעברית מאחוריו.
5. **חגיגה ב-`git commit`:** מבצעים `git commit -m "test"` — הגרף מתעדכן ומופיעים באנר **COMBO** וקונפטי.
