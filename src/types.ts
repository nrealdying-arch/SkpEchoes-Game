export type GameState = 'LOADING' | 'TITLE' | 'INTRO' | 'PLAYING' | 'PAUSED' | 'GAME_OVER' | 'VICTORY';

export type ZoneId = 'zone1' | 'zone2' | 'zone3';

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
}

export interface EnemySpawn {
  id: string;
  type: 'husk' | 'wraith' | 'boss';
  x: number;
  y: number;
  patrolMinX: number;
  patrolMaxX: number;
}

export interface ZoneData {
  id: ZoneId;
  name: string;
  subtitle: string;
  width: number;
  height: number;
  bgKey: 'bg_zone1' | 'bg_zone2' | 'bg_zone3';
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
}

export interface FloatingToast {
  title: string;
  body: string;
  timer: number;
  maxTimer: number;
}
