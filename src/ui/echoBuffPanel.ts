import type { StageId } from '../config/monsters.config';
import type { EchoBuffEntry, EchoBuffs } from '../game/echoBuffs';
import { fillWrapped } from './fillWrapped';

export type EchoBuffHit = { kind: 'buff'; stage: StageId } | { kind: 'allBuffs' };

interface PanelLayout {
  x: number;
  w: number;
  columns: 1 | 2;
  headerH: number;
  rowH: number;
  footerH: number;
  nameSize: number;
  effectsSize: number;
}

const PANEL_Y = 190;
const PADDING = 20;
const ALL_BUTTON_W = 150;
/** Beside the controls card. */
const DESKTOP: PanelLayout = {
  x: 616,
  w: 620,
  columns: 1,
  headerH: 48,
  rowH: 36,
  footerH: 44,
  nameSize: 14,
  effectsSize: 11,
};
/** The canvas is drawn at about half size on phones, so everything is larger and fills the width. */
const COMPACT: PanelLayout = {
  x: 50,
  w: 1180,
  columns: 2,
  headerH: 60,
  rowH: 58,
  footerH: 40,
  nameSize: 20,
  effectsSize: 16,
};

interface Row {
  entry: EchoBuffEntry;
  x: number;
  y: number;
  w: number;
}

function getRows(buffs: EchoBuffs, layout: PanelLayout): Row[] {
  const { x, w, columns, headerH, rowH } = layout;
  const columnW = w / columns;
  return buffs.entries.map((entry, i) => {
    const column = i % columns;
    // A last row with one buff gives it the full width
    const alone = column === 0 && i === buffs.entries.length - 1;
    return {
      entry,
      x: x + column * columnW,
      y: PANEL_Y + headerH + Math.floor(i / columns) * rowH,
      w: alone ? w : columnW,
    };
  });
}

/** The pause screen control at a point in view coordinates, if any. */
export function hitTestEchoBuffPanel(buffs: EchoBuffs, x: number, y: number, compact: boolean): EchoBuffHit | null {
  const layout = compact ? COMPACT : DESKTOP;
  const right = layout.x + layout.w;
  if (buffs.entries.length === 0) return null;
  if (y >= PANEL_Y && y < PANEL_Y + layout.headerH) {
    return x >= right - PADDING - ALL_BUTTON_W && x <= right ? { kind: 'allBuffs' } : null;
  }
  const row = getRows(buffs, layout).find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + layout.rowH);
  return row ? { kind: 'buff', stage: row.entry.stage } : null;
}

/** Pause screen list of the unlocked boss buffs, what each does, and the equipped total. */
export function renderEchoBuffPanel(ctx: CanvasRenderingContext2D, buffs: EchoBuffs, compact: boolean): void {
  const layout = compact ? COMPACT : DESKTOP;
  const { x, w, columns, headerH, rowH, footerH, nameSize, effectsSize } = layout;
  const height = headerH + Math.ceil(buffs.entries.length / columns) * rowH + footerH;
  const left = x + PADDING;

  ctx.save();
  ctx.fillStyle = 'rgba(8, 11, 24, 0.94)';
  ctx.fillRect(x, PANEL_Y, w, height);
  ctx.strokeStyle = 'rgba(245, 195, 104, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, PANEL_Y, w, height);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f5c368';
  ctx.font = `600 ${nameSize + 6}px Cinzel, serif`;
  ctx.fillText('BOSS ECHOES', left, PANEL_Y + headerH / 2 + 7);

  const buttonX = x + w - PADDING - ALL_BUTTON_W;
  ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
  ctx.fillRect(buttonX, PANEL_Y + 7, ALL_BUTTON_W, headerH - 14);
  ctx.strokeRect(buttonX, PANEL_Y + 7, ALL_BUTTON_W, headerH - 14);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde9b8';
  ctx.font = `700 ${nameSize}px system-ui, sans-serif`;
  const label = `${compact ? '' : '[B] '}${buffs.allEquipped ? 'ALL OFF' : 'ALL ON'}`;
  ctx.fillText(label, buttonX + ALL_BUTTON_W / 2, PANEL_Y + headerH / 2 + nameSize * 0.35);

  for (const { entry, ...row } of getRows(buffs, layout)) {
    const middle = row.y + rowH / 2;
    ctx.fillStyle = entry.equipped ? 'rgba(56, 189, 248, 0.14)' : 'rgba(15, 23, 42, 0.5)';
    ctx.fillRect(row.x + 8, row.y + 2, row.w - 16, rowH - 4);

    ctx.textAlign = 'left';
    ctx.fillStyle = entry.equipped ? '#e0f2fe' : '#94a3b8';
    ctx.font = `700 ${nameSize}px system-ui, sans-serif`;
    ctx.fillText(`B${entry.stage}  ${entry.name}`, row.x + PADDING, middle - 2);
    ctx.fillStyle = entry.equipped ? '#a9c9e4' : '#7c8aa0';
    ctx.font = `500 ${effectsSize}px system-ui, sans-serif`;
    ctx.fillText(entry.effects, row.x + PADDING, middle + effectsSize + 1, row.w - PADDING * 2 - nameSize * 3);

    ctx.textAlign = 'right';
    ctx.fillStyle = entry.equipped ? '#34d399' : '#94a3b8';
    ctx.font = `700 ${nameSize}px system-ui, sans-serif`;
    ctx.fillText(entry.equipped ? 'ON' : 'OFF', row.x + row.w - PADDING, middle + nameSize * 0.35);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#fde9b8';
  ctx.font = `600 ${effectsSize}px system-ui, sans-serif`;
  const total = `TOTAL  ${buffs.totalEffects || 'No buffs equipped'}`;
  fillWrapped(ctx, total, left, PANEL_Y + height - footerH + effectsSize + 7, w - PADDING * 2, effectsSize + 5);
  ctx.restore();
}
