import { MAX_STAGGER, STAGGERED_DAMAGE } from '../config/bosses.config';
import type { ArchetypeTag, StageId } from '../config/monsters.config';
import type { AudioChannel, SoundEngine } from '../audio';
import type { ArchetypeStance } from '../game/archetypeStance';
import type { ArenaGimmick } from '../game/arenaGimmick';
import { getBossPhaseIndex, getCurrentWeakness, getPhaseThresholds, getStaggeredDamage } from '../game/bossStateMachine';
import type { CombatEffects, CombatPopup } from '../game/combatEffects';
import type { ComboChain } from '../game/comboChain';
import { ECHO_ART_ORDER, type EchoArtsSnapshot } from '../game/echoArts';
import { ELITE_MOB_SPECS, type EliteMobKind } from '../game/eliteMobs';
import type { ResonanceGauge } from '../game/resonanceGauge';
import type { EchoBuffs } from '../game/echoBuffs';
import { GATE_OPEN_SECONDS, type StageBeatPhase, type StagePacingController } from '../game/stagePacing';
import type { GauntletRun } from '../game/echoGauntlet';
import type { WaveMobManager } from '../game/waveMobManager';
import type { EchoBuffHit } from './echoBuffPanel';
import { formatRunTime } from './gauntletResultCard';
import type { Enemy } from '../types';

const BAR_WIDTH = 440;
const BAR_Y = 18;
const MUTE_SIZE = 28;
const PILL_Y = BAR_Y + 52;
const PILL_H = 30;
const PILL_GAP = 8;
const PILL_W = (BAR_WIDTH - PILL_GAP * 2) / 3;
/** Extra touch area above the pills and below the sliders; the canvas is scaled down on phones. */
const TOUCH_MARGIN = 14;
const SLIDER_Y = PILL_Y + PILL_H + 8;
const SLIDER_H = 22;
const RESET_W = 54;
const SLIDER_W = (BAR_WIDTH - RESET_W - PILL_GAP * 2) / 2;
const STATUS_Y = SLIDER_Y + SLIDER_H + 16;
const ROW_H = 18;
const COMBO_Y = STATUS_Y + 5;
const CHIP_Y = COMBO_Y + ROW_H + 5;
const CHIP_H = 22;
const CHIP_GAP = 5;
const ALL_CHIPS_W = 68;
/** Always leaves room for all nine buffs, so chips don't move as more are unlocked. */
const CHIP_W = (BAR_WIDTH - ALL_CHIPS_W - CHIP_GAP * 9) / 9;
const ROW_GAP = 5;
const SLIDERS: readonly { channel: AudioChannel; label: string; color: string }[] = [
  { channel: 'bgm', label: 'BGM', color: '#38bdf8' },
  { channel: 'sfx', label: 'SFX', color: '#facc15' },
];
/** Space the small mob counter takes at the right of the status row on phones. */
const COMPACT_MOBS_W = 120;
const LABEL_FONT = '600 12px system-ui, sans-serif';

export const ARCHETYPE_ORDER: readonly ArchetypeTag[] = ['heavy', 'mobility', 'scan'];

export const ARCHETYPE_ACCENT: Record<ArchetypeTag, string> = { heavy: '#f97316', mobility: '#38bdf8', scan: '#34d399' };

/** The key for each archetype's active skill. */
export const ECHO_ART_KEY: Record<ArchetypeTag, string> = { scan: 'U', mobility: 'I', heavy: 'O' };
const GAUGE_H = 13;
const ART_GAP = 6;
const ART_H = 24;
const ART_W = (BAR_WIDTH - ART_GAP * 2) / 3;

export interface BossHudSnapshot {
  camX: number;
  camY: number;
  time: number;
  effects: CombatEffects;
  stance: ArchetypeStance;
  audio: SoundEngine;
  arena: ArenaGimmick;
  combo: ComboChain;
  buffs: EchoBuffs;
  waveMobs: WaveMobManager;
  gauntlet: GauntletRun | null;
  echoArts: EchoArtsSnapshot;
  resonance: ResonanceGauge;
  pacing: StagePacingController;
  /** On small screens the buffs show only on the pause screen, the skills only on the touch buttons, and the mob row becomes a short counter. */
  compact: boolean;
}

/** Rows below the combo row, each placed under the ones that show. */
function getRows({
  buffs,
  arena,
  compact,
  gauntlet = null,
}: Pick<BossHudSnapshot, 'buffs' | 'arena' | 'compact'> & Partial<Pick<BossHudSnapshot, 'gauntlet'>>) {
  let y = COMBO_Y + ROW_H + ROW_GAP;
  const place = (shown: boolean, height: number): number | null => {
    if (!shown) return null;
    const rowY = y;
    y += height + ROW_GAP;
    return rowY;
  };
  const showBuffs = !compact && buffs.entries.length > 0;
  const chipY = place(showBuffs, CHIP_H);
  const buffTotalY = place(showBuffs, ROW_H);
  const zoneY = place(arena.config !== null, ROW_H);
  const mobY = place(!compact, ROW_H);
  const artsY = place(!compact, ART_H);
  const gaugeY = place(true, GAUGE_H);
  // Last, so the rows with buttons sit where they do in the campaign
  const gauntletY = place(gauntlet !== null, ROW_H);
  return { chipY, buffTotalY, zoneY, mobY, artsY, gaugeY, gauntletY, bottom: y };
}

