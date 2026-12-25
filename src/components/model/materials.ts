/**
 * What the parts are made of. Colours were read off the owner's photos.
 * Every material is three's physical one plus the studio's light (studio/light.ts) and signs of a
 * hundred years of use: blotches in the gloss, dark corners, tool marks, dust, uneven enamel.
 */
import * as THREE from "three";
import type { Film } from "../studio/film";
import { INSIDE } from "../studio/glsl";
import { LIGHT } from "../studio/light";

export type MatName =
  | "enamel" | "brass" | "brassDark" | "copper" | "nickel" | "chrome" | "steel" | "dark"
  | "patina" | "brassPale" | "brassMatt" | "darkSteel" | "vulcanite" | "plateBlack" | "mirror" | "glass" | "slideGlass" | "blackRim" | "alu" | "paper" | "oil" | "lining";

type Def = THREE.MeshPhysicalMaterialParameters & {
  /** Colour of the cut face in section. */
  cut: string;
  /** Blotches in the gloss, stains, waviness, dust. */
  wear?: [number, number, number, number];
  /** Tint of stains and dirty corners. */
  stain?: string;
  /** How far highlights are drawn out across the tool marks of turned parts. */
  brush?: number;
};

const DEFS: Record<MatName, Def> = {
  enamel: { color: "#04070c", metalness: 0, roughness: 0.4, specularIntensity: 0.25, specularColor: "#9fc2ff", clearcoat: 1, clearcoatRoughness: 0.04, cut: "#40525d", wear: [0.5, 0, 0.5, 0.03] },
  brass: { color: "#e9be6e", metalness: 1, roughness: 0.13, cut: "#dcb25a", wear: [0.55, 0.45, 0.12, 0.04], stain: "#8a6a35", brush: 0.3 },
  brassPale: { color: "#d8c08a", metalness: 1, roughness: 0.27, cut: "#dfc68c", wear: [0.4, 0.5, 0, 0.03], stain: "#8d7142", brush: 0.75 },
  brassMatt: { color: "#c9ac74", metalness: 1, roughness: 0.44, cut: "#d2ab66", wear: [0.3, 0.6, 0, 0.05], stain: "#86683a" },
  brassDark: { color: "#c3a266", metalness: 1, roughness: 0.3, cut: "#d2ab66", wear: [0.5, 0.95, 0, 0.05], stain: "#6e5228", brush: 0.6 },
  patina: { color: "#a8946a", metalness: 1, roughness: 0.36, cut: "#b5a680", wear: [0.5, 1, 0, 0.07], stain: "#6b5836", brush: 0.7 },
  copper: { color: "#c49a78", metalness: 1, roughness: 0.34, cut: "#c78b60", wear: [0.4, 0.9, 0, 0.05], stain: "#6e4c30", brush: 0.6 },
  nickel: { color: "#cbc7bd", metalness: 1, roughness: 0.2, cut: "#cbccc4", wear: [0.6, 0.55, 0.1, 0.04], stain: "#a08a5e", brush: 0.45 },
  chrome: { color: "#dcdfe0", metalness: 1, roughness: 0.075, cut: "#d8dddd", wear: [0.7, 0.12, 0.1, 0.02], stain: "#8c8573", brush: 0.12 },
  steel: { color: "#a3a29d", metalness: 1, roughness: 0.34, cut: "#aeb2b0", wear: [0.5, 0.7, 0, 0.05], stain: "#6b6457", brush: 0.7 },
  darkSteel: { color: "#5c5a55", metalness: 1, roughness: 0.42, cut: "#80837f", wear: [0.4, 0.7, 0, 0.06], stain: "#4a4136" },
  dark: { color: "#15130f", metalness: 0, roughness: 0.75, cut: "#4a463f" },
  lining: { color: "#0b0a08", metalness: 0, roughness: 0.9, cut: "#2b2822" },
  vulcanite: { color: "#17120e", metalness: 0, roughness: 0.36, cut: "#6a4a3c", wear: [0.45, 0, 0.06, 0.05] },
  plateBlack: { color: "#0f0d0b", metalness: 0, roughness: 0.42, specularIntensity: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.24, cut: "#5d5249", wear: [0.5, 0, 0.1, 0.05] },
  mirror: { color: "#e9edec", metalness: 1, roughness: 0.02, cut: "#b9d0d3", wear: [0.3, 0.06, 0, 0.01], stain: "#8c8a7a" },
  glass: { color: "#d9ecec", metalness: 0, roughness: 0.02, transparent: true, opacity: 0.16, premultipliedAlpha: true, cut: "#86c3cd" },
  slideGlass: { color: "#e4efe9", metalness: 0, roughness: 0.03, transparent: true, opacity: 0.14, premultipliedAlpha: true, cut: "#9ccfd0" },
  blackRim: { color: "#0d0d0d", metalness: 0, roughness: 0.38, specularIntensity: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.16, cut: "#4d5456", wear: [0.6, 0, 0.2, 0.05] },
  alu: { color: "#c9ccc9", metalness: 1, roughness: 0.42, cut: "#d3d8d7", wear: [0.35, 0.5, 0, 0.07], stain: "#7f7c72", brush: 0.6 },
  paper: { color: "#e9e2cf", metalness: 0, roughness: 0.95, cut: "#d9d0b8" },
  oil: { color: "#e2b94e", metalness: 0, roughness: 0.02, transparent: true, opacity: 0.5, premultipliedAlpha: true, cut: "#d9b040" },
};

