// World generation: a seeded mountain pass of nine connected regions (3x3).
// The seed picks exactly one quest, hides one true clue, and lays out the gear
// that gates the danger ahead: rope for chasms, crampons for ice, a lantern
// for the shadowed cuts, and the ward-bell that breaks a curse.
import { makeRng } from './rng.js';

export const W = 46;
export const H = 24;
export const REGION_NAMES = [
  'Gate Meadow', 'Pine Shelf', 'Scree Bowl',
  'Wind Cut', 'The Frozen Stair', 'Crow Roost',
  'Shadow Gorge', 'Bell Hollow', 'The High Shrine',
];
export const QUESTS = {
  relic: { label: 'Recover the Sun Relic', glyph: '&', verb: 'take the relic, then carry it home' },
  curse: { label: 'Break the Pass Curse', glyph: '+', verb: 'ring the ward-bell at the cursed shrine, then return' },
  beast: { label: 'Drive Out the Pass Beast', glyph: 'W', verb: 'drive the beast from the pass, then return' },
};
export const GEAR = {
  rope: { glyph: '=', name: 'climbing rope', use: 'cross chasms (~) anywhere' },
  crampons: { glyph: ']', name: 'iron crampons', use: 'walk ice (*) without sliding' },
  lantern: { glyph: '!', name: 'storm lantern', use: 'shadow cuts (:) deal no cold damage' },
  bell: { glyph: 'o', name: 'ward-bell', use: 'breaks the curse at the shrine (+)' },
};

export const regionOf = (x, y) => Math.min(2, Math.floor(y / (H / 3))) * 3 + Math.min(2, Math.floor(x / (W / 3)));

