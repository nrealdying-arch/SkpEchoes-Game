const SEPARATOR = ' • ';

/** Draws a "a • b • c" list, breaking lines only between its items. */
export function fillWrapped(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): void {
  let line = '';
  for (const item of text.split(SEPARATOR)) {
    const longer = line ? line + SEPARATOR + item : item;
    if (line && ctx.measureText(longer).width > maxWidth) {
      ctx.fillText(line, x, y);
      y += lineHeight;
      line = item;
    } else {
      line = longer;
    }
  }
  ctx.fillText(line, x, y);
}
