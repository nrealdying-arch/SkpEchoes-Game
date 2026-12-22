import {
  BOSS_PHASES,
  LOCK_ON_STYLE,
  MAX_STAGGER,
  RESISTED_PULSE_STUN_SECONDS,
  STAGGER_RESIST_GAIN,
  STAGGER_RESIST_SECONDS,
  STAGGER_SECONDS,
  STAGGERED_DAMAGE,
  WEAKNESS_MATCH_BONUS,
} from '../config/bosses.config';
import { getBossWeakness, type ArchetypeTag, type ClipName, type StageId } from '../config/monsters.config';
import type { Enemy } from '../types';

export type EnemyAction = ClipName;

/** Model clip for each AI state. The AI itself lives in game.ts; this only decides how a state looks. */
const ACTION_BY_STATE: Record<Enemy['aiState'], EnemyAction> = {
  patrol: 'idle',
  recover: 'idle',
  telegraph: 'telegraph',
  bell_cast: 'telegraph',
  leap: 'telegraph',
  attack: 'attack',
  stunned: 'stagger',
  dead: 'stagger',
};

export function getEnemyAction(state: Enemy['aiState']): EnemyAction {
  return ACTION_BY_STATE[state];
}

export interface TelegraphCue {
  /** Colour of the warning cross above the enemy. */
  color: string;
  /** Vertical gap between the enemy's hitbox and the warning cross. */
  offsetY: number;
  /** True when a Light Pulse staggers this wind-up, so the core gets a golden ring. */
  coreVulnerable: boolean;
}

export function getTelegraphCue(enemy: Pick<Enemy, 'type' | 'aiState'>): TelegraphCue | null {
  if (enemy.type === 'boss') {
    if (enemy.aiState === 'telegraph') return { color: '#e87fa8', offsetY: 24, coreVulnerable: true };
    if (enemy.aiState === 'bell_cast') return { color: '#67d8e8', offsetY: 24, coreVulnerable: true };
    return null;
  }
  if (enemy.aiState !== 'telegraph') return null;
  return enemy.type === 'husk'
    ? { color: '#ff4d8d', offsetY: 14, coreVulnerable: false }
    : { color: '#b97aff', offsetY: 16, coreVulnerable: false };
}

/** Turns the design's moveSpeed into the game's speed multiplier; stage 1 opens at the original pace. */
const MOVE_SPEED_AT_ORIGINAL_PACE = 3.2;
const SWING_RECOVER_SECONDS = { 1: 0.75, 2: 0.52 };

export interface BossPacing {
  /** 2 makes the boss's own projectile patterns denser. */
  phase: 1 | 2;
  speedMult: number;
  telegraphSeconds: number;
  castSeconds: number;
  /** Pause after recovering, before the next attack. */
  restSeconds: number;
}

type BossHealth = Pick<Enemy, 'bossVariant' | 'hp' | 'maxHp'>;

/** The share of HP at which each phase starts; the first is 1. */
export function getPhaseThresholds(boss: Pick<Enemy, 'bossVariant'>): number[] {
  return BOSS_PHASES[(boss.bossVariant ?? 3) as StageId].map((phase) => phase.hpThresholdRatio);
}

/** 0 in the opening phase, one more for each HP threshold passed. */
export function getBossPhaseIndex(boss: BossHealth): number {
  const hpRatio = boss.hp / boss.maxHp;
  const phases = BOSS_PHASES[(boss.bossVariant ?? 3) as StageId];
  let index = 0;
  while (index + 1 < phases.length && hpRatio <= phases[index + 1].hpThresholdRatio) index++;
  return index;
}