export function getBossHudBottom(data: BossHudSnapshot): number {
  return getRows(data).bottom;
}

export type BossHudHit =
  | { kind: 'archetype'; archetype: ArchetypeTag }
  | { kind: 'slider'; channel: AudioChannel }
  | { kind: 'echoArt'; archetype: ArchetypeTag }
  | EchoBuffHit
  | { kind: 'mute' }
  | { kind: 'reset' };

/** The volume a slider shows when dragged to a point in view coordinates. */
export function sliderLevelAt(channel: AudioChannel, x: number, viewW: number): number {
  return (x - getSliderX(channel, viewW)) / SLIDER_W;
}

function getSliderX(channel: AudioChannel, viewW: number): number {
  return getBarX(viewW) + (channel === 'bgm' ? 0 : SLIDER_W + PILL_GAP);
}

/** The boss HUD control at a point in view coordinates, if any. */
export function hitTestBossHud(x: number, y: number, viewW: number, buffs: EchoBuffs, arena: ArenaGimmick, compact: boolean): BossHudHit | null {
  const muteX = getMuteX(viewW);
  if (x >= muteX - 8 && x <= muteX + MUTE_SIZE + 8 && y >= 0 && y <= BAR_Y + MUTE_SIZE + 8) return { kind: 'mute' };
  const left = getBarX(viewW);
  if (x < left || x > left + BAR_WIDTH) return null;

  const rowSplit = PILL_Y + PILL_H + PILL_GAP / 2;
  if (y >= PILL_Y - TOUCH_MARGIN && y < rowSplit) {
    const index = Math.min(2, Math.floor((x - left) / (PILL_W + PILL_GAP)));
    return { kind: 'archetype', archetype: ARCHETYPE_ORDER[index] };
  }
  const { artsY } = getRows({ buffs, arena, compact });
  if (artsY !== null && y >= artsY && y <= artsY + ART_H) {
    const index = Math.min(2, Math.floor((x - left) / (ART_W + ART_GAP)));
    return { kind: 'echoArt', archetype: ECHO_ART_ORDER[index] };
  }
  if (!compact && buffs.entries.length > 0 && y >= COMBO_Y && y <= CHIP_Y + CHIP_H + TOUCH_MARGIN) {
    if (x >= left + BAR_WIDTH - ALL_CHIPS_W) return { kind: 'allBuffs' };
    const entry = buffs.entries[Math.floor((x - left) / (CHIP_W + CHIP_GAP))];
    return entry ? { kind: 'buff', stage: entry.stage } : null;
  }
  if (y >= rowSplit && y <= SLIDER_Y + SLIDER_H + TOUCH_MARGIN) {
    const index = Math.floor((x - left) / (SLIDER_W + PILL_GAP));
    return index < SLIDERS.length ? { kind: 'slider', channel: SLIDERS[index].channel } : { kind: 'reset' };
  }
  return null;
}

/** Slightly left of centre, clear of the counters at the top right. */
function getBarX(viewW: number): number {
  return (viewW - BAR_WIDTH) / 2 - 12;
}

function getMuteX(viewW: number): number {
  return getBarX(viewW) - MUTE_SIZE - 14;
}

/** Boss HP and stagger bars, archetype pills, rising stagger and crit numbers, and the perfect-dodge screen flash. */
export function renderBossHud(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  boss: Enemy | undefined,
  data: BossHudSnapshot
): void {
  const { camX, camY, time, effects, stance, audio, arena, combo, buffs, waveMobs, gauntlet, pacing } = data;
  ctx.save();
  if (boss) {
    drawBars(ctx, viewW, time, boss, gauntlet === null);
    drawArchetypes(ctx, viewW, boss, getCurrentWeakness(boss), stance);
    drawStaggerStatus(ctx, viewW, boss, stance, data.compact);
    drawMuteButton(ctx, getMuteX(viewW), audio.muted);
    drawVolumeSliders(ctx, viewW, audio);
    drawComboChain(ctx, viewW, combo);
    const rows = getRows(data);
    if (rows.chipY !== null) drawBuffChips(ctx, viewW, rows.chipY, buffs);
    if (rows.buffTotalY !== null) drawBuffTotals(ctx, viewW, rows.buffTotalY, buffs);
    if (rows.zoneY !== null) drawArenaBadges(ctx, viewW, rows.zoneY, stance, arena);
    drawWaveMobs(ctx, viewW, rows.mobY, waveMobs);
    if (rows.artsY !== null) drawEchoArts(ctx, viewW, rows.artsY, data.echoArts);
    if (rows.gaugeY !== null) drawResonance(ctx, viewW, rows.gaugeY, data.resonance, data.echoArts.boostPercent);
    if (gauntlet && rows.gauntletY !== null) drawGauntletProgress(ctx, viewW, rows.gauntletY, gauntlet, data.compact);
  } else if (pacing.phase !== 'cleared') {
    drawStagePacing(ctx, viewW, pacing);
    if (pacing.phase === 'gate') drawArchetypes(ctx, viewW, undefined, pacing.spec.gateHintArchetype, stance);
    if (pacing.openTimer > 0) drawCheckpointBanner(ctx, viewW, pacing);
  }
  for (const popup of effects.popups) drawPopup(ctx, popup, camX, camY);
  if (effects.flash > 0) drawEdgeFlash(ctx, viewW, viewH, effects.flash);
  ctx.restore();
}

