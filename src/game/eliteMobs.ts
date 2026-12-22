import type { ArchetypeTag, StageId, StageMobSpawnSpec } from '../config/monsters.config';
import type { Enemy } from '../types';
import { PIXELS_PER_UNIT } from './echoArts';

export type EliteMobKind = 'jammer_wisp' | 'relay_conduit' | 'aegis_carrier';

export interface EliteMobSpec {
  kind: EliteMobKind;
  label: string;
  counterArchetype: ArchetypeTag;
  /** Times a normal wave mob's HP. */
  hpMultiplier: number;
  /** Shield on top of its HP, as a share of that HP. */
  shieldMultiplier: number;
  /** Design units; the boss is weakened to hits only while it is this close. */
  auraRadius: number;
  /** Share of the player's stagger that a boss in the aura ignores. */
  bossStaggerSuppressionRatio: number;
  /** Share of the player's damage that a boss in the aura ignores. */
  bossDamageReductionRatio: number;
  /** A scan or mobility hit on it exposes the mobs in its aura for this long. */
  relayExposedDurationSec: number;
  finisherBonusMult: number;
  /** The normal mob whose model, geometry and materials it shares. */
  mobId: StageMobSpawnSpec['mobId'];
  scale: number;
  tint: string;
}

export const ELITE_MOB_SPECS: Record<EliteMobKind, EliteMobSpec> = {
  jammer_wisp: {
    kind: 'jammer_wisp',
    label: 'Jammer Wisp',
    counterArchetype: 'scan',
    hpMultiplier: 1.35,
    shieldMultiplier: 0,
    auraRadius: 9.5,
    bossStaggerSuppressionRatio: 0.45,
    bossDamageReductionRatio: 0,
    relayExposedDurationSec: 0,
    finisherBonusMult: 1.25,
    mobId: 'mob_bell_wisp',
    scale: 1.25,
    tint: 'hue-rotate(75deg) saturate(1.8) brightness(1.1)',
  },
  relay_conduit: {
    kind: 'relay_conduit',
    label: 'Relay Conduit',
    counterArchetype: 'mobility',
    hpMultiplier: 1.45,
    shieldMultiplier: 0.25,
    auraRadius: 4.8,
    bossStaggerSuppressionRatio: 0,
    bossDamageReductionRatio: 0.1,
    relayExposedDurationSec: 5.0,
    finisherBonusMult: 1.3,
    mobId: 'mob_chalk_skitter',
    scale: 1.35,
    tint: 'hue-rotate(-20deg) saturate(1.8) brightness(1.2)',
  },
  aegis_carrier: {
    kind: 'aegis_carrier',
    label: 'Aegis Carrier',
    counterArchetype: 'heavy',
    hpMultiplier: 1.75,
    shieldMultiplier: 0.85,
    auraRadius: 6.0,
    bossStaggerSuppressionRatio: 0.15,
    bossDamageReductionRatio: 0.35,
    relayExposedDurationSec: 0,
    finisherBonusMult: 1.55,
    mobId: 'mob_locker_brute',
    scale: 1.2,
    tint: 'hue-rotate(180deg) saturate(1.3) brightness(1.2)',
  },
};

export const STAGE_ELITE_SPAWN: Record<StageId, readonly EliteMobKind[]> = {
  1: [],
  2: ['jammer_wisp'],
  3: ['jammer_wisp', 'relay_conduit'],
  4: ['relay_conduit'],
  5: ['aegis_carrier'],
  6: ['jammer_wisp', 'aegis_carrier'],
  7: ['relay_conduit', 'jammer_wisp'],
  8: ['relay_conduit', 'aegis_carrier'],
  9: ['jammer_wisp', 'relay_conduit', 'aegis_carrier'],
};

export type EliteAliveCounts = Record<EliteMobKind, number>;

const SCAN_EXPOSED_SECONDS = 4.5;
const EXPOSED_HEAVY_MULTIPLIER = 1.35;
/** Heavy hits and finishers wear an Aegis Carrier's shield down faster. */
const AEGIS_SHIELD_BREAK_MULTIPLIER = 1.8;
const MIN_BOSS_STAGGER_MULTIPLIER = 0.25;
const MIN_BOSS_DAMAGE_MULTIPLIER = 0.35;

