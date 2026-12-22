import type { ArchetypeTag } from './config/monsters.config';
import type { EchoArtsSnapshot } from './game/echoArts';
import { GameState } from './types';

const SLASH_REPEAT_MS = 240;

export type TouchAction = 'left' | 'right' | 'down' | 'jump' | 'slash' | 'pulse' | 'dash' | 'interact';

export interface TouchInputSnapshot {
  left: boolean;
  right: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  slashPressed: boolean;
  pulsePressed: boolean;
  dashPressed: boolean;
  interactPressed: boolean;
}

export interface TouchCallbacks {
  onPauseToggle: () => void;
  onIntroSkip: () => void;
  onRestart: () => void;
  onAudioToggle: () => void;
  onEffectsToggle: () => void;
  onUserInteract: () => void;
  onSelectArchetype: (archetype: ArchetypeTag) => void;
  onEchoArt: (archetype: ArchetypeTag) => void;
}

export class MobileTouchControls {
  private container: HTMLElement | null;
  private btnToggle: HTMLButtonElement | null;
  private btnPause: HTMLButtonElement | null;
  private btnIntroSkip: HTMLButtonElement | null;
  private pauseActions: HTMLElement | null;
  private btnPauseRestart: HTMLElement | null;
  private btnPauseAudio: HTMLButtonElement | null;
  private btnPauseEffects: HTMLButtonElement | null;
  private btnInteract: HTMLButtonElement | null;
  private btnPulse: HTMLButtonElement | null;
  private btnDash: HTMLButtonElement | null;

  private buttonsByAction = new Map<TouchAction, HTMLButtonElement>();
  private pointerToAction = new Map<number, TouchAction>();
  private held = new Set<TouchAction>();
  private justPressed = new Set<TouchAction>();
  private lastSlashAt = 0;
  private archetypeCluster: HTMLElement | null;
  private archetypeButtons: HTMLButtonElement[];
  private artButtons: HTMLButtonElement[];

  public enabled: boolean;
  private userManuallyToggled = false;
  private callbacks: TouchCallbacks;

  constructor(callbacks: TouchCallbacks) {
    this.callbacks = callbacks;
    this.container = document.getElementById('touch-controls');
    this.btnToggle = document.getElementById('btn-touch-toggle') as HTMLButtonElement | null;
    this.btnPause = document.getElementById('btn-pause') as HTMLButtonElement | null;
    this.btnIntroSkip = document.getElementById('btn-intro-skip') as HTMLButtonElement | null;
    this.pauseActions = document.getElementById('mobile-pause-actions');
    this.btnPauseRestart = document.getElementById('btn-pause-restart');
    this.btnPauseAudio = document.getElementById('btn-pause-audio') as HTMLButtonElement | null;
    this.btnPauseEffects = document.getElementById('btn-pause-effects') as HTMLButtonElement | null;
    this.btnInteract = document.getElementById('btn-interact') as HTMLButtonElement | null;
    this.btnPulse = document.getElementById('btn-pulse') as HTMLButtonElement | null;
    this.btnDash = document.getElementById('btn-dash') as HTMLButtonElement | null;

    this.archetypeCluster = document.getElementById('archetype-cluster');
    this.archetypeButtons = [...document.querySelectorAll<HTMLButtonElement>('.arch-btn[data-archetype]')];
    this.artButtons = [...document.querySelectorAll<HTMLButtonElement>('.vbtn-art[data-art]')];

    // Auto-detect mobile/tablet touch capability
    const isTouchDevice =
      (typeof window !== 'undefined' &&
        (window.matchMedia?.('(pointer: coarse)').matches ||
          'ontouchstart' in window ||
          navigator.maxTouchPoints > 0)) ||
      false;
    this.enabled = isTouchDevice;

    this.bindControls();
    this.syncToggleVisual();
  }