function drawBars(ctx: CanvasRenderingContext2D, viewW: number, time: number, boss: Enemy, showPhase: boolean): void {
  const x = getBarX(viewW);
  const staggered = boss.aiState === 'stunned';
  const stagger = boss.stagger ?? 0;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.fillRect(x, BAR_Y, BAR_WIDTH, 14);
  ctx.fillRect(x, BAR_Y + 18, BAR_WIDTH, 8);
  ctx.fillStyle = '#f43f5e';
  ctx.fillRect(x, BAR_Y, BAR_WIDTH * Math.max(0, boss.hp / boss.maxHp), 14);
  if (boss.weaknessByPhase) drawPhaseMarks(ctx, x, boss);
  const resisting = !staggered && Boolean(boss.staggerResist);
  ctx.fillStyle = staggered ? '#facc15' : resisting ? '#7c8aa0' : '#38bdf8';
  ctx.fillRect(x, BAR_Y + 18, BAR_WIDTH * (staggered ? 1 : stagger / MAX_STAGGER), 8);

  // A gauntlet has no approach or gate, so the phase says nothing there
  const nameX = showPhase ? x + PHASE_TAG_W + 8 : x;
  if (showPhase) drawPhaseTag(ctx, x, BAR_Y + 31);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 14px Cinzel, serif';
  const nameRight = x + BAR_WIDTH - (staggered || resisting ? 190 : 125);
  ctx.fillText((boss.bossName ?? '').toUpperCase(), nameX, BAR_Y + 44, nameRight - nameX);
  if (!staggered) {
    ctx.textAlign = 'right';
    ctx.font = LABEL_FONT;
    ctx.fillText(`${resisting ? 'RESISTING • ' : ''}STAGGER ${Math.round(stagger)}/${MAX_STAGGER}`, x + BAR_WIDTH, BAR_Y + 43);
    return;
  }

  ctx.strokeStyle = `rgba(250, 204, 21, ${0.65 + 0.35 * Math.sin(time * 12)})`;
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 4, BAR_Y - 4, BAR_WIDTH + 8, 34);

  const text = 'STAGGERED • CRIT WINDOW';
  ctx.font = '700 11px system-ui, sans-serif';
  const width = ctx.measureText(text).width + 16;
  ctx.fillStyle = '#facc15';
  ctx.fillRect(x + BAR_WIDTH - width, BAR_Y + 32, width, 18);
  ctx.fillStyle = '#0f172a';
  ctx.fillText(text, x + BAR_WIDTH - width + 8, BAR_Y + 45);
}

/** The archetype pills. Without a boss they leave out the multipliers, which only count on staggered bosses. */
function drawArchetypes(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  boss: Enemy | undefined,
  weakness: ArchetypeTag | undefined,
  stance: ArchetypeStance
): void {
  const left = getBarX(viewW);
  const weaknessCrit = boss?.aiState === 'stunned' && getStaggeredDamage(boss, stance.active).isWeaknessMatch;

  ctx.textAlign = 'center';
  ARCHETYPE_ORDER.forEach((archetype, i) => {
    const selected = archetype === stance.active;
    const cooling = !selected && stance.cooldownSeconds > 0;
    const press = stance.pressStrength(archetype);
    const deny = stance.denyStrength(archetype);
    const shake = Math.sin(deny * Math.PI * 5) * 4 * deny;
    const scale = 1 + Math.sin(press * Math.PI) * 0.08;

    ctx.save();
    ctx.translate(left + i * (PILL_W + PILL_GAP) + PILL_W / 2 + shake, PILL_Y + PILL_H / 2);
    ctx.scale(scale, scale);
    const x = -PILL_W / 2;
    const y = -PILL_H / 2;

    ctx.fillStyle = `rgba(15, 23, 42, ${selected ? 0.96 : cooling ? 0.45 : 0.68})`;
    ctx.fillRect(x, y, PILL_W, PILL_H);
    if (press > 0) {
      ctx.fillStyle = `rgba(250, 204, 21, ${press * 0.35})`;
      ctx.fillRect(x, y, PILL_W, PILL_H);
    }
    if (cooling) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.fillRect(x, y, PILL_W * stance.cooldownRatio, PILL_H);
    }

    ctx.lineWidth = press > 0 || selected ? 2.2 : 1;
    if (deny > 0) ctx.strokeStyle = '#fb7185';
    else if (press > 0 || (selected && weaknessCrit)) ctx.strokeStyle = '#facc15';
    else ctx.strokeStyle = selected ? ARCHETYPE_ACCENT[archetype] : 'rgba(148, 163, 184, 0.35)';
    ctx.strokeRect(x, y, PILL_W, PILL_H);

    ctx.font = `${selected ? 700 : 600} 11px system-ui, sans-serif`;
    ctx.fillStyle = selected ? '#f8fafc' : cooling ? '#64748b' : '#cbd5e1';
    const name = archetype.toUpperCase();
    const label = cooling
      ? `${name} ${stance.cooldownSeconds.toFixed(1)}s`
      : `${name}${archetype === weakness ? ' ★' : ''}${boss ? ` ${STAGGERED_DAMAGE[archetype].toFixed(2)}x` : ''}`;
    ctx.fillText(label, 0, 4);
    ctx.restore();
  });
}

