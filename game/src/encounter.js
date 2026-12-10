// encounter.js — the ordinary encounter, where the tactics live. When a
// creature closes in, its INTENT is telegraphed (lunge / circle / wind-up)
// and the player picks one of four answers whose numbers are shown up front.
// The right answer changes with the intent, your HP, your stamina and the
// gear you carry — that is the whole game in miniature.

import { GEAR } from './gear.js';

export const INTENTS = {
  lunge: {
    label: 'LUNGING — it will hit hard this turn',
    hint: 'Guard or a gear counter beats a lunge; fleeing into it hurts.',
  },
  circle: {
    label: 'CIRCLING — it dodges the first strike',
    hint: 'A plain strike whiffs. Guard to regain stamina, or use gear.',
  },
  windup: {
    label: 'WINDING UP — a huge blow lands NEXT turn',
    hint: 'Interrupt it now with a strike or gear, or flee while it gathers.',
  },
};

// The four options with honest, computed numbers for THIS state.
export function encounterOptions(state, foe) {
  const has = (id) => state.gear.includes(id);
  // Winded fighters hit soft: stamina is a real resource, so guarding to
  // breathe is sometimes worth more than one more swing.
  const strikeDmg = Math.max(1, (4 + (has('axe') ? 3 : 0)) - (state.stamina === 0 ? 3 : 0));
  const counter = foe.weak && has(foe.weak) ? foe.weak : null;
  const gearDmg = counter ? 8 : 0;
  const incoming = foe.intent === 'lunge' ? foe.dmg + 2
    : foe.intent === 'windup' ? 0 : foe.dmg;
  return [
    {
      key: '1', id: 'strike', label: 'STRIKE',
      detail: foe.intent === 'circle'
        ? `it dodges: 0 dmg, you take ${incoming}`
        : `${strikeDmg} dmg to ${foe.name}${state.stamina === 0 ? ' (winded!)' : ''}, you take ${incoming}`,
      dmg: foe.intent === 'circle' ? 0 : strikeDmg, hurt: incoming, stamina: -1,
    },
    {
      key: '2', id: 'guard', label: 'GUARD & BREATHE',
      detail: `take ${Math.ceil(incoming / 2)} instead of ${incoming}, +2 stamina, it loses its wind-up`,
      dmg: 0, hurt: Math.ceil(incoming / 2), stamina: 2, resetsIntent: true,
    },
    {
      key: '3', id: 'gear', label: counter ? `USE ${GEAR[counter].name.toUpperCase()}` : 'USE GEAR (no counter carried)',
      detail: counter
        ? `${gearDmg} dmg and it is snared/blinded: takes no swing at you`
        : `nothing you carry counters a ${foe.name} (needs ${GEAR[foe.weak].name})`,
      dmg: gearDmg, hurt: counter ? 0 : incoming, stamina: 0,
      disabled: !counter, snare: !!counter,
    },
    {
      key: '4', id: 'flee', label: 'FLEE',
      detail: foe.intent === 'lunge'
        ? `it catches you: ${foe.dmg + 2} dmg, drop 1 ration, break away`
        : foe.intent === 'windup'
          ? 'clean escape while it winds up, drop nothing'
          : `break away, drop 1 ration, take ${Math.ceil(foe.dmg / 2)}`,
      dmg: 0,
      hurt: foe.intent === 'lunge' ? foe.dmg + 2
        : foe.intent === 'windup' ? 0 : Math.ceil(foe.dmg / 2),
      stamina: -1, flee: true,
      dropRation: foe.intent !== 'windup',
    },
  ];
}

// Apply a chosen option. Returns log lines; mutates state and foe.
export function resolveEncounter(state, foe, option) {
  const log = [];
  if (option.disabled) {
    log.push(`You fumble for gear you do not have. The ${foe.name} presses in.`);
  }
  if (option.dmg > 0) {
    foe.hp -= option.dmg;
    log.push(`Your ${option.id === 'gear' ? GEAR[foe.weak].short : 'strike'} lands for ${option.dmg}. ${foe.name} HP ${Math.max(0, foe.hp)}/${foe.maxHp}.`);
  } else if (option.id === 'strike') {
    log.push(`It slips your strike entirely — circling things must be guarded or geared.`);
  }
  if (option.snare) {
    foe.snared = 2;
    log.push(`The ${foe.name} is checked and snared for 2 turns.`);
  }
  if (foe.hp <= 0) {
    foe.alive = false;
    log.push(foe.boss
      ? 'The Summit Beast breaks and flees over the far ridge!'
      : `The ${foe.name} is driven off into the rocks. The way is clear.`);
    state.kills++;
    return log;
  }
  // Beast quest: nerve breaks at half HP if salt is used — drive out, not kill.
  if (foe.boss && option.id === 'gear' && foe.hp <= foe.maxHp / 2) {
    foe.alive = false;
    state.kills++;
    log.push('Salt in its eyes, nerve broken — the Beast flees the pass for good!');
    return log;
  }
  if (option.hurt > 0) {
    state.hp -= option.hurt;
    log.push(`It hits you for ${option.hurt}. Your HP ${Math.max(0, state.hp)}/${state.maxHp}.`);
  }
  if (option.dropRation && state.rations > 0) {
    state.rations--;
    log.push('A ration spills from your pack as you break away.');
  }
  state.stamina = Math.max(0, Math.min(6, state.stamina + (option.stamina || 0)));
  // Intent advances: wind-up becomes next turn's lunge unless interrupted.
  foe.intent = option.resetsIntent || option.snare
    ? 'circle'
    : foe.intent === 'windup' ? 'lunge'
    : foe.intent === 'lunge' ? 'circle' : 'windup';
  return log;
}
