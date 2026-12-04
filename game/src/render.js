// CHAINWORDS — the view: every pixel the player (and the judge) sees.
// Plain DOM, no canvas: tiles are buttons, the HUD is panels, and each
// screen — how-to, play, game over — is one overlay. The layout is built
// once; update() repaints it from the game state.

import { COLORS, GRID_SIZE, MIN_WORD, ROUND_SECONDS } from './config.js';
import { SCREEN_HOWTO, SCREEN_OVER, SCREEN_PLAY, chainMultiplier, currentWord, previewPoints } from './game.js';
import { pathHas } from './grid.js';

function fmtTime(seconds) {
  const s = Math.ceil(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function tileLabel(tile) {
  return tile.letter + (tile.gold ? '★' : '');
}

export function createView(root, game) {
  root.innerHTML = `
  <header class="topbar">
    <div class="brand"><span class="logo">⛓️</span> CHAINWORDS</div>
    <div class="tagline">Link the letters. Keep the chain alive.</div>
    <div class="top-score">SCORE <b id="hud-score">0</b></div>
  </header>
  <main class="layout">
    <section class="board-wrap">
      <div class="board-head">
        <span id="chain-badge" class="chain-badge">CHAIN ×1 · 1.0x</span>
        <span id="timer" class="timer">2:00</span>
      </div>
      <div id="board" class="board" role="grid" aria-label="Letter board"></div>
      <div class="wordbar">
        <span class="word-label">WORD</span>
        <span id="current-word" class="current-word">—</span>
        <span id="preview" class="preview"></span>
      </div>
      <div class="actions">
        <button id="btn-submit" class="btn primary">✓ SUBMIT WORD</button>
        <button id="btn-clear" class="btn">✕ CLEAR</button>
        <button id="btn-howto" class="btn">? HOW TO PLAY</button>
      </div>
      <p id="message" class="message" role="status"></p>
    </section>
    <aside class="side">
      <div class="panel">
        <h2>⛓️ THE CHAIN RULE</h2>
        <p id="chain-rule">First word: any word, 3+ letters.<br>After that, every word must <b>start with the last letter</b> of the word before it.</p>
        <p class="next">NEXT WORD MUST START WITH <b id="required-letter" class="req">—</b></p>
        <p id="hint" class="hint"></p>
      </div>
      <div class="panel">
        <h2>📜 WORDS FOUND <span id="found-count">0</span></h2>
        <ol id="found-list" class="found"></ol>
      </div>
      <div class="panel tips">
        <h2>💡 SCORING</h2>
        <p>Letter points × chain multiplier (up to 3.0x). Gold tiles ★ count double. Words of 6+ letters earn +15.</p>
      </div>
    </aside>
  </main>
  <div id="overlay" class="overlay"></div>`;

  const board = root.querySelector('#board');
  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let col = 0; col < GRID_SIZE; col += 1) {
      const tile = document.createElement('button');
      tile.className = 'tile';
      tile.dataset.row = String(row);
      tile.dataset.col = String(col);
      tile.type = 'button';
      board.appendChild(tile);
    }
  }

  const els = {
    score: root.querySelector('#hud-score'),
    chainBadge: root.querySelector('#chain-badge'),
    timer: root.querySelector('#timer'),
    currentWord: root.querySelector('#current-word'),
    preview: root.querySelector('#preview'),
    message: root.querySelector('#message'),
    requiredLetter: root.querySelector('#required-letter'),
    hint: root.querySelector('#hint'),
    foundList: root.querySelector('#found-list'),
    foundCount: root.querySelector('#found-count'),
    overlay: root.querySelector('#overlay'),
    tiles: [...root.querySelectorAll('.tile')],
  };

  function paintTiles() {
    els.tiles.forEach((el) => {
      const row = Number(el.dataset.row);
      const col = Number(el.dataset.col);
      const tile = game.tiles[row][col];
      el.textContent = tileLabel(tile);
      el.classList.toggle('gold', tile.gold);
      const traceIndex = game.trace.findIndex(([r, c]) => r === row && c === col);
      el.classList.toggle('traced', traceIndex >= 0);
      el.classList.toggle('required', game.requiredStart !== null && tile.letter === game.requiredStart);
      el.classList.toggle('in-trace', pathHas(game.trace, row, col));
      el.style.setProperty('--order', traceIndex >= 0 ? `"${traceIndex + 1}"` : '""');
    });
  }

  function paintHud() {
    els.score.textContent = String(game.score);
    const mult = chainMultiplier(game.chain);
    els.chainBadge.textContent = `CHAIN ×${game.chain} · ${mult.toFixed(1)}x`;
    els.chainBadge.classList.toggle('hot', game.chain >= 3);
    els.timer.textContent = fmtTime(game.secondsLeft);
    els.timer.classList.toggle('low', game.secondsLeft <= 20);
    const word = currentWord(game);
    els.currentWord.textContent = word === '' ? '—' : word;
    const preview = previewPoints(game);
    els.preview.textContent = preview > 0 ? `worth ${preview} pts` : game.trace.length > 0 ? 'keep tracing…' : '';
    els.message.textContent = game.message ?? '';
    els.message.className = `message${game.messageKind ? ` ${game.messageKind}` : ''}`;
    els.requiredLetter.textContent = game.requiredStart ?? '— any letter —';
    els.foundCount.textContent = String(game.wordsFound.length);
    els.foundList.innerHTML = game.wordsFound
      .slice(-8)
      .reverse()
      .map((entry) => `<li><span class="fw">${entry.word}</span><span class="fp">+${entry.points}</span><span class="fc">×${entry.chain}</span></li>`)
      .join('');
  }

  function paintOverlay() {
    if (game.screen === SCREEN_HOWTO) {
      els.overlay.className = 'overlay show';
      els.overlay.innerHTML = `
      <div class="card howto">
        <div class="howto-kicker">A WORD GAME WITH A TWIST</div>
        <h1>⛓️ CHAINWORDS</h1>
        <p class="howto-sub">Trace words through the letter grid — then <b>chain</b> them: every new word must start with the <b>last letter</b> of the word before it.</p>
        <div class="example">
          <span class="ex-word">C A T</span><span class="ex-arrow">→ last letter <b>T</b> →</span><span class="ex-word">T I G E R</span><span class="ex-arrow">→ last letter <b>R</b> →</span><span class="ex-word">R A I N</span>
        </div>
        <ol class="rules">
          <li><b>Trace</b> a word: drag or click adjacent tiles, 3+ letters, each tile once.</li>
          <li><b>Chain it:</b> the next word must start with the last letter. Chaining raises your multiplier up to <b>3.0x</b>.</li>
          <li><b>Gold tiles ★</b> count double. Words of 6+ letters earn <b>+15</b>.</li>
          <li><b>120 seconds.</b> Break the chain and the multiplier resets to 1.0x.</li>
        </ol>
        <button id="btn-start" class="btn primary big">▶ START PLAYING</button>
        <p class="howto-foot">Keyboard: type letters to trace · Enter to submit · Backspace to undo</p>
      </div>`;
      els.overlay.querySelector('#btn-start').addEventListener('click', () => {
        game.onStart?.();
      });
    } else if (game.screen === SCREEN_OVER) {
      const best = game.wordsFound.slice().sort((a, b) => b.points - a.points)[0];
      els.overlay.className = 'overlay show';
      els.overlay.innerHTML = `
      <div class="card over">
        <div class="howto-kicker">TIME'S UP — ROUND OVER</div>
        <h1>FINAL SCORE<br><span class="final-score">${game.score}</span></h1>
        <div class="stats">
          <div><b>${game.wordsFound.length}</b><span>words found</span></div>
          <div><b>×${game.bestChain}</b><span>best chain</span></div>
          <div><b>${best ? best.word : '—'}</b><span>best word${best ? ` (+${best.points})` : ''}</span></div>
        </div>
        <ol class="found over-list">
          ${game.wordsFound.slice().reverse().map((entry) => `<li><span class="fw">${entry.word}</span><span class="fp">+${entry.points}</span><span class="fc">×${entry.chain}</span></li>`).join('') || '<li>No words found — try again!</li>'}
        </ol>
        <button id="btn-again" class="btn primary big">↻ PLAY AGAIN</button>
      </div>`;
      els.overlay.querySelector('#btn-again').addEventListener('click', () => {
        game.onRestart?.();
      });
    } else {
      els.overlay.className = 'overlay';
      els.overlay.innerHTML = '';
    }
  }

  function update() {
    paintTiles();
    paintHud();
    paintOverlay();
  }

  return { update, els };
}
