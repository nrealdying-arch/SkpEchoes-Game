import { VIEW_H, VIEW_W } from '../renderer';

/** The canvas is drawn at about half size on phones. The touch buttons are hidden while a card shows, so it can use their space. */
const COMPACT_CARD_SCALE = 1.25;

/** Draws a card centred on the screen, larger on phones. */
export function drawScaledCard(ctx: CanvasRenderingContext2D, compact: boolean, draw: () => void): void {
  if (!compact) {
    draw();
    return;
  }
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(COMPACT_CARD_SCALE, COMPACT_CARD_SCALE);
  ctx.translate(-VIEW_W / 2, -VIEW_H / 2);
  draw();
  ctx.restore();
}

/** Turns a point on the screen into the matching point on a card drawn with drawScaledCard. */
export function toCardPoint({ x, y }: { x: number; y: number }, compact: boolean): { x: number; y: number } {
  if (!compact) return { x, y };
  return {
    x: VIEW_W / 2 + (x - VIEW_W / 2) / COMPACT_CARD_SCALE,
    y: VIEW_H / 2 + (y - VIEW_H / 2) / COMPACT_CARD_SCALE,
  };
}