export function getBossPacing(boss: BossHealth & Pick<Enemy, 'tempo'>): BossPacing {
  const index = getBossPhaseIndex(boss);
  const current = BOSS_PHASES[(boss.bossVariant ?? 3) as StageId][index];
  const phase = index === 0 ? 1 : 2;
  return {
    phase,
    speedMult: (current.moveSpeed / MOVE_SPEED_AT_ORIGINAL_PACE) * (boss.tempo ?? 1),
    telegraphSeconds: current.telegraphMs / 1000,
    castSeconds: current.telegraphMs / 1000,
    restSeconds: current.attackCooldownMs / 1000 - SWING_RECOVER_SECONDS[phase],
  };
}

export function isBeamBoss(boss: Pick<Enemy, 'bossVariant'>): boolean {
  return LOCK_ON_STYLE[(boss.bossVariant ?? 3) as StageId] === 'beam';
}

/** The aim follows the player until this share of the wind-up, then stays put so they can dodge. */
export const LOCK_ON_FREEZE_AT = 0.78;

/** 0 at the start of a boss's wind-up, 1 when it strikes. 0 when it is not winding up. */
export function getTelegraphProgress(enemy: Enemy): number {
  if (enemy.aiState !== 'telegraph' && enemy.aiState !== 'bell_cast') return 0;
  if (!enemy.windUpSeconds) return 0;
  return Math.min(1, Math.max(0, 1 - enemy.stateTimer / enemy.windUpSeconds));
}

export function updateLockOn(boss: Enemy, aimX: number, aimY: number): void {
  if (!boss.lockOn || getTelegraphProgress(boss) >= LOCK_ON_FREEZE_AT) return;
  boss.lockOn.x = aimX;
  boss.lockOn.y = aimY;
}

export function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

/** Fills the stagger bar. A full bar stuns the boss and cancels its wind-up; returns true when that happens. */
export function applyStagger(boss: Enemy, amount: number): boolean {
  if (boss.aiState === 'dead' || boss.aiState === 'stunned') return false;
  boss.stagger = Math.min(MAX_STAGGER, (boss.stagger ?? 0) + amount);
  if (boss.stagger < MAX_STAGGER) return false;
  staggerBoss(boss, STAGGER_SECONDS);
  return true;
}

/** What is left of the player's stagger while the boss resists it. */
export function getStaggerResistance(boss: Enemy): number {
  return boss.staggerResist ? STAGGER_RESIST_GAIN : 1;
}

/** A Light Pulse during a wind-up staggers at once, whatever the bar shows. */
export function pulseStagger(boss: Enemy): void {
  staggerBoss(boss, boss.staggerResist ? RESISTED_PULSE_STUN_SECONDS : STAGGER_SECONDS);
}

/** Counts down from the end of each stagger. */
export function updateStaggerResist(boss: Enemy, dt: number): void {
  boss.staggerResist =
    boss.aiState === 'stunned' ? STAGGER_RESIST_SECONDS : Math.max(0, (boss.staggerResist ?? 0) - dt);
}

function staggerBoss(boss: Enemy, seconds: number): void {
  boss.aiState = 'stunned';
  boss.stateTimer = seconds;
  boss.stagger = 0;
  boss.vx = 0;
  boss.lockOn = undefined;
}

/** The archetype that deals bonus damage to this boss right now. */
export function getCurrentWeakness(boss: Enemy): ArchetypeTag | undefined {
  const cycle = boss.weaknessByPhase;
  if (!cycle) return getBossWeakness((boss.bossVariant ?? 3) as StageId);
  return cycle[getBossPhaseIndex(boss) % cycle.length];
}

export interface StaggeredDamage {
  multiplier: number;
  isWeaknessMatch: boolean;
}

/** How hard an archetype hits this boss while it is staggered. */
export function getStaggeredDamage(boss: Enemy, archetype: ArchetypeTag): StaggeredDamage {
  const isWeaknessMatch = getCurrentWeakness(boss) === archetype;
  const multiplier = STAGGERED_DAMAGE[archetype] * (isWeaknessMatch ? WEAKNESS_MATCH_BONUS : 1);
  return { multiplier: Number(multiplier.toFixed(2)), isWeaknessMatch };
}
