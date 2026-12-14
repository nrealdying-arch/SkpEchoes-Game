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

export async function loadAllAssets(onProgress?: (ratio: number) => void): Promise<GameAssets> {
  const base = import.meta.env.BASE_URL;
  const manifestRes = await fetch(`${base}assets/sprites/manifest.json`);
  const manifest = (await manifestRes.json()) as SpriteManifest;

  const entries: Array<[string, string]> = [
    ['keyart_title', `${base}assets/art/keyart_title.jpg`],
    ['keyart_intro1', `${base}assets/art/keyart_intro1.jpg`],
    ['keyart_intro2', `${base}assets/art/keyart_intro2.jpg`],
    ['bg_zone1', `${base}assets/art/bg_zone1.jpg`],
    ['bg_zone2', `${base}assets/art/bg_zone2.jpg`],
    ['bg_zone3', `${base}assets/art/bg_zone3.jpg`],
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

  const images: Record<string, HTMLImageElement> = {};
  let loaded = 0;
  await Promise.all(
    entries.map(async ([key, url]) => {
      images[key] = await loadImage(url);
      loaded++;
      onProgress?.(loaded / entries.length);
    })
  );

  return { manifest, images };
}
