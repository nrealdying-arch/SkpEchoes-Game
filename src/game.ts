import { GameAssets, loadAllAssets } from './assets';
import { SoundEngine } from './audio';
import { InputState, Player } from './player';
import { GameRenderer, VIEW_H, VIEW_W } from './renderer';
import { MobileTouchControls } from './touchControls';
import {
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
import { createWorld } from './world';

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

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

  // Intro state
  private introSlide = 0;
  private introTimer = 0;
  private showControls = false;

  // World & entities
  private world: Record<ZoneId, ZoneData> = createWorld();
  private currentZoneId: ZoneId = 'zone1';
  private player = new Player();
  private enemiesByZone: Record<ZoneId, Enemy[]> = { zone1: [], zone2: [], zone3: [] };
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private pulseWaves: PulseWave[] = [];

  // Camera & feel
  private camX = 0;
  private camY = 0;
  private shakeTrauma = 0;
  private hitstopTimer = 0;
  private zoneBannerTimer = 0;
  private zoneFade = 0;
  private toast: FloatingToast | null = null;
  private nearbyPrompt: string | null = null;
  private bossDefeated = false;

  // Input tracking
  private keys = new Set<string>();
  private pressedKeys = new Set<string>();
  private mouseLeftPressed = false;
  private mouseRightPressed = false;
  private touchControls: MobileTouchControls;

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
      onRestart: () => {
        this.resetCampaign();
        this.beginPlaying();
      },
      onAudioToggle: () => {
        this.audio.toggleMute();
      },
      onUserInteract: () => {
        this.audio.unlock();
      },
    });

    this.bindInputs();
    this.resetCampaign();
    void this.init();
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
    this.world = createWorld();
    this.currentZoneId = 'zone1';
    this.player = new Player();
    this.player.resetAt(160, 620);
    this.player.respawnZone = 'zone1';
    this.player.respawnX = 420;
    this.player.respawnY = 620;
    this.playTime = 0;
    this.bossDefeated = false;
    this.audio.setBossMode(false);
    this.projectiles = [];
    this.particles = [];
    this.pulseWaves = [];
    this.toast = null;

    (['zone1', 'zone2', 'zone3'] as ZoneId[]).forEach((zid) => {
      this.enemiesByZone[zid] = this.world[zid].enemySpawns.map((s) => this.spawnEnemy(s));
    });
    this.snapCamera();
  }

  private spawnEnemy(s: EnemySpawn): Enemy {
    if (s.type === 'husk') {
      return {
        id: s.id,
        type: 'husk',
        x: s.x,
        y: s.y - 76,
        vx: 0,
        vy: 0,
        w: 58,
        h: 76,
        facing: -1,
        hp: 4,
        maxHp: 4,
        patrolMinX: s.patrolMinX,
        patrolMaxX: s.patrolMaxX,
        baseY: s.y - 76,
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
        w: 54,
        h: 76,
        facing: -1,
        hp: 3,
        maxHp: 3,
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
    // Mini-boss: The Warden of Silence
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
      hp: 24,
      maxHp: 24,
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
    };
  }

  private bindInputs(): void {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }
      if (!this.keys.has(code)) {
        this.pressedKeys.add(code);
        this.handleGlobalKeyPress(code);
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      if (this.state === 'TITLE') {
        e.preventDefault();
        this.startIntro();
        return;
      }
      if (this.state === 'INTRO') {
        e.preventDefault();
        this.advanceIntro();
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
        this.state = 'PLAYING';
        this.zoneBannerTimer = 3.2;
        return;
      }
      // Only treat mouse clicks as combat attacks (touch players use the dedicated virtual buttons!)
      if (e.pointerType === 'mouse') {
        if (e.button === 0) this.mouseLeftPressed = true;
        if (e.button === 2) this.mouseRightPressed = true;
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private handleGlobalKeyPress(code: string): void {
    this.audio.unlock();

    if (code === 'KeyM') {
      this.audio.toggleMute();
      return;
    }

    if (this.state === 'TITLE') {
      if (code === 'KeyH') {
        this.showControls = !this.showControls;
        this.audio.playUI();
      } else if (code === 'Enter' || code === 'Space') {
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
      return;
    }

    if (this.state === 'PAUSED') {
      if (code === 'Escape' || code === 'KeyP') {
        this.state = 'PLAYING';
        this.audio.playUI();
      } else if (code === 'KeyR') {
        this.resetCampaign();
        this.beginPlaying();
      }
      return;
    }

    if (this.state === 'GAME_OVER') {
      if (code === 'Enter' || code === 'Space') {
        this.respawnAtShrine();
      }
      return;
    }

    if (this.state === 'VICTORY') {
      if (code === 'Enter' || code === 'Space') {
        this.resetCampaign();
        this.beginPlaying();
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
    this.showToast(
      'The Wandering Lantern',
      'Move with A/D, Jump with Space, Slash with J / Click, and unleash Light Pulse with K / Right-Click.'
    );
  }

  private respawnAtShrine(): void {
    this.audio.playShrine();
    this.currentZoneId = this.player.respawnZone;
    this.player.resetAt(this.player.respawnX, this.player.respawnY);
    this.projectiles = [];
    this.audio.setBossMode(false);
    // Respawn living non-defeated enemies cleanly
    (['zone1', 'zone2', 'zone3'] as ZoneId[]).forEach((zid) => {
      this.enemiesByZone[zid] = this.world[zid].enemySpawns
        .filter((s) => !(s.type === 'boss' && this.bossDefeated))
        .map((s) => this.spawnEnemy(s));
    });
    this.state = 'PLAYING';
    this.zoneFade = 0.9;
    this.zoneBannerTimer = 2.6;
    this.snapCamera();
  }

  private enterZone(target: ZoneId, spawnX: number, spawnY: number): void {
    this.currentZoneId = target;
    this.player.x = spawnX - this.player.w / 2;
    this.player.y = spawnY - this.player.h;
    this.player.vx = 0;
    this.player.vy = 0;
    this.projectiles = [];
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
    for (let i = 0; i < count; i++) {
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

    // Clear per-frame pressed inputs
    this.pressedKeys.clear();
    this.mouseLeftPressed = false;
    this.mouseRightPressed = false;

    const shakeMag = this.shakeTrauma * this.shakeTrauma * 14;
    const shakeX = (Math.random() * 2 - 1) * shakeMag;
    const shakeY = (Math.random() * 2 - 1) * shakeMag;

    const zone = this.world[this.currentZoneId];
    const allZones = [this.world.zone1, this.world.zone2, this.world.zone3];
    const memoriesCollected = allZones.reduce((acc, z) => acc + z.glyphs.filter((g) => g.collected).length, 0);
    const totalMemories = allZones.reduce((acc, z) => acc + z.glyphs.length, 0);
    const shrinesLit = allZones.reduce((acc, z) => acc + z.shrines.filter((s) => s.lit).length, 0);

    this.renderer.render(this.ctx, this.assets, {
      state: this.state,
      time: this.time,
      loadProgress: this.loadProgress,
      introSlide: this.introSlide,
      introTimer: this.introTimer,
      zone,
      player: this.player,
      enemies: this.enemiesByZone[this.currentZoneId],
      projectiles: this.projectiles,
      particles: this.particles,
      pulseWaves: this.pulseWaves,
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
      playTime: this.playTime,
      muted: this.audio.muted,
      showControls: this.showControls,
      bossDefeated: this.bossDefeated,
      zoneFade: this.zoneFade,
    });

    this.touchControls.syncUI({
      state: this.state,
      hasInteract: Boolean(this.nearbyPrompt),
      canPulse: this.player.energy >= 28,
      hasDash: this.player.hasDash,
      dashReady: this.player.dashCooldown <= 0,
      muted: this.audio.muted,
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
    this.playTime += dt;
    this.zoneBannerTimer = Math.max(0, this.zoneBannerTimer - dt);
    this.zoneFade = Math.max(0, this.zoneFade - dt * 2.2);
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.6);

    if (this.toast) {
      this.toast.timer -= dt;
      if (this.toast.timer <= 0) this.toast = null;
    }

    // Crisp combat hitstop freeze frames
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    const zone = this.world[this.currentZoneId];
    const enemies = this.enemiesByZone[this.currentZoneId];
    const input = this.readInput();

    // Combine active solid platforms + unbroken shadow barriers as colliders
    const effectivePlatforms = [...zone.platforms];
    for (const b of zone.barriers) {
      if (!b.broken) {
        effectivePlatforms.push({ x: b.x, y: b.y, w: b.w, h: b.h, kind: 'stone' });
      }
    }

    // Lock left boss arena wall once Warden fight begins
    const boss = enemies.find((e) => e.type === 'boss' && e.activated && e.aiState !== 'dead');
    if (boss) {
      effectivePlatforms.push({ x: 1410, y: 0, w: 32, h: zone.height, kind: 'stone' });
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
        this.spawnSparks(this.player.cx, this.player.cy, 12, '#ff6fb5', 240, true);
        this.spawnSparks(this.player.cx, this.player.cy, 12, '#5ce1ff', 240, true);
      },
      onPulse: () => this.triggerLightPulse(zone, enemies),
    });

    // Pitfall safety respawn on nearest ledge with minor damage
    if (this.player.y > zone.height + 60) {
      this.audio.playHurt();
      this.addShake(0.5);
      this.player.hp = Math.max(0, this.player.hp - 1);
      if (this.player.hp <= 0) {
        this.state = 'GAME_OVER';
        return;
      }
      // Return player cleanly to zone checkpoint or entrance
      const litShrine = zone.shrines.find((s) => s.lit) ?? zone.shrines[0];
      const safeX = litShrine ? litShrine.x : 140;
      const safeY = litShrine ? litShrine.y - 10 : zone.groundY - 10;
      this.player.x = safeX - this.player.w / 2;
      this.player.y = safeY - this.player.h;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.invulnTimer = 1.1;
    }

    // Check Spirit Slash combat collisions
    if (this.player.slash.active) {
      this.checkSlashHits(zone, enemies);
    }

    // Update enemies & boss
    this.updateEnemies(dt, zone, enemies);

    // Update projectiles
    this.updateProjectiles(dt, zone);

    // Update pulse waves & particles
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

    // Interactive world objects (Shrines, Relics, Memory Glyphs, Portals)
    this.updateInteractions(zone, input);

    // Smooth camera follow with directional look-ahead
    this.updateCamera(dt, zone);

    if (this.player.hp <= 0) {
      this.state = 'GAME_OVER';
    }
  }

  private triggerLightPulse(zone: ZoneData, enemies: Enemy[]): void {
    const origin = this.player.lanternPos;
    const pulseRadius = 310;
    this.pulseWaves.push({ x: origin.x, y: origin.y, radius: 18, maxRadius: pulseRadius, alpha: 1 });
    this.audio.playPulse();
    this.addShake(0.32);
    this.spawnSparks(origin.x, origin.y, 22, '#ff6fb5', 290, true);
    this.spawnSparks(origin.x, origin.y, 20, '#5ce1ff', 250, true);

    // 1. Reveal & shatter Shadow Barriers
    for (const b of zone.barriers) {
      if (b.broken) continue;
      const dist = Math.hypot(b.x + b.w / 2 - origin.x, b.y + b.h / 2 - origin.y);
      if (dist <= pulseRadius + 40) {
        b.broken = true;
        this.audio.playHit(true);
        this.addShake(0.5);
        this.spawnSparks(b.x + b.w / 2, b.y + b.h / 2, 34, '#e87fa8', 320, true);
        this.showToast('Shadow Seal Shattered', 'Your lantern pulse dissolves the creeping barrier guarding the main building.');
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

    // 4. Stun shadow enemies & stagger Boss wind-ups!
    for (const e of enemies) {
      if (e.aiState === 'dead') continue;
      const dist = Math.hypot(e.x + e.w / 2 - origin.x, e.y + e.h / 2 - origin.y);
      if (dist <= pulseRadius + 30) {
        if (e.type === 'boss') {
          if (e.aiState === 'telegraph' || e.aiState === 'bell_cast') {
            e.aiState = 'stunned';
            e.stateTimer = 2.6;
            e.vx = 0;
            e.hp = Math.max(1, e.hp - 2);
            e.hurtFlash = 0.25;
            this.hitstopTimer = 0.085;
            this.addShake(0.65);
            this.audio.playHit(true);
            this.spawnSparks(e.x + e.w / 2, e.y + e.h * 0.45, 32, '#f5c368', 320, true);
          } else {
            e.hurtFlash = 0.14;
            this.spawnSparks(e.x + e.w / 2, e.y + e.h * 0.45, 10, '#f5c368', 180, true);
          }
        } else {
          e.aiState = 'stunned';
          e.stateTimer = 2.4;
          e.vx = (e.x + e.w / 2 > origin.x ? 1 : -1) * 140;
          e.hurtFlash = 0.2;
          this.spawnSparks(e.x + e.w / 2, e.y + e.h * 0.4, 14, '#f5c368', 210, true);
        }
      }
    }

    // 5. Dispel nearby shadow projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      if (Math.hypot(pr.x - origin.x, pr.y - origin.y) <= pulseRadius) {
        this.spawnSparks(pr.x, pr.y, 10, '#67d8e8', 170, true);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private checkSlashHits(zone: ZoneData, enemies: Enemy[]): void {
    const hb = this.player.slash.hitbox;
    for (const e of enemies) {
      if (e.aiState === 'dead' || this.player.slash.hitIds.has(e.id)) continue;
      if (rectsOverlap(hb, e)) {
        this.player.slash.hitIds.add(e.id);
        const dmg = e.aiState === 'stunned' ? 2 : 1;
        e.hp -= dmg;
        e.hurtFlash = 0.16;
        // Siphon lantern energy on melee strike!
        this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + 16);

        const knock = this.player.cx < e.x + e.w / 2 ? 1 : -1;
        if (e.type !== 'boss') {
          e.vx = knock * 260;
          if (e.type === 'husk') e.vy = -120;
        }
        // Hollow Knight-style down-slash pogo bounce!
        if (this.player.slash.dir === 'down') {
          this.player.vy = -530;
          this.player.airDashAvailable = true;
        } else {
          this.player.vx -= knock * 90;
        }

        this.hitstopTimer = e.type === 'boss' ? 0.065 : 0.048;
        this.addShake(e.type === 'boss' ? 0.36 : 0.24);
        this.audio.playHit(e.hp <= 0 || dmg > 1);
        this.spawnSparks(e.x + e.w / 2, e.y + e.h * 0.45, 10, '#ff6fb5', 260, true);
        this.spawnSparks(e.x + e.w / 2, e.y + e.h * 0.45, 10, '#5ce1ff', 240, true);

        if (e.hp <= 0) {
          e.aiState = 'dead';
          this.spawnSparks(e.x + e.w / 2, e.y + e.h / 2, 36, '#e87fa8', 320, true);
          this.spawnSparks(e.x + e.w / 2, e.y + e.h / 2, 24, '#f5c368', 260, true);
          if (e.type === 'boss') {
            this.onBossDefeated();
          }
        }
      }
    }

    // Also allow slashing projectiles back/away!
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const prRect = { x: pr.x - pr.radius, y: pr.y - pr.radius, w: pr.radius * 2, h: pr.radius * 2 };
      if (rectsOverlap(hb, prRect)) {
        this.spawnSparks(pr.x, pr.y, 12, '#67d8e8', 200, true);
        this.audio.playHit(false);
        this.projectiles.splice(i, 1);
      }
    }

    // Slashing a Shadow Barrier gives helpful visual feedback hinting Light Pulse
    for (const b of zone.barriers) {
      if (!b.broken && !this.player.slash.hitIds.has(b.id) && rectsOverlap(hb, b)) {
        this.player.slash.hitIds.add(b.id);
        this.audio.playTelegraph();
        this.spawnSparks(b.x + b.w / 2, this.player.cy, 10, '#e87fa8', 140, true);
        this.showToast('Sealed by Shadow', 'Steel passes harmlessly—unleash a Light Pulse [K / Right-Click] to shatter the seal!', 3.2);
      }
    }
  }

  private onBossDefeated(): void {
    this.bossDefeated = true;
    this.audio.setBossMode(false);
    this.audio.playShrine();
    this.addShake(0.9);
    this.hitstopTimer = 0.14;
    this.projectiles = [];
    window.setTimeout(() => {
      if (this.state === 'PLAYING') {
        this.state = 'VICTORY';
      }
    }, 1500);
  }

  private updateEnemies(dt: number, zone: ZoneData, enemies: Enemy[]): void {
    const pRect = { x: this.player.x, y: this.player.y, w: this.player.w, h: this.player.h };

    for (const e of enemies) {
      if (e.aiState === 'dead') continue;
      e.animTimer += dt;
      e.hurtFlash = Math.max(0, e.hurtFlash - dt);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      const dx = this.player.cx - (e.x + e.w / 2);
      const dy = this.player.cy - (e.y + e.h / 2);
      const dist = Math.hypot(dx, dy);

      if (e.aiState === 'stunned') {
        e.stateTimer -= dt;
        e.vx *= Math.pow(0.05, dt);
        e.x += e.vx * dt;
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

      // Contact damage check
      if (rectsOverlap(pRect, { x: e.x + 8, y: e.y + 8, w: e.w - 16, h: e.h - 12 })) {
        const knockDir = this.player.cx < e.x + e.w / 2 ? -1 : 1;
        if (this.player.takeDamage(1, knockDir)) {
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
      if (dist < 245 && Math.abs(dy) < 95 && e.attackCooldown <= 0) {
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
      e.x += e.facing * 68 * dt;
      if (e.x < e.patrolMinX) e.facing = 1;
      else if (e.x > e.patrolMaxX) e.facing = -1;
      if (dist < 410 && e.attackCooldown <= 0) {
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

  private updateBossAI(dt: number, zone: ZoneData, b: Enemy, dx: number, dist: number): void {
    if (!b.activated) {
      if (this.player.cx > 1520) {
        b.activated = true;
        this.audio.setBossMode(true);
        this.audio.playBossSlam();
        this.addShake(0.5);
        this.showToast(
          'The Warden of Silence',
          'Blast the Warden with Light Pulse [K] during his wind-up to stagger him!',
          4.5
        );
      }
      return;
    }

    b.phase = b.hp <= b.maxHp * 0.5 ? 2 : 1;
    const speedMult = b.phase === 2 ? 1.25 : 1.0;

    if (b.aiState === 'patrol') {
      b.facing = dx >= 0 ? 1 : -1;
      // Menacing stalk toward player
      if (Math.abs(dx) > 135) {
        b.x += b.facing * 135 * speedMult * dt;
      }
      b.x = Math.max(b.patrolMinX, Math.min(b.patrolMaxX - b.w, b.x));
      b.stateTimer -= dt;

      if (b.stateTimer <= 0) {
        const roll = Math.random();
        if (dist < 260 && roll < 0.52) {
          // Overhead Halberd Cleave
          b.aiState = 'telegraph';
          b.stateTimer = b.phase === 2 ? 0.58 : 0.72;
          b.hitThisSwing = false;
          this.audio.playTelegraph();
        } else if (roll < 0.8) {
          // Bell-Toll Twin Shadow Bolts
          b.aiState = 'bell_cast';
          b.stateTimer = 0.7;
          this.audio.playTelegraph();
        } else {
          // Shadow Leap Slam
          b.aiState = 'leap';
          b.stateTimer = 0.35;
          b.vy = -720;
          b.vx = Math.max(-420, Math.min(420, dx * 1.45));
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

      // Wide halberd cleave hitbox in front of boss
      if (!b.hitThisSwing) {
        const cleave: Rect = {
          x: b.facing > 0 ? b.x + b.w * 0.4 : b.x - 95,
          y: b.y + 35,
          w: 115,
          h: 120,
        };
        if (rectsOverlap(cleave, this.player)) {
          b.hitThisSwing = true;
          if (this.player.takeDamage(1, b.facing)) {
            this.audio.playHurt();
            this.addShake(0.55);
            this.hitstopTimer = 0.08;
            this.spawnSparks(this.player.cx, this.player.cy, 18, '#e87fa8', 260, true);
          }
        }
      }

      if (b.stateTimer <= 0) {
        b.aiState = 'recover';
        b.stateTimer = b.phase === 2 ? 0.55 : 0.78;
        b.vx = 0;
      }
    } else if (b.aiState === 'bell_cast') {
      b.facing = dx >= 0 ? 1 : -1;
      b.stateTimer -= dt;
      if (b.stateTimer <= 0) {
        this.audio.playPulse();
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
        b.aiState = 'recover';
        b.stateTimer = 0.65;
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
        // Send twin ground shadow shockwaves outward!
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
            fromBoss: true,
          });
        }
        b.aiState = 'recover';
        b.stateTimer = 0.7;
      }
    } else if (b.aiState === 'recover') {
      b.stateTimer -= dt;
      if (b.stateTimer <= 0) {
        b.aiState = 'patrol';
        b.stateTimer = b.phase === 2 ? 0.65 : 0.95;
      }
    }
  }

  private updateProjectiles(dt: number, zone: ZoneData): void {
    const pRect = { x: this.player.x, y: this.player.y, w: this.player.w, h: this.player.h };
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      if (pr.life <= 0 || pr.x < 0 || pr.x > zone.width || pr.y < 0 || pr.y > zone.height) {
        this.projectiles.splice(i, 1);
        continue;
      }

      const prRect = { x: pr.x - pr.radius, y: pr.y - pr.radius, w: pr.radius * 2, h: pr.radius * 2 };
      if (rectsOverlap(pRect, prRect)) {
        const knockDir = pr.vx >= 0 ? 1 : -1;
        if (this.player.takeDamage(1, knockDir)) {
          this.audio.playHurt();
          this.addShake(0.42);
          this.spawnSparks(pr.x, pr.y, 14, pr.color, 210, true);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private updateInteractions(zone: ZoneData, input: InputState): void {
    this.nearbyPrompt = null;

    // 1. Shrines (auto-light when close, [E] to rest & restore)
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

    // 2. Ability Relic Pedestal (Lantern-Dash!)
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

    // 3. Memory Glyphs (collect when revealed & touched)
    for (const g of zone.glyphs) {
      if (g.collected) continue;
      const dist = Math.hypot(this.player.cx - g.x, this.player.cy - g.y);
      if (!g.revealed && dist < 110) {
        this.nearbyPrompt = 'Use Light Pulse [K] to Awaken Echo';
      } else if (g.revealed && dist < 52) {
        g.collected = true;
        this.player.hp = this.player.maxHp;
        this.player.maxEnergy = Math.min(130, this.player.maxEnergy + 10);
        this.player.energy = this.player.maxEnergy;
        this.audio.playShrine();
        this.spawnSparks(g.x, g.y, 28, '#67d8e8', 230, true);
        this.spawnSparks(g.x, g.y, 18, '#e87fa8', 190, true);
        this.showToast(g.title, g.lore, 6.2);
      }
    }

    // 4. Zone Transition Portals
    for (const pt of zone.portals) {
      if (rectsOverlap(this.player, pt)) {
        this.nearbyPrompt = `[E] ${pt.label}`;
        if (input.interactPressed) {
          this.enterZone(pt.targetZone, pt.spawnX, pt.spawnY);
          return;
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
