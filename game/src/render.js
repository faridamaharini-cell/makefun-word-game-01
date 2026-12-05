// CHAINWORDS — the view: every pixel the player (and the judge) sees.
// Plain DOM, no canvas: tiles are buttons, the HUD is panels, and each
// screen — how-to, play, game over — is one overlay. The layout is built
// once; update() repaints it from the game state.

import { COLORS, GRID_SIZE, MIN_WORD, PERFECT_LINK_BONUS, ROUND_SECONDS, SURGE_BONUS, SURGE_STEPS } from './config.js';
import {
  SCREEN_HOWTO,
  SCREEN_OVER,
  SCREEN_PLAY,
  chainMultiplier,
  currentWord,
  gradeFor,
  hintCount,
  nextSurge,
  previewPoints,
} from './game.js';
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
      <div class="meter" title="Chain progress to the next surge"><div id="meter-fill" class="meter-fill"></div><span id="meter-label" class="meter-label"></span></div>
      <div class="board-box">
        <div id="board" class="board" role="grid" aria-label="Letter board"></div>
        <svg id="trace-svg" class="trace-svg" aria-hidden="true"></svg>
        <div id="popup" class="popup" aria-hidden="true"></div>
        <div id="banner" class="banner" aria-hidden="true"></div>
      </div>
      <div class="wordbar">
        <span class="word-label">WORD</span>
        <span id="current-word" class="current-word">—</span>
        <span id="preview" class="preview"></span>
      </div>
      <div class="actions">
        <button id="btn-submit" class="btn primary">✓ SUBMIT WORD</button>
        <button id="btn-clear" class="btn">✕ CLEAR</button>
        <button id="btn-hint" class="btn">💡 HINT (3)</button>
        <button id="btn-howto" class="btn">? HOW TO PLAY</button>
      </div>
      <p id="message" class="message" role="status"></p>
    </section>
    <aside class="side">
      <div class="panel">
        <h2>⛓️ THE CHAIN RULE</h2>
        <p id="chain-rule">First word: any word, 3+ letters.<br>After that, every word must <b>start with the last letter</b> of the word before it.</p>
        <p class="next">NEXT WORD MUST START WITH <b id="required-letter" class="req">—</b></p>
        <p id="link-line" class="link-line"></p>
        <p id="hint" class="hint"></p>
      </div>
      <div class="panel">
        <h2>📜 WORDS FOUND <span id="found-count">0</span></h2>
        <ol id="found-list" class="found"></ol>
      </div>
      <div class="panel tips">
        <h2>💡 SCORING</h2>
        <p>Letter points × chain multiplier (up to 3.0x). Gold tiles ★ count double. Words of 6+ letters earn +15.</p>
        <p>⛓ <b>Perfect Link +25:</b> start the next word on the exact tile the last word ended on.</p>
        <p>⚡ <b>Surges:</b> chain ×3 → +25, ×5 → +50, ×8 → +100.</p>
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
    meterFill: root.querySelector('#meter-fill'),
    meterLabel: root.querySelector('#meter-label'),
    currentWord: root.querySelector('#current-word'),
    preview: root.querySelector('#preview'),
    message: root.querySelector('#message'),
    requiredLetter: root.querySelector('#required-letter'),
    linkLine: root.querySelector('#link-line'),
    hint: root.querySelector('#hint'),
    hintBtn: root.querySelector('#btn-hint'),
    foundList: root.querySelector('#found-list'),
    foundCount: root.querySelector('#found-count'),
    overlay: root.querySelector('#overlay'),
    board: root.querySelector('#board'),
    traceSvg: root.querySelector('#trace-svg'),
    popup: root.querySelector('#popup'),
    banner: root.querySelector('#banner'),
    tiles: [...root.querySelectorAll('.tile')],
  };

  // Ephemeral view state the game does not own: what the popup/banner last
  // showed (so update() does not replay them) and the cached hint count.
  let lastPopupKey = null;
  let lastBannerKey = null;
  let hintCache = { key: '', text: '' };
  let hintFlashTimer = null;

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
      // The tile the last word ended on: starting here is a PERFECT LINK.
      const isLink =
        game.lastEnd !== null && game.lastEnd[0] === row && game.lastEnd[1] === col && game.chain > 0;
      el.classList.toggle('link', isLink);
      el.classList.toggle('in-trace', pathHas(game.trace, row, col));
      el.style.setProperty('--order', traceIndex >= 0 ? `"${traceIndex + 1}"` : '""');
    });
  }

  /** Draw the traced path as one connected line over the board. */
  function paintTrace() {
    const svg = els.traceSvg;
    const box = els.board.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    if (game.trace.length < 2) {
      svg.innerHTML = '';
      return;
    }
    const points = game.trace.map(([row, col]) => {
      const el = els.tiles[row * GRID_SIZE + col];
      const r = el.getBoundingClientRect();
      return `${r.left - box.left + r.width / 2},${r.top - box.top + r.height / 2}`;
    });
    svg.innerHTML =
      `<polyline points="${points.join(' ')}" fill="none" stroke="#f2b134" stroke-width="7" ` +
      `stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>` +
      points
        .map((p) => {
          const [x, y] = p.split(',');
          return `<circle cx="${x}" cy="${y}" r="7" fill="#ff7a59" stroke="#fff" stroke-width="2"/>`;
        })
        .join('');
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
    // The link tile: where a PERFECT LINK starts, in plain words.
    els.linkLine.textContent =
      game.lastEnd !== null && game.chain > 0
        ? `⛓ Start on the outlined tile for a PERFECT LINK +${PERFECT_LINK_BONUS}.`
        : '';
    // Live hint line, cached per board state so the full-board scan that
    // counts matching words runs only when the chain actually moves.
    const hintKey = `${game.requiredStart ?? ''}|${game.usedWords.size}|${game.screen}`;
    if (hintCache.key !== hintKey) {
      if (game.screen !== SCREEN_PLAY) {
        hintCache = { key: hintKey, text: '' };
      } else if (game.requiredStart) {
        const n = hintCount(game, game.requiredStart);
        hintCache = {
          key: hintKey,
          text:
            n > 0
              ? `💡 ${n} word${n === 1 ? '' : 's'} on this board start${n === 1 ? 's' : ''} with ${game.requiredStart}.`
              : `💡 No word on this board starts with ${game.requiredStart} — submit any valid word to restart the chain at 1.0x.`,
        };
      } else {
        const n = hintCount(game, null);
        hintCache = { key: hintKey, text: `💡 This board hides ${n} words. First word: any word, 3+ letters.` };
      }
    }
    els.hint.textContent = hintCache.text;
    els.hintBtn.textContent = `💡 HINT (${game.hintsLeft})`;
    els.hintBtn.disabled = game.hintsLeft <= 0 || game.screen !== SCREEN_PLAY;
    // Surge meter: progress from the last milestone to the next one.
    const next = nextSurge(game);
    if (next === null) {
      els.meterFill.style.width = '100%';
      els.meterLabel.textContent = '⚡ ALL SURGES FIRED';
    } else {
      const prev = SURGE_STEPS.filter((s) => s < next).pop() ?? 0;
      const frac = Math.min(1, Math.max(0, (game.chain - prev) / (next - prev)));
      els.meterFill.style.width = `${Math.round(frac * 100)}%`;
      els.meterLabel.textContent = `⚡ NEXT SURGE ×${next} (+${SURGE_BONUS[next]}) — chain ×${game.chain}`;
    }
    els.foundCount.textContent = String(game.wordsFound.length);
    els.foundList.innerHTML = game.wordsFound
      .slice(-8)
      .reverse()
      .map(
        (entry) =>
          `<li><span class="fw">${entry.word}${entry.perfect ? ' ⛓' : ''}${entry.rescue ? ' ↻' : ''}</span><span class="fp">+${entry.points}</span><span class="fc">×${entry.chain}</span></li>`,
      )
      .join('');
    // Floating score popup, once per scored word.
    const scored = game.lastScored;
    const popupKey = scored ? `${scored.word}|${scored.points}|${game.wordsFound.length}` : null;
    if (popupKey && popupKey !== lastPopupKey) {
      lastPopupKey = popupKey;
      els.popup.textContent = `+${scored.points}${scored.perfect ? ' ⛓' : ''}${scored.surge > 0 ? ' ⚡' : ''}`;
      els.popup.classList.remove('show');
      void els.popup.offsetWidth;
      els.popup.classList.add('show');
    } else if (!popupKey) {
      lastPopupKey = null;
    }
    // Surge / perfect-link banner, once per bonus fired.
    const bonus = game.lastBonus;
    const bannerKey = bonus ? `${bonus.kind}|${bonus.text}|${game.wordsFound.length}` : null;
    if (bannerKey && bannerKey !== lastBannerKey) {
      lastBannerKey = bannerKey;
      els.banner.textContent = bonus.text;
      els.banner.className = `banner show ${bonus.kind}`;
      clearTimeout(els.banner._t);
      els.banner._t = setTimeout(() => els.banner.classList.remove('show'), 2200);
    } else if (!bannerKey) {
      lastBannerKey = null;
    }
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
          <span class="ex-word">CA<b class="link-letter">T</b></span><span class="ex-arrow">→ last letter <b>T</b> →</span><span class="ex-word"><b class="link-letter">T</b>IGE<b class="link-letter">R</b></span><span class="ex-arrow">→ last letter <b>R</b> →</span><span class="ex-word"><b class="link-letter">R</b>AIN</span>
        </div>
        <p class="howto-chain-note">The circled letters are the chain: each word hands its last letter to the next one.</p>
        <ol class="rules">
          <li><b>Trace</b> a word: drag or click adjacent tiles, 3+ letters, each tile once.</li>
          <li><b>Chain it:</b> the next word must start with the last letter. Chaining raises your multiplier up to <b>3.0x</b>.</li>
          <li><b>⛓ Perfect Link +25:</b> start the next word on the <b>exact tile</b> the last word ended on — the outlined tile.</li>
          <li><b>⚡ Surges:</b> chain ×3 → +25, ×5 → +50, ×8 → +100. Watch the meter fill.</li>
          <li><b>Gold tiles ★</b> count double. Words of 6+ letters earn <b>+15</b>. Stuck? <b>HINT</b> shows a starting tile (3 per round).</li>
          <li><b>120 seconds.</b> Break the chain and the multiplier resets to 1.0x — but any valid word restarts a new chain, so a round never dead-ends.</li>
        </ol>
        <button id="btn-start" class="btn primary big">▶ START PLAYING</button>
        <p class="howto-foot">Keyboard: type letters to trace · Enter to submit · Backspace to undo</p>
      </div>`;
      els.overlay.querySelector('#btn-start').addEventListener('click', () => {
        game.onStart?.();
      });
    } else if (game.screen === SCREEN_OVER) {
      const best = game.wordsFound.slice().sort((a, b) => b.points - a.points)[0];
      const grade = gradeFor(game.score);
      const gradeNote = { S: 'Flawless chaining!', A: 'A sharp chain!', B: 'Solid round!', C: 'Warm up and go again!' }[grade];
      els.overlay.className = 'overlay show';
      els.overlay.innerHTML = `
      <div class="card over">
        <div class="howto-kicker">TIME'S UP — ROUND OVER</div>
        <h1>FINAL SCORE<br><span class="final-score">${game.score}</span></h1>
        <div class="grade-line"><span class="grade grade-${grade}">${grade}</span><span class="grade-note">${gradeNote}</span></div>
        <div class="stats">
          <div><b>${game.wordsFound.length}</b><span>words found</span></div>
          <div><b>×${game.bestChain}</b><span>best chain</span></div>
          <div><b>${game.perfectLinks}</b><span>perfect links ⛓</span></div>
          <div><b>${game.surges.length > 0 ? `⚡×${game.surges.length}` : '—'}</b><span>surges fired</span></div>
          <div><b>${best ? best.word : '—'}</b><span>best word${best ? ` (+${best.points})` : ''}</span></div>
        </div>
        <ol class="found over-list">
          ${game.wordsFound.slice(-8).reverse().map((entry) => `<li><span class="fw">${entry.word}${entry.perfect ? ' ⛓' : ''}${entry.rescue ? ' ↻' : ''}</span><span class="fp">+${entry.points}</span><span class="fc">×${entry.chain}</span></li>`).join('') || '<li>No words found — try again!</li>'}
        </ol>
        <button id="btn-again" class="btn primary big">↻ PLAY AGAIN — NEW BOARD</button>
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
    paintTrace();
    paintHud();
    paintOverlay();
  }

  /** Flash a tile for two seconds (the HINT target). */
  function flashHint(row, col) {
    const el = els.tiles[row * GRID_SIZE + col];
    if (!el) return;
    el.classList.add('hint-flash');
    clearTimeout(hintFlashTimer);
    hintFlashTimer = setTimeout(() => el.classList.remove('hint-flash'), 2000);
  }

  return { update, els, flashHint };
}
