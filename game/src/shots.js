// shots.js — scripted screenshot states (?shot=...&seed=...). Each one sets
// up a real, reachable moment of the game through the same state the player
// creates by playing, so the screenshots are honest renders of the game:
//   encounter — an ordinary Ice Stalker fight with a real tactical choice
//   start     — Region 1, quest + true clue + first gear on the panel
//   return    — quest done, the changed pass on the way back down
//   end       — the run's outcome screen

import { REGION_AT, RW, RH } from './world.js';

function regionCentre(n) {
  const [cx, cy] = REGION_AT[n - 1];
  return { x: cx * RW + 8, y: cy * RH + 4 };
}

export function applyShot(state, shot, api) {
  if (!shot) return;
  const { world } = state;
  if (shot === 'start') {
    api.give('rope');
    state.turn = 6;
    api.say('Region 1: rope in hand, the cliff gates ahead are already answered.');
  } else if (shot === 'encounter') {
    // Mid-pass, Region 5 Icefall: crampons carried, so option [3] is live,
    // and the Stalker is lunging — guard, gear, strike and flee all differ.
    for (const id of ['rope', 'crampons', 'lantern', 'flint']) api.give(id);
    const c = regionCentre(5);
    api.teleport(c.x, c.y);
    state.hp = 17; state.stamina = 3; state.rations = 2; state.turn = 84;
    let foe = world.enemies.find((e) => e.kind === 'stalker' && e.alive);
    if (!foe) foe = world.enemies.find((e) => e.alive);
    foe.x = c.x + 1; foe.y = c.y; foe.hp = 8; foe.intent = 'lunge';
    api.startEncounter(foe);
    api.say('An Ice Stalker slides in across the ice — your crampons are the answer, or are they?');
  } else if (shot === 'return') {
    for (const id of ['rope', 'crampons', 'lantern', 'flint', 'salt', 'cloak', 'axe']) api.give(id);
    state.turn = 231; state.hp = 14; state.kills = 5; state.deepest = 9;
    api.completeQuest();
    const c = regionCentre(5);
    api.teleport(c.x, c.y);
    api.say('↩ RETURN LEG: avalanches seal the shortcuts, meltwater floods the ice, hunters descend.');
    api.say('Region 5 of 9 on the way down — meltwater ≈, sealed shortcuts A, new hunters.');
    api.say('The pass you crossed is not the pass you return through.');
  } else if (shot === 'end') {
    for (const id of ['rope', 'crampons', 'lantern', 'flint', 'salt', 'cloak', 'axe']) api.give(id);
    state.turn = 312; state.hp = 9; state.kills = 7; state.deepest = 9;
    api.completeQuest();
    api.teleport(world.exit.x + 1, world.exit.y);
    api.win();
  }
}
