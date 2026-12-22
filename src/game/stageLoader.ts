import {
  Material,
  Mesh,
  Object3D,
  SkinnedMesh,
  Texture,
  type AnimationClip,
  type WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface LoadedModel {
  scene: Object3D;
  clips: AnimationClip[];
}

/**
 * Holds only the models the current stage needs. Moving to another stage keeps
 * the ones both stages share and frees the rest from RAM and VRAM.
 */
export class StageLoader {
  private loader = new GLTFLoader();
  private models = new Map<string, LoadedModel>();
  private pending = new Map<string, Promise<void>>();
  private wanted = new Set<string>();

  constructor(
    private baseUrl: string,
    private renderer: WebGLRenderer,
    private maxTextureSize: number
  ) {}

  public get(file: string): LoadedModel | undefined {
    return this.models.get(file);
  }

  public async setStage(files: string[]): Promise<void> {
    this.wanted = new Set(files);
    for (const [file, model] of this.models) {
      if (this.wanted.has(file)) continue;
      this.models.delete(file);
      disposeModel(model.scene);
    }
    this.renderer.renderLists.dispose();
    await Promise.all([...this.wanted].map((file) => this.load(file)));
  }

  private load(file: string): Promise<void> {
    if (this.models.has(file)) return Promise.resolve();
    const running = this.pending.get(file);
    if (running) return running;

    const job = this.fetchModel(file)
      .catch((err) => console.warn(`Model ${file} could not be loaded; using its sprite instead.`, err))
      .finally(() => this.pending.delete(file));
    this.pending.set(file, job);
    return job;
  }

  private async fetchModel(file: string): Promise<void> {
    const gltf = await this.loader.loadAsync(this.baseUrl + file);
    try {
      await shrinkTextures(gltf.scene, this.maxTextureSize);
    } catch (err) {
      disposeModel(gltf.scene);
      throw err;
    }
    // The player may have left the stage while this was downloading
    if (!this.wanted.has(file)) {
      disposeModel(gltf.scene);
      return;
    }
    this.models.set(file, { scene: gltf.scene, clips: gltf.animations });
  }
}

function collectTextures(root: Object3D): Set<Texture> {
  const textures = new Set<Texture>();
  forEachMaterial(root, (material) => {
    for (const value of Object.values(material)) {
      if (value instanceof Texture) textures.add(value);
    }
  });
  return textures;
}

function forEachMaterial(root: Object3D, visit: (material: Material) => void): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const materials: Material[] = Array.isArray(node.material) ? node.material : [node.material];
    materials.forEach(visit);
  });
}

/** Enemies are at most ~215px tall on screen, so 2048px source maps only waste memory. */
async function shrinkTextures(root: Object3D, maxSize: number): Promise<void> {
  // glTF textures can share one image (e.g. packed roughness/metallic), so resize each image once
  const resized = new Map<ImageBitmap, ImageBitmap>();
  for (const texture of collectTextures(root)) {
    const image: unknown = texture.image;
    if (!(image instanceof ImageBitmap)) continue;
    const scale = maxSize / Math.max(image.width, image.height);
    if (scale >= 1) continue;

    let small = resized.get(image);
    if (!small) {
      small = await createImageBitmap(image, {
        resizeWidth: Math.max(1, Math.round(image.width * scale)),
        resizeHeight: Math.max(1, Math.round(image.height * scale)),
        resizeQuality: 'high',
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
      });
      resized.set(image, small);
    }
    texture.image = small;
    texture.needsUpdate = true;
  }
  resized.forEach((_, original) => original.close());
}

function disposeModel(root: Object3D): void {
  const textures = collectTextures(root);
  forEachMaterial(root, (material) => material.dispose());
  root.traverse((node) => {
    if (node instanceof Mesh) node.geometry.dispose();
    if (node instanceof SkinnedMesh) node.skeleton.dispose();
  });
  textures.forEach((texture) => {
    texture.dispose();
    const image: unknown = texture.image;
    if (image instanceof ImageBitmap) image.close();
  });
}
