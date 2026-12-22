import type { ArchetypeTag } from '../config/monsters.config';
import type { EchoBuffs } from './echoBuffs';

const SWITCH_COOLDOWN = 0.65;
const MIN_SWITCH_COOLDOWN = 0.15;
const PRESS_SECONDS = 0.24;
const DENY_SECONDS = 0.22;

export interface ArchetypeSwitchResult {
  switched: boolean;
  reason: 'ok' | 'same' | 'cooldown';
}

/** The archetype the player fights bosses with, and the button feedback for switching it. */
export class ArchetypeStance {
  public active: ArchetypeTag = 'mobility';
  private cooldown = 0;
  private cooldownLength = SWITCH_COOLDOWN;
  private lastPicked: ArchetypeTag = 'mobility';
  private pressTimer = 0;
  private denyTimer = 0;

  constructor(private buffs: EchoBuffs) {}

  public reset(archetype: ArchetypeTag): void {
    this.active = archetype;
    this.cooldown = this.pressTimer = this.denyTimer = 0;
  }

  public select(archetype: ArchetypeTag): ArchetypeSwitchResult {
    if (archetype === this.active) return { switched: false, reason: 'same' };
    this.lastPicked = archetype;
    if (this.cooldown > 0) {
      this.pressTimer = 0;
      this.denyTimer = DENY_SECONDS;
      return { switched: false, reason: 'cooldown' };
    }
    this.active = archetype;
    const reduction = this.buffs.modifiers.switchCooldownReduction;
    this.cooldown = this.cooldownLength = Math.max(MIN_SWITCH_COOLDOWN, SWITCH_COOLDOWN * (1 - reduction));
    this.denyTimer = 0;
    this.pressTimer = PRESS_SECONDS;
    return { switched: true, reason: 'ok' };
  }

  /** Using another archetype's skill switches to it at once, whatever the switch cooldown. */
  public switchForSkill(archetype: ArchetypeTag): boolean {
    this.cooldown = 0;
    return this.select(archetype).switched;
  }

  public update(dt: number): void {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.pressTimer = Math.max(0, this.pressTimer - dt);
    this.denyTimer = Math.max(0, this.denyTimer - dt);
  }

  public get cooldownSeconds(): number {
    return this.cooldown;
  }

  public get cooldownRatio(): number {
    return this.cooldown / this.cooldownLength;
  }

  /** 1 right after a switch to this archetype, falling to 0. */
  public pressStrength(archetype: ArchetypeTag): number {
    return archetype === this.lastPicked ? this.pressTimer / PRESS_SECONDS : 0;
  }

  /** 1 right after a refused switch to this archetype, falling to 0. */
  public denyStrength(archetype: ArchetypeTag): number {
    return archetype === this.lastPicked ? this.denyTimer / DENY_SECONDS : 0;
  }
}
