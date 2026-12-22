import type { BuffModifiers, EchoBuffs } from './echoBuffs';
import { shuffle } from './echoAnomaly';

export type BoonId = 'glass_stagger' | 'echo_conduit' | 'aegis_ripple' | 'resonance_surge';

export interface BoonSpec {
  id: BoonId;
  title: string;
  modifiers: Partial<BuffModifiers>;
}

export const BOON_CATALOG: readonly BoonSpec[] = [
  { id: 'glass_stagger', title: 'Glass Stagger', modifiers: { staggerGain: 0.35, maxHp: -0.12 } },
  {
    id: 'echo_conduit',
    title: 'Echo Conduit',
    modifiers: { switchCooldownReduction: 0.22, skillCooldownReduction: 0.22, scanStepSeconds: 1.2 },
  },
  { id: 'aegis_ripple', title: 'Aegis Ripple', modifiers: { hazardDamageReduction: 0.3, finisherDamage: 0.22 } },
  {
    id: 'resonance_surge',
    title: 'Resonance Surge',
    modifiers: {
      moveSpeed: 0.15,
      staggerGain: 0.15,
      switchCooldownReduction: 0.08,
      skillCooldownReduction: 0.08,
      finisherDamage: 0.08,
    },
  },
];

const BOON_CHOICES = 3;

/** The boons of one gauntlet run. Each can be picked once, so none of them stack. */
export class BoonDraft {
  /** Empty while the player has nothing to choose. */
  public choices: readonly BoonSpec[] = [];
  public readonly picked: BoonSpec[] = [];

  public roll(): void {
    this.choices = shuffle(BOON_CATALOG.filter((boon) => !this.picked.includes(boon))).slice(0, BOON_CHOICES);
  }

  public pick(index: number): BoonSpec | null {
    const boon = this.choices[index];
    if (!boon) return null;
    this.picked.push(boon);
    this.choices = [];
    return boon;
  }
}

export interface BoonEffect {
  text: string;
  isCost: boolean;
}

/** What modifiers do, in words. Effects of zero are left out. */
export function describeBoonEffects(modifiers: Partial<BuffModifiers>): BoonEffect[] {
  const effects: BoonEffect[] = [];
  const add = (label: string, value = 0, isCost = false) => {
    const percent = Math.round(value * 100);
    if (percent !== 0) effects.push({ text: `${label} ${percent > 0 ? '+' : '−'}${Math.abs(percent)}%`, isCost });
  };
  add('Stagger gain', modifiers.staggerGain);
  add('Move speed', modifiers.moveSpeed);
  add('Switch cooldown', -(modifiers.switchCooldownReduction ?? 0));
  add('Skill cooldown', -(modifiers.skillCooldownReduction ?? 0));
  if (modifiers.scanStepSeconds) {
    effects.push({ text: `Scan combo step +${modifiers.scanStepSeconds.toFixed(1)}s`, isCost: false });
  }
  add('Arena pulse damage', -(modifiers.hazardDamageReduction ?? 0));
  add('Combo finisher damage', modifiers.finisherDamage);
  add('Max HP', modifiers.maxHp, true);
  return effects;
}

export interface BoonCard {
  title: string;
  effects: BoonEffect[];
}

/** The cards show what each boon would add now, which is less than its full value near a limit. */
export function getBoonCards(draft: BoonDraft, buffs: EchoBuffs): BoonCard[] {
  return draft.choices.map(({ title, modifiers }) => ({
    title,
    effects: describeBoonEffects(buffs.getGain(modifiers)),
  }));
}

export interface BadgeEvaluation {
  id: 'no_hazard_hit' | 'finisher_master' | 'speed_clear';
  label: string;
  detail: string;
  earned: boolean;
}

const BADGE_TARGETS = {
  stage: { finishers: 3, seconds: 75 },
  gauntlet: { finishers: 6, seconds: 210 },
};

/** The badges of a cleared stage or gauntlet run. */
export function evaluateBadges(
  mode: keyof typeof BADGE_TARGETS,
  result: {
    /** Null where the arena has no hazards, which leaves that badge out. */
    hazardHits: number | null;
    finishers: number;
    /** Time spent fighting bosses, without the walk to them. */
    fightSeconds: number;
  }
): BadgeEvaluation[] {
  const { hazardHits, finishers, fightSeconds } = result;
  const target = BADGE_TARGETS[mode];
  const badges: BadgeEvaluation[] = [
    {
      id: 'finisher_master',
      label: 'FINISHER',
      detail: `${finishers} of ${target.finishers} finishers`,
      earned: finishers >= target.finishers,
    },
    {
      id: 'speed_clear',
      label: 'BLITZ',
      // Rounded up, so a time over the limit never reads as the limit itself
      detail: `Fight ${Math.ceil(fightSeconds)}s, limit ${target.seconds}s`,
      earned: fightSeconds <= target.seconds,
    },
  ];
  if (hazardHits !== null) {
    badges.unshift({
      id: 'no_hazard_hit',
      label: 'NO HAZARD HIT',
      detail: `Pulses that hit you: ${hazardHits}`,
      earned: hazardHits === 0,
    });
  }
  return badges;
}
