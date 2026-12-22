import type { ArchetypeTag } from '../config/monsters.config';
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

export function getStageRank(stats: StageStats): StageRank {
  const score =
    stats.hazardsDodged * 20 +
    stats.finishers * 25 +
    stats.perfectDodges * 15 +
    stats.deflects * 15 +
    stats.staggers * 12 +
    Math.min(countSwitches(stats) * 5, 30);
  if (score >= 120) return 'S';
  if (score >= 75) return 'A';
  if (score >= 40) return 'B';
  return 'C';
}
