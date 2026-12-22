import type { ArchetypeTag } from './monsters.config';

/** The mode and its guest boss have their own ids; stage ids 1-9 keep meaning campaign stages only. */
export const GAUNTLET_MODE_ID = 'echo_gauntlet';
export const ECHO_ANOMALY_ID = 'boss_echo_anomaly';

export type GauntletModifierId = 'standard' | 'overclock_v1' | 'mirror_apex';

export interface GauntletModifier {
  id: GauntletModifierId;
  name: string;
  /** Short form for the HUD. */
  label: string;
  bossHpMult: number;
  bossSpeedMult: number;
  /** Multiplies all stagger the player adds. */
  staggerGainMult: number;
  /** Multiplies the score behind the run's rank. */
  scoreMult: number;
}

export const GAUNTLET_MODIFIERS: readonly GauntletModifier[] = [
  { id: 'standard', name: 'STANDARD', label: 'STD', bossHpMult: 1, bossSpeedMult: 1, staggerGainMult: 1, scoreMult: 1 },
  {
    id: 'overclock_v1',
    name: 'OVERCLOCK V1',
    label: 'OC-1',
    bossHpMult: 1.18,
    bossSpeedMult: 1.12,
    staggerGainMult: 1.08,
    scoreMult: 1.25,
  },
  {
    id: 'mirror_apex',
    name: 'MIRROR APEX',
    label: 'APEX',
    bossHpMult: 1.32,
    bossSpeedMult: 1.2,
    staggerGainMult: 1.15,
    scoreMult: 1.5,
  },
];

export const GAUNTLET_BOSS_COUNT = 3;
/** Added to the modifier's HP and speed for each boss already beaten. */
export const HP_STEP_PER_BOSS = 0.1;
export const SPEED_STEP_PER_BOSS = 0.05;
/** Every run ends on a boss from this stage or a later one. */
export const FINAL_BOSS_MIN_STAGE = 7;
/** Share of maximum HP restored between bosses. */
export const GAUNTLET_HEAL_RATIO = 0.35;

export const GAUNTLET_SCORE = {
  perDodge: 18,
  perFinisher: 28,
  /** Seconds below this limit add to the score. */
  timeLimitSeconds: 120,
  perSecondLeft: 1.5,
};
/** Lowest score for each rank; anything below is a C. */
export const GAUNTLET_RANK_SCORES = { S: 600, A: 350, B: 200 };
/** A brisk run on Standard; the BLITZ limit grows with the modifier's boss HP. */
export const GAUNTLET_PAR_SECONDS = 70;

export const ANOMALY_NAME_PREFIX = 'ECHO ANOMALY';
export const ANOMALY_FILTER = 'brightness(0.42) saturate(0.55) contrast(1.25)';

export const ALL_ARCHETYPES: readonly ArchetypeTag[] = ['heavy', 'mobility', 'scan'];
