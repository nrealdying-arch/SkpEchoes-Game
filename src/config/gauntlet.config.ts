import type { ArchetypeTag } from './monsters.config';

/** The mode and its guest boss have their own ids; stage ids 1-9 keep meaning campaign stages only. */
export const GAUNTLET_MODE_ID = 'echo_gauntlet';
export const ECHO_ANOMALY_ID = 'boss_echo_anomaly';

export type OverclockId = 'normal' | 'hard' | 'nightmare';

export interface OverclockModifier {
  id: OverclockId;
  label: string;
  /** Multiplies boss HP in full, and boss pace and damage by a share of it. */
  multiplier: number;
}

export const OVERCLOCK_MODIFIERS: readonly OverclockModifier[] = [
  { id: 'normal', label: 'NORMAL', multiplier: 1 },
  { id: 'hard', label: 'HARD', multiplier: 1.3 },
  { id: 'nightmare', label: 'NIGHTMARE', multiplier: 1.6 },
];

/** One boss per entry; each value multiplies the overclock for that round. */
export const GAUNTLET_ROUND_MULTIPLIERS: readonly number[] = [1, 1.15, 1.3];

/** Every boss starts from the same HP, so best times do not depend on which bosses were drawn. */
export const GAUNTLET_BASE_HP = 34;
/** Share of a multiplier's increase that also speeds up movement and shortens rests. Wind-ups keep their length. */
export const TEMPO_SHARE = 0.4;
/** Share of a multiplier's increase that also raises the damage the player takes. */
export const PLAYER_DAMAGE_SHARE = 0.5;
/** Share of maximum HP restored between bosses. */
export const GAUNTLET_HEAL_RATIO = 0.35;

/** Applied on top of the multipliers above when the round's boss is the Echo Anomaly. */
export const ANOMALY_HP_MULTIPLIER = 1.2;
export const ANOMALY_NAME_PREFIX = 'ECHO ANOMALY';
export const ANOMALY_FILTER = 'brightness(0.42) saturate(0.55) contrast(1.25)';

export const ALL_ARCHETYPES: readonly ArchetypeTag[] = ['heavy', 'mobility', 'scan'];
