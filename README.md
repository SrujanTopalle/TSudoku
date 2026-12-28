# Sudoku

A Sudoku game that runs on your phone like an app, without an app store. Install it from your browser, then play offline.

**Play:** `https://srujantopalle.github.io/TSudoku/`

## Features

- Five difficulty levels, from Easy to Master
- Every puzzle is generated on your phone and has exactly one solution
- Hints that teach you the next move instead of just filling in a number
- Optional countdown timer (0:30 to 59:59)
- Optional mistake limit (1 to 10)
- Options to turn off notes or hints for a harder game
- Notes, erase, undo and pause
- Automatic saving, so you can resume where you left off
- Statistics: games won and best time for each level
- Works offline, in portrait and landscape
- No accounts, ads or tracking

## Install it on your home screen

Open the play link above while you are online, then follow the steps for your phone. Button names can differ slightly between versions.

### iPhone or iPad with Safari

1. Open the link in **Safari**.
2. Tap the **Share** button. In the compact layout, tap **⋯** first, then **Share**.
3. Scroll down and tap **Add to Home Screen**. If it is missing, tap **Edit Actions** and add it.
4. Turn on **Open as Web App**, if you see that switch.
5. Tap **Add**.

### iPhone or iPad with Chrome

1. Open the link in **Chrome**.
2. Tap the **Share** button next to the address bar.
3. Tap **Add to Home Screen**.
4. Turn on **Open as Web App**, if you see that switch.
5. Tap **Add**.

### Android with Chrome

1. Open the link in **Chrome**.
2. Tap the **⋮** menu next to the address bar.
3. Tap **Install and create shortcut**, then **Install**. Some versions call this **Add to Home screen** or **Install app**.
4. Follow the prompts.

### After installing

1. Open the game from the new icon once while you are still online.
2. To check that it works offline, turn on Airplane Mode, close the game and open it again.

**Install first, then play.** On iPhone, progress made in the browser may not carry over to the home screen app.

## Your saved games

Saved games and statistics stay on your device. They are not backed up or synced.

- **iPhone and iPad:** deleting the home screen icon can erase them.
- **Android:** clearing Chrome's site data erases them.

## Updates

New versions download by themselves when you are online. Open the game, close it fully and open it again. The version number is at the bottom of the start screen. You do not need to reinstall.

## How to play

Fill the grid so that every row, column and 3x3 box contains the numbers 1 to 9 once each. Tap a cell, then tap a number. Turn on **Notes** to pencil in several possibilities.

| Level | What it takes |
|---|---|
| Easy | Checking each 3x3 box is enough |
| Medium | Rows and columns need checking too |
| Hard | Ruling out numbers for a single cell, plus a few pair patterns at most |
| Expert | Several pair patterns |
| Master | Advanced patterns such as triples or X-Wing, but never guessing |

### Hints

**Hint** finds the easiest next move on the grid and explains it in stages:

1. Where to look
2. Why the move works
3. The number, if you tap **Show number**

A hint only counts as used when you tap **Show number**. A game won with hints cannot set a best time.

## Host your own copy

1. Fork this repository, or upload its files to a new public one.
2. Go to **Settings > Pages > Deploy from a branch**, choose `main` and `/ (root)`, then save.
3. After a minute or two, open `https://YOUR-USERNAME.github.io/REPOSITORY-NAME/`.

## Development

Plain HTML, CSS and JavaScript, with no dependencies or build step. To run it locally:

```
python -m http.server 8000
```

Then open `http://localhost:8000`.

When you release a change, raise the version in both `sw.js` and `index.html`. Otherwise installed copies keep the old files. Add any new app file to the list in `sw.js` so that it works offline.

| Files | Purpose |
|---|---|
| `solver.js`, `grader.js`, `generator.js`, `generator-worker.js` | Create and rate puzzles |
| `game.js`, `hint.js`, `clock.js`, `storage.js` | Rules, hints, timing and saving |
| `app.js`, `*-screen.js`, `wheel.js`, `dom.js`, `styles.css` | Screens and layout |
| `index.html`, `manifest.webmanifest`, `sw.js`, `icons/` | Installing and offline use |
