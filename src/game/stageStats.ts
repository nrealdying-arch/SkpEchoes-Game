import type { ArchetypeTag, StageId } from '../config/monsters.config';
import type { ZoneId } from '../types';
import type { BadgeEvaluation } from './boonAndBadges';
import type { EchoBuffEntry } from './echoBuffs';

export type StageRank = 'S' | 'A' | 'B' | 'C';

/** What the player did in one attempt at a stage. */
export interface StageStats {
  hazardsDodged: number;
  hazardHitsTaken: number;
  perfectDodges: number;
  /** Parried swings and beams, and shots sent back. */
  deflects: number;
  staggers: number;
  finishers: number;
  switches: Record<ArchetypeTag, number>;
  elapsedSeconds: number;
  /** The part of elapsedSeconds spent fighting the boss. */
  fightSeconds: number;
}

export interface StageClearSummary extends StageStats {
  zoneId: ZoneId;
  stage: number;
  isFinalStage: boolean;
  zoneName: string;
  bossName: string;
  totalSwitches: number;
  waveMobsDefeated: number;
  rank: StageRank;
  badges: readonly BadgeEvaluation[];
  /** The boss's buff, the first time it is beaten. */
  unlockedBuff: EchoBuffEntry | null;
}

export function createStageStats(): StageStats {
  return {
    hazardsDodged: 0,
    hazardHitsTaken: 0,
    perfectDodges: 0,
    deflects: 0,
    staggers: 0,
    finishers: 0,
    switches: { heavy: 0, mobility: 0, scan: 0 },
    elapsedSeconds: 0,
    fightSeconds: 0,
  };
}

export function countSwitches({ switches }: StageStats): number {
  return switches.heavy + switches.mobility + switches.scan;
}

/** A brisk fight against the stage's boss. Later bosses have more HP. */
export function getStageParSeconds(stage: StageId): number {
  return 16 + stage * 3;
}

/** Counts only what the player did well; pulses that hit are left to the NO HAZARD HIT badge. */
export function getStageRank(stats: StageStats, stage: StageId): StageRank {
  // Longer fights give more chances to score, so later stages ask for more
  const scoreForS = 100 + stage * 20;
  const score =
    stats.hazardsDodged * 20 +
    stats.finishers * 25 +
    stats.perfectDodges * 15 +
    stats.deflects * 15 +
    stats.staggers * 12 +
    Math.min(countSwitches(stats) * 5, 30) +
    Math.max(0, getStageParSeconds(stage) - stats.fightSeconds) * 2;
  if (score >= scoreForS) return 'S';
  if (score >= scoreForS * 0.62) return 'A';
  if (score >= scoreForS * 0.33) return 'B';
  return 'C';
}
