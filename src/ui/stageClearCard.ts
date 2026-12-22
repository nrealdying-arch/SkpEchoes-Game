import type { StageClearSummary, StageRank } from '../game/stageStats';
import { drawBadgeChips } from './badgeChips';
import { fillWrapped } from './fillWrapped';

export type StageClearAction = 'retry' | 'stay' | 'next';

const CARD_W = 560;
const CARD_H = 470;
const PADDING = 28;
const BUTTON_H = 60;
const BUTTON_GAP = 12;
export const RANK_COLOR: Record<StageRank, string> = { S: '#facc15', A: '#34d399', B: '#38bdf8', C: '#cbd5e1' };

interface Button {
  action: StageClearAction;
  label: string;
  key: string;
  x: number;
  y: number;
  w: number;
}

function getButtons(summary: StageClearSummary, viewW: number, viewH: number): Button[] {
  const labels: [StageClearAction, string, string][] = [
    ['retry', 'RETRY STAGE', 'R'],
    ['next', summary.isFinalStage ? 'SEE THE ENDING' : `NEXT: STAGE ${summary.stage + 1}`, 'ENTER'],
  ];
  // Staying lets the player collect what is left before walking to the portal
  if (!summary.isFinalStage) labels.splice(1, 0, ['stay', 'KEEP EXPLORING', 'ESC']);

  const w = (CARD_W - PADDING * 2 - BUTTON_GAP * (labels.length - 1)) / labels.length;
  return labels.map(([action, label, key], i) => ({
    action,
    label,
    key,
    x: (viewW - CARD_W) / 2 + PADDING + i * (w + BUTTON_GAP),
    y: (viewH + CARD_H) / 2 - PADDING - BUTTON_H,
    w,
  }));
}

/** The card button at a point in view coordinates, if any. */
export function hitTestStageClearCard(
  summary: StageClearSummary,
  x: number,
  y: number,
  viewW: number,
  viewH: number
): StageClearAction | null {
  const hit = getButtons(summary, viewW, viewH).find(
    (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + BUTTON_H
  );
  return hit?.action ?? null;
}

export function renderStageClearCard(
  ctx: CanvasRenderingContext2D,
  summary: StageClearSummary,
  viewW: number,
  viewH: number
): void {
  const x = (viewW - CARD_W) / 2;
  const y = (viewH - CARD_H) / 2;
  const left = x + PADDING;
  const right = x + CARD_W - PADDING;
  const minutes = Math.floor(summary.elapsedSeconds / 60);
  const seconds = Math.floor(summary.elapsedSeconds % 60)
    .toString()
    .padStart(2, '0');

  ctx.save();
  ctx.fillStyle = 'rgba(5, 7, 16, 0.55)';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.fillStyle = 'rgba(7, 10, 22, 0.95)';
  ctx.fillRect(x, y, CARD_W, CARD_H);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#f5c368';
  ctx.strokeRect(x, y, CARD_W, CARD_H);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f5c368';
  ctx.font = '600 15px Cinzel, serif';
  ctx.fillText(`STAGE ${summary.stage} CLEAR`, left, y + 40);
  ctx.fillStyle = '#fdf3dc';
  ctx.font = '700 22px Cinzel, serif';
  ctx.fillText(summary.bossName.toUpperCase(), left, y + 70, CARD_W - PADDING * 2 - 90);
  ctx.fillStyle = '#a9b6cc';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(`${summary.zoneName}  •  ${minutes}:${seconds}`, left, y + 94);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#a9b6cc';
  ctx.fillText('RANK', right, y + 38);
  ctx.fillStyle = RANK_COLOR[summary.rank];
  ctx.font = '700 52px Cinzel, serif';
  ctx.fillText(summary.rank, right, y + 88);

  const stats: [string, number][] = [
    ['Hazards dodged', summary.hazardsDodged],
    ['Perfect dodges', summary.perfectDodges],
    ['Parries & deflects', summary.deflects],
    ['Combo finishers', summary.finishers],
    ['Boss staggers', summary.staggers],
    ['Wave mobs defeated', summary.waveMobsDefeated],
  ];
  const columnW = (CARD_W - PADDING * 2 - 32) / 2;
  stats.forEach(([label, value], i) => {
    const columnX = left + (i % 2) * (columnW + 32);
    const rowY = y + 142 + Math.floor(i / 2) * 30;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(label, columnX, rowY);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(String(value), columnX + columnW, rowY);
  });

  const { heavy, mobility, scan } = summary.switches;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(`Switches ${summary.totalSwitches}: Heavy ${heavy} • Mobility ${mobility} • Scan ${scan}`, left, y + 234);

  drawBadgeChips(ctx, summary.badges, left, y + 250, CARD_W - PADDING * 2);

  if (summary.unlockedBuff) {
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(`NEW BUFF: ${summary.unlockedBuff.name}`, left, y + 322);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 13px system-ui, sans-serif';
    fillWrapped(ctx, summary.unlockedBuff.effects, left, y + 342, CARD_W - PADDING * 2, 18);
  }

  ctx.textAlign = 'center';
  for (const button of getButtons(summary, viewW, viewH)) {
    const primary = button.action === 'next';
    ctx.fillStyle = primary ? '#f5c368' : 'rgba(30, 41, 59, 0.95)';
    ctx.fillRect(button.x, button.y, button.w, BUTTON_H);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = primary ? '#fde9b8' : '#94a3b8';
    ctx.strokeRect(button.x, button.y, button.w, BUTTON_H);
    ctx.fillStyle = primary ? '#0f172a' : '#f8fafc';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillText(button.label, button.x + button.w / 2, button.y + 28);
    ctx.fillStyle = primary ? '#4a3a16' : '#94a3b8';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText(`[${button.key}]`, button.x + button.w / 2, button.y + 46);
  }
  ctx.restore();
}