export function generatePass(seedText) {
  const rng = makeRng(seedText);
  const questKind = rng.pick(Object.keys(QUESTS));
  const tiles = [];
  for (let y = 0; y < H; y++) {
    tiles.push([]);
    for (let x = 0; x < W; x++) tiles[y].push(x === 0 || y === 0 || x === W - 1 || y === H - 1 ? '^' : '.');
  }
  const put = (x, y, t) => { if (x > 0 && y > 0 && x < W - 1 && y < H - 1) tiles[y][x] = t; };
  const free = (x, y) => tiles[y] && tiles[y][x] === '.';

  for (let i = 0; i < 150; i++) {
    const x = rng.int(1, W - 2), y = rng.int(1, H - 2);
    if (rng.chance(0.35 + x / W * 0.4)) put(x, y, rng.chance(0.6) ? '#' : 'T');
  }
  for (let i = 0; i < 90; i++) put(rng.int(8, 30), rng.int(1, H - 2), ',');
  for (let i = 0; i < 70; i++) {
    const x = rng.int(15, 30), y = rng.int(8, 15);
    if (tiles[y][x] !== '#') put(x, y, '*');
  }
  // Two chasm lines with narrow bridges: the rope turns them into roads.
  const bridges = [];
  for (const cx of [15, 30]) {
    const bridgeY = rng.int(3, H - 4);
    bridges.push({ x: cx, y: bridgeY });
    for (let y = 1; y < H - 1; y++) put(cx, y, y === bridgeY ? '=' : '~');
  }
  for (let i = 0; i < 46; i++) {
    const x = rng.int(2, 14), y = rng.int(16, 22);
    if (tiles[y][x] === '.') put(x, y, ':');
  }
  for (let i = 0; i < 30; i++) {
    const x = rng.int(31, 44), y = rng.int(1, 7);
    if (tiles[y][x] === '.') put(x, y, ':');
  }

  const start = { x: 2, y: 4 };
  const gate = { x: 1, y: 4 };
  for (let y = 2; y <= 6; y++) for (let x = 1; x <= 5; x++) put(x, y, '.');
  tiles[gate.y][gate.x] = '>';

  const questSite = { x: rng.int(39, 43), y: rng.int(18, 21) };
  for (let y = questSite.y - 1; y <= questSite.y + 1; y++)
    for (let x = questSite.x - 1; x <= questSite.x + 1; x++) put(x, y, '.');

  // A guaranteed winding road: start -> both bridges -> quest site. Rock and
  // pine give way; chasms do not, so the bridges (or the rope) still matter.
  const carve = (a, b) => {
    let { x, y } = a;
    while (x !== b.x || y !== b.y) {
      if (tiles[y][x] === '#' || tiles[y][x] === 'T') tiles[y][x] = '.';
      // Align with a bridge row before stepping onto its chasm column.
      const nextX = x + Math.sign(b.x - x);
      const crossesChasm = tiles[y] && tiles[y][nextX] === '~';
      if (x !== b.x && !crossesChasm && (y === b.y || rng.chance(0.6))) x = nextX;
      else if (y !== b.y) y += Math.sign(b.y - y);
      else x = nextX;
    }
    if (tiles[y][x] === '#' || tiles[y][x] === 'T') tiles[y][x] = '.';
  };
  carve(start, { x: bridges[0].x - 1, y: bridges[0].y }); carve({ x: bridges[0].x - 1, y: bridges[0].y }, bridges[0]);
  carve(bridges[0], { x: bridges[0].x + 2, y: bridges[0].y });
  carve({ x: bridges[0].x + 2, y: bridges[0].y }, { x: bridges[1].x - 1, y: bridges[1].y });
  carve({ x: bridges[1].x - 1, y: bridges[1].y }, bridges[1]);
  carve(bridges[1], { x: bridges[1].x + 2, y: bridges[1].y });
  carve({ x: bridges[1].x + 2, y: bridges[1].y }, questSite);
  tiles[gate.y][gate.x] = '>';
  for (const b of bridges) tiles[b.y][b.x] = '=';

  // Reachable without any gear, so every seed is finishable.
  const reachable = new Set([start.x + ',' + start.y]);
  const queue = [start];
  while (queue.length) {
    const c = queue.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = c.x + dx, y = c.y + dy, k = x + ',' + y;
      const t = tiles[y] && tiles[y][x];
      if (!t || reachable.has(k) || ['^', '#', 'T', '~'].includes(t)) continue;
      reachable.add(k); queue.push({ x, y });
    }
  }

  const items = [];
  const placeIn = (region, make) => {
    for (let tries = 0; tries < 600; tries++) {
      const x = rng.int(1, W - 2), y = rng.int(1, H - 2);
      if (regionOf(x, y) === region && free(x, y) && reachable.has(x + ',' + y) && !items.some(i => i.x === x && i.y === y)) {
        items.push(make(x, y)); return;
      }
    }
  };
  placeIn(1, (x, y) => ({ x, y, kind: 'gear', gear: 'rope' }));
  placeIn(3, (x, y) => ({ x, y, kind: 'gear', gear: 'crampons' }));
  placeIn(5, (x, y) => ({ x, y, kind: 'gear', gear: 'lantern' }));
  if (questKind === 'curse') placeIn(7, (x, y) => ({ x, y, kind: 'gear', gear: 'bell' }));
  placeIn(0, (x, y) => ({ x, y, kind: 'clue' }));
  for (const r of [1, 4, 6, 8]) placeIn(r, (x, y) => ({ x, y, kind: 'food' }));
  for (const r of [2, 4, 7]) placeIn(r, (x, y) => ({ x, y, kind: 'stones' }));
  placeIn(4, (x, y) => ({ x, y, kind: 'fire' }));
  placeIn(7, (x, y) => ({ x, y, kind: 'fire' }));
  if (questKind !== 'beast') items.push({ x: questSite.x, y: questSite.y, kind: 'quest' });

  const foes = [];
  const kinds = ['goat', 'crow', 'marmot', 'wolf'];
  for (let region = 1; region < 9; region++) {
    const count = region === 8 ? 2 : rng.int(2, 3);
    for (let n = 0; n < count; n++) {
      for (let tries = 0; tries < 200; tries++) {
        const x = rng.int(1, W - 2), y = rng.int(1, H - 2);
        if (regionOf(x, y) !== region || !free(x, y)) continue;
        if (foes.some(f => Math.abs(f.x - x) + Math.abs(f.y - y) < 3)) continue;
        foes.push(makeFoe(region >= 6 && n === 0 ? 'wolf' : rng.pick(kinds), x, y, region));
        break;
      }
    }
  }
  if (questKind === 'beast') foes.push(makeFoe('beast', questSite.x, questSite.y, 8));

  const clueRegion = REGION_NAMES[regionOf(questSite.x, questSite.y)];
  const clue = questKind === 'relic'
    ? `The tablet is true: the Sun Relic (&) waits in ${clueRegion}. Rope crosses the chasms on the way.`
    : questKind === 'curse'
      ? `The tablet is true: the cursed shrine (+) stands in ${clueRegion}. Only the ward-bell (o) breaks it.`
      : `The tablet is true: the Pass Beast (W) lairs in ${clueRegion}. It fears a fall: shove it toward a chasm.`;
  return { seedText, rng, questKind, tiles, start, gate, questSite, items, foes, clue };
}

export function makeFoe(kind, x, y, region) {
  const table = {
    goat:   { glyph: 'g', name: 'ridge goat', hp: 4, dmg: 2, intent: 'charges in a straight line' },
    crow:   { glyph: 'c', name: 'stone crow', hp: 3, dmg: 1, intent: 'spits a pebble when aligned' },
    marmot: { glyph: 'm', name: 'hoard marmot', hp: 5, dmg: 1, intent: 'guards its tile, bites hard if cornered' },
    wolf:   { glyph: 'w', name: 'pass wolf', hp: 5, dmg: 2, intent: 'flanks: +1 damage beside a packmate' },
    beast:  { glyph: 'W', name: 'the Pass Beast', hp: 14, dmg: 3, intent: 'mauls, and shrugs off the first shove' },
  };
  const base = table[kind];
  return { kind, x, y, region, ...base, maxHp: base.hp, stunned: 0, shoved: 0, intentNow: '' };
}
