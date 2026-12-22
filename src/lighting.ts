export interface LightSource {
  x: number;
  y: number;
  radius: number;
  intensity: number;
  color: string; // e.g. '255, 198, 108'
  flicker?: number;
}

export interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  kind: 'dust' | 'petal' | 'firefly';
}

const REDUCED_MOTES = 24;

export class AtmosphericLighting {
  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;
  private motes: AmbientMote[] = [];
  private reduced = false;

  constructor(width: number, height: number) {
    this.lightCanvas = document.createElement('canvas');
    this.lightCanvas.width = width;
    this.lightCanvas.height = height;
    const ctx = this.lightCanvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create lighting offscreen canvas');
    this.lightCtx = ctx;

    for (let i = 0; i < 65; i++) {
      const r = Math.random();
      this.motes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: -10 - Math.random() * 18,
        vy: r < 0.25 ? 10 + Math.random() * 16 : -4 + Math.random() * 8,
        size: r < 0.25 ? 2.8 + Math.random() * 2.5 : 1.3 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        kind: r < 0.22 ? 'petal' : r < 0.45 ? 'firefly' : 'dust',
      });
    }
  }

  /** Draws only some of the motes. */
  public setReduced(reduced: boolean): void {
    this.reduced = reduced;
  }

  public updateMotes(dt: number, width: number, height: number): void {
    for (const m of this.motes) {
      m.phase += dt * (m.kind === 'firefly' ? 2.8 : 1.4);
      m.x += (m.vx + Math.sin(m.phase) * 10) * dt;
      m.y += (m.vy + Math.cos(m.phase * 0.8) * 6) * dt;
      if (m.x < -20) m.x = width + 20;
      if (m.x > width + 20) m.x = -20;
      if (m.y < -20) m.y = height + 20;
      if (m.y > height + 20) m.y = -20;
    }
  }

  public renderDarknessAndGlow(
    mainCtx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    time: number,
    ambientDarkness: number,
    ambientTint: [number, number, number],
    lights: LightSource[]
  ): void {
    const w = this.lightCanvas.width;
    const h = this.lightCanvas.height;
    const lctx = this.lightCtx;

    // 1. Fill offscreen veil with deep twilight darkness
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, w, h);
    lctx.fillStyle = `rgba(${ambientTint[0]}, ${ambientTint[1]}, ${ambientTint[2]}, ${ambientDarkness})`;
    lctx.fillRect(0, 0, w, h);

    // 2. Carve out dynamic light pools using destination-out
    lctx.globalCompositeOperation = 'destination-out';
    for (const l of lights) {
      const sx = l.x - camX;
      const sy = l.y - camY;
      const flick = l.flicker ? 1 + Math.sin(time * 9.5 + l.x * 0.1) * l.flicker : 1;
      const rad = l.radius * flick;
      if (sx + rad < -40 || sx - rad > w + 40 || sy + rad < -40 || sy - rad > h + 40) continue;

      const grad = lctx.createRadialGradient(sx, sy, rad * 0.06, sx, sy, rad);
      grad.addColorStop(0, `rgba(0,0,0,${Math.min(1, l.intensity)})`);
      grad.addColorStop(0.48, `rgba(0,0,0,${Math.min(1, l.intensity * 0.65)})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = grad;
      lctx.beginPath();
      lctx.arc(sx, sy, rad, 0, Math.PI * 2);
      lctx.fill();
    }

    // 3. Composite carved darkness veil onto main canvas
    mainCtx.save();
    mainCtx.globalCompositeOperation = 'source-over';
    mainCtx.drawImage(this.lightCanvas, 0, 0);

    // 4. Additive volumetric color bloom pass
    mainCtx.globalCompositeOperation = 'lighter';
    for (const l of lights) {
      const sx = l.x - camX;
      const sy = l.y - camY;
      const flick = l.flicker ? 1 + Math.sin(time * 9.5 + l.x * 0.1) * l.flicker : 1;
      const rad = l.radius * 0.85 * flick;
      if (sx + rad < -40 || sx - rad > w + 40 || sy + rad < -40 || sy - rad > h + 40) continue;

      const grad = mainCtx.createRadialGradient(sx, sy, 2, sx, sy, rad);
      grad.addColorStop(0, `rgba(${l.color}, ${0.26 * l.intensity})`);
      grad.addColorStop(0.45, `rgba(${l.color}, ${0.09 * l.intensity})`);
      grad.addColorStop(1, `rgba(${l.color}, 0)`);
      mainCtx.fillStyle = grad;
      mainCtx.beginPath();
      mainCtx.arc(sx, sy, rad, 0, Math.PI * 2);
      mainCtx.fill();
    }
    mainCtx.restore();
  }

  public renderAmbientMotes(ctx: CanvasRenderingContext2D, camX: number): void {
    ctx.save();
    const motes = this.reduced ? this.motes.slice(0, REDUCED_MOTES) : this.motes;
    for (const m of motes) {
      const px = ((m.x - camX * 0.25) % 1280 + 1280) % 1280;
      const pulse = 0.45 + 0.55 * Math.sin(m.phase * 1.4);
      if (m.kind === 'petal') {
        // Suankularb twilight rose-pink floating petal
        ctx.save();
        ctx.translate(px, m.y);
        ctx.rotate(Math.sin(m.phase) * 0.9);
        ctx.fillStyle = `rgba(244, 152, 194, ${0.42 + pulse * 0.35})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, m.size * 1.4, m.size * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (m.kind === 'firefly') {
        // Bioluminescent cyan or warm amber firefly
        const isGold = m.phase % 2 > 1;
        ctx.fillStyle = isGold
          ? `rgba(255, 212, 118, ${0.35 + pulse * 0.6})`
          : `rgba(116, 232, 248, ${0.35 + pulse * 0.55})`;
        ctx.beginPath();
        ctx.arc(px, m.y, m.size * (0.8 + pulse * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(215, 224, 255, ${0.15 + pulse * 0.2})`;
        ctx.beginPath();
        ctx.arc(px, m.y, m.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
