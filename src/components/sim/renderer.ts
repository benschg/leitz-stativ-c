import { periodVisibility, type View } from "@/lib/optics";
import { SPECIMENS, type Specimen } from "@/lib/specimens";
import { OBJECTIVES } from "@/lib/specs";
import { viewOf, type ScopeState } from "@/lib/store";
import { pond, SPECIES_ORDER, type SpeciesId } from "@/lib/pond";
import { DEFOCUS, DRAWINGS, QUAD_VERT, WATER } from "./pondShaders";
import { IMAGE, SPECIMEN, VERT } from "./shaders";

const SIZE = 1024;
/** The specimen texture reaches a little past the field, so blur has something to draw on. */
const MARGIN = 1.24;

type Uniforms = Record<string, WebGLUniformLocation | null>;
type Program = { p: WebGLProgram; u: Uniforms };
/** Handed to the graphics driver, which may still be working on it. */
type Pending = { p: WebGLProgram; u?: Uniforms; drawn?: boolean };
type Live = "water" | "image" | "defocus" | SpeciesId;

/** Draws what the eye sees at the eyepiece. Plain WebGL 2, redrawn only when something changed. */
export class EyepieceRenderer {
  private gl: WebGL2RenderingContext;
  /** One program per specimen: together they would take the driver ten times as long. */
  private specimens = new Map<number, Pending>();
  private image: Pending | null = null;
  /** Built when the pond first comes up: water, creatures, and a lighter image pass that keeps up with them. */
  private live = new Map<Live, Pending>();
  private parallel: { COMPLETION_STATUS_KHR: number } | null;
  private tex: WebGLTexture[] = [];
  private fbo: WebGLFramebuffer;
  /** One creature at a time, sharp, waiting to be blurred. */
  private spot: { tex: WebGLTexture; fbo: WebGLFramebuffer } | null = null;
  private vao: WebGLVertexArrayObject;
  private lastKey = "";
  /** Level the eye has got used to. */
  private eye = -1;
  /** True while the eye is still adapting, or a program is still being built: the next frame will look different. */
  restless = false;
  private ahead = 0;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL 2 is not available in this browser.");
    this.gl = gl;
    this.parallel = gl.getExtension("KHR_parallel_shader_compile");
    this.vao = gl.createVertexArray()!;
    this.fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    for (let i = 0; i < 2; i++) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, Math.log2(SIZE) + 1, gl.RGBA8, SIZE, SIZE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
      this.tex.push(t);
    }
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Starts building a program without waiting for it. */
  private build(frag: string, vert = VERT): Pending {
    const gl = this.gl;
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    return { p };
  }

  /** Collects the result, and waits if it is not there yet. */
  private settle(x: Pending): Program {
    if (!x.u) {
      const gl = this.gl;
      const shaders = gl.getAttachedShaders(x.p) ?? [];
      if (!gl.getProgramParameter(x.p, gl.LINK_STATUS)) throw new Error(`Shader: ${gl.getProgramInfoLog(x.p)} ${shaders.map((s) => gl.getShaderInfoLog(s)).join(" ")}`);
      for (const s of shaders) gl.deleteShader(s);
      x.u = {};
      const n = gl.getProgramParameter(x.p, gl.ACTIVE_UNIFORMS) as number;
      for (let i = 0; i < n; i++) {
        const name = gl.getActiveUniform(x.p, i)!.name;
        x.u[name] = gl.getUniformLocation(x.p, name);
      }
    }
    return x as Program;
  }

  private kind(index: number): Pending {
    let x = this.specimens.get(index);
    if (!x) this.specimens.set(index, x = this.build(SPECIMEN.replace("uniform int uKind;", `const int uKind = ${index};`)));
    return x;
  }

  private picture(): Pending { return (this.image ??= this.build(IMAGE)); }

  /** Can this be drawn without waiting for the driver? Hands over what is missing. */
  private there(spec: Specimen): boolean {
    const needed = spec.live ? (["water", "image", "defocus"] as const).map((x) => this.lively(x)) : [this.kind(spec.index), this.picture()];
    return needed.every((x) => this.finished(x));
  }

  private lively(id: Live): Pending {
    if (!this.live.size) {
      this.live.set("water", this.build(WATER));
      this.live.set("image", this.build(IMAGE.replace("const int N = 44;", "const int N = 16;")));
      this.live.set("defocus", this.build(DEFOCUS, QUAD_VERT));
      for (const c of SPECIES_ORDER) this.live.set(c, this.build(DRAWINGS[c].frag, QUAD_VERT));
    }
    return this.live.get(id)!;
  }

  private finished(x: Pending): boolean {
    return !!x.u || !this.parallel || (this.gl.getProgramParameter(x.p, this.parallel.COMPLETION_STATUS_KHR) as boolean);
  }

  /** Water and creatures. Each creature brings its own blur, since each swims at its own height. */
  private drawPond(s: ScopeState, v: View, span: number, px: number) {
    const gl = this.gl;
    const angle = (s.stageRotation * Math.PI) / 180;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, SIZE, SIZE);
    const water = this.settle(this.lively("water"));
    gl.useProgram(water.p);
    gl.uniform2f(water.u.uStage, s.stageX, s.stageY);
    gl.uniform1f(water.u.uAngle, angle);
    gl.uniform1f(water.u.uSpan, span);
    gl.uniform1f(water.u.uPx, px);
    gl.uniform1f(water.u.S, 0);
    gl.uniform1f(water.u.uTime, pond.time);
    gl.uniform1f(water.u.uDrop, pond.radius);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.DST_COLOR, gl.ZERO, gl.ONE, gl.ONE);
    for (const c of pond.creatures) {
      const x = this.lively(c.id);
      if (!this.finished(x)) continue;
      const { box } = DRAWINGS[c.id];
      const blur = Math.min(45, Math.abs(v.dz - c.z) * v.cone + 0.25 * v.resolution);
      const reach = Math.hypot(box[0] + Math.abs(box[2]), box[1] + Math.abs(box[3])) + 2 * blur;
      // The first drawing of a kind costs the driver time, so do it early, while the creature is still out of sight.
      if (x.drawn && Math.hypot(c.x + s.stageX, c.y + s.stageY) > span * 0.71 + reach) continue;
      x.drawn = true;
      const place = (u: Uniforms, w: number, h: number) => {
        gl.uniform4f(u.uAt, c.x, c.y, c.a, 1);
        gl.uniform4f(u.uBox, w, h, box[2], box[3]);
        gl.uniform2f(u.uStage, s.stageX, s.stageY);
        gl.uniform1f(u.uAngle, angle);
        gl.uniform1f(u.uSpan, span);
      };
      const { p, u } = this.settle(x);
      gl.useProgram(p);
      gl.uniform1f(u.ph, c.ph);
      gl.uniform1f(u.k, c.k);
      gl.uniform1f(u.sd, c.seed);
      gl.uniform1f(u.uTime, pond.time);
      if (blur < 1.2 * px) {
        place(u, box[0], box[1]);
        gl.uniform1f(u.uFlat, 0);
        gl.uniform1f(u.uPx, px);
        gl.uniform1f(u.S, blur);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        continue;
      }
      // Draw it sharp and only as fine as the blur leaves visible, then spread it.
      const { tex, fbo } = this.spot ??= this.makeSpot();
      const fine = Math.max(px, blur * 0.4, (2 * Math.max(box[0], box[1])) / (SIZE - 8));
      const w = box[0] + 2 * fine, h = box[1] + 2 * fine, nx = Math.ceil((2 * w) / fine), ny = Math.ceil((2 * h) / fine);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, nx, ny);
      gl.disable(gl.BLEND);
      place(u, w, h);
      gl.uniform1f(u.uFlat, 1);
      gl.uniform1f(u.uPx, fine);
      gl.uniform1f(u.S, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.viewport(0, 0, SIZE, SIZE);
      gl.enable(gl.BLEND);
      const spread = this.settle(this.lively("defocus"));
      gl.useProgram(spread.p);
      place(spread.u, w, h);
      gl.uniform1f(spread.u.uFlat, 0);
      gl.uniform1f(spread.u.S, blur);
      gl.uniform2f(spread.u.uUsed, nx / SIZE, ny / SIZE);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(spread.u.uT, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    this.finish();
  }

  private makeSpot() {
    const gl = this.gl, tex = gl.createTexture()!, fbo = gl.createFramebuffer()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, SIZE, SIZE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo };
  }

  private finish() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    for (const t of this.tex) {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
  }

  /** Coming from a brighter field a dim one looks darker at first, and the other way round. */
  private adapt(seen: number, dt: number): number {
    if (this.eye < 0) this.eye = seen;
    this.eye += (seen - this.eye) * (1 - Math.exp(-dt / 0.45));
    this.restless = Math.abs(seen - this.eye) > 0.004;
    if (!this.restless) this.eye = seen;
    return seen * Math.min(1.35, Math.max(0.45, Math.sqrt((seen + 0.03) / (this.eye + 0.03))));
  }

  /** `zoom` looks closer at the middle of the field; `cover` darkens it while the nosepiece turns. `dt`: seconds since the last picture. */
  draw(s: ScopeState, zoom = 1, cover = 0, dt = 0): View {
    const gl = this.gl;
    const v = viewOf(s);
    const spec = SPECIMENS[s.specimen];
    if (!this.there(spec)) { this.restless = true; return v; }
    // The other slides are built while one looks at this one.
    this.ahead ||= window.setTimeout(() => { for (const x of Object.values(SPECIMENS)) if (!x.live) this.kind(x.index); }, 1500);
    const span = (v.field / zoom) * MARGIN;
    const px = span / SIZE;
    // Slanting light sharpens detail across its own direction, so take the better of the two limits.
    const striae = spec.finePeriod ? periodVisibility(spec.finePeriod, v.resolutionOblique) * (0.45 + 0.55 * Math.min(1, v.relief + v.contrast * 0.5)) : 0;

    gl.bindVertexArray(this.vao);
    gl.disable(gl.BLEND);
    if (spec.live) {
      this.lastKey = "";
      this.drawPond(s, v, span, px);
    }
    const key = spec.live ? "" : [spec.index, s.stageX, s.stageY, s.stageRotation, span, striae.toFixed(3), s.cracked].join();
    if (key !== this.lastKey) {
      this.lastKey = key;
      const { p, u } = this.settle(this.kind(spec.index));
      gl.useProgram(p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.viewport(0, 0, SIZE, SIZE);
      gl.uniform2f(u.uStage, s.stageX, s.stageY);
      gl.uniform1f(u.uAngle, (s.stageRotation * Math.PI) / 180);
      gl.uniform1f(u.uSpan, span);
      gl.uniform1f(u.uPx, px);
      gl.uniform1f(u.uStriae, striae);
      gl.uniform1f(u.uCrack, s.cracked ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.finish();
    }

    const { p, u } = this.settle(spec.live ? this.lively("image") : this.picture());
    gl.useProgram(p);
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[0]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[1]);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(u.uA, 0);
    gl.uniform1i(u.uB, 1);
    const f = (name: string, x: number) => gl.uniform1f(u[name], x);
    f("uSpan", span); f("uPx", px); f("uField", v.field); f("uZoom", zoom);
    f("uApparent", 0.985 * v.apparent);
    // In the pond the first layer holds the creatures, already blurred; the second is the water on the glass.
    f("uDz", spec.live ? 0 : v.dz); f("uLayer", spec.live ? -v.dz : spec.layerDepth); f("uCurv", v.curvature); f("uCone", v.cone);
    f("uRes", v.resolution); f("uAberr", v.aberration * 0.55);
    // Achromats of the period leave blue slightly behind.
    f("uChroma", 0.55 * v.depthOfField + 0.25 * OBJECTIVES[s.objective].f);
    f("uBright", this.adapt(v.seen, dt)); f("uContrast", v.contrast); f("uRing", v.ringing); f("uRelief", v.relief);
    f("uDark", v.darkGround); f("uWarm", v.warmth); f("uBars", v.windowBars);
    f("uSoft", Math.max(0.6, v.depthOfField)); f("uCover", cover);
    gl.uniform3f(u.uPatch, v.patch.x, v.patch.y, v.patch.r);
    const a = (s.irisAzimuth * Math.PI) / 180;
    gl.uniform2f(u.uDir, Math.sin(a), Math.cos(a));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return v;
  }

  dispose() {
    const gl = this.gl;
    window.clearTimeout(this.ahead);
    for (const t of this.tex) gl.deleteTexture(t);
    gl.deleteFramebuffer(this.fbo);
    if (this.spot) { gl.deleteTexture(this.spot.tex); gl.deleteFramebuffer(this.spot.fbo); }
    gl.deleteVertexArray(this.vao);
    for (const x of [this.image, ...this.specimens.values(), ...this.live.values()]) if (x) gl.deleteProgram(x.p);
  }
}
