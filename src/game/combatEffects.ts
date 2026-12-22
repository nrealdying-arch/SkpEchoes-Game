import { FULL_EFFECTS } from '../config/effects.config';
import type { ArchetypeTag } from '../config/monsters.config';
import type { StaggeredDamage } from './bossStateMachine';

/** Pixels per unit in the effect sizes below. */
const UNIT = 60;
const MAX_BURSTS = 10;
const BEAM_SECONDS = 0.35;
const FLASH_SECONDS = 0.24;
const RISE_SPEED = { stagger: 1.15 * UNIT, crit: 1.45 * UNIT };
export const BEAM_RADIUS = 0.18 * UNIT;

export type ImpactBurstKind = 'hit' | 'evade' | 'perfect';

/** A number that rises from where it happened and fades out. */
export interface CombatPopup {
  kind: 'stagger' | 'crit';
  text: string;
  detail: string;
  isWeaknessMatch: boolean;
  x: number;
  y: number;
  age: number;
  seconds: number;
}

interface Beam {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  age: number;
}

interface ImpactBurst {
  x: number;
  y: number;
  kind: ImpactBurstKind;
  age: number;
}

const BURST_STYLE = {
  hit: { seconds: 0.34, ring: '#f43f5e', spark: '#fbbf24', growth: 2.4 },
  evade: { seconds: 0.28, ring: '#38bdf8', spark: '#34d399', growth: 2.4 },
  perfect: { seconds: 0.44, ring: '#facc15', spark: '#c084fc', growth: 3.3 },
};

const SPARK_ANGLES = [0, 1, 2, 3, 4, 5].map((i) => (i / 6) * Math.PI * 2 + 0.3);

/** Short-lived visuals for boss beams and for shots that hit or were dodged. */
export class CombatEffects {
  private beams: Beam[] = [];
  private bursts: ImpactBurst[] = [];
  private flashAge = FLASH_SECONDS;
  public popups: CombatPopup[] = [];
  public maxPopups = FULL_EFFECTS.maxPopups;

  /** Strength of the perfect-dodge screen flash, 1 to 0. */
  public get flash(): number {
    return Math.max(0, 1 - this.flashAge / FLASH_SECONDS);
  }

  public spawnBeam(fromX: number, fromY: number, toX: number, toY: number): void {
    this.beams.push({ fromX, fromY, toX, toY, age: 0 });
  }

  public spawnBurst(x: number, y: number, kind: ImpactBurstKind): void {
    if (this.bursts.length >= MAX_BURSTS) this.bursts.shift();
    this.bursts.push({ x, y, kind, age: 0 });
  }

  public perfectDodge(x: number, y: number, stagger: number): void {
    this.spawnBurst(x, y, 'perfect');
    this.flashAge = 0;
    this.popups.push({ kind: 'stagger', text: `+${stagger} STAGGER`, detail: '', isWeaknessMatch: false, x, y: y - 24, age: 0, seconds: 0.95 });
  }

  public crit(x: number, y: number, damage: number, archetype: ArchetypeTag, bonus: StaggeredDamage): void {
    const text = `CRIT HIT ${Number(damage.toFixed(1))}`;
    const { multiplier, isWeaknessMatch } = bonus;
    const detail = `${archetype.toUpperCase()} • ${multiplier.toFixed(2)}x${isWeaknessMatch ? ' • WEAKNESS' : ''}`;
    this.popups.push({ kind: 'crit', text, detail, isWeaknessMatch, x, y: y - 28, age: 0, seconds: 0.9 });
  }

  public update(dt: number): void {
    this.flashAge += dt;
    for (const popup of this.popups) {
      popup.age += dt;
      popup.y -= RISE_SPEED[popup.kind] * dt;
    }
    this.popups = this.popups.filter((p) => p.age < p.seconds).slice(-this.maxPopups);
    for (const beam of this.beams) beam.age += dt;
    for (const burst of this.bursts) burst.age += dt;
    this.beams = this.beams.filter((b) => b.age < BEAM_SECONDS);
    this.bursts = this.bursts.filter((b) => b.age < BURST_STYLE[b.kind].seconds);
  }

  public clear(): void {
    this.beams = [];
    this.bursts = [];
    this.popups = [];
    this.flashAge = FLASH_SECONDS;
  }

  public draw(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const beam of this.beams) this.drawBeam(ctx, beam);
    for (const burst of this.bursts) this.drawBurst(ctx, burst);
    ctx.restore();
  }

  private drawBeam(ctx: CanvasRenderingContext2D, beam: Beam): void {
    const t = beam.age / BEAM_SECONDS;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(beam.fromX, beam.fromY);
    ctx.lineTo(beam.toX, beam.toY);

    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.45 * (1 - t);
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = BEAM_RADIUS * 2 * (1 + t * 1.4);
    ctx.stroke();

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.95 * (1 - t);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 0.12 * UNIT;
    ctx.stroke();
  }

  private drawBurst(ctx: CanvasRenderingContext2D, burst: ImpactBurst): void {
    const style = BURST_STYLE[burst.kind];
    const t = burst.age / style.seconds;
    const fade = 1 - t;
    ctx.globalAlpha = 0.95 * fade;

    const ringScale = (0.5 + t * style.growth) * UNIT;
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = style.ring;
    ctx.lineWidth = 0.16 * ringScale;
    ctx.beginPath();
    ctx.arc(burst.x, burst.y, 0.26 * ringScale, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = style.spark;
    ctx.lineWidth = Math.max(1, 0.08 * UNIT * fade);
    const inner = (0.35 + t * 1.9) * UNIT;
    const outer = inner + 0.24 * UNIT * fade;
    ctx.beginPath();
    for (const angle of SPARK_ANGLES) {
      ctx.moveTo(burst.x + Math.cos(angle) * inner, burst.y + Math.sin(angle) * inner);
      ctx.lineTo(burst.x + Math.cos(angle) * outer, burst.y + Math.sin(angle) * outer);
    }
    ctx.stroke();
  }
}
