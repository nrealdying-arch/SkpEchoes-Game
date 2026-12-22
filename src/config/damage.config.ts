/** HP the player loses per hit. Heroes have 80 to 140 HP; 20 is a fifth of the middle one's. */
export const PLAYER_DAMAGE = {
  fall: 20,
  mobTouch: 18,
  mobShot: 16,
  bossTouch: 20,
  bossSwing: 24,
  bossShot: 18,
  bossShockwave: 18,
  bossLockedOrb: 22,
  bossBeam: 26,
};

/** A wave mob's HP: three swings of the weakest hero, or two of the archetype that counters it. */
export const WAVE_MOB_HP = 3;
export const WAVE_COUNTER_MULTIPLIER = 1.55;
/** Wave mobs near the player take this share of an attack that landed on something else. */
export const WAVE_SPLASH_RATIO = 0.65;
export const WAVE_SPLASH_RADIUS = 288;
export const WAVE_SPLASH_FINISHER_MULTIPLIER = 1.35;
/** Added to the boss's bar for each wave mob the player defeats. */
export const WAVE_DEFEAT_STAGGER = 5;

/** HP restored by the Aegis hero's skill. */
export const AEGIS_PULSE_HEAL = 20;
