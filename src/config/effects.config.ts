/** Limits on short-lived visuals, so a crowded fight stays smooth and readable. */
export interface EffectsBudget {
  /** The oldest particles go first when there are more. */
  maxParticles: number;
  /** Share of the usual spark count per burst. */
  sparkRatio: number;
  /** The oldest damage and stagger numbers go first when there are more. */
  maxPopups: number;
  /** The oldest skill, parry and finisher rings go first when there are more. */
  maxRipples: number;
}

export const FULL_EFFECTS: EffectsBudget = { maxParticles: 400, sparkRatio: 1, maxPopups: 12, maxRipples: 10 };
export const REDUCED_EFFECTS: EffectsBudget = { maxParticles: 60, sparkRatio: 0.35, maxPopups: 3, maxRipples: 4 };

export const REDUCED_EFFECTS_STORAGE_KEY = 'skp_echoes_reduced_effects';

/** Phones, tablets and low-memory computers start with reduced effects until the player chooses. */
export function prefersReducedEffects(): boolean {
  const memoryGb = (navigator as { deviceMemory?: number }).deviceMemory;
  return matchMedia('(pointer: coarse)').matches || (memoryGb !== undefined && memoryGb <= 4);
}
