// world.js — builds the seeded mountain pass: nine connected regions in a
// snake (1-2-3, then 6-5-4, then 7-8-9), one quest per seed, a true clue,
// gear placed before the danger it answers, and creatures with telegraphed
// intent. Also owns the return-journey transformation: when the quest is
// done the pass changes — avalanches, floodwater, fallen pines, new hunters.

import { makeRng } from './rng.js';

export const W = 48;          // map columns: 3 regions x 16
export const H = 27;          // map rows:    3 regions x 9
export const RW = 16, RH = 9; // one region's size in tiles

// Region numbers follow the snake, so "Region 5 of 9" always means progress.
export const REGION_AT = [ // [col,row] of region n (index n-1)
  [0, 0], [1, 0], [2, 0],
  [2, 1], [1, 1], [0, 1],
  [0, 2], [1, 2], [2, 2],
];
export const REGION_NAMES = [
  'Pinefoot Trailhead', 'Stone Steps', 'Mist Hollow',
  'Ember Scree', 'Icefall Traverse', 'the Dark Gallery',
  'Thorn Saddle', 'Wind Shrine', 'the Summit Shrine',
];
export const REGION_BIOME = [
  'pine', 'stone', 'mist', 'ember', 'ice', 'dark', 'thorn', 'wind', 'summit',
];
const FLOOR = {
  pine: '.', stone: '.', mist: ',', ember: ':', ice: '~', dark: '.',
  thorn: ',', wind: '*', summit: '*',
};
const SCATTER = {
  pine: ['^', '^', 'T', '.'], stone: ['#', '.', '.'], mist: [',', ',', '.'],
  ember: [':', ':', '.'], ice: ['~', '~', '.'], dark: ['#', '.', '.'],
  thorn: ['&', ',', '.'], wind: ['*', '.', '.'], summit: ['*', '^', '.'],
};

export const QUESTS = {
  relic: {
    verb: 'RECOVER THE RELIC',
    thing: 'the Sun Relic',
    goalGlyph: 'O',
    done: 'You lift the Sun Relic from its cairn. It is warm as a held hand.',
  },
  curse: {
    verb: 'BREAK THE CURSE',
    thing: 'the curse-stone',
    goalGlyph: 'X',
    done: 'The curse-stone cracks with a sound like ice on a lake. The mist thins.',
  },
  beast: {
    verb: 'DRIVE OUT THE BEAST',
    thing: 'the Summit Beast',
    goalGlyph: 'B',
    done: 'The Summit Beast breaks and flees over the far ridge, bellowing.',
  },
};

// Ordinary creatures. `weak` is the gear id that counters it (see gear.js);
// `intent` cycles so the player can read what happens next and choose.
export const CREATURES = {
  wolf:    { glyph: 'w', name: 'Pass Wolf',    hp: 9,  dmg: 4, weak: 'rope',
             blurb: 'circles low, looking for a leg' },
  sprite:  { glyph: 't', name: 'Thorn Sprite', hp: 7,  dmg: 3, weak: 'flint',
             blurb: 'all elbows and briars' },
  imp:     { glyph: 'i', name: 'Ember Imp',    hp: 8,  dmg: 5, weak: 'cloak',
             blurb: 'spits sparks and giggles' },
  stalker: { glyph: 'k', name: 'Ice Stalker',  hp: 11, dmg: 5, weak: 'crampons',
             blurb: 'slides where you would fall' },
  wraith:  { glyph: 'g', name: 'Gallery Wraith', hp: 10, dmg: 6, weak: 'lantern',
             blurb: 'a cold shape with too many hands' },
  hound:   { glyph: 'h', name: 'Curse Hound',  hp: 12, dmg: 6, weak: 'salt',
             blurb: 'eyes like banked coals' },
  beast:   { glyph: 'B', name: 'Summit Beast', hp: 20, dmg: 7, weak: 'salt',
             blurb: 'the thing the whole pass whispers about' },
};
const REGION_CREATURE = [null, 'wolf', 'sprite', 'imp', 'stalker', 'wraith', 'sprite', 'hound', 'hound'];

// Gear is seeded into regions BEFORE the first hazard that demands it, so the
// pass is always beatable and the clue can honestly point at it.
const GEAR_PLAN = [
  ['rope', 1], ['crampons', 2], ['lantern', 3], ['flint', 4],
  ['salt', 5], ['cloak', 6], ['axe', 7],
];

export function regionOf(x, y) {
  const col = Math.min(2, Math.floor(x / RW));
  const row = Math.min(2, Math.floor(y / RH));
  for (let n = 1; n <= 9; n++) {
    if (REGION_AT[n - 1][0] === col && REGION_AT[n - 1][1] === row) return n;
  }
  return 1;
}

