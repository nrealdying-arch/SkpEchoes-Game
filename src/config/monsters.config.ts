import type { Enemy, EnemySpawn } from '../types';
import { createEliteSpawn, STAGE_ELITE_SPAWN, type EliteMobSpec } from '../game/eliteMobs';

export type MonsterKind = 'mob' | 'boss';
export type ArchetypeTag = 'mobility' | 'scan' | 'heavy';
export type StageId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type ClipName = 'idle' | 'telegraph' | 'attack' | 'stagger';

export interface SocketOffsets {
  /** จุดฐานติดพื้น (อิง Socket_Ground ใน Blender) */
  ground: readonly [number, number, number];
  /** จุดอ่อน / จุดยิง VFX / จุดเล็ง (อิง Socket_Core ใน Blender) */
  core: readonly [number, number, number];
}

/** How a model is fitted into the 2D world. */
export interface ModelView {
  /** On-screen height in world pixels of the whole rest pose, including weapons held above the head. */
  height: number;
  /** Square area in world pixels the model may cover, including weapon reach. */
  frame: number;
  /** Turn from facing the camera (0) to full side profile (90), in degrees. */
  yaw: number;
  /** Idle hover height in world pixels. */
  hover?: number;
}

export interface MonsterAssetSpec {
  id: string;
  name: string;
  kind: MonsterKind;
  stageId?: StageId;
  /** File name inside public/assets/enemies/. A missing file falls back to the 2D sprite. */
  file: string;
  /**
   * Blender coordinates (Z up, metres). Used only when the .glb has no socket of that name.
   */
  sockets?: SocketOffsets;
  /** Multiplies view.height. */
  defaultScale: number;
  /** The player archetype that deals bonus damage while this boss is staggered. Wave mobs use STAGE_MOB_ROSTER instead. */
  archetypeWeakness?: ArchetypeTag;
  expectedClips: readonly ClipName[];
  view: ModelView;
}

const BOSS_VIEW: ModelView = { height: 240, frame: 420, yaw: 42 };
const BOSS_CLIPS: readonly ClipName[] = ['idle', 'telegraph', 'attack', 'stagger'];

