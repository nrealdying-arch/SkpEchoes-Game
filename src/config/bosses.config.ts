import type { CharacterId } from '../types';
import type { ArchetypeTag, StageId } from './monsters.config';

export interface BossPhaseConfig {
  state: 'phase_1' | 'phase_2' | 'enrage';
  /** The phase starts when HP falls to this share of the maximum. */
  hpThresholdRatio: number;
  /** Design units per second. */
  moveSpeed: number;
  telegraphMs: number;
  /** From the end of a swing or shot to the start of the next wind-up. */
  attackCooldownMs: number;
}

export const BOSS_PHASES: Record<StageId, readonly BossPhaseConfig[]> = {
  1: [
    { state: 'phase_1', hpThresholdRatio: 1.0, moveSpeed: 3.2, telegraphMs: 650, attackCooldownMs: 1800 },
    { state: 'enrage', hpThresholdRatio: 0.3, moveSpeed: 4.5, telegraphMs: 480, attackCooldownMs: 1200 },
  ],
  2: [
    { state: 'phase_1', hpThresholdRatio: 1.0, moveSpeed: 2.8, telegraphMs: 700, attackCooldownMs: 2000 },
    { state: 'phase_2', hpThresholdRatio: 0.55, moveSpeed: 3.6, telegraphMs: 550, attackCooldownMs: 1500 },
    { state: 'enrage', hpThresholdRatio: 0.25, moveSpeed: 4.4, telegraphMs: 420, attackCooldownMs: 1100 },
  ],
  3: [
    { state: 'phase_1', hpThresholdRatio: 1.0, moveSpeed: 3.0, telegraphMs: 620, attackCooldownMs: 1700 },
    { state: 'phase_2', hpThresholdRatio: 0.6, moveSpeed: 3.9, telegraphMs: 500, attackCooldownMs: 1350 },
    { state: 'enrage', hpThresholdRatio: 0.25, moveSpeed: 4.8, telegraphMs: 390, attackCooldownMs: 1050 },
  ],
  4: [
    { state: 'phase_1', hpThresholdRatio: 1.0, moveSpeed: 4.2, telegraphMs: 580, attackCooldownMs: 1500 },
    { state: 'phase_2', hpThresholdRatio: 0.55, moveSpeed: 5.1, telegraphMs: 460, attackCooldownMs: 1200 },
    { state: 'enrage', hpThresholdRatio: 0.25, moveSpeed: 6.0, telegraphMs: 360, attackCooldownMs: 950 },
  ],
  5: [
    { state: 'phase_1', hpThresholdRatio: 1.0, moveSpeed: 3.1, telegraphMs: 660, attackCooldownMs: 1850 },
    { state: 'phase_2', hpThresholdRatio: 0.55, moveSpeed: 4.0, telegraphMs: 520, attackCooldownMs: 1400 },
    { state: 'enrage', hpThresholdRatio: 0.25, moveSpeed: 4.9, telegraphMs: 400, attackCooldownMs: 1100 },
  ],
  6: [
    { state: 'phase_1', hpThresholdRatio: 1.0, moveSpeed: 3.4, telegraphMs: 600, attackCooldownMs: 1650 },
    { state: 'phase_2', hpThresholdRatio: 0.6, moveSpeed: 4.4, telegraphMs: 490, attackCooldownMs: 1300 },
    { state: 'enrage', hpThresholdRatio: 0.25, moveSpeed: 5.5, telegraphMs: 380, attackCooldownMs: 950 },
  ],
  7: [
    { state: 'phase_1', hpThresholdRatio: 1.0, moveSpeed: 3.5, telegraphMs: 590, attackCooldownMs: 1600 },
    { state: 'phase_2', hpThresholdRatio: 0.6, moveSpeed: 4.5, telegraphMs: 470, attackCooldownMs: 1250 },
    { state: 'enrage', hpThresholdRatio: 0.25, moveSpeed: 5.6, telegraphMs: 360, attackCooldownMs: 920 },
  ],
  8: [
    { state: 'phase_1', hpThresholdRatio: 1.0, moveSpeed: 3.8, telegraphMs: 560, attackCooldownMs: 1550 },
    { state: 'phase_2', hpThresholdRatio: 0.62, moveSpeed: 4.9, telegraphMs: 440, attackCooldownMs: 1180 },
    { state: 'enrage', hpThresholdRatio: 0.28, moveSpeed: 6.1, telegraphMs: 340, attackCooldownMs: 880 },
  ],
  9: [
    { state: 'phase_1', hpThresholdRatio: 1.0, moveSpeed: 4.0, telegraphMs: 550, attackCooldownMs: 1500 },
    { state: 'phase_2', hpThresholdRatio: 0.65, moveSpeed: 5.2, telegraphMs: 430, attackCooldownMs: 1150 },
    { state: 'enrage', hpThresholdRatio: 0.3, moveSpeed: 6.4, telegraphMs: 320, attackCooldownMs: 840 },
  ],
};

export type LockOnStyle = 'beam' | 'orb';

export const LOCK_ON_STYLE: Record<StageId, LockOnStyle> = {
  1: 'orb',
  2: 'orb',
  3: 'beam',
  4: 'orb',
  5: 'orb',
  6: 'beam',
  7: 'orb',
  8: 'orb',
  9: 'orb',
};

export const MAX_STAGGER = 180;
export const STAGGER_SECONDS = 2.6;
/** For this long after a stagger ends, the boss's bar fills slower and a Light Pulse stops it only briefly. */
export const STAGGER_RESIST_SECONDS = 5;
export const STAGGER_RESIST_GAIN = 0.5;
export const RESISTED_PULSE_STUN_SECONDS = 1;
export const STAGGER_PER_HIT = 14;
export const PERFECT_DODGE_STAGGER = 32;
/** For a perfect dodge of an arena pulse. */
export const HAZARD_DODGE_STAGGER = 8;

/** A slash this soon before a boss's swing or beam lands parries it. */
export const PARRY_WINDOW_SECONDS = 0.22;
/** A slash can only parry after this long without one, so mashing does not work. */
export const PARRY_REST_SECONDS = 0.4;
/** For parrying a swing or beam. */
export const PARRY_STAGGER = 48;
/** For slashing a boss's shot back at it, on top of the returned shot's own hit. */
export const DEFLECT_STAGGER = 20;
export const PARRY_GUARD_SECONDS = 0.45;
export const PARRY_RECOVER_SECONDS = 0.95;

/** Damage multiplier against a staggered boss, by the player's archetype. */
export const STAGGERED_DAMAGE: Record<ArchetypeTag, number> = { heavy: 1.95, mobility: 1.65, scan: 1.5 };
/** Extra multiplier while staggered when the boss is weak to the player's archetype. */
export const WEAKNESS_MATCH_BONUS = 1.15;

/** The archetype each hero starts with; the player can switch during a boss fight. */
export const CHARACTER_ARCHETYPE: Record<CharacterId, ArchetypeTag> = {
  spirit: 'scan',
  blade: 'mobility',
  aegis: 'heavy',
};
