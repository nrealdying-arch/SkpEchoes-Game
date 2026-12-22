import { GameAssets, loadAllAssets } from './assets';
import { SoundEngine, type AudioChannel } from './audio';
import {
  AEGIS_PULSE_HEAL,
  PLAYER_DAMAGE,
  WAVE_COUNTER_MULTIPLIER,
  WAVE_DEFEAT_STAGGER,
  WAVE_MOB_HP,
  WAVE_SPLASH_FINISHER_MULTIPLIER,
  WAVE_SPLASH_RADIUS,
  WAVE_SPLASH_RATIO,
} from './config/damage.config';
import {
  CHARACTER_ARCHETYPE,
  DEFLECT_STAGGER,
  HAZARD_DODGE_STAGGER,
  PARRY_GUARD_SECONDS,
  PARRY_RECOVER_SECONDS,
  PARRY_STAGGER,
  PERFECT_DODGE_STAGGER,
  STAGGER_PER_HIT,
} from './config/bosses.config';
import { GAUNTLET_HEAL_RATIO, GAUNTLET_MODE_ID, GAUNTLET_MODIFIERS } from './config/gauntlet.config';
import { getBossDisplayName, STAGE_ARENA_GIMMICKS, type ArchetypeTag, type StageId } from './config/monsters.config';
import { getEliteAura, hitWaveMob, relayExposed } from './game/eliteMobs';
import { EchoArtsController, getEchoArtDamage, PIXELS_PER_UNIT } from './game/echoArts';
import { EchoRipples } from './game/echoRipples';
import { ResonanceGauge } from './game/resonanceGauge';
import { ArchetypeStance } from './game/archetypeStance';
import { ArenaGimmick } from './game/arenaGimmick';
import {
  applyStagger,
  distanceToSegment,
  getBossPacing,
  getCurrentWeakness,
  getEnemyAction,
  getStaggeredDamage,
  isBeamBoss,
  getStaggerResistance,
  pulseStagger,
  updateLockOn,
  updateStaggerResist,
} from './game/bossStateMachine';
import { evaluateBadges, getBoonCards, STAGE_FINISHER_GOAL } from './game/boonAndBadges';
import { BEAM_RADIUS, CombatEffects } from './game/combatEffects';
import { ComboChain } from './game/comboChain';
import { EchoBuffs, type EchoBuffEntry } from './game/echoBuffs';
import { GauntletRecords } from './game/gauntletRecords';
import { GauntletRun, type GauntletOptions, type GauntletSummary } from './game/echoGauntlet';
import { countSwitches, createStageStats, getStageParSeconds, getStageRank, type StageClearSummary } from './game/stageStats';
import { GATE_WIDTH, getArenaEntranceX, StagePacingController } from './game/stagePacing';
import { WaveMobManager } from './game/waveMobManager';
import { InputState, Player } from './player';
import { GameRenderer, VIEW_H, VIEW_W } from './renderer';
import {
  FULL_EFFECTS,
  prefersReducedEffects,
  REDUCED_EFFECTS,
  REDUCED_EFFECTS_STORAGE_KEY,
} from './config/effects.config';
import { readPreference, savePreference } from './preferences';
import { MobileTouchControls } from './touchControls';
import {
  ALL_ZONES,
  CHARACTER_DEFS,
  CHARACTER_ORDER,
  CharacterId,
  Enemy,
  EnemySpawn,
  FloatingToast,
  GameState,
  Particle,
  Projectile,
  PulseWave,
  Rect,
  ZoneData,
  ZoneId,
} from './types';
import { ARCHETYPE_ORDER, hitTestBossHud, sliderLevelAt, type BossHudHit } from './ui/bossHudOverlay';
import { hitTestBoonDraft } from './ui/boonDraftOverlay';
import { hitTestEchoBuffPanel, type EchoBuffHit } from './ui/echoBuffPanel';
import { hitTestGauntletResult, type GauntletResultAction } from './ui/gauntletResultCard';
import { hitTestGauntletSetup, hitTestGauntletTitleButton, type GauntletSetupHit } from './ui/gauntletSetupScreen';
import { hitTestStageClearCard, type StageClearAction } from './ui/stageClearCard';
import { toCardPoint } from './ui/cardScale';
import { createWorld } from './world';

/** A boss behind its gate can't be hurt yet. */
function isAsleep(e: Enemy): boolean {
  return e.type === 'boss' && !e.activated;
}

