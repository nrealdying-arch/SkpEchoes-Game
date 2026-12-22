import { getEnemyModelSpec, getWaveModelFiles, type StageId } from '../config/monsters.config';
import { ALL_ZONES, type Enemy, type ZoneData, type ZoneId } from '../types';
import type { DrawnModel, EnemyModelRenderer } from './enemyModelRenderer';

const DESKTOP_TEXTURE_SIZE = 1024;
const MOBILE_TEXTURE_SIZE = 512;

/**
 * Entry point for 3D enemies. three.js is downloaded only when the current stage
 * has at least one .glb; until then, and on any failure, enemies stay 2D sprites.
 */
export class EnemyModels {
  private zoneId: ZoneId | null = null;
  private renderer: EnemyModelRenderer | null = null;
  private starting: Promise<void> | null = null;
  private files: string[] = [];

  /** Cheap to call every frame; only acts when the stage changes. */
  public setStage(zone: ZoneData): void {
    if (zone.id === this.zoneId) return;
    this.zoneId = zone.id;
    const files = zone.enemySpawns.flatMap((spawn) => getEnemyModelSpec(spawn)?.file ?? []);
    const stage = (ALL_ZONES.indexOf(zone.id) + 1) as StageId;
    this.files = [...new Set([...files, ...getWaveModelFiles(stage)])];

    if (this.renderer) {
      void this.renderer.setStage(this.files);
    } else if (this.files.length > 0) {
      this.starting ??= this.start();
    }
  }

  /** Returns null when no model was drawn, so the caller draws the sprite. */
  public draw(ctx: CanvasRenderingContext2D, enemy: Enemy, time: number): DrawnModel | null {
    if (!this.renderer) return null;
    const spec = getEnemyModelSpec(enemy);
    return spec ? this.renderer.draw(ctx, enemy, spec, time) : null;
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