const SECTION_PLANE = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
const NO_PLANES: THREE.Plane[] = [];

const swap = (src: string, a: string, b: string) => {
  if (!src.includes(a)) console.error(`The studio light no longer fits this version of three: "${a.slice(0, 60)}" is missing.`);
  return src.replace(a, () => b);
};

const WEAR = /* glsl */ `
vec3 worldN = transformNormalByInverseViewMatrix(normal, viewMatrix);
vec3 worldP = ((vec4(-vViewPosition, 1.0) - viewMatrix[3]) * viewMatrix).xyz;
float corner = texture2D(tOcclusion, gl_FragCoord.xy * uPixel).r;
#ifdef WORN
{
  vec4 a = soft(vGrain * 0.0012), b = texture(tGrain, vGrain * 0.0047 + 0.31), c = texture(tGrain, vGrain * 0.019 + 0.57), d = texture(tGrain, vGrain * 0.083);
  float close_ = 1.0 - smoothstep(0.15, 0.8, length(fwidth(vGrain)));
  roughnessFactor *= 1.0 + uWear.x * (1.3 * (a.r - 0.5) + 0.9 * (b.r - 0.5) + 0.7 * (c.r - 0.5) * close_);
  float spots = smoothstep(0.5, 0.78, a.g * 0.45 + b.g * 0.35 + c.g * 0.2);
  float dirt = clamp(spots * 0.7 + (1.0 - smoothstep(0.2, 0.75, corner)) * 0.9, 0.0, 1.0) * uWear.y;
  diffuseColor.rgb = mix(diffuseColor.rgb, uStain * (0.75 + 0.5 * c.b), dirt);
  roughnessFactor += 0.16 * dirt;
  // Fine rings left by the lathe, seen only from close up.
  float turned = step(0.2, dot(vTurn.xyz, vTurn.xyz)) * metalnessFactor;
  float fine = texture(tGrain, vec3(vTurn.w * 0.31, 0.25, 0.75)).a - 0.5;
  roughnessFactor *= 1.0 + 0.7 * fine * turned * (1.0 - smoothstep(0.02, 0.12, fwidth(vTurn.w)));
  // Nothing brushed on or cast is perfectly flat.
  vec3 uneven = (a.rgb - 0.5) * 0.030 + (soft(vGrain * 0.0042 + 0.13).rgb - 0.5) * 0.012;
  normal = normalize(normal + uneven * uWear.z);
  #ifdef USE_CLEARCOAT
    clearcoatNormal = normalize(clearcoatNormal + uneven * uWear.z);
  #endif
  float dust = uWear.w * smoothstep(0.35, 0.95, worldN.y) * (0.35 + 1.3 * b.b * c.b * 2.0 + 2.2 * smoothstep(0.80, 0.95, d.b) * close_);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.37, 0.32), dust);
  metalnessFactor *= 1.0 - dust;
  roughnessFactor = clamp(mix(roughnessFactor, 0.85, dust), 0.02, 1.0);
}
#endif
`;

