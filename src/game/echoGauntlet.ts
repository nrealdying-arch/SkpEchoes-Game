import {
  FINAL_BOSS_MIN_STAGE,
  GAUNTLET_BOSS_COUNT,
  GAUNTLET_MODE_ID,
  GAUNTLET_PAR_SECONDS,
  GAUNTLET_RANK_SCORES,
  GAUNTLET_SCORE,
  HP_STEP_PER_BOSS,
  SPEED_STEP_PER_BOSS,
  type GauntletModifier,
} from '../config/gauntlet.config';
import type { StageId } from '../config/monsters.config';
import type { Enemy } from '../types';
import { BoonDraft, evaluateBadges, GAUNTLET_FINISHER_GOAL, type BadgeEvaluation } from './boonAndBadges';
import { makeAnomaly, shuffle } from './echoAnomaly';
import type { GauntletRecord, NewRecords } from './gauntletRecords';
import type { StageClearSummary, StageRank } from './stageStats';

const ALL_STAGES: readonly StageId[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export interface GauntletOptions {
  modifier: GauntletModifier;
  /** Makes the last boss an Echo Anomaly. */
  anomaly: boolean;
}

/** The result card's data. Each beaten boss keeps its ordinary stage summary in rounds. */
export interface GauntletSummary {
  mode: typeof GAUNTLET_MODE_ID;
  modifier: GauntletModifier;
  completed: boolean;
  bossCount: number;
  rounds: StageClearSummary[];
  elapsedSeconds: number;
  dodges: number;
  finishers: number;
  /** Null when the player fell before the last boss. */
  rank: StageRank | null;
  /** The record for this modifier before the run. */
  previousBest: GauntletRecord | null;
  newRecords: NewRecords | null;
  /** Empty when the player fell before the last boss. */
  badges: readonly BadgeEvaluation[];
}

/** One attempt at a row of randomly drawn bosses. */
export class GauntletRun {
  public readonly stages: readonly StageId[] = drawStages();
  public round = 0;
  public readonly rounds: StageClearSummary[] = [];
  public readonly boons = new BoonDraft();
  private seconds = 0;

  constructor(public readonly options: GauntletOptions) {}

  public get stage(): StageId {
    return this.stages[this.round];
  }

  public get isLastRound(): boolean {
    return this.round === this.stages.length - 1;
  }

  public get isCompleted(): boolean {
    return this.rounds.length === this.stages.length;
  }

  public get hpMultiplier(): number {
    return this.options.modifier.bossHpMult * (1 + this.round * HP_STEP_PER_BOSS);
  }

  public prepareBoss(boss: Enemy): void {
    boss.hp = boss.maxHp = Math.round(boss.maxHp * this.hpMultiplier);
    boss.tempo = this.options.modifier.bossSpeedMult * (1 + this.round * SPEED_STEP_PER_BOSS);
    if (this.options.anomaly && this.isLastRound) makeAnomaly(boss);
  }

  /** Call only while a fight is on, so the walk between bosses is free. */
  public update(dt: number): void {
    this.seconds += dt;
  }

  /** To a tenth of a second, as shown and saved. */
  public get elapsedSeconds(): number {
    return Math.round(this.seconds * 10) / 10;
  }

  /** Perfect dodges, with parries and deflected shots, which the stage rank values the same. */
  public get dodges(): number {
    return this.rounds.reduce((sum, round) => sum + round.perfectDodges + round.deflects, 0);
  }

  public get finishers(): number {
    return this.rounds.reduce((sum, round) => sum + round.finishers, 0);
  }

  public getBadges(): BadgeEvaluation[] {
    // The last boss always comes from a stage with hazards
    const hazardHits = this.rounds.reduce((sum, round) => sum + round.hazardHitsTaken, 0);
    return evaluateBadges({
      hazardHits,
      finishers: this.finishers,
      finisherGoal: GAUNTLET_FINISHER_GOAL,
      fightSeconds: this.elapsedSeconds,
      secondsLimit: Math.round(GAUNTLET_PAR_SECONDS * this.options.modifier.bossHpMult),
    });
  }

  public getRank(): StageRank {
    const { perDodge, perFinisher, timeLimitSeconds, perSecondLeft } = GAUNTLET_SCORE;
    const secondsLeft = Math.max(0, timeLimitSeconds - this.elapsedSeconds);
    const score =
      (this.dodges * perDodge + this.finishers * perFinisher + secondsLeft * perSecondLeft) *
      this.options.modifier.scoreMult;
    if (score >= GAUNTLET_RANK_SCORES.S) return 'S';
    if (score >= GAUNTLET_RANK_SCORES.A) return 'A';
    if (score >= GAUNTLET_RANK_SCORES.B) return 'B';
    return 'C';
  }
}

/** Different stages in random order, except that the highest one, always a late stage, comes last. */
function drawStages(): StageId[] {
  const picked = shuffle(ALL_STAGES).slice(0, GAUNTLET_BOSS_COUNT);
  if (!picked.some((stage) => stage >= FINAL_BOSS_MIN_STAGE)) {
    picked[picked.length - 1] = shuffle(ALL_STAGES.filter((stage) => stage >= FINAL_BOSS_MIN_STAGE))[0];
  }
  const highest = picked.reduce((a, b) => (b > a ? b : a));
  return [...picked.filter((stage) => stage !== highest), highest];
}