/** Keys pressed in a form field, or while composing text, are not for the game. */
function isTyping(e: KeyboardEvent): boolean {
  if (e.isComposing) return true;
  const target = e.target;
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** Share of ranged boss attacks that are a locked shot instead of the boss's own pattern. */
const LOCK_ON_CHANCE = 0.5;
const LOCK_ON_ORB_SPEED = 460;
/** Boss shots leave a shorter grace period than touching an enemy. */
const SHOT_INVULN_SECONDS = 0.55;
const PERFECT_DODGE_FREEZE_SECONDS = 0.065;
const PARRY_FREEZE_SECONDS = 0.12;
const DEFLECTED_SHOT_SPEED = 760;
const ECHO_ART_KEYS: Record<string, ArchetypeTag> = { KeyU: 'scan', KeyI: 'mobility', KeyO: 'heavy' };
const CAMPAIGN_START = { x: 160, y: 620 };
const STAGE_CLEAR_DELAY_SECONDS = 1.5;
/** Keeps attack presses from the end of the fight from choosing a button on the stage clear card. */
const STAGE_CLEAR_INPUT_LOCK_MS = 450;
/** Time to take in the arena before a gauntlet boss first acts. */
const GAUNTLET_OPENING_SECONDS = 1.6;
/** Marks a swing or shot whose splash is already spent, in its set of hit ids. */
const SPLASH_SPENT = 'splash';
/** Wave mobs walk up to the player and pace around within this distance. */
const WAVE_PACING_DISTANCE = 180;
/** F1 to F9 start that stage while developing, or with ?test in the address. */
const STAGE_KEYS_ENABLED = import.meta.env.DEV || new URLSearchParams(location.search).has('test');

export class Game {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new GameRenderer();
  private audio = new SoundEngine();
  private assets: GameAssets | null = null;

  private state: GameState = 'LOADING';
  private loadProgress = 0;
  private time = 0;
  private playTime = 0;
  private lastFrame = 0;

  // Character selection & Intro state
  private selectedCharacter: CharacterId = 'spirit';
  private introSlide = 0;
  private introTimer = 0;
  private showControls = false;

  // World & entities
  private world: Record<ZoneId, ZoneData> = createWorld();
  private currentZoneId: ZoneId = 'zone1';
  private player = new Player();
  private enemiesByZone: Record<ZoneId, Enemy[]> = {
    zone1: [],
    zone2: [],
    zone3: [],
    zone4: [],
    zone5: [],
    zone6: [],
    zone7: [],
    zone8: [],
    zone9: [],
  };
  private defeatedBosses = new Set<string>();
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private pulseWaves: PulseWave[] = [];
  private effects = new CombatEffects();
  private ripples = new EchoRipples();
  private echoArts = new EchoArtsController();
  private resonance = new ResonanceGauge();
  /** Waits here while a hit briefly freezes the game, so quick presses are not lost. */
  private queuedArt: ArchetypeTag | null = null;
  private buffs = new EchoBuffs();
  private stance = new ArchetypeStance(this.buffs);
  private arena = new ArenaGimmick(this.buffs);
  private combo = new ComboChain(this.buffs);
  private waveMobs = new WaveMobManager();
  private pacing = new StagePacingController();
  /** The canvas is at most 440px tall. The same limits as the compact touch controls in styles.css. */
  private smallScreen = matchMedia('(max-width: 782px), (max-height: 440px)');
  private stageStats = createStageStats();
  private stageClear: StageClearSummary | null = null;
  private stageClearShownAt = 0;

  // Echo Gauntlet
  private gauntletOptions: GauntletOptions = { modifier: GAUNTLET_MODIFIERS[0], anomaly: true };
  private gauntletRecords = new GauntletRecords();
  /** The run in progress; null during the campaign. */
  private gauntlet: GauntletRun | null = null;
  private gauntletSummary: GauntletSummary | null = null;
  private gauntletResultShownAt = 0;
  private boonDraftShownAt = 0;
  /** The Echo Anomaly's weakness the player was last told about. */
  private announcedWeakness: ArchetypeTag | undefined;

  // Camera & feel
  private camX = 0;
  private camY = 0;
  private shakeTrauma = 0;
  private hitstopTimer = 0;
  /** Holds enemies and shots still after a perfect dodge while the player and effects keep moving. */
  private enemyFreezeTimer = 0;
  private zoneBannerTimer = 0;
  private zoneFade = 0;
  private toast: FloatingToast | null = null;
  private nearbyPrompt: string | null = null;
  private bossDefeated = false;
  /** Counts down from the boss's defeat to the stage clear card. */
  private stageClearTimer = 0;

  // Input tracking
  private keys = new Set<string>();
  private pressedKeys = new Set<string>();
  private mouseLeftPressed = false;
  private mouseRightPressed = false;
  private volumeDrag: { pointerId: number; channel: AudioChannel } | null = null;
  private touchControls: MobileTouchControls;

  private reducedEffects = false;
  private effectsBudget = FULL_EFFECTS;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.canvas.width = VIEW_W;
    this.canvas.height = VIEW_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;

    this.touchControls = new MobileTouchControls({
      onPauseToggle: () => {
        if (this.state === 'PLAYING') {
          this.state = 'PAUSED';
          this.audio.playUI();
        } else if (this.state === 'PAUSED') {
          this.state = 'PLAYING';
          this.audio.playUI();
        }
      },
      onIntroSkip: () => {
        if (this.state === 'INTRO') this.beginPlaying();
      },
      onRestart: () => this.restartFromPause(),
      onAudioToggle: () => {
        this.audio.toggleMute();
      },
      onEffectsToggle: () => {
        this.setReducedEffects(!this.reducedEffects);
        savePreference(REDUCED_EFFECTS_STORAGE_KEY, this.reducedEffects);
        this.audio.playUI();
      },
      onUserInteract: () => {
        this.audio.unlock();
      },
      onSelectArchetype: (archetype) => this.selectArchetype(archetype),
      onEchoArt: (archetype) => {
        this.queuedArt = archetype;
      },
    });

    const savedChoice = readPreference(REDUCED_EFFECTS_STORAGE_KEY);
    this.setReducedEffects(typeof savedChoice === 'boolean' ? savedChoice : prefersReducedEffects());
    this.bindInputs();
    this.resetCampaign();
    void this.init();
  }

  private setReducedEffects(reduced: boolean): void {
    this.reducedEffects = reduced;
    this.effectsBudget = reduced ? REDUCED_EFFECTS : FULL_EFFECTS;
    this.effects.maxPopups = this.effectsBudget.maxPopups;
    this.ripples.maxRipples = this.effectsBudget.maxRipples;
    this.renderer.setReducedEffects(reduced);
  }

  private async init(): Promise<void> {
    this.lastFrame = performance.now();
    requestAnimationFrame(this.loop);
    try {
      this.assets = await loadAllAssets((p) => {
        this.loadProgress = p;
      });
      this.state = 'TITLE';
    } catch (err) {
      console.error('Asset loading failed:', err);
    }
  }

  private resetCampaign(): void {
    this.gauntlet = null;
    this.buffs.setBoons([]);
    this.world = createWorld();
    this.currentZoneId = 'zone1';
    this.player = new Player();
    this.player.applyCharacter(this.selectedCharacter);
    this.player.resetAt(CAMPAIGN_START.x, CAMPAIGN_START.y);
    this.player.respawnZone = 'zone1';
    this.player.respawnX = 420;
    this.player.respawnY = 620;
    this.playTime = 0;
    this.bossDefeated = false;
    this.stageClearTimer = 0;
    this.stageClear = null;
    this.defeatedBosses.clear();
    this.audio.setBossMode(false);
    this.projectiles = [];
    this.resetStageAttempt();
    this.stance.reset(CHARACTER_ARCHETYPE[this.selectedCharacter]);
    this.particles = [];
    this.pulseWaves = [];
    this.toast = null;

    ALL_ZONES.forEach((zid) => {
      this.enemiesByZone[zid] = this.world[zid].enemySpawns.map((s) => this.spawnEnemy(s));
    });
    this.snapCamera();
  }

  private spawnEnemy(s: EnemySpawn): Enemy {
    const scale = s.wave?.elite?.scale ?? 1;
    const waveHp = WAVE_MOB_HP * (s.wave?.elite?.hpMultiplier ?? 1);
    const shieldHp = waveHp * (s.wave?.elite?.shieldMultiplier ?? 0);
    if (s.type === 'husk') {
      return {
        id: s.id,
        type: 'husk',
        x: s.x,
        y: s.y - 76 * scale,
        vx: 0,
        vy: 0,
        w: 58 * scale,
        h: 76 * scale,
        facing: -1,
        hp: s.wave ? waveHp : 4,
        maxHp: s.wave ? waveHp : 4,
        wave: s.wave,
        shieldHp,
        maxShieldHp: shieldHp,
        patrolMinX: s.patrolMinX,
        patrolMaxX: s.patrolMaxX,
        baseY: s.y - 76 * scale,
        aiState: 'patrol',
        stateTimer: 0,
        animTimer: Math.random() * 4,
        hurtFlash: 0,
        attackCooldown: 0.6,
        phase: 1,
        activated: true,
        hitThisSwing: false,
      };
    }
    if (s.type === 'wraith') {
      return {
        id: s.id,
        type: 'wraith',
        x: s.x,
        y: s.y - 40,
        vx: 0,
        vy: 0,
        w: 54 * scale,
        h: 76 * scale,
        facing: -1,
        hp: s.wave ? waveHp : 3,
        maxHp: s.wave ? waveHp : 3,
        wave: s.wave,
        shieldHp,
        maxShieldHp: shieldHp,
        patrolMinX: s.patrolMinX,
        patrolMaxX: s.patrolMaxX,
        baseY: s.y - 40,
        aiState: 'patrol',
        stateTimer: 0,
        animTimer: Math.random() * 4,
        hurtFlash: 0,
        attackCooldown: 1.2,
        phase: 1,
        activated: true,
        hitThisSwing: false,
      };
    }
    const bossHp = s.bossHp ?? 24;
    return {
      id: s.id,
      type: 'boss',
      x: s.x,
      y: s.y - 168,
      vx: 0,
      vy: 0,
      w: 84,
      h: 168,
      facing: -1,
      hp: bossHp,
      maxHp: bossHp,
      patrolMinX: s.patrolMinX,
      patrolMaxX: s.patrolMaxX,
      baseY: s.y - 168,
      aiState: 'patrol',
      stateTimer: 0.8,
      animTimer: 0,
      hurtFlash: 0,
      attackCooldown: 1.0,
      phase: 1,
      activated: false,
      hitThisSwing: false,
      bossName: getBossDisplayName(s),
      bossTint: s.bossTint,
      bossVariant: s.bossVariant ?? 3,
      bossSpriteKey: s.bossSpriteKey,
      triggerX: s.triggerX ?? 1520,
    };
  }

  private cycleCharacter(dir: -1 | 1): void {
    const idx = CHARACTER_ORDER.indexOf(this.selectedCharacter);
    const next = (idx + dir + CHARACTER_ORDER.length) % CHARACTER_ORDER.length;
    this.selectedCharacter = CHARACTER_ORDER[next];
    this.player.applyCharacter(this.selectedCharacter);
    this.audio.playUI();
  }

  private bindInputs(): void {
    window.addEventListener('keydown', (e) => {
      // Browser shortcuts such as Ctrl+R are not for the game either
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const code = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }
      const stageKey = STAGE_KEYS_ENABLED ? /^F([1-9])$/.exec(code) : null;
      if (stageKey) {
        e.preventDefault();
        if (!e.repeat) this.jumpToStage(Number(stageKey[1]));
        return;
      }
      if (!this.keys.has(code)) {
        this.pressedKeys.add(code);
        // Focus lost and regained mid-press forgets the held key, but the browser still marks it as a repeat
        if (!e.repeat) this.handleGlobalKeyPress(code);
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    // keyup never arrives if the window loses focus while a key is held
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.pressedKeys.clear();
    });

    document.addEventListener('visibilitychange', () => this.audio.setPageHidden(document.hidden));

    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      if (this.state === 'TITLE') {
        e.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        const vx = ((e.clientX - rect.left) / rect.width) * VIEW_W;
        const vy = ((e.clientY - rect.top) / rect.height) * VIEW_H;

        // Check if user tapped one of the 3 character cards (y: 235..510)
        const cardW = 310;
        const gap = 36;
        const startX = (VIEW_W - (cardW * 3 + gap * 2)) / 2;
        if (vy >= 235 && vy <= 515 && !this.showControls) {
          for (let i = 0; i < CHARACTER_ORDER.length; i++) {
            const cx = startX + i * (cardW + gap);
            if (vx >= cx && vx <= cx + cardW) {
              const id = CHARACTER_ORDER[i];
              this.selectedCharacter = id;
              this.player.applyCharacter(id);
              this.audio.playUI();
              return;
            }
          }
        }

        if (hitTestGauntletTitleButton(vx, vy) && !this.showControls) {
          this.openGauntletSetup();
          return;
        }

        // Otherwise start the game with the currently selected character
        this.resetCampaign();
        this.startIntro();
        return;
      }
      if (this.state === 'INTRO') {
        e.preventDefault();
        this.advanceIntro();
        return;
      }
      if (this.state === 'GAUNTLET_SETUP') {
        e.preventDefault();
        const point = this.toViewPoint(e);
        const hit = hitTestGauntletSetup(this.buffs, point.x, point.y, this.smallScreen.matches);
        if (hit) this.pressGauntletSetup(hit);
        return;
      }
      if (this.state === 'GAUNTLET_RESULT') {
        e.preventDefault();
        const point = toCardPoint(this.toViewPoint(e), this.smallScreen.matches);
        const action = hitTestGauntletResult(point.x, point.y, VIEW_W, VIEW_H);
        if (action) this.chooseGauntletResultAction(action);
        return;
      }
      if (this.state === 'BOON_DRAFT' && this.gauntlet) {
        e.preventDefault();
        const point = this.toViewPoint(e);
        this.pickBoon(this.gauntlet, hitTestBoonDraft(point.x, point.y, this.gauntlet.boons.choices.length, VIEW_W, VIEW_H));
        return;
      }
      if (this.state === 'GAME_OVER') {
        e.preventDefault();
        this.respawnAtShrine();
        return;
      }
      if (this.state === 'VICTORY') {
        e.preventDefault();
        this.resetCampaign();
        this.state = 'TITLE';
        return;
      }
      if (this.state === 'PAUSED') {
        const point = this.toViewPoint(e);
        const hit = hitTestEchoBuffPanel(this.buffs, point.x, point.y, this.smallScreen.matches);
        if (hit) {
          e.preventDefault();
          this.toggleBuffs(hit);
        }
        return;
      }
      if (this.state === 'STAGE_CLEAR' && this.stageClear) {
        e.preventDefault();
        const point = toCardPoint(this.toViewPoint(e), this.smallScreen.matches);
        const action = hitTestStageClearCard(this.stageClear, point.x, point.y, VIEW_W, VIEW_H);
        if (action) this.chooseStageClearAction(action);
        return;
      }
      const bossActive = Boolean(this.getActiveBoss());
      if (this.state === 'PLAYING' && this.canSwitchArchetype) {
        const point = this.toViewPoint(e);
        const hit = hitTestBossHud(point.x, point.y, VIEW_W, this.buffs, this.arena, this.smallScreen.matches);
        // At the gate only the archetype pills are on screen
        if (hit && (bossActive || hit.kind === 'archetype')) {
          e.preventDefault();
          this.pressBossHud(hit, e.pointerId, point.x);
          return;
        }
      }
      if (e.pointerType === 'mouse') {
        if (e.button === 0) this.mouseLeftPressed = true;
        if (e.button === 2) this.mouseRightPressed = true;
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.volumeDrag?.pointerId !== e.pointerId) return;
      this.audio.setVolume(this.volumeDrag.channel, sliderLevelAt(this.volumeDrag.channel, this.toViewPoint(e).x, VIEW_W));
    });
    const endDrag = (e: PointerEvent) => {
      if (this.volumeDrag?.pointerId === e.pointerId) this.volumeDrag = null;
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private toViewPoint(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * VIEW_W,
      y: ((e.clientY - rect.top) / rect.height) * VIEW_H,
    };
  }

  private pressBossHud(hit: BossHudHit, pointerId: number, x: number): void {
    if (hit.kind === 'archetype') {
      this.selectArchetype(hit.archetype);
    } else if (hit.kind === 'buff' || hit.kind === 'allBuffs') {
      this.toggleBuffs(hit);
    } else if (hit.kind === 'echoArt') {
      this.queuedArt = hit.archetype;
    } else if (hit.kind === 'mute') {
      if (!this.audio.toggleMute()) this.audio.playArchetypeSwitch('scan');
    } else if (hit.kind === 'reset') {
      this.audio.resetVolumes();
      this.audio.playArchetypeSwitch('mobility');
    } else {
      this.volumeDrag = { pointerId, channel: hit.channel };
      this.canvas.setPointerCapture(pointerId);
      this.audio.setVolume(hit.channel, sliderLevelAt(hit.channel, x, VIEW_W));
    }
  }

  private toggleBuffs(hit: EchoBuffHit): void {
    if (this.buffs.entries.length === 0) {
      this.audio.playArchetypeDenied();
      return;
    }
    const equipped = hit.kind === 'buff' ? this.buffs.toggle(hit.stage) : this.buffs.toggleAll();
    this.audio.playArchetypeSwitch(equipped ? 'mobility' : 'heavy');
  }

  private handleGlobalKeyPress(code: string): void {
    this.audio.unlock();

    if (code === 'KeyM') {
      this.audio.toggleMute();
      return;
    }

    if (code === 'KeyB' && ['PLAYING', 'PAUSED', 'GAUNTLET_SETUP'].includes(this.state)) {
      this.toggleBuffs({ kind: 'allBuffs' });
      return;
    }

    if (this.state === 'TITLE') {
      if (code === 'KeyH') {
        this.showControls = !this.showControls;
        this.audio.playUI();
      } else if (code === 'KeyG') {
        this.openGauntletSetup();
      } else if (code === 'ArrowLeft' || code === 'KeyA') {
        this.cycleCharacter(-1);
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        this.cycleCharacter(1);
      } else if (code === 'Digit1') {
        this.selectedCharacter = 'spirit';
        this.player.applyCharacter('spirit');
        this.audio.playUI();
      } else if (code === 'Digit2') {
        this.selectedCharacter = 'blade';
        this.player.applyCharacter('blade');
        this.audio.playUI();
      } else if (code === 'Digit3') {
        this.selectedCharacter = 'aegis';
        this.player.applyCharacter('aegis');
        this.audio.playUI();
      } else if (code === 'Enter' || code === 'Space') {
        this.resetCampaign();
        this.startIntro();
      }
      return;
    }

    if (this.state === 'INTRO') {
      if (code === 'Escape') {
        this.beginPlaying();
      } else if (code === 'Space' || code === 'Enter') {
        this.advanceIntro();
      }
      return;
    }

    if (this.state === 'PLAYING') {
      if (code === 'Escape' || code === 'KeyP') {
        this.state = 'PAUSED';
        this.audio.playUI();
      }
      const slot = ['Digit1', 'Digit2', 'Digit3'].indexOf(code);
      if (slot >= 0 && this.canSwitchArchetype) this.selectArchetype(ARCHETYPE_ORDER[slot]);
      if (code === 'KeyQ') this.queuedArt = this.stance.active;
      else if (code in ECHO_ART_KEYS) this.queuedArt = ECHO_ART_KEYS[code];
      return;
    }

    if (this.state === 'PAUSED') {
      if (code === 'Escape' || code === 'KeyP') {
        this.state = 'PLAYING';
        this.audio.playUI();
      } else if (code === 'KeyR') {
        this.restartFromPause();
      }
      return;
    }

    if (this.state === 'GAUNTLET_SETUP') {
      const index = ['Digit1', 'Digit2', 'Digit3'].indexOf(code);
      if (index >= 0) this.pressGauntletSetup({ kind: 'modifier', index });
      else if (code === 'KeyE') this.pressGauntletSetup({ kind: 'anomaly' });
      else if (code === 'Enter') this.pressGauntletSetup({ kind: 'start' });
      else if (code === 'Escape') this.pressGauntletSetup({ kind: 'back' });
      return;
    }

    if (this.state === 'BOON_DRAFT') {
      if (this.gauntlet) this.pickBoon(this.gauntlet, ['Digit1', 'Digit2', 'Digit3'].indexOf(code));
      return;
    }

    if (this.state === 'GAUNTLET_RESULT') {
      if (code === 'Enter') this.chooseGauntletResultAction('retry');
      else if (code === 'KeyS') this.chooseGauntletResultAction('setup');
      else if (code === 'Escape') this.chooseGauntletResultAction('campaign');
      return;
    }

    if (this.state === 'GAME_OVER') {
      if (code === 'Enter' || code === 'Space') {
        this.respawnAtShrine();
      }
      return;
    }

    if (this.state === 'STAGE_CLEAR') {
      if (code === 'Enter') this.chooseStageClearAction('next');
      else if (code === 'KeyR') this.chooseStageClearAction('retry');
      else if (code === 'Escape' && !this.stageClear?.isFinalStage) this.chooseStageClearAction('stay');
      return;
    }

    if (this.state === 'VICTORY') {
      if (code === 'Enter' || code === 'Space') {
        this.resetCampaign();
        this.state = 'TITLE';
      }
    }
  }

  private startIntro(): void {
    this.audio.playUI();
    this.showControls = false;
    this.introSlide = 0;
    this.introTimer = 0;
    this.state = 'INTRO';
  }

  private advanceIntro(): void {
    this.audio.playUI();
    if (this.introSlide < 1) {
      this.introSlide++;
      this.introTimer = 0;
    } else {
      this.beginPlaying();
    }
  }

  private beginPlaying(): void {
    this.audio.playUI();
    this.state = 'PLAYING';
    this.zoneBannerTimer = 3.2;
    this.zoneFade = 0.85;
    const def = CHARACTER_DEFS[this.selectedCharacter];
    this.showToast(
      `${def.name} — ${def.skillName}`,
      `${def.skillDesc}  •  Press [K] / Right-Click to unleash your signature skill!`
    );
  }

  private respawnAtShrine(): void {
    this.audio.playShrine();
    const gateWasOpen = !this.pacing.isGateClosed && this.player.respawnZone === this.currentZoneId;
    this.currentZoneId = this.player.respawnZone;
    this.player.resetAt(this.player.respawnX, this.player.respawnY);
    this.projectiles = [];
    this.resetStageAttempt();
    if (gateWasOpen) this.pacing.skipGate();
    this.audio.setBossMode(false);
    ALL_ZONES.forEach((zid) => {
      this.enemiesByZone[zid] = this.world[zid].enemySpawns
        .filter((s) => !(s.type === 'boss' && this.defeatedBosses.has(s.id)))
        .map((s) => this.spawnEnemy(s));
    });
    this.state = 'PLAYING';
    this.zoneFade = 0.9;
    this.zoneBannerTimer = 2.6;
    this.snapCamera();
  }

  private enterZone(target: ZoneId, spawnX: number, spawnY: number): void {
    // Walking on before the card appears skips it, but never the ending
    if (!this.bossDefeated) this.stageClearTimer = 0;
    this.currentZoneId = target;
    this.player.x = spawnX - this.player.w / 2;
    this.player.y = spawnY - this.player.h;
    this.player.vx = 0;
    this.player.vy = 0;
    this.projectiles = [];
    this.resetStageAttempt();
    this.pulseWaves = [];
    this.zoneFade = 0.95;
    this.zoneBannerTimer = 3.2;
    this.audio.setBossMode(false);
    this.snapCamera();
    this.audio.playUI();
  }

  private showToast(title: string, body: string, duration = 4.8): void {
    this.toast = { title, body, timer: duration, maxTimer: duration };
  }

  private addShake(amount: number): void {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + amount);
  }

  private spawnSparks(x: number, y: number, count: number, color: string, speed = 220, glow = true): void {
    const { maxParticles, sparkRatio } = this.effectsBudget;
    const sparks = Math.ceil(count * sparkRatio);
    for (let i = 0; i < sparks; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: 2.2 + Math.random() * 3.5,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        color,
        glow,
        gravity: 340,
      });
    }
    if (this.particles.length > maxParticles) this.particles.splice(0, this.particles.length - maxParticles);
  }

  private loop = (now: number): void => {
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    this.time += rawDt;

    this.renderer.updateAtmosphere(rawDt);

    if (this.state === 'INTRO') {
      this.introTimer += rawDt;
      if (this.introTimer >= 6.5) {
        this.advanceIntro();
      }
    } else if (this.state === 'PLAYING') {
      this.updatePlaying(rawDt);
    }

    this.pressedKeys.clear();
    this.mouseLeftPressed = false;
    this.mouseRightPressed = false;

    const shakeMag = this.shakeTrauma * this.shakeTrauma * 14;
    const shakeX = (Math.random() * 2 - 1) * shakeMag;
    const shakeY = (Math.random() * 2 - 1) * shakeMag;

    const zone = this.world[this.currentZoneId];
    const allZones = ALL_ZONES.map((zid) => this.world[zid]);
    const memoriesCollected = allZones.reduce((acc, z) => acc + z.glyphs.filter((g) => g.collected).length, 0);
    const totalMemories = allZones.reduce((acc, z) => acc + z.glyphs.length, 0);
    const shrinesLit = allZones.reduce((acc, z) => acc + z.shrines.filter((s) => s.lit).length, 0);
    const totalShrines = allZones.reduce((acc, z) => acc + z.shrines.length, 0);

    const echoArts = this.echoArts.getSnapshot(this.stance.active);
    this.renderer.render(this.ctx, this.assets, {
      state: this.state,
      time: this.time,
      loadProgress: this.loadProgress,
      introSlide: this.introSlide,
      introTimer: this.introTimer,
      selectedCharacter: this.selectedCharacter,
      zone,
      player: this.player,
      enemies: this.enemiesByZone[this.currentZoneId],
      projectiles: this.projectiles,
      particles: this.particles,
      pulseWaves: this.pulseWaves,
      effects: this.effects,
      ripples: this.ripples,
      echoArts,
      resonance: this.resonance,
      touch: this.touchControls.enabled,
      stance: this.stance,
      arena: this.arena,
      combo: this.combo,
      buffs: this.buffs,
      waveMobs: this.waveMobs,
      pacing: this.pacing,
      compact: this.smallScreen.matches,
      stageClear: this.state === 'STAGE_CLEAR' ? this.stageClear : null,
      gauntlet: this.gauntlet,
      gauntletSummary: this.state === 'GAUNTLET_RESULT' ? this.gauntletSummary : null,
      boonCards: this.state === 'BOON_DRAFT' && this.gauntlet ? getBoonCards(this.gauntlet.boons, this.buffs) : null,
      gauntletOptions: this.gauntletOptions,
      gauntletRecord: this.gauntletRecords.get(this.gauntletOptions.modifier.id),
      audio: this.audio,
      camX: this.camX,
      camY: this.camY,
      shakeX,
      shakeY,
      zoneBannerTimer: this.zoneBannerTimer,
      toast: this.toast,
      nearbyPrompt: this.nearbyPrompt,
      memoriesCollected,
      totalMemories,
      shrinesLit,
      totalShrines,
      playTime: this.playTime,
      muted: this.audio.muted,
      showControls: this.showControls,
      bossDefeated: this.bossDefeated,
      zoneFade: this.zoneFade,
    });

    this.touchControls.syncUI({
      state: this.state,
      hasInteract: Boolean(this.nearbyPrompt),
      canPulse: this.player.energy >= this.player.characterDef.pulseCost,
      hasDash: this.player.hasDash,
      dashReady: this.player.dashCooldown <= 0,
      muted: this.audio.muted,
      inGauntlet: this.gauntlet !== null,
      archetype: this.canSwitchArchetype ? this.stance.active : null,
      echoArts,
      reducedEffects: this.reducedEffects,
    });

    requestAnimationFrame(this.loop);
  };

  private readInput(): InputState {
    const t = this.touchControls.readInput();
    return {
      left: this.keys.has('KeyA') || this.keys.has('ArrowLeft') || t.left,
      right: this.keys.has('KeyD') || this.keys.has('ArrowRight') || t.right,
      up: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
      down: this.keys.has('KeyS') || this.keys.has('ArrowDown') || t.down,
      jumpHeld: this.keys.has('Space') || this.keys.has('KeyW') || this.keys.has('ArrowUp') || t.jumpHeld,
      jumpPressed:
        this.pressedKeys.has('Space') || this.pressedKeys.has('KeyW') || this.pressedKeys.has('ArrowUp') || t.jumpPressed,
      slashPressed:
        this.pressedKeys.has('KeyJ') || this.pressedKeys.has('KeyZ') || this.mouseLeftPressed || t.slashPressed,
      pulsePressed:
        this.pressedKeys.has('KeyK') || this.pressedKeys.has('KeyX') || this.mouseRightPressed || t.pulsePressed,
      dashPressed:
        this.pressedKeys.has('KeyL') ||
        this.pressedKeys.has('ShiftLeft') ||
        this.pressedKeys.has('ShiftRight') ||
        this.pressedKeys.has('KeyC') ||
        t.dashPressed,
      interactPressed: this.pressedKeys.has('KeyE') || t.interactPressed,
    };
  }

  private updatePlaying(dt: number): void {
    // Counted in game time so pausing delays the ending instead of skipping it
    if (this.stageClearTimer > 0) {
      this.stageClearTimer -= dt;
      if (this.stageClearTimer <= 0) {
        if (this.gauntlet) {
          this.advanceGauntlet(this.gauntlet);
          return;
        }
        this.state = 'STAGE_CLEAR';
        this.stageClearShownAt = performance.now();
        return;
      }
    }

    this.playTime += dt;
    this.stageStats.elapsedSeconds += dt;
    if (this.getActiveBoss()) this.stageStats.fightSeconds += dt;
    if (this.stageClearTimer <= 0) this.gauntlet?.update(dt);
    this.combo.update(dt);
    this.stance.update(dt);
    this.zoneBannerTimer = Math.max(0, this.zoneBannerTimer - dt);
    this.zoneFade = Math.max(0, this.zoneFade - dt * 2.2);
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.6);

    if (this.toast) {
      this.toast.timer -= dt;
      if (this.toast.timer <= 0) this.toast = null;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    const zone = this.world[this.currentZoneId];
    const enemies = this.enemiesByZone[this.currentZoneId];
    const input = this.readInput();

    const effectivePlatforms = [...zone.platforms];
    for (const b of zone.barriers) {
      if (!b.broken) {
        effectivePlatforms.push({ x: b.x, y: b.y, w: b.w, h: b.h, kind: 'stone' });
      }
    }

    // Lock left boss arena wall for the gate fight and once any stage boss activates
    const boss = enemies.find((e) => e.type === 'boss' && e.aiState !== 'dead');
    if (boss && (boss.activated || this.pacing.phase === 'gate')) {
      effectivePlatforms.push({ x: getArenaEntranceX(boss), y: 0, w: 32, h: zone.height, kind: 'stone' });
    }
    this.updatePacing(dt, enemies);
    if (this.pacing.isGateClosed) {
      effectivePlatforms.push({ x: this.pacing.gateX, y: 0, w: GATE_WIDTH, h: zone.height, kind: 'stone' });
    }

    this.player.update(dt, input, effectivePlatforms, zone.width, {
      onJump: () => {
        this.audio.playJump();
        this.spawnSparks(this.player.cx, this.player.y + this.player.h, 6, '#a9c4e8', 110, false);
      },
      onLand: () => {
        this.audio.playLand();
        this.spawnSparks(this.player.cx, this.player.y + this.player.h, 5, '#8fa0bd', 90, false);
      },
      onStep: () => this.audio.playStep(),
      onSlash: () => this.audio.playSlash(),
      onDash: () => {
        this.audio.playDash();
        this.addShake(0.24);
        this.spawnSparks(this.player.cx, this.player.cy, 12, this.player.characterDef.primaryColor, 240, true);
        this.spawnSparks(this.player.cx, this.player.cy, 12, this.player.characterDef.secondaryColor, 240, true);
      },
      onPulse: () => this.triggerLightPulse(zone, enemies),
    });

    this.resonance.update(dt);
    this.echoArts.update(dt, this.resonance.cooldownScale, 1 - this.buffs.modifiers.skillCooldownReduction);
    if (this.queuedArt) this.useEchoArt(this.queuedArt, enemies);
    this.queuedArt = null;

    if (this.player.y > zone.height + 60) {
      this.audio.playHurt();
      this.addShake(0.5);
      this.player.hp = Math.max(0, this.player.hp - PLAYER_DAMAGE.fall);
      if (this.player.hp <= 0) {
        this.onPlayerDown();
        return;
      }
      const litShrine = zone.shrines.find((s) => s.lit) ?? zone.shrines[0];
      // A shrine is outside the arena, which stays locked during a gauntlet
      const anchor = this.gauntlet ? { x: this.player.respawnX, y: this.player.respawnY } : litShrine;
      const safeX = anchor ? anchor.x : 140;
      const safeY = anchor ? anchor.y - 10 : zone.groundY - 10;
      this.player.x = safeX - this.player.w / 2;
      this.player.y = safeY - this.player.h;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.invulnTimer = 1.1;
    }

    if (this.player.slash.active) {
      this.checkSlashHits(zone, enemies);
    }

    if (this.enemyFreezeTimer > 0) {
      this.enemyFreezeTimer -= dt;
    } else {
      this.updateWaveMobs(dt, enemies);
      this.updateEnemies(dt, zone, enemies);
      this.updateProjectiles(dt, zone, enemies);
      this.updateArena(dt);
    }
    const activeBoss = this.getActiveBoss();
    if (activeBoss) {
      const core = this.renderer.getEnemyCore(activeBoss);
      this.effects.followCore(core.x, core.y);
      if (activeBoss.weaknessByPhase) this.announceWeaknessShift(activeBoss, core);
    }
    this.effects.update(dt);
    this.ripples.update(dt);

    for (let i = this.pulseWaves.length - 1; i >= 0; i--) {
      const w = this.pulseWaves[i];
      w.radius += 780 * dt;
      w.alpha = Math.max(0, 1 - w.radius / w.maxRadius);
      if (w.radius >= w.maxRadius) this.pulseWaves.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.gravity) p.vy += p.gravity * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    // Shrines and passages would let the player heal or leave in the middle of a run
    if (!this.gauntlet) this.updateInteractions(zone, enemies, input);
    this.updateCamera(dt, zone);

    if (this.player.hp <= 0) this.onPlayerDown();
  }

  private onPlayerDown(): void {
    if (this.gauntlet) this.finishGauntlet(this.gauntlet);
    else this.state = 'GAME_OVER';
  }

  private triggerLightPulse(zone: ZoneData, enemies: Enemy[]): void {
    const origin = this.player.lanternPos;
    const def = this.player.characterDef;
    const pulseRadius = def.pulseRadius;
    this.pulseWaves.push({
      x: origin.x,
      y: origin.y,
      radius: 18,
      maxRadius: pulseRadius,
      alpha: 1,
      color: def.primaryColor,
    });
    this.audio.playPulse();
    this.addShake(0.32);
    this.spawnSparks(origin.x, origin.y, 22, def.primaryColor, 290, true);
    this.spawnSparks(origin.x, origin.y, 20, def.secondaryColor, 250, true);

    // Character-specific unique skill effects!
    if (this.player.characterId === 'blade') {
      // Kularb Blade: Launch piercing Rose Crescent Energy Wave!
      this.projectiles.push({
        x: this.player.cx + this.player.facing * 24,
        y: this.player.cy,
        vx: this.player.facing * 680,
        vy: 0,
        radius: 20,
        life: 1.35,
        maxLife: 1.35,
        color: '#ff3b5c',
        fromPlayer: true,
        damage: 2.5,
        archetype: this.stance.active,
        hitIds: new Set<string>(),
      });
      this.audio.playSlash();
    } else if (this.player.characterId === 'aegis') {
      // Suankularb Aegis: Restore HP & grant 2.5s Sanctuary Shield!
      if (this.player.hp < this.player.maxHp) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + AEGIS_PULSE_HEAL);
      }
      this.player.shieldTimer = 2.5;
      this.audio.playShrine();
      this.spawnSparks(this.player.cx, this.player.cy, 24, '#5eead4', 220, true);
    }

    // 1. Reveal & shatter Shadow Barriers
    for (const b of zone.barriers) {
      if (b.broken) continue;
      const dist = Math.hypot(b.x + b.w / 2 - origin.x, b.y + b.h / 2 - origin.y);
      if (dist <= pulseRadius + 40) {
        b.broken = true;
        this.audio.playHit(true);
        this.addShake(0.5);
        this.spawnSparks(b.x + b.w / 2, b.y + b.h / 2, 34, '#e87fa8', 320, true);
        this.showToast('Shadow Seal Shattered', 'Your lantern pulse dissolves the creeping barrier.');
      }
    }

    // 2. Reveal Secret Walls
    for (const p of zone.platforms) {
      if (p.kind === 'secret_wall' && !p.revealed) {
        const dist = Math.hypot(p.x + p.w / 2 - origin.x, p.y + p.h / 2 - origin.y);
        if (dist <= pulseRadius + 40) {
          p.revealed = true;
          this.audio.playShrine();
          this.spawnSparks(p.x + p.w / 2, p.y + p.h / 2, 28, '#67d8e8', 260, true);
          this.showToast('Hidden Passage Revealed', 'A forgotten discipline-wing alcove opens in the lantern’s glow.');
        }
      }
    }

    // 3. Awaken hidden Memory Glyphs
    for (const g of zone.glyphs) {
      if (!g.revealed && !g.collected) {
        const dist = Math.hypot(g.x - origin.x, g.y - origin.y);
        if (dist <= pulseRadius + 30) {
          g.revealed = true;
          this.audio.playShrine();
          this.spawnSparks(g.x, g.y, 20, '#67d8e8', 200, true);
        }
      }
    }

    // 4. Stun shadow enemies & stagger Boss wind-ups (+ Spirit Radiant Nova deals 2 DMG!)
    const spiritPulseDmg = this.player.characterId === 'spirit' ? 2 : 0;
    for (const e of enemies) {
      if (e.aiState === 'dead' || isAsleep(e)) continue;
      const dist = Math.hypot(e.x + e.w / 2 - origin.x, e.y + e.h / 2 - origin.y);
      if (dist <= pulseRadius + 30) {
        if (e.type === 'boss') {
          if (e.aiState === 'telegraph' || e.aiState === 'bell_cast') {
            pulseStagger(e);
            this.stageStats.staggers++;
            e.hp = Math.max(1, e.hp - (2 + spiritPulseDmg));
            e.hurtFlash = 0.25;
            this.hitstopTimer = 0.085;
            this.addShake(0.65);
            this.audio.playHit(true);
            this.spawnSparks(e.x + e.w / 2, e.y + e.h * 0.45, 32, '#f5c368', 320, true);
          } else {
            if (spiritPulseDmg > 0) e.hp = Math.max(1, e.hp - 1);
            e.hurtFlash = 0.14;
            this.spawnSparks(e.x + e.w / 2, e.y + e.h * 0.45, 10, '#f5c368', 180, true);
          }
        } else {
          if (spiritPulseDmg > 0) {
            this.damageMob(e, spiritPulseDmg, this.stance.active);
          }
          if (e.hp <= 0) {
            this.defeatMob(e);
            this.spawnSparks(e.x + e.w / 2, e.y + e.h / 2, 28, def.primaryColor, 280, true);
            this.audio.playHit(true);
          } else {
            e.aiState = 'stunned';
            e.stateTimer = 2.4;
            e.vx = (e.x + e.w / 2 > origin.x ? 1 : -1) * 140;
            e.hurtFlash = 0.2;
            this.spawnSparks(e.x + e.w / 2, e.y + e.h * 0.4, 14, '#f5c368', 210, true);
          }
        }
      }
    }

    // 5. Dispel nearby enemy shadow projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      if (pr.fromPlayer) continue;
      if (Math.hypot(pr.x - origin.x, pr.y - origin.y) <= pulseRadius) {
        this.spawnSparks(pr.x, pr.y, 10, '#67d8e8', 170, true);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private checkSlashHits(zone: ZoneData, enemies: Enemy[]): void {
    const hb = this.player.slash.hitbox;
    const baseDmg = this.player.characterDef.slashDamage;
    let landed = false;
    let isFinisher = false;
    for (const e of enemies) {
      if (e.aiState === 'dead' || isAsleep(e) || this.player.slash.hitIds.has(e.id)) continue;
      if (rectsOverlap(hb, e)) {
        this.player.slash.hitIds.add(e.id);
        const stunBonus = e.aiState === 'stunned' ? 2 : 1;
        let dmg: number;
        if (e.type === 'boss') {
          const hit = this.damageBoss(e, baseDmg, this.stance.active);
          dmg = hit.damage;
          isFinisher = hit.isFinisher;
        } else {
          dmg = this.damageMob(e, baseDmg * stunBonus, this.stance.active);
        }
        landed = true;
        e.hurtFlash = 0.16;
        this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + 16);

        const knock = this.player.cx < e.x + e.w / 2 ? 1 : -1;
        if (e.type !== 'boss') {
          e.vx = knock * 260;
          if (e.type === 'husk') e.vy = -120;
        }
        if (this.player.slash.dir === 'down') {
          this.player.vy = -530;
          this.player.airDashAvailable = true;
        } else {
          this.player.vx -= knock * 90;
        }

        this.hitstopTimer = e.type === 'boss' ? 0.065 : 0.048;
        this.addShake(e.type === 'boss' ? 0.36 : 0.24);
        this.audio.playHit(e.hp <= 0 || dmg > 1);
        this.spawnSparks(e.x + e.w / 2, e.y + e.h * 0.45, 10, this.player.characterDef.primaryColor, 260, true);
        this.spawnSparks(e.x + e.w / 2, e.y + e.h * 0.45, 10, this.player.characterDef.secondaryColor, 240, true);

        if (e.hp <= 0) {
          this.spawnSparks(e.x + e.w / 2, e.y + e.h / 2, 36, '#e87fa8', 320, true);
          this.spawnSparks(e.x + e.w / 2, e.y + e.h / 2, 24, '#f5c368', 260, true);
          if (e.type === 'boss') {
            e.aiState = 'dead';
            this.onBossDefeated(e);
          } else {
            this.defeatMob(e);
          }
        }
      }
    }
    if (landed) {
      const { cx, cy, slash } = this.player;
      this.splashWaveMobs(enemies, slash.hitIds, cx, cy, baseDmg, this.stance.active, isFinisher);
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      if (pr.fromPlayer) continue;
      const prRect = { x: pr.x - pr.radius, y: pr.y - pr.radius, w: pr.radius * 2, h: pr.radius * 2 };
      if (rectsOverlap(hb, prRect)) {
        if (pr.fromBoss && this.player.parrying && this.deflectShot(pr)) continue;
        this.spawnSparks(pr.x, pr.y, 12, '#67d8e8', 200, true);
        this.audio.playHit(false);
        this.projectiles.splice(i, 1);
      }
    }

    for (const b of zone.barriers) {
      if (!b.broken && !this.player.slash.hitIds.has(b.id) && rectsOverlap(hb, b)) {
        this.player.slash.hitIds.add(b.id);
        this.audio.playTelegraph();
        this.spawnSparks(b.x + b.w / 2, this.player.cy, 10, '#e87fa8', 140, true);
        this.showToast('Sealed by Shadow', 'Unleash your Skill [K / Right-Click] to shatter the shadow seal!', 3.2);
      }
    }
  }

  private getActiveBoss(): Enemy | undefined {
    return this.enemiesByZone[this.currentZoneId].find((e) => e.type === 'boss' && e.activated && e.aiState !== 'dead');
  }

  /** Archetypes matter against bosses and the mobs at their gate. */
  private get canSwitchArchetype(): boolean {
    return this.pacing.phase === 'gate' || Boolean(this.getActiveBoss());
  }

  private selectArchetype(archetype: ArchetypeTag): void {
    const { reason } = this.stance.select(archetype);
    if (reason === 'ok') {
      this.audio.playArchetypeSwitch(archetype);
      this.stageStats.switches[archetype]++;
    } else if (reason === 'cooldown') this.audio.playArchetypeDenied();
  }

  /** Returns the damage dealt. Wave mobs take more from the archetype that counters them. */
  private damageMob(mob: Enemy, baseDamage: number, archetype: ArchetypeTag, isFinisher = false): number {
    const counter = mob.wave?.counterArchetype === archetype ? WAVE_COUNTER_MULTIPLIER : 1;
    const finisher = isFinisher ? (mob.wave?.elite?.finisherBonusMult ?? WAVE_SPLASH_FINISHER_MULTIPLIER) : 1;
    const damage = baseDamage * counter * finisher;
    if (!mob.wave) {
      mob.hp -= damage;
      return damage;
    }
    hitWaveMob(mob, damage, archetype, isFinisher);
    relayExposed(mob, this.enemiesByZone[this.currentZoneId], archetype);
    return damage;
  }

  private defeatMob(mob: Enemy): void {
    mob.aiState = 'dead';
    this.pacing.recordMobDefeated();
    if (!mob.wave) return;
    if (mob.wave.elite) {
      this.ripples.spawnEliteDefeat(mob.wave.elite.kind, { x: mob.x + mob.w / 2, y: mob.y + mob.h / 2 });
    }
    const boss = this.getActiveBoss();
    if (!boss) return;
    this.waveMobs.defeated++;
    this.addStagger(boss, WAVE_DEFEAT_STAGGER);
  }

  /** Once per swing or shot, an attack that landed also hurts the wave mobs around it. */
  private splashWaveMobs(
    enemies: Enemy[],
    hitIds: Set<string>,
    x: number,
    y: number,
    baseDamage: number,
    archetype: ArchetypeTag,
    isFinisher: boolean
  ): void {
    if (hitIds.has(SPLASH_SPENT)) return;
    hitIds.add(SPLASH_SPENT);
    const damage = baseDamage * WAVE_SPLASH_RATIO;
    for (const mob of enemies) {
      if (!mob.wave || mob.aiState === 'dead' || hitIds.has(mob.id)) continue;
      const mobX = mob.x + mob.w / 2;
      const mobY = mob.y + mob.h / 2;
      if (Math.hypot(mobX - x, mobY - y) > WAVE_SPLASH_RADIUS) continue;
      this.damageMob(mob, damage, archetype, isFinisher);
      mob.hurtFlash = 0.12;
      this.spawnSparks(mobX, mobY, mob.hp <= 0 ? 24 : 6, this.player.characterDef.secondaryColor, 220, true);
      if (mob.hp <= 0) this.defeatMob(mob);
    }
  }

  /** Hits fill the stagger bar, or crit while the boss is staggered. */
  private damageBoss(
    boss: Enemy,
    baseDamage: number,
    archetype: ArchetypeTag,
    staggerPerHit = STAGGER_PER_HIT
  ): { damage: number; isFinisher: boolean } {
    const staggered = boss.aiState === 'stunned';
    const combo = this.combo.registerHit(archetype, staggered);
    const { multiplier, isWeaknessMatch } = getStaggeredDamage(boss, archetype);
    // Added, not multiplied, so a buffed finisher on a staggered boss doesn't end the fight
    const totalMultiplier = combo.damageMultiplier + (staggered ? multiplier - 1 : 0);
    const damage = baseDamage * totalMultiplier * getEliteAura(this.enemiesByZone[this.currentZoneId], boss).damage;
    boss.hp -= damage;

    const core = this.renderer.getEnemyCore(boss);
    if (combo.isFinisher) {
      this.stageStats.finishers++;
      if (this.resonance.addFinisher()) this.audio.playShrine();
      this.effects.spawnFinisherFlash(core.x, core.y, staggered ? 1.25 : 1);
      this.ripples.spawnFinisher({ x: this.player.cx, y: this.player.cy }, core, staggered ? 1.25 : 1);
      this.audio.playArchetypeSwitch('heavy');
    }
    if (staggered) {
      this.effects.crit(core.x, core.y, damage, archetype, { multiplier: totalMultiplier, isWeaknessMatch });
    } else if (boss.activated) {
      this.addStagger(boss, staggerPerHit * this.arena.getStaggerBonus(archetype) + combo.bonusStagger);
    }
    return { damage, isFinisher: combo.isFinisher };
  }

  private get staggerGain(): number {
    return (this.gauntlet?.options.modifier.staggerGainMult ?? 1) * (1 + this.buffs.modifiers.staggerGain);
  }

  /** Returns how much was added; elites near the boss hold some of it back, and gauntlet modifiers add to it. */
  private addStagger(boss: Enemy, amount: number): number {
    if (boss.aiState === 'stunned') return 0;
    const aura = getEliteAura(this.enemiesByZone[this.currentZoneId], boss).stagger;
    const added = amount * aura * this.staggerGain * getStaggerResistance(boss);
    if (applyStagger(boss, added)) this.stageStats.staggers++;
    return Math.round(added);
  }

  /** Uses an archetype's active skill on everything around the player, switching to that archetype. */
  private useEchoArt(archetype: ArchetypeTag, enemies: Enemy[]): void {
    if (this.player.hurtTimer > 0) return;
    const spec = this.echoArts.tryActivate(archetype, 1 - this.buffs.modifiers.skillCooldownReduction);
    if (!spec) {
      this.audio.playArchetypeDenied();
      return;
    }
    if (this.stance.switchForSkill(archetype)) this.stageStats.switches[archetype]++;

    const { cx, cy } = this.player;
    const radius = spec.radius * PIXELS_PER_UNIT;
    const inReach = (e: Enemy) =>
      Math.hypot(cx - Math.max(e.x, Math.min(e.x + e.w, cx)), cy - Math.max(e.y, Math.min(e.y + e.h, cy))) <= radius;
    if (archetype === 'mobility') {
      this.player.phaseSlip();
      this.audio.playDash();
    } else if (archetype === 'heavy') {
      this.audio.playBossSlam();
      this.addShake(0.5);
    } else {
      this.audio.playPulse();
    }

    const damage = getEchoArtDamage(spec, this.player.characterDef.slashDamage);
    let isFinisher = false;
    const boss = this.getActiveBoss();
    if (boss && inReach(boss)) {
      isFinisher = this.damageBoss(boss, damage, archetype, spec.baseStagger).isFinisher;
      this.showArtHit(boss);
      if (boss.hp <= 0) {
        boss.aiState = 'dead';
        this.onBossDefeated(boss);
      }
    }
    for (const mob of enemies) {
      if (mob.type === 'boss' || mob.aiState === 'dead' || !inReach(mob)) continue;
      this.damageMob(mob, damage, archetype, isFinisher);
      this.showArtHit(mob);
      if (mob.hp <= 0) this.defeatMob(mob);
    }
    // A finisher already shows its own gold ripples
    if (!isFinisher) this.ripples.spawnArt(archetype, cx, cy, radius);
  }

  private showArtHit(e: Enemy): void {
    e.hurtFlash = 0.18;
    this.audio.playHit(true);
    this.spawnSparks(e.x + e.w / 2, e.y + e.h * 0.45, e.hp <= 0 ? 28 : 12, this.player.characterDef.primaryColor, 260, true);
  }

  /** Turns a boss's swing or beam aside if the player slashed towards it just in time. */
  private tryParry(boss: Enemy): boolean {
    const towardsBoss = (boss.x + boss.w / 2 - this.player.cx) * this.player.facing >= 0;
    if (!this.player.parrying || !towardsBoss) return false;
    boss.aiState = 'recover';
    boss.stateTimer = PARRY_RECOVER_SECONDS;
    boss.vx = 0;
    this.rewardParry(boss, 'PARRY', PARRY_STAGGER, this.player.cx, this.player.cy);
    this.addShake(0.4);
    this.enemyFreezeTimer = PARRY_FREEZE_SECONDS;
    this.player.finishParry(PARRY_GUARD_SECONDS);
    return true;
  }

  /** Sends a boss's shot back at its core. */
  private deflectShot(shot: Projectile): boolean {
    const boss = this.getActiveBoss();
    if (!boss) return false;
    const core = this.renderer.getEnemyCore(boss);
    const angle = Math.atan2(core.y - shot.y, core.x - shot.x);
    shot.vx = Math.cos(angle) * DEFLECTED_SHOT_SPEED;
    shot.vy = Math.sin(angle) * DEFLECTED_SHOT_SPEED;
    shot.gravity = undefined;
    shot.life = shot.maxLife = 1.6;
    shot.color = '#67e8f9';
    shot.fromBoss = false;
    shot.fromPlayer = true;
    shot.damage = this.player.characterDef.slashDamage;
    shot.archetype = this.stance.active;
    shot.hitIds = new Set();
    this.rewardParry(boss, 'DEFLECT', DEFLECT_STAGGER, shot.x, shot.y);
    return true;
  }

  private rewardParry(boss: Enemy, label: string, stagger: number, x: number, y: number): void {
    const added = this.addStagger(boss, stagger);
    const core = this.renderer.getEnemyCore(boss);
    this.stageStats.deflects++;
    this.effects.parry(core, x, y, label, added);
    this.ripples.spawnParry(core);
    this.audio.playParry();
  }

  private onBossDefeated(boss: Enemy): void {
    this.defeatedBosses.add(boss.id);
    this.audio.setBossMode(false);
    this.audio.playShrine();
    this.addShake(0.9);
    this.hitstopTimer = 0.14;
    this.projectiles = [];
    for (const mob of this.waveMobs.dismiss()) {
      this.spawnSparks(mob.x + mob.w / 2, mob.y + mob.h / 2, 16, '#a9c4e8', 200, true);
    }
    this.player.energy = this.player.maxEnergy;
    this.stageClearTimer = STAGE_CLEAR_DELAY_SECONDS;
    if (this.gauntlet) {
      // The campaign's rewards stay in the campaign
      this.gauntlet.rounds.push(this.summarizeStage(boss, null));
      return;
    }
    this.player.hp = this.player.maxHp;
    const summary = this.summarizeStage(boss, this.buffs.unlock((boss.bossVariant ?? 3) as StageId));
    if (summary.isFinalStage) this.bossDefeated = true;
    this.stageClear = summary;
  }

  private summarizeStage(boss: Enemy, unlockedBuff: EchoBuffEntry | null): StageClearSummary {
    const stage = ALL_ZONES.indexOf(this.currentZoneId) + 1;
    return {
      ...this.stageStats,
      zoneId: this.currentZoneId,
      stage,
      isFinalStage: stage === ALL_ZONES.length,
      zoneName: this.world[this.currentZoneId].name,
      bossName: boss.bossName ?? 'Guardian',
      totalSwitches: countSwitches(this.stageStats),
      waveMobsDefeated: this.waveMobs.defeated,
      rank: getStageRank(this.stageStats, stage as StageId),
      badges: evaluateBadges({
        hazardHits: STAGE_ARENA_GIMMICKS[stage as StageId] ? this.stageStats.hazardHitsTaken : null,
        finishers: this.stageStats.finishers,
        finisherGoal: STAGE_FINISHER_GOAL,
        fightSeconds: this.stageStats.fightSeconds,
        secondsLimit: getStageParSeconds(stage as StageId),
      }),
      unlockedBuff,
    };
  }

  private restartFromPause(): void {
    if (this.gauntlet) {
      this.openGauntletSetup();
      return;
    }
    this.resetCampaign();
    this.beginPlaying();
  }

  private openGauntletSetup(): void {
    this.resetCampaign();
    this.showControls = false;
    this.audio.playUI();
    this.state = 'GAUNTLET_SETUP';
  }

  private pressGauntletSetup(hit: GauntletSetupHit): void {
    if (hit.kind === 'buff' || hit.kind === 'allBuffs') {
      this.toggleBuffs(hit);
      return;
    }
    if (hit.kind === 'start') {
      this.startGauntlet();
      return;
    }
    this.audio.playUI();
    if (hit.kind === 'modifier') this.gauntletOptions.modifier = GAUNTLET_MODIFIERS[hit.index];
    else if (hit.kind === 'anomaly') this.gauntletOptions.anomaly = !this.gauntletOptions.anomaly;
    else this.state = 'TITLE';
  }

  private startGauntlet(): void {
    this.resetCampaign();
    this.gauntlet = new GauntletRun({ ...this.gauntletOptions });
    // Perfect dodges need the dash, which the campaign hands out in stage 2
    this.player.hasDash = true;
    this.state = 'PLAYING';
    this.startGauntletRound(this.gauntlet);
  }

  /** Puts the player straight into the arena of the round's boss. */
  private startGauntletRound(run: GauntletRun): void {
    const zoneId = ALL_ZONES[run.stage - 1];
    const spawn = this.world[zoneId].enemySpawns.find((s) => s.type === 'boss');
    if (!spawn) throw new Error(`No boss in ${zoneId}`);
    const boss = this.spawnEnemy(spawn);
    run.prepareBoss(boss);
    boss.stateTimer = GAUNTLET_OPENING_SECONDS;
    this.enemiesByZone[zoneId] = [boss];
    this.announcedWeakness = getCurrentWeakness(boss);

    const entryX = (boss.triggerX ?? boss.patrolMinX) + 20;
    this.enterZone(zoneId, entryX, spawn.y);
    // A run goes straight to the boss, so it has no gate to open
    this.pacing.skipGate();
    this.zoneBannerTimer = 0;
    this.player.respawnX = entryX;
    this.player.respawnY = spawn.y;
    this.wakeBoss(boss);
  }

  private advanceGauntlet(run: GauntletRun): void {
    if (run.isLastRound) {
      this.finishGauntlet(run);
      return;
    }
    run.boons.roll();
    this.boonDraftShownAt = performance.now();
    this.audio.playShrine();
    this.state = 'BOON_DRAFT';
  }

  /** Takes a boon, then heals the player and starts the next boss. */
  private pickBoon(run: GauntletRun, index: number): void {
    if (performance.now() - this.boonDraftShownAt < STAGE_CLEAR_INPUT_LOCK_MS || !run.boons.pick(index)) return;
    this.buffs.setBoons(run.boons.picked.map((boon) => boon.modifiers));
    this.player.applyBoons(this.buffs.modifiers.moveSpeed, this.buffs.modifiers.maxHp);
    this.state = 'PLAYING';
    run.round++;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.round(this.player.maxHp * GAUNTLET_HEAL_RATIO));
    this.startGauntletRound(run);
  }

  private finishGauntlet(run: GauntletRun): void {
    const { modifier } = run.options;
    const { rounds, elapsedSeconds, dodges, finishers, isCompleted } = run;
    const rank = isCompleted ? run.getRank() : null;
    const previousBest = this.gauntletRecords.get(modifier.id);
    this.gauntletSummary = {
      mode: GAUNTLET_MODE_ID,
      modifier,
      completed: isCompleted,
      bossCount: run.stages.length,
      rounds,
      elapsedSeconds,
      dodges,
      finishers,
      rank,
      previousBest,
      badges: isCompleted ? run.getBadges() : [],
      newRecords: rank && this.gauntletRecords.submit(modifier.id, rank, elapsedSeconds, finishers),
    };
    this.audio.setBossMode(false);
    this.gauntletResultShownAt = performance.now();
    this.state = 'GAUNTLET_RESULT';
  }

  private chooseGauntletResultAction(action: GauntletResultAction): void {
    if (performance.now() - this.gauntletResultShownAt < STAGE_CLEAR_INPUT_LOCK_MS) return;
    if (action === 'retry') {
      this.startGauntlet();
    } else if (action === 'setup') {
      this.openGauntletSetup();
    } else {
      this.resetCampaign();
      this.audio.playUI();
      this.state = 'TITLE';
    }
  }

  private announceWeaknessShift(boss: Enemy, core: { x: number; y: number }): void {
    const weakness = getCurrentWeakness(boss);
    if (!weakness || weakness === this.announcedWeakness) return;
    this.announcedWeakness = weakness;
    this.audio.playTelegraph();
    this.spawnSparks(core.x, core.y, 36, '#c084fc', 320, true);
    this.showToast('Weakness shifted', `The shadow is now weak to ${weakness.toUpperCase()}`, 2.6);
  }

  private chooseStageClearAction(action: StageClearAction): void {
    const summary = this.stageClear;
    if (!summary || performance.now() - this.stageClearShownAt < STAGE_CLEAR_INPUT_LOCK_MS) return;
    this.stageClear = null;
    this.audio.playUI();

    if (action === 'next' && summary.isFinalStage) {
      this.state = 'VICTORY';
      return;
    }
    this.state = 'PLAYING';
    if (action === 'next') {
      this.startStage(summary.stage + 1);
    } else if (action === 'retry') {
      this.retryStage(summary);
    } else {
      this.showToast(
        `Boss Vanquished: ${summary.bossName}!`,
        'The passage to the next stage is now unsealed. Your health & energy are fully restored!',
        5.5
      );
    }
  }

  private retryStage({ zoneId, stage }: StageClearSummary): void {
    const spawns = this.world[zoneId].enemySpawns;
    for (const s of spawns) this.defeatedBosses.delete(s.id);
    this.enemiesByZone[zoneId] = spawns.map((s) => this.spawnEnemy(s));
    this.bossDefeated = false;
    this.player.hp = this.player.maxHp;
    this.player.energy = this.player.maxEnergy;
    this.startStage(stage);
  }

  /** Puts the player where the previous stage's portal leads. */
  private startStage(stage: number): void {
    const zoneId = ALL_ZONES[stage - 1];
    const entrance = this.world[ALL_ZONES[stage - 2]]?.portals.find((p) => p.targetZone === zoneId);
    this.enterZone(zoneId, entrance?.spawnX ?? CAMPAIGN_START.x, entrance?.spawnY ?? CAMPAIGN_START.y);
  }

  private jumpToStage(stage: number): void {
    if (this.state === 'LOADING') return;
    this.resetCampaign();
    // The dash relic is in stage 2
    if (stage > 2) this.player.hasDash = true;
    this.state = 'PLAYING';
    this.startStage(stage);
    this.player.respawnZone = this.currentZoneId;
    this.player.respawnX = this.player.cx;
    this.player.respawnY = this.player.y + this.player.h;
  }

  /** Forgets everything that belongs to one attempt at a stage. */
  private resetStageAttempt(): void {
    this.effects.clear();
    this.ripples.clear();
    this.echoArts.reset();
    this.resonance.reset();
    this.queuedArt = null;
    this.arena.reset();
    this.combo.reset();
    this.waveMobs.reset();
    this.pacing.reset((ALL_ZONES.indexOf(this.currentZoneId) + 1) as StageId);
    this.stageStats = createStageStats();
  }

  private updateWaveMobs(dt: number, enemies: Enemy[]): void {
    const spawn = this.waveMobs.update(dt, this.getActiveBoss(), this.player.cx);
    if (!spawn) return;
    this.waveMobs.add(this.summonMob(spawn, enemies));
  }

  private summonMob(spawn: EnemySpawn, enemies: Enemy[]): Enemy {
    const mob = this.spawnEnemy(spawn);
    enemies.push(mob);
    this.spawnSparks(mob.x + mob.w / 2, mob.y + mob.h / 2, 22, '#c46bff', 240, true);
    return mob;
  }

  private updatePacing(dt: number, enemies: Enemy[]): void {
    const boss = enemies.find((e) => e.type === 'boss' && e.aiState !== 'dead');
    const healRatio = this.pacing.update(dt, boss, this.player.cx);
    if (healRatio > 0) this.openGate(healRatio);
    const spawn = boss && this.pacing.takeSpawn(boss, this.player.cx);
    if (spawn) this.pacing.addMob(this.summonMob(spawn, enemies));
  }

  private openGate(healRatio: number): void {
    const { hp, maxHp } = this.player;
    this.player.hp = Math.min(maxHp, hp + Math.round(maxHp * healRatio));
    this.pacing.lastHealAmount = Math.round(this.player.hp - hp);
    for (const mob of this.pacing.dismissMobs()) {
      this.spawnSparks(mob.x + mob.w / 2, mob.y + mob.h / 2, 16, '#a9c4e8', 200, true);
    }
    this.audio.playShrine();
    this.addShake(0.35);
    this.spawnSparks(this.pacing.gateX, this.player.cy, 34, '#67d8e8', 300, true);
  }

  /** Wave mobs come to the player instead of guarding a patch of floor. */
  private pursuePlayer(mob: Enemy, dx: number): void {
    if (mob.wave && Math.abs(dx) > WAVE_PACING_DISTANCE) mob.facing = dx >= 0 ? 1 : -1;
  }

  private canStartAttack(mob: Enemy): boolean {
    if (mob.attackCooldown > 0) return false;
    return !mob.wave || (this.getActiveBoss() ? this.waveMobs : this.pacing).canStartAttack;
  }

  private updateEnemies(dt: number, zone: ZoneData, enemies: Enemy[]): void {
    const pRect = { x: this.player.x, y: this.player.y, w: this.player.w, h: this.player.h };

    for (const e of enemies) {
      if (e.aiState === 'dead') continue;
      e.animTimer += dt;
      e.hurtFlash = Math.max(0, e.hurtFlash - dt);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      if (e.exposedTimer) e.exposedTimer = Math.max(0, e.exposedTimer - dt);
      if (e.type === 'boss') updateStaggerResist(e, dt);

      const dx = this.player.cx - (e.x + e.w / 2);
      const dy = this.player.cy - (e.y + e.h / 2);
      const dist = Math.hypot(dx, dy);

      if (e.aiState === 'stunned') {
        e.stateTimer -= dt;
        e.vx *= Math.pow(0.05, dt);
        e.x += e.vx * dt;
        // A full stagger bar can catch a boss in mid-leap
        const floorY = zone.groundY - e.h;
        if (e.type === 'boss' && e.y < floorY) {
          e.vy += 1750 * dt;
          e.y = Math.min(floorY, e.y + e.vy * dt);
        }
        if (e.stateTimer <= 0) {
          e.aiState = 'patrol';
          e.attackCooldown = 0.65;
        }
        continue;
      }

      if (e.type === 'husk') {
        this.updateHuskAI(dt, e, dx, dy, dist);
      } else if (e.type === 'wraith') {
        this.updateWraithAI(dt, e, dx, dy, dist);
      } else if (e.type === 'boss') {
        this.updateBossAI(dt, zone, e, dx, dist);
      }

      if (rectsOverlap(pRect, { x: e.x + 8, y: e.y + 8, w: e.w - 16, h: e.h - 12 })) {
        const knockDir = this.player.cx < e.x + e.w / 2 ? -1 : 1;
        const damage = e.type === 'boss' ? PLAYER_DAMAGE.bossTouch : PLAYER_DAMAGE.mobTouch;
        if (this.player.takeDamage(damage, knockDir)) {
          this.audio.playHurt();
          this.addShake(0.48);
          this.hitstopTimer = 0.065;
          this.spawnSparks(this.player.cx, this.player.cy, 16, '#e87fa8', 240, true);
        }
      }
    }
  }

  private updateHuskAI(dt: number, e: Enemy, dx: number, dy: number, dist: number): void {
    if (e.aiState === 'patrol') {
      this.pursuePlayer(e, dx);
      const speed = 82;
      e.vx = e.facing * speed;
      e.x += e.vx * dt;
      if (e.x < e.patrolMinX) {
        e.x = e.patrolMinX;
        e.facing = 1;
      } else if (e.x > e.patrolMaxX) {
        e.x = e.patrolMaxX;
        e.facing = -1;
      }
      if (dist < 245 && Math.abs(dy) < 95 && this.canStartAttack(e)) {
        e.facing = dx >= 0 ? 1 : -1;
        e.aiState = 'telegraph';
        e.stateTimer = 0.48;
        e.vx = 0;
        this.audio.playTelegraph();
      }
    } else if (e.aiState === 'telegraph') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.aiState = 'attack';
        e.stateTimer = 0.34;
        e.vx = e.facing * 420;
        this.audio.playSlash();
      }
    } else if (e.aiState === 'attack') {
      e.stateTimer -= dt;
      e.x += e.vx * dt;
      e.x = Math.max(e.patrolMinX - 30, Math.min(e.patrolMaxX + 30, e.x));
      if (e.stateTimer <= 0) {
        e.aiState = 'recover';
        e.stateTimer = 0.55;
        e.vx = 0;
      }
    } else if (e.aiState === 'recover') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.aiState = 'patrol';
        e.attackCooldown = 1.05;
      }
    }
  }

  private updateWraithAI(dt: number, e: Enemy, dx: number, dy: number, dist: number): void {
    e.y = e.baseY + Math.sin(this.time * 2.4 + e.patrolMinX) * 18;
    if (e.aiState === 'patrol') {
      this.pursuePlayer(e, dx);
      e.x += e.facing * 68 * dt;
      if (e.x < e.patrolMinX) e.facing = 1;
      else if (e.x > e.patrolMaxX) e.facing = -1;
      if (dist < 410 && this.canStartAttack(e)) {
        e.facing = dx >= 0 ? 1 : -1;
        e.aiState = 'telegraph';
        e.stateTimer = 0.65;
        this.audio.playTelegraph();
      }
    } else if (e.aiState === 'telegraph') {
      e.facing = dx >= 0 ? 1 : -1;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.aiState = 'attack';
        e.stateTimer = 0.35;
        const len = Math.hypot(dx, dy) || 1;
        this.projectiles.push({
          x: e.x + e.w / 2 + e.facing * 18,
          y: e.y + e.h * 0.45,
          vx: (dx / len) * 320,
          vy: (dy / len) * 320,
          radius: 9,
          life: 2.6,
          maxLife: 2.6,
          color: '#b97aff',
        });
        this.audio.playPulse();
      }
    } else if (e.aiState === 'attack') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.aiState = 'patrol';
        e.attackCooldown = 2.0;
      }
    }
  }

  private wakeBoss(b: Enemy): void {
    b.activated = true;
    this.audio.setBossMode(true);
    this.audio.playBossSlam();
    this.addShake(0.5);
    const title = b.bossName ?? 'THE WARDEN OF SILENCE';
    if (this.gauntlet) {
      const { round, stages, options, hpMultiplier } = this.gauntlet;
      const detail = `Boss ${round + 1} of ${stages.length}  •  ${options.modifier.name}  •  HP x${hpMultiplier.toFixed(2)}`;
      this.showToast(title, detail, 2.6);
    } else {
      this.showToast(title, 'Blast the boss with your Skill [K] during wind-ups to stagger them!', 4.5);
    }
  }

  private updateBossAI(dt: number, zone: ZoneData, b: Enemy, dx: number, dist: number): void {
    const triggerX = b.triggerX ?? 1520;
    if (!b.activated) {
      if (this.pacing.bossCanWake && this.player.cx > triggerX) this.wakeBoss(b);
      return;
    }

    const pacing = getBossPacing(b);
    b.phase = pacing.phase;
    const speedMult = pacing.speedMult;

    if (b.aiState === 'patrol') {
      b.facing = dx >= 0 ? 1 : -1;
      if (Math.abs(dx) > 135) {
        b.x += b.facing * 135 * speedMult * dt;
      }
      b.x = Math.max(b.patrolMinX, Math.min(b.patrolMaxX - b.w, b.x));
      b.stateTimer -= dt;

      if (b.stateTimer <= 0) {
        const roll = Math.random();
        if (dist < 260 && roll < 0.5) {
          b.aiState = 'telegraph';
          b.stateTimer = b.windUpSeconds = pacing.telegraphSeconds;
          b.hitThisSwing = false;
          this.audio.playTelegraph();
        } else if (roll < 0.78) {
          b.aiState = 'bell_cast';
          b.stateTimer = b.windUpSeconds = pacing.castSeconds;
          b.lockOn = Math.random() < LOCK_ON_CHANCE ? { x: this.player.cx, y: this.player.cy } : undefined;
          this.audio.playTelegraph();
        } else {
          b.aiState = 'leap';
          b.stateTimer = 0.35;
          b.vy = -720;
          b.vx = Math.max(-440, Math.min(440, dx * 1.45));
          this.audio.playJump();
        }
      }
    } else if (b.aiState === 'telegraph') {
      b.stateTimer -= dt;
      if (b.stateTimer <= 0) {
        b.aiState = 'attack';
        b.stateTimer = 0.36;
        b.vx = b.facing * 480 * speedMult;
        this.audio.playSlash();
        this.addShake(0.32);
      }
    } else if (b.aiState === 'attack') {
      b.stateTimer -= dt;
      b.x += b.vx * dt;
      b.x = Math.max(b.patrolMinX, Math.min(b.patrolMaxX - b.w, b.x));

      if (!b.hitThisSwing) {
        const cleave: Rect = {
          x: b.facing > 0 ? b.x + b.w * 0.4 : b.x - 95,
          y: b.y + 35,
          w: 115,
          h: 120,
        };
        if (rectsOverlap(cleave, this.player)) {
          b.hitThisSwing = true;
          if (this.tryParry(b)) return;
          if (this.player.takeDamage(PLAYER_DAMAGE.bossSwing, b.facing)) {
            this.audio.playHurt();
            this.addShake(0.55);
            this.hitstopTimer = 0.08;
            this.spawnSparks(this.player.cx, this.player.cy, 18, '#e87fa8', 260, true);
          }
        }
      }

      if (b.stateTimer <= 0) {
        b.aiState = 'recover';
        b.stateTimer = b.phase === 2 ? 0.52 : 0.75;
        b.vx = 0;
      }
    } else if (b.aiState === 'bell_cast') {
      b.facing = dx >= 0 ? 1 : -1;
      b.stateTimer -= dt;
      updateLockOn(b, this.player.cx, this.player.cy);
      if (b.stateTimer <= 0) {
        this.audio.playPulse();
        const variant = b.bossVariant ?? 3;
        if (b.lockOn) {
          this.fireLockedShot(b, b.lockOn, speedMult);
          b.lockOn = undefined;
        } else if (variant === 2) {
          // Stage 2: Discipline Proctor — Fast twin-row detention chain bolts
          for (const rowY of [0.3, 0.72]) {
            this.projectiles.push({
              x: b.x + b.w / 2 + b.facing * 35,
              y: b.y + b.h * rowY,
              vx: b.facing * 440 * speedMult,
              vy: 0,
              radius: 10,
              life: 2.5,
              maxLife: 2.5,
              color: '#62e8ff',
              fromBoss: true,
            });
          }
        } else if (variant === 4) {
          // Stage 4: Archivist of Forgotten Tomes — Raining Archive Orbs from above
          const dropCount = b.phase === 2 ? 5 : 3;
          for (let i = 0; i < dropCount; i++) {
            const rx = b.patrolMinX + 80 + ((b.patrolMaxX - b.patrolMinX - 160) * (i + 0.5)) / dropCount;
            this.projectiles.push({
              x: rx,
              y: zone.groundY - 460,
              vx: 0,
              vy: 310 * speedMult,
              radius: 12,
              life: 2.8,
              maxLife: 2.8,
              color: '#38bdf8',
              fromBoss: true,
            });
          }
        } else if (variant === 5) {
          // Stage 5: Phantom of the Brass Pendulum — Radial 6/8-way Clockwork Gear Burst
          const spokes = b.phase === 2 ? 8 : 6;
          for (let i = 0; i < spokes; i++) {
            const ang = (i / spokes) * Math.PI * 2;
            this.projectiles.push({
              x: b.x + b.w / 2,
              y: b.y + b.h * 0.45,
              vx: Math.cos(ang) * 330 * speedMult,
              vy: Math.sin(ang) * 330 * speedMult,
              radius: 11,
              life: 2.4,
              maxLife: 2.4,
              color: '#f5c368',
              fromBoss: true,
            });
          }
        } else if (variant === 6) {
          // Stage 6: Sovereign of the Eclipse — Astral Starburst
          const spokes = b.phase === 2 ? 10 : 7;
          for (let i = 0; i < spokes; i++) {
            const ang = (i / spokes) * Math.PI * 2 + this.time;
            this.projectiles.push({
              x: b.x + b.w / 2,
              y: b.y + b.h * 0.42,
              vx: Math.cos(ang) * 350 * speedMult,
              vy: Math.sin(ang) * 350 * speedMult,
              radius: 12,
              life: 2.6,
              maxLife: 2.6,
              color: i % 2 === 0 ? '#ff6eba' : '#c084fc',
              fromBoss: true,
            });
          }
        } else if (variant === 7) {
          // Stage 7: Parcel Warden — Parcels lobbed to land around the player
          const count = b.phase === 2 ? 4 : 3;
          const flight = 1.05;
          const gravity = 1100;
          const startX = b.x + b.w / 2;
          const startY = b.y + b.h * 0.3;
          for (let i = 0; i < count; i++) {
            const landX = this.player.cx + (i - (count - 1) / 2) * 130;
            this.projectiles.push({
              x: startX,
              y: startY,
              vx: (landX - startX) / flight,
              vy: (zone.groundY - startY) / flight - (gravity * flight) / 2,
              radius: 13,
              life: flight,
              maxLife: flight,
              color: '#34d399',
              fromBoss: true,
              gravity,
            });
          }
        } else if (variant === 8) {
          // Stage 8: Auditorium Architect — Sound waves stepping down like the seating, both ways in later phases
          const dirs = b.phase === 2 ? [b.facing, -b.facing] : [b.facing];
          for (const dir of dirs) {
            for (let i = 0; i < 3; i++) {
              this.projectiles.push({
                x: b.x + b.w / 2 + dir * 35,
                y: b.y + b.h * (0.12 + i * 0.37),
                vx: dir * (210 + i * 70) * speedMult,
                vy: 0,
                radius: 12,
                life: 3,
                maxLife: 3,
                color: i % 2 === 0 ? '#60a5fa' : '#38bdf8',
                fromBoss: true,
              });
            }
          }
        } else if (variant === 9) {
          // Stage 9: Flagship Sovereign — Banner volley fanning up from both sides
          const perSide = b.phase === 2 ? 4 : 3;
          for (const dir of [-1, 1]) {
            for (let i = 0; i < perSide; i++) {
              const ang = i * 0.42;
              this.projectiles.push({
                x: b.x + b.w / 2,
                y: b.y + b.h * 0.6,
                vx: dir * Math.cos(ang) * 290 * speedMult,
                vy: -Math.sin(ang) * 290 * speedMult,
                radius: 12,
                life: 2.6,
                maxLife: 2.6,
                color: i % 2 === 0 ? '#facc15' : '#f43f5e',
                fromBoss: true,
              });
            }
          }
        } else {
          // Stage 1 & 3: Classic Bell-Toll Shadow Fan
          const count = b.phase === 2 ? 3 : 2;
          for (let i = 0; i < count; i++) {
            const spread = (i - (count - 1) / 2) * 0.24;
            const baseAng = b.facing > 0 ? 0 : Math.PI;
            const ang = baseAng + spread;
            this.projectiles.push({
              x: b.x + b.w / 2 + b.facing * 35,
              y: b.y + b.h * 0.45,
              vx: Math.cos(ang) * 350 * speedMult,
              vy: Math.sin(ang) * 350 * speedMult,
              radius: 11,
              life: 2.8,
              maxLife: 2.8,
              color: '#e87fa8',
              fromBoss: true,
            });
          }
        }
        // A parried or perfectly dodged beam may already have stopped the boss
        if (getEnemyAction(b.aiState) === 'telegraph') {
          b.aiState = 'recover';
          b.stateTimer = 0.62;
        }
      }
    } else if (b.aiState === 'leap') {
      b.vy += 1750 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.x = Math.max(b.patrolMinX, Math.min(b.patrolMaxX - b.w, b.x));
      if (b.y >= zone.groundY - b.h) {
        b.y = zone.groundY - b.h;
        b.vy = 0;
        b.vx = 0;
        this.audio.playBossSlam();
        this.addShake(0.65);
        this.spawnSparks(b.x + b.w / 2, zone.groundY, 26, '#e87fa8', 320, true);
        for (const dir of [-1, 1]) {
          this.projectiles.push({
            x: b.x + b.w / 2 + dir * 24,
            y: zone.groundY - 14,
            vx: dir * 390 * speedMult,
            vy: 0,
            radius: 13,
            life: 1.8,
            maxLife: 1.8,
            color: '#c46bff',
            damage: PLAYER_DAMAGE.bossShockwave,
            fromBoss: true,
          });
        }
        b.aiState = 'recover';
        b.stateTimer = 0.68;
      }
    } else if (b.aiState === 'recover') {
      b.stateTimer -= dt;
      if (b.stateTimer <= 0) {
        b.aiState = 'patrol';
        b.stateTimer = pacing.restSeconds;
      }
    }
  }

  private fireLockedShot(b: Enemy, target: { x: number; y: number }, speedMult: number): void {
    const core = this.renderer.getEnemyCore(b);
    if (!isBeamBoss(b)) {
      const angle = Math.atan2(target.y - core.y, target.x - core.x);
      this.projectiles.push({
        x: core.x,
        y: core.y,
        vx: Math.cos(angle) * LOCK_ON_ORB_SPEED * speedMult,
        vy: Math.sin(angle) * LOCK_ON_ORB_SPEED * speedMult,
        radius: 14,
        life: 2.4,
        maxLife: 2.4,
        color: '#ff4d6d',
        damage: PLAYER_DAMAGE.bossLockedOrb,
        fromBoss: true,
      });
      return;
    }

    this.effects.spawnBeam(core.x, core.y, target.x, target.y);
    this.addShake(0.3);
    const { cx, cy, w } = this.player;
    if (distanceToSegment(cx, cy, core.x, core.y, target.x, target.y) <= BEAM_RADIUS + w / 2) {
      if (!this.tryParry(b)) this.resolveShotHit(cx, cy, cx >= core.x ? 1 : -1, PLAYER_DAMAGE.bossBeam);
    }
  }

  private updateArena(dt: number): void {
    const boss = this.getActiveBoss();
    const { cx, cy } = this.player;
    const pulsed = this.arena.update(dt, boss, cx);
    if (this.arena.warningStarted) this.audio.playTelegraph();
    if (!pulsed) return;
    this.audio.playBossSlam();
    this.addShake(0.4);
    if (!this.arena.playerInside) return;
    const knockDir = cx >= this.arena.centerX ? 1 : -1;
    const dodgeStagger = HAZARD_DODGE_STAGGER + this.buffs.modifiers.dodgeStagger;
    const result = this.resolveShotHit(cx, cy, knockDir, this.arena.hazardDamage, dodgeStagger);
    if (result === 'hit') {
      this.stageStats.hazardHitsTaken++;
      return;
    }
    // Flinching from an earlier hit lets the pulse pass, but that is neither a hit nor a dodge
    if (result === 'evade' && !this.player.guarding) return;
    this.stageStats.hazardsDodged++;
    if (this.resonance.addHazardDodge(result === 'perfect')) this.audio.playShrine();
    this.arena.showDodge(result === 'perfect' ? Math.round(dodgeStagger * this.staggerGain) : 0);
    this.audio.playHazardDodged();
  }

  /** Applies a shot or arena pulse that reached the player: it either hurts or is dodged by invulnerability. */
  private resolveShotHit(
    x: number,
    y: number,
    knockDir: 1 | -1,
    damage: number,
    dodgeStagger = Math.round(PERFECT_DODGE_STAGGER * this.arena.getStaggerBonus(this.stance.active))
  ): 'hit' | 'perfect' | 'evade' {
    if (this.player.takeDamage(damage, knockDir, SHOT_INVULN_SECONDS)) {
      this.effects.spawnBurst(x, y, 'hit');
      this.audio.playHurt();
      this.addShake(0.42);
      return 'hit';
    }

    const boss = this.getActiveBoss();
    if (boss && this.player.tryPerfectDodge()) {
      this.stageStats.perfectDodges++;
      this.effects.perfectDodge(x, y, this.addStagger(boss, dodgeStagger));
      this.enemyFreezeTimer = PERFECT_DODGE_FREEZE_SECONDS;
      return 'perfect';
    }
    this.effects.spawnBurst(x, y, 'evade');
    return 'evade';
  }

  private updateProjectiles(dt: number, zone: ZoneData, enemies: Enemy[]): void {
    const pRect = { x: this.player.x, y: this.player.y, w: this.player.w, h: this.player.h };
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.gravity) pr.vy += pr.gravity * dt;

      if (pr.life <= 0 || pr.x < 0 || pr.x > zone.width || pr.y < 0 || pr.y > zone.height) {
        this.projectiles.splice(i, 1);
        continue;
      }

      const prRect = { x: pr.x - pr.radius, y: pr.y - pr.radius, w: pr.radius * 2, h: pr.radius * 2 };

      if (pr.fromPlayer) {
        // Player projectile (e.g. Kularb Blade's Rose Crescent Wave) pierces enemies!
        for (const e of enemies) {
          if (e.aiState === 'dead' || isAsleep(e) || pr.hitIds?.has(e.id)) continue;
          if (rectsOverlap(prRect, e)) {
            pr.hitIds?.add(e.id);
            const damage = pr.damage ?? 2;
            const archetype = pr.archetype ?? this.stance.active;
            let isFinisher = false;
            if (e.type === 'boss') isFinisher = this.damageBoss(e, damage, archetype).isFinisher;
            else this.damageMob(e, damage, archetype);
            e.hurtFlash = 0.2;
            this.audio.playHit(true);
            this.spawnSparks(e.x + e.w / 2, e.y + e.h * 0.45, 16, pr.color, 250, true);
            if (e.hp <= 0) {
              this.spawnSparks(e.x + e.w / 2, e.y + e.h / 2, 32, '#ffd166', 300, true);
              if (e.type === 'boss') {
                e.aiState = 'dead';
                // This clears every shot, so there is nothing left to go through
                this.onBossDefeated(e);
                return;
              }
              this.defeatMob(e);
            }
            if (pr.hitIds) this.splashWaveMobs(enemies, pr.hitIds, pr.x, pr.y, damage, archetype, isFinisher);
          }
        }
        continue;
      }

      if (rectsOverlap(pRect, prRect)) {
        const damage = pr.damage ?? (pr.fromBoss ? PLAYER_DAMAGE.bossShot : PLAYER_DAMAGE.mobShot);
        this.resolveShotHit(pr.x, pr.y, pr.vx >= 0 ? 1 : -1, damage);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateInteractions(zone: ZoneData, enemies: Enemy[], input: InputState): void {
    this.nearbyPrompt = null;

    for (const s of zone.shrines) {
      const dist = Math.hypot(this.player.cx - s.x, this.player.y + this.player.h - s.y);
      if (dist < 85) {
        if (!s.lit) {
          s.lit = true;
          this.player.respawnZone = zone.id;
          this.player.respawnX = s.x;
          this.player.respawnY = s.y - 6;
          this.player.hp = this.player.maxHp;
          this.player.energy = this.player.maxEnergy;
          this.audio.playShrine();
          this.spawnSparks(s.x, s.y - 90, 26, '#f5c368', 220, true);
          this.showToast(`Shrine Kindled: ${s.name}`, 'Checkpoint saved. Your health and lantern flame are restored.');
        }
        this.nearbyPrompt = `[E] Rest at ${s.name}`;
        if (input.interactPressed) {
          this.player.hp = this.player.maxHp;
          this.player.energy = this.player.maxEnergy;
          this.player.respawnZone = zone.id;
          this.player.respawnX = s.x;
          this.player.respawnY = s.y - 6;
          this.audio.playShrine();
          this.spawnSparks(this.player.cx, this.player.cy, 20, '#f5c368', 180, true);
          this.showToast(s.name, 'Warmth fills your vessels. Progress anchored to this shrine.', 2.8);
        }
      }
    }

    for (const r of zone.relics) {
      if (r.collected) continue;
      const dist = Math.hypot(this.player.cx - r.x, this.player.y + this.player.h - r.y);
      if (dist < 88) {
        this.nearbyPrompt = '[E] Claim Lantern-Dash Relic';
        if (input.interactPressed || dist < 44) {
          r.collected = true;
          this.player.hasDash = true;
          this.player.energy = this.player.maxEnergy;
          this.audio.playShrine();
          this.addShake(0.45);
          this.spawnSparks(r.x, r.y - 95, 38, '#67d8e8', 300, true);
          this.spawnSparks(r.x, r.y - 95, 28, '#f5c368', 250, true);
          this.showToast(
            'Relic Awakened: Lantern-Dash!',
            'Press [L], [Shift], or [C] to burst across wide chasms and dash through danger.',
            6.0
          );
        }
      }
    }

    for (const g of zone.glyphs) {
      if (g.collected) continue;
      const dist = Math.hypot(this.player.cx - g.x, this.player.cy - g.y);
      if (!g.revealed && dist < 110) {
        this.nearbyPrompt = 'Use Skill [K] to Awaken Echo';
      } else if (g.revealed && dist < 52) {
        g.collected = true;
        this.player.hp = this.player.maxHp;
        this.player.maxEnergy = Math.min(140, this.player.maxEnergy + 10);
        this.player.energy = this.player.maxEnergy;
        this.audio.playShrine();
        this.spawnSparks(g.x, g.y, 28, '#67d8e8', 230, true);
        this.spawnSparks(g.x, g.y, 18, '#e87fa8', 190, true);
        this.showToast(g.title, g.lore, 6.2);
      }
    }

    const stageBossAlive = enemies.some((e) => e.type === 'boss' && e.aiState !== 'dead');
    for (const pt of zone.portals) {
      if (rectsOverlap(this.player, pt)) {
        if (pt.requiresBossDefeated && stageBossAlive) {
          this.nearbyPrompt = 'Defeat Stage Boss to Unlock Passage';
        } else {
          this.nearbyPrompt = `[E] ${pt.label}`;
          if (input.interactPressed) {
            this.enterZone(pt.targetZone, pt.spawnX, pt.spawnY);
            return;
          }
        }
      }
    }
  }

  private snapCamera(): void {
    const zone = this.world[this.currentZoneId];
    this.camX = Math.max(0, Math.min(zone.width - VIEW_W, this.player.cx - VIEW_W * 0.5));
    this.camY = Math.max(0, Math.min(zone.height - VIEW_H, this.player.cy - VIEW_H * 0.56));
  }

  private updateCamera(dt: number, zone: ZoneData): void {
    const lookAhead = this.player.facing * 95;
    const targetX = Math.max(0, Math.min(zone.width - VIEW_W, this.player.cx + lookAhead - VIEW_W * 0.5));
    const targetY = Math.max(0, Math.min(zone.height - VIEW_H, this.player.cy - VIEW_H * 0.56));
    const smooth = 1 - Math.exp(-6.5 * dt);
    this.camX += (targetX - this.camX) * smooth;
    this.camY += (targetY - this.camY) * smooth;
  }
}
