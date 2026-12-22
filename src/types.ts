import type { ArchetypeTag, StageMobSpawnSpec } from './config/monsters.config';

export type GameState = 'LOADING' | 'TITLE' | 'INTRO' | 'PLAYING' | 'PAUSED' | 'GAME_OVER' | 'STAGE_CLEAR' | 'VICTORY' | 'GAUNTLET_SETUP' | 'GAUNTLET_RESULT' | 'BOON_DRAFT';

export type ZoneId = 'zone1' | 'zone2' | 'zone3' | 'zone4' | 'zone5' | 'zone6' | 'zone7' | 'zone8' | 'zone9';

export type CharacterId = 'spirit' | 'blade' | 'aegis';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  title: string;
  skillName: string;
  skillDesc: string;
  maxHp: number;
  moveSpeed: number;
  slashDamage: number;
  slashCooldown: number;
  slashRange: number;
  energyRegen: number;
  pulseCost: number;
  pulseRadius: number;
  startsWithDash: boolean;
  dashCooldown: number;
  primaryColor: string;
  secondaryColor: string;
  spriteFilter: string;
}

export const CHARACTER_DEFS: Record<CharacterId, CharacterDef> = {
  spirit: {
    id: 'spirit',
    name: 'SKP Spirit',
    title: 'Rose-Sky Lantern',
    skillName: 'Radiant Nova',
    skillDesc: 'Wide 320px Pulse • 2 DMG • Fast Energy',
    maxHp: 100,
    moveSpeed: 325,
    slashDamage: 1,
    slashCooldown: 0.24,
    slashRange: 94,
    energyRegen: 9.0,
    pulseCost: 24,
    pulseRadius: 320,
    startsWithDash: false,
    dashCooldown: 0.42,
    primaryColor: '#ff6eba',
    secondaryColor: '#62e8ff',
    spriteFilter: 'none',
  },
  blade: {
    id: 'blade',
    name: 'Kularb Blade',
    title: 'Crimson Striker',
    skillName: 'Rose Crescent Wave',
    skillDesc: '1.5x Slash DMG • Starts w/ Dash • Energy Wave',
    maxHp: 80,
    moveSpeed: 385,
    slashDamage: 1.5,
    slashCooldown: 0.18,
    slashRange: 108,
    energyRegen: 7.5,
    pulseCost: 26,
    pulseRadius: 230,
    startsWithDash: true,
    dashCooldown: 0.3,
    primaryColor: '#ff3b5c',
    secondaryColor: '#ffd166',
    spriteFilter: 'hue-rotate(-38deg) saturate(1.45) brightness(1.06)',
  },
  aegis: {
    id: 'aegis',
    name: 'Suankularb Aegis',
    title: 'Azure Guardian',
    skillName: 'Sanctuary Aegis',
    skillDesc: '140 Max HP • Pulse Heals +20 HP & 2.5s Shield',
    maxHp: 140,
    moveSpeed: 290,
    slashDamage: 1.5,
    slashCooldown: 0.27,
    slashRange: 102,
    energyRegen: 7.0,
    pulseCost: 36,
    pulseRadius: 280,
    startsWithDash: false,
    dashCooldown: 0.46,
    primaryColor: '#38bdf8',
    secondaryColor: '#5eead4',
    spriteFilter: 'hue-rotate(155deg) saturate(1.25) brightness(1.08)',
  },
};

export const CHARACTER_ORDER: CharacterId[] = ['spirit', 'blade', 'aegis'];

export const ALL_ZONES: ZoneId[] = ['zone1', 'zone2', 'zone3', 'zone4', 'zone5', 'zone6', 'zone7', 'zone8', 'zone9'];

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Platform extends Rect {
  kind: 'stone' | 'corridor' | 'oneway' | 'roof' | 'secret_wall';
  mossy?: boolean;
  revealed?: boolean;
  id?: string;
}

export interface Shrine {
  id: string;
  x: number;
  y: number;
  name: string;
  lit: boolean;
}

