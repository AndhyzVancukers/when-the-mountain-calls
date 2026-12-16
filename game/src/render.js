// Rendering: the ASCII pass on the left, everything a decision needs on the
// right — seed, region, quest, clue, gear, telegraphed intents and the log.
import { W, H, GEAR, QUESTS, REGION_NAMES, regionOf } from './world.js';
import { foeAt, itemAt, tileAt } from './engine.js';

const COLORS = {
  '^': '#8fa3bf', '#': '#c9d4e3', 'T': '#4caf7d', '.': '#5b6b7f', ',': '#aebfd4',
  '*': '#9be7ff', '~': '#ff9d5c', '=': '#ffd166', ':': '#7d6bb0', '>': '#7CFC9A',
  '@': '#ffffff', '&': '#ffe45c', '+': '#ff7ad9', '?': '#ffe45c', '%': '#ffb3c1',
  'f': '#ff8c42', 'g': '#f4a261', 'c': '#e0e0e0', 'm': '#d9a05b', 'w': '#ff6b6b', 'W': '#ff3860',
  'o': '#ffd166', ']': '#c0c8d4', '!': '#ffe45c',
};
const ITEM_GLYPH = { clue: '?', food: '%', stones: ':', fire: 'f', quest: null };

function chargeLine(s) {
  const cells = new Set();
  const p = s.player;
  for (const f of s.foes) {
    if (f.hp <= 0 || f.kind !== 'goat' || !f.intentNow.startsWith('CHARGE')) continue;
    const dx = Math.sign(p.x - f.x), dy = Math.sign(p.y - f.y);
    for (let d = 1; d <= 5; d++) cells.add((f.x + dx * d) + ',' + (f.y + dy * d));
  }
  return cells;
}

export function renderMap(s) {
  const danger = chargeLine(s);
  const rows = [];
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) {
      let glyph = tileAt(s, x, y);
      const item = itemAt(s, x, y);
      if (item) glyph = item.kind === 'gear' ? GEAR[item.gear].glyph : item.kind === 'quest' ? QUESTS[s.questKind].glyph : ITEM_GLYPH[item.kind];
      const foe = foeAt(s, x, y);
      if (foe) glyph = foe.glyph;
      if (x === s.player.x && y === s.player.y) glyph = '@';
      const hot = danger.has(x + ',' + y) && glyph !== '@';
      const color = hot ? '#ff3860' : (COLORS[glyph] || '#dfe7f2');
      const bg = hot ? 'background:#4a1020;' : glyph === '@' ? 'background:#2456a6;' : '';
      row += `<span style="color:${color};${bg}">${hot && glyph === '.' ? '·' : glyph}</span>`;
    }
    rows.push(row);
  }
  return rows.join('\n');
}

export function renderPanel(s) {
  const p = s.player;
  const region = regionOf(p.x, p.y);
  const quest = QUESTS[s.questKind];
  const gearList = Object.keys(GEAR).map(k =>
    `<div class="${s.gear.has(k) ? 'have' : 'lack'}">${GEAR[k].glyph} ${GEAR[k].name} — ${s.gear.has(k) ? GEAR[k].use : 'not yet found'}</div>`).join('');
  const intents = s.foes.filter(f => f.hp > 0 && f.intentNow)
    .sort((a, b) => (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)))
    .slice(0, 5)
    .map(f => `<div><b style="color:${COLORS[f.glyph]}">${f.glyph}</b> ${f.name} ${f.hp}/${f.maxHp} HP — <i>${f.intentNow}</i></div>`).join('')
    || '<div>No foe is watching you. Breathe.</div>';
  const phase = s.phase === 'return'
    ? '<b class="warn">RETURN: the pass has changed — avalanches, spreading ice, wolves, storm wind. Reach the gate (&gt;).</b>'
    : `Outbound: ${quest.verb}.`;
  const over = s.over ? `<div class="over">${s.over.won ? 'RUN COMPLETE' : 'YOU DIED'} — ${s.over.why}<br>Turns ${s.over.turns} · foes down ${s.over.kills} · regions seen ${s.over.regions}/9 · seed ${s.seedText}<br>Press R to retry this seed, N for a new pass.</div>` : '';
  return `
    <h1>WHEN THE MOUNTAIN CALLS</h1>
    <div class="sub">an ASCII roguelike of gear, ground and nerve</div>
    <div class="stat">Seed <b>${s.seedText}</b> · Turn ${s.turn} · HP <b>${Math.max(0, p.hp)}/${p.maxHp}</b> · Stones ${p.stones}</div>
    <div class="stat">Region <b>${region + 1}/9 — ${REGION_NAMES[region]}</b> · regions seen ${s.regionsSeen.size}/9</div>
    <div class="quest">QUEST: ${quest.label} (${quest.glyph})<br>${phase}</div>
    <div class="clue">${s.clueKnown ? 'CLUE (true): ' + s.clue : 'CLUE: read the tablet (?) in Gate Meadow — it never lies.'}</div>
    <h2>GEAR CARRIED — IT DECIDES THE ROAD</h2>${gearList}
    <h2>TELEGRAPHED INTENTS — ANSWER THEM</h2>${intents}
    <h2>LOG</h2><div class="log">${s.log.map(l => `<div>${l}</div>`).join('')}</div>
    ${over}
    <div class="keys">Move/bump: arrows · WASD · vi keys &nbsp; Wait: . &nbsp; Brace+counter: B<br>
    Throw stone (facing line): F &nbsp; Shove foe: X &nbsp; Retry seed: R &nbsp; New seed: N</div>
    <div class="legend">^ peaks # rock T pine , snow * ice (slides) ~ chasm = bridge/rope : shadow cut &gt; home gate</div>
    <div class="credit">Original ASCII art drawn in code for this game; no external asset pack used. Built as an original roguelike.</div>`;
}
