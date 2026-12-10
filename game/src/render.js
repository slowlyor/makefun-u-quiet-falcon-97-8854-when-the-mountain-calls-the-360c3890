// render.js — draws the pass and every panel the player (and a screenshot)
// needs: seed, region x/9, quest, the true clue, gear carried with effects,
// the encounter choice with its numbers, and the log. ASCII only, coloured
// by meaning: hazards warn, gear glints, the goal burns gold.

import { W, H, REGION_NAMES, regionOf } from './world.js';
import { GEAR } from './gear.js';
import { INTENTS, encounterOptions } from './encounter.js';

const TILE_CLASS = {
  '^': 'peak', '#': 'wall', '.': 'floor', ',': 'mist', ':': 'ember',
  '~': 'ice', '≈': 'ice', '%': 'gate', '&': 'bramble', '=': 'curse',
  '*': 'wind', '+': 'gate', '<': 'exit', 'T': 'pine', 'A': 'avalanche',
  'O': 'goal', 'X': 'goal',
};
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export function render(state, els) {
  const { world } = state;
  const region = regionOf(state.x, state.y);
  document.body.classList.toggle('return', world.phase === 'return');

  // ---- map ----
  const itemAt = new Map(world.items.filter((i) => !i.taken).map((i) => [`${i.x},${i.y}`, i]));
  const foeAt = new Map(world.enemies.filter((e) => e.alive).map((e) => [`${e.x},${e.y}`, e]));
  const clueAt = new Set(world.clueStones.map((c) => `${c.x},${c.y}`));
  const dark = region === 6 && !state.gear.includes('lantern');
  let html = '';
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const key = `${x},${y}`;
      let ch = world.grid[y][x];
      let cls = TILE_CLASS[ch] || 'floor';
      if (x === world.goalPos.x && y === world.goalPos.y && world.questKind !== 'beast' && !state.questDone) {
        ch = world.quest.goalGlyph; cls = 'goal';
      }
      if (clueAt.has(key)) { ch = '?'; cls = 'clue'; }
      if (itemAt.has(key)) { ch = GEAR[itemAt.get(key).id].glyph; cls = 'item'; }
      if (foeAt.has(key)) { ch = foeAt.get(key).glyph; cls = foeAt.get(key).boss ? 'boss' : 'foe'; }
      if (x === state.x && y === state.y) { ch = '@'; cls = 'hero'; }
      const here = regionOf(x, y) === region;
      if (dark && Math.abs(x - state.x) + Math.abs(y - state.y) > 2 && cls !== 'hero') {
        ch = ' '; cls = 'darkness';
      }
      html += `<span class="${cls}${here ? ' here' : ''}">${esc(ch)}</span>`;
    }
    html += '\n';
  }
  els.map.innerHTML = html;

  // ---- panels ----
  els.seed.textContent = `SEED ${world.seed}`;
  els.region.textContent = `REGION ${region}/9 — ${REGION_NAMES[region - 1]}`;
  // The whole journey at a glance: nine stops, you are the bracketed one,
  // the goal is 9, and on the return leg the arrow of travel reverses.
  els.progress.textContent = 'PASS: ' + Array.from({ length: 9 }, (_, i) => {
    const n = i + 1;
    const mark = n === region ? `[${n} @]` : n === 9 ? '9★' : String(n);
    return mark;
  }).join(world.phase === 'return' ? ' ← ' : ' → ') +
    (world.phase === 'return' ? '  (back to 1!)' : '');
  els.phase.textContent = world.phase === 'return'
    ? '↩ RETURN: THE PASS HAS CHANGED — get back to Region 1 and exit <'
    : '→ OUTWARD: cross the nine regions to the Summit Shrine';
  els.quest.textContent = `QUEST: ${world.quest.verb} — ${world.quest.thing}, Region 9` +
    (state.questDone ? ' ✓ DONE — now return!' : '');
  els.clue.textContent = world.clue;
  els.vitals.textContent =
    `HP ${state.hp}/${state.maxHp}   STAMINA ${state.stamina}/6   RATIONS ${state.rations} (E eat, +6 HP)   TURN ${state.turn}`;
  els.gear.innerHTML = state.gear.length
    ? state.gear.map((id) =>
        `<div class="gear-row"><b>${GEAR[id].glyph} ${esc(GEAR[id].name)}</b> — ${esc(GEAR[id].effect)}</div>`).join('')
    : '<div class="gear-row dim">bare hands only — gear in the pass gates the danger ahead</div>';

  // ---- encounter / outcome / log ----
  if (state.over) {
    els.encounter.innerHTML =
      `<div class="outcome ${state.won ? 'won' : 'dead'}">${state.won ? '★ RUN COMPLETE — YOU CAME BACK DOWN' : '✝ DEATH ENDS THE RUN'}</div>` +
      `<div>${esc(state.outcome)}</div>` +
      `<div>Seed ${esc(world.seed)} · Quest: ${esc(world.quest.verb)} · Regions reached ${state.deepest}/9 · ` +
      `Creatures driven off ${state.kills} · Turns ${state.turn} · Gear carried ${state.gear.length}</div>` +
      `<div class="dim">Press R to retry this seed, N for a new seed. Death is final: no reload, no second @.</div>`;
  } else if (state.encounter) {
    const foe = state.encounter;
    const opts = encounterOptions(state, foe);
    els.encounter.innerHTML =
      `<div class="enc-title">⚔ ENCOUNTER — ${esc(foe.name)} ${foe.glyph} (HP ${foe.hp}/${foe.maxHp})</div>` +
      `<div class="intent">INTENT: ${esc(INTENTS[foe.intent].label)}</div>` +
      `<div class="dim">${esc(INTENTS[foe.intent].hint)}</div>` +
      opts.map((o) =>
        `<div class="opt${o.disabled ? ' disabled' : ''}"><b>[${o.key}] ${esc(o.label)}</b> — ${esc(o.detail)}</div>`).join('') +
      `<div class="dim">Choose 1–4. The right answer depends on its intent and the gear you carry.</div>`;
  } else {
    els.encounter.innerHTML =
      `<div class="enc-title">THE PASS</div>` +
      state.log.slice(-4).map((l) => `<div>${esc(l)}</div>`).join('');
  }
}
