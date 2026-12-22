import type { Enemy } from '../types';
import { BOSS_MODELS, type EnemyModelConfig } from './bosses.config';

/** 'sentinel' is a reserved slot: no stage spawns it and it has no AI yet. */
export type MonsterArchetype = Exclude<Enemy['type'], 'boss'> | 'sentinel';

export const MONSTER_MODELS: Record<MonsterArchetype, EnemyModelConfig> = {
  husk: { file: 'mob_husk.glb', height: 108, frame: 220, yaw: 58 },
  wraith: { file: 'mob_wraith.glb', height: 112, frame: 220, yaw: 50, hover: 7 },
  sentinel: { file: 'mob_sentinel.glb', height: 116, frame: 220, yaw: 58 },
};

export function getEnemyModelConfig(enemy: { id: string; type: Enemy['type'] }): EnemyModelConfig | undefined {
  return enemy.type === 'boss' ? BOSS_MODELS[enemy.id] : MONSTER_MODELS[enemy.type];
}