function drawStaggerStatus(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  boss: Enemy,
  stance: ArchetypeStance,
  compact: boolean
): void {
  const left = getBarX(viewW);
  const staggered = boss.aiState === 'stunned';
  const weakness = getCurrentWeakness(boss);
  const damage = getStaggeredDamage(boss, stance.active);

  ctx.font = '700 11px system-ui, sans-serif';
  if (boss.weaknessByPhase) drawAnomalyStatus(ctx, left + BAR_WIDTH - (compact ? COMPACT_MOBS_W : 0), boss);
  ctx.fillStyle = staggered ? '#facc15' : '#cbd5e1';
  ctx.textAlign = 'left';
  const weaknessNote = weakness && !boss.weaknessByPhase ? ` (WEAKNESS: ${weakness.toUpperCase()})` : '';
  // The anomaly's phase text takes the rest of the row, which phones share with the mob counter
  const short = compact && boss.weaknessByPhase !== undefined;
  const weaknessBonusNote = boss.weaknessByPhase ? ' ★' : ' (WEAKNESS BONUS)';
  ctx.fillText(
    staggered
      ? `${short ? 'CRIT' : 'ACTIVE STAGGER MULT:'} ${damage.multiplier.toFixed(2)}x${damage.isWeaknessMatch ? weaknessBonusNote : ''}`
      : `${short ? 'STAGGER' : 'STAGGER READY:'} ${STAGGERED_DAMAGE[stance.active].toFixed(2)}x${weaknessNote}`,
    left,
    STATUS_Y
  );
}

const PHASES: readonly { id: StageBeatPhase; label: string }[] = [
  { id: 'approach', label: '1. APPROACH' },
  { id: 'gate', label: '2. GATE' },
  { id: 'boss', label: '3. BOSS' },
];

const PHASE_TAG_W = 56;
const PHASE_TAG_H = 17;

/** The stage's progress row, shortened to its last step. */
function drawPhaseTag(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = 'rgba(20, 74, 110, 0.88)';
  ctx.fillRect(x, y, PHASE_TAG_W, PHASE_TAG_H);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, PHASE_TAG_W, PHASE_TAG_H);
  ctx.textAlign = 'center';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillStyle = '#e0f2fe';
  ctx.fillText('3. BOSS', x + PHASE_TAG_W / 2, y + 12.5);
}

/** How far the stage has come. Takes the place of the boss bars until the fight begins. */
function drawStagePacing(ctx: CanvasRenderingContext2D, viewW: number, pacing: StagePacingController): void {
  const left = getBarX(viewW);
  const { phase, gateDefeats, spec } = pacing;
  if (phase === 'boss') {
    drawPhaseTag(ctx, left + (BAR_WIDTH - PHASE_TAG_W) / 2, BAR_Y);
    return;
  }
  const current = PHASES.findIndex((p) => p.id === phase);
  const counterW = 90;
  const gap = 4;
  const segmentW = (BAR_WIDTH - counterW) / PHASES.length - gap;
  const drawCell = (x: number, w: number, label: string, fill: string, stroke: string, ink: string) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, BAR_Y, w, 22);
    ctx.strokeStyle = stroke;
    ctx.strokeRect(x, BAR_Y, w, 22);
    ctx.fillStyle = ink;
    ctx.fillText(label, x + w / 2, BAR_Y + 15);
  };

  ctx.lineWidth = 1.2;
  ctx.textAlign = 'center';
  ctx.font = '700 11px system-ui, sans-serif';
  PHASES.forEach(({ label }, i) => {
    const x = left + i * (segmentW + gap);
    if (i === current) drawCell(x, segmentW, label, 'rgba(20, 74, 110, 0.88)', '#38bdf8', '#e0f2fe');
    else if (i < current) drawCell(x, segmentW, label, 'rgba(6, 60, 46, 0.82)', '#34d399', '#a7f3d0');
    else drawCell(x, segmentW, label, 'rgba(15, 23, 42, 0.72)', 'rgba(100, 116, 139, 0.5)', '#94a3b8');
  });
  const x = left + BAR_WIDTH - counterW;
  const count = `GATE ${gateDefeats}/${spec.gateRequiredDefeats}`;
  drawCell(x, counterW, count, 'rgba(15, 23, 42, 0.85)', 'rgba(148, 163, 184, 0.5)', '#e2e8f0');
  if (phase !== 'gate') return;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fde9b8';
  const remaining = spec.gateRequiredDefeats - gateDefeats;
  ctx.fillText(`DEFEAT ${remaining} MORE TO OPEN THE GATE • WEAK TO ${spec.gateHintArchetype.toUpperCase()}`, left, BAR_Y + 41);
}