  private bindControls(): void {
    // Auto-enable touch controls if user touches screen for the first time
    window.addEventListener(
      'touchstart',
      () => {
        if (!this.userManuallyToggled && !this.enabled) {
          this.enabled = true;
          this.syncToggleVisual();
        }
      },
      { passive: true }
    );

    // Prevent browser gesture zoom/scroll on multi-touch
    document.addEventListener(
      'gesturestart',
      (e) => {
        e.preventDefault();
      },
      { passive: false }
    );

    // Map all virtual action buttons
    const actionBtns = document.querySelectorAll<HTMLButtonElement>('#touch-controls .vbtn[data-action]');
    actionBtns.forEach((btn) => {
      const action = btn.dataset.action as TouchAction | undefined;
      if (!action) return;
      this.buttonsByAction.set(action, btn);

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.callbacks.onUserInteract();
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if capture unsupported
        }
        this.setPointerAction(e.pointerId, action);
      });

      // Allow sliding thumb cleanly across left/right/down D-pad buttons!
      if (action === 'left' || action === 'right' || action === 'down') {
        btn.addEventListener('pointermove', (e) => {
          if (!this.pointerToAction.has(e.pointerId)) return;
          e.preventDefault();
          const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
          const targetBtn = el?.closest?.('.vbtn[data-action]') as HTMLButtonElement | null;
          const nextAction = targetBtn?.dataset.action as TouchAction | undefined;
          if (nextAction === 'left' || nextAction === 'right' || nextAction === 'down') {
            if (this.pointerToAction.get(e.pointerId) !== nextAction) {
              this.setPointerAction(e.pointerId, nextAction);
            }
          }
        });
      }

