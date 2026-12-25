/**
 * Takes the picture of the model, in these steps:
 *
 *   sun        sixteen small shadow maps, one for each patch of the window: soft daylight
 *   outline    depth and surface directions of everything solid
 *   occlusion  how much of the room each spot sees: dark corners and contact shadows
 *   mirror     what the instrument's mirror sees, drawn from behind the glass
 *   shot       the scene itself in full brightness range; metal mirrors its neighbours from the last picture
 *   sum        the average of all shots since something last moved
 *   print      tone curve, glow, outline of the chosen part (see develop.ts for the looks)
 *
 * Before the first picture everything is rehearsed once without drawing (see `dry`), so that the graphics
 * driver builds all programs side by side in the background and the page stays responsive meanwhile.
 *
 * While the view moves, each frame is a single shot. At rest every frame shifts the pixel grid,
 * the light and the noise a little, and the average settles into a smooth, finely lit picture
 * within about a second. Then nothing is drawn any more until something changes.
 */
import * as THREE from "three";
import { DIM } from "@/lib/specs";
import { BACKDROP, developers, GLOW_DOWN, GLOW_UP, type Look } from "./develop";
import { COUNT_FRAG, FULLSCREEN, ID, IGN, INSIDE, LINEAR_DEPTH, TO_CUT } from "./glsl";
import { grain } from "./grain";
import { furnish, WINDOW } from "./room";

/** 0 is the model. The rest is drawn separately, or not by everyone. */
export const LAYER = { model: 0, overprint: 1, ground: 2, marked: 3, beam: 4 } as const;

const SUNS = 16;
const TILES = 4;
/** Middle of the lit space. Shadow maps are centred here. */
const CENTRE = new THREE.Vector3(0, 30, 20);
const CUT = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
const MIRROR_R = DIM.mirror.r + 1;

const halton = (i: number, b: number) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };

/** Materials that can be cut open or faded for a moment. */
interface Costume { tryOn(section: boolean, fade: number): () => void }

export class Film {
  /** Handed to every material of the model. */
  readonly uniforms = {
    tGrain: { value: grain() },
    tOcclusion: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    tLast: { value: null as THREE.Texture | null },
    tSun: { value: null as THREE.Texture | null },
    uSun: { value: Array.from({ length: SUNS }, () => new THREE.Matrix4()) },
    uSunDir: { value: Array.from({ length: SUNS }, () => new THREE.Vector4()) },
    /** Daylight a table facing up receives with nothing in the way. */
    uOpen: { value: 1 },
    uLens: { value: new THREE.Matrix4() },
    uToLast: { value: new THREE.Matrix4() },
    uPixel: { value: new THREE.Vector2(1, 1) },
    uClip: { value: new THREE.Vector2(1, 1000) },
    uSeed: { value: 0 },
    uMarch: { value: 20 },
    uBack: { value: new THREE.Color() },
    uAspect: { value: 1 },
    tMirror: { value: null as THREE.Texture | null },
    /** World to the picture behind the mirror. */
    uMirror: { value: new THREE.Matrix4() },
    tCount: { value: null as THREE.Texture | null },
    uCounted: { value: 0 },
  };

  look: Look = "colour";
  /** Cut open along the middle. */
  section = false;
  /** Groups to outline. */
  marks: { selected: THREE.Object3D[]; hovered: THREE.Object3D[] } = { selected: [], hovered: [] };
  /** Strength of the light path, 0 to 1, and how dark the room gets for it. */
  beam = 0;
  night = 1;
  /** False while the picture is scrolled out of view. */
  seen = true;
  /** Draws the light path into the current target. Set by <Beam>. */
  drawBeam: ((eye: THREE.PerspectiveCamera) => void) | null = null;
  /** The disc of the instrument's mirror: flat side towards local +y, hollow side towards −y. */
  mirror: THREE.Object3D | null = null;
  /** How large the lit space is: grows as the parts move away from each other. */
  reach = 300;
  /** How many shots to average at rest. */
  goal = 64;
  /** All materials of the model, by part. */
  readonly wardrobe = new Set<Costume>();
  /** Called when the first picture is about to be taken. */
  onReady: (() => void) | null = null;

  /** Programs of the graphics driver: not asked for yet, being built, there. */
  private stage: "empty" | "building" | "ready" = "empty";
  private room: { real: THREE.WebGLRenderTarget; scene: THREE.Scene } | null = null;
  private workshop: ReturnType<typeof furnish> | null = null;
  private later = 0;

