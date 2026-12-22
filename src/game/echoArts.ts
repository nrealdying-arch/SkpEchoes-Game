import type { ArchetypeTag } from '../config/monsters.config';

export interface EchoArtSpec {
  archetype: ArchetypeTag;
  id: string;
  name: string;
  shortLabel: string;
  cooldownSec: number;
  /** On the design's scale, where one normal attack deals ATTACK_BASE_DAMAGE. */
  baseDamage: number;
  baseStagger: number;
  /** Design units; the skill hits everything this close to the player. */
  radius: number;
}

export interface EchoArtSlotSnapshot {
  archetype: ArchetypeTag;
  name: string;
  shortLabel: string;
  remainingSec: number;
  cooldownSec: number;
  /** 0 just after use, 1 when ready. */
  readyRatio: number;
  isReady: boolean;
}

export interface EchoArtsSnapshot {
  activeArchetype: ArchetypeTag;
  slots: Record<ArchetypeTag, EchoArtSlotSnapshot>;
  /** True while full resonance speeds the cooldowns up. */
  boosted: boolean;
  /** How much resonance shortens them now, which is less when buffs already shorten them a lot. */
  boostPercent: number;
}

export const ECHO_ART_SPECS: Record<ArchetypeTag, EchoArtSpec> = {
  scan: {
    archetype: 'scan',
    id: 'art_echo_ping',
    name: 'Echo Ping',
    shortLabel: 'PING',
    cooldownSec: 7.0,
    baseDamage: 24,
    baseStagger: 12,
    radius: 8.5,
  },
  mobility: {
    archetype: 'mobility',
    id: 'art_phase_slip',
    name: 'Phase Slip',
    shortLabel: 'SLIP',
    cooldownSec: 6.0,
    baseDamage: 28,
    baseStagger: 14,
    radius: 4.2,
  },
  heavy: {
    archetype: 'heavy',
    id: 'art_seismic_slam',
    name: 'Seismic Slam',
    shortLabel: 'SLAM',
    cooldownSec: 8.5,
    baseDamage: 72,
    baseStagger: 30,
    radius: 5.4,
  },
};

/** In the order that builds the combo chain. */
export const ECHO_ART_ORDER: readonly ArchetypeTag[] = ['scan', 'mobility', 'heavy'];

export const PIXELS_PER_UNIT = 60;
const ATTACK_BASE_DAMAGE = 45;
const MIN_COOLDOWN_SECONDS = 1.5;
const MIN_COOLDOWN_SCALE = 0.45;

/** The skill's damage for a hero whose normal attack deals attackDamage. */
export function getEchoArtDamage(spec: EchoArtSpec, attackDamage: number): number {
  return (attackDamage * spec.baseDamage) / ATTACK_BASE_DAMAGE;
}

/** The three active skills, one per archetype, each with its own cooldown. */
export class EchoArtsController {
  private remaining: Record<ArchetypeTag, number> = { scan: 0, mobility: 0, heavy: 0 };
  /** The full length of each running cooldown; buffs can shorten it. */
  private duration: Record<ArchetypeTag, number> = { scan: 1, mobility: 1, heavy: 1 };
  private boosted = false;
  private boostPercent = 0;

  public reset(): void {
    this.remaining = { scan: 0, mobility: 0, heavy: 0 };
    this.boosted = false;
  }

  /**
   * cooldownScale shortens running cooldowns; together with buffs they never drop below MIN_COOLDOWN_SCALE.
   * @param buffScale what buffs leave of a new cooldown, to tell how much the boost is worth
   */
  public update(dt: number, cooldownScale: number, buffScale: number): void {
    this.boosted = cooldownScale < 1;
    const effective = Math.min(1, Math.max(cooldownScale, MIN_COOLDOWN_SCALE / buffScale));
    this.boostPercent = Math.round((1 - effective) * 100);
    for (const tag of ECHO_ART_ORDER) {
      const fastest = this.duration[tag] / (ECHO_ART_SPECS[tag].cooldownSec * MIN_COOLDOWN_SCALE);
      const rate = Math.min(1 / cooldownScale, Math.max(1, fastest));
      this.remaining[tag] = Math.max(0, this.remaining[tag] - dt * rate);
    }
  }

  public canActivate(archetype: ArchetypeTag): boolean {
    return this.remaining[archetype] <= 0;
  }

  /** Starts the skill's cooldown and returns the skill, or null while it is still cooling down. */
  public tryActivate(archetype: ArchetypeTag, cooldownScale = 1): EchoArtSpec | null {
    if (!this.canActivate(archetype)) return null;
    const spec = ECHO_ART_SPECS[archetype];
    const seconds = Math.max(MIN_COOLDOWN_SECONDS, spec.cooldownSec * Math.max(MIN_COOLDOWN_SCALE, cooldownScale));
    this.remaining[archetype] = this.duration[archetype] = seconds;
    return spec;
  }

  public getSnapshot(activeArchetype: ArchetypeTag): EchoArtsSnapshot {
    const slot = (tag: ArchetypeTag): EchoArtSlotSnapshot => ({
      archetype: tag,
      name: ECHO_ART_SPECS[tag].name,
      shortLabel: ECHO_ART_SPECS[tag].shortLabel,
      remainingSec: this.remaining[tag],
      cooldownSec: this.duration[tag],
      readyRatio: 1 - this.remaining[tag] / this.duration[tag],
      isReady: this.canActivate(tag),
    });
    return {
      activeArchetype,
      slots: { scan: slot('scan'), mobility: slot('mobility'), heavy: slot('heavy') },
      boosted: this.boosted,
      boostPercent: this.boostPercent,
    };
  }
}
