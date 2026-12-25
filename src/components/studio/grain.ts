import * as THREE from "three";

let made: THREE.Data3DTexture | null = null;

/** A small block of random numbers that repeats in all directions. Wear, dust and tool marks are read from it. */
export function grain(): THREE.Data3DTexture {
  if (made) return made;
  const n = 32, data = new Uint8Array(n * n * n * 4);
  let s = 181824;
  for (let i = 0; i < data.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    data[i] = (s >>> 16) & 255;
  }
  made = new THREE.Data3DTexture(data, n, n, n);
  made.format = THREE.RGBAFormat;
  made.minFilter = made.magFilter = THREE.LinearFilter;
  made.wrapS = made.wrapT = made.wrapR = THREE.RepeatWrapping;
  made.needsUpdate = true;
  return made;
}
