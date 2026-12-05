# CHAINWORDS — Link the letters. Keep the chain alive.

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/faridamaharini-cell/makefun-word-game-01/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/faridamaharini-cell/makefun-word-game-01/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

Entry for [Build a Word Game People Want to Play](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01): a small, complete, original word game that runs in desktop Chrome from static files, no install and no network.

## The game

Trace words through a 5×5 letter grid — then **chain them**: every new word must start with the **last letter** of the word before it. CAT → TIGER → RAIN. That one rule turns a familiar letter grid into a hunt where every word you find decides what you can play next.

- **Trace:** drag (or type) through adjacent tiles, 3+ letters, each tile once. Your path is drawn as a line, so you always see the word you are building.
- **Chain:** chaining raises your multiplier up to **3.0x**. Break the chain — wrong start letter, a word outside the dictionary, or a repeat — and it resets to 1.0x. But any valid word restarts a new chain at 1.0x, so a round never dead-ends.
- **⛓ Perfect Link +25:** start the next word on the **exact tile** the last word ended on (the outlined tile) for a +25 bonus.
- **⚡ Surges:** chain ×3 → +25, ×5 → +50, ×8 → +100. The meter under the chain badge shows the next one.
- **Gold tiles ★** count double. Words of 6+ letters earn **+15**. Stuck? **HINT** flashes a starting tile (3 per round), and the hint line always tells you how many words on the board start with the letter you need.
- **120 seconds** a round. Score, chain, timer, words found and the next required letter are always on screen. The round ends with a letter grade (S/A/B/C), your best chain, perfect links and surges.

## How to play it

Serve `game/` with any static server and open `index.html`, or run the hand-in program:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Keyboard: type letters to trace, Enter to submit, Backspace to undo, Escape to clear. Mouse: press and drag through tiles, release to submit.

Screenshots in `screenshots/` are real renders of the game in a browser: the how-to screen, a round in progress (a Perfect Link just fired, trace line drawn), a hot chain at surge ×5, and the final score with its grade. `?shot=start|play|play2|end&seed=1` stages each scene deterministically.

## Files

- `game/index.html` + `game/src/` — the game, split by job: `config.js` (tuning), `words.js` (dictionary), `grid.js` (board + word search), `game.js` (rules + scoring), `render.js` (the view), `input.js` (pointer + keyboard), `shots.js` (screenshot scenes), `main.js` (bootstrap).
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `vendor/makefun-game.ts` — the dossier house's library, unchanged from the kit.
