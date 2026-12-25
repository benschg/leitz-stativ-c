/**
 * The room that is mirrored in brass, nickel and enamel.
 *
 * Polished metal has no colour of its own to speak of, it shows its surroundings. So the room is
 * what makes the model look real: a tall window with sheer curtains on the light side (−z),
 * white walls, a dark doorway, the open wooden case and the grey-green desk of the owner's photos.
 * It is painted once as a function of direction and prefiltered for every degree of gloss.
 */
import * as THREE from "three";

/** The window as seen from the instrument, in metres on a wall 1.25 m away. Light and shadows use it too. */
export const WINDOW = { x0: -0.72, x1: 0.86, y0: 0.06, y1: 1.4, z: -1.25 };

const PAINT = /* glsl */ `
varying vec3 vDir;

float box(vec2 p, vec2 a, vec2 b, float s) {
  vec2 c = (a + b) * 0.5, h = abs(b - a) * 0.5, q = abs(p - c) - h;
  return 1.0 - smoothstep(-s, s, max(q.x, q.y));
}
float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
float wave(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }

const vec3 LO = vec3(-2.3, -0.95, -1.25), HI = vec3(2.5, 1.7, 3.1);
const vec3 WALL = vec3(0.86, 0.83, 0.77);

/** Sky above, trees and roofs below. */
vec3 outside(vec2 p) {
  vec3 sky = mix(vec3(15.0, 15.6, 16.2), vec3(11.0, 12.6, 15.0), smoothstep(0.2, 1.4, p.y));
  float roofs = 0.02 + 0.16 * wave(p.x * 2.3 + 5.0) + 0.05 * wave(p.x * 9.0);
  vec3 garden = mix(vec3(2.6, 2.9, 2.3), vec3(1.3, 1.5, 1.0), smoothstep(0.0, -0.6, p.y));
  return mix(garden, sky, smoothstep(roofs - 0.05, roofs + 0.05, p.y));
}

vec3 windowWall(vec2 p) {
  vec3 c = WALL * 0.15;
  float opening = box(p, vec2(-0.72, -0.72), vec2(0.86, 1.4), 0.006);
  float glass = opening;
  glass *= 1.0 - box(p, vec2(0.02, -0.8), vec2(0.12, 1.5), 0.005);
  glass *= 1.0 - box(p, vec2(-0.8, 0.86), vec2(0.9, 0.92), 0.005);
  glass *= box(p, vec2(-0.66, -0.66), vec2(0.8, 1.34), 0.005);
  c = mix(c, WALL * 0.42, opening);
  c = mix(c, outside(p), glass);
  // Sheer curtains, gathered at both sides, glow softly.
  float folds = 0.72 + 0.4 * wave(p.x * 34.0) + 0.16 * wave(p.x * 90.0);
  float left = box(p, vec2(-1.12, -0.86), vec2(-0.5 + 0.05 * sin(p.y * 2.0), 1.5), 0.02);
  float right = box(p, vec2(0.64 - 0.05 * sin(p.y * 2.2), -0.86), vec2(1.26, 1.5), 0.02);
  c = mix(c, vec3(2.7, 2.62, 2.42) * folds * mix(0.45, 1.0, smoothstep(-0.8, 0.5, p.y)), max(left, right) * 0.9);
  return c;
}

vec3 room(vec3 d) {
  vec3 q = max(LO / d, HI / d);
  float t = min(q.x, min(q.y, q.z));
  vec3 p = d * t;
  float near = smoothstep(3.1, -1.25, p.z);
  vec3 c;
  if (t == q.y) {
    if (d.y > 0.0) c = WALL * mix(0.42, 1.25, near * near);
    else {
      // parquet, with the patch of daylight in front of the window
      float plank = 0.82 + 0.3 * hash(floor(p.x * 9.0) + 13.0 * floor(p.z * 1.3 + hash(floor(p.x * 9.0))));
      c = vec3(0.30, 0.17, 0.085) * plank * mix(0.35, 1.0, near);
      c = mix(c, vec3(2.3, 1.75, 1.15) * plank, box(p.xz, vec2(-0.55, -1.2), vec2(0.75, -0.5), 0.07) * 0.8);
    }
  } else if (t == q.z) {
    if (d.z < 0.0) c = windowWall(p.xy);
    else {
      c = WALL * mix(0.74, 0.5, smoothstep(0.2, -0.9, p.y));
      c = mix(c, vec3(0.055, 0.03, 0.018), box(p.xy, vec2(-1.9, -0.95), vec2(-0.75, 0.62), 0.01));
      c = mix(c, vec3(0.5, 0.3, 0.13), box(p.xy, vec2(0.7, 0.25), vec2(1.3, 0.95), 0.008));
      c = mix(c, vec3(0.85, 0.82, 0.74), box(p.xy, vec2(0.76, 0.31), vec2(1.24, 0.89), 0.006));
    }
  } else {
    float s = mix(0.3, 0.68, near);
    c = WALL * s;
    if (d.x > 0.0) {
      // doorway to a dark hall
      c = mix(c, WALL * s * 1.15, box(p.zy, vec2(0.55, -0.95), vec2(1.75, 1.18), 0.008));
      c = mix(c, vec3(0.028, 0.026, 0.024), box(p.zy, vec2(0.66, -0.95), vec2(1.64, 1.1), 0.008));
    } else {
      // bookshelf
      float books = box(p.zy, vec2(-0.5, -0.95), vec2(1.5, 0.92), 0.01);
      float n = floor(p.z * 26.0), shelf = fract((p.y + 0.95) * 2.6);
      vec3 spine = mix(vec3(0.16, 0.07, 0.04), vec3(0.1, 0.11, 0.09), hash(n + 31.0 * floor((p.y + 0.95) * 2.6))) * (0.4 + 0.9 * hash(n * 1.7));
      c = mix(c, mix(vec3(0.03), spine, smoothstep(0.06, 0.1, shelf) * smoothstep(0.92, 0.86, shelf)), books);
    }
  }
  // the open case, standing close behind
  if (d.z > 0.0) {
    vec2 w = d.xy * (0.52 / d.z);
    float grain = 0.8 + 0.3 * wave(w.y * 60.0 + 2.0 * wave(w.x * 5.0));
    c = mix(c, vec3(0.40, 0.225, 0.105) * grain, box(w, vec2(-0.72, -0.26), vec2(-0.1, 0.2), 0.006));
    c = mix(c, vec3(0.07, 0.03, 0.014), box(w, vec2(-0.12, -0.26), vec2(0.02, 0.21), 0.006));
  }
  // the desk
  if (d.y < 0.0) {
    vec2 w = d.xz * (-0.2 / d.y);
    vec3 desk = vec3(0.33, 0.355, 0.29) * mix(0.8, 1.35, smoothstep(0.4, -0.45, w.y));
    c = mix(c, desk, box(w, vec2(-0.62, -0.42), vec2(0.7, 0.5), 0.006));
  }
  return c;
}

void main() { gl_FragColor = vec4(room(normalize(vDir)), 1.0); }`;

/** `paint` renders the room into a prefiltered environment map; the caller disposes of the result. */
export function furnish(gl: THREE.WebGLRenderer) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: "varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: PAINT,
  });
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 4), material);
  const scene = new THREE.Scene();
  scene.add(ball);
  const maker = new THREE.PMREMGenerator(gl);
  return {
    paint: () => maker.fromScene(scene, 0, 0.1, 100, { size: 512 }) as unknown as THREE.WebGLRenderTarget,
    dispose() { maker.dispose(); ball.geometry.dispose(); material.dispose(); },
  };
}
