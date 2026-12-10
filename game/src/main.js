// main.js — game state and keyboard turns. One keypress, one turn: @ moves,
// creatures answer, hazards check the gear you carry. Bumping a creature (or
// being caught by one) opens the encounter choice from encounter.js.

import { buildWorld, transformForReturn, regionOf, REGION_NAMES, W, H } from './world.js';
import { HAZARDS, GEAR } from './gear.js';
import { encounterOptions, resolveEncounter } from './encounter.js';
import { render } from './render.js';
import { applyShot } from './shots.js';

const els = Object.fromEntries(
  ['map', 'seed', 'region', 'progress', 'phase', 'quest', 'clue', 'vitals', 'gear', 'encounter']
    .map((id) => [id, document.getElementById(id)]),
);

export function newState(seed) {
  const world = buildWorld(seed);
  return {
    world, x: world.start.x, y: world.start.y,
    hp: 24, maxHp: 24, stamina: 4, rations: 2, turn: 0,
    gear: [], questDone: false, encounter: null, over: false, won: false,
    outcome: '', kills: 0, deepest: 1,
    log: [
      `The mountain calls. Seed ${world.seed}: ${world.quest.verb}.`,
      'Follow the snake of regions 1→9. Gear you find gates the danger ahead.',
      'Move with WASD / arrows. Bump a creature to face it. E eats a ration.',
    ],
  };
}

const params = new URLSearchParams(location.search);
let state = newState(params.get('seed') || 'ember-7');
applyShot(state, params.get('shot'), api());
draw();

function draw() { render(state, els); }
function say(line) { state.log.push(line); }

function api() {
  return {
    teleport(x, y) { state.x = x; state.y = y; state.deepest = Math.max(state.deepest, regionOf(x, y)); },
    give(id) { if (!state.gear.includes(id)) state.gear.push(id); },
    completeQuest() { finishQuest(true); },
    startEncounter(foe) { state.encounter = foe; },
    win() {
      state.over = true; state.won = true;
      state.outcome = `Quest done and home again: ${state.world.quest.thing} settled, ` +
        'and you walked the changed pass back down to Pinefoot alive.';
    },
    say,
  };
}

function finishQuest(quiet) {
  if (state.questDone) return;
  state.questDone = true;
  const changes = transformForReturn(state.world);
  say(state.world.quest.done);
  say('THE PASS HAS CHANGED: ' + changes.join('; ') + '.');
  say('Now turn back: reach Region 1 and step on the exit <. Death still ends the run.');
  if (!quiet) { /* log lines above are the announcement */ }
}

function die(cause) {
  state.over = true; state.won = false;
  state.outcome = `You died in Region ${regionOf(state.x, state.y)}/9 ` +
    `(${REGION_NAMES[regionOf(state.x, state.y) - 1]}): ${cause} ` +
    `The quest — ${state.world.quest.verb.toLowerCase()} — goes unfinished.`;
}

function hurt(amount, cause) {
  state.hp -= amount;
  if (state.hp <= 0) { state.hp = 0; die(cause); }
}

function tileAt(x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return '^';
  return state.world.grid[y][x];
}
const BLOCKING = new Set(['#', '^', 'A']);

function tryMove(dx, dy) {
  if (state.over || state.encounter) return;
  const nx = state.x + dx, ny = state.y + dy;
  const foe = state.world.enemies.find((e) => e.alive && e.x === nx && e.y === ny);
  if (foe) { state.encounter = foe; say(`A ${foe.name} bars the way!`); draw(); return; }
  const tile = tileAt(nx, ny);
  if (BLOCKING.has(tile)) {
    say(tile === 'A' ? 'An avalanche seals this gate solid. Find another way back.'
      : 'Rock. The pass does not go that way.');
    draw(); return;
  }
  const hazard = HAZARDS[tile] || (tile === '≈' ? HAZARDS['~'] : null);
  if (hazard && !state.gear.includes(hazard.gear)) {
    if (hazard.blocks) { say(hazard.warn); draw(); return; }
    state.x = nx; state.y = ny;
    say(hazard.warn);
    hurt(hazard.hurt, `the ${hazard.label} of Region ${regionOf(nx, ny)} claimed you.`);
  } else {
    state.x = nx; state.y = ny;
    if (hazard) say(`Your ${GEAR[hazard.gear].name} sees you over the ${hazard.label}.`);
  }
  state.turn++;
  state.deepest = Math.max(state.deepest, regionOf(state.x, state.y));
  onArrive(tile);
  if (!state.over) creaturesTurn();
  draw();
}

