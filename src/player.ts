import { PARRY_REST_SECONDS, PARRY_WINDOW_SECONDS } from './config/bosses.config';
import { Afterimage, CHARACTER_DEFS, CharacterDef, CharacterId, Platform, Rect, ZoneId } from './types';

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  slashPressed: boolean;
  pulsePressed: boolean;
  dashPressed: boolean;
  interactPressed: boolean;
}

export interface SlashArc {
  active: boolean;
  timer: number;
  duration: number;
  dir: 'left' | 'right' | 'up' | 'down';
  hitbox: Rect;
  hitIds: Set<string>;
}

const DASH_GUARD_SECONDS = 0.35;
const PERFECT_DODGE_WINDOW = 0.16;
const PERFECT_DODGE_COOLDOWN = 0.35;
const DASH_SECONDS = 0.205;
const DASH_SPEED = 830;
/** Phase Slip protects for longer than a normal dash. */
const PHASE_SLIP_GUARD_SECONDS = 0.42;

export class Player {
  public characterId: CharacterId = 'spirit';
  public characterDef: CharacterDef = CHARACTER_DEFS.spirit;

  public x = 140;
  public y = 550;
  public vx = 0;
  public vy = 0;
  public readonly w = 34;
  public readonly h = 64;
  public facing: 1 | -1 = 1;

  public hp = 100;
  public maxHp = 100;
  /** Raised by boons during a gauntlet run. */
  private moveSpeedMult = 1;
  public energy = 100;
  public maxEnergy = 100;

  public hasDash = false;
  public grounded = false;
  public coyoteTimer = 0;
  public jumpBufferTimer = 0;
  public dropThroughTimer = 0;

  public invulnTimer = 0;
  public shieldTimer = 0;
  public hurtTimer = 0;

  public dashTimer = 0;
  public dashCooldown = 0;
  /** Protection from the start of a dash; outlasts the movement itself. */
  private dashGuardTimer = 0;
  private perfectDodgeTimer = 0;
  private perfectDodgeCooldown = 0;
  public airDashAvailable = true;

  public slashCooldown = 0;
  private parryTimer = 0;
  private parryGuardTimer = 0;
  private sinceLastSlash = PARRY_REST_SECONDS;
  public slash: SlashArc = {
    active: false,
    timer: 0,
    duration: 0.16,
    dir: 'right',
    hitbox: { x: 0, y: 0, w: 0, h: 0 },
    hitIds: new Set<string>(),
  };

  public pulseCooldown = 0;
  public pulseGlowTimer = 0;

  public animTimer = 0;
  public stepTimer = 0;
  public squashX = 1;
  public squashY = 1;
  public afterimages: Afterimage[] = [];

  // Respawn anchor
  public respawnZone: ZoneId = 'zone1';
  public respawnX = 420;
  public respawnY = 560;

  public applyCharacter(id: CharacterId): void {
    this.characterId = id;
    this.characterDef = CHARACTER_DEFS[id];
    this.maxHp = this.characterDef.maxHp;
    this.hp = this.maxHp;
    this.energy = this.maxEnergy;
    this.hasDash = this.characterDef.startsWithDash;
    this.shieldTimer = 0;
  }

  /** Both are added to 1 and multiply the hero's own values. */
  public applyBoons(moveSpeed: number, maxHp: number): void {
    this.moveSpeedMult = 1 + moveSpeed;
    this.maxHp = Math.round(this.characterDef.maxHp * (1 + maxHp));
    this.hp = Math.min(this.hp, this.maxHp);
  }

  public get cx(): number {
    return this.x + this.w * 0.5;
  }
  public get cy(): number {
    return this.y + this.h * 0.5;
  }
  public get lanternPos(): { x: number; y: number } {
    return {
      x: this.cx + this.facing * 26,
      y: this.y + 24 + Math.sin(this.animTimer * 5) * 2.5,
    };
  }

  public resetAt(x: number, y: number): void {
    this.x = x - this.w * 0.5;
    this.y = y - this.h;
    this.vx = 0;
    this.vy = 0;
    this.hp = this.maxHp;
    this.energy = this.maxEnergy;
    this.invulnTimer = 0.8;
    this.shieldTimer = 0;
    this.hurtTimer = 0;
    this.dashTimer = 0;
    this.dashGuardTimer = 0;
    this.perfectDodgeTimer = 0;
    this.perfectDodgeCooldown = 0;
    this.slash.active = false;
    this.parryTimer = 0;
    this.parryGuardTimer = 0;
  }

  public get invulnerable(): boolean {
    return this.invulnTimer > 0 || this.dashGuardTimer > 0 || this.shieldTimer > 0;
  }

  /** Protected by the player's own move, not by the grace period after being hurt. */
  public get guarding(): boolean {
    return this.dashGuardTimer > 0 || this.shieldTimer > 0 || this.parryGuardTimer > 0;
  }

  /** True just after a deliberate slash; mashing or holding the button never opens the parry window. */
  public get parrying(): boolean {
    return this.parryTimer > 0;
  }