export function createEliteSpawn(kind: EliteMobKind): StageMobSpawnSpec {
  const elite = ELITE_MOB_SPECS[kind];
  return {
    mobId: elite.mobId,
    variantName: elite.label,
    count: 1,
    counterArchetype: elite.counterArchetype,
    roleNote: '',
    tint: elite.tint,
    elite,
  };
}

function centerDistance(a: Enemy, b: Enemy): number {
  return Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2);
}

/** True while this living elite is close enough to weaken the player's hits on the boss. */
export function isGuardingBoss(mob: Enemy, boss: Enemy): boolean {
  const elite = mob.wave?.elite;
  return elite !== undefined && mob.aiState !== 'dead' && centerDistance(mob, boss) <= elite.auraRadius * PIXELS_PER_UNIT;
}

/** What is left of the player's stagger and damage against the boss after every elite near it. */
export function getEliteAura(enemies: readonly Enemy[], boss: Enemy): { stagger: number; damage: number } {
  let stagger = 1;
  let damage = 1;
  for (const mob of enemies) {
    if (!isGuardingBoss(mob, boss)) continue;
    stagger -= mob.wave?.elite?.bossStaggerSuppressionRatio ?? 0;
    damage -= mob.wave?.elite?.bossDamageReductionRatio ?? 0;
  }
  return {
    stagger: Math.max(MIN_BOSS_STAGGER_MULTIPLIER, stagger),
    damage: Math.max(MIN_BOSS_DAMAGE_MULTIPLIER, damage),
  };
}

/** Takes a hit's damage off a wave mob's shield, then its HP. */
export function hitWaveMob(mob: Enemy, damage: number, archetype: ArchetypeTag, isFinisher: boolean): void {
  if (archetype === 'heavy' && mob.exposedTimer) damage *= EXPOSED_HEAVY_MULTIPLIER;
  if (archetype === 'scan') mob.exposedTimer = Math.max(mob.exposedTimer ?? 0, SCAN_EXPOSED_SECONDS);
  if (mob.shieldHp) {
    const isAegisBreak = mob.wave?.elite?.kind === 'aegis_carrier' && (archetype === 'heavy' || isFinisher);
    const breakMultiplier = isAegisBreak ? AEGIS_SHIELD_BREAK_MULTIPLIER : 1;
    const absorbed = Math.min(mob.shieldHp, damage * breakMultiplier);
    mob.shieldHp -= absorbed;
    damage -= absorbed / breakMultiplier;
  }
  mob.hp -= damage;
}

/** A Relay Conduit hit by scan or mobility passes "exposed" on to the mobs around it. */
export function relayExposed(mob: Enemy, enemies: readonly Enemy[], archetype: ArchetypeTag): void {
  const elite = mob.wave?.elite;
  if (!elite?.relayExposedDurationSec || archetype === 'heavy') return;
  for (const other of enemies) {
    if (other === mob || !other.wave || other.aiState === 'dead') continue;
    if (centerDistance(mob, other) > elite.auraRadius * PIXELS_PER_UNIT) continue;
    other.exposedTimer = Math.max(other.exposedTimer ?? 0, elite.relayExposedDurationSec);
  }
}

/** The elite's aura, its link to a boss it weakens, and its shield. */
export function drawEliteEffects(
  ctx: CanvasRenderingContext2D,
  mob: Enemy,
  elite: EliteMobSpec,
  color: string,
  boss: { enemy: Enemy; core: { x: number; y: number } } | null,
  time: number
): void {
  const x = mob.x + mob.w / 2;
  const y = mob.y + mob.h / 2;
  const guarding = boss !== null && isGuardingBoss(mob, boss.enemy);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.globalAlpha = guarding ? 0.45 : 0.2;
  ctx.setLineDash([14, 12]);
  ctx.lineDashOffset = -time * 40;
  ctx.beginPath();
  ctx.arc(x, y, elite.auraRadius * PIXELS_PER_UNIT, 0, Math.PI * 2);
  ctx.stroke();

  if (guarding) {
    const { core } = boss;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 3;
    ctx.lineDashOffset = -time * 90;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo((x + core.x) / 2, Math.min(y, core.y) - 70, core.x, core.y);
    ctx.stroke();
  }

  if (mob.shieldHp && mob.maxShieldHp) {
    // The gap in the ring grows as the shield wears down
    const half = Math.PI * (mob.shieldHp / mob.maxShieldHp);
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, mob.h * 0.72, -Math.PI / 2 - half, -Math.PI / 2 + half);
    ctx.stroke();
  }
  ctx.restore();
}
