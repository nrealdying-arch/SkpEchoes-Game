import type { ArenaGimmickType } from '../config/monsters.config';
import type { ArenaGimmick } from './arenaGimmick';

interface GimmickStyle {
  /** "r, g, b", so each use can set its own opacity. */
  primary: string;
  secondary: string;
  pattern: 'grid' | 'slope' | 'storm';
}

const GIMMICK_STYLES: Record<ArenaGimmickType, GimmickStyle> = {
  parcel_decoy_scan: { primary: '52, 211, 153', secondary: '45, 212, 191', pattern: 'grid' },
  auditorium_slope_wave: { primary: '96, 165, 250', secondary: '56, 189, 248', pattern: 'slope' },
  flagship_sovereign_storm: { primary: '250, 204, 21', secondary: '244, 63, 94', pattern: 'storm' },
};

const FLOOR_DEPTH = 26;
const COLUMN_HEIGHT = 420;
const STEP = 40;

/** Marks the resonance zone on the arena floor, and fills it with light as a pulse approaches and lands. */
export function drawArenaGimmick(ctx: CanvasRenderingContext2D, arena: ArenaGimmick, groundY: number, time: number): void {
  if (!arena.config) return;
  const style = GIMMICK_STYLES[arena.config.gimmickType];
  const { centerX, innerRadius, bandRadius, bandHalfWidth } = arena;
  const bandWidth = bandHalfWidth * 2;
  drawSection(ctx, arena, style, centerX - innerRadius, innerRadius * 2, groundY, time);
  drawSection(ctx, arena, style, centerX - bandRadius - bandHalfWidth, bandWidth, groundY, time);
  drawSection(ctx, arena, style, centerX + bandRadius - bandHalfWidth, bandWidth, groundY, time);
}

function drawSection(
  ctx: CanvasRenderingContext2D,
  arena: ArenaGimmick,
  style: GimmickStyle,
  x: number,
  w: number,
  groundY: number,
  time: number
): void {
  const warning = arena.warningProgress;
  const pulse = arena.pulseStrength;
  const idle = arena.playerInside ? 0.34 : 0.2;

  ctx.save();
  ctx.fillStyle = `rgba(${style.primary}, ${idle + warning * 0.3 + pulse * 0.4})`;
  ctx.fillRect(x, groundY, w, FLOOR_DEPTH);
  ctx.fillStyle = `rgba(${style.primary}, 0.9)`;
  ctx.fillRect(x, groundY - 2, w, 3);

  if (warning > 0 || pulse > 0) {
    const height = pulse > 0 ? COLUMN_HEIGHT : COLUMN_HEIGHT * warning;
    const alpha = Math.max(pulse * 0.6, warning * 0.28);
    const color = pulse > 0 ? style.secondary : style.primary;
    const column = ctx.createLinearGradient(0, groundY, 0, groundY - height);
    column.addColorStop(0, `rgba(${color}, ${alpha})`);
    column.addColorStop(1, `rgba(${color}, 0)`);
    ctx.fillStyle = column;
    ctx.fillRect(x, groundY - height, w, height);
  }

  ctx.beginPath();
  ctx.rect(x, groundY - COLUMN_HEIGHT, w, COLUMN_HEIGHT + FLOOR_DEPTH);
  ctx.clip();
  ctx.strokeStyle = `rgba(${style.secondary}, ${0.35 + warning * 0.45 + pulse * 0.2})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  tracePattern(ctx, style.pattern, x, w, groundY, time, Math.max(warning, pulse));
  ctx.stroke();
  ctx.restore();
}

/** Lines on the floor at rest; they climb off it while the pulse builds (rise 0 to 1). */
function tracePattern(
  ctx: CanvasRenderingContext2D,
  pattern: GimmickStyle['pattern'],
  x: number,
  w: number,
  groundY: number,
  time: number,
  rise: number
): void {
  const floorBottom = groundY + FLOOR_DEPTH;
  if (pattern === 'grid') {
    for (let gx = x; gx <= x + w; gx += STEP) {
      ctx.moveTo(gx, groundY - rise * 120);
      ctx.lineTo(gx, floorBottom);
    }
    for (let gy = groundY + FLOOR_DEPTH / 2; gy > groundY - rise * 120; gy -= STEP) {
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
    }
  } else if (pattern === 'slope') {
    for (let row = 0; row < 1 + rise * 4; row++) {
      const rowY = groundY + FLOOR_DEPTH / 2 - row * 30;
      for (let sx = x; sx <= x + w; sx += 8) {
        const y = rowY + Math.sin(sx * 0.045 - time * 5 + row) * 7;
        if (sx === x) ctx.moveTo(sx, y);
        else ctx.lineTo(sx, y);
      }
    }
  } else {
    const drift = (time * 90) % STEP;
    for (let sx = x - STEP * 4 + drift; sx <= x + w; sx += STEP) {
      ctx.moveTo(sx, floorBottom);
      ctx.lineTo(sx + 14 + rise * 80, groundY - rise * 180);
    }
  }
}
