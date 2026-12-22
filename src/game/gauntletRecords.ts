import { OVERCLOCK_MODIFIERS, type OverclockId } from '../config/gauntlet.config';
import { readPreference, savePreference } from '../preferences';
import type { StageRank } from './stageStats';

const STORAGE_KEY = 'skp_echoes_gauntlet_records_v1';
const RANKS_BEST_FIRST: readonly StageRank[] = ['S', 'A', 'B', 'C'];

/** Each value is the best of its kind, so they can come from different runs. */
export interface GauntletRecord {
  bestTimeSeconds: number;
  bestRank: StageRank;
  maxFinisherChain: number;
}

export interface NewRecords {
  time: boolean;
  rank: boolean;
  chain: boolean;
}

/** Best results of completed runs, kept separately for each overclock. */
export class GauntletRecords {
  private records: Partial<Record<OverclockId, GauntletRecord>> = load();

  public get(overclock: OverclockId): GauntletRecord | null {
    return this.records[overclock] ?? null;
  }

  /** Keeps the better of each value and tells which ones the run improved. */
  public submit(overclock: OverclockId, run: GauntletRecord): NewRecords {
    const best = this.records[overclock];
    const improved: NewRecords = {
      time: !best || run.bestTimeSeconds < best.bestTimeSeconds,
      rank: !best || RANKS_BEST_FIRST.indexOf(run.bestRank) < RANKS_BEST_FIRST.indexOf(best.bestRank),
      chain: run.maxFinisherChain > (best?.maxFinisherChain ?? 0),
    };
    this.records[overclock] = {
      bestTimeSeconds: improved.time || !best ? run.bestTimeSeconds : best.bestTimeSeconds,
      bestRank: improved.rank || !best ? run.bestRank : best.bestRank,
      maxFinisherChain: Math.max(run.maxFinisherChain, best?.maxFinisherChain ?? 0),
    };
    savePreference(STORAGE_KEY, this.records);
    return improved;
  }
}

function load(): Partial<Record<OverclockId, GauntletRecord>> {
  const records: Partial<Record<OverclockId, GauntletRecord>> = {};
  const saved = readPreference(STORAGE_KEY) as Record<string, unknown> | null;
  for (const { id } of OVERCLOCK_MODIFIERS) {
    const record = saved?.[id];
    if (isRecord(record)) records[id] = record;
  }
  return records;
}

function isRecord(value: unknown): value is GauntletRecord {
  if (typeof value !== 'object' || value === null) return false;
  const { bestTimeSeconds, bestRank, maxFinisherChain } = value as Partial<GauntletRecord>;
  return (
    Number.isFinite(bestTimeSeconds) &&
    Number.isInteger(maxFinisherChain) &&
    RANKS_BEST_FIRST.includes(bestRank as StageRank)
  );
}
