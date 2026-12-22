import { GAUNTLET_MODIFIERS, type GauntletModifierId } from '../config/gauntlet.config';
import { readPreference, savePreference } from '../preferences';
import type { StageRank } from './stageStats';

/** v2: bosses have more HP, so earlier times can't be compared. */
const STORAGE_KEY = 'skp_echoes_gauntlet_best_v2';
const RANKS_BEST_FIRST: readonly StageRank[] = ['S', 'A', 'B', 'C'];

/** Each best value stands alone, so they can come from different runs. */
export interface GauntletRecord {
  bestRank: StageRank;
  bestElapsedSec: number;
  /** Most combo finishers landed in one run. */
  maxFinishers: number;
  clears: number;
}

export interface NewRecords {
  time: boolean;
  rank: boolean;
  finishers: boolean;
}

type RecordsByModifier = Partial<Record<GauntletModifierId, GauntletRecord>>;

/** Best results of completed runs, kept separately for each modifier. */
export class GauntletRecords {
  private records = load();

  public get(modifier: GauntletModifierId): GauntletRecord | null {
    return this.records[modifier] ?? null;
  }

  /** Keeps the better of each value and tells which ones the run improved. */
  public submit(modifier: GauntletModifierId, rank: StageRank, elapsedSec: number, finishers: number): NewRecords {
    const best = this.records[modifier];
    const improved: NewRecords = {
      time: !best || elapsedSec < best.bestElapsedSec,
      rank: !best || RANKS_BEST_FIRST.indexOf(rank) < RANKS_BEST_FIRST.indexOf(best.bestRank),
      finishers: finishers > (best?.maxFinishers ?? 0),
    };
    this.records[modifier] = {
      bestRank: !best || improved.rank ? rank : best.bestRank,
      bestElapsedSec: Math.min(elapsedSec, best?.bestElapsedSec ?? Infinity),
      maxFinishers: Math.max(finishers, best?.maxFinishers ?? 0),
      clears: (best?.clears ?? 0) + 1,
    };
    savePreference(STORAGE_KEY, this.records);
    return improved;
  }
}

function load(): RecordsByModifier {
  const records: RecordsByModifier = {};
  const saved = readPreference(STORAGE_KEY) as Record<string, unknown> | null;
  for (const { id } of GAUNTLET_MODIFIERS) {
    const record = saved?.[id];
    if (isRecord(record)) records[id] = record;
  }
  return records;
}

function isRecord(value: unknown): value is GauntletRecord {
  if (typeof value !== 'object' || value === null) return false;
  const { bestRank, bestElapsedSec, maxFinishers, clears } = value as Partial<GauntletRecord>;
  return (
    RANKS_BEST_FIRST.includes(bestRank as StageRank) &&
    Number.isFinite(bestElapsedSec) &&
    Number.isInteger(maxFinishers) &&
    Number.isInteger(clears)
  );
}