  /** Ends the parry window and protects the player from the rest of the parried attack. */
  public finishParry(guardSeconds: number): void {
    this.parryTimer = 0;
    this.invulnTimer = Math.max(this.invulnTimer, guardSeconds);
    this.parryGuardTimer = guardSeconds;
  }

  /** A dash that any hero can make, even without the dash relic. */
  public phaseSlip(): void {
    this.startDash(PHASE_SLIP_GUARD_SECONDS);
  }

  private startDash(guardSeconds: number): void {
    this.dashTimer = DASH_SECONDS;
    this.dashGuardTimer = guardSeconds;
    this.perfectDodgeTimer = PERFECT_DODGE_WINDOW;
    this.vx = this.facing * DASH_SPEED;
    this.vy = 0;
    this.squashX = 1.28;
    this.squashY = 0.78;
  }

  /** True once per well-timed dash, when a shot arrives just after the dash began. */
  public tryPerfectDodge(): boolean {
    if (this.perfectDodgeTimer <= 0 || this.perfectDodgeCooldown > 0) return false;
    this.perfectDodgeCooldown = PERFECT_DODGE_COOLDOWN;
    return true;
  }

  public takeDamage(amount: number, knockDir: number, invulnSeconds = 1.05): boolean {
    if (this.invulnerable) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = invulnSeconds;
    this.hurtTimer = 0.24;
    const knockMult = this.characterId === 'aegis' ? 0.55 : 1;
    this.vx = knockDir * 320 * knockMult;
    this.vy = -290 * knockMult;
    this.squashX = 0.82;
    this.squashY = 1.2;
    return true;
  }

  public update(
    dt: number,
    input: InputState,
    platforms: Platform[],
    worldWidth: number,
    callbacks: {
      onJump: () => void;
      onLand: () => void;
      onStep: () => void;
      onSlash: () => void;
      onDash: () => void;
      onPulse: () => void;
    }
  ): void {
    this.animTimer += dt;
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.dashGuardTimer = Math.max(0, this.dashGuardTimer - dt);
    this.perfectDodgeTimer = Math.max(0, this.perfectDodgeTimer - dt);
    this.perfectDodgeCooldown = Math.max(0, this.perfectDodgeCooldown - dt);
    this.slashCooldown = Math.max(0, this.slashCooldown - dt);
    this.parryTimer = Math.max(0, this.parryTimer - dt);
    this.parryGuardTimer = Math.max(0, this.parryGuardTimer - dt);
    this.sinceLastSlash += dt;
    this.pulseCooldown = Math.max(0, this.pulseCooldown - dt);
    this.pulseGlowTimer = Math.max(0, this.pulseGlowTimer - dt);
    this.dropThroughTimer = Math.max(0, this.dropThroughTimer - dt);

    // Passive lantern energy regeneration
    this.energy = Math.min(this.maxEnergy, this.energy + this.characterDef.energyRegen * dt);

    // Recover squash & stretch smoothly
    this.squashX += (1 - this.squashX) * Math.min(1, dt * 14);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 14);