const SHEEN = /* glsl */ `
vec3 iblRadiance;
#ifdef WORN
if (uBrush > 0.0 && dot(vTurn.xyz, vTurn.xyz) > 0.2) {
  // Rings from the lathe spread a highlight across their own direction.
  vec3 across = normalize(cross(geometryNormal, normalize(vTurn.xyz)));
  float j = ign(gl_FragCoord.xy + 11.7 * uSeed), wide = uBrush * (0.12 + 0.75 * material.roughness);
  iblRadiance = vec3(0.0);
  for (int i = 0; i < 5; i++) {
    float u = (float(i) + j) / 2.5 - 1.0;
    iblRadiance += getIBLRadiance(geometryViewDir, normalize(geometryNormal + across * u * (0.4 + 0.6 * abs(u)) * wide), material.roughness * 0.85);
  }
  iblRadiance *= 0.2;
} else
#endif
iblRadiance = getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);
`;

const NEIGHBOURS = /* glsl */ `
vec2 day = daylight(worldP, worldN);
reflectedLight.directDiffuse += vec3(1.0, 0.985, 0.95) * day.x * 3.6 * BRDF_Lambert(material.diffuseContribution);
{
  vec3 r = reflect(-geometryViewDir, geometryNormal), w = transformDirectionByInverseViewMatrix(r, viewMatrix);
  radiance *= mix(1.0, day.y, aim(w, material.roughness));
  #ifdef USE_CLEARCOAT
    vec3 rc = reflect(-geometryViewDir, geometryClearcoatNormal);
    clearcoatRadiance *= mix(1.0, day.y, aim(transformDirectionByInverseViewMatrix(rc, viewMatrix), material.clearcoatRoughness));
  #endif
  #ifdef PLANAR
    // Through the glass: what stands in front of the mirror, sharp.
    vec4 q = uMirror * vec4(worldP, 1.0);
    vec4 m = textureLod(tMirror, q.xy / q.w, 0.0);
    radiance = mix(radiance, m.rgb / max(m.a, 0.01), clamp(m.a, 0.0, 1.0));
  #endif
  #ifdef MIRRORS
    if (uMarch > 0) {
      #ifdef USE_CLEARCOAT
        vec4 m = mirrored(-vViewPosition, geometryClearcoatNormal, rc, material.clearcoatRoughness);
        clearcoatRadiance = mix(clearcoatRadiance, m.rgb, m.a);
      #else
        vec4 m = mirrored(-vViewPosition, geometryNormal, r, material.roughness);
        radiance = mix(radiance, m.rgb, m.a * (1.0 - smoothstep(0.4, 0.75, material.roughness)));
      #endif
    }
  #endif
}
`;

const OCCLUDE = /* glsl */ `
{
  float nv = saturate(dot(geometryNormal, geometryViewDir));
  reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion(corner, material.diffuseContribution);
  reflectedLight.indirectSpecular *= computeMultiBounceOcclusion(mix(corner, computeSpecularOcclusion(nv, corner, material.roughness), 0.6), material.specularColorBlended);
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect *= mix(corner, computeSpecularOcclusion(nv, corner, material.clearcoatRoughness), 0.6);
  #endif
}
`;

