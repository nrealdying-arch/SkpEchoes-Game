import { GAUNTLET_BOSS_COUNT, GAUNTLET_HEAL_RATIO, GAUNTLET_MODIFIERS, HP_STEP_PER_BOSS, SPEED_STEP_PER_BOSS } from '../config/gauntlet.config';
import type { EchoBuffs } from '../game/echoBuffs';
import type { GauntletRecord } from '../game/gauntletRecords';
import type { GauntletOptions } from '../game/echoGauntlet';
import { hitTestEchoBuffPanel, renderEchoBuffPanel, type EchoBuffHit } from './echoBuffPanel';
import { formatRunTime } from './gauntletResultCard';

export type GauntletSetupHit =
  | EchoBuffHit
  | { kind: 'modifier'; index: number }
  | { kind: 'anomaly' }
  | { kind: 'start' }
  | { kind: 'back' };

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const TITLE_BUTTON: Box = { x: 870, y: 558, w: 270, h: 52 };
const LEFT = 50;
const RIGHT = 1230;
const OPTION_Y = 88;
const OPTION_H = 76;
const OPTION_GAP = 12;
const MODIFIER_W = 216;
const ANOMALY: Box = { x: 760, y: OPTION_Y, w: RIGHT - 760, h: OPTION_H };
const BACK: Box = { x: LEFT, y: 622, w: 190, h: 72 };
const START: Box = { x: RIGHT - 330, y: 622, w: 330, h: 72 };
const percent = (ratio: number) => `${Math.round(ratio * 100)}%`;
const RULES = [
  `${GAUNTLET_BOSS_COUNT} random bosses in a row; the last is from stages 7-9`,
  `Each next boss: +${percent(HP_STEP_PER_BOSS)} HP, +${percent(SPEED_STEP_PER_BOSS)} speed`,
  'Harder modifiers fill the stagger bar faster and score higher',
  `Between bosses: restore ${percent(GAUNTLET_HEAL_RATIO)} health and pick a boon`,
  'One fall ends the run',
];

function modifierBox(index: number): Box {
  return { x: LEFT + index * (MODIFIER_W + OPTION_GAP), y: OPTION_Y, w: MODIFIER_W, h: OPTION_H };
}

function contains(box: Box, x: number, y: number): boolean {
  return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
}

/** True when a point in view coordinates is on the title screen's gauntlet button. */
export function hitTestGauntletTitleButton(x: number, y: number): boolean {
  return contains(TITLE_BUTTON, x, y);
}

export function renderGauntletTitleButton(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  drawButton(ctx, TITLE_BUTTON, '#c084fc', 'rgba(26, 12, 46, 0.82)');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ead9ff';
  ctx.font = '600 17px Cinzel, serif';
  ctx.fillText('[G]  ECHO GAUNTLET', TITLE_BUTTON.x + TITLE_BUTTON.w / 2, TITLE_BUTTON.y + 32);
  ctx.restore();
}

/** The setup screen control at a point in view coordinates, if any. */
export function hitTestGauntletSetup(buffs: EchoBuffs, x: number, y: number, compact: boolean): GauntletSetupHit | null {
  const index = GAUNTLET_MODIFIERS.findIndex((_, i) => contains(modifierBox(i), x, y));
  if (index >= 0) return { kind: 'modifier', index };
  if (contains(ANOMALY, x, y)) return { kind: 'anomaly' };
  if (contains(START, x, y)) return { kind: 'start' };
  if (contains(BACK, x, y)) return { kind: 'back' };
  return hitTestEchoBuffPanel(buffs, x, y, compact);
}

/** Where the player picks the modifier, the Echo Anomaly and which boss buffs to bring. */
export function renderGauntletSetup(
  ctx: CanvasRenderingContext2D,
  options: GauntletOptions,
  record: GauntletRecord | null,
  buffs: EchoBuffs,
  compact: boolean
): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ead9ff';
  ctx.font = '700 36px Cinzel, serif';
  ctx.fillText('ECHO GAUNTLET', (LEFT + RIGHT) / 2, 58);

  GAUNTLET_MODIFIERS.forEach((modifier, i) => {
    const box = modifierBox(i);
    const selected = modifier.id === options.modifier.id;
    drawOption(ctx, box, selected, `${compact ? '' : `[${i + 1}] `}${modifier.name}`, `HP x${modifier.bossHpMult.toFixed(2)}  •  Speed x${modifier.bossSpeedMult.toFixed(2)}`);
  });
  drawOption(
    ctx,
    ANOMALY,
    options.anomaly,
    `${compact ? '' : '[E] '}ECHO ANOMALY: ${options.anomaly ? 'ON' : 'OFF'}`,
    'Last boss is a shadow; its weakness shifts each phase'
  );

  if (buffs.entries.length > 0) {
    renderEchoBuffPanel(ctx, buffs, compact);
    if (!compact) drawRules(ctx, LEFT, 540, 'left');
  } else {
    drawRules(ctx, LEFT, RIGHT - LEFT, 'center');
  }

  ctx.textAlign = 'center';
  drawButton(ctx, BACK, '#94a3b8', 'rgba(30, 41, 59, 0.95)');
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(compact ? 'BACK' : '[ESC] BACK', BACK.x + BACK.w / 2, BACK.y + 43);
  drawButton(ctx, START, '#fde9b8', '#f5c368');
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText(compact ? 'START' : '[ENTER] START', START.x + START.w / 2, START.y + 44);

  const middle = (BACK.x + BACK.w + START.x) / 2;
  ctx.fillStyle = '#c4b5fd';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(`${options.modifier.name} RECORDS`, middle, 650);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 19px system-ui, sans-serif';
  const text = record
    ? `${formatRunTime(record.bestElapsedSec)}  •  Rank ${record.bestRank}  •  Finishers ${record.maxFinishers}  •  Clears ${record.clears}`
    : 'No completed run yet';
  ctx.fillText(text, middle, 680);
  ctx.restore();
}

function drawRules(ctx: CanvasRenderingContext2D, x: number, w: number, align: 'left' | 'center'): void {
  ctx.fillStyle = 'rgba(8, 11, 24, 0.9)';
  ctx.fillRect(x, 190, w, 260);
  ctx.strokeStyle = 'rgba(192, 132, 252, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, 190, w, 260);
  ctx.textAlign = align;
  ctx.fillStyle = '#dbe4f5';
  ctx.font = `500 ${align === 'left' ? 18 : 22}px system-ui, sans-serif`;
  const textX = align === 'left' ? x + 24 : x + w / 2;
  const lines = align === 'left' ? RULES : [...RULES, 'Beat bosses in the main story to unlock buffs you can bring here'];
  lines.forEach((line, i) => ctx.fillText(line, textX, 234 + i * 38, w - 48));
}

function drawOption(ctx: CanvasRenderingContext2D, box: Box, selected: boolean, title: string, detail: string): void {
  drawButton(ctx, box, selected ? '#c084fc' : 'rgba(148, 163, 184, 0.45)', selected ? 'rgba(58, 28, 98, 0.94)' : 'rgba(15, 23, 42, 0.88)');
  ctx.textAlign = 'center';
  ctx.fillStyle = selected ? '#ffffff' : '#cbd5e1';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(title, box.x + box.w / 2, box.y + 33, box.w - 16);
  ctx.fillStyle = selected ? '#ddd0ff' : '#94a3b8';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(detail, box.x + box.w / 2, box.y + 58, box.w - 16);
}

function drawButton(ctx: CanvasRenderingContext2D, box: Box, border: string, fill: string): void {
  ctx.fillStyle = fill;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(box.x, box.y, box.w, box.h);
}
