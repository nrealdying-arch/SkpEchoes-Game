import { getStageWave, type StageId, type StageMobSpawnSpec } from '../config/monsters.config';
import type { Enemy, EnemySpawn } from '../types';
import type { EliteAliveCounts } from './eliteMobs';

const MAX_CONCURRENT = 4;
const SPAWN_INTERVAL_SECONDS = 1.6;
/** Far enough away that a new mob never lands on the player. */
const SPAWN_DISTANCE = 380;
const MOB_WIDTH = 58;
/** Bell Wisps float at jump height. */
const WISP_ALTITUDE = 170;
/** Keeps a full wave readable next to the boss's own attacks. */
const MAX_ATTACKING = 1;

/** The stage's mobs that join its boss fight one after another. */
export class WaveMobManager {
  public defeated = 0;
  private queue: StageMobSpawnSpec[] | null = null;
  private mobs: Enemy[] = [];
  private spawnTimer = 0;

  /** The wave starts again at the next boss fight. */
  public reset(): void {
    this.defeated = 0;
    this.queue = null;
    this.mobs = [];
  }

  /** Returns where the next mob arrives, on the frame it does. */
  public update(dt: number, boss: Enemy | undefined, playerX: number): EnemySpawn | null {
    if (!boss) return null;
    if (!this.queue) {
      this.queue = getStageWave((boss.bossVariant ?? 3) as StageId);
      this.spawnTimer = SPAWN_INTERVAL_SECONDS;
    }
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0 || this.aliveCount >= MAX_CONCURRENT) return null;
    const wave = this.queue.shift();
    if (!wave) return null;
    this.spawnTimer = SPAWN_INTERVAL_SECONDS;

    const index = this.mobs.length;
    const minX = boss.patrolMinX;
    const maxX = boss.patrolMaxX - MOB_WIDTH;
    const side = index % 2 === 0 ? 1 : -1;
    const preferred = playerX + side * SPAWN_DISTANCE;
    const x = preferred >= minX && preferred <= maxX ? preferred : playerX - side * SPAWN_DISTANCE;
    const floorY = boss.baseY + boss.h;
    const flies = wave.mobId === 'mob_bell_wisp';
    return {
      id: `wave_${index}`,
      type: flies ? 'wraith' : 'husk',
      x: Math.max(minX, Math.min(maxX, x)),
      y: flies ? floorY - WISP_ALTITUDE : floorY,
      patrolMinX: minX,
      patrolMaxX: maxX,
      wave,
    };
  }

  public add(mob: Enemy): void {
    this.mobs.push(mob);
  }

  /** Removes the mobs left when the boss falls. Returns those that were still alive. */
  public dismiss(): Enemy[] {
    this.queue = [];
    const left = this.mobs.filter((mob) => mob.aiState !== 'dead');
    for (const mob of left) mob.aiState = 'dead';
    return left;
  }

  public get aliveCount(): number {
    return this.mobs.filter((mob) => mob.aiState !== 'dead').length;
  }

  public get eliteAlive(): EliteAliveCounts {
    const alive: EliteAliveCounts = { jammer_wisp: 0, relay_conduit: 0, aegis_carrier: 0 };
    for (const { wave, aiState } of this.mobs) {
      if (wave?.elite && aiState !== 'dead') alive[wave.elite.kind]++;
    }
    return alive;
  }

  public get queuedCount(): number {
    return this.queue?.length ?? 0;
  }

  public get canStartAttack(): boolean {
    const attacking = this.mobs.filter((mob) => mob.aiState === 'telegraph' || mob.aiState === 'attack');
    return attacking.length < MAX_ATTACKING;
  }
}