  private eye = new THREE.PerspectiveCamera();
  private n = 0;
  private stale = SUNS;
  private fresh = true;
  private tile = 0;
  private round = 0;
  private before = { eye: new Float64Array(33), body: 0, count: 0 };
  private lastLens = new THREE.Matrix4();
  private w = 0;
  private h = 0;

  private shot: THREE.WebGLRenderTarget;
  private outline: THREE.WebGLRenderTarget;
  private opened: THREE.WebGLRenderTarget;
  private count: THREE.WebGLRenderTarget;
  private behind: THREE.WebGLRenderTarget;
  private occ: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private sum: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private sun: THREE.WebGLRenderTarget;
  private mask: THREE.WebGLRenderTarget;
  private light: THREE.WebGLRenderTarget;
  private glow: THREE.WebGLRenderTarget[];

  private sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1600);
  private solid: THREE.ShaderMaterial;
  private solidGround: THREE.ShaderMaterial;
  private toCut: THREE.ShaderMaterial;
  private counter: THREE.ShaderMaterial;
  private shade: THREE.ShaderMaterial;
  private marker: THREE.ShaderMaterial;
  private occlude: THREE.ShaderMaterial;
  private smooth: THREE.ShaderMaterial;
  private developer = developers();
  private down: THREE.ShaderMaterial;
  private up: THREE.ShaderMaterial;

  private mirrorCam = new THREE.PerspectiveCamera();
  private white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  private quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private hidden: THREE.Object3D[] = [];
  private nothing = new THREE.Scene();
  /** No outline is left over in the mask. */
  private blank = true;

  constructor(readonly gl: THREE.WebGLRenderer, private fine: boolean) {
    const half = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    this.shot = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.outline = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.outline.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.opened = new THREE.WebGLRenderTarget(4, 4, { format: THREE.RedFormat });
    this.opened.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.count = new THREE.WebGLRenderTarget(4, 4, { ...half, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.behind = new THREE.WebGLRenderTarget(fine ? 640 : 320, fine ? 640 : 320, { type: THREE.HalfFloatType, samples: fine ? 4 : 0, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.white.needsUpdate = true;
    this.occ = [new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false })];
    const sum = () => new THREE.WebGLRenderTarget(4, 4, { ...half, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.sum = [sum(), sum()];
    const size = fine ? 4096 : 2048;
    this.sun = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const d = this.sun.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedShortType);
    d.compareFunction = THREE.LessEqualCompare;
    d.minFilter = d.magFilter = THREE.LinearFilter;
    this.sun.scissorTest = true;
    this.mask = new THREE.WebGLRenderTarget(4, 4, { samples: 4, depthBuffer: false });
    this.light = new THREE.WebGLRenderTarget(4, 4, { ...half, samples: fine ? 4 : 0 });
    this.glow = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, half));

    const u = this.uniforms;
    const shape = (cut: boolean, id: number) => new THREE.ShaderMaterial({
      vertexShader: SOLID_VERT, fragmentShader: SOLID_FRAG, clipping: cut, side: THREE.FrontSide, defines: { ID: id.toFixed(2) },
      uniforms: { tCount: u.tCount, uCounted: u.uCounted },
    });
    this.counter = new THREE.ShaderMaterial({
      vertexShader: SOLID_VERT, fragmentShader: COUNT_FRAG, clipping: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, clippingPlanes: [CUT],
    });
    u.tCount.value = this.count.texture;
    this.solid = shape(true, ID.model);
    this.solidGround = shape(false, ID.ground);
    this.shade = new THREE.ShaderMaterial({ vertexShader: SOLID_VERT, fragmentShader: "#include <clipping_planes_pars_fragment>\nvarying vec3 vN;\nvoid main() {\n#include <clipping_planes_fragment>\ngl_FragColor = vec4(1.0); }", clipping: true, side: THREE.DoubleSide, colorWrite: false });
    this.marker = new THREE.ShaderMaterial({
      vertexShader: SOLID_VERT, fragmentShader: MARK_FRAG, clipping: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { tDepth: u.tDepth, uPixel: { value: new THREE.Vector2() }, uClip: u.uClip, uWhich: { value: new THREE.Vector2(1, 0) } },
    });
    const screen = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
    });
    this.toCut = screen(TO_CUT, { tRaw: { value: this.outline.depthTexture }, tNormal: { value: this.outline.texture }, uCutPlane: { value: new THREE.Vector4() }, uTan: { value: new THREE.Vector2() }, uLensZ: { value: new THREE.Vector2() } });
    Object.assign(this.toCut, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth, colorWrite: false });
    this.occlude = screen(OCCLUSION, {
      tDepth: u.tDepth, tNormal: { value: this.outline.texture }, uClip: u.uClip, uSeed: u.uSeed, uPixel: { value: new THREE.Vector2() },
      uTan: { value: new THREE.Vector2() }, uReach: { value: 95 },
    });
    this.smooth = screen(SMOOTH, { tOcclusion: { value: this.occ[0].texture }, tDepth: u.tDepth, uClip: u.uClip, uPixel: this.occlude.uniforms.uPixel, uSpread: { value: 1 } });
    this.down = screen(GLOW_DOWN, { tFrom: { value: null }, uPixel: { value: new THREE.Vector2() }, uFirst: { value: 0 }, uNight: { value: 0 }, tLight: { value: this.light.texture }, uBeam: { value: 0 } });
    this.up = screen(GLOW_UP, { tFrom: { value: null }, uPixel: { value: new THREE.Vector2() } });
    this.up.blending = THREE.AdditiveBlending;
    this.up.transparent = true;
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);

    u.tOcclusion.value = this.occ[1].texture;
    u.tDepth.value = this.outline.depthTexture;
    u.tSun.value = this.sun.depthTexture;
    u.tMirror.value = this.behind.texture;
    for (let i = 0; i < SUNS; i++) this.aim(i, 0.5, 0.5);
  }

  get strong() { return this.fine; }
  /** Directions of all surfaces as seen by the camera. */
  get normals() { return this.outline.texture; }

  /** Something other than positions has changed: begin a new average. */
  restart() { this.n = 0; }

  /** True while more shots would still improve the picture. */
  get unfinished() { return this.n < this.goal || this.stale > 0; }

  resize(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    for (const t of [this.shot, this.outline, this.opened, this.count, ...this.sum, this.mask]) t.setSize(w, h);
    const k = w * h > 1.7e6 || !this.fine ? 0.5 : 1;
    const ow = Math.max(1, Math.round(w * k)), oh = Math.max(1, Math.round(h * k));
    for (const t of this.occ) t.setSize(ow, oh);
    this.occlude.uniforms.uPixel.value.set(1 / ow, 1 / oh);
    this.light.setSize(Math.max(1, w >> (w > 1600 ? 1 : 0)), Math.max(1, h >> (w > 1600 ? 1 : 0)));
    this.glow.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
    this.uniforms.uPixel.value.set(1 / w, 1 / h);
    this.uniforms.uAspect.value = w / h;
    this.marker.uniforms.uPixel.value.set(1 / w, 1 / h);
    this.n = 0;
  }

  private pass(material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = material;
    this.gl.setRenderTarget(to);
    this.gl.render(this.quadScene, this.quadCam);
  }

  /** Points one shadow map at a spot in its share of the window; jx and jy run from 0 to 1 within it. */
  private aim(i: number, jx: number, jy: number) {
    const x = WINDOW.x0 + ((i % TILES) + jx) / TILES * (WINDOW.x1 - WINDOW.x0);
    const y = WINDOW.y0 + (Math.floor(i / TILES) + jy) / TILES * (WINDOW.y1 - WINDOW.y0);
    const r = Math.hypot(x, y, WINDOW.z);
    // Patches further off to the side look narrower and send less light.
    this.uniforms.uSunDir.value[i].set(x / r, y / r, WINDOW.z / r, (4.2 * -WINDOW.z) / r ** 3);
    let open = 0;
    for (const s of this.uniforms.uSunDir.value) open += Math.max(0, s.y) * s.w;
    this.uniforms.uOpen.value = Math.max(0.01, open / SUNS);
  }

  private castShadows(scene: THREE.Scene, count: number, settle: boolean) {
    const { gl, sun, sunCam } = this, size = sun.width / TILES, u = this.uniforms, bias = new THREE.Matrix4();
    const range = 800;
    scene.overrideMaterial = this.shade;
    for (let k = 0; k < count; k++) {
      const i = this.tile;
      // Visit the patches in a scattered order, so that a partial update stays even.
      this.tile = (this.tile + 5) % SUNS;
      if (settle) { this.round++; this.aim(i, halton(this.round, 2), halton(this.round, 3)); }
      const dir = u.uSunDir.value[i];
      sunCam.left = sunCam.bottom = -this.reach;
      sunCam.right = sunCam.top = this.reach;
      sunCam.far = range * 2;
      sunCam.position.set(dir.x, dir.y, dir.z).multiplyScalar(range).add(CENTRE);
      sunCam.up.set(0, 1, 0);
      sunCam.lookAt(CENTRE);
      sunCam.updateProjectionMatrix();
      sunCam.updateMatrixWorld();
      const tx = i % TILES, ty = Math.floor(i / TILES);
      sun.viewport.set(tx * size, ty * size, size, size);
      sun.scissor.set(tx * size, ty * size, size, size);
      gl.setRenderTarget(sun);
      gl.clear();
      gl.render(scene, sunCam);
      bias.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      u.uSun.value[i].multiplyMatrices(bias, sunCam.projectionMatrix).multiply(sunCam.matrixWorldInverse);
    }
    scene.overrideMaterial = null;
  }

  /** Has the camera or any part moved since the last frame? */
  private compare(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const now = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements], b = this.before.eye;
    let eye = false;
    for (let i = 0; i < 32; i++) { if (Math.abs(now[i] - b[i]) > 1e-6 * (1 + Math.abs(b[i]))) eye = true; b[i] = now[i]; }
    let body = 0, count = 0;
    scene.traverseVisible((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const e = o.matrixWorld.elements;
      count++;
      body += (e[0] * 3.1 + e[1] * 5.3 + e[2] * 7.7 + e[5] * 11.9 + e[6] * 13.7 + e[10] * 17.3 + e[12] * 0.19 + e[13] * 0.23 + e[14] * 0.29) * (1 + (count % 13) * 0.137);
    });
    const parts = Math.abs(body - this.before.body) > 1e-4 || count !== this.before.count;
    this.before.body = body; this.before.count = count;
    return { eye, parts };
  }

  /** One frame. Returns whether another one is worth drawing. */
  frame(scene: THREE.Scene, camera: THREE.PerspectiveCamera): boolean {
    if (this.stage === "empty") {
      const workshop = (this.workshop ??= furnish(this.gl));
      this.dry(() => {
        this.furnishWith(scene, workshop.paint());
        this.shoot(scene, camera);
      });
      this.stage = "building";
    }
    if (this.stage === "building") {
      if (!this.built()) return true;
      this.furnishWith(scene, this.workshop!.paint());
      this.workshop!.dispose();
      this.workshop = null;
      this.stage = "ready";
      this.onReady?.();
    }
    const more = this.shoot(scene, camera);
    // The first picture stands: use the pause to get ready for what may be wanted next.
    if (!more && !this.later) this.later = window.setTimeout(() => this.lookAhead(scene, camera), 400);
    return more;
  }

  /** After the graphics chip has lost everything, for instance while a phone slept. */
  rebuild() { this.stage = "empty"; this.fresh = true; this.stale = SUNS; this.n = 0; }

  private furnishWith(scene: THREE.Scene, real: THREE.WebGLRenderTarget) {
    this.room?.real.dispose();
    this.room = { real, scene };
    scene.environment = real.texture;
  }

  private built() {
    return (this.gl.info.programs as unknown as { isReady(): boolean }[]).every((p) => p.isReady());
  }

  /**
   * Goes through the motions without drawing anything. Whatever would have been drawn only has its program
   * handed to the driver, which builds them all at once; drawing would wait for one after the other.
   */
  private dry(run: () => void) {
    const { gl } = this, { render, clear } = gl, known = new Set<string>(), stand = new THREE.Mesh();
    const before = { n: this.n, stale: this.stale, fresh: this.fresh, tile: this.tile, round: this.round, blank: this.blank, sum: [...this.sum] as typeof this.sum, last: this.lastLens.clone() };
    gl.clear = () => {};
    gl.render = (root, camera) => {
      const over = (root as THREE.Scene).overrideMaterial ?? null, cast = new THREE.Group();
      // Lines are only shown now and then: have them ready too.
      const all = camera.layers.isEnabled(LAYER.overprint);
      root[all ? "traverse" : "traverseVisible"]((o) => {
        const m = o as THREE.Mesh;
        if (!m.geometry || !m.layers.test(camera.layers)) return;
        if (!over) { cast.children.push(m); return; }
        const kind = [over.uuid, over.side, over.clippingPlanes?.length, ...Object.keys(m.geometry.attributes)].join();
        if (known.has(kind)) return;
        known.add(kind);
        cast.children.push(stand.clone());
        Object.assign(cast.children[cast.children.length - 1], { geometry: m.geometry, material: over });
      });
      if (cast.children.length) gl.compile(cast, camera, root as THREE.Scene);
    };
    try { this.n = 0; this.stale = SUNS; run(); }
    finally {
      Object.assign(gl, { render, clear });
      this.n = before.n; this.stale = before.stale; this.fresh = before.fresh; this.tile = before.tile; this.round = before.round;
      this.blank = before.blank; this.sum = before.sum;
      this.lastLens.copy(before.last);
    }
  }

  /** Has the programs built for the cutaway, for faded parts, the light path, outlines and the other looks. */
  private lookAhead(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    if (!this.gl.getContext().getExtension("KHR_parallel_shader_compile")) return;
    const some: THREE.Object3D[] = [];
    scene.traverse((o) => { if (!some.length && (o as THREE.Mesh).isMesh && o.layers.isEnabled(LAYER.model)) some.push(o); });
    const act = (section: boolean, fade: number, looks: Look[]) => () => {
      const was = { section: this.section, beam: this.beam, marks: this.marks, look: this.look };
      const undress = [...this.wardrobe].map((c) => c.tryOn(section, fade));
      Object.assign(this, { section, beam: 1, marks: { selected: some, hovered: [] } });
      for (const look of looks) { this.look = look; this.dry(() => this.shoot(scene, camera)); }
      Object.assign(this, was);
      for (const back of undress) back();
    };
    const acts = [act(true, 1, [this.look]), act(false, 1, [this.look]), act(false, 0, [this.look]), act(false, 1, ["colour", "autochrome", "photograph", "engraving"])];
    const next = () => {
      if (this.stage !== "ready") return;
      acts.shift()?.();
      if (acts.length) this.later = window.setTimeout(next, 60);
    };
    next();
  }

  private shoot(scene: THREE.Scene, camera: THREE.PerspectiveCamera): boolean {
    const { gl, eye, uniforms: u } = this;
    const auto = gl.autoClear;
    const alpha = gl.getClearAlpha();
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    scene.matrixWorldAutoUpdate = false;
    const moved = this.compare(scene, camera);
    if (moved.parts) this.stale = SUNS;
    if (moved.eye || this.stale > 0) this.n = 0;
    gl.setClearColor(0x000000, 0);
    gl.autoClear = false;

    if (this.unfinished) {
      const cut = this.section ? [CUT] : null;
      for (const m of [this.solid, this.shade, this.marker]) m.clippingPlanes = cut;
      const side = this.section ? THREE.DoubleSide : THREE.FrontSide;
      if (this.solid.side !== side) { this.solid.side = side; this.solid.needsUpdate = true; }

      // Glass, lettering and faded parts neither cast shadows nor hide anything.
      scene.traverseVisible((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (m && (m.transparent || m.userData.thin)) this.hidden.push(o);
      });
      for (const o of this.hidden) o.visible = false;
      eye.layers.set(LAYER.model);
      this.sunCam.layers.set(LAYER.model);
      if (this.stale > 0) {
        const k = this.fine ? 4 : 2;
        this.castShadows(scene, this.fresh ? SUNS : k, false);
        this.stale = this.fresh ? 0 : Math.max(0, this.stale - k);
        this.fresh = false;
      } else if (this.n > 0) this.castShadows(scene, this.fine ? 4 : 1, true);

      eye.copy(camera, false);
      eye.matrixWorldAutoUpdate = true;
      if (this.n > 0) eye.setViewOffset(this.w, this.h, halton(this.n, 2) - 0.5, halton(this.n, 3) - 0.5, this.w, this.h);
      else eye.clearViewOffset();
      eye.updateMatrixWorld();
      u.uSeed.value = this.n % 64;
      u.uClip.value.set(eye.near, eye.far);
      u.uLens.value.copy(eye.projectionMatrix);
      u.uToLast.value.multiplyMatrices(this.lastLens, eye.matrixWorld);
      this.lastLens.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
      u.uBack.value.copy(BACKDROP[this.look]);

      eye.layers.set(LAYER.model);
      u.uCounted.value = this.section ? 1 : 0;
      if (this.section) {
        gl.setRenderTarget(this.count);
        gl.clear();
        scene.overrideMaterial = this.counter;
        gl.render(scene, eye);
      }
      gl.setRenderTarget(this.outline);
      gl.clear();
      scene.overrideMaterial = this.solid;
      gl.render(scene, eye);
      eye.layers.set(LAYER.ground);
      scene.overrideMaterial = this.solidGround;
      gl.render(scene, eye);
      scene.overrideMaterial = null;

      const t = Math.tan((eye.fov * Math.PI) / 360);
      u.tDepth.value = this.outline.depthTexture;
      if (this.section) {
        const plane = CUT.clone().applyMatrix4(eye.matrixWorldInverse), p = eye.projectionMatrix.elements, v = this.toCut.uniforms;
        v.uCutPlane.value.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
        v.uTan.value.set(t * eye.aspect, t);
        v.uLensZ.value.set(p[10], p[14]);
        this.pass(this.toCut, this.opened);
        u.tDepth.value = this.opened.depthTexture;
      }
      this.lookIntoMirror(scene);
      for (const o of this.hidden) o.visible = true;
      this.hidden.length = 0;

      this.occlude.uniforms.uTan.value.set(t * eye.aspect, t);
      this.pass(this.occlude, this.occ[0]);
      this.smooth.uniforms.uSpread.value = this.n === 0 ? 1 : 0;
      this.pass(this.smooth, this.occ[1]);

      u.tLast.value = this.sum[0].texture;
      gl.setRenderTarget(this.shot);
      gl.clear();
      eye.layers.set(LAYER.model);
      eye.layers.enable(LAYER.ground);
      gl.render(scene, eye);

      const expose = this.look === "engraving" ? this.developer.engrave : this.developer.collect;
      Object.assign(expose.uniforms.tShot, { value: this.shot.texture });
      expose.uniforms.tPrev.value = this.sum[0].texture;
      expose.uniforms.uMix.value = 1 / (this.n + 1);
      expose.uniforms.uBack.value = u.uBack.value;
      expose.uniforms.uAspect.value = u.uAspect.value;
      if (this.look === "engraving") {
        const e = expose.uniforms;
        e.tDepth.value = u.tDepth.value; e.tNormal.value = this.outline.texture;
        e.uInverse.value.multiplyMatrices(eye.matrixWorld, eye.projectionMatrixInverse);
        e.uPixel.value.copy(u.uPixel.value); e.uClip.value.copy(u.uClip.value); e.uScale.value = Math.max(1, gl.getPixelRatio());
      }
      this.pass(expose, this.sum[1]);
      this.sum.reverse();
      this.n++;
    }

    this.mark(scene, camera);
    this.print(camera);
    this.overprint(scene, camera);

    gl.autoClear = auto;
    gl.setClearColor(0x000000, alpha);
    scene.matrixWorldAutoUpdate = true;
    return this.unfinished;
  }

  /** A mirror shows what an eye behind it would see, looking out through its frame. */
  private lookIntoMirror(scene: THREE.Scene) {
    const { gl, eye, mirrorCam: cam, mirror, uniforms: u } = this;
    gl.setRenderTarget(this.behind);
    gl.clear();
    if (!mirror || this.look === "engraving") return;
    const n = new THREE.Vector3(0, 1, 0).transformDirection(mirror.matrixWorld), from = new THREE.Vector3().setFromMatrixPosition(eye.matrixWorld);
    const c = new THREE.Vector3().setFromMatrixPosition(mirror.matrixWorld);
    if (from.clone().sub(c).dot(n) < 0) n.negate();
    c.addScaledVector(n, 2.7);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, c), high = plane.distanceToPoint(from);
    if (high < 1) return;
    cam.position.copy(from).addScaledVector(n, -2 * high);
    // A narrow view through the frame, just wide enough for the disc.
    const far = cam.position.distanceTo(c), r = MIRROR_R;
    cam.up.set(0, 1, 0);
    cam.lookAt(c);
    cam.fov = (Math.atan(r / Math.max(far - r * 0.5, 1)) * 360) / Math.PI;
    cam.aspect = 1;
    cam.near = 1; cam.far = eye.far;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // Lean the near plane into the mirror (Lengyel 2005), so that nothing behind it gets in the way.
    const v = plane.applyMatrix4(cam.matrixWorldInverse), p = cam.projectionMatrix.elements;
    const clip = new THREE.Vector4(v.normal.x, v.normal.y, v.normal.z, v.constant - 0.3);
    const q = new THREE.Vector4((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    u.uMirror.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // Its materials do without the steps that belong to the main picture.
    const march = u.uMarch.value, counted = u.uCounted.value;
    u.uMarch.value = u.uCounted.value = 0;
    u.tOcclusion.value = this.white;
    mirror.visible = false;
    cam.layers.set(LAYER.model);
    gl.render(scene, cam);
    mirror.visible = true;
    u.uMarch.value = march;
    u.uCounted.value = counted;
    u.tOcclusion.value = this.occ[1].texture;
  }

  /** Silhouettes of the chosen and the pointed-at part. */
  private mark(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const { gl, eye, marks, marker } = this, none = !marks.selected.length && !marks.hovered.length;
    if (none && this.blank) return;
    this.blank = none;
    gl.setRenderTarget(this.mask);
    gl.clear();
    // Clearing alone does not reach the texture: three.js copies the samples over after drawing.
    if (none) return gl.render(this.nothing, this.quadCam);
    eye.copy(camera, false);
    eye.clearViewOffset();
    eye.layers.set(LAYER.marked);
    marker.uniforms.uPixel.value.copy(this.uniforms.uPixel.value);
    scene.overrideMaterial = marker;
    for (const which of ["selected", "hovered"] as const) {
      const list = marks[which];
      if (!list.length) continue;
      const touched: THREE.Object3D[] = [];
      for (const g of list) g.traverse((o) => { if ((o as THREE.Mesh).isMesh && !((o as THREE.Mesh).material as THREE.Material).userData.thin) { o.layers.enable(LAYER.marked); touched.push(o); } });
      marker.uniforms.uWhich.value.set(which === "selected" ? 1 : 0.55, 0);
      gl.render(scene, eye);
      for (const o of touched) o.layers.disable(LAYER.marked);
    }
    scene.overrideMaterial = null;
  }

  private print(camera: THREE.PerspectiveCamera) {
    const { gl } = this, d = this.developer, night = this.beam * this.night;
    if (this.beam > 0.001 && this.drawBeam && this.look !== "engraving") {
      gl.setRenderTarget(this.light);
      gl.clear();
      this.eye.copy(camera, false);
      this.eye.clearViewOffset();
      this.eye.updateMatrixWorld();
      this.drawBeam(this.eye);
    }
    const p = this.look === "engraving" ? d.ink : this.look === "photograph" ? d.plate : this.look === "autochrome" ? d.autochrome : d.colour;
    if (p !== d.ink) {
      const down = this.down.uniforms;
      this.glow.forEach((t, i) => {
        const from = i ? this.glow[i - 1] : this.sum[0];
        down.tFrom.value = from.texture;
        down.uPixel.value.set(1 / from.width, 1 / from.height);
        down.uFirst.value = i ? 0 : 1;
        down.uNight.value = night;
        down.uBeam.value = this.beam;
        this.pass(this.down, t);
      });
      for (let i = this.glow.length - 1; i > 0; i--) {
        const from = this.glow[i];
        this.up.uniforms.tFrom.value = from.texture;
        this.up.uniforms.uPixel.value.set(1 / from.width, 1 / from.height);
        this.pass(this.up, this.glow[i - 1]);
      }
    }
    const v = p.uniforms;
    v.tSum.value = this.sum[0].texture;
    v.tMask.value = this.mask.texture;
    v.tDepth.value = this.uniforms.tDepth.value;
    v.uPixel.value.copy(this.uniforms.uPixel.value);
    v.uScale.value = Math.max(1, gl.getPixelRatio());
    if (v.tGlow) { v.tGlow.value = this.glow[0].texture; v.tLight.value = this.light.texture; v.uBeam.value = this.beam; v.uNight.value = night; v.uAspect.value = this.uniforms.uAspect.value; }
    gl.setRenderTarget(null);
    gl.clear();
    this.pass(p, null);
  }

  /** Lines printed over the picture: axes, and in the 1919 looks the light path. */
  private overprint(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const layers = camera.layers.mask;
    camera.layers.set(LAYER.overprint);
    this.gl.render(scene, camera);
    camera.layers.mask = layers;
  }

  dispose() {
    window.clearTimeout(this.later);
    this.later = 0;
    this.stage = "empty";
    this.workshop?.dispose();
    this.workshop = null;
    if (this.room) { this.room.scene.environment = null; this.room.real.dispose(); this.room = null; }
    for (const t of [this.shot, this.outline, this.opened, this.count, this.behind, ...this.occ, ...this.sum, this.sun, this.mask, this.light, ...this.glow]) { t.depthTexture?.dispose(); t.dispose(); }
    this.white.dispose();
    for (const m of [this.solid, this.toCut, this.counter, this.solidGround, this.shade, this.marker, this.occlude, this.smooth, this.down, this.up, ...Object.values(this.developer)]) m.dispose();
    this.quad.geometry.dispose();
  }
}

