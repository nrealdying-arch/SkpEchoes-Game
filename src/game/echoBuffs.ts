import type { StageId } from '../config/monsters.config';
import { readPreference, savePreference } from '../preferences';

const UNLOCKED_STORAGE_KEY = 'skp_echoes_unlocked_boss_buffs_v1';
const EQUIPPED_STORAGE_KEY = 'skp_echoes_equipped_boss_buffs_v1';

export interface BuffModifiers {
  /** 0.15 shortens the archetype switch cooldown by 15%. */
  switchCooldownReduction: number;
  /** Extra seconds to follow a scan hit with a mobility hit. */
  scanStepSeconds: number;
  /** 0.2 cuts arena pulse damage by 20%. */
  hazardDamageReduction: number;
  /** Added to the combo finisher's damage multiplier. */
  finisherDamage: number;
  /** Added to an arena's scan stagger multiplier. */
  scanStagger: number;
  /** Added to an arena's resonance zone stagger multiplier. */
  zoneStagger: number;
  /** Extra stagger for a perfect dodge of an arena pulse. */
  dodgeStagger: number;
  /** 0.22 shortens the active skills' cooldowns by 22%. */
  skillCooldownReduction: number;
  /** 0.35 raises all stagger the player adds by 35%. */
  staggerGain: number;
  /** Added to the hero's move speed multiplier. */
  moveSpeed: number;
  /** -0.12 lowers maximum HP by 12%. */
  maxHp: number;
}

const NO_MODIFIERS: BuffModifiers = {
  switchCooldownReduction: 0,
  scanStepSeconds: 0,
  hazardDamageReduction: 0,
  finisherDamage: 0,
  scanStagger: 0,
  zoneStagger: 0,
  dodgeStagger: 0,
  skillCooldownReduction: 0,
  staggerGain: 0,
  moveSpeed: 0,
  maxHp: 0,
};
/** The most that boss buffs and boons can reach together. */
const MODIFIER_LIMITS: Partial<BuffModifiers> = {
  switchCooldownReduction: 0.55,
  skillCooldownReduction: 0.55,
  hazardDamageReduction: 0.65,
  finisherDamage: 0.5,
  staggerGain: 0.5,
  moveSpeed: 0.45,
};
const LOWEST_MAX_HP = -0.35;
/** Boss buffs that speed up switching speed up the active skills by this share. */
const SWITCH_TO_SKILL_COOLDOWN = 0.5;
const MODIFIER_KEYS = Object.keys(NO_MODIFIERS) as (keyof BuffModifiers)[];

/** Adds modifiers together and applies the limits. */
function combineModifiers(sources: readonly Partial<BuffModifiers>[]): BuffModifiers {
  const total = { ...NO_MODIFIERS };
  for (const key of MODIFIER_KEYS) {
    const sum = sources.reduce((acc, source) => acc + (source[key] ?? 0), 0);
    total[key] = Math.min(MODIFIER_LIMITS[key] ?? Infinity, sum);
  }
  total.maxHp = Math.max(LOWEST_MAX_HP, total.maxHp);
  return total;
}

function subtractModifiers(from: BuffModifiers, amount: BuffModifiers): BuffModifiers {
  const result = { ...from };
  for (const key of MODIFIER_KEYS) result[key] -= amount[key];
  return result;
}

interface EchoBuffSpec {
  name: string;
  modifiers: Partial<BuffModifiers>;
}

/** The permanent buff each stage's boss leaves behind. */
const ECHO_BUFFS: Record<StageId, EchoBuffSpec> = {
  1: { name: 'Dome Cadence', modifiers: { switchCooldownReduction: 0.15 } },
  2: { name: 'Tray Ricochet', modifiers: { dodgeStagger: 4 } },
  3: { name: 'Overclock Ping', modifiers: { scanStepSeconds: 1.2 } },
  4: { name: 'Rail Slip', modifiers: { switchCooldownReduction: 0.1, dodgeStagger: 2 } },
  5: { name: 'Hardcover Guard', modifiers: { hazardDamageReduction: 0.2 } },
  6: { name: 'Dean Baton', modifiers: { finisherDamage: 0.08 } },
  7: { name: 'Barcode Lock', modifiers: { scanStagger: 0.12, scanStepSeconds: 0.5 } },
  8: { name: 'Acoustic Slope', modifiers: { zoneStagger: 0.15, hazardDamageReduction: 0.1 } },
  9: {
    name: 'Sovereign Crown',
    modifiers: {
      finisherDamage: 0.12,
      dodgeStagger: 6,
      switchCooldownReduction: 0.08,
      scanStepSeconds: 0.6,
      hazardDamageReduction: 0.1,
      scanStagger: 0.06,
      zoneStagger: 0.1,
    },
  },
};
const STAGE_IDS = Object.keys(ECHO_BUFFS).map(Number) as StageId[];

