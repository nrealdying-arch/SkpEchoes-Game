import type { ArchetypeTag, StageId } from './monsters.config';

export interface StagePacingSpec {
  /** Mobs to defeat before the boss gate opens. Those met on the way count too. */
  gateRequiredDefeats: number;
  /** Multiplies the time between arena pulses, so a smaller number means more of them. */
  hazardCadenceScale: number;
  /** The archetype that counters the gate's mobs. */
  gateHintArchetype: ArchetypeTag;
  /** Share of the hero's max HP restored when the gate opens. */
  checkpointHealRatio: number;
}

export const STAGE_PACING_SPECS: Record<StageId, StagePacingSpec> = {
  1: { gateRequiredDefeats: 2, hazardCadenceScale: 1.15, gateHintArchetype: 'mobility', checkpointHealRatio: 0.25 },
  2: { gateRequiredDefeats: 3, hazardCadenceScale: 1.1, gateHintArchetype: 'scan', checkpointHealRatio: 0.22 },
  3: { gateRequiredDefeats: 3, hazardCadenceScale: 1.05, gateHintArchetype: 'scan', checkpointHealRatio: 0.22 },
  4: { gateRequiredDefeats: 3, hazardCadenceScale: 1.05, gateHintArchetype: 'mobility', checkpointHealRatio: 0.2 },
  5: { gateRequiredDefeats: 4, hazardCadenceScale: 1.0, gateHintArchetype: 'heavy', checkpointHealRatio: 0.2 },
  6: { gateRequiredDefeats: 4, hazardCadenceScale: 0.98, gateHintArchetype: 'heavy', checkpointHealRatio: 0.18 },
  7: { gateRequiredDefeats: 4, hazardCadenceScale: 0.95, gateHintArchetype: 'scan', checkpointHealRatio: 0.18 },
  8: { gateRequiredDefeats: 5, hazardCadenceScale: 0.92, gateHintArchetype: 'mobility', checkpointHealRatio: 0.16 },
  9: { gateRequiredDefeats: 5, hazardCadenceScale: 0.88, gateHintArchetype: 'heavy', checkpointHealRatio: 0.15 },
};
