// CHAINWORDS — the game itself: state, scoring, the chain rule, the clock.
// Screens: 'howto' (rules + start), 'play' (the round), 'over' (results).
// The chain rule: after the first word, each new word must start with the
// last letter of the previous word. Chaining keeps the multiplier climbing;
// a word that breaks the chain, or is not a word at all, resets it.

import {
  CHAIN_MAX,
  CHAIN_STEP,
  GOLD_MULTIPLIER,
  LETTER_POINTS,
  LONG_WORD_AT,
  LONG_WORD_BONUS,
  MIN_WORD,
  ROUND_SECONDS,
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
 */
export function submitWord(game) {
  const word = currentWord(game);
  const path = game.trace;
  game.trace = [];
  if (word.length < MIN_WORD) {
    setMessage(game, `Too short — words need ${MIN_WORD}+ letters.`, 'bad');
    return false;
  }
  if (game.requiredStart && word[0] !== game.requiredStart) {
    game.chain = 0;
    setMessage(game, `Chain broken! Next word must start with ${game.requiredStart}.`, 'bad');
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
  const gained = Math.round(basePoints(game.tiles, path) * chainMultiplier(game.chain + 1));
  game.chain += 1;
  game.bestChain = Math.max(game.bestChain, game.chain);
  game.score += gained;
  game.usedWords.add(word);
  game.wordsFound.push({ word, points: gained, chain: game.chain });
  if (gained > game.bestWordPoints) {
    game.bestWord = word;
    game.bestWordPoints = gained;
  }
  game.requiredStart = word[word.length - 1];
  game.lastScored = { word, points: gained, chain: game.chain };
  const mult = chainMultiplier(game.chain);
  setMessage(
    game,
    `"${word}" +${gained} pts — chain x${game.chain} (${mult.toFixed(1)}x). Next word starts with ${game.requiredStart}.`,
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