export interface EchoBuffEntry {
  stage: StageId;
  name: string;
  effects: string;
  equipped: boolean;
}

/** Lists every effect, so the text always matches what the buffs do. */
function describeModifiers(modifiers: Partial<BuffModifiers>): string {
  const m = { ...NO_MODIFIERS, ...modifiers };
  const percent = (value: number) => `${Math.round(value * 100)}%`;
  const parts = [
    m.finisherDamage && `Finisher +${percent(m.finisherDamage)}`,
    m.switchCooldownReduction && `Switch CD −${percent(m.switchCooldownReduction)}`,
    m.scanStepSeconds && `Scan step +${m.scanStepSeconds.toFixed(1)}s`,
    m.hazardDamageReduction && `Hazard dmg −${percent(m.hazardDamageReduction)}`,
    m.scanStagger && `Scan STG +${percent(m.scanStagger)}`,
    m.zoneStagger && `Zone STG +${percent(m.zoneStagger)}`,
    m.dodgeStagger && `Dodge STG +${m.dodgeStagger}`,
  ];
  return parts.filter(Boolean).join(' • ');
}

function loadStages(key: string): StageId[] | null {
  const saved = readPreference(key);
  return Array.isArray(saved) ? STAGE_IDS.filter((id) => saved.includes(id)) : null;
}

/** Buffs unlocked by beating bosses. They outlast a run, and each can be switched off. */
export class EchoBuffs {
  private unlocked = new Set(loadStages(UNLOCKED_STORAGE_KEY));
  private equipped = new Set(loadStages(EQUIPPED_STORAGE_KEY) ?? this.unlocked);
  private bossTotal: BuffModifiers = NO_MODIFIERS;
  private boons: readonly Partial<BuffModifiers>[] = [];
  /** Unlocked buffs in stage order. */
  public entries: readonly EchoBuffEntry[] = [];
  /** The equipped buffs and the run's boons added together. */
  public modifiers: Readonly<BuffModifiers> = NO_MODIFIERS;
  /** The equipped buffs alone. */
  public totalEffects = '';

  constructor() {
    this.refresh();
  }

  /** Returns the buff if it is new. Beating a boss again keeps the player's on or off choice. */
  public unlock(stage: StageId): EchoBuffEntry | null {
    if (this.unlocked.has(stage)) return null;
    this.unlocked.add(stage);
    this.equipped.add(stage);
    this.save();
    return this.entries.find((entry) => entry.stage === stage) ?? null;
  }

  public toggle(stage: StageId): boolean {
    if (!this.unlocked.has(stage)) return false;
    const equip = !this.equipped.has(stage);
    if (equip) this.equipped.add(stage);
    else this.equipped.delete(stage);
    this.save();
    return equip;
  }

  public get allEquipped(): boolean {
    return this.entries.length > 0 && this.entries.every((entry) => entry.equipped);
  }

  public toggleAll(): boolean {
    const equip = !this.allEquipped;
    this.equipped = new Set(equip ? this.unlocked : []);
    this.save();
    return equip;
  }

  /** Replaces the boons that add to the buffs. They are not saved and can't be switched off. */
  public setBoons(boons: readonly Partial<BuffModifiers>[]): void {
    this.boons = boons;
    this.refresh();
  }

  /** What more modifiers would add on top of the current ones, within the limits. */
  public getGain(extra: Partial<BuffModifiers>): BuffModifiers {
    return subtractModifiers(combineModifiers([this.bossTotal, ...this.boons, extra]), this.modifiers);
  }

  /** What the boons add on top of the equipped buffs, within the limits. */
  public get boonTotal(): BuffModifiers {
    return subtractModifiers(this.modifiers, this.bossTotal);
  }

  private save(): void {
    savePreference(UNLOCKED_STORAGE_KEY, [...this.unlocked]);
    savePreference(EQUIPPED_STORAGE_KEY, [...this.equipped]);
    this.refresh();
  }

  private refresh(): void {
    this.entries = STAGE_IDS.filter((stage) => this.unlocked.has(stage)).map((stage) => ({
      stage,
      name: ECHO_BUFFS[stage].name,
      effects: describeModifiers(ECHO_BUFFS[stage].modifiers),
      equipped: this.equipped.has(stage),
    }));

    this.bossTotal = combineModifiers(
      this.entries.filter((entry) => entry.equipped).map((entry) => ECHO_BUFFS[entry.stage].modifiers)
    );
    this.totalEffects = describeModifiers(this.bossTotal);
    this.bossTotal.skillCooldownReduction = this.bossTotal.switchCooldownReduction * SWITCH_TO_SKILL_COOLDOWN;
    this.modifiers = combineModifiers([this.bossTotal, ...this.boons]);
  }
}
