import { GameAssets } from './assets';
import type { SoundEngine } from './audio';
import { ANOMALY_FILTER } from './config/gauntlet.config';
import type { StageMobSpawnSpec } from './config/monsters.config';
import type { ArchetypeStance } from './game/archetypeStance';
import type { ArenaGimmick } from './game/arenaGimmick';
import { drawArenaGimmick } from './game/arenaGimmickRenderer';
import { getCurrentWeakness, getTelegraphCue, getTelegraphProgress, isBeamBoss, LOCK_ON_FREEZE_AT } from './game/bossStateMachine';
import type { CombatEffects } from './game/combatEffects';
import type { ComboChain } from './game/comboChain';
import { ECHO_ART_ORDER, type EchoArtsSnapshot } from './game/echoArts';
import type { EchoRipples } from './game/echoRipples';
import { drawEliteEffects } from './game/eliteMobs';
import type { ResonanceGauge } from './game/resonanceGauge';
import { PARRY_WINDOW_SECONDS } from './config/bosses.config';
import type { EchoBuffs } from './game/echoBuffs';
import { GATE_WIDTH, type StagePacingController } from './game/stagePacing';
import { describeBoonEffects, type BoonCard } from './game/boonAndBadges';
import type { GauntletRecord } from './game/gauntletRecords';
import type { GauntletOptions, GauntletRun, GauntletSummary } from './game/echoGauntlet';
import type { WaveMobManager } from './game/waveMobManager';
import type { StageClearSummary } from './game/stageStats';
import { EnemyModels } from './game/enemyModels';
import type { DrawnModel } from './game/enemyModelRenderer';
import { AtmosphericLighting, LightSource } from './lighting';
import { Player } from './player';
import {
  CHARACTER_DEFS,
  CHARACTER_ORDER,
  CharacterId,
  Enemy,
  FloatingToast,
  GameState,
  Particle,
  Platform,
  Projectile,
  PulseWave,
  ZoneData,
} from './types';
import { ARCHETYPE_ACCENT, ECHO_ART_KEY, getBossHudBottom, renderBossHud } from './ui/bossHudOverlay';
import { renderEchoBuffPanel } from './ui/echoBuffPanel';
import { renderBoonDraft } from './ui/boonDraftOverlay';
import { renderGauntletResultCard } from './ui/gauntletResultCard';
import { renderGauntletSetup, renderGauntletTitleButton } from './ui/gauntletSetupScreen';
import { renderStageClearCard } from './ui/stageClearCard';
import { drawScaledCard } from './ui/cardScale';

export interface RenderContextData {
  state: GameState;
  time: number;
  loadProgress: number;
  introSlide: number;
  introTimer: number;
  selectedCharacter: CharacterId;
  zone: ZoneData;
  player: Player;
  enemies: Enemy[];
  projectiles: Projectile[];
  particles: Particle[];
  pulseWaves: PulseWave[];
  effects: CombatEffects;
  ripples: EchoRipples;
  echoArts: EchoArtsSnapshot;
  resonance: ResonanceGauge;
  /** True while the on-screen buttons are in use. */
  touch: boolean;
  stance: ArchetypeStance;
  arena: ArenaGimmick;
  combo: ComboChain;
  buffs: EchoBuffs;
  waveMobs: WaveMobManager;
  pacing: StagePacingController;
  /** True on phone-sized screens. */
  compact: boolean;
  stageClear: StageClearSummary | null;
  gauntlet: GauntletRun | null;
  gauntletSummary: GauntletSummary | null;
  /** The boons to choose from, while the player chooses one. */
  boonCards: BoonCard[] | null;
  gauntletOptions: GauntletOptions;
  gauntletRecord: GauntletRecord | null;
  audio: SoundEngine;
  camX: number;
  camY: number;
  shakeX: number;
  shakeY: number;
  zoneBannerTimer: number;
  toast: FloatingToast | null;
  nearbyPrompt: string | null;
  memoriesCollected: number;
  totalMemories: number;
  shrinesLit: number;
  totalShrines: number;
  playTime: number;
  muted: boolean;
  showControls: boolean;
  bossDefeated: boolean;
  zoneFade: number;
}

export const VIEW_W = 1280;
export const VIEW_H = 720;
const HP_PER_VESSEL = 20;
/** Keeps the zone name and counters at the top right clear of the boss HUD and the stage progress row. */
const TOP_RIGHT_MAX_W = 300;

const INTRO_SLIDES = [
  {
    key: 'keyart_intro1',
    title: 'I.  THE SILENCE THAT FELL',
    lines: [
      'When the last evening bell faded over the corridors of Suankularb,',
      'twilight lingered—and the memories of its halls turned to drifting echoes.',
    ],
  },
  {
    key: 'keyart_intro2',
    title: 'II.  A SPARK AT THE SHRINE',
    lines: [
      'At the foot of Luang Pho Suankularb, a single lantern kindled in the mist.',
      'Carry its warmth through the shadowed wings, and awaken the fallen school.',
    ],
  },
];

export class GameRenderer {
  private lighting: AtmosphericLighting;
  private enemyModels = new EnemyModels();
  /** Enemies drawn as 3D models this frame, by enemy id. */
  private drawnModels = new Map<string, DrawnModel>();

  private reducedEffects = false;

  constructor() {
    this.lighting = new AtmosphericLighting(VIEW_W, VIEW_H);
  }

  /** Reduced effects draw no blurred glows, the slowest part of a crowded fight. */
  public setReducedEffects(reduced: boolean): void {
    this.reducedEffects = reduced;
    this.lighting.setReduced(reduced);
  }

  private setGlow(ctx: CanvasRenderingContext2D, color: string, blur: number): void {
    if (this.reducedEffects) return;
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
  }

  public updateAtmosphere(dt: number): void {
    this.lighting.updateMotes(dt, VIEW_W, VIEW_H);
  }

  public render(ctx: CanvasRenderingContext2D, assets: GameAssets | null, data: RenderContextData): void {
    ctx.save();
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);

    if (data.state === 'LOADING' || !assets) {
      this.renderLoading(ctx, data.loadProgress, data.time);
      ctx.restore();
      return;
    }

    if (data.state === 'TITLE') {
      this.renderTitle(ctx, assets, data.time, data.showControls, data.selectedCharacter);
      ctx.restore();
      return;
    }

