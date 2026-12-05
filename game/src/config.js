// CHAINWORDS — configuration: one place for every number the game tunes by.
// The board is a 5x5 grid of letter tiles. A word is traced through adjacent
// tiles (8 directions, each tile once). Every word after the first must start
// with the last letter of the previous word: that is the chain rule, the twist
// at the heart of the game.

export const GRID_SIZE = 5;
export const MIN_WORD = 3;
export const ROUND_SECONDS = 120;
export const GOLD_CHANCE = 0.12;

// Letter points, Scrabble-style: rare letters pay more.
export const LETTER_POINTS = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5,
  L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4,
  W: 4, X: 8, Y: 4, Z: 10,
};

// How often each letter is dealt onto the board, roughly English frequency
// with vowels boosted so short words stay findable.
export const LETTER_BAG =
  'AAAAAAAAABBCCDDDDEEEEEEEEEEEEFFGGGHHHIIIIIIIIIJKLLLLMMNNNNNNOOOOOOOOPPQRRRRRRSSSSTTTTTTUUUUVVWWXYYZ';

// Chain multiplier: each chained word in a row adds +0.5x, capped at 3x.
// A word of 6+ letters adds a length bonus on top.
export const CHAIN_STEP = 0.5;
export const CHAIN_MAX = 3.0;
export const LONG_WORD_AT = 6;
export const LONG_WORD_BONUS = 15;

// A gold tile doubles the letter it carries.
export const GOLD_MULTIPLIER = 2;

// PERFECT LINK: when the next word starts on the exact tile where the
// previous word ended, the link is perfect — a flat bonus on top of the
// word, and the chain keeps climbing. The chain is spatial now, not just
// alphabetical: the player can SEE where the next word should begin.
export const PERFECT_LINK_BONUS = 25;

// SURGE: chaining this many words in a row fires a surge bonus, once each.
// Surges give the round an arc — the player is always one word away from
// the next payoff.
export const SURGE_STEPS = [3, 5, 8];
export const SURGE_BONUS = { 3: 25, 5: 50, 8: 100 };

// HINT: how many times a round the player may ask for a starting tile.
export const HINTS_PER_ROUND = 3;

// Look of the game: deep teal board, warm amber accents, cream tiles.
export const COLORS = {
  page: '#0d2b2e',
  panel: '#123a3e',
  panelEdge: '#1f5a60',
  ink: '#f4ead8',
  dim: '#9dbfb3',
  accent: '#f2b134',
  accentInk: '#241a00',
  tile: '#f7efdc',
  tileInk: '#17323a',
  gold: '#f2b134',
  chain: '#ff7a59',
  good: '#7fd08a',
  bad: '#ff6b5e',
};