export function buildWorld(seedText) {
  const rng = makeRng(seedText);
  const questKind = rng.pick(['relic', 'curse', 'beast']);
  const grid = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      const biome = REGION_BIOME[regionOf(x, y) - 1];
      row.push(rng.chance(0.16) ? rng.pick(SCATTER[biome]) : FLOOR[biome]);
    }
    grid.push(row);
  }
  // Mountain walls between regions, with gates. The snake path (n -> n+1)
  // always has a gate; two seeded shortcuts open as well, guarded by the
  // harder hazard of the two regions they join.
  const gates = [];
  // First lay full mountain walls between regions, then carve gates through.
  for (const gx of [RW - 1, 2 * RW - 1]) for (let y = 0; y < H; y++) grid[y][gx] = '#';
  for (const gy of [RH - 1, 2 * RH - 1]) for (let x = 0; x < W; x++) grid[gy][x] = '#';

  const gateTileFor = (toRegion) => {
    // The hazard guarding entry to a region, answered by gear found earlier.
    return { 3: '&', 4: '%', 5: '~', 6: '=', 7: '&', 8: '*', 9: '%' }[toRegion] || '+';
  };
  function carveGate(a, b, hazard) {
    const [ax, ay] = REGION_AT[a - 1], [bx, by] = REGION_AT[b - 1];
    let x, y;
    if (ay === by) { // side by side: gate in the shared vertical wall
      x = Math.max(ax, bx) * RW - 1;
      y = ay * RH + rng.int(2, RH - 3);
    } else {         // stacked: gate in the shared horizontal wall
      y = Math.max(ay, by) * RH - 1;
      x = ax * RW + rng.int(3, RW - 4);
    }
    grid[y][x] = hazard;
    gates.push({ x, y, a, b, hazard, shortcut: Math.abs(a - b) !== 1 });
    return { x, y };
  }
  for (let n = 1; n < 9; n++) carveGate(n, n + 1, gateTileFor(n + 1));
  carveGate(2, 5, '~');  // shortcut: drop onto the Icefall early, crampons or bruises
  carveGate(5, 8, '=');  // shortcut: Icefall down to Wind Shrine, through curse-mist

  // Corridors: scatter must never seal a gate or a prize. Every region centre
  // is carved to each of its gates, and (below) to everything placed in it,
  // so the snake path 1→9 and the way back are always walkable.
  const centreOf = (n) => {
    const [cx, cy] = REGION_AT[n - 1];
    return { x: cx * RW + 8, y: cy * RH + 4 };
  };
  const carvePath = (from, to) => {
    let { x, y } = from;
    const clear = (px, py) => {
      if ('#^T'.includes(grid[py][px])) grid[py][px] = FLOOR[REGION_BIOME[regionOf(px, py) - 1]];
    };
    while (x !== to.x) { clear(x, y); x += Math.sign(to.x - x); }
    while (y !== to.y) { clear(x, y); y += Math.sign(to.y - y); }
    clear(x, y);
  };
  for (const g of gates) {
    for (const n of [g.a, g.b]) {
      // Approach tile: one step from the gate toward that region's centre.
      const c = centreOf(n);
      const approach = Math.abs(c.x - g.x) > Math.abs(c.y - g.y)
        ? { x: g.x + Math.sign(c.x - g.x), y: g.y }
        : { x: g.x, y: g.y + Math.sign(c.y - g.y) };
      if ('#^T'.includes(grid[approach.y][approach.x])) grid[approach.y][approach.x] = '.';
      carvePath(approach, c);
    }
  }

  // Border of peaks so the pass reads as a pass, not a spreadsheet.
  for (let x = 0; x < W; x++) { grid[0][x] = '^'; grid[H - 1][x] = '^'; }
  for (let y = 0; y < H; y++) { grid[y][0] = '^'; grid[y][W - 1] = '^'; }

  const freeIn = (region, avoid) => {
    const [cx, cy] = REGION_AT[region - 1];
    for (let tries = 0; tries < 300; tries++) {
      const x = cx * RW + rng.int(1, RW - 2);
      const y = cy * RH + rng.int(1, RH - 2);
      const t = grid[y][x];
      if ('#^%&~=*T'.includes(t)) continue;
      if (avoid && avoid.some((p) => p.x === x && p.y === y)) continue;
      return { x, y };
    }
    return { x: cx * RW + 2, y: cy * RH + 2 };
  };

  const start = { x: 2, y: 4 };
  grid[start.y][start.x] = '.';
  const exit = { x: 1, y: 4 };
  grid[exit.y][exit.x] = '<';

  const placed = [start, exit];
  const items = [];
  for (const [id, region] of GEAR_PLAN) {
    const p = freeIn(region, placed);
    placed.push(p);
    items.push({ id, x: p.x, y: p.y, taken: false });
  }
  for (let r = 1; r <= 9; r++) { // a ration and a clue-stone in most regions
    if (r > 1 && rng.chance(0.85)) {
      const p = freeIn(r, placed); placed.push(p);
      items.push({ id: 'ration', x: p.x, y: p.y, taken: false });
    }
  }
  const clueStones = [2, 5, 8].map((r) => {
    const p = freeIn(r, placed); placed.push(p);
    return { x: p.x, y: p.y, region: r, read: false };
  });

  // The quest goal sits in Region 9, the Summit Shrine.
  const goalPos = freeIn(9, placed);
  const quest = QUESTS[questKind];
  const enemies = [];
  for (let r = 2; r <= 9; r++) {
    const kind = REGION_CREATURE[r - 1];
    const count = r >= 7 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const p = freeIn(r, placed); placed.push(p);
      enemies.push(makeEnemy(kind, p.x, p.y, rng));
    }
  }
  if (questKind === 'beast') {
    enemies.push({ ...makeEnemy('beast', goalPos.x, goalPos.y, rng), boss: true });
  }

  // Everything placed gets a carved path to its region centre: no prize,
  // clue-stone, creature or quest goal is ever sealed behind scatter.
  for (const p of [...placed, goalPos]) carvePath(p, centreOf(regionOf(p.x, p.y)));
  grid[start.y][start.x] = '.';
  grid[exit.y][exit.x] = '<';

  const clueGear = { relic: 'rope', curse: 'salt', beast: 'salt' }[questKind];
  const clue = buildClue(questKind, items, clueGear);

  return {
    seed: String(seedText), rng, grid, gates, items, enemies, clueStones,
    start, exit, goalPos, questKind, quest, clue,
    phase: 'outward', // -> 'return' once the quest is done
  };
}

