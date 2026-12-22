import { ZoneData, ZoneId } from './types';

export function createWorld(): Record<ZoneId, ZoneData> {
  // ZONE 1: Twilight Gate & Shrine Courtyard — Boss 1: Gatekeeper Husk
  const zone1: ZoneData = {
    id: 'zone1',
    name: 'Twilight Gate & Shrine Courtyard',
    subtitle: 'Stage 1 / 9  •  Suankularb Entrance',
    width: 2850,
    height: 760,
    bgKey: 'bg_zone1',
    ambientDarkness: 0.66,
    ambientTint: [8, 12, 30],
    groundY: 630,
    platforms: [
      { x: 0, y: 630, w: 920, h: 150, kind: 'stone', mossy: true },
      { x: 1060, y: 630, w: 720, h: 150, kind: 'stone', mossy: true },
      { x: 1780, y: 585, w: 1070, h: 195, kind: 'stone', mossy: true },

      { x: 640, y: 535, w: 185, h: 24, kind: 'oneway', mossy: true },
      { x: 905, y: 470, w: 190, h: 24, kind: 'oneway', mossy: true },
      { x: 1210, y: 515, w: 210, h: 24, kind: 'oneway', mossy: true },
      { x: 1475, y: 430, w: 225, h: 24, kind: 'oneway', mossy: true },
      { x: 1120, y: 345, w: 240, h: 24, kind: 'oneway', mossy: true },

      // Boss arena tactical ledges
      { x: 2050, y: 465, w: 170, h: 22, kind: 'oneway', mossy: true },
      { x: 2420, y: 465, w: 170, h: 22, kind: 'oneway', mossy: true },

      { x: -40, y: 0, w: 40, h: 760, kind: 'stone' },
      { x: 2845, y: 0, w: 40, h: 760, kind: 'stone' },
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
        x: 1835,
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
      { type: 'prop_lamp', x: 1960, y: 585, scale: 0.92 },
      { type: 'prop_lamp', x: 2660, y: 585, scale: 0.92 },
    ],
    portals: [
      {
        x: 2735,
        y: 440,
        w: 95,
        h: 145,
        targetZone: 'zone2',
        spawnX: 115,
        spawnY: 620,
        label: 'Stage 2: Main Building Corridors',
        requiresBossDefeated: true,
      },
    ],
    enemySpawns: [
      { id: 'z1_husk_1', type: 'husk', x: 1290, y: 630, patrolMinX: 1110, patrolMaxX: 1620 },
      { id: 'z1_wraith_1', type: 'wraith', x: 1560, y: 365, patrolMinX: 1360, patrolMaxX: 1760 },
      {
        id: 'boss_gatekeeper',
        type: 'boss',
        x: 2480,
        y: 585,
        patrolMinX: 1940,
        patrolMaxX: 2710,
        bossName: 'GATEKEEPER OF THE ROSE GATE',
        bossHp: 36,
        bossTint: 'hue-rotate(-20deg) saturate(1.2)',
        bossVariant: 1,
        triggerX: 1980,
      },
    ],
  };

  // ZONE 2: Whispering Corridors & Discipline Wing — Boss 2: Discipline Proctor
  const zone2: ZoneData = {
    id: 'zone2',
    name: 'Whispering Corridors & Discipline Wing',
    subtitle: 'Stage 2 / 9  •  Second Floor Hallways',
    width: 3150,
    height: 820,
    bgKey: 'bg_zone2',
    ambientDarkness: 0.78,
    ambientTint: [6, 9, 24],
    groundY: 675,
    platforms: [
      { x: 0, y: 675, w: 1180, h: 160, kind: 'corridor', mossy: true },
      { x: 1345, y: 675, w: 690, h: 160, kind: 'corridor', mossy: true },
      { x: 2290, y: 675, w: 860, h: 160, kind: 'corridor', mossy: true },

      { x: 350, y: 565, w: 220, h: 24, kind: 'oneway', mossy: true },
      { x: 640, y: 470, w: 340, h: 26, kind: 'corridor', mossy: true },
      { x: 1055, y: 550, w: 215, h: 24, kind: 'oneway', mossy: true },

      { x: 80, y: 385, w: 460, h: 28, kind: 'corridor', mossy: true },
      { x: 475, y: 210, w: 38, h: 175, kind: 'secret_wall', id: 'secret_discipline_wall', revealed: false },
      { x: 40, y: 185, w: 480, h: 30, kind: 'corridor' },

      { x: 1110, y: 425, w: 195, h: 24, kind: 'oneway', mossy: true },
      { x: 1370, y: 345, w: 430, h: 28, kind: 'corridor', mossy: true },
      { x: 1890, y: 455, w: 185, h: 24, kind: 'oneway', mossy: true },

      // Boss arena ledges
      { x: 2450, y: 540, w: 180, h: 22, kind: 'oneway', mossy: true },
      { x: 2800, y: 540, w: 180, h: 22, kind: 'oneway', mossy: true },

      { x: -40, y: 0, w: 40, h: 820, kind: 'corridor' },
      { x: 3145, y: 0, w: 40, h: 820, kind: 'corridor' },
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
        lore: '“The Proctor locked the upper stairwell to keep the twilight from escaping—forgetting that shadow breeds in locked rooms.”',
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
      { type: 'prop_lamp', x: 2380, y: 675, scale: 0.88 },
      { type: 'prop_lamp', x: 2980, y: 675, scale: 0.88 },
    ],
    portals: [
      {
        x: 10,
        y: 530,
        w: 75,
        h: 145,
        targetZone: 'zone1',
        spawnX: 2640,
        spawnY: 575,
        label: 'Return to Stage 1',
      },
      {
        x: 3035,
        y: 530,
        w: 95,
        h: 145,
        targetZone: 'zone3',
        spawnX: 115,
        spawnY: 615,
        label: 'Stage 3: Rooftop Sanctuary',
        requiresBossDefeated: true,
      },
    ],
    enemySpawns: [
      { id: 'z2_husk_1', type: 'husk', x: 760, y: 675, patrolMinX: 520, patrolMaxX: 1080 },
      { id: 'z2_wraith_1', type: 'wraith', x: 910, y: 370, patrolMinX: 670, patrolMaxX: 1130 },
      { id: 'z2_husk_2', type: 'husk', x: 1650, y: 675, patrolMinX: 1400, patrolMaxX: 1960 },
      {
        id: 'boss_proctor',
        type: 'boss',
        x: 2820,
        y: 675,
        patrolMinX: 2340,
        patrolMaxX: 3010,
        bossName: 'THE DISCIPLINE PROCTOR',
        bossHp: 44,
        bossTint: 'hue-rotate(170deg) saturate(1.3)',
        bossVariant: 2,
        bossSpriteKey: 'boss_2',
        triggerX: 2350,
      },
    ],
  };

  // ZONE 3: Shattered Upper Wing & Rooftop — Boss 3: Warden of Silence
  const zone3: ZoneData = {
    id: 'zone3',
    name: 'Shattered Upper Wing & Rooftop',
    subtitle: 'Stage 3 / 9  •  Sanctuary of Silence',
    width: 2620,
    height: 760,
    bgKey: 'bg_zone3',
    ambientDarkness: 0.66,
    ambientTint: [9, 11, 30],
    groundY: 630,
    platforms: [
      { x: 0, y: 630, w: 500, h: 150, kind: 'roof', mossy: true },
      { x: 770, y: 600, w: 280, h: 180, kind: 'roof', mossy: true },
      { x: 520, y: 465, w: 205, h: 24, kind: 'oneway', mossy: true },
      { x: 1210, y: 630, w: 1410, h: 150, kind: 'roof', mossy: true },

      { x: 1550, y: 495, w: 175, h: 22, kind: 'oneway', mossy: true },
      { x: 2060, y: 495, w: 175, h: 22, kind: 'oneway', mossy: true },

      { x: -40, y: 0, w: 40, h: 760, kind: 'roof' },
      { x: 2615, y: 0, w: 40, h: 760, kind: 'roof' },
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
      { type: 'prop_lamp', x: 2425, y: 630, scale: 0.94 },
    ],
    portals: [
      {
        x: 10,
        y: 485,
        w: 75,
        h: 145,
        targetZone: 'zone2',
        spawnX: 2940,
        spawnY: 660,
        label: 'Return to Stage 2',
      },
      {
        x: 2505,
        y: 485,
        w: 95,
        h: 145,
        targetZone: 'zone4',
        spawnX: 115,
        spawnY: 620,
        label: 'Stage 4: Flooded Library Archives',
        requiresBossDefeated: true,
      },
    ],
    enemySpawns: [
      { id: 'z3_wraith_1', type: 'wraith', x: 920, y: 460, patrolMinX: 740, patrolMaxX: 1120 },
      {
        id: 'boss_warden',
        type: 'boss',
        x: 2140,
        y: 630,
        patrolMinX: 1490,
        patrolMaxX: 2450,
        bossName: 'THE WARDEN OF SILENCE',
        bossHp: 52,
        bossTint: 'none',
        bossVariant: 3,
        bossSpriteKey: 'boss_3',
        triggerX: 1520,
      },
    ],
  };

  // ZONE 4: Flooded Library & Archive Halls — Boss 4: Archivist of Forgotten Tomes
  const zone4: ZoneData = {
    id: 'zone4',
    name: 'Flooded Library & Archive Halls',
    subtitle: 'Stage 4 / 9  •  Sunken Knowledge Wing',
    width: 2800,
    height: 780,
    bgKey: 'bg_zone4',
    ambientDarkness: 0.74,
    ambientTint: [4, 18, 36],
    groundY: 640,
    platforms: [
      { x: 0, y: 640, w: 680, h: 150, kind: 'corridor', mossy: true },
      { x: 860, y: 640, w: 540, h: 150, kind: 'corridor', mossy: true },
      { x: 1580, y: 640, w: 1220, h: 150, kind: 'corridor', mossy: true },

      // Library bookshelf tiers
      { x: 420, y: 520, w: 200, h: 24, kind: 'oneway', mossy: true },
      { x: 690, y: 430, w: 220, h: 24, kind: 'oneway', mossy: true },
      { x: 1020, y: 500, w: 210, h: 24, kind: 'oneway', mossy: true },
      { x: 1320, y: 400, w: 220, h: 24, kind: 'oneway', mossy: true },

      // Boss arena floating archive platforms
      { x: 1850, y: 505, w: 185, h: 22, kind: 'oneway', mossy: true },
      { x: 2260, y: 465, w: 195, h: 22, kind: 'oneway', mossy: true },

      { x: -40, y: 0, w: 40, h: 780, kind: 'corridor' },
      { x: 2795, y: 0, w: 40, h: 780, kind: 'corridor' },
    ],
    shrines: [
      {
        id: 'shrine_library',
        x: 310,
        y: 640,
        name: 'Archive Reading Shrine',
        lit: false,
      },
    ],
    glyphs: [
      {
        id: 'glyph_library',
        x: 1420,
        y: 350,
        title: 'Echo of Ink & Rain',
        lore: '“Every exam paper and handwritten note sank beneath the archive floor—yet the Archivist still grades the silence.”',
        revealed: false,
        collected: false,
      },
    ],
    barriers: [],
    relics: [],
    props: [
      { type: 'prop_lamp', x: 180, y: 640, scale: 0.9 },
      { type: 'prop_desk', x: 520, y: 640, scale: 0.72 },
      { type: 'prop_desk', x: 1080, y: 640, scale: 0.72, flip: true },
      { type: 'prop_lamp', x: 1710, y: 640, scale: 0.92 },
      { type: 'prop_lamp', x: 2560, y: 640, scale: 0.92 },
    ],
    portals: [
      {
        x: 10,
        y: 495,
        w: 75,
        h: 145,
        targetZone: 'zone3',
        spawnX: 2420,
        spawnY: 620,
        label: 'Return to Stage 3',
      },
      {
        x: 2685,
        y: 495,
        w: 95,
        h: 145,
        targetZone: 'zone5',
        spawnX: 115,
        spawnY: 620,
        label: 'Stage 5: Clocktower Ascent',
        requiresBossDefeated: true,
      },
    ],
    enemySpawns: [
      { id: 'z4_husk_1', type: 'husk', x: 1060, y: 640, patrolMinX: 890, patrolMaxX: 1340 },
      { id: 'z4_wraith_1', type: 'wraith', x: 780, y: 340, patrolMinX: 600, patrolMaxX: 1020 },
      { id: 'z4_wraith_2', type: 'wraith', x: 1420, y: 310, patrolMinX: 1200, patrolMaxX: 1580 },
      {
        id: 'boss_archivist',
        type: 'boss',
        x: 2360,
        y: 640,
        patrolMinX: 1660,
        patrolMaxX: 2630,
        bossName: 'ARCHIVIST OF FORGOTTEN TOMES',
        bossHp: 60,
        bossTint: 'hue-rotate(115deg) saturate(1.4) brightness(1.08)',
        bossVariant: 4,
        bossSpriteKey: 'boss_4',
        triggerX: 1700,
      },
    ],
  };

  // ZONE 5: Clocktower Ascent & Bell Foundry — Boss 5: Phantom of the Brass Pendulum
  const zone5: ZoneData = {
    id: 'zone5',
    name: 'Clocktower Ascent & Bell Foundry',
    subtitle: 'Stage 5 / 9  •  Belfry of Twilight',
    width: 2850,
    height: 780,
    bgKey: 'bg_zone5',
    ambientDarkness: 0.72,
    ambientTint: [26, 10, 20],
    groundY: 640,
    platforms: [
      { x: 0, y: 640, w: 560, h: 150, kind: 'stone', mossy: true },
      { x: 780, y: 590, w: 320, h: 200, kind: 'stone', mossy: true },
      { x: 1300, y: 640, w: 1550, h: 150, kind: 'stone', mossy: true },

      // Pendulum scaffolding ledges
      { x: 480, y: 495, w: 210, h: 24, kind: 'oneway', mossy: true },
      { x: 1060, y: 470, w: 200, h: 24, kind: 'oneway', mossy: true },
      { x: 820, y: 365, w: 210, h: 24, kind: 'oneway', mossy: true },

      // Boss arena high beams
      { x: 1720, y: 490, w: 180, h: 22, kind: 'oneway', mossy: true },
      { x: 2080, y: 420, w: 180, h: 22, kind: 'oneway', mossy: true },
      { x: 2420, y: 490, w: 180, h: 22, kind: 'oneway', mossy: true },

      { x: -40, y: 0, w: 40, h: 780, kind: 'stone' },
      { x: 2845, y: 0, w: 40, h: 780, kind: 'stone' },
    ],
    shrines: [
      {
        id: 'shrine_clocktower',
        x: 1410,
        y: 640,
        name: 'Belfry Ember Shrine',
        lit: false,
      },
    ],
    glyphs: [
      {
        id: 'glyph_clocktower',
        x: 925,
        y: 315,
        title: 'Echo of the Stopped Hour',
        lore: '“The great clock froze at 16:00—the hour the final bell never finished ringing.”',
        revealed: false,
        collected: false,
      },
    ],
    barriers: [],
    relics: [],
    props: [
      { type: 'prop_lamp', x: 210, y: 640, scale: 0.92 },
      { type: 'prop_lamp', x: 940, y: 590, scale: 0.9 },
      { type: 'prop_lamp', x: 1580, y: 640, scale: 0.94 },
      { type: 'prop_lamp', x: 2620, y: 640, scale: 0.94 },
    ],
    portals: [
      {
        x: 10,
        y: 495,
        w: 75,
        h: 145,
        targetZone: 'zone4',
        spawnX: 2590,
        spawnY: 625,
        label: 'Return to Stage 4',
      },
      {
        x: 2735,
        y: 495,
        w: 95,
        h: 145,
        targetZone: 'zone6',
        spawnX: 115,
        spawnY: 620,
        label: 'Stage 6: Astral Eclipse Sanctuary',
        requiresBossDefeated: true,
      },
    ],
    enemySpawns: [
      { id: 'z5_husk_1', type: 'husk', x: 920, y: 590, patrolMinX: 800, patrolMaxX: 1060 },
      { id: 'z5_wraith_1', type: 'wraith', x: 640, y: 380, patrolMinX: 460, patrolMaxX: 860 },
      { id: 'z5_wraith_2', type: 'wraith', x: 1180, y: 340, patrolMinX: 1020, patrolMaxX: 1360 },
      {
        id: 'boss_pendulum',
        type: 'boss',
        x: 2360,
        y: 640,
        patrolMinX: 1580,
        patrolMaxX: 2680,
        bossName: 'PHANTOM OF THE BRASS PENDULUM',
        bossHp: 68,
        bossTint: 'hue-rotate(-55deg) saturate(1.6) brightness(1.1)',
        bossVariant: 5,
        bossSpriteKey: 'boss_5',
        triggerX: 1620,
      },
    ],
  };

  // ZONE 6: Astral Sanctuary of the Fallen School — Boss 6: Sovereign of the Eclipse
  const zone6: ZoneData = {
    id: 'zone6',
    name: 'Astral Sanctuary of the Eclipse',
    subtitle: 'Stage 6 / 9  •  Eclipse Summit',
    width: 2400,
    height: 760,
    bgKey: 'bg_zone6',
    ambientDarkness: 0.72,
    ambientTint: [20, 6, 34],
    groundY: 630,
    platforms: [
      { x: 0, y: 630, w: 620, h: 150, kind: 'roof', mossy: true },
      { x: 800, y: 630, w: 1600, h: 150, kind: 'roof', mossy: true },

      // Boss grand arena platforms
      { x: 1120, y: 495, w: 185, h: 22, kind: 'oneway', mossy: true },
      { x: 1510, y: 410, w: 220, h: 22, kind: 'oneway', mossy: true },
      { x: 1920, y: 495, w: 185, h: 22, kind: 'oneway', mossy: true },

      { x: -40, y: 0, w: 40, h: 760, kind: 'roof' },
      { x: 2395, y: 0, w: 40, h: 760, kind: 'roof' },
    ],
    shrines: [
      {
        id: 'shrine_eclipse',
        x: 380,
        y: 630,
        name: 'Astral Summit Shrine',
        lit: false,
      },
    ],
    glyphs: [
      {
        id: 'glyph_eclipse',
        x: 1620,
        y: 355,
        title: 'Echo of Dawn’s Promise',
        lore: '“When the Sovereign falls, the rose-sky dawn shall return to Suankularb Pathumthani.”',
        revealed: true,
        collected: false,
      },
    ],
    barriers: [],
    relics: [],
    props: [
      { type: 'prop_lamp', x: 210, y: 630, scale: 0.95 },
      { type: 'prop_lamp', x: 960, y: 630, scale: 0.95 },
      { type: 'prop_lamp', x: 2220, y: 630, scale: 0.95 },
    ],
    portals: [
      {
        x: 10,
        y: 485,
        w: 75,
        h: 145,
        targetZone: 'zone5',
        spawnX: 2630,
        spawnY: 625,
        label: 'Return to Stage 5',
      },
      {
        x: 2285,
        y: 485,
        w: 95,
        h: 145,
        targetZone: 'zone7',
        spawnX: 115,
        spawnY: 630,
        label: 'Stage 7: Parcel & PR Room',
        requiresBossDefeated: true,
      },
    ],
    enemySpawns: [
      {
        id: 'boss_sovereign',
        type: 'boss',
        x: 1960,
        y: 630,
        patrolMinX: 920,
        patrolMaxX: 2260,
        bossName: 'SOVEREIGN OF THE ECLIPSE',
        bossHp: 78,
        bossTint: 'hue-rotate(255deg) saturate(1.7) brightness(1.15)',
        bossVariant: 6,
        bossSpriteKey: 'boss_6',
        triggerX: 1020,
      },
    ],
  };

  // ZONE 7: Parcel & PR Room — Boss 7: Parcel Warden
  const zone7: ZoneData = {
    id: 'zone7',
    name: 'Parcel & PR Room',
    subtitle: 'Stage 7 / 9  •  The Undelivered Wing',
    width: 2900,
    height: 780,
    bgKey: 'bg_zone7',
    ambientDarkness: 0.7,
    ambientTint: [6, 20, 26],
    groundY: 640,
    platforms: [
      { x: 0, y: 640, w: 640, h: 150, kind: 'corridor', mossy: true },
      { x: 810, y: 640, w: 560, h: 150, kind: 'corridor', mossy: true },
      { x: 1530, y: 640, w: 1370, h: 150, kind: 'corridor', mossy: true },

      // Sorting shelves
      { x: 400, y: 525, w: 190, h: 24, kind: 'oneway' },
      { x: 640, y: 420, w: 220, h: 24, kind: 'oneway' },
      { x: 960, y: 510, w: 200, h: 24, kind: 'oneway' },
      { x: 1230, y: 405, w: 220, h: 24, kind: 'oneway' },

      // Boss arena ledges
      { x: 1900, y: 505, w: 180, h: 22, kind: 'oneway' },
      { x: 2280, y: 505, w: 180, h: 22, kind: 'oneway' },

      { x: -40, y: 0, w: 40, h: 780, kind: 'corridor' },
      { x: 2895, y: 0, w: 40, h: 780, kind: 'corridor' },
    ],
    shrines: [{ id: 'shrine_parcel', x: 300, y: 640, name: 'Lost Parcel Shrine', lit: false }],
    glyphs: [
      {
        id: 'glyph_parcel',
        x: 1340,
        y: 355,
        title: 'Echo of the Unclaimed Parcel',
        lore: '“Strike from the glowing floor and the Warden buckles sooner—but step clear before the floor answers.”',
        revealed: false,
        collected: false,
      },
    ],
    barriers: [],
    relics: [],
    props: [
      { type: 'prop_lamp', x: 170, y: 640, scale: 0.9 },
      { type: 'prop_desk', x: 500, y: 640, scale: 0.72 },
      { type: 'prop_desk', x: 1130, y: 640, scale: 0.72, flip: true },
      { type: 'prop_lamp', x: 1600, y: 640, scale: 0.92 },
      { type: 'prop_lamp', x: 2740, y: 640, scale: 0.92 },
    ],
    portals: [
      {
        x: 10,
        y: 495,
        w: 75,
        h: 145,
        targetZone: 'zone6',
        spawnX: 2220,
        spawnY: 615,
        label: 'Return to Stage 6',
      },
      {
        x: 2785,
        y: 495,
        w: 95,
        h: 145,
        targetZone: 'zone8',
        spawnX: 115,
        spawnY: 430,
        label: 'Stage 8: Building 21 Auditorium',
        requiresBossDefeated: true,
      },
    ],
    enemySpawns: [
      { id: 'z7_husk_1', type: 'husk', x: 1000, y: 640, patrolMinX: 840, patrolMaxX: 1290 },
      { id: 'z7_wraith_1', type: 'wraith', x: 760, y: 330, patrolMinX: 580, patrolMaxX: 980 },
      { id: 'z7_husk_2', type: 'husk', x: 1240, y: 640, patrolMinX: 1000, patrolMaxX: 1300 },
      {
        id: 'boss_parcel_warden',
        type: 'boss',
        x: 2420,
        y: 640,
        patrolMinX: 1640,
        patrolMaxX: 2720,
        bossName: 'PARCEL WARDEN',
        bossHp: 88,
        bossVariant: 7,
        bossSpriteKey: 'boss_7',
        triggerX: 1690,
      },
    ],
  };

  // ZONE 8: Building 21 Auditorium — Boss 8: Auditorium Architect
  const zone8: ZoneData = {
    id: 'zone8',
    name: 'Building 21 Auditorium',
    subtitle: 'Stage 8 / 9  •  The Hall That Still Listens',
    width: 3020,
    height: 780,
    bgKey: 'bg_zone8',
    ambientDarkness: 0.7,
    ambientTint: [8, 12, 38],
    groundY: 640,
    platforms: [
      // The seating slopes down to the stage floor
      { x: 0, y: 440, w: 460, h: 350, kind: 'corridor' },
      { x: 460, y: 490, w: 300, h: 300, kind: 'corridor' },
      { x: 760, y: 540, w: 300, h: 250, kind: 'corridor' },
      { x: 1060, y: 590, w: 300, h: 200, kind: 'corridor' },
      { x: 1360, y: 640, w: 1660, h: 150, kind: 'corridor' },

      // Balconies
      { x: 520, y: 365, w: 200, h: 24, kind: 'oneway' },
      { x: 800, y: 300, w: 210, h: 24, kind: 'oneway' },
      { x: 1100, y: 400, w: 200, h: 24, kind: 'oneway' },

      // Boss arena lighting rigs
      { x: 1840, y: 505, w: 185, h: 22, kind: 'oneway' },
      { x: 2110, y: 410, w: 185, h: 22, kind: 'oneway' },
      { x: 2380, y: 505, w: 185, h: 22, kind: 'oneway' },

      { x: -40, y: 0, w: 40, h: 780, kind: 'corridor' },
      { x: 3015, y: 0, w: 40, h: 780, kind: 'corridor' },
    ],
    shrines: [{ id: 'shrine_auditorium', x: 290, y: 440, name: 'Back Row Shrine', lit: false }],
    glyphs: [
      {
        id: 'glyph_auditorium',
        x: 905,
        y: 245,
        title: 'Echo of the Last Rehearsal',
        lore: '“Every seat faced the stage, so every whisper rolled downhill. The Architect kept them all.”',
        revealed: false,
        collected: false,
      },
    ],
    barriers: [],
    relics: [],
    props: [
      { type: 'prop_lamp', x: 170, y: 440, scale: 0.9 },
      { type: 'prop_lamp', x: 1160, y: 590, scale: 0.9 },
      { type: 'prop_lamp', x: 1500, y: 640, scale: 0.92 },
      { type: 'prop_lamp', x: 2860, y: 640, scale: 0.92 },
    ],
    portals: [
      {
        x: 10,
        y: 295,
        w: 75,
        h: 145,
        targetZone: 'zone7',
        spawnX: 2690,
        spawnY: 625,
        label: 'Return to Stage 7',
      },
      {
        x: 2905,
        y: 495,
        w: 95,
        h: 145,
        targetZone: 'zone9',
        spawnX: 115,
        spawnY: 620,
        label: 'Stage 9: Flagpole Crown',
        requiresBossDefeated: true,
      },
    ],
    enemySpawns: [
      { id: 'z8_husk_1', type: 'husk', x: 900, y: 540, patrolMinX: 775, patrolMaxX: 985 },
      { id: 'z8_wraith_1', type: 'wraith', x: 700, y: 270, patrolMinX: 520, patrolMaxX: 880 },
      { id: 'z8_wraith_2', type: 'wraith', x: 1220, y: 310, patrolMinX: 1040, patrolMaxX: 1400 },
      {
        id: 'boss_auditorium_architect',
        type: 'boss',
        x: 2480,
        y: 640,
        patrolMinX: 1560,
        patrolMaxX: 2840,
        bossName: 'AUDITORIUM ARCHITECT',
        bossHp: 98,
        bossVariant: 8,
        bossSpriteKey: 'boss_8',
        triggerX: 1610,
      },
    ],
  };

  // ZONE 9: Flagpole Crown — Final Boss 9: Flagship Sovereign
  const zone9: ZoneData = {
    id: 'zone9',
    name: 'Flagpole Crown',
    subtitle: 'Stage 9 / 9  •  The Last Assembly',
    width: 2560,
    height: 760,
    bgKey: 'bg_zone9',
    ambientDarkness: 0.66,
    ambientTint: [28, 12, 26],
    groundY: 630,
    platforms: [
      { x: 0, y: 630, w: 560, h: 150, kind: 'stone', mossy: true },
      { x: 730, y: 630, w: 1830, h: 150, kind: 'stone', mossy: true },

      // Final Boss grand arena platforms
      { x: 1150, y: 495, w: 185, h: 22, kind: 'oneway', mossy: true },
      { x: 1515, y: 410, w: 210, h: 22, kind: 'oneway', mossy: true },
      { x: 1905, y: 495, w: 185, h: 22, kind: 'oneway', mossy: true },

      { x: -40, y: 0, w: 40, h: 760, kind: 'stone' },
      { x: 2555, y: 0, w: 40, h: 760, kind: 'stone' },
    ],
    shrines: [{ id: 'shrine_flagpole', x: 360, y: 630, name: 'Assembly Yard Shrine', lit: false }],
    glyphs: [
      {
        id: 'glyph_flagpole',
        x: 1620,
        y: 355,
        title: 'Echo of the Morning Assembly',
        lore: '“Raise the rose and sky-blue once more, and every voice in the yard will answer.”',
        revealed: true,
        collected: false,
      },
    ],
    barriers: [],
    relics: [],
    props: [
      { type: 'prop_lamp', x: 200, y: 630, scale: 0.95 },
      { type: 'prop_lamp', x: 850, y: 630, scale: 0.95 },
      { type: 'prop_lamp', x: 2440, y: 630, scale: 0.95 },
    ],
    portals: [
      {
        x: 10,
        y: 485,
        w: 75,
        h: 145,
        targetZone: 'zone8',
        spawnX: 2810,
        spawnY: 625,
        label: 'Return to Stage 8',
      },
    ],
    enemySpawns: [
      {
        id: 'boss_flagship_sovereign',
        type: 'boss',
        x: 2060,
        y: 630,
        patrolMinX: 900,
        patrolMaxX: 2340,
        bossName: 'FLAGSHIP SOVEREIGN',
        bossHp: 110,
        bossVariant: 9,
        bossSpriteKey: 'boss_9',
        triggerX: 960,
      },
    ],
  };

  return { zone1, zone2, zone3, zone4, zone5, zone6, zone7, zone8, zone9 };
}