const FINISH = /* glsl */ `
#ifdef GLASS
{
  // Clear bodies: reflections stay bright however little there is of the glass itself.
  float edge = pow(1.0 - saturate(abs(dot(normal, geometryViewDir))), 3.0);
  float a = clamp(opacity * uGhost + 0.45 * edge * uGhost, 0.0, 1.0);
  gl_FragColor = vec4((totalDiffuse * 0.6 + totalEmissiveRadiance) * a + totalSpecular * uGhost, a);
}
#else
if (uGhost < 0.995) {
  // Faded parts turn to glass: clear in front, drawn by their edges.
  float edge = pow(1.0 - saturate(abs(dot(normal, geometryViewDir))), 2.0);
  gl_FragColor.a = diffuseColor.a * mix(0.045 + 0.34 * edge, 1.0, uGhost);
}
#endif
#if defined(DOUBLE_SIDED) && NUM_CLIPPING_PLANES > 0
if (!gl_FrontFacing) {
  vec4 plane_ = clippingPlanes[0];
  vec3 face = ((vec4(-vClipPosition * plane_.w / dot(plane_.xyz, vClipPosition), 1.0) - viewMatrix[3]) * viewMatrix).xyz, out_ = vec3(-1.0, 0.0, 0.0);
  float s = (face.y + face.z) / 1.5, w = fwidth(s);
  // Sawn, painted and lit like everything else.
  float cutLine = smoothstep(0.62 + w, 0.62 - w, abs(fract(s) - 0.5) * 2.0) * (1.0 - smoothstep(0.35, 1.1, w));
  vec3 c = uCut * mix(1.0, 0.80, cutLine) * (vec3(0.50, 0.49, 0.465) * corner * corner + vec3(1.0, 0.985, 0.95) * 1.5 * daylight(face, out_).x);
  gl_FragColor = vec4(c, mix(0.10, 1.0, uGhost));
  #ifdef GLASS
    gl_FragColor = vec4(c * 0.55, 0.55) * uGhost;
  #endif
}
#endif
`;

const SOFT = /* glsl */ `
vec4 soft(vec3 p) {
  p = p * 32.0 - 0.5;
  vec3 i = floor(p), f = p - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return texture(tGrain, (i + f + 0.5) / 32.0);
}`;

const FRAG_LIGHTS = swap(
  swap(THREE.ShaderChunk.lights_fragment_maps, "irradiance += getIBLIrradiance( geometryNormal );", "irradiance += roomLight(worldN);"),
  "vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );", SHEEN,
) + NEIGHBOURS;

