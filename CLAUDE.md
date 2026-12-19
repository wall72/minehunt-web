# MineHunt — project notes

Series game (Summing / FruitsNINE / SameGame / Lights Out / Rush Hour /
Sokoban / Bejeweled / Vexed): keep the bright series look, `logic.js` +
tests, vanilla JS UI, localStorage keys prefixed `minehunt-`, Apps Script
leaderboard, PWA, GitHub Pages via Actions.

Rules that must not drift:

- Minesweeper: Normal = 9x9, 10 mines; Hard = 12 cols x 14 rows, 32
  mines. Mines are placed only after the first reveal, excluding the
  tapped cell and its neighbors, so the first tap always opens an area.
  Win = every non-mine cell revealed; records rank by seconds ascending
  per mode. Rules are stated in README and How to Play; keep in sync.
- Long-press / right-click / flag-mode toggle places flags; tapping a
  revealed number whose flagged neighbors equal the number chords.
  Timer starts on the first reveal. Mine counter = mines - flags.
- Saved game (`minehunt-save`, version 1) is restored only when
  `isValidSavedGame` accepts it; e2e seeds that exact format, reloads,
  and wins.
- Unit tests simulate 1,000 boards per mode (first-tap safety, exact
  mine count); do not weaken that.
- Ship a real PNG `apple-touch-icon.png` (180x180) in the repo root,
  linked with the per-game query `?v=minehunt3` for both apple-touch-icon
  and rel=icon. Include the PNG in the workflow cp list and the service
  worker shell.
- Bump `CACHE` in `sw.js` in the same commit whenever a shell file
  changes, and update the e2e cache-version expectation with it.
- `config.js` ships with an empty `leaderboardApiUrl`; the real Apps
  Script URL goes in the `LEADERBOARD_API_URL` repository variable,
  never in git.
