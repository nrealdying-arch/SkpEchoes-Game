export const RESONANCE_MAX = 100;
const GAIN_HAZARD_DODGE = 25;
const GAIN_PERFECT_HAZARD_DODGE = 35;
const GAIN_FINISHER = 35;
const ACTIVE_SECONDS = 8;
/** Skill cooldowns take this share of their usual time while resonance is active. */
const ACTIVE_COOLDOWN_SCALE = 0.6;

/** Fills from dodged arena pulses and combo finishers. A full gauge speeds up skill cooldowns for a while. */
export class ResonanceGauge {
  private charge = 0;
  private activeTimer = 0;

  public reset(): void {
    this.charge = this.activeTimer = 0;
  }

  public update(dt: number): void {
    this.activeTimer = Math.max(0, this.activeTimer - dt);
  }

  public addHazardDodge(perfect: boolean): boolean {
    return this.add(perfect ? GAIN_PERFECT_HAZARD_DODGE : GAIN_HAZARD_DODGE);
  }

  public addFinisher(): boolean {
    return this.add(GAIN_FINISHER);
  }

  public get isActive(): boolean {
    return this.activeTimer > 0;
  }

  public get cooldownScale(): number {
    return this.isActive ? ACTIVE_COOLDOWN_SCALE : 1;
  }

  /** The charge so far, or the time left while active; 0 to 1. */
  public get fillRatio(): number {
    return this.isActive ? this.activeTimer / ACTIVE_SECONDS : this.charge / RESONANCE_MAX;
  }

  /** Returns true when this fills the gauge. It does not charge while active. */
  private add(amount: number): boolean {
    if (this.isActive) return false;
    this.charge += amount;
    if (this.charge < RESONANCE_MAX) return false;
    this.charge = 0;
    this.activeTimer = ACTIVE_SECONDS;
    return true;
  }
}
