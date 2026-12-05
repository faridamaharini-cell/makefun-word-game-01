// CHAINWORDS — screenshot scenes behind ?shot=start|play|play2|end.
// Each scene plays the real rules forward from a fresh board for a fixed
// number of moves, steered by a simple autopilot (longest chain-legal word
// on the board), so every frame is what a real round looks like and the
// same seed always gives the same frame. Nothing here is staged by hand:
// the score, the chain and the words found all come from submitWord.

import { SCREEN_OVER, SCREEN_PLAY, startRound, submitWord, tick } from './game.js';
import { findWords } from './grid.js';

/** Longest unused word the board offers that obeys the chain rule. */
function bestMove(game) {
  const options = findWords(game.tiles, game.requiredStart, 400)
    .filter(([word]) => !game.usedWords.has(word))
    .sort((a, b) => b[0].length - a[0].length || b[0].localeCompare(a[0]));
  // Prefer a PERFECT LINK (4+ letters, starting on the tile the last word
  // ended on): the screenshots should show the twist, not just long words.
  const perfect = options.filter(
    ([word, path]) =>
      game.lastEnd !== null &&
      path[0][0] === game.lastEnd[0] &&
      path[0][1] === game.lastEnd[1] &&
      word.length >= 4,
  );
  if (perfect.length > 0) return perfect[0];
  if (options.length > 0) return options[0];
  // Rescue: no chain-legal word left — any unused word restarts the chain
  // at 1.0x, so the autopilot (and the player) never dead-ends.
  const rescue = findWords(game.tiles, null, 400)
    .filter(([word]) => !game.usedWords.has(word))
    .sort((a, b) => b[0].length - a[0].length || b[0].localeCompare(a[0]));
  return rescue[0] ?? null;
}

/** Play one autopilot word through the real submit path. */
function playOne(game) {
  const move = bestMove(game);
  if (!move) return false;
  const [, path] = move;
  game.trace = [...path];
  submitWord(game);
  return true;
}

/** Play up to `count` words, then leave a partial trace on the next word. */
function playAndTrace(game, count) {
  for (let i = 0; i < count; i += 1) {
    if (!playOne(game)) break;
  }
  const next = bestMove(game);
  if (next) {
    const [, path] = next;
    game.trace = path.slice(0, Math.min(3, path.length));
  }
}

/**
 * Put `game` into the named scene and return the screen to show.
 * start: the how-to screen over a fresh board.
 * play: a round in progress, 3 words in, chain building, a PERFECT LINK
 *   just fired, timer ~1:23, the next word half-traced with its line drawn.
 * play2: a hot round, 6 words in, surge ×5 fired, big score, a long word traced.
 * end: the round over after a full round of real play, with its grade.
 */
export function stageShot(name, game) {
  if (name !== 'play' && name !== 'play2' && name !== 'end') {
    return 'howto';
  }
  startRound(game);
  game.screen = SCREEN_PLAY;
  if (name === 'play') {
    playAndTrace(game, 3);
    game.elapsed = 37;
    game.secondsLeft = 120 - 37;
  } else if (name === 'play2') {
    playAndTrace(game, 6);
    game.elapsed = 74;
    game.secondsLeft = 120 - 74;
  } else {
    for (let i = 0; i < 12; i += 1) {
      if (!playOne(game)) break;
    }
    game.elapsed = 120;
    tick(game, 0);
    return SCREEN_OVER;
  }
  return SCREEN_PLAY;
}
