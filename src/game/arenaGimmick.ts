import { STAGE_ARENA_GIMMICKS, type ArchetypeTag, type StageArenaGimmick, type StageId } from '../config/monsters.config';
import { STAGE_PACING_SPECS } from '../config/stagePacing.config';
import type { Enemy } from '../types';
import type { EchoBuffs } from './echoBuffs';

/** Bosses are about 2.5 m tall and drawn about 215 px tall. */
const PIXELS_PER_METER = 80;
const INNER_ZONE_RATIO = 0.45;
/** Long enough to walk out of the widest inner zone before the pulse lands. */
const WARNING_SECONDS = 1.1;
const PULSE_SECONDS = 0.45;
const DODGE_BANNER_SECONDS = 1.35;

/** The resonance zone of the current boss arena, measured along the ground from the arena's middle. */
export class ArenaGimmick {
  /** Null while there is no active boss or its stage has no gimmick. */
  public config: StageArenaGimmick | null = null;
  public centerX = 0;
  public playerInside = false;
  /** True only on the frame a warning begins. */
  public warningStarted = false;
  private hazardTimer = 0;
  private pulseTimer = 0;
  /** The latest dodged pulse, while its HUD banner shows. */
  public dodgeBanner: { stagger: number; timer: number } | null = null;

  constructor(private buffs: EchoBuffs) {}

  public reset(): void {
    this.config = null;
    this.playerInside = false;
    this.warningStarted = false;
    this.pulseTimer = 0;
    this.dodgeBanner = null;
  }

  /** @param stagger what the dodge added to the boss's bar, 0 if nothing */
  public showDodge(stagger: number): void {
    this.dodgeBanner = { stagger, timer: DODGE_BANNER_SECONDS };
  }

  /** Returns true on the frame the zone pulses. */
  public update(dt: number, boss: Enemy | undefined, playerX: number): boolean {
    const stage = (boss?.bossVariant ?? 3) as StageId;
    const config = boss && STAGE_ARENA_GIMMICKS[stage];
    if (!boss || !config) {
      this.reset();
      return false;
    }
    const interval = config.hazardIntervalSec * STAGE_PACING_SPECS[stage].hazardCadenceScale;
    if (this.config !== config) {
      this.config = config;
      this.hazardTimer = interval;
    }
    this.centerX = (boss.patrolMinX + boss.patrolMaxX) / 2;

    const distance = Math.abs(playerX - this.centerX);
    this.playerInside =
      distance <= this.innerRadius || Math.abs(distance - this.bandRadius) <= this.bandHalfWidth;

    if (this.dodgeBanner && (this.dodgeBanner.timer -= dt) <= 0) this.dodgeBanner = null;

    const wasWarning = this.hazardTimer <= WARNING_SECONDS;
    this.pulseTimer = Math.max(0, this.pulseTimer - dt);
    this.hazardTimer -= dt;
    this.warningStarted = !wasWarning && this.hazardTimer <= WARNING_SECONDS;
    if (this.hazardTimer > 0) return false;
    this.hazardTimer = interval;
    this.pulseTimer = PULSE_SECONDS;
    return true;
  }

  public get innerRadius(): number {
    return this.bandRadius * INNER_ZONE_RATIO;
  }

  public get bandRadius(): number {
    return (this.config?.zoneRadius ?? 0) * PIXELS_PER_METER;
  }

  public get bandHalfWidth(): number {
    return (this.config?.bandHalfWidth ?? 0) * PIXELS_PER_METER;
  }

  public get hazardDamage(): number {
    if (!this.config) return 0;
    return Math.max(1, Math.round(this.config.hazardDamage * (1 - this.buffs.modifiers.hazardDamageReduction)));
  }

  /** 0 before the warning, rising to 1 when the zone pulses. */
  public get warningProgress(): number {
    return this.config ? Math.max(0, 1 - this.hazardTimer / WARNING_SECONDS) : 0;
  }

  /** 1 at the moment of the pulse, falling to 0. */
  public get pulseStrength(): number {
    return this.pulseTimer / PULSE_SECONDS;
  }

  /** Multiplies the stagger the player adds right now. */
  public getStaggerBonus(archetype: ArchetypeTag): number {
    if (!this.config) return 1;
    const { zoneStagger, scanStagger } = this.buffs.modifiers;
    const zoneBonus = this.playerInside ? this.config.resonanceStaggerBonus + zoneStagger : 1;
    const scanBonus = archetype === 'scan' ? this.config.scanRevealMultiplier + scanStagger : 1;
    return Number((zoneBonus * scanBonus).toFixed(2));
  }
}