export interface MemoryGlyph {
  id: string;
  x: number;
  y: number;
  title: string;
  lore: string;
  revealed: boolean;
  collected: boolean;
}

export interface ShadowBarrier extends Rect {
  id: string;
  broken: boolean;
  breakAnim: number;
}

export interface RelicPedestal {
  id: string;
  x: number;
  y: number;
  ability: 'dash';
  collected: boolean;
}

export interface PropPlacement {
  type: 'prop_desk' | 'prop_lamp';
  x: number;
  y: number;
  scale?: number;
  flip?: boolean;
}

export interface ZonePortal extends Rect {
  targetZone: ZoneId;
  spawnX: number;
  spawnY: number;
  label: string;
  requiresBossDefeated?: boolean;
}

export interface EnemySpawn {
  id: string;
  type: 'husk' | 'wraith' | 'boss';
  x: number;
  y: number;
  patrolMinX: number;
  patrolMaxX: number;
  bossName?: string;
  bossHp?: number;
  bossTint?: string;
  bossVariant?: number;
  bossSpriteKey?: string;
  triggerX?: number;
  /** Set on mobs that join a boss fight. */
  wave?: StageMobSpawnSpec;
}

export interface ZoneData {
  id: ZoneId;
  name: string;
  subtitle: string;
  width: number;
  height: number;
  bgKey: `bg_${ZoneId}`;
  ambientDarkness: number;
  ambientTint: [number, number, number];
  groundY: number;
  platforms: Platform[];
  shrines: Shrine[];
  glyphs: MemoryGlyph[];
  barriers: ShadowBarrier[];
  relics: RelicPedestal[];
  props: PropPlacement[];
  portals: ZonePortal[];
  enemySpawns: EnemySpawn[];
}

export interface Enemy {
  id: string;
  type: 'husk' | 'wraith' | 'boss';
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  patrolMinX: number;
  patrolMaxX: number;
  baseY: number;
  aiState: 'patrol' | 'telegraph' | 'attack' | 'recover' | 'stunned' | 'dead' | 'leap' | 'bell_cast';
  stateTimer: number;
  animTimer: number;
  hurtFlash: number;
  attackCooldown: number;
  phase: 1 | 2;
  activated: boolean;
  hitThisSwing: boolean;
  bossName?: string;
  bossTint?: string;
  bossVariant?: number;
  bossSpriteKey?: string;
  triggerX?: number;
  /** Set on mobs that join a boss fight. */
  wave?: StageMobSpawnSpec;
  /** An elite's shield, worn down before its HP. */
  shieldHp?: number;
  maxShieldHp?: number;
  /** Seconds a wave mob still takes extra damage from heavy hits. */
  exposedTimer?: number;
  /** Boss stagger bar, 0 to MAX_STAGGER. */
  stagger?: number;
  /** Seconds a boss still resists being staggered again. */
  staggerResist?: number;
  /** Full length of the current boss wind-up, set when it starts. */
  windUpSeconds?: number;
  /** Where a boss's locked shot is aimed; set only while it winds that shot up. */
  lockOn?: { x: number; y: number };
  /** Multiplies a gauntlet boss's movement and shot speed. */
  tempo?: number;
  /** Set on the Echo Anomaly: the weakness of each phase, in order. */
  weaknessByPhase?: ArchetypeTag[];
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
  fromBoss?: boolean;
  /** Downward acceleration, for lobbed shots. */
  gravity?: number;
  fromPlayer?: boolean;
  /** To enemies for the player's shots; to the player for enemy shots that differ from the usual amount. */
  damage?: number;
  /** The archetype the player had when firing it. */
  archetype?: ArchetypeTag;
  hitIds?: Set<string>;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  glow?: boolean;
  gravity?: number;
}

export interface Afterimage {
  x: number;
  y: number;
  facing: 1 | -1;
  frame: number;
  alpha: number;
}

export interface PulseWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color?: string;
}

export interface FloatingToast {
  title: string;
  body: string;
  timer: number;
  maxTimer: number;
}
