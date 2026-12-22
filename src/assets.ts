export interface SpriteMeta {
  file: string;
  frames: number;
  cellW: number;
  cellH: number;
}

export interface PropMeta {
  file: string;
  w: number;
  h: number;
}

export interface SpriteManifest {
  hero: SpriteMeta;
  wraith: SpriteMeta;
  boss: SpriteMeta;
  husk: SpriteMeta;
  props: {
    prop_shrine: PropMeta;
    prop_relic: PropMeta;
    prop_desk: PropMeta;
    prop_lamp: PropMeta;
  };
}

export interface GameAssets {
  manifest: SpriteManifest;
  images: Record<string, HTMLImageElement>;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

function tryLoadImage(src: string): Promise<HTMLImageElement | null> {
  return loadImage(src).catch(() => null);
}

export async function loadAllAssets(onProgress?: (ratio: number) => void): Promise<GameAssets> {
  const base = import.meta.env.BASE_URL;
  const manifestRes = await fetch(`${base}assets/sprites/manifest.json`);
  const manifest = (await manifestRes.json()) as SpriteManifest;

  const requiredEntries: Array<[string, string]> = [
    ['keyart_title', `${base}assets/art/keyart_title.webp`],
    ['keyart_intro1', `${base}assets/art/keyart_intro1.webp`],
    ['keyart_intro2', `${base}assets/art/keyart_intro2.webp`],
    ['bg_zone1', `${base}assets/art/bg_zone1.webp`],
    ['bg_zone2', `${base}assets/art/bg_zone2.webp`],
    ['bg_zone3', `${base}assets/art/bg_zone3.webp`],
    ['hero', `${base}assets/sprites/${manifest.hero.file}`],
    ['wraith', `${base}assets/sprites/${manifest.wraith.file}`],
    ['boss', `${base}assets/sprites/${manifest.boss.file}`],
    ['husk', `${base}assets/sprites/${manifest.husk.file}`],
    ['prop_shrine', `${base}assets/sprites/${manifest.props.prop_shrine.file}`],
    ['prop_relic', `${base}assets/sprites/${manifest.props.prop_relic.file}`],
    ['prop_desk', `${base}assets/sprites/${manifest.props.prop_desk.file}`],
    ['prop_lamp', `${base}assets/sprites/${manifest.props.prop_lamp.file}`],
    ['hud_skp_portrait', `${base}assets/sprites/hud_skp_portrait.png`],
    ['hud_skp_crest', `${base}assets/sprites/hud_skp_crest.png`],
    ['hud_skp_lantern', `${base}assets/sprites/hud_skp_lantern.png`],
  ];

  // Optional custom art for Stages 4-9 & Bosses 2-9 (gracefully falls back if not yet added)
  const optionalEntries: Array<[string, string, string]> = [
    ['bg_zone4', `${base}assets/art/bg_zone4.webp`, 'bg_zone2'],
    ['bg_zone5', `${base}assets/art/bg_zone5.webp`, 'bg_zone1'],
    ['bg_zone6', `${base}assets/art/bg_zone6.webp`, 'bg_zone3'],
    ['bg_zone7', `${base}assets/art/bg_zone7.webp`, 'bg_zone2'],
    ['bg_zone8', `${base}assets/art/bg_zone8.webp`, 'bg_zone4'],
    ['bg_zone9', `${base}assets/art/bg_zone9.webp`, 'bg_zone1'],
    ['boss_2', `${base}assets/sprites/boss_2.webp`, ''],
    ['boss_3', `${base}assets/sprites/boss_3.webp`, ''],
    ['boss_4', `${base}assets/sprites/boss_4.webp`, ''],
    ['boss_5', `${base}assets/sprites/boss_5.webp`, ''],
    ['boss_6', `${base}assets/sprites/boss_6.webp`, ''],
    ['boss_7', `${base}assets/sprites/boss_7.webp`, ''],
    ['boss_8', `${base}assets/sprites/boss_8.webp`, ''],
    ['boss_9', `${base}assets/sprites/boss_9.webp`, ''],
  ];

  const images: Record<string, HTMLImageElement> = {};
  const total = requiredEntries.length + optionalEntries.length;
  let loaded = 0;

  await Promise.all(
    requiredEntries.map(async ([key, url]) => {
      images[key] = await loadImage(url);
      loaded++;
      onProgress?.(loaded / total);
    })
  );

  await Promise.all(
    optionalEntries.map(async ([key, url, fallbackKey]) => {
      const img = await tryLoadImage(url);
      if (img) {
        images[key] = img;
      } else if (fallbackKey && images[fallbackKey]) {
        images[key] = images[fallbackKey];
      }
      loaded++;
      onProgress?.(loaded / total);
    })
  );

  return { manifest, images };
}
