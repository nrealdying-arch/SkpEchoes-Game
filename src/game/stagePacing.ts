import { STAGE_MOB_ROSTER, type StageId } from '../config/monsters.config';
import { STAGE_PACING_SPECS, type StagePacingSpec } from '../config/stagePacing.config';
import type { Enemy, EnemySpawn } from '../types';

export type StageBeatPhase = 'approach' | 'gate' | 'boss' | 'cleared';

/** The gate opens by itself after this long, so nobody gets stuck. */
const GATE_TIMEOUT_SECONDS = 42;
/** Room to fight in between the arena's entrance and the gate. */
const GATE_ROOM_WIDTH = 480;
export const GATE_WIDTH = 32;
const SPAWN_INTERVAL_SECONDS = 1.2;
const MAX_ALIVE = 2;
const MOB_WIDTH = 58;
const WISP_ALTITUDE = 170;
/** A breather between the gate opening and the boss waking up. The heal banner shows for as long. */
export const GATE_OPEN_SECONDS = 2;

/** Walks a stage through its approach, a gate that opens once enough mobs are defeated, and the boss. */
export class StagePacingController {
  public phase: StageBeatPhase = 'approach';
  public gateDefeats = 0;
  public checkpointTriggered = false;
  public lastHealAmount = 0;
  /** Counts down after the gate opens. */
  public openTimer = 0;
  public gateX = 0;
  public spec: StagePacingSpec = STAGE_PACING_SPECS[1];
  private stage: StageId = 1;
  private gateTimer = 0;
  private spawnTimer = 0;
  private spawnCount = 0;
  private mobs: Enemy[] = [];

  public reset(stage: StageId): void {
    this.stage = stage;
    this.spec = STAGE_PACING_SPECS[stage];
    this.phase = 'approach';
    this.gateDefeats = 0;
    this.checkpointTriggered = false;
    this.lastHealAmount = 0;
    this.openTimer = 0;
    this.gateTimer = GATE_TIMEOUT_SECONDS;
    this.spawnTimer = 0;
    this.spawnCount = 0;
    this.mobs = [];
  }

  /** For a new try at a boss whose gate was already open. Its heal is not given again. */
  public skipGate(): void {
    this.phase = 'boss';
    this.checkpointTriggered = true;
  }

  /** Every mob defeated before the gate opens counts, wherever it was. */
  public recordMobDefeated(): void {
    if (this.isGateClosed) this.gateDefeats++;
  }

  /** Returns the share of max HP to restore on the frame the gate opens, otherwise 0. */
  public update(dt: number, boss: Enemy | undefined, playerX: number): number {
    if (!boss) {
      this.phase = 'cleared';
      return 0;
    }
    if (boss.activated) {
      this.phase = 'boss';
      return 0;
    }
    this.openTimer = Math.max(0, this.openTimer - dt);
    const entranceX = getArenaEntranceX(boss);
    this.gateX = entranceX + GATE_ROOM_WIDTH;

    if (this.phase === 'approach' && playerX > entranceX + GATE_WIDTH * 2) this.phase = 'gate';
    if (this.phase !== 'gate') return 0;

    this.gateTimer -= dt;
    this.spawnTimer -= dt;
    if (this.gateDefeats < this.spec.gateRequiredDefeats && this.gateTimer > 0) return 0;
    this.phase = 'boss';
    this.openTimer = GATE_OPEN_SECONDS;
    this.checkpointTriggered = true;
    return this.spec.checkpointHealRatio;
  }

  /** The next mob to send to the gate, so that it can always be opened without walking back. */
  public takeSpawn(boss: Enemy, playerX: number): EnemySpawn | null {
    if (this.phase !== 'gate' || this.spawnTimer > 0) return null;
    const alive = this.aliveMobs.length;
    if (alive >= MAX_ALIVE || this.gateDefeats + alive >= this.spec.gateRequiredDefeats) return null;
    this.spawnTimer = SPAWN_INTERVAL_SECONDS;

    const roster = STAGE_MOB_ROSTER[this.stage];
    const wave = roster[this.spawnCount % roster.length];
    const minX = getArenaEntranceX(boss) + GATE_WIDTH;
    const maxX = this.gateX - MOB_WIDTH;
    const floorY = boss.baseY + boss.h;
    const flies = wave.mobId === 'mob_bell_wisp';
    return {
      id: `gate_${this.spawnCount++}`,
      type: flies ? 'wraith' : 'husk',
      // The end of the room that is farther from the player
      x: playerX - minX > this.gateX - playerX ? minX : maxX,
      y: flies ? floorY - WISP_ALTITUDE : floorY,
      patrolMinX: minX,
      patrolMaxX: maxX,
      wave,
    };
  }

  public addMob(mob: Enemy): void {
    this.mobs.push(mob);
  }

  /** Removes the gate's mobs left after it opened by timeout. */
  public dismissMobs(): Enemy[] {
    const left = this.aliveMobs;
    for (const mob of left) mob.aiState = 'dead';
    return left;
  }

  public get isGateClosed(): boolean {
    return this.phase === 'approach' || this.phase === 'gate';
  }

  public get bossCanWake(): boolean {
    return this.phase === 'boss' && this.openTimer <= 0;
  }

  /** Gate mobs take turns, like the boss's own wave. */
  public get canStartAttack(): boolean {
    return !this.mobs.some((mob) => mob.aiState === 'telegraph' || mob.aiState === 'attack');
  }

  private get aliveMobs(): Enemy[] {
    return this.mobs.filter((mob) => mob.aiState !== 'dead');
  }
}

/** Where a wall shuts the player in once the boss fight begins. */
export function getArenaEntranceX(boss: Pick<Enemy, 'patrolMinX'>): number {
  return Math.max(100, boss.patrolMinX - 55);
}