      const release = (e: PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        this.clearPointer(e.pointerId);
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
    });

    for (const btn of this.archetypeButtons) {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.callbacks.onUserInteract();
        this.callbacks.onSelectArchetype(btn.dataset.archetype as ArchetypeTag);
      });
    }

    for (const btn of this.artButtons) {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.callbacks.onUserInteract();
        btn.classList.add('pressed');
        this.callbacks.onEchoArt(btn.dataset.art as ArchetypeTag);
      });
      const release = () => btn.classList.remove('pressed');
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    }

    // Global safety cleanup if window loses focus
    window.addEventListener('blur', () => this.releaseAll());

    // Utility buttons
    this.btnToggle?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onUserInteract();
      this.userManuallyToggled = true;
      this.enabled = !this.enabled;
      if (!this.enabled) this.releaseAll();
      this.syncToggleVisual();
    });

    this.btnPause?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onUserInteract();
      this.callbacks.onPauseToggle();
    });

    this.btnIntroSkip?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onUserInteract();
      this.callbacks.onIntroSkip();
    });

    document.getElementById('btn-pause-resume')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onPauseToggle();
    });

    this.btnPauseRestart?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onRestart();
    });

    this.btnPauseAudio?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onAudioToggle();
    });

    this.btnPauseEffects?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onEffectsToggle();
    });
  }

  private setPointerAction(pointerId: number, action: TouchAction): void {
    const prev = this.pointerToAction.get(pointerId);
    if (prev === action) return;
    if (prev) {
      this.pointerToAction.delete(pointerId);
      this.recomputeHeld();
    }
    const wasHeld = this.held.has(action);
    this.pointerToAction.set(pointerId, action);
    this.recomputeHeld();
    if (!wasHeld) {
      this.justPressed.add(action);
    }
  }

  private clearPointer(pointerId: number): void {
    if (!this.pointerToAction.has(pointerId)) return;
    this.pointerToAction.delete(pointerId);
    this.recomputeHeld();
  }

  private recomputeHeld(): void {
    this.held.clear();
    for (const action of this.pointerToAction.values()) {
      this.held.add(action);
    }
    this.buttonsByAction.forEach((btn, action) => {
      btn.classList.toggle('pressed', this.held.has(action));
    });
  }

  public releaseAll(): void {
    this.pointerToAction.clear();
    this.held.clear();
    this.justPressed.clear();
    this.buttonsByAction.forEach((btn) => btn.classList.remove('pressed'));
    for (const btn of this.artButtons) btn.classList.remove('pressed');
  }

  private syncToggleVisual(): void {
    this.btnToggle?.classList.toggle('active', this.enabled);
  }

  public readInput(): TouchInputSnapshot {
    // Holding SLASH keeps attacking
    const now = performance.now();
    if (this.held.has('slash') && now - this.lastSlashAt >= SLASH_REPEAT_MS) this.justPressed.add('slash');
    if (this.justPressed.has('slash')) this.lastSlashAt = now;

    const snap: TouchInputSnapshot = {
      left: this.held.has('left'),
      right: this.held.has('right'),
      down: this.held.has('down'),
      jumpHeld: this.held.has('jump'),
      jumpPressed: this.justPressed.has('jump'),
      slashPressed: this.justPressed.has('slash'),
      pulsePressed: this.justPressed.has('pulse'),
      dashPressed: this.justPressed.has('dash'),
      interactPressed: this.justPressed.has('interact'),
    };
    this.justPressed.clear();
    return snap;
  }

  public syncUI(params: {
    state: GameState;
    hasInteract: boolean;
    canPulse: boolean;
    hasDash: boolean;
    dashReady: boolean;
    muted: boolean;
    inGauntlet: boolean;
    reducedEffects: boolean;
    /** The player's archetype during a boss fight, otherwise null. */
    archetype: ArchetypeTag | null;
    echoArts: EchoArtsSnapshot;
  }): void {
    const showGameplayTouch = params.state === 'PLAYING' && this.enabled;
    this.container?.classList.toggle('hidden', !showGameplayTouch);
    if (!showGameplayTouch && this.pointerToAction.size > 0) {
      this.releaseAll();
    }

    const showPauseBtn = params.state === 'PLAYING' || params.state === 'PAUSED';
    this.btnPause?.classList.toggle('hidden', !showPauseBtn);
    if (this.btnPause) {
      this.btnPause.textContent = params.state === 'PAUSED' ? '▶' : '❚❚';
    }

    this.btnIntroSkip?.classList.toggle('hidden', params.state !== 'INTRO');
    this.pauseActions?.classList.toggle('hidden', params.state !== 'PAUSED');
    if (this.btnPauseRestart) {
      this.btnPauseRestart.textContent = params.inGauntlet ? 'LEAVE GAUNTLET' : 'RESTART';
    }
    if (this.btnPauseAudio) {
      this.btnPauseAudio.textContent = params.muted ? 'AUDIO: OFF' : 'AUDIO: ON';
    }
    if (this.btnPauseEffects) {
      this.btnPauseEffects.textContent = params.reducedEffects ? 'EFFECTS: LOW' : 'EFFECTS: FULL';
    }

    if (showGameplayTouch) {
      this.archetypeCluster?.classList.toggle('hidden', !params.archetype);
      for (const btn of this.archetypeButtons) {
        const active = btn.dataset.archetype === params.archetype;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      }
      for (const btn of this.artButtons) this.syncArtButton(btn, params.echoArts);
      this.btnInteract?.classList.toggle('hidden', !params.hasInteract);
      this.btnPulse?.classList.toggle('dimmed', !params.canPulse);
      this.btnDash?.classList.toggle('locked', !params.hasDash);
      this.btnDash?.classList.toggle('dimmed', params.hasDash && !params.dashReady);
    }
  }

  /** The button fills back up as its cooldown runs, with the seconds left in place of the name. */
  private syncArtButton(btn: HTMLButtonElement, arts: EchoArtsSnapshot): void {
    const slot = arts.slots[btn.dataset.art as ArchetypeTag];
    const label = slot.isReady ? slot.shortLabel : String(Math.ceil(slot.remainingSec));
    const state = `${label}|${Math.round(slot.readyRatio * 40)}|${arts.boosted}`;
    if (btn.dataset.state === state) return;
    btn.dataset.state = state;
    btn.firstElementChild!.textContent = label;
    btn.style.setProperty('--ready', `${Math.round(slot.readyRatio * 100)}%`);
    btn.classList.toggle('cooling', !slot.isReady);
    btn.classList.toggle('boosted', arts.boosted);
  }
}
