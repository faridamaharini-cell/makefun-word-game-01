// CHAINWORDS — input: pointer tracing and keyboard play.
// Pointer: press on a tile and drag through adjacent tiles (or click tiles
// one by one); release submits the word. Keyboard: type letters to extend
// the trace along adjacent matching tiles, Enter submits, Backspace undoes.

import { isAdjacent, pathHas } from './grid.js';
import { SCREEN_PLAY, submitWord, useHint } from './game.js';

export function attachInput(view, game) {
  const board = view.els.tiles[0].parentElement;
  let dragging = false;

  function cellFromEvent(event) {
    const el = event.target.closest('.tile');
    if (!el) return null;
    return [Number(el.dataset.row), Number(el.dataset.col)];
  }

  function tryAdd(row, col) {
    if (game.screen !== SCREEN_PLAY) return;
    if (pathHas(game.trace, row, col)) return;
    if (!isAdjacent(game.trace, row, col)) return;
    game.trace.push([row, col]);
    view.update();
  }

  function finishTrace() {
    if (game.trace.length < 2) {
      game.trace = [];
      view.update();
      return;
    }
    submitWord(game);
    view.update();
  }

  board.addEventListener('pointerdown', (event) => {
    const cell = cellFromEvent(event);
    if (!cell) return;
    dragging = true;
    game.trace = [];
    tryAdd(cell[0], cell[1]);
    board.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  });

  board.addEventListener('pointerover', (event) => {
    if (!dragging) return;
    const cell = cellFromEvent(event);
    if (cell) tryAdd(cell[0], cell[1]);
  });

  board.addEventListener('pointerup', () => {
    if (!dragging) return;
    dragging = false;
    finishTrace();
  });

  board.addEventListener('pointercancel', () => {
    dragging = false;
    game.trace = [];
    view.update();
  });

  document.addEventListener('keydown', (event) => {
    if (game.screen !== SCREEN_PLAY) {
      if (event.key === 'Enter' && game.screen !== SCREEN_PLAY) {
        const start = document.querySelector('#btn-start');
        const again = document.querySelector('#btn-again');
        (start ?? again)?.click();
      }
      return;
    }
    if (event.key === 'Enter') {
      finishTrace();
      return;
    }
    if (event.key === 'Backspace') {
      game.trace.pop();
      view.update();
      return;
    }
    if (event.key === 'Escape') {
      game.trace = [];
      view.update();
      return;
    }
    if (/^[a-zA-Z]$/.test(event.key)) {
      const letter = event.key.toUpperCase();
      // Find an adjacent unused tile carrying this letter (nearest first).
      const last = game.trace[game.trace.length - 1];
      const candidates = [];
      for (let row = 0; row < game.tiles.length; row += 1) {
        for (let col = 0; col < game.tiles[row].length; col += 1) {
          if (game.tiles[row][col].letter !== letter) continue;
          if (pathHas(game.trace, row, col)) continue;
          if (last && !isAdjacent(game.trace, row, col)) continue;
          candidates.push([row, col]);
        }
      }
      if (candidates.length > 0) {
        // Prefer the link tile: typing the required letter on the tile the
        // last word ended on is a PERFECT LINK.
        candidates.sort(([r1, c1], [r2, c2]) => {
          const link1 = game.lastEnd && r1 === game.lastEnd[0] && c1 === game.lastEnd[1] ? 0 : 1;
          const link2 = game.lastEnd && r2 === game.lastEnd[0] && c2 === game.lastEnd[1] ? 0 : 1;
          return link1 - link2;
        });
        game.trace.push(candidates[0]);
        view.update();
      }
    }
  });

  document.querySelector('#btn-submit')?.addEventListener('click', () => {
    finishTrace();
  });
  document.querySelector('#btn-clear')?.addEventListener('click', () => {
    game.trace = [];
    view.update();
  });
  document.querySelector('#btn-hint')?.addEventListener('click', () => {
    const hint = useHint(game);
    if (hint) {
      view.flashHint(hint.tile[0], hint.tile[1]);
      game.message = `💡 Start your next word on the flashing tile — a ${hint.word.length}-letter word begins there.`;
      game.messageKind = 'good';
    } else if (game.hintsLeft <= 0) {
      game.message = 'No hints left this round.';
      game.messageKind = 'bad';
    } else {
      game.message = 'No chain-legal word on this board — submit any word to reset the chain.';
      game.messageKind = 'bad';
    }
    view.update();
  });
  document.querySelector('#btn-howto')?.addEventListener('click', () => {
    game.screen = 'howto';
    view.update();
  });
}