function onArrive(tile) {
  const { world } = state;
  const item = world.items.find((i) => !i.taken && i.x === state.x && i.y === state.y);
  if (item) {
    item.taken = true;
    if (item.id === 'ration') { state.rations++; say('Picked up a Trail Ration (E to eat, +6 HP).'); }
    else { state.gear.push(item.id); say(`GEAR FOUND: ${GEAR[item.id].name} — ${GEAR[item.id].effect}.`); }
  }
  const stone = world.clueStones.find((c) => c.x === state.x && c.y === state.y);
  if (stone && !stone.read) {
    stone.read = true;
    say(`Clue-stone, Region ${stone.region}: the carved line matches your clue — it is true. ` +
      (world.phase === 'return' ? 'A fresher carving: "the way back is not the way up."' : ''));
  }
  if (tile === '<' && world.phase === 'return' && state.questDone) {
    state.over = true; state.won = true;
    state.outcome = `Quest done and home again: ${world.quest.thing} settled, and you ` +
      'walked the changed pass back down to Pinefoot alive.';
    return;
  }
  if (world.questKind !== 'beast' && !state.questDone &&
      state.x === world.goalPos.x && state.y === world.goalPos.y) {
    if (world.questKind === 'curse' && !state.gear.includes('salt')) {
      say('The curse-stone repels bare hands. Bring a Salt Charm (see the true clue).');
    } else finishQuest(false);
  }
}

// Creatures hunt within their region: one step toward @ per turn when close,
// and catching @ opens the encounter. Snared creatures sit out their turns.
function creaturesTurn() {
  const { world } = state;
  for (const foe of world.enemies) {
    if (!foe.alive || state.over) continue;
    if (foe.snared > 0) { foe.snared--; continue; }
    const dist = Math.abs(foe.x - state.x) + Math.abs(foe.y - state.y);
    if (dist > 6 || regionOf(foe.x, foe.y) !== regionOf(state.x, state.y)) continue;
    if (dist === 1) { state.encounter = foe; say(`The ${foe.name} is on you!`); return; }
    const stepX = Math.sign(state.x - foe.x), stepY = Math.sign(state.y - foe.y);
    const tries = Math.abs(state.x - foe.x) > Math.abs(state.y - foe.y)
      ? [[stepX, 0], [0, stepY]] : [[0, stepY], [stepX, 0]];
    for (const [dx, dy] of tries) {
      const nx = foe.x + dx, ny = foe.y + dy;
      if (BLOCKING.has(tileAt(nx, ny))) continue;
      if (world.enemies.some((e) => e.alive && e !== foe && e.x === nx && e.y === ny)) continue;
      foe.x = nx; foe.y = ny;
      break;
    }
    if (Math.abs(foe.x - state.x) + Math.abs(foe.y - state.y) === 1) {
      state.encounter = foe;
      say(`The ${foe.name} lunges into reach!`);
      return;
    }
  }
}

function chooseEncounter(n) {
  const foe = state.encounter;
  if (!foe) return;
  // Recompute the same options the panel showed, then apply the pick.
  const option = encounterOptions(state, foe)[n];
  if (!option) return;
  for (const line of resolveEncounter(state, foe, option)) say(line);
  state.turn++;
  if (state.hp <= 0) { state.hp = 0; die(`the ${foe.name} finished you.`); }
  if (!foe.alive || option.flee) {
    state.encounter = null;
    if (option.flee && foe.alive) {
      // Break away to the nearest open tile at distance 2 — never into rock,
      // never onto another creature.
      outer: for (let r = 2; r <= 3; r++) {
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          const nx = state.x + dx, ny = state.y + dy;
          if (BLOCKING.has(tileAt(nx, ny))) continue;
          if (state.world.enemies.some((e) => e.alive && e.x === nx && e.y === ny)) continue;
          state.x = nx; state.y = ny; break outer;
        }
      }
    }
    if (foe.boss && !foe.alive && !state.questDone) finishQuest(false);
  }
  draw();
}

addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'r') { state = newState(state.world.seed); draw(); return; }
  if (k === 'n') {
    const seed = 'seed-' + Math.floor(performance.now() % 100000);
    state = newState(seed); draw(); return;
  }
  if (state.encounter && ['1', '2', '3', '4'].includes(k)) {
    chooseEncounter(Number(k) - 1); return;
  }
  const moves = {
    w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
    arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0],
    q: [-1, -1], e: null, z: [-1, 1], c: [1, 1],
  };
  if (k === 'e') {
    if (!state.over && state.rations > 0 && state.hp < state.maxHp) {
      state.rations--; state.hp = Math.min(state.maxHp, state.hp + 6);
      state.turn++; say(`You eat a ration. HP ${state.hp}/${state.maxHp}.`);
      creaturesTurn(); draw();
    }
    return;
  }
  const m = moves[k];
  if (m) { ev.preventDefault(); tryMove(m[0], m[1]); }
});
