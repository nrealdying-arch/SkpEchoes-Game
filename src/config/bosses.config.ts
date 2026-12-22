import type { ZoneId } from '../types';

/** How one .glb in public/assets/enemies/ is placed and drawn in the 2D world. */
export interface EnemyModelConfig {
  /** File name inside public/assets/enemies/. A missing file falls back to the 2D sprite. */
  file: string;
  /** On-screen height in world pixels of the whole rest pose, including weapons held above the head. */
  height: number;
  /** Square area in world pixels the model may cover, including weapon reach. */
  frame: number;
  /** Turn from facing the camera (0) to full side profile (90), in degrees. */
  yaw: number;
  /** Idle hover height in world pixels. */
  hover?: number;
}

export interface BossModelConfig extends EnemyModelConfig {
  stage: ZoneId;
}

const BOSS_DEFAULTS = { height: 215, frame: 420, yaw: 58 };

/** Keyed by the boss's spawn id in world.ts. */
export const BOSS_MODELS: Record<string, BossModelConfig> = {
  boss_gatekeeper: { ...BOSS_DEFAULTS, height: 259, yaw: 42, stage: 'zone1', file: 'boss_gatekeeper.glb' },
  boss_proctor: { ...BOSS_DEFAULTS, stage: 'zone2', file: 'boss_proctor.glb' },
  boss_warden: { ...BOSS_DEFAULTS, stage: 'zone3', file: 'boss_warden.glb' },
  boss_archivist: { ...BOSS_DEFAULTS, stage: 'zone4', file: 'boss_archivist.glb', hover: 10 },
  boss_pendulum: { ...BOSS_DEFAULTS, stage: 'zone5', file: 'boss_pendulum.glb' },
  boss_sovereign: { ...BOSS_DEFAULTS, stage: 'zone6', file: 'boss_sovereign.glb', hover: 10 },
};
