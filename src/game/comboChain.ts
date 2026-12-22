import type { ArchetypeTag } from '../config/monsters.config';
import type { EchoBuffs } from './echoBuffs';

export type ComboChainStep = 'idle' | 'exposed' | 'primed';

export interface ComboHit {
  damageMultiplier: number;
  /** Added only while the boss is not staggered. */
  bonusStagger: number;
  isFinisher: boolean;
}

const EXPOSED_SECONDS = 5.5;
const PRIMED_SECONDS = 4.5;
const FINISHER_BANNER_SECONDS = 1.25;
const FINISHER_MULTIPLIER = 1.32;
const STAGGERED_FINISHER_MULTIPLIER = 1.45;

/** Hitting a boss with scan, then mobility, then heavy makes the heavy hit a finisher. */
export class ComboChain {
  public step: ComboChainStep = 'idle';
  public remainingSeconds = 0;
  public finisherCount = 0;
  public finisherBonusPercent = 0;
  private durationSeconds = 0;
  private bannerTimer = 0;

  constructor(private buffs: EchoBuffs) {}

  public reset(): void {
    this.setStep('idle', 0);
    this.finisherCount = 0;
    this.bannerTimer = 0;
  }

  public update(dt: number): void {
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    this.remainingSeconds = Math.max(0, this.remainingSeconds - dt);
    if (this.remainingSeconds === 0) this.step = 'idle';
  }

  public registerHit(archetype: ArchetypeTag, isStaggered: boolean): ComboHit {
    // A scan shot that lands late must not undo a chain that is already primed
    if (archetype === 'scan' && this.step !== 'primed') {
      this.setStep('exposed', EXPOSED_SECONDS + this.buffs.modifiers.scanStepSeconds);
      return { damageMultiplier: 1.05, bonusStagger: 4, isFinisher: false };
    }
    if (archetype === 'mobility' && this.step === 'exposed') {
      this.setStep('primed', PRIMED_SECONDS);
      return { damageMultiplier: 1.15, bonusStagger: 8, isFinisher: false };
    }
    if (archetype === 'heavy' && this.step === 'primed') {
      const base = isStaggered ? STAGGERED_FINISHER_MULTIPLIER : FINISHER_MULTIPLIER;
      const damageMultiplier = base + this.buffs.modifiers.finisherDamage;
      this.setStep('idle', 0);
      this.finisherCount++;
      this.finisherBonusPercent = Math.round((damageMultiplier - 1) * 100);
      this.bannerTimer = FINISHER_BANNER_SECONDS;
      return { damageMultiplier, bonusStagger: 18, isFinisher: true };
    }
    return { damageMultiplier: 1, bonusStagger: 0, isFinisher: false };
  }

  /** 1 when the current step begins, falling to 0 when it runs out. */
  public get remainingRatio(): number {
    return this.durationSeconds > 0 ? this.remainingSeconds / this.durationSeconds : 0;
  }

  public get showFinisher(): boolean {
    return this.bannerTimer > 0;
  }

  private setStep(step: ComboChainStep, seconds: number): void {
    this.step = step;
    this.remainingSeconds = this.durationSeconds = seconds;
  }
}
