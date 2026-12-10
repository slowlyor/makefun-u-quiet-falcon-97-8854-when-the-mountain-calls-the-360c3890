// gear.js — the gear catalogue. Decisions in this game come from what you carry:
// every hazard in the pass and every creature in it has a piece of gear that
// answers it, and the panel always says which piece, so a choice is never a guess.

export const GEAR = {
  crampons: {
    glyph: 'c', name: 'Ice Crampons', short: 'Crampons',
    effect: 'cross ice ~ safely; sure footing vs Ice Stalkers',
    counters: 'stalker',
  },
  rope: {
    glyph: 'r', name: 'Climbing Rope', short: 'Rope',
    effect: 'climb cliff % gates; snare a lunging wolf',
    counters: 'wolf',
  },
  lantern: {
    glyph: 'l', name: 'Storm Lantern', short: 'Lantern',
    effect: 'light the Dark Gallery; flare blinds wraiths',
    counters: 'wraith',
  },
  flint: {
    glyph: 'f', name: 'Flint & Oil', short: 'Flint',
    effect: 'burn through bramble &; scatter thorn sprites',
    counters: 'sprite',
  },
  salt: {
    glyph: 's', name: 'Salt Charm', short: 'Salt',
    effect: 'walk curse-mist = unharmed; sears curse hounds',
    counters: 'hound',
  },
  cloak: {
    glyph: 'w', name: 'Warm Cloak', short: 'Cloak',
    effect: 'halves cold-wind damage; shrug off ember imps',
    counters: 'imp',
  },
  axe: {
    glyph: 'a', name: 'Summit Axe', short: 'Axe',
    effect: '+3 strike damage; chop fallen pines on the way back',
    counters: null,
  },
  ration: {
    glyph: '!', name: 'Trail Ration', short: 'Ration',
    effect: 'press E to eat: +6 HP (carried in the pack count)',
    counters: null,
  },
};

// Which gear a hazard tile demands, and what happens without it.
export const HAZARDS = {
  '~': { gear: 'crampons', label: 'ice', hurt: 3, blocks: false,
         warn: 'Bare boots on ice: you slip and bruise (-3 HP). Crampons would grip.' },
  '%': { gear: 'rope', label: 'cliff gate', hurt: 0, blocks: true,
         warn: 'A sheer cliff gate. Only a Climbing Rope gets you up it.' },
  '&': { gear: 'flint', label: 'bramble', hurt: 4, blocks: false,
         warn: 'Thorn bramble tears you (-4 HP). Flint & Oil would burn a path.' },
  '=': { gear: 'salt', label: 'curse-mist', hurt: 3, blocks: false,
         warn: 'Curse-mist stings your lungs (-3 HP). A Salt Charm would ward it.' },
  '*': { gear: 'cloak', label: 'cold wind', hurt: 2, blocks: false,
         warn: 'Biting summit wind (-2 HP). A Warm Cloak would blunt it.' },
  'T': { gear: 'axe', label: 'fallen pine', hurt: 0, blocks: true,
         warn: 'A fallen pine bars the path. A Summit Axe would chop through.' },
  '≈': { gear: 'crampons', label: 'meltwater ice', hurt: 3, blocks: false,
         warn: 'Meltwater over ice: you skid and bruise (-3 HP). Crampons would grip.' },
};

export function gearLine(id) {
  const g = GEAR[id];
  return `${g.glyph} ${g.name} — ${g.effect}`;
}
