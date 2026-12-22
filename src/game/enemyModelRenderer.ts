import {
  AnimationMixer,
  Box3,
  DirectionalLight,
  Group,
  LoopOnce,
  LoopRepeat,
  MathUtils,
  Object3D,
  OrthographicCamera,
  PMREMGenerator,
  Scene,
  SkinnedMesh,
  Vector3,
  WebGLRenderer,
  type AnimationAction,
  type WebGLRenderTarget,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { ModelView, MonsterAssetSpec } from '../config/monsters.config';
import type { Enemy } from '../types';
import { getEnemyAction, type EnemyAction } from './bossStateMachine';
import { StageLoader, type LoadedModel } from './stageLoader';

const MAX_FRAME = 420;
/** Share of the frame below the feet, so weapons that dip under the ground are not cut. */
const FLOOR_MARGIN = 0.12;
const FADE_SECONDS = 0.08;
const TURN_SPEED = 14;

/** Where a model ended up in the 2D world: its weak point and the top of its rest pose. */
export interface DrawnModel {
  coreX: number;
  coreY: number;
  top: number;
}

interface Instance {
  /** Yaw and lean. Contains the model scaled to world pixels with its feet at the origin. */
  pivot: Group;
  mixer: AnimationMixer;
  actions: Partial<Record<EnemyAction, AnimationAction>>;
  current: AnimationAction | null;
  core: Object3D | null;
  lastState: Enemy['aiState'] | null;
  lastAnimTimer: number;
}

/**
 * Draws enemies with WebGL on a small hidden canvas and copies each one into the
 * game's 2D canvas. One three.js unit equals one world pixel.
 */
export class EnemyModelRenderer {
  private gl: WebGLRenderer;
  private scene = new Scene();
  private camera = new OrthographicCamera();
  private loader: StageLoader;
  private instances = new Map<string, Instance>();
  private corePosition = new Vector3();
  private lost = false;
  private environmentTarget: WebGLRenderTarget | null = null;

  constructor(baseUrl: string, maxTextureSize: number) {
    this.gl = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    this.gl.setPixelRatio(1);
    this.gl.setSize(MAX_FRAME, MAX_FRAME, false);
    this.gl.setScissorTest(true);
    // Sprites take over until the browser gives the context back
    this.gl.domElement.addEventListener('webglcontextlost', () => (this.lost = true));
    this.gl.domElement.addEventListener('webglcontextrestored', () => {
      this.buildEnvironment();
      this.lost = false;
    });

    this.buildEnvironment();
    const moon = new DirectionalLight('#dfe8ff', 1.7);
    moon.position.set(-1, 2, 3);
    const rim = new DirectionalLight('#9cc4ff', 2.6);
    rim.position.set(2, 1.5, -2);
    this.scene.add(moon, rim);

    this.loader = new StageLoader(baseUrl, this.gl, maxTextureSize);
  }

  public setStage(files: string[]): Promise<void> {
    this.dropInstances();
    return this.loader.setStage(files);
  }

  /** Returns null when the caller should draw the sprite instead. */
  public draw(ctx: CanvasRenderingContext2D, enemy: Enemy, spec: MonsterAssetSpec, time: number): DrawnModel | null {
    if (this.lost) return null;
    const model = this.loader.get(spec.file);
    if (!model) return null;

    let instance = this.instances.get(enemy.id);
    if (!instance) {
      instance = createInstance(model, spec, enemy);
      this.instances.set(enemy.id, instance);
    }
    const { view } = spec;
    this.animate(instance, enemy, view);

    const size = Math.min(view.frame, MAX_FRAME);
    const floor = size * FLOOR_MARGIN;
    this.setFrame(size, floor);
    this.scene.add(instance.pivot);
    this.gl.render(this.scene, this.camera);
    this.scene.remove(instance.pivot);

    const footX = enemy.x + enemy.w / 2;
    const hover = view.hover ? view.hover * (1 + Math.sin(time * 3.5)) : 0;
    const footY = enemy.y + enemy.h - hover;
    ctx.drawImage(
      this.gl.domElement,
      0,
      MAX_FRAME - size,
      size,
      size,
      footX - size / 2,
      footY + floor - size,
      size,
      size
    );

    const height = view.height * spec.defaultScale;
    const top = footY - height;
    if (!instance.core) return { coreX: footX, coreY: footY - height * 0.5, top };
    instance.core.getWorldPosition(this.corePosition);
    return { coreX: footX + this.corePosition.x, coreY: footY - this.corePosition.y, top };
  }

  private setFrame(size: number, floor: number): void {
    this.camera.left = -size / 2;
    this.camera.right = size / 2;
    this.camera.bottom = -floor;
    this.camera.top = size - floor;
    this.camera.near = 1;
    this.camera.far = 4000;
    this.camera.position.set(0, 0, 2000);
    this.camera.updateProjectionMatrix();
    this.gl.setViewport(0, 0, size, size);
    this.gl.setScissor(0, 0, size, size);
  }

  private animate(instance: Instance, enemy: Enemy, view: ModelView): void {
    // animTimer stands still while paused or in hitstop, and starts over when the enemy respawns
    const dt = MathUtils.clamp(enemy.animTimer - instance.lastAnimTimer, 0, 0.1);
    instance.lastAnimTimer = enemy.animTimer;

    // The attack clip's follow-through plays on into the recovery
    const followThrough =
      enemy.aiState === 'recover' && instance.current === instance.actions.attack && instance.current?.isRunning();
    if (instance.lastState !== enemy.aiState && !followThrough) {
      instance.lastState = enemy.aiState;
      play(instance, getEnemyAction(enemy.aiState), enemy.stateTimer);
    }
    instance.mixer.update(dt);

    const yaw = MathUtils.degToRad(view.yaw) * enemy.facing;
    instance.pivot.rotation.y = MathUtils.damp(instance.pivot.rotation.y, yaw, TURN_SPEED, dt);
    instance.pivot.updateMatrixWorld(true);
  }

  private buildEnvironment(): void {
    const generator = new PMREMGenerator(this.gl);
    const room = new RoomEnvironment();
    // Disposing only the texture would keep the render target's framebuffers
    this.environmentTarget?.dispose();
    this.environmentTarget = generator.fromScene(room, 0.04);
    this.scene.environment = this.environmentTarget.texture;
    this.scene.environmentIntensity = 0.4;
    room.dispose();
    generator.dispose();
  }

  private dropInstances(): void {
    for (const instance of this.instances.values()) {
      instance.mixer.stopAllAction();
      instance.mixer.uncacheRoot(instance.mixer.getRoot());
      // Clones share geometry and materials with the cached model but own their skeleton
      instance.pivot.traverse((node) => {
        if (node instanceof SkinnedMesh) node.skeleton.dispose();
      });
    }
    this.instances.clear();
  }
}

function createInstance(model: LoadedModel, spec: MonsterAssetSpec, enemy: Enemy): Instance {
  const root = cloneSkinned(model.scene);
  root.updateMatrixWorld(true);

  const box = new Box3().setFromObject(root, true);
  const ground = root.getObjectByName('Socket_Ground')?.getWorldPosition(new Vector3());
  const floorY = ground?.y ?? box.min.y;
  const centre = ground ?? box.getCenter(new Vector3());
  const scale = (spec.view.height * spec.defaultScale) / Math.max(1e-6, box.max.y - floorY);

  const fitted = new Group();
  fitted.scale.setScalar(scale);
  fitted.position.set(-centre.x * scale, -floorY * scale, -centre.z * scale);
  fitted.add(root);
  const pivot = new Group();
  pivot.rotation.y = MathUtils.degToRad(spec.view.yaw) * enemy.facing;
  pivot.add(fitted);
  // Skinned meshes keep rest-pose bounds, which would cull wide attack poses
  root.traverse((node) => (node.frustumCulled = false));

  const mixer = new AnimationMixer(root);
  const actions: Instance['actions'] = {};
  for (const name of ['idle', 'telegraph', 'attack', 'stagger'] as const) {
    const clip = model.clips.find((c) => c.name.toLowerCase() === name);
    if (clip) actions[name] = mixer.clipAction(clip);
  }

  let core = root.getObjectByName('Socket_Core') ?? null;
  if (!core && spec.sockets) {
    // Blender is Z up, glTF is Y up
    const [x, y, z] = spec.sockets.core;
    core = new Object3D();
    core.position.set(x, z, -y);
    root.add(core);
  }

  return {
    pivot,
    mixer,
    actions,
    current: null,
    core,
    lastState: null,
    lastAnimTimer: enemy.animTimer,
  };
}

function play(instance: Instance, name: EnemyAction, stateSeconds: number): void {
  const next = instance.actions[name] ?? instance.actions.idle;
  if (!next) return;
  const looping = next === instance.actions.idle;
  if (looping && instance.current === next) return;

  next.reset();
  next.setLoop(looping ? LoopRepeat : LoopOnce, Infinity);
  next.clampWhenFinished = !looping;
  // Fit the wind-up and stagger to the AI's own timing, so the wind-up ends exactly when the hit starts.
  // The attack keeps its speed because its clip also covers the recovery.
  const fitted = (name === 'telegraph' || name === 'stagger') && !looping && stateSeconds > 0;
  next.timeScale = fitted ? next.getClip().duration / stateSeconds : 1;
  if (instance.current && instance.current !== next) {
    next.crossFadeFrom(instance.current, FADE_SECONDS, false);
  }
  next.play();
  instance.current = next;
}