    // Decay afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].alpha -= dt * 3.8;
      if (this.afterimages[i].alpha <= 0) this.afterimages.splice(i, 1);
    }

    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (moveDir !== 0 && this.dashTimer <= 0 && this.hurtTimer <= 0) {
      this.facing = moveDir > 0 ? 1 : -1;
    }

    // Coyote time & jump buffer
    if (this.grounded) {
      this.coyoteTimer = 0.115;
      this.airDashAvailable = true;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (input.jumpPressed) {
      this.jumpBufferTimer = 0.125;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // Lantern-Dash initiation
    if (input.dashPressed && this.hasDash && this.dashCooldown <= 0 && this.airDashAvailable && this.hurtTimer <= 0) {
      this.startDash(DASH_GUARD_SECONDS);
      this.dashCooldown = this.characterDef.dashCooldown;
      if (!this.grounded) this.airDashAvailable = false;
      callbacks.onDash();
    }

    // Spirit Slash initiation
    if (input.slashPressed && this.slashCooldown <= 0 && this.hurtTimer <= 0) {
      let dir: 'left' | 'right' | 'up' | 'down' = this.facing > 0 ? 'right' : 'left';
      if (input.up) dir = 'up';
      else if (input.down && !this.grounded) dir = 'down';
      if (this.sinceLastSlash >= PARRY_REST_SECONDS) this.parryTimer = PARRY_WINDOW_SECONDS;
      this.sinceLastSlash = 0;
      this.slash.active = true;
      this.slash.timer = 0.165;
      this.slash.duration = 0.165;
      this.slash.dir = dir;
      this.slash.hitIds.clear();
      this.slashCooldown = this.characterDef.slashCooldown;
      callbacks.onSlash();
    }

    // Character Unique Skill (Light Pulse)
    const pulseCost = this.characterDef.pulseCost;
    if (input.pulsePressed && this.pulseCooldown <= 0 && this.energy >= pulseCost && this.hurtTimer <= 0) {
      this.energy -= pulseCost;
      this.pulseCooldown = 0.65;
      this.pulseGlowTimer = 1.8;
      this.squashX = 1.18;
      this.squashY = 0.86;
      callbacks.onPulse();
    }

    // Horizontal velocity
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.vx = this.facing * DASH_SPEED;
      this.vy = 0;
      if (Math.random() < 0.75) {
        this.afterimages.push({
          x: this.cx,
          y: this.y + this.h,
          facing: this.facing,
          frame: 6,
          alpha: 0.62,
        });
      }
    } else if (this.hurtTimer > 0) {
      this.vx *= Math.pow(0.08, dt);
    } else {
      const targetVx = moveDir * this.characterDef.moveSpeed * this.moveSpeedMult;
      const accel = this.grounded ? 2600 : 1850;
      if (this.vx < targetVx) this.vx = Math.min(targetVx, this.vx + accel * dt);
      else if (this.vx > targetVx) this.vx = Math.max(targetVx, this.vx - accel * dt);
    }

    // Jump or drop through one-way balcony
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && this.dashTimer <= 0) {
      if (input.down && this.grounded) {
        this.dropThroughTimer = 0.22;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.y += 4;
      } else {
        this.vy = -650;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.squashX = 0.82;
        this.squashY = 1.24;
        callbacks.onJump();
      }
    }

    // Variable jump height (short hop when releasing jump early)
    if (!input.jumpHeld && this.vy < -230 && this.dashTimer <= 0) {
      this.vy *= Math.pow(0.04, dt);
    }

    // Gravity
    if (this.dashTimer <= 0) {
      const grav = this.vy > 0 ? 1820 : 1520;
      this.vy = Math.min(920, this.vy + grav * dt);
    }

    // Move & collide horizontally
    const solidPlatforms = platforms.filter(
      (p) => p.kind !== 'oneway' && !(p.kind === 'secret_wall' && p.revealed)
    );
    this.x += this.vx * dt;
    this.x = Math.max(4, Math.min(worldWidth - this.w - 4, this.x));
    for (const p of solidPlatforms) {
      if (this.overlaps(p)) {
        if (this.vx > 0) this.x = p.x - this.w;
        else if (this.vx < 0) this.x = p.x + p.w;
        this.vx = 0;
      }
    }

    // Move & collide vertically
    const wasGrounded = this.grounded;
    const prevBottom = this.y + this.h;
    this.grounded = false;
    this.y += this.vy * dt;

    for (const p of platforms) {
      if (p.kind === 'secret_wall' && p.revealed) continue;
      if (p.kind === 'oneway') {
        if (this.dropThroughTimer > 0) continue;
        if (this.vy >= 0 && prevBottom <= p.y + 10 && this.overlaps(p)) {
          this.y = p.y - this.h;
          this.vy = 0;
          this.grounded = true;
        }
      } else if (this.overlaps(p)) {
        if (this.vy >= 0) {
          this.y = p.y - this.h;
          this.vy = 0;
          this.grounded = true;
        } else {
          this.y = p.y + p.h;
          this.vy = 0;
        }
      }
    }

    if (!wasGrounded && this.grounded) {
      this.squashX = 1.22;
      this.squashY = 0.8;
      callbacks.onLand();
    }

    // Footstep sound rhythm
    if (this.grounded && Math.abs(this.vx) > 95 && this.dashTimer <= 0) {
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = 0.29;
        callbacks.onStep();
      }
    } else {
      this.stepTimer = 0.08;
    }

    // Update active Spirit Slash hitbox
    if (this.slash.active) {
      this.slash.timer -= dt;
      if (this.slash.timer <= 0) {
        this.slash.active = false;
      } else {
        this.updateSlashHitbox();
      }
    }
  }

  private updateSlashHitbox(): void {
    const cx = this.cx;
    const cy = this.cy;
    const r = this.characterDef.slashRange;
    switch (this.slash.dir) {
      case 'right':
        this.slash.hitbox = { x: cx + 4, y: cy - 42, w: r, h: 80 };
        break;
      case 'left':
        this.slash.hitbox = { x: cx - (r + 4), y: cy - 42, w: r, h: 80 };
        break;
      case 'up':
        this.slash.hitbox = { x: cx - 48, y: cy - (r + 2), w: 96, h: 78 };
        break;
      case 'down':
        this.slash.hitbox = { x: cx - 48, y: cy + 16, w: 96, h: 84 };
        break;
    }
  }

  public getSpriteFrame(): number {
    // 0: Idle, 1: RunA, 2: RunB, 3: Jump, 4: Fall, 5: Slash, 6: Dash/Pulse, 7: Hurt
    if (this.hurtTimer > 0) return 7;
    if (this.dashTimer > 0 || this.pulseGlowTimer > 1.55) return 6;
    if (this.slash.active) return 5;
    if (!this.grounded) return this.vy < 40 ? 3 : 4;
    if (Math.abs(this.vx) > 35) return Math.floor(this.animTimer * 9.5) % 2 === 0 ? 1 : 2;
    return 0;
  }

  public overlaps(r: Rect): boolean {
    return this.x < r.x + r.w && this.x + this.w > r.x && this.y < r.y + r.h && this.y + this.h > r.y;
  }
}
