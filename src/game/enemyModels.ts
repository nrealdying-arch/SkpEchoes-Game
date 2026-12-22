import { getEnemyModelConfig } from '../config/monsters.config';
import type { Enemy, ZoneData, ZoneId } from '../types';
import type { EnemyModelRenderer, Point } from './enemyModelRenderer';

const DESKTOP_TEXTURE_SIZE = 1024;
const MOBILE_TEXTURE_SIZE = 512;

/**
 * Entry point for 3D enemies. three.js is downloaded only when the current stage
 * has at least one .glb; until then, and on any failure, enemies stay 2D sprites.
 */
export class EnemyModels {
  private available = new Set(__ENEMY_MODEL_FILES__);
  private zoneId: ZoneId | null = null;
  private renderer: EnemyModelRenderer | null = null;
  private starting: Promise<void> | null = null;
  private files: string[] = [];

  /** Cheap to call every frame; only acts when the stage changes. */
  public setStage(zone: ZoneData): void {
    if (zone.id === this.zoneId) return;
    this.zoneId = zone.id;
    const files = zone.enemySpawns.flatMap((spawn) => getEnemyModelConfig(spawn)?.file ?? []);
    this.files = [...new Set(files)].filter((file) => this.available.has(file));

    if (this.renderer) {
      void this.renderer.setStage(this.files);
    } else if (this.files.length > 0) {
      this.starting ??= this.start();
    }
  }

  /** Returns the enemy's weak point in world pixels, or null when no model was drawn. */
  public draw(ctx: CanvasRenderingContext2D, enemy: Enemy, time: number): Point | null {
    if (!this.renderer) return null;
    const config = getEnemyModelConfig(enemy);
    return config ? this.renderer.draw(ctx, enemy, config, time) : null;
  }

  private async start(): Promise<void> {
    try {
      const { EnemyModelRenderer } = await import('./enemyModelRenderer');
      const mobile = matchMedia('(pointer: coarse)').matches;
      this.renderer = new EnemyModelRenderer(
        `${import.meta.env.BASE_URL}assets/enemies/`,
        mobile ? MOBILE_TEXTURE_SIZE : DESKTOP_TEXTURE_SIZE
      );
      await this.renderer.setStage(this.files);
    } catch (err) {
      console.warn('3D enemies are unavailable on this device; using sprites.', err);
    }
  }
}
