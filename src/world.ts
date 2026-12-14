import { ZoneData, ZoneId } from './types';

export function createWorld(): Record<ZoneId, ZoneData> {
  // Ground baseline Y = 610 on 1280x720 virtual screen (world height 720 or 900)
  const zone1: ZoneData = {
    id: 'zone1',
    name: 'Twilight Gate & Shrine Courtyard',
    subtitle: 'Zone I  •  Suankularb Entrance',
    width: 2650,
    height: 760,
    bgKey: 'bg_zone1',
    ambientDarkness: 0.68,
    ambientTint: [8, 12, 30],
    groundY: 630,
    platforms: [
      // Outer gate road & main courtyard floor
      { x: 0, y: 630, w: 920, h: 150, kind: 'stone', mossy: true },
      // Small sunken drainage gap (140px)
      { x: 1060, y: 630, w: 720, h: 150, kind: 'stone', mossy: true },
      // Raised pavilion steps & east gate courtyard
      { x: 1780, y: 585, w: 870, h: 195, kind: 'stone', mossy: true },

      // Elevated stepping stones & courtyard gazebo ledges
      { x: 640, y: 535, w: 185, h: 24, kind: 'oneway', mossy: true },
      { x: 905, y: 470, w: 190, h: 24, kind: 'oneway', mossy: true },
      { x: 1210, y: 515, w: 210, h: 24, kind: 'oneway', mossy: true },
      { x: 1475, y: 430, w: 225, h: 24, kind: 'oneway', mossy: true },
      // High memory balcony over courtyard
      { x: 1120, y: 345, w: 240, h: 24, kind: 'oneway', mossy: true },

      // Main building entry overhang (above Shadow Barrier at x=2280)
      { x: 2230, y: 315, w: 420, h: 95, kind: 'corridor', mossy: true },
      // Left boundary wall
      { x: -40, y: 0, w: 40, h: 760, kind: 'stone' },
      // Right boundary wall above portal
      { x: 2645, y: 0, w: 40, h: 760, kind: 'stone' },
    ],
    shrines: [
      {
        id: 'shrine_courtyard',
        x: 420,
        y: 630,
        name: 'Shrine of Luang Pho Suankularb',
        lit: true,
      },
    ],
    glyphs: [
      {
        id: 'glyph_courtyard',
        x: 1235,
        y: 300,
        title: 'Echo of the Morning Bell',
        lore: '“Beneath rose and sky-blue banners, laughter once echoed across the field. Now only our lantern remembers.”',
        revealed: false,
        collected: false,
      },
    ],
    barriers: [
      {
        id: 'barrier_corridor_entry',
        x: 2265,
        y: 410,
        w: 44,
        h: 175,
        broken: false,
        breakAnim: 0,
      },
    ],
    relics: [],
    props: [
      { type: 'prop_lamp', x: 175, y: 630, scale: 0.92 },
      { type: 'prop_lamp', x: 605, y: 630, scale: 0.9 },
      { type: 'prop_desk', x: 735, y: 630, scale: 0.72 },
      { type: 'prop_lamp', x: 1150, y: 630, scale: 0.92 },
      { type: 'prop_desk', x: 1585, y: 630, scale: 0.72, flip: true },
      { type: 'prop_lamp', x: 1935, y: 585, scale: 0.92 },
      { type: 'prop_lamp', x: 2445, y: 585, scale: 0.9 },
    ],
    portals: [
      {
        x: 2540,
        y: 440,
        w: 95,
        h: 145,
        targetZone: 'zone2',
        spawnX: 115,
        spawnY: 620,
        label: 'Enter Main Building Corridors',
      },
    ],
    enemySpawns: [
      { id: 'z1_husk_1', type: 'husk', x: 1290, y: 630, patrolMinX: 1110, patrolMaxX: 1620 },
      { id: 'z1_wraith_1', type: 'wraith', x: 1560, y: 365, patrolMinX: 1360, patrolMaxX: 1760 },
      { id: 'z1_husk_2', type: 'husk', x: 2050, y: 585, patrolMinX: 1840, patrolMaxX: 2210 },
    ],
  };

  const zone2: ZoneData = {
    id: 'zone2',
    name: 'Whispering Corridors & Discipline Wing',
    subtitle: 'Zone II  •  Second Floor Hallways',
    width: 2950,
    height: 820,
    bgKey: 'bg_zone2',
    ambientDarkness: 0.8,
    ambientTint: [6, 9, 24],
    groundY: 675,
    platforms: [
      // Lower corridor floor left
      { x: 0, y: 675, w: 1180, h: 160, kind: 'corridor', mossy: true },
      // Mid chasm (165px)
      { x: 1345, y: 675, w: 690, h: 160, kind: 'corridor', mossy: true },
      // Lantern-Dash ability-gated chasm (295px wide!) -> leads to stairwell ascent
      { x: 2330, y: 675, w: 620, h: 160, kind: 'corridor', mossy: true },

      // Second-floor balcony platforms (multi-tier Metroidvania flow)
      { x: 350, y: 565, w: 220, h: 24, kind: 'oneway', mossy: true },
      { x: 640, y: 470, w: 340, h: 26, kind: 'corridor', mossy: true },
      { x: 1055, y: 550, w: 215, h: 24, kind: 'oneway', mossy: true },

      // Upper discipline room alcove (hidden behind a Secret Wall revealed by Light Pulse!)
      { x: 80, y: 385, w: 460, h: 28, kind: 'corridor', mossy: true },
      { x: 475, y: 210, w: 38, h: 175, kind: 'secret_wall', id: 'secret_discipline_wall', revealed: false },
      // Ceiling above secret room
      { x: 40, y: 185, w: 480, h: 30, kind: 'corridor' },

      // Stepping ledges to upper-center Lantern-Dash Relic Shrine!
      { x: 1110, y: 425, w: 195, h: 24, kind: 'oneway', mossy: true },
      { x: 1370, y: 345, w: 430, h: 28, kind: 'corridor', mossy: true }, // Relic pedestal sits here!
      { x: 1890, y: 455, w: 185, h: 24, kind: 'oneway', mossy: true },

      // East stairwell ascending toward Zone 3 (reachable after crossing dash chasm)
      { x: 2430, y: 575, w: 190, h: 24, kind: 'oneway', mossy: true },
      { x: 2645, y: 475, w: 270, h: 28, kind: 'corridor', mossy: true },

      // Boundaries
      { x: -40, y: 0, w: 40, h: 820, kind: 'corridor' },
      { x: 2945, y: 0, w: 40, h: 820, kind: 'corridor' },
    ],
    shrines: [
      {
        id: 'shrine_corridor',
        x: 820,
        y: 470,
        name: 'Corridor Watch Shrine',
        lit: false,
      },
    ],
    glyphs: [
      {
        id: 'glyph_discipline',
        x: 215,
        y: 330,
        title: 'Echo of the Silent Ledger',
        lore: '“The Warden locked the upper stairwell to keep the twilight from escaping—forgetting that shadow breeds in locked rooms.”',
        revealed: true,
        collected: false,
      },
    ],
    barriers: [],
    relics: [
      {
        id: 'relic_lantern_dash',
        x: 1585,
        y: 345,
        ability: 'dash',
        collected: false,
      },
    ],
    props: [
      { type: 'prop_lamp', x: 210, y: 675, scale: 0.88 },
      { type: 'prop_desk', x: 470, y: 675, scale: 0.72 },
      { type: 'prop_desk', x: 960, y: 675, scale: 0.72, flip: true },
      { type: 'prop_desk', x: 320, y: 385, scale: 0.7 },
      { type: 'prop_lamp', x: 1445, y: 675, scale: 0.88 },
      { type: 'prop_desk', x: 1740, y: 675, scale: 0.72 },
      { type: 'prop_lamp', x: 2515, y: 675, scale: 0.88 },
    ],
    portals: [
      {
        x: 10,
        y: 530,
        w: 75,
        h: 145,
        targetZone: 'zone1',
        spawnX: 2475,
        spawnY: 575,
        label: 'Return to Courtyard',
      },
      {
        x: 2825,
        y: 330,
        w: 95,
        h: 145,
        targetZone: 'zone3',
        spawnX: 115,
        spawnY: 615,
        label: 'Ascend to Rooftop Sanctuary',
      },
    ],
    enemySpawns: [
      { id: 'z2_husk_1', type: 'husk', x: 760, y: 675, patrolMinX: 520, patrolMaxX: 1080 },
      { id: 'z2_wraith_1', type: 'wraith', x: 910, y: 370, patrolMinX: 670, patrolMaxX: 1130 },
      { id: 'z2_husk_2', type: 'husk', x: 1650, y: 675, patrolMinX: 1400, patrolMaxX: 1960 },
      { id: 'z2_wraith_2', type: 'wraith', x: 1840, y: 290, patrolMinX: 1620, patrolMaxX: 2040 },
      { id: 'z2_wraith_3', type: 'wraith', x: 2560, y: 400, patrolMinX: 2360, patrolMaxX: 2780 },
    ],
  };

  const zone3: ZoneData = {
    id: 'zone3',
    name: 'Shattered Upper Wing & Rooftop',
    subtitle: 'Zone III  •  Sanctuary of Silence',
    width: 2520,
    height: 760,
    bgKey: 'bg_zone3',
    ambientDarkness: 0.66,
    ambientTint: [9, 11, 30],
    groundY: 630,
    platforms: [
      // Arrival rooftop terrace
      { x: 0, y: 630, w: 500, h: 150, kind: 'roof', mossy: true },
      // Dash gap #1 (270px)
      { x: 770, y: 600, w: 280, h: 180, kind: 'roof', mossy: true },
      // High optional memory ledge above gap
      { x: 520, y: 465, w: 205, h: 24, kind: 'oneway', mossy: true },
      // Pre-boss Shrine Terrace & Wide Moonlit Boss Arena (1120px wide!)
      { x: 1210, y: 630, w: 1310, h: 150, kind: 'roof', mossy: true },

      // Boss Arena aerial tactical ledges (great for dodging Warden's slam & pogoing!)
      { x: 1550, y: 495, w: 175, h: 22, kind: 'oneway', mossy: true },
      { x: 2060, y: 495, w: 175, h: 22, kind: 'oneway', mossy: true },

      // Boundaries
      { x: -40, y: 0, w: 40, h: 760, kind: 'roof' },
      { x: 2515, y: 0, w: 40, h: 760, kind: 'roof' },
    ],
    shrines: [
      {
        id: 'shrine_rooftop',
        x: 1320,
        y: 630,
        name: 'Moonlit Rooftop Shrine',
        lit: false,
      },
    ],
    glyphs: [
      {
        id: 'glyph_rooftop',
        x: 620,
        y: 420,
        title: 'Echo of the Final Bell',
        lore: '“Strike the Warden with a burst of Lantern Light as his halberd rises, and his armor of silence will shatter.”',
        revealed: false,
        collected: false,
      },
    ],
    barriers: [],
    relics: [],
    props: [
      { type: 'prop_lamp', x: 260, y: 630, scale: 0.92 },
      { type: 'prop_desk', x: 890, y: 600, scale: 0.72 },
      { type: 'prop_lamp', x: 1475, y: 630, scale: 0.94 },
      { type: 'prop_lamp', x: 2375, y: 630, scale: 0.94 },
    ],
    portals: [
      {
        x: 10,
        y: 485,
        w: 75,
        h: 145,
        targetZone: 'zone2',
        spawnX: 2740,
        spawnY: 465,
        label: 'Descend to Corridors',
      },
    ],
    enemySpawns: [
      { id: 'z3_wraith_1', type: 'wraith', x: 920, y: 460, patrolMinX: 740, patrolMaxX: 1120 },
      { id: 'boss_warden', type: 'boss', x: 2140, y: 630, patrolMinX: 1490, patrolMaxX: 2420 },
    ],
  };

  return { zone1, zone2, zone3 };
}