export const MONSTER_SPECS = {
  // ====== Mobs (3 ตัว) ======
  mob_chalk_skitter: {
    id: 'mob_chalk_skitter',
    name: 'Chalk Skitter',
    kind: 'mob',
    file: 'mob_chalk_skitter.glb',
    sockets: { ground: [0, 0, 0], core: [0, 0, 0.5] },
    defaultScale: 1,
    archetypeWeakness: 'mobility',
    expectedClips: ['idle', 'telegraph', 'attack'],
    view: { height: 74, frame: 220, yaw: 50 },
  },
  mob_locker_brute: {
    id: 'mob_locker_brute',
    name: 'Locker Brute',
    kind: 'mob',
    file: 'mob_locker_brute.glb',
    sockets: { ground: [0, 0, 0], core: [0, 0, 1.4] },
    defaultScale: 1,
    archetypeWeakness: 'heavy',
    expectedClips: BOSS_CLIPS,
    view: { height: 120, frame: 240, yaw: 45 },
  },
  mob_bell_wisp: {
    id: 'mob_bell_wisp',
    name: 'Bell Wisp',
    kind: 'mob',
    file: 'mob_bell_wisp.glb',
    sockets: { ground: [0, 0, 0], core: [0, 0, 1.35] },
    defaultScale: 1,
    archetypeWeakness: 'scan',
    expectedClips: ['idle', 'telegraph', 'attack'],
    view: { height: 96, frame: 220, yaw: 40, hover: 3 },
  },

  // ====== Bosses (ด่าน 1-9) ======
  boss_1_echo_warden: {
    id: 'boss_1_echo_warden',
    name: 'Echo Warden',
    kind: 'boss',
    stageId: 1,
    file: 'boss_1_echo_warden.glb',
    sockets: { ground: [0, 0, 0], core: [0, 0, 2.45] },
    defaultScale: 1,
    archetypeWeakness: 'mobility',
    expectedClips: BOSS_CLIPS,
    view: BOSS_VIEW,
  },
  boss_2_canteen_matron: {
    id: 'boss_2_canteen_matron',
    name: 'Canteen Matron',
    kind: 'boss',
    stageId: 2,
    file: 'boss_2_canteen_matron.glb',
    sockets: { ground: [0, 0, 0], core: [0, 0, 1.75] },
    defaultScale: 1,
    archetypeWeakness: 'scan',
    expectedClips: BOSS_CLIPS,
    view: BOSS_VIEW,
  },
  boss_3_core_overclock: {
    id: 'boss_3_core_overclock',
    name: 'Core Overclock',
    kind: 'boss',
    stageId: 3,
    file: 'boss_3_core_overclock.glb',
    sockets: { ground: [0, 0, 0], core: [0, 0, 2.1] },
    defaultScale: 1,
    archetypeWeakness: 'scan',
    expectedClips: BOSS_CLIPS,
    view: BOSS_VIEW,
  },
  boss_4_stairwell_stalker: {
    id: 'boss_4_stairwell_stalker',
    name: 'Stairwell Stalker',
    kind: 'boss',
    stageId: 4,
    file: 'boss_4_stairwell_stalker.glb',
    sockets: { ground: [0, 0, 0], core: [0, 0, 1.95] },
    defaultScale: 1,
    archetypeWeakness: 'mobility',
    expectedClips: BOSS_CLIPS,
    view: BOSS_VIEW,
  },
  boss_5_archivist_zero: {
    id: 'boss_5_archivist_zero',
    name: 'Archivist Zero',
    kind: 'boss',
    stageId: 5,
    file: 'boss_5_archivist_zero.glb',
    sockets: { ground: [0, 0, 0], core: [0, 0, 2.6] },
    defaultScale: 1,
    archetypeWeakness: 'heavy',
    expectedClips: BOSS_CLIPS,
    view: BOSS_VIEW,
  },
  boss_6_dean_of_echoes: {
    id: 'boss_6_dean_of_echoes',
    name: 'Dean of Echoes',
    kind: 'boss',
    stageId: 6,
    file: 'boss_6_dean_of_echoes.glb',
    sockets: { ground: [0, 0, 0], core: [0, 0, 2.8] },
    defaultScale: 1,
    archetypeWeakness: 'heavy',
    expectedClips: BOSS_CLIPS,
    view: BOSS_VIEW,
  },
  boss_7_parcel_warden: {
    id: 'boss_7_parcel_warden',
    name: 'Parcel Warden',
    kind: 'boss',
    stageId: 7,
    file: 'boss_7_parcel_warden.glb',
    sockets: { ground: [0, 0, 0], core: [0, 0, 1.75] },
    defaultScale: 1,
    expectedClips: BOSS_CLIPS,
    view: BOSS_VIEW,
  },
  boss_8_auditorium_architect: {
    id: 'boss_8_auditorium_architect',
    name: 'Auditorium Architect',
    kind: 'boss',
    stageId: 8,
    file: 'boss_8_auditorium_architect.glb',
    sockets: { ground: [0, 0, 0], core: [0, 0, 2.05] },
    defaultScale: 1,
    expectedClips: BOSS_CLIPS,
    // Its height includes the outer ring, so the body needs more room to match the other bosses
    view: { ...BOSS_VIEW, height: 300, frame: 500 },
  },
  boss_9_flagship_sovereign: {
    id: 'boss_9_flagship_sovereign',
    name: 'Flagship Sovereign',
    kind: 'boss',
    stageId: 9,
    file: 'boss_9_flagship_sovereign.glb',
    sockets: { ground: [0, 0, 0], core: [0, 0, 2.65] },
    defaultScale: 1,
    expectedClips: BOSS_CLIPS,
    view: BOSS_VIEW,
  },
} as const satisfies Record<string, MonsterAssetSpec>;

export type MonsterId = keyof typeof MONSTER_SPECS;

export const MOB_MONSTER_IDS: readonly MonsterId[] = ['mob_chalk_skitter', 'mob_locker_brute', 'mob_bell_wisp'];

export const BOSS_MONSTER_BY_STAGE: Record<StageId, MonsterId> = {
  1: 'boss_1_echo_warden',
  2: 'boss_2_canteen_matron',
  3: 'boss_3_core_overclock',
  4: 'boss_4_stairwell_stalker',
  5: 'boss_5_archivist_zero',
  6: 'boss_6_dean_of_echoes',
  7: 'boss_7_parcel_warden',
  8: 'boss_8_auditorium_architect',
  9: 'boss_9_flagship_sovereign',
};

export interface StageMobSpawnSpec {
  mobId: Extract<MonsterId, `mob_${string}`>;
  variantName: string;
  count: number;
  /** The player archetype that deals bonus damage to it. */
  counterArchetype: ArchetypeTag;
  /** The behaviour planned for it. Not built yet: it acts like the stage's other mobs. */
  roleNote: string;
  /** Canvas filter that sets it apart from the other variants of the same model. */
  tint: string;
  /** Set on elites. */
  elite?: EliteMobSpec;
}