function drawCheckpointBanner(ctx: CanvasRenderingContext2D, viewW: number, pacing: StagePacingController): void {
  const heal = pacing.lastHealAmount > 0 ? `+${pacing.lastHealAmount} HP RESTORED` : 'CHECKPOINT';
  const w = 330;
  const x = getBarX(viewW) + (BAR_WIDTH - w) / 2;
  const y = BAR_Y + 34;
  ctx.save();
  ctx.globalAlpha = Math.min(1, pacing.openTimer / (GATE_OPEN_SECONDS * 0.3));
  ctx.fillStyle = 'rgba(6, 78, 59, 0.92)';
  ctx.fillRect(x, y, w, 32);
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, 32);
  ctx.textAlign = 'center';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = '#ecfdf5';
  ctx.fillText(`BOSS GATE CLEAR • ${heal}`, x + w / 2, y + 21);
  ctx.restore();
}

/** The Echo Anomaly's phase and what it is weak to now, right-aligned beside the stagger multiplier. */
function drawAnomalyStatus(ctx: CanvasRenderingContext2D, right: number, boss: Enemy): void {
  const weakness = getCurrentWeakness(boss);
  if (!weakness) return;
  const phases = getPhaseThresholds(boss).length;
  ctx.textAlign = 'right';
  ctx.fillStyle = ARCHETYPE_ACCENT[weakness];
  ctx.fillText(`PHASE ${getBossPhaseIndex(boss) + 1}/${phases} • WEAK TO ${weakness.toUpperCase()} ★`, right, STATUS_Y);
}

/** Marks on the HP bar where the Echo Anomaly's weakness will change. */
function drawPhaseMarks(ctx: CanvasRenderingContext2D, x: number, boss: Enemy): void {
  ctx.fillStyle = '#f5e8ff';
  for (const ratio of getPhaseThresholds(boss).slice(1)) ctx.fillRect(x + BAR_WIDTH * ratio - 1.5, BAR_Y - 3, 3, 20);
}

/** Which boss of the run this is, the stages drawn and the time so far. Leaving is on the pause screen. */
function drawGauntletProgress(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  y: number,
  { options, round, stages, elapsedSeconds }: GauntletRun,
  compact: boolean
): void {
  const left = getBarX(viewW);
  const progress = `BOSS ${round + 1}/${stages.length}`;
  const text = compact ? progress : `GAUNTLET ${options.modifier.label}  •  ${progress}  •  STAGES ${stages.join(' › ')}`;
  ctx.fillStyle = 'rgba(58, 20, 92, 0.82)';
  ctx.fillRect(left, y, BAR_WIDTH, ROW_H);
  ctx.strokeStyle = '#c084fc';
  ctx.lineWidth = 1.3;
  ctx.strokeRect(left, y, BAR_WIDTH, ROW_H);
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillStyle = '#f3e8ff';
  ctx.textAlign = 'left';
  ctx.fillText(text, left + 8, y + 13);
  ctx.textAlign = 'right';
  ctx.fillText(formatRunTime(elapsedSeconds), left + BAR_WIDTH - 8, y + 13);
}