/** The same function for every material, so that three can share the compiled programs. */
function install(this: THREE.Material, sh: THREE.WebGLProgramParametersWithUniforms) {
  Object.assign(sh.uniforms, this.userData.uniforms);
  sh.vertexShader = swap(
    swap(sh.vertexShader, "#include <common>", "#include <common>\n#ifndef USE_TANGENT\nattribute vec4 tangent;\n#endif\nvarying vec3 vGrain;\nvarying vec4 vTurn;"),
    "#include <begin_vertex>", "#include <begin_vertex>\nvGrain = position;\nvTurn = vec4(normalMatrix * tangent.xyz, tangent.w);",
  );
  let f = swap(sh.fragmentShader, "#include <common>", `#include <common>
uniform vec3 uCut, uStain;
uniform vec4 uWear;
uniform float uBrush, uGhost;
varying vec3 vGrain;
varying vec4 vTurn;
${INSIDE}
${LIGHT}
${SOFT}`);
  f = swap(f, "#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
#if defined(DOUBLE_SIDED) && NUM_CLIPPING_PLANES > 0 && !defined(GLASS)
if (uGhost > 0.995 && misplaced()) discard;
#endif`);
  f = swap(f, "#include <clearcoat_normal_fragment_maps>", `#include <clearcoat_normal_fragment_maps>\n${WEAR}`);
  f = swap(f, "#include <lights_fragment_maps>", FRAG_LIGHTS);
  f = swap(f, "#include <aomap_fragment>", OCCLUDE);
  f = swap(f, "#include <opaque_fragment>", `#include <opaque_fragment>\n${FINISH}`);
  f = swap(f, "#include <premultiplied_alpha_fragment>", "");
  sh.fragmentShader = f;
}

function make(film: Film, name: MatName): THREE.MeshPhysicalMaterial {
  const { cut, wear, stain, brush, ...params } = DEFS[name];
  const m = new THREE.MeshPhysicalMaterial(params);
  m.userData.opacity = params.opacity ?? 1;
  m.userData.uniforms = {
    ...film.uniforms,
    uCut: { value: new THREE.Color(cut) },
    uStain: { value: new THREE.Color(stain ?? "#000000") },
    uWear: { value: new THREE.Vector4(...(wear ?? [0, 0, 0, 0])) },
    uBrush: { value: brush ?? 0 },
    uGhost: { value: 1 },
  };
  m.defines = { ...m.defines, ...(wear ? { WORN: "" } : {}), ...(params.premultipliedAlpha ? { GLASS: "" } : {}), ...(name === "mirror" ? { PLANAR: "" } : {}), ...(name !== "mirror" && ((params.roughness ?? 1) < 0.4 || params.clearcoat) ? { MIRRORS: "" } : {}) };
  m.onBeforeCompile = install;
  return m;
}

/** One set per part, made on demand, so that parts can fade and open on their own. */
export class MaterialSet {
  private made = new Map<MatName, THREE.MeshPhysicalMaterial>();
  private decals = new Set<THREE.MeshPhysicalMaterial>();
  private section = false;
  /** 1 solid, 0 a ghost. */
  fade = 1;
  constructor(private film: Film) {}

  get(name: MatName) {
    let m = this.made.get(name);
    if (!m) {
      this.made.set(name, m = make(this.film, name));
      this.dress(m);
    }
    return m;
  }

  /** Lettering and scales: printed or engraved just above a surface. */
  decal(map: THREE.Texture) {
    const m = new THREE.MeshPhysicalMaterial({ map, transparent: true, depthWrite: false, roughness: 1, specularIntensity: 0.1, polygonOffset: true, polygonOffsetFactor: -2 });
    m.userData = { opacity: 1, thin: true, uniforms: { ...this.film.uniforms, uCut: { value: new THREE.Color() }, uStain: { value: new THREE.Color() }, uWear: { value: new THREE.Vector4() }, uBrush: { value: 0 }, uGhost: { value: 1 } } };
    m.onBeforeCompile = install;
    this.decals.add(m);
    this.dress(m);
    return m;
  }

  drop(m: THREE.MeshPhysicalMaterial) { this.decals.delete(m); m.dispose(); }

  private *all() { yield* this.made.values(); yield* this.decals; }

  private dress(m: THREE.MeshPhysicalMaterial) {
    m.userData.uniforms.uGhost.value = this.fade;
    const clear = m.userData.thin || m.userData.opacity < 0.999 || this.fade < 0.995;
    if (m.transparent !== clear) { m.transparent = clear; m.needsUpdate = true; }
    m.depthWrite = !m.userData.thin && this.fade > 0.6 && m.userData.opacity > 0.9;
    const planes = this.section ? [SECTION_PLANE] : NO_PLANES, side = this.section && !m.userData.thin ? THREE.DoubleSide : THREE.FrontSide;
    if (m.clippingPlanes !== planes && (m.side !== side || !!m.clippingPlanes?.length !== this.section)) { m.clippingPlanes = planes; m.side = side; m.needsUpdate = true; }
  }

  refresh() { for (const m of this.all()) this.dress(m); this.film.restart(); }
  setSection(on: boolean) { this.section = on; this.refresh(); }

  /** Cut open or faded for a moment, to have the programs for it built ahead. Returns the way back. */
  tryOn(section: boolean, fade: number) {
    const was = [this.section, this.fade] as const, change = () => { for (const m of this.all()) this.dress(m); };
    this.section = section; this.fade = fade;
    change();
    return () => { [this.section, this.fade] = was; change(); };
  }

  dispose() { for (const m of this.all()) m.dispose(); }
}
