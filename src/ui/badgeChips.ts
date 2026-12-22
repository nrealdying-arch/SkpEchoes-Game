import type { BadgeEvaluation } from '../game/boonAndBadges';

export const BADGE_CHIP_H = 46;
const CHIP_GAP = 8;

/** A row of badges that fills the width: gold when earned, grey with the progress made when not. */
export function drawBadgeChips(
  ctx: CanvasRenderingContext2D,
  badges: readonly BadgeEvaluation[],
  x: number,
  y: number,
  width: number
): void {
  const chipW = (width - CHIP_GAP * (badges.length - 1)) / badges.length;
  ctx.save();
  ctx.textAlign = 'center';
  badges.forEach(({ label, detail, earned }, i) => {
    const chipX = x + i * (chipW + CHIP_GAP);
    const centerX = chipX + chipW / 2;
    ctx.fillStyle = earned ? 'rgba(250, 204, 21, 0.2)' : 'rgba(30, 41, 59, 0.65)';
    ctx.fillRect(chipX, y, chipW, BADGE_CHIP_H);
    ctx.lineWidth = earned ? 1.6 : 1;
    ctx.strokeStyle = earned ? '#facc15' : 'rgba(148, 163, 184, 0.45)';
    ctx.strokeRect(chipX, y, chipW, BADGE_CHIP_H);
    ctx.fillStyle = earned ? '#fef08a' : '#a9b6cc';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText(earned ? `★ ${label}` : label, centerX, y + 20, chipW - 12);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(detail, centerX, y + 37, chipW - 12);
  });
  ctx.restore();
}