/** The next hit of the scan, mobility, heavy combo and the time left to land it. */
function drawComboChain(ctx: CanvasRenderingContext2D, viewW: number, combo: ComboChain): void {
  const left = getBarX(viewW);
  const primed = combo.step === 'primed';
  const seconds = `(${combo.remainingSeconds.toFixed(1)}s)`;
  const count = combo.finisherCount > 0 ? `  x${combo.finisherCount}` : '';

  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.fillRect(left, COMBO_Y, BAR_WIDTH, ROW_H);
  if (combo.step !== 'idle') {
    ctx.fillStyle = primed ? 'rgba(249, 115, 22, 0.4)' : 'rgba(52, 211, 153, 0.34)';
    ctx.fillRect(left, COMBO_Y, BAR_WIDTH * combo.remainingRatio, ROW_H);
  }

  let color = 'rgba(148, 163, 184, 0.35)';
  let text = `CHAIN: SCAN → MOBILITY → HEAVY${count}`;
  if (combo.showFinisher) {
    color = '#facc15';
    text = `FINISHER +${combo.finisherBonusPercent}%${count}`;
  } else if (primed) {
    color = '#fb923c';
    text = `CHAIN: SCAN ✓ → MOBILITY ✓ → HEAVY ${seconds}`;
  } else if (combo.step === 'exposed') {
    color = '#34d399';
    text = `CHAIN: SCAN ✓ → MOBILITY ${seconds}`;
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = combo.showFinisher ? 1.8 : 1;
  ctx.strokeRect(left, COMBO_Y, BAR_WIDTH, ROW_H);

  ctx.textAlign = 'left';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillStyle = combo.showFinisher ? '#fef08a' : '#e2e8f0';
  ctx.fillText(text, left + 8, COMBO_Y + 13);
}

/** One chip per unlocked boss buff, lit while equipped. The pause screen explains what each does. */
function drawBuffChips(ctx: CanvasRenderingContext2D, viewW: number, chipY: number, buffs: EchoBuffs): void {
  const left = getBarX(viewW);
  const drawChip = (x: number, w: number, label: string, lit: boolean, accent: string, fill: string) => {
    ctx.fillStyle = lit ? fill : 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(x, chipY, w, CHIP_H);
    ctx.lineWidth = lit ? 1.5 : 1;
    ctx.strokeStyle = lit ? accent : 'rgba(148, 163, 184, 0.45)';
    ctx.strokeRect(x, chipY, w, CHIP_H);
    ctx.fillStyle = lit ? '#f8fafc' : '#94a3b8';
    ctx.fillText(label, x + w / 2, chipY + 15);
  };

  ctx.textAlign = 'center';
  ctx.font = '700 11px system-ui, sans-serif';
  buffs.entries.forEach((entry, i) => {
    drawChip(left + i * (CHIP_W + CHIP_GAP), CHIP_W, `B${entry.stage}`, entry.equipped, '#38bdf8', 'rgba(14, 74, 110, 0.85)');
  });
  const all = buffs.allEquipped;
  drawChip(left + BAR_WIDTH - ALL_CHIPS_W, ALL_CHIPS_W, all ? 'ALL OFF' : 'ALL ON', all, '#facc15', 'rgba(94, 74, 12, 0.85)');
}

/** What the equipped buffs add up to. */
function drawBuffTotals(ctx: CanvasRenderingContext2D, viewW: number, y: number, buffs: EchoBuffs): void {
  const left = getBarX(viewW);
  const m = buffs.modifiers;
  const equipped = buffs.entries.filter((entry) => entry.equipped).length;
  const percent = (value: number) => `${Math.round(value * 100)}%`;
  const parts = [
    `${equipped}/${buffs.entries.length} ON`,
    m.switchCooldownReduction && `CD -${percent(m.switchCooldownReduction)}`,
    m.scanStepSeconds && `EXP +${m.scanStepSeconds.toFixed(1)}s`,
    m.hazardDamageReduction && `HZD -${percent(m.hazardDamageReduction)}`,
    m.finisherDamage && `FIN +${percent(m.finisherDamage)}`,
    m.scanStagger && `SCN +${m.scanStagger.toFixed(2)}`,
    m.zoneStagger && `RES +${m.zoneStagger.toFixed(2)}`,
    m.dodgeStagger && `STG +${m.dodgeStagger}`,
  ];

  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.fillRect(left, y, BAR_WIDTH, ROW_H);
  ctx.lineWidth = 1;
  ctx.strokeStyle = equipped > 0 ? 'rgba(56, 189, 248, 0.45)' : 'rgba(100, 116, 139, 0.35)';
  ctx.strokeRect(left, y, BAR_WIDTH, ROW_H);
  ctx.textAlign = 'left';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillStyle = equipped > 0 ? '#bae6fd' : '#94a3b8';
  ctx.fillText(`BUFFS [B]: ${parts.filter(Boolean).join(' • ')}`, left + 8, y + 13, BAR_WIDTH - 16);
}

const ELITE_TAGS: readonly { kind: EliteMobKind; label: string }[] = [
  { kind: 'jammer_wisp', label: 'JAM' },
  { kind: 'relay_conduit', label: 'RLY' },
  { kind: 'aegis_carrier', label: 'AEG' },
];
const ELITE_COLOR = '#c084fc';

/**
 * Mobs left in the boss's wave, with a tag for each kind of living elite.
 * Without a row of its own it is a short counter beside the stagger status.
 */
function drawWaveMobs(ctx: CanvasRenderingContext2D, viewW: number, y: number | null, waveMobs: WaveMobManager): void {
  const left = getBarX(viewW);
  const { aliveCount, queuedCount, defeated, eliteAlive } = waveMobs;
  const cleared = aliveCount + queuedCount === 0 && defeated > 0;
  const tags = ELITE_TAGS.filter(({ kind }) => eliteAlive[kind] > 0);
  const eliteCount = tags.reduce((sum, { kind }) => sum + eliteAlive[kind], 0);
  ctx.font = '700 11px system-ui, sans-serif';

  if (y === null) {
    ctx.textAlign = 'right';
    ctx.fillStyle = cleared ? '#a7f3d0' : eliteCount > 0 ? '#e9d5ff' : '#e2e8f0';
    const elites = eliteCount > 0 ? ` • ELITE ${eliteCount}` : '';
    ctx.fillText(cleared ? 'MOBS CLEARED' : `MOBS ${aliveCount + queuedCount}${elites}`, left + BAR_WIDTH, STATUS_Y);
    return;
  }

  ctx.fillStyle = cleared ? 'rgba(6, 60, 46, 0.82)' : 'rgba(15, 23, 42, 0.78)';
  ctx.fillRect(left, y, BAR_WIDTH, ROW_H);
  ctx.lineWidth = cleared || eliteCount > 0 ? 1.5 : 1;
  ctx.strokeStyle = eliteCount > 0 ? ELITE_COLOR : cleared ? '#34d399' : 'rgba(148, 163, 184, 0.4)';
  ctx.strokeRect(left, y, BAR_WIDTH, ROW_H);
  ctx.textAlign = 'left';
  ctx.fillStyle = cleared ? '#a7f3d0' : '#e2e8f0';
  const status = cleared ? 'WAVE MOBS: CLEARED' : `MOBS: ${aliveCount} (+${queuedCount})`;
  ctx.fillText(`${status} • DEFEATED ${defeated}`, left + 8, y + 13);

  let tagRight = left + BAR_WIDTH - 4;
  ctx.textAlign = 'center';
  ctx.font = '700 10px system-ui, sans-serif';
  for (const { kind, label } of [...tags].reverse()) {
    const text = `${label}:${eliteAlive[kind]}`;
    const width = ctx.measureText(text).width + 10;
    const color = ARCHETYPE_ACCENT[ELITE_MOB_SPECS[kind].counterArchetype];
    ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
    ctx.fillRect(tagRight - width, y + 2, width, ROW_H - 4);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = color;
    ctx.strokeRect(tagRight - width, y + 2, width, ROW_H - 4);
    ctx.fillStyle = color;
    ctx.fillText(text, tagRight - width / 2, y + 13);
    tagRight -= width + 4;
  }
}

/** Charge towards the skill cooldown boost, or the time left of it. */
function drawResonance(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  y: number,
  resonance: ResonanceGauge,
  boostPercent: number
): void {
  const left = getBarX(viewW);
  const { isActive, fillRatio } = resonance;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.fillRect(left, y, BAR_WIDTH, GAUGE_H);
  ctx.fillStyle = isActive ? '#facc15' : '#7c3aed';
  ctx.fillRect(left, y, BAR_WIDTH * fillRatio, GAUGE_H);
  ctx.lineWidth = 1;
  ctx.strokeStyle = isActive ? '#fef08a' : 'rgba(167, 139, 250, 0.6)';
  ctx.strokeRect(left, y, BAR_WIDTH, GAUGE_H);
  ctx.textAlign = 'center';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fillStyle = '#f8fafc';
  const text = isActive ? `ECHO RESONANCE • SKILL COOLDOWNS -${boostPercent}%` : `ECHO RESONANCE ${Math.round(fillRatio * 100)}%`;
  ctx.strokeText(text, left + BAR_WIDTH / 2, y + 10);
  ctx.fillText(text, left + BAR_WIDTH / 2, y + 10);
}

/** The three active skills and their cooldowns; the current archetype's has a yellow inner outline. */
function drawEchoArts(ctx: CanvasRenderingContext2D, viewW: number, y: number, arts: EchoArtsSnapshot): void {
  const left = getBarX(viewW);
  ctx.textAlign = 'center';
  ctx.font = '700 11px system-ui, sans-serif';
  ECHO_ART_ORDER.forEach((tag, i) => {
    const { isReady, readyRatio, remainingSec, shortLabel } = arts.slots[tag];
    const x = left + i * (ART_W + ART_GAP);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.fillRect(x, y, ART_W, ART_H);
    ctx.fillStyle = isReady ? 'rgba(56, 189, 248, 0.28)' : 'rgba(100, 116, 139, 0.4)';
    ctx.fillRect(x, y, ART_W * readyRatio, ART_H);
    ctx.lineWidth = isReady ? 1.6 : 1;
    ctx.strokeStyle = isReady ? '#38bdf8' : arts.boosted ? '#facc15' : 'rgba(148, 163, 184, 0.35)';
    ctx.strokeRect(x, y, ART_W, ART_H);
    if (tag === arts.activeArchetype) {
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#facc15';
      ctx.strokeRect(x + 3, y + 3, ART_W - 6, ART_H - 6);
    }
    ctx.fillStyle = isReady ? '#e0f2fe' : arts.boosted ? '#fef08a' : '#cbd5e1';
    const status = isReady ? 'READY' : `${remainingSec.toFixed(1)}s`;
    ctx.fillText(`[${ECHO_ART_KEY[tag]}] ${shortLabel} ${status}`, x + ART_W / 2, y + 16);
  });
}

/** The arena zone with the player's current stagger bonus, and a banner after dodging its pulse. */
function drawArenaBadges(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  y: number,
  stance: ArchetypeStance,
  arena: ArenaGimmick
): void {
  if (!arena.config) return;
  const left = getBarX(viewW);
  const bonus = arena.getStaggerBonus(stance.active);
  const boosted = bonus > 1;
  const banner = arena.dodgeBanner;
  const bannerText = banner?.stagger ? `HAZARD DODGED +${banner.stagger} STG` : 'HAZARD DODGED';

  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = '700 11px system-ui, sans-serif';
  const bannerW = banner ? ctx.measureText(bannerText).width + 20 : 0;
  const maxW = BAR_WIDTH - (banner ? bannerW + 8 : 0);
  const status = `${arena.playerInside ? 'RESONANCE' : 'SCAN'} STAGGER +${Math.round((bonus - 1) * 100)}%`;
  const fullText = boosted ? `${status} • ${arena.config.zoneLabel}` : `ZONE: ${arena.config.zoneLabel}`;
  const text = boosted && ctx.measureText(fullText).width + 18 > maxW ? status : fullText;
  const width = ctx.measureText(text).width + 18;

  ctx.fillStyle = arena.playerInside
    ? 'rgba(6, 60, 46, 0.82)'
    : boosted
      ? 'rgba(12, 50, 74, 0.82)'
      : 'rgba(15, 23, 42, 0.72)';
  ctx.fillRect(left, y, width, ROW_H);
  ctx.lineWidth = boosted ? 1.6 : 1;
  ctx.strokeStyle = arena.playerInside ? '#34d399' : boosted ? '#38bdf8' : 'rgba(148, 163, 184, 0.4)';
  ctx.strokeRect(left, y, width, ROW_H);
  ctx.fillStyle = arena.playerInside ? '#a7f3d0' : boosted ? '#bae6fd' : '#cbd5e1';
  ctx.fillText(text, left + 9, y + 13);

  if (banner) {
    const x = left + BAR_WIDTH - bannerW;
    ctx.globalAlpha = Math.min(1, banner.timer * 1.6);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x, y, bannerW, ROW_H);
    ctx.fillStyle = '#0f172a';
    ctx.fillText(bannerText, x + 10, y + 13);
  }
  ctx.restore();
}