const SOLID_VERT = /* glsl */ `
#include <clipping_planes_pars_vertex>
varying vec3 vN;
void main() {
  vN = normalMatrix * normal;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  #include <clipping_planes_vertex>
  gl_Position = projectionMatrix * mvPosition;
}`;

const SOLID_FRAG = /* glsl */ `
#include <clipping_planes_pars_fragment>
varying vec3 vN;
${INSIDE}
void main() {
  #include <clipping_planes_fragment>
  gl_FragColor = vec4(normalize(vN), ID);
  #if defined(DOUBLE_SIDED) && NUM_CLIPPING_PLANES > 0
    if (misplaced()) discard;
    if (!gl_FrontFacing) gl_FragColor = vec4(-clippingPlanes[0].xyz, ${ID.cut});
  #endif
}`;

/** Red: how visible the marked part is here. Green: that it is here at all, perhaps behind others. */
const MARK_FRAG = /* glsl */ `
#include <clipping_planes_pars_fragment>
varying vec3 vN;
uniform sampler2D tDepth;
uniform vec2 uPixel, uClip, uWhich;
${LINEAR_DEPTH}
void main() {
  #include <clipping_planes_fragment>
  float there = distanceOf(texture2D(tDepth, gl_FragCoord.xy * uPixel).r), here = distanceOf(gl_FragCoord.z);
  float open = step(here, there + 0.8 + here * 0.002);
  gl_FragColor = vec4(open * uWhich.x, uWhich.x, 0.0, 1.0);
}`;