export function makeEnemy(kind, x, y, rng) {
  const c = CREATURES[kind];
  return {
    kind, glyph: c.glyph, name: c.name, x, y,
    hp: c.hp, maxHp: c.hp, dmg: c.dmg, weak: c.weak,
    intent: rng.pick(['lunge', 'circle', 'windup']),
    home: regionOf(x, y), alive: true, boss: false, snared: 0,
  };
}

function buildClue(questKind, items, clueGear) {
  const gearAt = items.find((i) => i.id === clueGear);
  const gearRegion = gearAt ? regionOf(gearAt.x, gearAt.y) : 1;
  const lines = {
    relic: `TRUE CLUE: the Sun Relic waits in Region 9, the Summit Shrine, ` +
      `behind a cliff gate %. A Climbing Rope lies in Region ${gearRegion} — ` +
      `take it before you climb. Every gate on the snake path 1→9 is passable ` +
      `with the gear the earlier regions give you.`,
    curse: `TRUE CLUE: the curse-stone stands in Region 9, the Summit Shrine. ` +
      `Curse-mist = guards the Dark Gallery (Region 6); a Salt Charm lies in ` +
      `Region ${gearRegion} and wards it. Bring salt to the stone itself.`,
    beast: `TRUE CLUE: the Summit Beast dens in Region 9. It fears salt above ` +
      `all things — a Salt Charm lies in Region ${gearRegion}. Drive it out; ` +
      `you need not kill it, only break its nerve (halve its HP, then use salt).`,
  };
  return lines[questKind];
}

// The return journey: the mountain answers. Avalanches seal both shortcuts,
// meltwater floods the Icefall, pines fall across Pinefoot, mist thickens —
// and fresh hunters come down to meet you. The snake path stays open, but
// it is not the path you walked up.
export function transformForReturn(world) {
  const { grid } = world;
  const rng = world.rng.fork('return'); // its own sub-stream: same seed, same changed pass
  const changes = [];
  for (const g of world.gates) {
    if (g.shortcut) {
      grid[g.y][g.x] = 'A'; // avalanche
      changes.push(`avalanche seals the Region ${g.a}↔${g.b} shortcut`);
    }
  }
  let flooded = 0, pines = 0, misted = 0;
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const r = regionOf(x, y);
      const t = grid[y][x];
      if (r === 5 && t === '~' && rng.chance(0.4)) { grid[y][x] = '≈'; flooded++; }
      else if (r === 1 && t === '.' && rng.chance(0.05) && pines < 4) { grid[y][x] = 'T'; pines++; }
      else if ((r === 3 || r === 6) && t === '.' && rng.chance(0.12)) { grid[y][x] = '='; misted++; }
      else if (r === 8 && t === '.' && rng.chance(0.15)) { grid[y][x] = '*'; }
    }
  }
  changes.push(`meltwater floods ${flooded} ice tiles in Region 5 (ice ≈ still needs crampons)`);
  changes.push(`${pines} pines fall across Region 1 — chop with the Summit Axe or walk around`);
  changes.push(`curse-mist spreads over ${misted} more tiles in Regions 3 and 6`);
  const hunters = [];
  for (const [kind, region] of [['hound', 8], ['wolf', 4], ['wraith', 6], ['stalker', 5]]) {
    const [cx, cy] = REGION_AT[region - 1];
    const x = cx * RW + rng.int(2, RW - 3), y = cy * RH + rng.int(2, RH - 3);
    if (!'#^A'.includes(grid[y][x])) hunters.push(makeEnemy(kind, x, y, rng));
  }
  world.enemies.push(...hunters);
  changes.push(`${hunters.length} fresh hunters come down the pass to meet you`);
  world.phase = 'return';
  world.returnChanges = changes;
  return changes;
}
