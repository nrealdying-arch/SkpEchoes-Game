import { FULL_EFFECTS } from '../config/effects.config';
import type { ArchetypeTag } from '../config/monsters.config';
import { PIXELS_PER_UNIT } from './echoArts';
import type { EliteMobKind } from './eliteMobs';

/** Thin enough to see the fight through several rings at once. */
const RING_WIDTH_RATIO = 0.12;
const MAX_RING_WIDTH = 20;

/** In design units. Only heavy hits finish a combo. */
const FINISHER_RADIUS = 7.6;

const ART_RIPPLE: Record<ArchetypeTag, { color: string; seconds: number; startRadius: number; opacity: number }> = {
  scan: { color: '#34d399', seconds: 0.65, startRadius: 0.45, opacity: 0.78 },
  mobility: { color: '#38bdf8', seconds: 0.36, startRadius: 0.45, opacity: 0.92 },
  heavy: { color: '#f97316', seconds: 0.42, startRadius: 0.8, opacity: 0.92 },
};

const ELITE_DEFEAT_RIPPLE: Record<
  EliteMobKind,
  { primary: string; secondary: string; outerRadius: number; innerRadius: number; seconds: number }
> = {
  jammer_wisp: { primary: '#34d399', secondary: '#a7f3d0', outerRadius: 5.4, innerRadius: 3.1, seconds: 0.46 },
  relay_conduit: { primary: '#38bdf8', secondary: '#bae6fd', outerRadius: 6.2, innerRadius: 3.6, seconds: 0.42 },
  aegis_carrier: { primary: '#f97316', secondary: '#facc15', outerRadius: 6.8, innerRadius: 4.0, seconds: 0.5 },
};

interface Point {
  x: number;
  y: number;
}

interface Ripple {
  x: number;
  y: number;
  color: string;
  delay: number;
  age: number;
  seconds: number;
  startRadius: number;
  endRadius: number;
  opacity: number;
}

/** Expanding rings for the active skills, combo finishers, parries and defeated elites. */
export class EchoRipples {
  private ripples: Ripple[] = [];
  public maxRipples = FULL_EFFECTS.maxRipples;

  /** radius is in pixels; the outer edge ends where the skill stops hitting. */
  public spawnArt(archetype: ArchetypeTag, x: number, y: number, radius: number): void {
    const { startRadius, ...style } = ART_RIPPLE[archetype];
    this.add({ ...style, x, y, delay: 0, startRadius: startRadius * PIXELS_PER_UNIT, endRadius: radius });
  }

  /** One ring at the player, echoed by a second one at the boss's core. */
  public spawnFinisher(player: Point, core: Point, strength: number): void {
    const radius = FINISHER_RADIUS * strength * PIXELS_PER_UNIT;
    this.add({
      ...player,
      color: '#facc15',
      delay: 0,
      seconds: 0.44,
      startRadius: 0.7 * PIXELS_PER_UNIT,
      endRadius: radius,
      opacity: 0.95,
    });
    this.add({
      ...core,
      color: '#fef08a',
      delay: 0.09,
      seconds: 0.38,
      startRadius: 0.4 * PIXELS_PER_UNIT,
      endRadius: radius * 0.65,
      opacity: 0.88,
    });
  }

  /** Two rings at the boss's core after a parry or a deflected shot. */
  public spawnParry(core: Point): void {
    this.add({
      ...core,
      color: '#67e8f9',
      delay: 0,
      seconds: 0.4,
      startRadius: 0.5 * PIXELS_PER_UNIT,
      endRadius: 4.6 * PIXELS_PER_UNIT,
      opacity: 0.9,
    });
    this.add({
      ...core,
      color: '#ecfeff',
      delay: 0.09,
      seconds: 0.34,
      startRadius: 0.35 * PIXELS_PER_UNIT,
      endRadius: 2.8 * PIXELS_PER_UNIT,
      opacity: 0.8,
    });
  }

  public spawnEliteDefeat(kind: EliteMobKind, at: Point): void {
    const { primary, secondary, outerRadius, innerRadius, seconds } = ELITE_DEFEAT_RIPPLE[kind];
    this.add({
      ...at,
      color: primary,
      delay: 0,
      seconds,
      startRadius: 0.55 * PIXELS_PER_UNIT,
      endRadius: outerRadius * PIXELS_PER_UNIT,
      opacity: 0.9,
    });
    this.add({
      ...at,
      color: secondary,
      delay: 0.06,
      seconds: seconds * 0.78,
      startRadius: 0.35 * PIXELS_PER_UNIT,
      endRadius: innerRadius * PIXELS_PER_UNIT,
      opacity: 0.78,
    });
  }

  public update(dt: number): void {
    for (const ripple of this.ripples) {
      const waited = Math.min(ripple.delay, dt);
      ripple.delay -= waited;
      ripple.age += dt - waited;
    }
    this.ripples = this.ripples.filter((r) => r.age < r.seconds);
  }

  public clear(): void {
    this.ripples = [];
  }

  public draw(ctx: CanvasRenderingContext2D): void {
    if (this.ripples.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const r of this.ripples) {
      if (r.delay > 0) continue;
      const t = r.age / r.seconds;
      const outer = r.startRadius + (r.endRadius - r.startRadius) * (1 - Math.pow(1 - t, 3));
      ctx.globalAlpha = r.opacity * (1 - t);
      ctx.strokeStyle = r.color;
      const width = Math.min(MAX_RING_WIDTH, outer * RING_WIDTH_RATIO);
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(r.x, r.y, outer - width / 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private add(ripple: Omit<Ripple, 'age'>): void {
    this.ripples.push({ ...ripple, age: 0 });
    if (this.ripples.length > this.maxRipples) this.ripples.splice(0, this.ripples.length - this.maxRipples);
  }
}
