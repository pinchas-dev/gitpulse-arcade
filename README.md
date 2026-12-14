# GitPulse Arcade

GitPulse Arcade is a dependency-free Visual Studio Code extension for exploring real Git history, learning Git concepts, and taking a quick arcade break. It is written in plain JavaScript and opens a self-contained, dark neon webview.

## סקירה בעברית

> למדריך המלא בעברית (הסבר מפורט למטלה, תרשים זרימה, והוראות התקנה והרצה לכל אחד בכיתה דרך `.vsix` או `F5`) ראו את הקובץ `EXPLANATION.md` בתיקיית הפרויקט.

GitPulse Arcade מציג גרף אינטראקטיבי של היסטוריית Git, מאפשר לחפש קומיטים לפי קובץ, מחבר או ענף, ומסביר מושגים חשובים בעברית. כשנוצר קומיט חדש מופיעה חגיגת קומבו. המשחק Bug Blaster מוסיף אתגר קצר בהשראת העבודה עם ענפים: יורים בבאגים אדומים ואוספים קומיטים נקיים.

## Features

- **Interactive history graph:** Reads commits, parent hashes, authors, timestamps, branch/ref decorations, messages, and changed file names from the opened workspace using the local `git` executable.
- **Search and branch colors:** Filter immediately by commit message, file name, author, or branch. Commits on different refs receive consistent neon colors and visible branch badges.
- **Hebrew commit inspector:** Select a graph node to see the commit summary, changed files, merge status, and a beginner-friendly Hebrew explanation of the related Git concept.
- **Live Git activity:** Checks `git rev-parse HEAD` and `git diff --cached --name-status` every two seconds while the panel is open. New commits refresh the graph and celebrate with a banner, confetti, and session streak; new staged changes and commits are logged to the `GitPulse Arcade` OutputChannel and open Bug Blaster once per activity signature. Closing the game resets the signature guard for the next activity.
- **Bug Blaster:** A keyboard-controlled Canvas mini-game seeded from the repository's commit and distinct-file counts. Pilot an animated neon cat mascot with twitching ears, blinking eyes, a swishing tail, and a jet flame. Move with the arrow keys, fire with Space, blast red merge-conflict bugs, and collect green clean-commit orbs.
- **Graceful fallback:** A missing workspace, non-Git folder, or empty repository shows sample history instead of a blank screen.
- **Source Control shortcut:** Open the graph from the Source Control title bar or run `GitPulse: Open Interactive Git Graph & Arcade` from the Command Palette.

## Run and develop

1. Open this folder in Visual Studio Code.
2. Press **F5** to launch the Extension Development Host.
3. In the new window, open a Git repository (or leave the workspace empty to see demo data).
4. Run **GitPulse: Open Interactive Git Graph & Arcade** from the Command Palette, or select the GitPulse icon in the Source Control title bar.
5. To verify the extension JavaScript syntax, run `npm run check` (or `node --check extension.js`). No dependency installation or build step is needed.

## Architecture

- `package.json` declares the extension entry point, activation command, and Source Control title-bar menu item.
- `extension.js` registers the command, executes read-only Git history and `HEAD` queries with Node's `child_process`, supplies demo data when needed, and manages the webview lifecycle and polling timer.
- `media/webview.html` contains the responsive interface, SVG graph, Hebrew inspector, celebration animation, and Canvas game. It uses a restrictive Content Security Policy with a per-panel nonce and accepts Git data through VS Code's webview message API.

The extension reads history from the first currently opened workspace folder. Live detection watches the current `HEAD`; it does not alter repository files or run Git write commands. Git history is newest-first, and the graph shows parent relationships present in the returned history.
