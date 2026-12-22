import type { Enemy } from '../types';

export type EnemyAction = 'idle' | 'telegraph' | 'attack' | 'stagger';

/** Model clip for each AI state. The AI itself lives in game.ts; this only decides how a state looks. */
const ACTION_BY_STATE: Record<Enemy['aiState'], EnemyAction> = {
  patrol: 'idle',
  recover: 'idle',
  telegraph: 'telegraph',
  bell_cast: 'telegraph',
  leap: 'telegraph',
  attack: 'attack',
  stunned: 'stagger',
  dead: 'stagger',
};

export function getEnemyAction(state: Enemy['aiState']): EnemyAction {
  return ACTION_BY_STATE[state];
}

export interface TelegraphCue {
  /** Colour of the warning cross above the enemy. */
  color: string;
  /** Vertical gap between the enemy's hitbox and the warning cross. */
  offsetY: number;
  /** True when a Light Pulse staggers this wind-up, so the core gets a golden ring. */
  coreVulnerable: boolean;
}

export function getTelegraphCue(enemy: Pick<Enemy, 'type' | 'aiState'>): TelegraphCue | null {
  if (enemy.type === 'boss') {
    if (enemy.aiState === 'telegraph') return { color: '#e87fa8', offsetY: 24, coreVulnerable: true };
    if (enemy.aiState === 'bell_cast') return { color: '#67d8e8', offsetY: 24, coreVulnerable: true };
    return null;
  }
  if (enemy.aiState !== 'telegraph') return null;
  return enemy.type === 'husk'
    ? { color: '#ff4d8d', offsetY: 14, coreVulnerable: false }
    : { color: '#b97aff', offsetY: 16, coreVulnerable: false };
}