/** Ground-truth ambient occlusion after Jimenez et al. (2016): searches the horizon in a few directions. */
const OCCLUSION = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tDepth, tNormal;
uniform vec2 uPixel, uClip, uTan;
uniform float uSeed, uReach;
${LINEAR_DEPTH}
${IGN}
const int SLICES = 3, STEPS = 6;
const float PI = 3.14159265;
vec3 place(vec2 uv) { float d = distanceOf(textureLod(tDepth, uv, 0.0).r); return vec3((uv * 2.0 - 1.0) * uTan * d, -d); }
void main() {
  float raw = texture2D(tDepth, vUv).r;
  if (raw >= 1.0) { gl_FragColor = vec4(1.0); return; }
  vec3 P = place(vUv), V = normalize(-P), N = normalize(texture2D(tNormal, vUv).xyz);
  P += N * 0.05 * (-P.z) * uPixel.y;
  // The table is seen from afar: look for its shadows in a wider circle.
  float reach = uReach;
  float px = min(reach / (-P.z * 2.0 * uTan.y) / uPixel.y, 420.0);
  float a = ign(gl_FragCoord.xy + 5.588238 * uSeed), b = ign(gl_FragCoord.yx + 13.17 + 3.7713 * uSeed);
  float seen = 0.0;
  for (int s = 0; s < SLICES; s++) {
    float phi = (float(s) + a) * PI / float(SLICES);
    vec2 dir = vec2(cos(phi), sin(phi));
    vec3 along = vec3(dir, 0.0), across = normalize(cross(along, V)), flat_ = along - dot(along, V) * V;
    vec3 pn = N - across * dot(N, across);
    float len = length(pn), cn = clamp(dot(pn, V) / max(len, 1e-4), 0.0, 1.0), n = sign(dot(flat_, pn)) * acos(cn);
    vec2 low = vec2(cos(n + PI * 0.5), cos(n - PI * 0.5)), top = low;
    for (int j = 0; j < STEPS; j++) {
      float t = (float(j) + b) / float(STEPS);
      vec2 off = dir * max(t * t * px, 1.3 + float(j)) * uPixel;
      vec3 d0 = place(vUv + off) - P, d1 = place(vUv - off) - P;
      float l0 = length(d0), l1 = length(d1);
      top.x = max(top.x, mix(low.x, dot(d0, V) / l0, clamp((reach - l0) / (0.7 * reach), 0.0, 1.0)));
      top.y = max(top.y, mix(low.y, dot(d1, V) / l1, clamp((reach - l1) / (0.7 * reach), 0.0, 1.0)));
    }
    float h0 = -acos(clamp(top.y, -1.0, 1.0)), h1 = acos(clamp(top.x, -1.0, 1.0));
    float arc = (cn + 2.0 * h0 * sin(n) - cos(2.0 * h0 - n)) + (cn + 2.0 * h1 * sin(n) - cos(2.0 * h1 - n));
    seen += len * arc * 0.25;
  }
  gl_FragColor = vec4(vec3(clamp(seen / float(SLICES), 0.0, 1.0)), 1.0);
}`;

/** Evens out the noise of a single shot without blurring across edges. */
const SMOOTH = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tOcclusion, tDepth;
uniform vec2 uPixel, uClip;
uniform float uSpread;
${LINEAR_DEPTH}
void main() {
  float d = distanceOf(texture2D(tDepth, vUv).r), sum = texture2D(tOcclusion, vUv).r, w = 1.0;
  if (uSpread > 0.0) for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    if (x == 0 && y == 0) continue;
    vec2 q = vUv + vec2(x, y) * uPixel * 1.35;
    float k = exp(-abs(distanceOf(textureLod(tDepth, q, 0.0).r) - d) / (0.004 * d)) * (1.0 - 0.09 * float(x * x + y * y));
    sum += textureLod(tOcclusion, q, 0.0).r * k; w += k;
  }
  gl_FragColor = vec4(vec3(sum / w), 1.0);
}`;
