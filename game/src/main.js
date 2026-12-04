// CHAINWORDS — bootstrap: build the game, paint it, run the clock.
// ?seed=N deals a fixed board; ?shot=start|play|play2|end freezes one
// screenshot scene instead of starting the clock.

import { createGame, startRound, tick } from './game.js';
import { createView } from './render.js';
import { attachInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? '1') || 1;
const shot = params.get('shot');

const game = createGame(seed);
const root = document.getElementById('app');
const view = createView(root, game);
attachInput(view, game);

game.onStart = () => {
  startRound(game);
  view.update();
};
game.onRestart = () => {
  const fresh = createGame(game.seed + 1);
  Object.assign(game, fresh);
  startRound(game);
  view.update();
};

if (shot) {
  // Screenshot mode: stage one frozen scene, no clock, no input needed.
  game.screen = stageShot(shot, game);
  view.update();
} else {
  view.update();
  setInterval(() => {
    if (game.screen === 'play') {
      tick(game, 0.25);
      view.update();
    }
  }, 250);
}
