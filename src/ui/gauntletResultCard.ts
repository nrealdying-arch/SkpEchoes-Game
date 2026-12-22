import type { GauntletSummary } from '../game/echoGauntlet';
import { BADGE_CHIP_H, drawBadgeChips } from './badgeChips';
import { RANK_COLOR } from './stageClearCard';

export type GauntletResultAction = 'retry' | 'setup' | 'campaign';

const CARD_W = 720;
const CARD_H = 530;
const PADDING = 32;
const BUTTON_H = 64;
const BUTTON_GAP = 14;
const BUTTON_W = (CARD_W - PADDING * 2 - BUTTON_GAP * 2) / 3;
const BUTTONS: readonly { action: GauntletResultAction; label: string; key: string }[] = [
  { action: 'campaign', label: 'CAMPAIGN', key: 'ESC' },
  { action: 'setup', label: 'CHANGE SETUP', key: 'S' },
  { action: 'retry', label: 'RETRY RUN', key: 'ENTER' },
];

/** Minutes, seconds and tenths. */
export function formatRunTime(totalSeconds: number): string {
  const tenths = Math.round(totalSeconds * 10);
  const seconds = ((tenths % 600) / 10).toFixed(1).padStart(4, '0');
  return `${Math.floor(tenths / 600)}:${seconds}`;
}

function getButtonPosition(index: number, viewW: number, viewH: number): { x: number; y: number } {
  return {
    x: (viewW - CARD_W) / 2 + PADDING + index * (BUTTON_W + BUTTON_GAP),
    y: (viewH + CARD_H) / 2 - PADDING - BUTTON_H,
  };
}

/** The card button at a point in view coordinates, if any. */
export function hitTestGauntletResult(x: number, y: number, viewW: number, viewH: number): GauntletResultAction | null {
  const hit = BUTTONS.find((_, i) => {
    const button = getButtonPosition(i, viewW, viewH);
    return x >= button.x && x <= button.x + BUTTON_W && y >= button.y && y <= button.y + BUTTON_H;
  });
  return hit?.action ?? null;
}

/** The end of a run: every boss beaten with its own rank, then the run's results next to the earlier records. */
export function renderGauntletResultCard(
  ctx: CanvasRenderingContext2D,
  summary: GauntletSummary,
  viewW: number,
  viewH: number
): void {
  const x = (viewW - CARD_W) / 2;
  const y = (viewH - CARD_H) / 2;
  const left = x + PADDING;
  const right = x + CARD_W - PADDING;
  const { completed, modifier, previousBest, newRecords, rank } = summary;

  ctx.save();
  ctx.fillStyle = 'rgba(5, 7, 16, 0.6)';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.fillStyle = 'rgba(12, 8, 26, 0.96)';
  ctx.fillRect(x, y, CARD_W, CARD_H);
  ctx.lineWidth = 2;
  ctx.strokeStyle = completed ? '#c084fc' : '#e87fa8';
  ctx.strokeRect(x, y, CARD_W, CARD_H);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#fdf3dc';
  ctx.font = '700 26px Cinzel, serif';
  ctx.fillText(completed ? 'GAUNTLET CLEAR' : 'THE LANTERN FADES', left, y + 50);
  ctx.fillStyle = '#c4b5fd';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(
    `${modifier.name}  •  ${summary.rounds.length}/${summary.bossCount} bosses beaten  •  ${summary.dodges} dodges & parries`,
    left,
    y + 78
  );
  if (rank) {
    ctx.textAlign = 'right';
    ctx.fillStyle = RANK_COLOR[rank];
    ctx.font = '700 56px Cinzel, serif';
    ctx.fillText(rank, right, y + 80);
  }

  summary.rounds.forEach((round, i) => {
    const rowY = y + 122 + i * 30;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText(`${i + 1}.  ${round.bossName}`, left, rowY, 420);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#a9b6cc';
    ctx.fillText(formatRunTime(round.elapsedSeconds), right - 50, rowY);
    ctx.fillStyle = RANK_COLOR[round.rank];
    ctx.font = '700 18px Cinzel, serif';
    ctx.fillText(round.rank, right, rowY);
  });

  const columns = [
    {
      label: 'TIME',
      value: completed ? formatRunTime(summary.elapsedSeconds) : '-',
      best: previousBest && formatRunTime(previousBest.bestElapsedSec),
      isNew: newRecords?.time,
    },
    { label: 'RANK', value: rank ?? '-', best: previousBest?.bestRank, isNew: newRecords?.rank },
    {
      label: 'COMBO FINISHERS',
      value: String(summary.finishers),
      best: previousBest && String(previousBest.maxFinishers),
      isNew: newRecords?.finishers,
    },
  ];
  const columnW = (CARD_W - PADDING * 2) / columns.length;
  const statsY = y + 226;
  ctx.fillStyle = 'rgba(192, 132, 252, 0.1)';
  ctx.fillRect(left, statsY, CARD_W - PADDING * 2, 116);
  ctx.textAlign = 'center';
  columns.forEach(({ label, value, best, isNew }, i) => {
    const centerX = left + (i + 0.5) * columnW;
    ctx.fillStyle = '#a9b6cc';
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText(label, centerX, statsY + 26);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 28px system-ui, sans-serif';
    ctx.fillText(value, centerX, statsY + 60);
    ctx.fillStyle = isNew ? '#facc15' : '#c4b5fd';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText(isNew ? `★ NEW BEST${best ? ` (was ${best})` : ''}` : `BEST ${best ?? '-'}`, centerX, statsY + 92);
  });

  const badgesY = statsY + 128;
  if (completed) {
    drawBadgeChips(ctx, summary.badges, left, badgesY, CARD_W - PADDING * 2);
  } else {
    ctx.fillStyle = '#a9b6cc';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText('Beat every boss of the run to earn badges', x + CARD_W / 2, badgesY + BADGE_CHIP_H / 2 + 6);
  }

  BUTTONS.forEach(({ action, label, key }, i) => {
    const primary = action === 'retry';
    const button = getButtonPosition(i, viewW, viewH);
    ctx.fillStyle = primary ? '#f5c368' : 'rgba(30, 41, 59, 0.95)';
    ctx.fillRect(button.x, button.y, BUTTON_W, BUTTON_H);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = primary ? '#fde9b8' : '#94a3b8';
    ctx.strokeRect(button.x, button.y, BUTTON_W, BUTTON_H);
    ctx.fillStyle = primary ? '#0f172a' : '#f8fafc';
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText(label, button.x + BUTTON_W / 2, button.y + 30);
    ctx.fillStyle = primary ? '#4a3a16' : '#94a3b8';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText(`[${key}]`, button.x + BUTTON_W / 2, button.y + 50);
  });
  ctx.restore();
}
