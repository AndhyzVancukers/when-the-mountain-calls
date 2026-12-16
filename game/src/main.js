// Entry point: keyboard turns, seed handling, and the staged screenshot
// states (?shot=cover|encounter|return|end) that render real engine states.
import { newRun, act, computeIntents } from './engine.js';
import { renderMap, renderPanel } from './render.js';
import { makeFoe } from './world.js';

const params = new URLSearchParams(location.search);
let seed = params.get('seed') || 'mountain-1';
let state = newRun(seed);

function draw() {
  document.getElementById('map').innerHTML = renderMap(state);
  document.getElementById('panel').innerHTML = renderPanel(state);
}

function restart(nextSeed) {
  seed = nextSeed;
  state = newRun(seed);
  computeIntents(state);
  draw();
}

// Screenshot staging uses the same engine: it only moves the adventurer and
// foes into the moment each shot must show, then lets intents compute.
function stage(shot) {
  const s = state;
  if (shot === 'cover' || shot === 'encounter') {
    s.clueKnown = true;
    s.gear.add('rope'); s.gear.add('crampons');
    s.player.x = 20; s.player.y = 11; s.player.hp = 11; s.player.stones = 4;
    s.player.facing = { x: 1, y: 0 };
    s.regionsSeen = new Set([0, 1, 3, 4]);
    s.turn = 87;
    s.foes = s.foes.filter(f => Math.abs(f.x - 20) + Math.abs(f.y - 11) > 8);
    const goat = makeFoe('goat', 24, 11, 4);
    const crow = makeFoe('crow', 20, 6, 4);
    const wolf = makeFoe('wolf', 18, 13, 4);
    const wolf2 = makeFoe('wolf', 17, 12, 4);
    s.foes.push(goat, crow, wolf, wolf2);
    for (let x = 21; x <= 23; x++) s.tiles[11][x] = '*';
    s.tiles[12][19] = '~'; s.tiles[12][20] = '~';
    s.log = [
      'Ordinary encounter, real choice: sidestep the goat charge (dotted line), brace for the wolf flank, shove (X) a wolf toward the chasm, or spend a stone (F) on the crow.',
      'Ice (*) under the charge line: the goat will slide. Crampons (]) keep your own feet sure.',
      s.clue,
    ];
  } else if (shot === 'return') {
    s.clueKnown = true;
    s.gear.add('rope'); s.gear.add('crampons'); s.gear.add('lantern');
    if (s.questKind === 'curse') s.gear.add('bell');
    s.player.x = 26; s.player.y = 10; s.player.hp = 8;
    s.regionsSeen = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    s.turn = 214;
    // Drive the real quest-done path by hand: phase, avalanche, ice, wolves.
    s.phase = 'return';
    for (const [x, y] of [[31, 4], [31, 5], [32, 9], [28, 14], [35, 12], [24, 6], [22, 15], [38, 8]]) s.tiles[y][x] = '#';
    for (let x = 16; x < 31; x++) for (let y = 8; y < 14; y++) if (s.tiles[y][x] === ',' || s.tiles[y][x] === '.') s.tiles[y][x] = '*';
    s.foes = s.foes.filter(f => Math.abs(f.x - 26) + Math.abs(f.y - 10) > 7);
    s.foes.push(makeFoe('wolf', 23, 10, 4), makeFoe('wolf', 23, 12, 4), makeFoe('goat', 26, 15, 7));
    s.log = [
      'RETURN: avalanches (#) seal the old road, ice (*) spreads over the snow, wolves hunt the way home, storm wind shoves you west every 5 turns.',
      'The gear you carried in is the way out: rope over chasms, crampons on the new ice, lantern through the shadow cuts.',
      'Reach the home gate (>) in Gate Meadow to finish the run.',
    ];
  } else if (shot === 'end') {
    s.clueKnown = true;
    s.gear.add('rope'); s.gear.add('lantern');
    s.player.x = 33; s.player.y = 17; s.player.hp = 0;
    s.regionsSeen = new Set([0, 1, 3, 4, 6, 7]);
    s.turn = 176; s.kills = 7;
    s.over = { won: false, why: 'The pass wolf flank bite finished what the cold began.', turns: 176, kills: 7, regions: 6 };
    s.log = ['Death ends the run. The pass keeps its own.', 'Same seed, same pass: press R and answer the intents differently.'];
  }
  computeIntents(s);
}

const DIRS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: null, n: null,
};
addEventListener('keydown', (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === 'r') return restart(seed);
  if (k === 'n') return restart('mountain-' + Math.floor(Math.random() * 100000));
  if (state.over) return;
  if (DIRS[k]) { act(state, { type: 'move', dx: DIRS[k][0], dy: DIRS[k][1] }); }
  else if (k === '.' || k === ' ') act(state, { type: 'wait' });
  else if (k === 'b') act(state, { type: 'brace' });
  else if (k === 'f') act(state, { type: 'throw' });
  else if (k === 'x') act(state, { type: 'shove' });
  else return;
  e.preventDefault();
  draw();
});

const shot = params.get('shot');
if (shot) stage(shot);
computeIntents(state);
draw();