/** The mobs that join each stage's boss fight. */
export const STAGE_MOB_ROSTER: Record<StageId, readonly StageMobSpawnSpec[]> = {
  1: [
    {
      mobId: 'mob_chalk_skitter',
      variantName: 'Echo Hopper',
      count: 3,
      counterArchetype: 'mobility',
      roleNote: 'กระโดดตัดจังหวะคลื่นโดม',
      tint: 'hue-rotate(35deg)',
    },
  ],
  2: [
    {
      mobId: 'mob_bell_wisp',
      variantName: 'Tray Skirmisher',
      count: 3,
      counterArchetype: 'scan',
      roleNote: 'ชี้เป้าออร์บแผงโรงอาหาร',
      tint: 'hue-rotate(110deg) saturate(1.3)',
    },
  ],
  3: [
    {
      mobId: 'mob_bell_wisp',
      variantName: 'Packet Crawler',
      count: 4,
      counterArchetype: 'scan',
      roleNote: 'เดินตามกริดห้องคอมฯ',
      tint: 'hue-rotate(-70deg) saturate(1.4)',
    },
  ],
  4: [
    {
      mobId: 'mob_chalk_skitter',
      variantName: 'Banister Lurker',
      count: 3,
      counterArchetype: 'mobility',
      roleNote: 'ดักซุ่มทางเชื่อมบันได',
      tint: 'hue-rotate(150deg) brightness(0.9)',
    },
  ],
  5: [
    {
      mobId: 'mob_locker_brute',
      variantName: 'Ledger Golem',
      count: 2,
      counterArchetype: 'heavy',
      roleNote: 'โล่เอกสารต้องใช้ burst',
      tint: 'sepia(0.6) saturate(1.5)',
    },
  ],
  6: [
    {
      mobId: 'mob_locker_brute',
      variantName: 'Podium Sentinel',
      count: 3,
      counterArchetype: 'heavy',
      roleNote: 'คุมจังหวะโถงหลัก',
      tint: 'hue-rotate(60deg) brightness(1.1)',
    },
  ],
  7: [
    {
      mobId: 'mob_bell_wisp',
      variantName: 'Decoy Crate Mimic',
      count: 3,
      counterArchetype: 'scan',
      roleNote: 'กล่องพัสดุลวงตาในห้องรับพัสดุ',
      tint: 'sepia(0.75) saturate(1.8)',
    },
  ],
  8: [
    {
      mobId: 'mob_chalk_skitter',
      variantName: 'Tier Resonator',
      count: 4,
      counterArchetype: 'mobility',
      roleNote: 'คลื่นตามพื้นลาดเอียงอาคาร 21',
      tint: 'hue-rotate(-60deg) saturate(1.4)',
    },
  ],
  9: [
    {
      mobId: 'mob_locker_brute',
      variantName: 'Halyard Warden',
      count: 3,
      counterArchetype: 'heavy',
      roleNote: 'ตัวซัพพอร์ตเกราะก่อนบอสใหญ่',
      tint: 'hue-rotate(-40deg) saturate(1.5) brightness(1.1)',
    },
  ],
};

/** Everything that joins a stage's boss fight, in order of arrival: elites come between the normal mobs. */
export function getStageWave(stage: StageId): StageMobSpawnSpec[] {
  const mobs = STAGE_MOB_ROSTER[stage].flatMap((spec) => Array<StageMobSpawnSpec>(spec.count).fill(spec));
  const elites = STAGE_ELITE_SPAWN[stage].map(createEliteSpawn);
  const wave = mobs.flatMap((mob, i) => (elites[i] ? [mob, elites[i]] : [mob]));
  return [...wave, ...elites.slice(mobs.length)];
}

/** Walking mobs that look like the Locker Brute; the other walkers are Chalk Skitters. Looks only, same stats. */
const LOCKER_BRUTE_SPAWNS = new Set(['z2_husk_2', 'z4_husk_1', 'z5_husk_1', 'z7_husk_2', 'z8_husk_1']);

/** The previous stage 1 boss model, shown until the Echo Warden model is added. */
const GATEKEEPER: MonsterAssetSpec = {
  id: 'boss_gatekeeper',
  name: 'GATEKEEPER OF THE ROSE GATE',
  kind: 'boss',
  stageId: 1,
  file: 'boss_gatekeeper.glb',
  defaultScale: 1,
  expectedClips: BOSS_CLIPS,
  view: { height: 259, frame: 420, yaw: 42 },
};

const availableFiles = new Set(__ENEMY_MODEL_FILES__);

type EnemyRef = Pick<Enemy | EnemySpawn, 'id' | 'type' | 'bossVariant' | 'wave'>;

