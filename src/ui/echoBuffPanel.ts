import type { StageId } from '../config/monsters.config';
import type { EchoBuffs } from '../game/echoBuffs';

export type EchoBuffHit = { kind: 'buff'; stage: StageId } | { kind: 'allBuffs' };

const PANEL_X = 616;
const PANEL_Y = 190;
const PANEL_W = 620;
const PADDING = 20;
const HEADER_H = 50;
const ROW_H = 38;
const FOOTER_H = 34;
const ALL_BUTTON = { x: PANEL_X + PANEL_W - PADDING - 120, y: PANEL_Y + 8, w: 120, h: 34 };

/** The pause screen control at a point in view coordinates, if any. */
export function hitTestEchoBuffPanel(buffs: EchoBuffs, x: number, y: number): EchoBuffHit | null {
  if (buffs.entries.length === 0 || x < PANEL_X || x > PANEL_X + PANEL_W) return null;
  if (y >= PANEL_Y && y < PANEL_Y + HEADER_H) return x >= ALL_BUTTON.x ? { kind: 'allBuffs' } : null;
  const entry = buffs.entries[Math.floor((y - PANEL_Y - HEADER_H) / ROW_H)];
  return entry ? { kind: 'buff', stage: entry.stage } : null;
}

/** Pause screen list of the unlocked boss buffs, what each does, and the equipped total. */
export function renderEchoBuffPanel(ctx: CanvasRenderingContext2D, buffs: EchoBuffs): void {
  const height = HEADER_H + buffs.entries.length * ROW_H + FOOTER_H;
  const left = PANEL_X + PADDING;
  const right = PANEL_X + PANEL_W - PADDING;

  ctx.save();
  ctx.fillStyle = 'rgba(8, 11, 24, 0.92)';
  ctx.fillRect(PANEL_X, PANEL_Y, PANEL_W, height);
  ctx.strokeStyle = 'rgba(245, 195, 104, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(PANEL_X, PANEL_Y, PANEL_W, height);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f5c368';
  ctx.font = '600 20px Cinzel, serif';
  ctx.fillText('BOSS ECHOES', left, PANEL_Y + 32);

  ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
  ctx.fillRect(ALL_BUTTON.x, ALL_BUTTON.y, ALL_BUTTON.w, ALL_BUTTON.h);
  ctx.strokeStyle = '#f5c368';
  ctx.strokeRect(ALL_BUTTON.x, ALL_BUTTON.y, ALL_BUTTON.w, ALL_BUTTON.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde9b8';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(`[B] ${buffs.allEquipped ? 'ALL OFF' : 'ALL ON'}`, ALL_BUTTON.x + ALL_BUTTON.w / 2, ALL_BUTTON.y + 22);

  buffs.entries.forEach((entry, i) => {
    const y = PANEL_Y + HEADER_H + i * ROW_H;
    ctx.fillStyle = entry.equipped ? 'rgba(56, 189, 248, 0.14)' : 'rgba(15, 23, 42, 0.5)';
    ctx.fillRect(PANEL_X + 8, y + 2, PANEL_W - 16, ROW_H - 4);

    ctx.textAlign = 'left';
    ctx.fillStyle = entry.equipped ? '#e0f2fe' : '#94a3b8';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(`B${entry.stage}  ${entry.name}`, left, y + 17);
    ctx.fillStyle = entry.equipped ? '#a9c9e4' : '#7c8aa0';
    ctx.font = '500 11px system-ui, sans-serif';
    ctx.fillText(entry.effects, left, y + 31, PANEL_W - PADDING * 2 - 48);

    ctx.textAlign = 'right';
    ctx.fillStyle = entry.equipped ? '#34d399' : '#94a3b8';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(entry.equipped ? 'ON' : 'OFF', right, y + 24);
  });

  ctx.textAlign = 'left';
  ctx.fillStyle = '#fde9b8';
  ctx.font = '600 11px system-ui, sans-serif';
  const total = buffs.totalEffects || 'No buffs equipped';
  ctx.fillText(`TOTAL  ${total}`, left, PANEL_Y + height - 13, PANEL_W - PADDING * 2);
  ctx.restore();
}
