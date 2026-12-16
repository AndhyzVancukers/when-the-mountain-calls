// Turn engine. Every ordinary encounter is a choice, not a dice roll:
// foes telegraph their intent, and the player answers with position, a brace,
// a thrown stone, a shove into ice or chasm, or the gear they carried in.
import { W, H, GEAR, QUESTS, REGION_NAMES, regionOf, generatePass, makeFoe } from './world.js';

export function newRun(seedText) {
  const world = generatePass(seedText);
  return {
    ...world,
    player: { x: world.start.x, y: world.start.y, hp: 14, maxHp: 14, stones: 3, facing: { x: 1, y: 0 } },
    gear: new Set(), turn: 0, phase: 'out', over: null, braced: false,
    log: [`The mountain calls. Quest: ${QUESTS[world.questKind].label}. Find the clue tablet (?) in Gate Meadow.`],
    clueKnown: false, kills: 0, regionsSeen: new Set([0]),
  };
}

const SOLID = new Set(['^', '#', 'T']);
export const tileAt = (s, x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? '^' : s.tiles[y][x];
export const foeAt = (s, x, y) => s.foes.find(f => f.hp > 0 && f.x === x && f.y === y);
export const itemAt = (s, x, y) => s.items.find(i => i.x === x && i.y === y);

function passable(s, x, y, who) {
  const t = tileAt(s, x, y);
  if (SOLID.has(t)) return false;
  if (t === '~') return who === 'player' && s.gear.has('rope');
  return true;
}

function say(s, text) { s.log.unshift(text); s.log = s.log.slice(0, 6); }

function hurtPlayer(s, dmg, why) {
  const dealt = s.braced ? Math.max(0, dmg - 2) : dmg;
  s.player.hp -= dealt;
  say(s, `${why} You take ${dealt} damage${s.braced ? ' (brace softened it)' : ''}. HP ${Math.max(0, s.player.hp)}/${s.player.maxHp}.`);
  if (s.player.hp <= 0) endRun(s, false, why);
}

function endRun(s, won, why) {
  s.over = { won, why, turns: s.turn, kills: s.kills, regions: s.regionsSeen.size };
  say(s, won ? 'You come down through the gate alive. The pass lets you go.' : 'Death ends the run. The pass keeps its own.');
}

function hurtFoe(s, foe, dmg, why) {
  foe.hp -= dmg;
  say(s, `${why} ${foe.name} ${foe.hp > 0 ? `at ${foe.hp}/${foe.maxHp} HP` : 'is down'}.`);
  if (foe.hp <= 0) {
    s.kills++;
    if (foe.kind === 'beast' && s.phase === 'out') questDone(s, 'The beast is driven from the pass.');
  }
}

// The return journey: the pass changes behind you.
function questDone(s, headline) {
  s.phase = 'return';
  say(s, `${headline} Now get back to the gate (>). The pass is changing behind you...`);
  const rng = s.rng;
  let avalanches = 0;
  for (let i = 0; i < 400 && avalanches < 26; i++) {
    const x = rng.int(16, W - 2), y = rng.int(1, H - 2);
    if (tileAt(s, x, y) === '.' && Math.abs(x - s.player.x) + Math.abs(y - s.player.y) > 4 && !itemAt(s, x, y)) {
      s.tiles[y][x] = '#'; avalanches++;
    }
  }
  for (let i = 0; i < 60; i++) {
    const x = rng.int(8, 32), y = rng.int(1, H - 2);
    if (tileAt(s, x, y) === ',' || tileAt(s, x, y) === '.') s.tiles[y][x] = '*';
  }
  for (const region of [6, 4, 2]) {
    for (let tries = 0; tries < 100; tries++) {
      const x = rng.int(1, W - 2), y = rng.int(1, H - 2);
      if (regionOf(x, y) === region && tileAt(s, x, y) === '.' && !foeAt(s, x, y)) {
        s.foes.push(makeFoe('wolf', x, y, region)); break;
      }
    }
  }
  say(s, 'Avalanches seal old paths, ice spreads over the snow, and wolves hunt the way home. Wind shoves you every 5 turns.');
}

function slide(s, who, dx, dy) {
  // Ice: without crampons (or hooves) you keep going until the ice ends.
  let guard = 0;
  while (tileAt(s, who.x, who.y) === '*' && guard++ < 8) {
    const nx = who.x + dx, ny = who.y + dy;
    if (!passable(s, nx, ny, who === s.player ? 'player' : 'foe') || foeAt(s, nx, ny)) break;
    if (who !== s.player && nx === s.player.x && ny === s.player.y) break;
    who.x = nx; who.y = ny;
    if (tileAt(s, who.x, who.y) === '~') break;
  }
}

function stepOnto(s, x, y) {
  const p = s.player;
  p.x = x; p.y = y;
  const region = regionOf(x, y);
  if (!s.regionsSeen.has(region)) {
    s.regionsSeen.add(region);
    say(s, `Region ${region + 1}/9: ${REGION_NAMES[region]}.`);
  }
  const t = tileAt(s, x, y);
  if (t === ':' && !s.gear.has('lantern')) hurtPlayer(s, 1, 'The shadow cut bites with cold.');
  if (s.over) return;
  const item = itemAt(s, x, y);
  if (item) collect(s, item);
}

function collect(s, item) {
  const p = s.player;
  if (item.kind === 'gear') {
    s.gear.add(item.gear);
    say(s, `Picked up the ${GEAR[item.gear].name} (${GEAR[item.gear].glyph}): ${GEAR[item.gear].use}. Gear carried decides the road.`);
    s.items = s.items.filter(i => i !== item);
  } else if (item.kind === 'clue') {
    s.clueKnown = true;
    say(s, s.clue);
  } else if (item.kind === 'food') {
    p.hp = Math.min(p.maxHp, p.hp + 5);
    say(s, `Trail food (%): +5 HP, now ${p.hp}/${p.maxHp}.`);
    s.items = s.items.filter(i => i !== item);
  } else if (item.kind === 'stones') {
    p.stones += 3;
    say(s, `Pouch of throwing stones: ${p.stones} carried. Press F to throw in your facing line.`);
    s.items = s.items.filter(i => i !== item);
  } else if (item.kind === 'fire') {
    p.hp = Math.min(p.maxHp, p.hp + 3);
    say(s, `A sheltered campfire (f): warm hands, +3 HP, now ${p.hp}/${p.maxHp}. It burns once.`);
    s.items = s.items.filter(i => i !== item);
  } else if (item.kind === 'quest') {
    if (s.questKind === 'relic') {
      s.items = s.items.filter(i => i !== item);
      questDone(s, 'You lift the Sun Relic (&). It is heavier than it looks.');
    } else if (s.questKind === 'curse') {
      if (s.gear.has('bell')) {
        s.items = s.items.filter(i => i !== item);
        questDone(s, 'The ward-bell rings once and the curse breaks like thin ice.');
      } else say(s, 'The cursed shrine (+) hums. Without the ward-bell (o) from Bell Hollow it will not break.');
    }
  }
  if (s.phase === 'return' && p.x === s.gate.x && p.y === s.gate.y) endRun(s, true, 'Quest complete and home through the gate.');
}

// Intent is computed before the player acts, so every turn is a decision.
export function computeIntents(s) {
  const p = s.player;
  for (const f of s.foes) {
    f.intentNow = '';
    if (f.hp <= 0 || f.stunned > 0) { if (f.stunned > 0) f.intentNow = 'stunned'; continue; }
    const dx = p.x - f.x, dy = p.y - f.y;
    const dist = Math.abs(dx) + Math.abs(dy);
    if (dist > 9) continue;
    if (f.kind === 'goat' && (dx === 0 || dy === 0) && dist <= 5 && dist > 1) f.intentNow = 'CHARGE next turn along the dotted line';
    else if (f.kind === 'crow' && (dx === 0 || dy === 0) && dist <= 6 && dist > 1) f.intentNow = 'SPIT a pebble down your row/column';
    else if (dist === 1) f.intentNow = f.kind === 'wolf' && packmateNear(s, f) ? 'FLANK bite for 3' : `bite/maul for ${f.dmg}`;
    else if (f.kind === 'marmot') f.intentNow = 'holds its ground';
    else f.intentNow = 'closing in';
  }
}

function packmateNear(s, f) {
  return s.foes.some(o => o !== f && o.hp > 0 && Math.abs(o.x - f.x) + Math.abs(o.y - f.y) <= 2);
}

function foeTurn(s) {
  const p = s.player;
  for (const f of s.foes) {
    if (s.over || f.hp <= 0) continue;
    if (f.stunned > 0) { f.stunned--; continue; }
    const dx = Math.sign(p.x - f.x), dy = Math.sign(p.y - f.y);
    const dist = Math.abs(p.x - f.x) + Math.abs(p.y - f.y);
    if (dist > 9) continue;
    if (f.kind === 'goat' && (p.x === f.x || p.y === f.y) && dist > 1 && dist <= 5) {
      let steps = 0;
      while (steps++ < 5 && !(f.x + dx === p.x && f.y + dy === p.y) && passable(s, f.x + dx, f.y + dy, 'foe') && !foeAt(s, f.x + dx, f.y + dy)) { f.x += dx; f.y += dy; }
      if (Math.abs(p.x - f.x) + Math.abs(p.y - f.y) === 1) hurtPlayer(s, 3, 'The ridge goat charges home.');
      else say(s, 'The goat charges past where you stood. Sidestepping works.');
      continue;
    }
    if (f.kind === 'crow' && (p.x === f.x || p.y === f.y) && dist > 1 && dist <= 6) {
      hurtPlayer(s, 1, 'A stone crow spits a pebble down the line.');
      continue;
    }
    if (dist === 1) {
      const dmg = f.kind === 'wolf' && packmateNear(s, f) ? 3 : f.dmg;
      hurtPlayer(s, dmg, `The ${f.name} ${f.kind === 'beast' ? 'mauls you' : 'bites'}.`);
      if (s.braced && f.hp > 0) hurtFoe(s, f, 1, 'Your brace turns into a counter-jab.');
      continue;
    }
    if (f.kind === 'marmot') continue;
    const moves = Math.abs(p.x - f.x) > Math.abs(p.y - f.y) ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
    for (const [mx, my] of moves) {
      const nx = f.x + mx, ny = f.y + my;
      if ((mx || my) && passable(s, nx, ny, 'foe') && !foeAt(s, nx, ny) && !(nx === p.x && ny === p.y)) {
        f.x = nx; f.y = ny;
        if (tileAt(s, nx, ny) === '*') slide(s, f, mx, my);
        break;
      }
    }
  }
}

export function act(s, action) {
  if (s.over) return s;
  const p = s.player;
  s.braced = action.type === 'brace';
  let spent = true;
  if (action.type === 'move') {
    p.facing = { x: action.dx, y: action.dy };
    const nx = p.x + action.dx, ny = p.y + action.dy;
    const foe = foeAt(s, nx, ny);
    if (foe) hurtFoe(s, foe, 2, 'You strike with the ice axe.');
    else if (passable(s, nx, ny, 'player')) {
      stepOnto(s, nx, ny);
      if (!s.over && tileAt(s, p.x, p.y) === '*' && !s.gear.has('crampons')) {
        slide(s, p, action.dx, action.dy);
        say(s, 'Ice (*) slides you onward. Crampons (]) would stop this.');
        stepOnto(s, p.x, p.y);
      }
    } else {
      spent = false;
      say(s, tileAt(s, nx, ny) === '~' ? 'A chasm (~). Without the climbing rope (=) there is no crossing here; use a bridge.' : 'Rock and pine block the way.');
    }
  } else if (action.type === 'wait') {
    say(s, 'You wait a turn and watch the intents shift.');
  } else if (action.type === 'brace') {
    say(s, 'You brace: incoming damage -2, and a counter-jab answers any bite.');
  } else if (action.type === 'throw') {
    if (p.stones <= 0) { spent = false; say(s, 'No stones left. Scree pouches refill them.'); }
    else {
      p.stones--;
      let hit = null;
      for (let d = 1; d <= 4; d++) {
        const x = p.x + p.facing.x * d, y = p.y + p.facing.y * d;
        if (SOLID.has(tileAt(s, x, y))) break;
        hit = foeAt(s, x, y);
        if (hit) break;
      }
      if (hit) { hurtFoe(s, hit, 2, 'Your thrown stone cracks home.'); if (hit.hp > 0) hit.stunned = 1; }
      else say(s, 'The stone clatters away into the pass.');
    }
  } else if (action.type === 'shove') {
    const fx = p.x + p.facing.x, fy = p.y + p.facing.y;
    const foe = foeAt(s, fx, fy);
    if (!foe) { spent = false; say(s, 'Nothing to shove in your facing direction. Move toward a foe to face it.'); }
    else if (foe.kind === 'beast' && foe.shoved === 0) {
      foe.shoved++;
      say(s, 'The beast shrugs off the first shove. The second one counts: mind the chasm.');
    } else {
      foe.shoved++;
      const nx = fx + p.facing.x, ny = fy + p.facing.y;
      const t = tileAt(s, nx, ny);
      if (t === '~') { foe.x = nx; foe.y = ny; hurtFoe(s, foe, 99, `You shove the ${foe.name} into the chasm.`); }
      else if (SOLID.has(t) || foeAt(s, nx, ny)) { foe.stunned = 2; hurtFoe(s, foe, 1, `You slam the ${foe.name} into the rock: stunned.`); }
      else {
        foe.x = nx; foe.y = ny;
        if (t === '*') { slide(s, foe, p.facing.x, p.facing.y); say(s, `You shove the ${foe.name} onto the ice and it slides away.`); }
        else say(s, `You shove the ${foe.name} back a step. Space is a weapon here.`);
      }
    }
  }
  if (!spent) { computeIntents(s); return s; }
  s.turn++;
  if (!s.over) foeTurn(s);
  if (!s.over && s.phase === 'return' && s.turn % 5 === 0) {
    const nx = p.x - 1;
    if (passable(s, nx, p.y, 'player') && !foeAt(s, nx, p.y)) { stepOnto(s, nx, p.y); say(s, 'Storm wind shoves you one step west.'); }
  }
  if (!s.over && s.phase === 'return' && p.x === s.gate.x && p.y === s.gate.y) endRun(s, true, 'Quest complete and home through the gate.');
  computeIntents(s);
  return s;
}
