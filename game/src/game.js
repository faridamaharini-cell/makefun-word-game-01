// CHAINWORDS — the game itself: state, scoring, the chain rule, the clock.
// Screens: 'howto' (rules + start), 'play' (the round), 'over' (results).
// The chain rule: after the first word, each new word must start with the
// last letter of the previous word. Chaining keeps the multiplier climbing;
// a word that breaks the chain, or is not a word at all, resets it.

import {
  CHAIN_MAX,
  CHAIN_STEP,
  GOLD_MULTIPLIER,
  HINTS_PER_ROUND,
  LETTER_POINTS,
  LONG_WORD_AT,
  LONG_WORD_BONUS,
  MIN_WORD,
  PERFECT_LINK_BONUS,
  ROUND_SECONDS,
  SURGE_BONUS,
  SURGE_STEPS,
} from './config.js';
import { dealPlayableBoard, findWords, mulberry32, wordOf } from './grid.js';
import { isWord } from './words.js';

export const SCREEN_HOWTO = 'howto';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

export function chainMultiplier(chain) {
  return Math.min(CHAIN_MAX, 1 + CHAIN_STEP * Math.max(0, chain - 1));
}

/** Points for one accepted word, before the chain multiplier is applied. */
export function basePoints(tiles, path) {
  let total = 0;
  for (const [row, col] of path) {
    const tile = tiles[row][col];
    total += LETTER_POINTS[tile.letter] * (tile.gold ? GOLD_MULTIPLIER : 1);
  }
  const word = wordOf(tiles, path);
  if (word.length >= LONG_WORD_AT) total += LONG_WORD_BONUS;
  return total;
}

export function createGame(seed = 1) {
  const random = mulberry32(seed);
  const { tiles } = dealPlayableBoard(random);
  return {
    seed,
    random,
    tiles,
    screen: SCREEN_HOWTO,
    score: 0,
    chain: 0,
    bestChain: 0,
    wordsFound: [],
    usedWords: new Set(),
    bestWord: null,
    bestWordPoints: 0,
    secondsLeft: ROUND_SECONDS,
    requiredStart: null,
    // Where the last accepted word ended: starting the next word on this
    // exact tile is a PERFECT LINK (+25). The chain lives on the board.
    lastEnd: null,
    perfectLinks: 0,
    // Surge milestones already fired this round (chain counts, e.g. [3, 5]).
    surges: [],
    hintsLeft: HINTS_PER_ROUND,
    // Last bonus fired, for the banner/popup: { kind, text } or null.
    lastBonus: null,
    trace: [],
    message: null,
    messageKind: null,
    lastScored: null,
    elapsed: 0,
    finished: false,
  };
}

export function startRound(game) {
  game.screen = SCREEN_PLAY;
  game.score = 0;
  game.chain = 0;
  game.bestChain = 0;
  game.wordsFound = [];
  game.usedWords = new Set();
  game.bestWord = null;
  game.bestWordPoints = 0;
  game.secondsLeft = ROUND_SECONDS;
  game.requiredStart = null;
  game.lastEnd = null;
  game.perfectLinks = 0;
  game.surges = [];
  game.hintsLeft = HINTS_PER_ROUND;
  game.lastBonus = null;
  game.trace = [];
  game.message = null;
  game.lastScored = null;
  game.elapsed = 0;
  game.finished = false;
}

export function currentWord(game) {
  return wordOf(game.tiles, game.trace);
}

/** What the trace is worth right now, live, before it is submitted. */
export function previewPoints(game) {
  if (game.trace.length < MIN_WORD) return 0;
  return Math.round(basePoints(game.tiles, game.trace) * chainMultiplier(game.chain + 1));
}

function setMessage(game, text, kind) {
  game.message = text;
  game.messageKind = kind;
}

/**
 * Submit the traced word. Returns true when it scores. The chain rule and
 * the dictionary are both enforced here, and the message says exactly why
 * a word was refused, so the player always knows what to do next.
 *
 * RESCUE RULE (v2): a valid word that starts with the wrong letter still
 * scores — at 1.0x, with no chain bonus — and restarts a NEW chain from
 * its own last letter. A round can never dead-end on a board with no
 * chain-legal word left; chaining stays strictly better (up to 3.0x plus
 * Perfect Links and Surges), but the player is never stuck.
 */