function getWaveMobSpec({ mobId, elite }: StageMobSpawnSpec): MonsterAssetSpec {
  const spec: MonsterAssetSpec = MONSTER_SPECS[mobId];
  if (!elite) return spec;
  return { ...spec, defaultScale: elite.scale, view: { ...spec.view, frame: spec.view.frame * elite.scale } };
}

function getMonsterSpec(enemy: EnemyRef): MonsterAssetSpec {
  if (enemy.type === 'boss') return MONSTER_SPECS[BOSS_MONSTER_BY_STAGE[(enemy.bossVariant ?? 3) as StageId]];
  if (enemy.wave) return getWaveMobSpec(enemy.wave);
  if (enemy.type === 'wraith') return MONSTER_SPECS.mob_bell_wisp;
  return LOCKER_BRUTE_SPAWNS.has(enemy.id) ? MONSTER_SPECS.mob_locker_brute : MONSTER_SPECS.mob_chalk_skitter;
}

/** The model to draw for an enemy, or undefined when it should stay a 2D sprite. */
export function getEnemyModelSpec(enemy: EnemyRef): MonsterAssetSpec | undefined {
  const spec = getMonsterSpec(enemy);
  if (availableFiles.has(spec.file)) return spec;
  if (enemy.id === 'boss_gatekeeper' && availableFiles.has(GATEKEEPER.file)) return GATEKEEPER;
  return undefined;
}

/** Models of the mobs that join a stage's boss fight. */
export function getWaveModelFiles(stage: StageId): string[] {
  return getStageWave(stage).map(({ mobId }) => MONSTER_SPECS[mobId].file).filter((file) => availableFiles.has(file));
}

export function getBossWeakness(stage: StageId): ArchetypeTag | undefined {
  const spec: MonsterAssetSpec = MONSTER_SPECS[BOSS_MONSTER_BY_STAGE[stage]];
  return spec.archetypeWeakness;
}

/** A boss takes its new name together with its new model, so name and looks always match. */
export function getBossDisplayName(spawn: EnemySpawn): string {
  const spec = getMonsterSpec(spawn);
  return availableFiles.has(spec.file) ? spec.name.toUpperCase() : (spawn.bossName ?? 'THE WARDEN OF SILENCE');
}

export type ArenaGimmickType = 'parcel_decoy_scan' | 'auditorium_slope_wave' | 'flagship_sovereign_storm';

/**
 * A resonance zone around the middle of a boss arena: an inner area plus an outer band.
 * Hits on the boss from inside it add more stagger, but it also pulses and hurts at a fixed interval.
 */
export interface StageArenaGimmick {
  gimmickType: ArenaGimmickType;
  zoneLabel: string;
  /** Distance in metres from the arena centre to the middle of the outer band. */
  zoneRadius: number;
  /** Half the width of the outer band, in metres. */
  bandHalfWidth: number;
  /** Multiplies the stagger the player adds while standing in the zone. */
  resonanceStaggerBonus: number;
  /** Multiplies it again while the player uses the scan archetype, anywhere in the arena. */
  scanRevealMultiplier: number;
  /** Multiplied by the stage's hazardCadenceScale. */
  hazardIntervalSec: number;
  /** HP the pulse costs before buffs. */
  hazardDamage: number;
}

/** Stages without an entry have no arena gimmick. The bonuses and intervals are starting values to tune. */
export const STAGE_ARENA_GIMMICKS: Partial<Record<StageId, StageArenaGimmick>> = {
  7: {
    gimmickType: 'parcel_decoy_scan',
    zoneLabel: 'Parcel & PR Room',
    zoneRadius: 6.0,
    bandHalfWidth: 1.35,
    resonanceStaggerBonus: 1.25,
    scanRevealMultiplier: 1.15,
    hazardIntervalSec: 8,
    hazardDamage: 14,
  },
  8: {
    gimmickType: 'auditorium_slope_wave',
    zoneLabel: 'Building 21 Auditorium',
    zoneRadius: 7.2,
    bandHalfWidth: 1.35,
    resonanceStaggerBonus: 1.3,
    scanRevealMultiplier: 1.15,
    hazardIntervalSec: 7.5,
    hazardDamage: 14,
  },
  9: {
    gimmickType: 'flagship_sovereign_storm',
    zoneLabel: 'Flagpole Crown',
    zoneRadius: 8.2,
    bandHalfWidth: 2.1,
    resonanceStaggerBonus: 1.35,
    scanRevealMultiplier: 1.15,
    hazardIntervalSec: 6.5,
    hazardDamage: 14,
  },
};
