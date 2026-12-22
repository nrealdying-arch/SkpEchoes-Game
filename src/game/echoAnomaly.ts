import { ALL_ARCHETYPES, ANOMALY_NAME_PREFIX, ECHO_ANOMALY_ID } from '../config/gauntlet.config';
import { getBossWeakness, type StageId } from '../config/monsters.config';
import type { Enemy } from '../types';

/** Turns a boss into its shadow: same moves and model, but its weakness changes with every phase. */
export function makeAnomaly(boss: Enemy): void {
  const first = getBossWeakness((boss.bossVariant ?? 3) as StageId);
  const others = shuffle(ALL_ARCHETYPES.filter((archetype) => archetype !== first));
  boss.weaknessByPhase = first ? [first, ...others] : others;
  boss.id = ECHO_ANOMALY_ID;
  boss.bossName = `${ANOMALY_NAME_PREFIX}: ${boss.bossName ?? 'UNKNOWN'}`;
}

export function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
