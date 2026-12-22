import type { BoonCard } from '../game/boonAndBadges';

const PANEL_W = 1080;
const PANEL_H = 440;
const PADDING = 32;
const CARD_GAP = 18;
const CARD_TOP = 112;
const CARD_H = PANEL_H - CARD_TOP - PADDING;
const EFFECT_LINE_H = 34;

function getCardBox(index: number, count: number, viewW: number, viewH: number) {
  const w = (PANEL_W - PADDING * 2 - CARD_GAP * (count - 1)) / count;
  return {
    x: (viewW - PANEL_W) / 2 + PADDING + index * (w + CARD_GAP),
    y: (viewH - PANEL_H) / 2 + CARD_TOP,
    w,
    h: CARD_H,
  };
}

/** The index of the boon card at a point in view coordinates, or -1. */
export function hitTestBoonDraft(x: number, y: number, count: number, viewW: number, viewH: number): number {
  for (let i = 0; i < count; i++) {
    const box = getCardBox(i, count, viewW, viewH);
    if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) return i;
  }
  return -1;
}

/** Between two gauntlet bosses: one card for each boon the player can take. */
export function renderBoonDraft(
  ctx: CanvasRenderingContext2D,
  cards: readonly BoonCard[],
  viewW: number,
  viewH: number,
  compact: boolean
): void {
  const x = (viewW - PANEL_W) / 2;
  const y = (viewH - PANEL_H) / 2;

  ctx.save();
  ctx.fillStyle = 'rgba(5, 7, 16, 0.6)';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.fillStyle = 'rgba(2, 6, 23, 0.96)';
  ctx.fillRect(x, y, PANEL_W, PANEL_H);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, PANEL_W, PANEL_H);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#e0f2fe';
  ctx.font = '700 28px Cinzel, serif';
  ctx.fillText('LEG BOON DRAFT — PICK 1 ECHO BOON', x + PADDING, y + 52);
  ctx.fillStyle = '#a9b6cc';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('It lasts until this run ends. The clock is stopped while you choose.', x + PADDING, y + 84);

  ctx.textAlign = 'center';
  cards.forEach(({ title, effects }, i) => {
    const box = getCardBox(i, cards.length, viewW, viewH);
    const centerX = box.x + box.w / 2;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(box.x, box.y, box.w, box.h);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText(compact ? title : `[${i + 1}]  ${title}`, centerX, box.y + 48, box.w - 24);
    ctx.font = '600 21px system-ui, sans-serif';
    effects.forEach(({ text, isCost }, line) => {
      ctx.fillStyle = isCost ? '#fda4af' : '#7dd3fc';
      ctx.fillText(text, centerX, box.y + 98 + line * EFFECT_LINE_H, box.w - 24);
    });
  });
  ctx.restore();
}