export function submitWord(game) {
  const word = currentWord(game);
  const path = game.trace;
  game.trace = [];
  if (word.length < MIN_WORD) {
    setMessage(game, `Too short — words need ${MIN_WORD}+ letters.`, 'bad');
    return false;
  }
  if (!isWord(word)) {
    game.chain = 0;
    setMessage(game, `"${word}" is not in the dictionary — chain reset.`, 'bad');
    return false;
  }
  if (game.usedWords.has(word)) {
    setMessage(game, `"${word}" already found — try another.`, 'bad');
    return false;
  }
  const breaksChain = game.requiredStart !== null && word[0] !== game.requiredStart;
  if (breaksChain) {
    const gained = basePoints(game.tiles, path);
    game.chain = 1;
    game.bestChain = Math.max(game.bestChain, game.chain);
    game.score += gained;
    game.usedWords.add(word);
    game.wordsFound.push({ word, points: gained, chain: game.chain, perfect: false, rescue: true });
    if (gained > game.bestWordPoints) {
      game.bestWord = word;
      game.bestWordPoints = gained;
    }
    game.requiredStart = word[word.length - 1];
    game.lastEnd = path[path.length - 1];
    game.lastScored = { word, points: gained, chain: game.chain, perfect: false, surge: 0, rescue: true };
    game.lastBonus = null;
    setMessage(
      game,
      `"${word}" +${gained} pts — chain restarted at 1.0x. Next word starts with ${game.requiredStart}.`,
      'good',
    );
    return true;
  }
  const perfect =
    game.lastEnd !== null && path[0][0] === game.lastEnd[0] && path[0][1] === game.lastEnd[1];
  let gained = Math.round(basePoints(game.tiles, path) * chainMultiplier(game.chain + 1));
  if (perfect) gained += PERFECT_LINK_BONUS;
  game.chain += 1;
  game.bestChain = Math.max(game.bestChain, game.chain);
  if (perfect) game.perfectLinks += 1;
  // Surge: the first time the chain reaches a milestone, pay the bonus.
  let surge = 0;
  if (SURGE_STEPS.includes(game.chain) && !game.surges.includes(game.chain)) {
    surge = SURGE_BONUS[game.chain];
    game.surges.push(game.chain);
    gained += surge;
  }
  game.score += gained;
  game.usedWords.add(word);
  game.wordsFound.push({ word, points: gained, chain: game.chain, perfect, rescue: false });
  if (gained > game.bestWordPoints) {
    game.bestWord = word;
    game.bestWordPoints = gained;
  }
  game.requiredStart = word[word.length - 1];
  game.lastEnd = path[path.length - 1];
  game.lastScored = { word, points: gained, chain: game.chain, perfect, surge };
  if (surge > 0) {
    game.lastBonus = { kind: 'surge', text: `⚡ SURGE ×${game.chain} — +${surge} bonus!` };
  } else if (perfect) {
    game.lastBonus = { kind: 'perfect', text: `⛓ PERFECT LINK +${PERFECT_LINK_BONUS}!` };
  } else {
    game.lastBonus = null;
  }
  const mult = chainMultiplier(game.chain);
  const extra = [
    perfect ? `PERFECT LINK +${PERFECT_LINK_BONUS}` : null,
    surge > 0 ? `SURGE +${surge}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  setMessage(
    game,
    `"${word}" +${gained} pts — chain x${game.chain} (${mult.toFixed(1)}x).` +
      (extra ? ` ${extra}.` : '') +
      ` Next word starts with ${game.requiredStart}.`,
    'good',
  );
  return true;
}

/** Advance the clock by dt seconds; the round ends at zero. */
export function tick(game, dt) {
  if (game.screen !== SCREEN_PLAY || game.finished) return;
  game.elapsed += dt;
  game.secondsLeft = Math.max(0, ROUND_SECONDS - game.elapsed);
  if (game.secondsLeft <= 0) {
    game.finished = true;
    game.screen = SCREEN_OVER;
    game.message = null;
  }
}

/** Words the board hides that start with `letter` (for the hint line). */
export function hintCount(game, letter) {
  if (!letter) return findWords(game.tiles, null, 999).length;
  return findWords(game.tiles, letter, 999).length;
}

/** The chain count the next surge fires at, or null when all are spent. */
export function nextSurge(game) {
  for (const step of SURGE_STEPS) {
    if (!game.surges.includes(step)) return step;
  }
  return null;
}

/**
 * Spend one hint: the first tile of the best chain-legal word on the board.
 * Prefers a PERFECT LINK opening (4+ letters) over the longest word, so a
 * hint teaches the twist instead of just handing over points. Returns
 * { tile: [row, col], word } or null when nothing is playable.
 */
export function useHint(game) {
  if (game.hintsLeft <= 0) return null;
  const options = findWords(game.tiles, game.requiredStart, 400).filter(
    ([word]) => !game.usedWords.has(word),
  );
  if (options.length === 0) return null;
  const perfect = options.filter(
    ([word, path]) =>
      game.lastEnd !== null &&
      path[0][0] === game.lastEnd[0] &&
      path[0][1] === game.lastEnd[1] &&
      word.length >= 4,
  );
  const pool = perfect.length > 0 ? perfect : options;
  pool.sort((a, b) => b[0].length - a[0].length || b[0].localeCompare(a[0]));
  const [word, path] = pool[0];
  game.hintsLeft -= 1;
  return { tile: path[0], word };
}

/** Letter grade for a final score: what the end screen shows. */
export function gradeFor(score) {
  if (score >= 700) return 'S';
  if (score >= 500) return 'A';
  if (score >= 300) return 'B';
  return 'C';
}
