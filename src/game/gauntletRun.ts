import {
  ANOMALY_HP_MULTIPLIER,
  GAUNTLET_BASE_HP,
  GAUNTLET_MODE_ID,
  GAUNTLET_ROUND_MULTIPLIERS,
  PLAYER_DAMAGE_SHARE,
  TEMPO_SHARE,
  type OverclockModifier,
} from '../config/gauntlet.config';
import type { StageId } from '../config/monsters.config';
import type { Enemy } from '../types';
import { makeAnomaly, shuffle } from './echoAnomaly';
import type { GauntletRecord, NewRecords } from './gauntletRecords';
import { getStageRank, type StageClearSummary, type StageRank, type StageStats } from './stageStats';

const ALL_STAGES: readonly StageId[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export interface GauntletOptions {
  overclock: OverclockModifier;
  /** Makes the last boss an Echo Anomaly. */
  anomaly: boolean;
}

/** The result card's data. Each boss keeps its ordinary stage summary. */
export interface GauntletSummary {
  mode: typeof GAUNTLET_MODE_ID;
  overclock: OverclockModifier;
  completed: boolean;
  bossCount: number;
  rounds: StageClearSummary[];
  elapsedSeconds: number;
  /** Null when the player fell before the last boss. */
  rank: StageRank | null;
  maxFinisherChain: number;
  /** Best values for this overclock, this run included. */
  record: GauntletRecord | null;
  newRecords: NewRecords | null;
}

/** One attempt at a row of randomly drawn bosses. */
export class GauntletRun {
  public readonly stages: readonly StageId[];
  public round = 0;
  public readonly rounds: StageClearSummary[] = [];
  /** Finishers landed since the player was last hit; it carries over between bosses. */
  public finisherChain = 0;
  public maxFinisherChain = 0;

  constructor(public readonly options: GauntletOptions) {
    this.stages = shuffle(ALL_STAGES).slice(0, GAUNTLET_ROUND_MULTIPLIERS.length);
  }

  public get stage(): StageId {
    return this.stages[this.round];
  }

  public get isLastRound(): boolean {
    return this.round === this.stages.length - 1;
  }

  /** Overclock and round multipliers together. */
  public get multiplier(): number {
    return this.options.overclock.multiplier * GAUNTLET_ROUND_MULTIPLIERS[this.round];
  }

  public get playerDamageMultiplier(): number {
    return 1 + (this.multiplier - 1) * PLAYER_DAMAGE_SHARE;
  }

  public prepareBoss(boss: Enemy): void {
    const isAnomaly = this.options.anomaly && this.isLastRound;
    boss.hp = boss.maxHp = Math.round(GAUNTLET_BASE_HP * this.multiplier * (isAnomaly ? ANOMALY_HP_MULTIPLIER : 1));
    boss.tempo = 1 + (this.multiplier - 1) * TEMPO_SHARE;
    if (isAnomaly) makeAnomaly(boss);
  }

  public countFinisher(): void {
    this.finisherChain++;
    this.maxFinisherChain = Math.max(this.maxFinisherChain, this.finisherChain);
  }

  public breakFinisherChain(): void {
    this.finisherChain = 0;
  }

  public get elapsedSeconds(): number {
    return this.rounds.reduce((sum, round) => sum + round.elapsedSeconds, 0);
  }

  /** The stage rank of an average round. */
  public getRank(): StageRank {
    const count = this.rounds.length;
    const average = (pick: (stats: StageStats) => number) => this.rounds.reduce((sum, r) => sum + pick(r), 0) / count;
    return getStageRank({
      hazardsDodged: average((s) => s.hazardsDodged),
      perfectDodges: average((s) => s.perfectDodges),
      staggers: average((s) => s.staggers),
      finishers: average((s) => s.finishers),
      switches: {
        heavy: average((s) => s.switches.heavy),
        mobility: average((s) => s.switches.mobility),
        scan: average((s) => s.switches.scan),
      },
      elapsedSeconds: average((s) => s.elapsedSeconds),
    });
  }
}