function drawMuteButton(ctx: CanvasRenderingContext2D, x: number, muted: boolean): void {
  const y = BAR_Y - 1;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.fillRect(x, y, MUTE_SIZE, MUTE_SIZE);
  ctx.strokeStyle = muted ? '#fb7185' : 'rgba(148, 163, 184, 0.5)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, MUTE_SIZE, MUTE_SIZE);

  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(x + 6, y + 11);
  ctx.lineTo(x + 10, y + 11);
  ctx.lineTo(x + 15, y + 7);
  ctx.lineTo(x + 15, y + 21);
  ctx.lineTo(x + 10, y + 17);
  ctx.lineTo(x + 6, y + 17);
  ctx.fill();

  ctx.strokeStyle = muted ? '#fb7185' : '#e2e8f0';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  if (muted) {
    ctx.moveTo(x + 18, y + 11);
    ctx.lineTo(x + 24, y + 17);
    ctx.moveTo(x + 24, y + 11);
    ctx.lineTo(x + 18, y + 17);
  } else {
    ctx.arc(x + 15, y + 14, 5, -0.8, 0.8);
    ctx.moveTo(x + 15 + 9 * Math.cos(0.8), y + 14 - 9 * Math.sin(0.8));
    ctx.arc(x + 15, y + 14, 9, -0.8, 0.8);
  }
  ctx.stroke();
}

