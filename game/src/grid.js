// CHAINWORDS — the board: dealing letters, tracing paths, finding words.
// A tile is { letter, gold }. A path is a list of [row, col] cells, each
// used once, each step to one of the 8 neighbouring cells.

import { GRID_SIZE, GOLD_CHANCE, LETTER_BAG } from './config.js';
import { isPrefix, isWord } from './words.js';

/** Deterministic random source, so a seed always deals the same board. */
export function mulberry32(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deal one board: 25 tiles, about one in eight of them gold. */
export function dealBoard(random) {
  const tiles = [];
  for (let row = 0; row < GRID_SIZE; row += 1) {
    const line = [];
    for (let col = 0; col < GRID_SIZE; col += 1) {
      const letter = LETTER_BAG[Math.floor(random() * LETTER_BAG.length)];
      line.push({ letter, gold: random() < GOLD_CHANCE });
    }
    tiles.push(line);
  }
  return tiles;
}

export function wordOf(tiles, path) {
  return path.map(([row, col]) => tiles[row][col].letter).join('');
}

export function neighbours(row, col) {
  const out = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE) out.push([r, c]);
    }
  }
  return out;
}

export function isAdjacent(path, row, col) {
  if (path.length === 0) return true;
  const [lastRow, lastCol] = path[path.length - 1];
  return Math.abs(lastRow - row) <= 1 && Math.abs(lastCol - col) <= 1;
}

export function pathHas(path, row, col) {
  return path.some(([r, c]) => r === row && c === col);
}

/**
 * Every word the board hides (length 3+, in the dictionary), found by a
 * depth-first walk pruned on dictionary prefixes. Used to make sure a dealt
 * board is playable, and by the screenshot autopilot to play real words.
 * `startsWith` narrows the hunt to words beginning with one letter (the
 * chain rule); pass null for any start.
 */
export function findWords(tiles, startsWith = null, limit = 400) {
  const found = new Map();
  const seen = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(false));

  function walk(row, col, path, text) {
    if (found.size >= limit) return;
    seen[row][col] = true;
    path.push([row, col]);
    const next = text + tiles[row][col].letter;
    if (next.length >= 3 && isWord(next)) {
      if (!found.has(next)) found.set(next, [...path]);
    }
    if (isPrefix(next)) {
      for (const [r, c] of neighbours(row, col)) {
        if (!seen[r][c]) walk(r, c, path, next);
      }
    }
    path.pop();
    seen[row][col] = false;
  }

  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let col = 0; col < GRID_SIZE; col += 1) {
      if (startsWith && tiles[row][col].letter !== startsWith) continue;
      walk(row, col, [], '');
      if (found.size >= limit) return [...found.entries()];
    }
  }
  return [...found.entries()];
}

/** Deal until the board hides at least `need` words (max 40 tries). */
export function dealPlayableBoard(random, need = 12) {
  let tiles = dealBoard(random);
  let words = findWords(tiles, null, need);
  let tries = 1;
  while (words.length < need && tries < 40) {
    tiles = dealBoard(random);
    words = findWords(tiles, null, need);
    tries += 1;
  }
  return { tiles, words };
}