    if (data.state === 'GAUNTLET_SETUP') {
      ctx.drawImage(assets.images.keyart_title, 0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = 'rgba(8, 5, 20, 0.78)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      renderGauntletSetup(ctx, data.gauntletOptions, data.gauntletRecord, data.buffs, data.compact);
      ctx.restore();
      return;
    }

    this.enemyModels.setStage(data.zone);

    if (data.state === 'INTRO') {
      this.renderIntro(ctx, assets, data.introSlide, data.introTimer, data.time);
      ctx.restore();
      return;
    }

    // Gameplay / Pause / GameOver / Victory world backdrop
    const cx = data.camX + data.shakeX;
    const cy = data.camY + data.shakeY;

    this.renderParallaxBackground(ctx, assets, data.zone, cx, cy);

    ctx.save();
    ctx.translate(-Math.round(cx), -Math.round(cy));

    // World architecture & props
    this.renderProps(ctx, assets, data.zone, data.time);
    this.renderPlatforms(ctx, data.zone.platforms, data.time);
    this.renderBarriers(ctx, data.zone, data.time);
    if (data.pacing.isGateClosed && data.pacing.gateX > 0) this.renderBossGate(ctx, data.pacing, data.zone, data.time);
    this.renderShrines(ctx, assets, data.zone, data.time);
    this.renderRelics(ctx, assets, data.zone, data.time);
    this.renderGlyphs(ctx, data.zone, data.time);
    this.renderPortals(ctx, data.zone, data.time);
    drawArenaGimmick(ctx, data.arena, data.zone.groundY, data.time);

    // Entities
    this.renderEnemies(ctx, assets, data.enemies, data.time, cx);
    this.renderPlayer(ctx, assets, data.player, data.time);
    this.renderProjectiles(ctx, data.projectiles);
    data.ripples.draw(ctx);
    data.effects.draw(ctx);
    this.renderPulseWaves(ctx, data.pulseWaves);
    this.renderParticles(ctx, data.particles);

    ctx.restore();

    // Dynamic 2D lantern lighting & twilight atmosphere pass
    const lights = this.collectLights(data);
    this.lighting.renderDarknessAndGlow(
      ctx,
      cx,
      cy,
      data.time,
      data.zone.ambientDarkness,
      data.zone.ambientTint,
      lights
    );
    this.lighting.renderAmbientMotes(ctx, cx);

    // Subtle cinematic edge vignette
    this.renderVignette(ctx, 0.42);

    // HUD & contextual overlays
    this.renderHUD(ctx, assets, data);

    if (data.zoneFade > 0.01) {
      ctx.fillStyle = `rgba(5, 7, 15, ${Math.min(1, data.zoneFade)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    const { stageClear, gauntletSummary, compact } = data;
    if (data.state === 'PAUSED') this.renderPauseOverlay(ctx, data);
    else if (data.state === 'GAME_OVER') this.renderGameOverOverlay(ctx, data.time);
    else if (stageClear) drawScaledCard(ctx, compact, () => renderStageClearCard(ctx, stageClear, VIEW_W, VIEW_H));
    else if (data.boonCards) renderBoonDraft(ctx, data.boonCards, VIEW_W, VIEW_H, data.compact);
    else if (gauntletSummary) drawScaledCard(ctx, compact, () => renderGauntletResultCard(ctx, gauntletSummary, VIEW_W, VIEW_H));
    else if (data.state === 'VICTORY') this.renderVictoryOverlay(ctx, data);

    ctx.restore();
  }

  private renderLoading(ctx: CanvasRenderingContext2D, progress: number, time: number): void {
    ctx.fillStyle = '#070a15';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5c368';
    ctx.font = '600 28px Cinzel, serif';
    ctx.fillText('SKP: ECHOES OF THE FALLEN SCHOOL', VIEW_W / 2, VIEW_H / 2 - 34);

    const barW = 360;
    const barH = 8;
    const bx = VIEW_W / 2 - barW / 2;
    const by = VIEW_H / 2 + 8;
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(bx, by, barW, barH);
    const grad = ctx.createLinearGradient(bx, by, bx + barW, by);
    grad.addColorStop(0, '#67d8e8');
    grad.addColorStop(0.5, '#f5c368');
    grad.addColorStop(1, '#e87fa8');
    ctx.fillStyle = grad;
    ctx.fillRect(bx, by, barW * Math.max(0.05, progress), barH);

    ctx.fillStyle = `rgba(220,226,245,${0.55 + 0.25 * Math.sin(time * 4)})`;
    ctx.font = 'italic 18px "Cormorant Garamond", serif';
    ctx.fillText('Kindling the lantern...', VIEW_W / 2, by + 40);
  }

  private renderTitle(ctx: CanvasRenderingContext2D, assets: GameAssets, time: number, showControls: boolean, selectedChar: CharacterId): void {
    const img = assets.images.keyart_title;
    // Gentle Ken Burns drift
    const scale = 1.04 + Math.sin(time * 0.25) * 0.025;
    const ox = Math.sin(time * 0.18) * 16;
    const oy = Math.cos(time * 0.15) * 10;
    const dw = VIEW_W * scale;
    const dh = VIEW_H * scale;
    ctx.drawImage(img, (VIEW_W - dw) / 2 + ox, (VIEW_H - dh) / 2 + oy, dw, dh);

    // Atmospheric dark top veil so title typography gleams cleanly
    const topGrad = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.62);
    topGrad.addColorStop(0, 'rgba(6, 9, 22, 0.72)');
    topGrad.addColorStop(0.55, 'rgba(8, 12, 28, 0.28)');
    topGrad.addColorStop(1, 'rgba(8, 12, 28, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    this.lighting.renderAmbientMotes(ctx, time * 28);
    this.renderVignette(ctx, 0.48);

    // Ornate Indie Title Lockup
    ctx.save();
    ctx.textAlign = 'center';

    // Subtle glowing crest line
    ctx.strokeStyle = 'rgba(245, 195, 104, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(VIEW_W / 2 - 220, 124);
    ctx.lineTo(VIEW_W / 2 - 42, 124);
    ctx.moveTo(VIEW_W / 2 + 42, 124);
    ctx.lineTo(VIEW_W / 2 + 220, 124);
    ctx.stroke();

    // Small diamond lantern emblem
    ctx.fillStyle = '#f5c368';
    ctx.beginPath();
    ctx.moveTo(VIEW_W / 2, 114);
    ctx.lineTo(VIEW_W / 2 + 10, 124);
    ctx.lineTo(VIEW_W / 2, 134);
    ctx.lineTo(VIEW_W / 2 - 10, 124);
    ctx.closePath();
    ctx.fill();

    ctx.shadowColor = 'rgba(245, 195, 104, 0.55)';
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#fdf3dc';
    ctx.font = '700 58px Cinzel, serif';
    ctx.fillText('S K P', VIEW_W / 2, 98);

    ctx.shadowColor = 'rgba(103, 216, 232, 0.45)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#e7edf8';
    ctx.font = '600 32px Cinzel, serif';
    ctx.fillText('ECHOES OF THE FALLEN SCHOOL', VIEW_W / 2, 174);
    ctx.shadowBlur = 0;

    ctx.fillStyle = 'rgba(232, 168, 200, 0.85)';
    ctx.font = 'italic 20px "Cormorant Garamond", serif';
    ctx.fillText('An Atmospheric Twilight Metroidvania', VIEW_W / 2, 208);

    // 3 Selectable Hero Cards
    const cardW = 310;
    const cardH = 268;
    const gap = 36;
    const startX = (VIEW_W - (cardW * 3 + gap * 2)) / 2;
    const cardY = 240;
    const heroImg = assets.images.hero;
    const heroMeta = assets.manifest.hero;

    CHARACTER_ORDER.forEach((cid, i) => {
      const def = CHARACTER_DEFS[cid];
      const isSelected = cid === selectedChar;
      const cx = startX + i * (cardW + gap);

      ctx.save();
      ctx.fillStyle = isSelected ? 'rgba(14, 20, 42, 0.90)' : 'rgba(8, 12, 26, 0.72)';
      this.roundRect(ctx, cx, cardY, cardW, cardH, 14);
      ctx.fill();

      ctx.strokeStyle = isSelected ? def.primaryColor : 'rgba(180, 195, 225, 0.28)';
      ctx.lineWidth = isSelected ? 2.6 : 1.2;
      if (isSelected) {
        ctx.shadowColor = def.primaryColor;
        ctx.shadowBlur = 18;
      }
      this.roundRect(ctx, cx, cardY, cardW, cardH, 14);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Key badge [1] [2] [3]
      ctx.textAlign = 'left';
      ctx.fillStyle = isSelected ? def.secondaryColor : 'rgba(180, 195, 225, 0.55)';
      ctx.font = '600 13px Cinzel, serif';
      ctx.fillText(`[${i + 1}]`, cx + 14, cardY + 24);

      if (isSelected) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#f5c368';
        ctx.font = '700 12px Cinzel, serif';
        ctx.fillText('★ SELECTED', cx + cardW - 14, cardY + 24);
      }

      // Character sprite preview
      if (heroImg && heroMeta) {
        const sc = 0.62;
        const dw = heroMeta.cellW * sc;
        const dh = heroMeta.cellH * sc;
        ctx.save();
        ctx.filter = def.spriteFilter;
        const bob = isSelected ? Math.sin(time * 4) * 3 : 0;
        ctx.drawImage(heroImg, 0, 0, heroMeta.cellW, heroMeta.cellH, cx + cardW / 2 - dw / 2, cardY + 22 + bob, dw, dh);
        ctx.restore();
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = isSelected ? '#ffffff' : '#d5dcef';
      ctx.font = '700 19px Cinzel, serif';
      ctx.fillText(def.name.toUpperCase(), cx + cardW / 2, cardY + 150);

      ctx.fillStyle = def.secondaryColor;
      ctx.font = 'italic 15px "Cormorant Garamond", serif';
      ctx.fillText(def.title, cx + cardW / 2, cardY + 172);

      // Stats strip
      ctx.fillStyle = '#f5c368';
      ctx.font = '600 12px Cinzel, serif';
      ctx.fillText(
        `HP ${def.maxHp}  •  ATK ${def.slashDamage}  •  SPD ${Math.round((def.moveSpeed / 325) * 100)}%`,
        cx + cardW / 2,
        cardY + 198
      );

      // Skill box
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      this.roundRect(ctx, cx + 14, cardY + 210, cardW - 28, 46, 8);
      ctx.fill();

      ctx.fillStyle = def.primaryColor;
      ctx.font = '700 12px Cinzel, serif';
      ctx.fillText(`SKILL: ${def.skillName.toUpperCase()}`, cx + cardW / 2, cardY + 228);

      ctx.fillStyle = '#dce4f7';
      ctx.font = '13px "Cormorant Garamond", serif';
      ctx.fillText(def.skillDesc, cx + cardW / 2, cardY + 247);

      ctx.restore();
    });

    // Press Start prompt
    const pulse = 0.68 + 0.32 * Math.sin(time * 3.1);
    const btnY = 588;
    ctx.fillStyle = `rgba(10, 14, 30, ${0.65})`;
    this.roundRect(ctx, VIEW_W / 2 - 195, btnY - 30, 390, 52, 26);
    ctx.fill();
    ctx.strokeStyle = `rgba(245, 195, 104, ${0.45 + pulse * 0.45})`;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = `rgba(255, 238, 198, ${0.75 + pulse * 0.25})`;
    ctx.font = '600 19px Cinzel, serif';
    ctx.fillText('TAP  OR  PRESS  ENTER  TO  BEGIN', VIEW_W / 2, btnY + 3);

    renderGauntletTitleButton(ctx);

    ctx.fillStyle = 'rgba(205, 214, 238, 0.72)';
    ctx.font = '16px "Cormorant Garamond", serif';
    ctx.fillText('[←/→] or Tap Card to Choose Hero   •   [H] Controls   •   [M] Mute', VIEW_W / 2, 658);

    if (showControls) {
      this.renderControlsCard(ctx);
    }
    ctx.restore();
  }

  private renderControlsCard(ctx: CanvasRenderingContext2D, centerX = VIEW_W / 2): void {
    const cw = 540;
    const ch = 348;
    const x = centerX - cw / 2;
    const y = VIEW_H / 2 - ch / 2 + 25;
    ctx.fillStyle = 'rgba(8, 11, 24, 0.92)';
    this.roundRect(ctx, x, y, cw, ch, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 195, 104, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5c368';
    ctx.font = '600 22px Cinzel, serif';
    ctx.fillText('CONTROLS', centerX, y + 38);

    const rows: Array<[string, string]> = [
      ['A / D  or  ← / →', 'Move Spirit'],
      ['Space  or  W / ↑', 'Jump (Hold for higher, S+Jump drops down)'],
      ['J  or  Z  or  Left Click', 'Spirit Slash (Directional + Air Pogo)'],
      ['K  or  X  or  Right Click', 'Light Pulse (Stun, Reveal Glyphs & Seals)'],
      ['L  or  Shift  or  C', 'Lantern-Dash (Unlock in Zone II)'],
      ['U / I / O  (Q: current)', 'Echo Arts: Ping, Slip, Slam'],
      ['Slash as the ring closes', 'Parry Boss Swings & Beams, Deflect Shots'],
      ['E', 'Rest at Shrine / Enter Passage'],
      ['Esc  or  P', 'Pause Game'],
    ];

    ctx.font = '18px "Cormorant Garamond", serif';
    rows.forEach(([key, desc], i) => {
      const ry = y + 78 + i * 31;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#67d8e8';
      ctx.fillText(key, x + 32, ry);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e5e8f2';
      ctx.fillText(desc, x + cw - 32, ry);
    });
  }

  private renderIntro(
    ctx: CanvasRenderingContext2D,
    assets: GameAssets,
    slideIndex: number,
    slideTimer: number,
    time: number
  ): void {
    const slide = INTRO_SLIDES[Math.min(slideIndex, INTRO_SLIDES.length - 1)];
    const img = assets.images[slide.key];
    const t = Math.min(1, slideTimer / 6.5);

    // Smooth cinematic zoom + pan
    const scale = slideIndex === 0 ? 1.03 + t * 0.08 : 1.11 - t * 0.07;
    const panX = slideIndex === 0 ? -18 + t * 36 : 22 - t * 44;
    const dw = VIEW_W * scale;
    const dh = VIEW_H * scale;
    ctx.drawImage(img, (VIEW_W - dw) / 2 + panX, (VIEW_H - dh) / 2, dw, dh);

    this.lighting.renderAmbientMotes(ctx, time * 35);

    // Letterbox cinema bars & bottom caption gradient
    const botGrad = ctx.createLinearGradient(0, VIEW_H - 220, 0, VIEW_H);
    botGrad.addColorStop(0, 'rgba(5, 7, 16, 0)');
    botGrad.addColorStop(0.45, 'rgba(5, 7, 16, 0.78)');
    botGrad.addColorStop(1, 'rgba(5, 7, 16, 0.96)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, VIEW_H - 220, VIEW_W, 220);

    ctx.fillStyle = '#05070e';
    ctx.fillRect(0, 0, VIEW_W, 42);
    ctx.fillRect(0, VIEW_H - 36, VIEW_W, 36);

    // Fade-in & fade-out alpha
    const fadeIn = Math.min(1, slideTimer / 0.85);
    const fadeOut = slideTimer > 5.7 ? Math.max(0, 1 - (slideTimer - 5.7) / 0.8) : 1;
    const alpha = fadeIn * fadeOut;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5c368';
    ctx.font = '600 18px Cinzel, serif';
    ctx.fillText(slide.title, VIEW_W / 2, VIEW_H - 134);

    ctx.fillStyle = '#eef1fa';
    ctx.font = 'italic 24px "Cormorant Garamond", serif';
    slide.lines.forEach((line, idx) => {
      ctx.fillText(line, VIEW_W / 2, VIEW_H - 96 + idx * 30);
    });
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(215, 222, 240, 0.68)';
    ctx.font = '14px Cinzel, serif';
    ctx.fillText('TAP  OR  PRESS  SPACE  TO  CONTINUE', 28, VIEW_H - 13);
  }

  private renderParallaxBackground(
    ctx: CanvasRenderingContext2D,
    assets: GameAssets,
    zone: ZoneData,
    camX: number,
    camY: number
  ): void {
    const bg = assets.images[zone.bgKey];
    // Deep sky backdrop fallback
    ctx.fillStyle = '#090d1c';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Tile seamlessly with mirrored alternating panels so wide zones scroll smoothly with zero hard seams
    const parallaxX = camX * 0.36;
    const parallaxY = camY * 0.14;
    const drawH = VIEW_H + 56;
    const drawW = (bg.width / bg.height) * drawH;
    const startTile = Math.floor(parallaxX / drawW) - 1;

    for (let i = startTile; i <= startTile + 3; i++) {
      const x = Math.round(i * drawW - parallaxX);
      const y = Math.round(-28 - parallaxY);
      ctx.save();
      if (Math.abs(i) % 2 === 1) {
        ctx.translate(x + drawW, y);
        ctx.scale(-1, 1);
        ctx.drawImage(bg, 0, 0, drawW + 2, drawH);
      } else {
        ctx.drawImage(bg, x, y, drawW + 2, drawH);
      }
      ctx.restore();
    }

    // Subtle atmospheric haze layer separating background from crisp foreground platforms
    const haze = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    haze.addColorStop(0, 'rgba(10, 14, 32, 0.25)');
    haze.addColorStop(0.65, 'rgba(12, 16, 36, 0.16)');
    haze.addColorStop(1, 'rgba(6, 9, 20, 0.52)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  private renderPlatforms(ctx: CanvasRenderingContext2D, platforms: Platform[], time: number): void {
    for (const p of platforms) {
      if (p.x < -30 || p.w < 10) continue;

      if (p.kind === 'secret_wall') {
        if (p.revealed) {
          // Faint ghostly outline showing secret wall was dispelled
          ctx.save();
          ctx.strokeStyle = 'rgba(103, 216, 232, 0.28)';
          ctx.setLineDash([6, 6]);
          ctx.strokeRect(p.x, p.y, p.w, p.h);
          ctx.restore();
          continue;
        }
        // Subtle cracked masonry with faint cyan shimmer hint for attentive players
        ctx.fillStyle = '#1b2033';
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.strokeStyle = '#090b14';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(p.x, p.y, p.w, p.h);

        const shimmer = 0.2 + 0.25 * Math.sin(time * 3.2);
        ctx.strokeStyle = `rgba(103, 216, 232, ${shimmer})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(p.x + p.w * 0.5, p.y + 18);
        ctx.lineTo(p.x + p.w * 0.3, p.y + p.h * 0.45);
        ctx.lineTo(p.x + p.w * 0.65, p.y + p.h * 0.72);
        ctx.lineTo(p.x + p.w * 0.45, p.y + p.h - 18);
        ctx.stroke();
        continue;
      }

      if (p.kind === 'oneway') {
        // Hand-inked Thai school corridor / courtyard balcony beam
        const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
        grad.addColorStop(0, '#3a415a');
        grad.addColorStop(0.35, '#252b40');
        grad.addColorStop(1, '#141828');
        ctx.fillStyle = grad;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 5);
        ctx.fill();

        // Top highlight trim & subtle rose/cyan moss tufts
        ctx.fillStyle = 'rgba(176, 190, 224, 0.28)';
        ctx.fillRect(p.x + 4, p.y + 2, p.w - 8, 3);

        ctx.strokeStyle = '#070912';
        ctx.lineWidth = 2.5;
        this.roundRect(ctx, p.x, p.y, p.w, p.h, 5);
        ctx.stroke();

        // Decorative support brackets underneath
        ctx.fillStyle = '#191e30';
        for (let bx = p.x + 22; bx < p.x + p.w - 22; bx += 72) {
          ctx.fillRect(bx, p.y + p.h - 2, 10, 12);
        }
        if (p.mossy) this.drawMossAccents(ctx, p);
        continue;
      }