function drawVolumeSliders(ctx: CanvasRenderingContext2D, viewW: number, audio: SoundEngine): void {
  ctx.font = '700 10px system-ui, sans-serif';
  for (const { channel, label, color } of SLIDERS) {
    const x = getSliderX(channel, viewW);
    const level = audio.getVolume(channel);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.fillRect(x, SLIDER_Y, SLIDER_W, SLIDER_H);
    ctx.fillStyle = color;
    ctx.globalAlpha = audio.muted ? 0.3 : 0.72;
    ctx.fillRect(x, SLIDER_Y, SLIDER_W * level, SLIDER_H);
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.strokeRect(x, SLIDER_Y, SLIDER_W, SLIDER_H);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x + SLIDER_W * level - 3, SLIDER_Y - 2, 6, SLIDER_H + 4);

    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.8)';
    const percent = `${Math.round(level * 100)}%`;
    ctx.textAlign = 'left';
    ctx.strokeText(label, x + 7, SLIDER_Y + 15);
    ctx.fillText(label, x + 7, SLIDER_Y + 15);
    ctx.textAlign = 'right';
    ctx.strokeText(percent, x + SLIDER_W - 7, SLIDER_Y + 15);
    ctx.fillText(percent, x + SLIDER_W - 7, SLIDER_Y + 15);
  }

  const resetX = getBarX(viewW) + BAR_WIDTH - RESET_W;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(resetX, SLIDER_Y, RESET_W, SLIDER_H);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.strokeRect(resetX, SLIDER_Y, RESET_W, SLIDER_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('RST', resetX + RESET_W / 2, SLIDER_Y + 15);
}

function drawPopup(ctx: CanvasRenderingContext2D, popup: CombatPopup, camX: number, camY: number): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - popup.age / popup.seconds);
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.translate(popup.x - camX, popup.y - camY);

  if (popup.kind === 'stagger') {
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.strokeText(popup.text, 0, 0);
    ctx.fillText(popup.text, 0, 0);
  } else {
    const pop = 1 + Math.sin(Math.min(1, popup.age / 0.18) * Math.PI) * 0.18;
    ctx.scale(pop, pop);
    ctx.font = '800 15px system-ui, sans-serif';
    const width = ctx.measureText(popup.text).width;
    ctx.fillStyle = popup.isWeaknessMatch ? 'rgba(250, 204, 21, 0.96)' : 'rgba(249, 115, 22, 0.92)';
    ctx.fillRect(-width / 2 - 8, -15, width + 16, 20);
    ctx.fillStyle = '#0f172a';
    ctx.fillText(popup.text, 0, 0);

    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillStyle = popup.isWeaknessMatch ? '#fef08a' : '#fde68a';
    ctx.lineWidth = 3;
    ctx.strokeText(popup.detail, 0, 17);
    ctx.fillText(popup.detail, 0, 17);
  }
  ctx.restore();
}

function drawEdgeFlash(ctx: CanvasRenderingContext2D, viewW: number, viewH: number, strength: number): void {
  const glow = ctx.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.45, viewW / 2, viewH / 2, viewW * 0.6);
  glow.addColorStop(0, 'rgba(250, 204, 21, 0)');
  glow.addColorStop(1, `rgba(250, 204, 21, ${0.45 * strength})`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, viewW, viewH);
}