      // Solid stone / corridor / roof architecture
      const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + Math.min(p.h, 140));
      if (p.kind === 'roof') {
        grad.addColorStop(0, '#44323b');
        grad.addColorStop(0.18, '#282336');
        grad.addColorStop(1, '#101220');
      } else if (p.kind === 'corridor') {
        grad.addColorStop(0, '#363d54');
        grad.addColorStop(0.18, '#22273a');
        grad.addColorStop(1, '#0e111d');
      } else {
        grad.addColorStop(0, '#32394f');
        grad.addColorStop(0.2, '#1e2436');
        grad.addColorStop(1, '#0c0f1b');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(p.x, p.y, p.w, p.h);

      // Stone slab masonry lines
      ctx.strokeStyle = 'rgba(7, 9, 18, 0.55)';
      ctx.lineWidth = 1.5;
      for (let sx = p.x + 64; sx < p.x + p.w - 16; sx += 64) {
        ctx.beginPath();
        ctx.moveTo(sx, p.y);
        ctx.lineTo(sx, p.y + Math.min(28, p.h));
        ctx.stroke();
      }

      // Crisp top cap & hand-inked outline
      ctx.fillStyle = 'rgba(182, 198, 232, 0.22)';
      ctx.fillRect(p.x, p.y, p.w, 4);
      ctx.strokeStyle = '#070912';
      ctx.lineWidth = 3;
      ctx.strokeRect(p.x, p.y, p.w, p.h);

      if (p.mossy) this.drawMossAccents(ctx, p);
    }
  }

  private drawMossAccents(ctx: CanvasRenderingContext2D, p: Platform): void {
    // Deterministic decorative mossy vines & subtle glowing cyan/rose spores along ledges
    const seedStep = 95;
    for (let x = p.x + 28; x < p.x + p.w - 30; x += seedStep) {
      const hash = Math.sin(x * 12.9898 + p.y * 78.233) * 43758.5453;
      const frac = hash - Math.floor(hash);
      if (frac > 0.35) {
        const mw = 20 + frac * 26;
        ctx.fillStyle = '#254e52';
        ctx.beginPath();
        ctx.ellipse(x, p.y + 3, mw * 0.5, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        // Tiny hanging vine tendril
        if (frac > 0.65) {
          ctx.strokeStyle = '#336c6e';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(x - 3, p.y + 4);
          ctx.quadraticCurveTo(x + 4, p.y + 18, x - 2, p.y + 28 + frac * 14);
          ctx.stroke();
        }
        // Subtle bioluminescent petal/bud
        ctx.fillStyle = frac > 0.72 ? 'rgba(232, 127, 168, 0.75)' : 'rgba(103, 216, 232, 0.75)';
        ctx.beginPath();
        ctx.arc(x + 5, p.y - 1, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private renderBarriers(ctx: CanvasRenderingContext2D, zone: ZoneData, time: number): void {
    for (const b of zone.barriers) {
      if (b.broken) continue;
      ctx.save();
      const grad = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y);
      grad.addColorStop(0, 'rgba(14, 8, 28, 0.92)');
      grad.addColorStop(0.5, 'rgba(66, 20, 88, 0.92)');
      grad.addColorStop(1, 'rgba(14, 8, 28, 0.92)');
      ctx.fillStyle = grad;
      ctx.fillRect(b.x, b.y, b.w, b.h);

      // Writhing shadow tendrils & warning sigil
      ctx.strokeStyle = `rgba(218, 92, 185, ${0.55 + 0.3 * Math.sin(time * 5)})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        const sy = b.y + 20 + i * 38;
        ctx.moveTo(b.x + 6, sy);
        ctx.bezierCurveTo(
          b.x + b.w * 0.4,
          sy + Math.sin(time * 4 + i) * 14,
          b.x + b.w * 0.7,
          sy - Math.cos(time * 4 + i) * 14,
          b.x + b.w - 6,
          sy
        );
        ctx.stroke();
      }

      // Center locked emblem (hints at Light Pulse)
      const cy = b.y + b.h / 2;
      ctx.strokeStyle = '#f5c368';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x + b.w / 2, cy, 13 + Math.sin(time * 4) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderBossGate(ctx: CanvasRenderingContext2D, pacing: StagePacingController, zone: ZoneData, time: number): void {
    const x = pacing.gateX;
    const { gateRequiredDefeats } = pacing.spec;
    const glow = 0.6 + Math.sin(time * 3) * 0.15;
    ctx.save();
    const fill = ctx.createLinearGradient(x, 0, x + GATE_WIDTH, 0);
    fill.addColorStop(0, `rgba(103, 216, 232, ${glow})`);
    fill.addColorStop(0.5, 'rgba(12, 34, 58, 0.88)');
    fill.addColorStop(1, `rgba(103, 216, 232, ${glow})`);
    ctx.fillStyle = fill;
    ctx.fillRect(x, 0, GATE_WIDTH, zone.height);

    // One lamp for each mob still to defeat
    for (let i = 0; i < gateRequiredDefeats; i++) {
      ctx.fillStyle = i < pacing.gateDefeats ? '#34d399' : '#3b4a63';
      ctx.beginPath();
      ctx.arc(x + GATE_WIDTH / 2, zone.groundY - 90 - i * 26, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderProps(ctx: CanvasRenderingContext2D, assets: GameAssets, zone: ZoneData, _time: number): void {
    for (const pr of zone.props) {
      const img = assets.images[pr.type];
      const sc = pr.scale ?? 1;
      const w = img.width * sc;
      const h = img.height * sc;
      ctx.save();
      ctx.translate(pr.x, pr.y);
      if (pr.flip) ctx.scale(-1, 1);
      ctx.drawImage(img, -w / 2, -h + 4, w, h);
      ctx.restore();
    }
  }

  private renderShrines(ctx: CanvasRenderingContext2D, assets: GameAssets, zone: ZoneData, time: number): void {
    const img = assets.images.prop_shrine;
    for (const s of zone.shrines) {
      const scale = 0.84;
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.save();
      if (!s.lit) ctx.filter = 'brightness(0.55) saturate(0.5)';
      ctx.drawImage(img, s.x - w / 2, s.y - h + 6, w, h);
      ctx.restore();

      if (s.lit) {
        // Orbiting golden blessing motes
        for (let i = 0; i < 4; i++) {
          const a = time * 1.9 + (i * Math.PI) / 2;
          const ox = s.x + Math.cos(a) * 34;
          const oy = s.y - h * 0.55 + Math.sin(a * 1.5) * 18;
          ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 224, 135, 0.85)' : 'rgba(103, 216, 232, 0.8)';
          ctx.beginPath();
          ctx.arc(ox, oy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  private renderRelics(ctx: CanvasRenderingContext2D, assets: GameAssets, zone: ZoneData, time: number): void {
    const img = assets.images.prop_relic;
    for (const r of zone.relics) {
      const scale = 0.85;
      const w = img.width * scale;
      const h = img.height * scale;
      if (r.collected) {
        // Draw dim pedestal base only (bottom half of relic image)
        ctx.save();
        ctx.filter = 'brightness(0.6)';
        ctx.drawImage(img, 0, img.height * 0.5, img.width, img.height * 0.5, r.x - w / 2, r.y - h * 0.5 + 4, w, h * 0.5);
        ctx.restore();
      } else {
        const bob = Math.sin(time * 3.2) * 5;
        // Pedestal bottom static, floating lantern top bobs!
        ctx.drawImage(img, 0, img.height * 0.5, img.width, img.height * 0.5, r.x - w / 2, r.y - h * 0.5 + 4, w, h * 0.5);
        ctx.drawImage(img, 0, 0, img.width, img.height * 0.5, r.x - w / 2, r.y - h + 4 + bob, w, h * 0.5);
      }
    }
  }

  private renderGlyphs(ctx: CanvasRenderingContext2D, zone: ZoneData, time: number): void {
    for (const g of zone.glyphs) {
      if (g.collected) continue;
      ctx.save();
      const bob = Math.sin(time * 2.8 + g.x) * 6;
      const gy = g.y + bob;
      if (!g.revealed) {
        // Subtle whispering shimmer before Light Pulse reveals it
        const a = 0.22 + 0.16 * Math.sin(time * 4.5);
        ctx.strokeStyle = `rgba(103, 216, 232, ${a})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(g.x, gy, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(232, 127, 168, ${a * 1.4})`;
        ctx.beginPath();
        ctx.arc(g.x, gy, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Fully awakened glowing rose-cyan Memory Echo!
        ctx.translate(g.x, gy);
        ctx.rotate(time * 0.9);
        ctx.strokeStyle = '#67d8e8';
        ctx.lineWidth = 2.2;
        ctx.strokeRect(-14, -14, 28, 28);
        ctx.rotate(Math.PI / 4);
        ctx.strokeStyle = '#e87fa8';
        ctx.strokeRect(-14, -14, 28, 28);

        ctx.fillStyle = '#fff5d8';
        ctx.beginPath();
        ctx.arc(0, 0, 7 + Math.sin(time * 6) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderPortals(ctx: CanvasRenderingContext2D, zone: ZoneData, time: number): void {
    for (const pt of zone.portals) {
      const cx = pt.x + pt.w / 2;
      const cy = pt.y + pt.h / 2;
      const grad = ctx.createRadialGradient(cx, cy, 6, cx, cy, pt.h * 0.65);
      grad.addColorStop(0, `rgba(103, 216, 232, ${0.38 + 0.12 * Math.sin(time * 3)})`);
      grad.addColorStop(0.6, 'rgba(232, 127, 168, 0.14)');
      grad.addColorStop(1, 'rgba(103, 216, 232, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(pt.x - 20, pt.y - 10, pt.w + 40, pt.h + 20);

      // Floating directional chevrons
      ctx.strokeStyle = `rgba(255, 235, 180, ${0.55 + 0.35 * Math.sin(time * 4)})`;
      ctx.lineWidth = 2.2;
      const isRight = pt.x > zone.width / 2;
      const dir = isRight ? 1 : -1;
      const off = Math.sin(time * 4) * 5 * dir;
      ctx.beginPath();
      ctx.moveTo(cx - 6 * dir + off, cy - 12);
      ctx.lineTo(cx + 8 * dir + off, cy);
      ctx.lineTo(cx - 6 * dir + off, cy + 12);
      ctx.stroke();
    }
  }

  private renderPlayer(ctx: CanvasRenderingContext2D, assets: GameAssets, player: Player, time: number): void {
    const img = assets.images.hero;
    const meta = assets.manifest.hero;
    const scale = 0.72;
    const drawW = meta.cellW * scale;
    const drawH = meta.cellH * scale;

    // Dash afterimages (Pink & Sky Blue SKP Spirit shimmer)
    for (let i = 0; i < player.afterimages.length; i++) {
      const af = player.afterimages[i];
      ctx.save();
      ctx.globalAlpha = af.alpha * 0.58;
      ctx.translate(af.x, af.y);
      ctx.scale(af.facing, 1);
      ctx.filter = i % 2 === 0 ? 'brightness(1.45) saturate(1.5)' : 'hue-rotate(25deg) brightness(1.35)';
      ctx.drawImage(
        img,
        af.frame * meta.cellW,
        0,
        meta.cellW,
        meta.cellH,
        -drawW / 2,
        -drawH + 6,
        drawW,
        drawH
      );
      ctx.restore();
    }

    // Invulnerability flicker
    if (player.invulnTimer > 0 && Math.floor(time * 22) % 2 === 0 && player.hurtTimer <= 0) {
      return;
    }

    const frame = player.getSpriteFrame();
    ctx.save();
    ctx.translate(player.cx, player.y + player.h);
    ctx.scale(player.facing * player.squashX, player.squashY);

    // Subtle idle breathing bob
    const breath = player.grounded && Math.abs(player.vx) < 20 ? Math.sin(time * 3.5) * 1.8 : 0;
    if (player.hurtTimer > 0) {
      ctx.filter = 'brightness(2.2) saturate(0.2)';
    } else if (player.characterDef.spriteFilter !== 'none') {
      ctx.filter = player.characterDef.spriteFilter;
    }
    ctx.drawImage(
      img,
      frame * meta.cellW,
      0,
      meta.cellW,
      meta.cellH,
      -drawW / 2,
      -drawH + 7 + breath,
      drawW,
      drawH
    );
    ctx.restore();

    // Sanctuary Aegis Shield visual aura
    if (player.shieldTimer > 0) {
      ctx.save();
      const sPulse = 0.65 + 0.35 * Math.sin(time * 10);
      ctx.strokeStyle = `rgba(94, 234, 212, ${0.85 * sPulse})`;
      ctx.fillStyle = `rgba(56, 189, 248, ${0.14 * sPulse})`;
      ctx.lineWidth = 3;
      this.setGlow(ctx, '#38bdf8', 16);
      ctx.beginPath();
      ctx.arc(player.cx, player.cy, 44 + Math.sin(time * 8) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Extra crisp luminous two-tone SKP Spirit Slash crescent VFX overlay
    if (player.slash.active) {
      const progress = 1 - player.slash.timer / player.slash.duration;
      const alpha = Math.sin(progress * Math.PI);
      ctx.save();
      ctx.translate(player.cx, player.cy);
      if (player.slash.dir === 'left') ctx.scale(-1, 1);
      else if (player.slash.dir === 'up') ctx.rotate(-Math.PI / 2);
      else if (player.slash.dir === 'down') ctx.rotate(Math.PI / 2);

      // Outer radiant pink arc
      ctx.strokeStyle = player.characterDef.primaryColor;
      ctx.globalAlpha = alpha * 0.95;
      ctx.lineWidth = 8.5 * (1 - progress * 0.45);
      this.setGlow(ctx, player.characterDef.primaryColor, 18);
      ctx.beginPath();
      ctx.arc(14, 0, 66, -1.18, 1.18);
      ctx.stroke();

      // Inner luminous sky-blue flame wave
      ctx.strokeStyle = player.characterDef.secondaryColor;
      ctx.globalAlpha = alpha * 0.98;
      ctx.lineWidth = 4.5 * (1 - progress * 0.35);
      this.setGlow(ctx, player.characterDef.secondaryColor, 14);
      ctx.beginPath();
      ctx.arc(18, 0, 56, -1.0, 1.0);
      ctx.stroke();

      // Crisp white-cyan core edge
      ctx.strokeStyle = `rgba(240, 252, 255, ${alpha})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(20, 0, 51, -0.82, 0.82);
      ctx.stroke();
      ctx.restore();
    }
  }

  /** Weak point in world pixels: the model's Socket_Core, or the sprite's chest. */
  public getEnemyCore(e: Enemy): { x: number; y: number } {
    const model = this.drawnModels.get(e.id);
    return model ? { x: model.coreX, y: model.coreY } : { x: e.x + e.w / 2, y: e.y + e.h * 0.45 };
  }

  /** Core marker whose ring grows as the wind-up nears its end, plus the aim line of a locked shot. */
  private drawBossCore(ctx: CanvasRenderingContext2D, boss: Enemy, time: number): void {
    const core = this.getEnemyCore(boss);
    const progress = getTelegraphProgress(boss);
    ctx.save();

    if (boss.lockOn) {
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = progress >= LOCK_ON_FREEZE_AT ? '#ff2a55' : '#fbbf24';
      ctx.lineWidth = progress >= LOCK_ON_FREEZE_AT ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(core.x, core.y);
      ctx.lineTo(boss.lockOn.x, boss.lockOn.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(boss.lockOn.x, boss.lockOn.y, 16, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(core.x, core.y, 8 * (1 + Math.sin(time * 10) * 0.14), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = progress > 0 ? '#fb7185' : '#38bdf8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(core.x, core.y, 19 * (1 + progress * 0.85), 0, Math.PI * 2);
    ctx.stroke();

    // Strike now to parry: a swing, or a beam aimed at the player
    const parryable = boss.aiState === 'telegraph' || (boss.lockOn && isBeamBoss(boss));
    if (parryable && boss.stateTimer <= PARRY_WINDOW_SECONDS) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ecfeff';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(core.x, core.y, 46 + 60 * (boss.stateTimer / PARRY_WINDOW_SECONDS), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderEnemies(ctx: CanvasRenderingContext2D, assets: GameAssets, enemies: Enemy[], time: number, viewX: number): void {
    this.drawnModels.clear();
    for (const e of enemies) {
      if (e.aiState === 'dead') continue;
      const onScreen = e.x + e.w > viewX - 260 && e.x < viewX + VIEW_W + 260;
      if (e.wave) this.drawWaveMobMarker(ctx, e, e.wave);
      if (e.weaknessByPhase) this.drawAnomalyAura(ctx, e, time);
      if (e.wave?.elite) {
        const boss = enemies.find((other) => other.type === 'boss' && other.activated && other.aiState !== 'dead');
        const target = boss ? { enemy: boss, core: this.getEnemyCore(boss) } : null;
        drawEliteEffects(ctx, e, e.wave.elite, ARCHETYPE_ACCENT[e.wave.counterArchetype], target, time);
      }

      ctx.save();
      if (e.hurtFlash > 0) {
        ctx.filter = 'brightness(2.6) contrast(1.2)';
      } else if (e.weaknessByPhase) {
        ctx.filter = ANOMALY_FILTER;
      } else if (e.aiState === 'stunned') {
        ctx.filter = 'brightness(1.35) hue-rotate(-30deg)';
      } else if (e.wave) {
        ctx.filter = e.wave.tint;
      }

      const model = onScreen ? this.enemyModels.draw(ctx, e, time) : null;
      if (model) {
        this.drawnModels.set(e.id, model);
        ctx.restore();
      } else if (e.type === 'husk') {
        const img = assets.images.husk;
        const scale = 0.66 * (e.wave?.elite?.scale ?? 1);
        const dw = img.width * scale;
        const dh = img.height * scale;
        const bob = e.aiState === 'patrol' ? Math.abs(Math.sin(e.animTimer * 6)) * 5 : 0;
        const lean = e.aiState === 'telegraph' ? -0.18 : e.aiState === 'attack' ? 0.24 : Math.sin(e.animTimer * 6) * 0.05;
        const sx = e.aiState === 'telegraph' ? 1.08 : e.aiState === 'attack' ? 1.16 : 1;
        const sy = e.aiState === 'telegraph' ? 1.1 : e.aiState === 'attack' ? 0.9 : 1;

        ctx.translate(e.x + e.w / 2, e.y + e.h - bob);
        // Husk sprite faces left naturally -> flip when facing right
        ctx.scale(-e.facing * sx, sy);
        ctx.rotate(lean);
        ctx.drawImage(img, -dw / 2, -dh + 6, dw, dh);
        ctx.restore();
      } else if (e.type === 'wraith') {
        const img = assets.images.wraith;
        const meta = assets.manifest.wraith;
        const scale = 0.66 * (e.wave?.elite?.scale ?? 1);
        const dw = meta.cellW * scale;
        const dh = meta.cellH * scale;
        let frame = Math.floor(e.animTimer * 4) % 2;
        if (e.aiState === 'telegraph') frame = 2;
        else if (e.aiState === 'attack') frame = 3;
        const hover = Math.sin(time * 3.2 + e.x * 0.01) * 7;

        ctx.translate(e.x + e.w / 2, e.y + e.h / 2 + hover);
        ctx.scale(e.facing, 1);
        ctx.drawImage(img, frame * meta.cellW, 0, meta.cellW, meta.cellH, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
      } else if (e.type === 'boss') {
        const customImg = e.bossSpriteKey ? assets.images[e.bossSpriteKey] : undefined;
        if (customImg) {
          const dh = 215;
          const dw = (customImg.width / customImg.height) * dh;
          const hover = e.bossVariant === 4 || e.bossVariant === 6 ? Math.sin(time * 3.5) * 10 : Math.abs(Math.sin(e.animTimer * 4)) * 4;
          const lean = e.aiState === 'telegraph' || e.aiState === 'bell_cast' ? -0.14 : e.aiState === 'attack' ? 0.18 : 0;
          const sx = e.aiState === 'telegraph' ? 1.07 : e.aiState === 'attack' ? 1.12 : 1;
          const sy = e.aiState === 'telegraph' ? 1.08 : e.aiState === 'attack' ? 0.92 : 1;

          ctx.translate(e.x + e.w / 2, e.y + e.h - hover);
          ctx.scale(-e.facing * sx, sy);
          ctx.rotate(lean);
          ctx.drawImage(customImg, -dw / 2, -dh + 12, dw, dh);
          ctx.restore();
        } else {
          if (e.hurtFlash <= 0 && e.aiState !== 'stunned' && !e.weaknessByPhase && e.bossTint && e.bossTint !== 'none') {
            ctx.filter = e.bossTint;
          }
          const img = assets.images.boss;
          const meta = assets.manifest.boss;
          const scale = 0.92;
          const dw = meta.cellW * scale;
          const dh = meta.cellH * scale;
          let frame = 0;
          if (e.aiState === 'telegraph' || e.aiState === 'bell_cast' || e.aiState === 'leap') frame = 1;
          else if (e.aiState === 'attack') frame = 2;
          else if (e.aiState === 'stunned') frame = 3;

          ctx.translate(e.x + e.w / 2, e.y + e.h);
          ctx.scale(e.facing, 1);
          ctx.drawImage(img, frame * meta.cellW, 0, meta.cellW, meta.cellH, -dw / 2, -dh + 8, dw, dh);
          ctx.restore();
        }
      }

      if (e.type === 'boss' && e.activated) this.drawBossCore(ctx, e, time);

      const labelY = model ? Math.min(model.top, e.y) : e.y;
      const cue = getTelegraphCue(e);
      if (e.wave && !cue) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = '700 12px system-ui, sans-serif';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(8, 10, 20, 0.85)';
        ctx.strokeText(e.wave.variantName, e.x + e.w / 2, labelY - 20);
        ctx.fillStyle = ARCHETYPE_ACCENT[e.wave.counterArchetype];
        ctx.fillText(e.wave.variantName, e.x + e.w / 2, labelY - 20);
        ctx.restore();
      }
      if (cue) {
        this.drawTelegraphWarning(ctx, e.x + e.w / 2, labelY - cue.offsetY, time, cue.color);
        if (cue.coreVulnerable) {
          // Golden hint ring showing boss is vulnerable to Light Pulse!
          ctx.save();
          ctx.strokeStyle = `rgba(245, 195, 104, ${0.4 + 0.4 * Math.sin(time * 16)})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          const core = this.getEnemyCore(e);
          ctx.arc(core.x, core.y, 78 + Math.sin(time * 12) * 8, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      } else if (e.type === 'boss' && e.aiState === 'stunned') {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f5c368';
        ctx.font = '600 15px Cinzel, serif';
        ctx.fillText('STAGGERED!', e.x + e.w / 2, labelY - 12);
        ctx.restore();
      }

      // Stunned orbiting stars & non-boss enemy health pips
      if (e.aiState === 'stunned' && e.type !== 'boss') {
        ctx.save();
        for (let i = 0; i < 3; i++) {
          const a = time * 6 + (i * Math.PI * 2) / 3;
          ctx.fillStyle = '#f5c368';
          ctx.beginPath();
          ctx.arc(e.x + e.w / 2 + Math.cos(a) * 24, e.y - 10 + Math.sin(a) * 6, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      if (e.type !== 'boss' && e.hp < e.maxHp) {
        const bw = 46;
        const bx = e.x + e.w / 2 - bw / 2;
        const by = e.y - 12;
        ctx.fillStyle = 'rgba(8, 10, 20, 0.75)';
        ctx.fillRect(bx, by, bw, 5);
        ctx.fillStyle = '#e87fa8';
        ctx.fillRect(bx + 1, by + 1, (bw - 2) * (e.hp / e.maxHp), 3);
      }
    }
  }

  /** Violet smoke behind the Echo Anomaly, inside a ring in the colour of its current weakness. */
  private drawAnomalyAura(ctx: CanvasRenderingContext2D, boss: Enemy, time: number): void {
    const x = boss.x + boss.w / 2;
    const y = boss.y + boss.h * 0.4;
    const weakness = getCurrentWeakness(boss);
    const radius = 170 + Math.sin(time * 3) * 12;
    const glow = ctx.createRadialGradient(x, y, 20, x, y, radius);
    glow.addColorStop(0, 'rgba(168, 85, 247, 0.75)');
    glow.addColorStop(0.6, 'rgba(88, 28, 135, 0.42)');
    glow.addColorStop(1, 'rgba(88, 28, 135, 0)');
    ctx.save();
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    if (weakness) {
      ctx.strokeStyle = ARCHETYPE_ACCENT[weakness];
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.7;
      ctx.setLineDash([26, 18]);
      ctx.lineDashOffset = -time * 60;
      ctx.beginPath();
      ctx.arc(x, y, 138, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** A ring in the colour of the archetype that hurts this mob most. */
  private drawWaveMobMarker(ctx: CanvasRenderingContext2D, mob: Enemy, wave: StageMobSpawnSpec): void {
    const x = mob.x + mob.w / 2;
    const y = mob.y + mob.h + 2;
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = ARCHETYPE_ACCENT[wave.counterArchetype];
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y, 40, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.22;
    ctx.fill();
    if (mob.exposedTimer) {
      // Exposed: heavy hits hurt it more
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = '#fde047';
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.ellipse(x, y, 50, 14, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawTelegraphWarning(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, color: string): void {
    ctx.save();
    const s = 1 + Math.sin(time * 22) * 0.25;
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(0, 14);
    ctx.moveTo(-14, 0);
    ctx.lineTo(14, 0);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderProjectiles(ctx: CanvasRenderingContext2D, projectiles: Projectile[]): void {
    for (const pr of projectiles) {
      ctx.save();
      this.setGlow(ctx, pr.color, 16);
      ctx.fillStyle = pr.color;
      if (this.reducedEffects) {
        // A flat halo keeps shots as easy to see as their glow does
        ctx.globalAlpha = 0.3;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.radius * 1.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderPulseWaves(ctx: CanvasRenderingContext2D, waves: PulseWave[]): void {
    for (const w of waves) {
      ctx.save();
      // Outer Pink SKP Spirit pulse wave
      ctx.strokeStyle = `rgba(255, 114, 192, ${w.alpha})`;
      ctx.lineWidth = 7 * w.alpha;
      this.setGlow(ctx, '#ff63b8', 24);
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Inner Sky-Blue pulse wave
      ctx.strokeStyle = `rgba(98, 232, 255, ${w.alpha * 0.92})`;
      ctx.lineWidth = 3.5 * w.alpha;
      this.setGlow(ctx, '#5ce1ff', 18);
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius * 0.85, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle rose-cyan translucent inner wash
      const grad = ctx.createRadialGradient(w.x, w.y, w.radius * 0.55, w.x, w.y, w.radius);
      grad.addColorStop(0, 'rgba(98, 232, 255, 0)');
      grad.addColorStop(0.75, `rgba(255, 114, 192, ${w.alpha * 0.14})`);
      grad.addColorStop(1, 'rgba(98, 232, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
    for (const p of particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      if (p.glow) this.setGlow(ctx, p.color, 10);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * a), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private collectLights(data: RenderContextData): LightSource[] {
    const lights: LightSource[] = [];
    const lp = data.player.lanternPos;
    const pulseBoost = data.player.pulseGlowTimer > 0 ? 1 + (data.player.pulseGlowTimer / 1.8) * 0.65 : 1;

    // The SKP Spirit's Pink & Sky-Blue magical lantern & spirit flame glow
    lights.push({
      x: lp.x,
      y: lp.y,
      radius: 265 * pulseBoost,
      intensity: 0.98,
      color: '255, 128, 200',
      flicker: 0.035,
    });
    lights.push({
      x: lp.x,
      y: lp.y,
      radius: 145 * pulseBoost,
      intensity: 0.86,
      color: '104, 230, 255',
      flicker: 0.025,
    });
    // Spirit head flame aura
    lights.push({
      x: data.player.cx,
      y: data.player.y + 4,
      radius: 105,
      intensity: 0.62,
      color: '140, 224, 255',
      flicker: 0.04,
    });

    // Shrines
    for (const s of data.zone.shrines) {
      lights.push({
        x: s.x,
        y: s.y - 105,
        radius: s.lit ? 240 : 95,
        intensity: s.lit ? 0.95 : 0.45,
        color: s.lit ? '255, 205, 118' : '120, 175, 210',
        flicker: 0.03,
      });
    }

    // Lamp Posts
    for (const pr of data.zone.props) {
      if (pr.type === 'prop_lamp') {
        lights.push({
          x: pr.x,
          y: pr.y - 165 * (pr.scale ?? 1),
          radius: 175,
          intensity: 0.82,
          color: '255, 196, 110',
          flicker: 0.025,
        });
      }
    }

    // Relics
    for (const r of data.zone.relics) {
      if (!r.collected) {
        lights.push({
          x: r.x,
          y: r.y - 105,
          radius: 210,
          intensity: 0.92,
          color: '240, 152, 204',
          flicker: 0.04,
        });
      }
    }

    // Memory Glyphs
    for (const g of data.zone.glyphs) {
      if (!g.collected) {
        lights.push({
          x: g.x,
          y: g.y,
          radius: g.revealed ? 150 : 65,
          intensity: g.revealed ? 0.85 : 0.4,
          color: '103, 216, 232',
        });
      }
    }

    // Enemy & Boss atmospheric glows
    for (const e of data.enemies) {
      if (e.aiState === 'dead') continue;
      const model = this.drawnModels.get(e.id);
      if (e.type === 'boss') {
        lights.push({
          x: model?.coreX ?? e.x + e.w / 2,
          y: model?.coreY ?? e.y + e.h * 0.4,
          radius: e.aiState === 'telegraph' ? 250 : 180,
          intensity: 0.78,
          color: e.aiState === 'stunned' ? '245, 195, 104' : '192, 92, 224',
          flicker: 0.04,
        });
      } else {
        lights.push({
          x: model?.coreX ?? e.x + e.w / 2,
          y: model?.coreY ?? e.y + e.h * 0.35,
          radius: e.aiState === 'telegraph' ? 120 : 80,
          intensity: 0.55,
          color: e.type === 'husk' ? '235, 76, 134' : '152, 116, 245',
        });
      }
    }

    // Active pulse waves illuminate everything in radiant Pink & Sky-Blue!
    for (const w of data.pulseWaves) {
      lights.push({
        x: w.x,
        y: w.y,
        radius: Math.max(85, w.radius + 75),
        intensity: w.alpha * 0.96,
        color: '255, 138, 210',
      });
      lights.push({
        x: w.x,
        y: w.y,
        radius: Math.max(60, w.radius * 0.78),
        intensity: w.alpha * 0.85,
        color: '102, 232, 255',
      });
    }

    return lights;
  }

  private renderHUD(ctx: CanvasRenderingContext2D, assets: GameAssets, data: RenderContextData): void {
    const p = data.player;
    ctx.save();

    // Top-left Gothic SKP Spirit Portrait, Crest, Health Vessels & Pink-Blue Lantern Bar
    const baseX = 24;
    const baseY = 20;
    const portR = 30;
    const portCx = baseX + portR + 2;
    const portCy = baseY + portR + 2;

    // Glowing Pink-Sky-Blue halo behind portrait
    const halo = ctx.createRadialGradient(portCx, portCy, 10, portCx, portCy, portR + 10);
    halo.addColorStop(0, 'rgba(98, 232, 255, 0.35)');
    halo.addColorStop(0.65, 'rgba(255, 114, 192, 0.25)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(portCx, portCy, portR + 10, 0, Math.PI * 2);
    ctx.fill();

    // SKP Spirit Portrait Medallion
    ctx.fillStyle = 'rgba(10, 14, 28, 0.85)';
    ctx.beginPath();
    ctx.arc(portCx, portCy, portR, 0, Math.PI * 2);
    ctx.fill();
    if (assets.images.hud_skp_portrait) {
      ctx.drawImage(assets.images.hud_skp_portrait, portCx - portR + 2, portCy - portR + 2, (portR - 2) * 2, (portR - 2) * 2);
    }
    const ringGrad = ctx.createLinearGradient(portCx - portR, portCy - portR, portCx + portR, portCy + portR);
    ringGrad.addColorStop(0, '#62e8ff');
    ringGrad.addColorStop(0.5, '#f5c368');
    ringGrad.addColorStop(1, '#ff72c0');
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(portCx, portCy, portR, 0, Math.PI * 2);
    ctx.stroke();

    // Miniature golden SKP Shield Crest badge pinned at bottom-right of portrait
    if (assets.images.hud_skp_crest) {
      const crR = 13;
      const crX = portCx + 21;
      const crY = portCy + 20;
      ctx.drawImage(assets.images.hud_skp_crest, crX - crR, crY - crR, crR * 2, crR * 2);
      ctx.strokeStyle = '#f5c368';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(crX, crY, crR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Sculpted Health Vessels (SKP Pink-to-Sky-Blue spirit crystals, 20 HP each)
    const vessels = Math.ceil(p.maxHp / HP_PER_VESSEL);
    for (let i = 0; i < vessels; i++) {
      const vx = baseX + 86 + i * 32;
      const vy = baseY + 18;
      const fill = Math.min(1, Math.max(0, p.hp / HP_PER_VESSEL - i));
      const filled = fill > 0;
      ctx.save();
      ctx.translate(vx, vy);
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.bezierCurveTo(11, -6, 11, 8, 0, 14);
      ctx.bezierCurveTo(-11, 8, -11, -6, 0, -12);
      ctx.closePath();
      ctx.fillStyle = 'rgba(12, 16, 30, 0.74)';
      ctx.fill();
      if (filled) {
        ctx.save();
        ctx.clip();
        const hg = ctx.createLinearGradient(-8, -12, 8, 14);
        hg.addColorStop(0, '#72eeff');
        hg.addColorStop(0.5, '#ff7bc4');
        hg.addColorStop(1, '#b83c82');
        ctx.fillStyle = hg;
        ctx.fillRect(-12, 14 - 26 * fill, 24, 26 * fill);
        ctx.restore();
        ctx.shadowColor = 'rgba(255, 114, 192, 0.7)';
        ctx.shadowBlur = 10;
      }
      ctx.strokeStyle = filled ? '#f5c368' : 'rgba(150, 162, 192, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fdf0d0';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(String(Math.ceil(p.hp)), baseX + 72 + vessels * 32, baseY + 24);

    // Pink-Blue Lantern Energy Bar + Lantern Icon underneath vessels
    const eFrac = p.energy / p.maxEnergy;
    const barX = baseX + 94;
    const barY = baseY + 42;
    const barW = 152;
    const barH = 10;

    if (assets.images.hud_skp_lantern) {
      const lR = 11;
      ctx.drawImage(assets.images.hud_skp_lantern, barX - 24, barY + barH / 2 - lR, lR * 2, lR * 2);
      ctx.strokeStyle = 'rgba(245, 195, 104, 0.7)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(barX - 13, barY + barH / 2, lR, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(10, 14, 28, 0.84)';
    this.roundRect(ctx, barX, barY, barW, barH, 5);
    ctx.fill();
    const eg = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    eg.addColorStop(0, '#5ce1ff');
    eg.addColorStop(0.52, '#ff72c0');
    eg.addColorStop(1, '#ffd6ee');
    ctx.fillStyle = eg;
    this.roundRect(ctx, barX + 1, barY + 1, Math.max(0, (barW - 2) * eFrac), barH - 2, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 195, 104, 0.6)';
    ctx.lineWidth = 1.2;
    this.roundRect(ctx, barX, barY, barW, barH, 5);
    ctx.stroke();

    // Ability badges
    ctx.font = '600 11px Cinzel, serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = p.energy >= p.characterDef.pulseCost ? p.characterDef.primaryColor : 'rgba(180,190,210,0.45)';
    ctx.fillText(`[K] ${p.characterDef.skillName.toUpperCase()}`, barX, barY + 25);
    if (p.hasDash) {
      ctx.fillStyle = p.dashCooldown <= 0 ? '#62e8ff' : 'rgba(180,190,210,0.45)';
      ctx.fillText('[L/SHIFT] DASH', barX + 165, barY + 25);
    }

    const boss = data.enemies.find((e) => e.type === 'boss' && e.activated && e.aiState !== 'dead');
    // The boss HUD and the touch buttons have their own cooldown display
    if (!boss && !data.touch) {
      ECHO_ART_ORDER.forEach((tag, i) => {
        const { shortLabel, isReady, remainingSec } = data.echoArts.slots[tag];
        ctx.fillStyle = isReady ? ARCHETYPE_ACCENT[tag] : 'rgba(180,190,210,0.45)';
        ctx.fillText(`[${ECHO_ART_KEY[tag]}] ${isReady ? shortLabel : `${remainingSec.toFixed(1)}s`}`, barX + i * 74, barY + 43);
      });
    }

    // Top-right Memory Echoes & Zone name indicator (offset neatly left of mobile utility buttons)
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(232, 236, 248, 0.88)';
    ctx.font = '600 14px Cinzel, serif';
    // Long zone names would run into the boss HUD
    // On phones the archetype buttons take this corner
    const cornerTaken = data.compact && data.touch && (boss !== undefined || data.pacing.phase === 'gate');
    if (!boss && !cornerTaken) ctx.fillText(data.zone.name.toUpperCase(), VIEW_W - 118, 36, TOP_RIGHT_MAX_W);

    ctx.fillStyle = '#67d8e8';
    ctx.font = '15px "Cormorant Garamond", serif';
    if (!cornerTaken) {
      ctx.fillText(
        `Echoes Awakened: ${data.memoriesCollected} / ${data.totalMemories}   •   [P] Pause   •   [M] ${data.muted ? 'Muted' : 'Audio'}`,
        VIEW_W - 118,
        57,
        TOP_RIGHT_MAX_W
      );
    }

    // Zone arrival atmospheric nameplate banner
    if (data.zoneBannerTimer > 0 && !boss) {
      const a = Math.min(1, data.zoneBannerTimer * 1.4, (3.2 - data.zoneBannerTimer) * 2.2);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fdf2d8';
      ctx.font = '600 30px Cinzel, serif';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 14;
      ctx.fillText(data.zone.name.toUpperCase(), VIEW_W / 2, 134);
      ctx.shadowBlur = 0;

      ctx.strokeStyle = 'rgba(245, 195, 104, 0.6)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(VIEW_W / 2 - 190, 146);
      ctx.lineTo(VIEW_W / 2 + 190, 146);
      ctx.stroke();

      ctx.fillStyle = '#e8a6c4';
      ctx.font = 'italic 19px "Cormorant Garamond", serif';
      ctx.fillText(data.zone.subtitle, VIEW_W / 2, 170);
      ctx.restore();
    }

    // Contextual interact prompt near Shrine / Portal / Relic
    if (data.nearbyPrompt && data.state === 'PLAYING') {
      const pw = Math.max(220, ctx.measureText(data.nearbyPrompt).width + 58);
      ctx.fillStyle = 'rgba(8, 12, 26, 0.82)';
      this.roundRect(ctx, VIEW_W / 2 - pw / 2, VIEW_H - 92, pw, 36, 18);
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 195, 104, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fdf0d0';
      ctx.font = '600 15px Cinzel, serif';
      ctx.fillText(data.nearbyPrompt, VIEW_W / 2, VIEW_H - 69);
    }

    // Lore / Relic Toast Popup
    if (data.toast) {
      const a = Math.min(1, data.toast.timer * 2, (data.toast.maxTimer - data.toast.timer) * 3.2);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      const tw = 640;
      const th = 92;
      const tx = VIEW_W / 2 - tw / 2;
      // Below the boss HUD while it shows
      const ty = boss ? getBossHudBottom(data) + 4 : 192;
      ctx.fillStyle = 'rgba(7, 10, 22, 0.88)';
      this.roundRect(ctx, tx, ty, tw, th, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(103, 216, 232, 0.6)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#f5c368';
      ctx.font = '600 17px Cinzel, serif';
      ctx.fillText(data.toast.title.toUpperCase(), VIEW_W / 2, ty + 30);
      ctx.fillStyle = '#e7edf8';
      ctx.font = 'italic 18px "Cormorant Garamond", serif';
      ctx.fillText(data.toast.body, VIEW_W / 2, ty + 62);
      ctx.restore();
    }

    renderBossHud(ctx, VIEW_W, VIEW_H, boss, data);

    ctx.restore();
  }

  private renderPauseOverlay(ctx: CanvasRenderingContext2D, { muted, buffs, compact, gauntlet }: RenderContextData): void {
    ctx.fillStyle = 'rgba(5, 7, 16, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (buffs.entries.length > 0) {
      // The panel needs a phone's whole width, and the card lists keyboard keys
      if (!compact) this.renderControlsCard(ctx, 320);
      renderEchoBuffPanel(ctx, buffs, compact);
    } else {
      this.renderControlsCard(ctx);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fdf3dc';
    ctx.font = '700 40px Cinzel, serif';
    ctx.fillText('PAUSED', VIEW_W / 2, 168);
    if (gauntlet && gauntlet.boons.picked.length > 0) {
      // Covers the boss bars behind the text
      ctx.fillStyle = 'rgba(2, 6, 23, 0.94)';
      ctx.fillRect(130, 56, VIEW_W - 260, 68);
      ctx.fillStyle = '#e0f2fe';
      ctx.font = '700 20px system-ui, sans-serif';
      ctx.fillText(`BOONS: ${gauntlet.boons.picked.map((boon) => boon.title).join(' + ')}`, VIEW_W / 2, 82);
      ctx.fillStyle = '#7dd3fc';
      ctx.font = '600 18px system-ui, sans-serif';
      const effects = describeBoonEffects(buffs.boonTotal).map((effect) => effect.text);
      ctx.fillText(effects.join(' • '), VIEW_W / 2, 110, VIEW_W - 290);
    }
    // The touch buttons for these cover the hint on phones
    if (compact) return;
    ctx.fillStyle = '#f5c368';
    ctx.font = '18px Cinzel, serif';
    ctx.fillText(
      `[ESC / P] Resume   •   [R] ${gauntlet ? 'Leave Gauntlet' : 'Restart Journey'}   •   [M] ${muted ? 'Unmute' : 'Mute'} Audio`,
      VIEW_W / 2,
      VIEW_H - 90
    );
  }

  private renderGameOverOverlay(ctx: CanvasRenderingContext2D, time: number): void {
    ctx.fillStyle = 'rgba(6, 5, 14, 0.82)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e87fa8';
    ctx.font = '700 46px Cinzel, serif';
    ctx.fillText('THE LANTERN FADES', VIEW_W / 2, VIEW_H / 2 - 42);

    ctx.fillStyle = '#d8dfef';
    ctx.font = 'italic 22px "Cormorant Garamond", serif';
    ctx.fillText('Yet the sacred shrine remembers your flame.', VIEW_W / 2, VIEW_H / 2 + 4);

    const p = 0.7 + 0.3 * Math.sin(time * 3.5);
    ctx.fillStyle = `rgba(245, 195, 104, ${p})`;
    ctx.font = '600 19px Cinzel, serif';
    ctx.fillText('TAP  OR  PRESS  ENTER  TO  AWAKEN  AT  LAST  SHRINE', VIEW_W / 2, VIEW_H / 2 + 68);
  }

  private renderVictoryOverlay(ctx: CanvasRenderingContext2D, data: RenderContextData): void {
    ctx.fillStyle = 'rgba(8, 11, 26, 0.82)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    this.lighting.renderAmbientMotes(ctx, data.time * 40);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5c368';
    ctx.font = '600 18px Cinzel, serif';
    ctx.fillText('DAWN BREAKS OVER SUANKULARB', VIEW_W / 2, 188);

    ctx.shadowColor = 'rgba(245, 195, 104, 0.55)';
    ctx.shadowBlur = 20;
    ctx.fillStyle = '#fff6e4';
    ctx.font = '700 48px Cinzel, serif';
    ctx.fillText('THE SILENCE IS BROKEN', VIEW_W / 2, 246);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#e4ebf8';
    ctx.font = 'italic 23px "Cormorant Garamond", serif';
    ctx.fillText('The Warden bows beneath your lantern’s warmth, and the forgotten halls breathe again.', VIEW_W / 2, 304);

    const mins = Math.floor(data.playTime / 60);
    const secs = Math.floor(data.playTime % 60)
      .toString()
      .padStart(2, '0');

    ctx.fillStyle = 'rgba(14, 19, 38, 0.85)';
    this.roundRect(ctx, VIEW_W / 2 - 260, 344, 520, 128, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 195, 104, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.font = '600 18px Cinzel, serif';
    ctx.fillStyle = '#67d8e8';
    ctx.fillText(`Journey Time:  ${mins}:${secs}`, VIEW_W / 2, 386);
    ctx.fillStyle = '#e87fa8';
    ctx.fillText(`Memory Echoes Awakened:  ${data.memoriesCollected} / ${data.totalMemories}`, VIEW_W / 2, 420);
    ctx.fillStyle = '#f5c368';
    ctx.fillText(`Sacred Shrines Kindled:  ${data.shrinesLit} / ${data.totalShrines}   •   Hero: ${data.player.characterDef.name}`, VIEW_W / 2, 454);

    ctx.fillStyle = '#fdf3dc';
    ctx.font = '600 19px Cinzel, serif';
    ctx.fillText('TAP  OR  PRESS  ENTER  TO  PLAY  AGAIN', VIEW_W / 2, 548);
  }

  private renderVignette(ctx: CanvasRenderingContext2D, strength: number): void {
    const grad = ctx.createRadialGradient(
      VIEW_W / 2,
      VIEW_H / 2,
      VIEW_H * 0.32,
      VIEW_W / 2,
      VIEW_H / 2,
      VIEW_W * 0.68
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(3, 5, 14, ${strength})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
