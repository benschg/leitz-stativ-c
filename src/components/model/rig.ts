import type * as THREE from "three";
import type { PartId } from "@/lib/parts";

/** Label anchors, registered by each part and read by the callout overlay. */
export const anchors = new Map<PartId, THREE.Object3D>();
/** Everything that belongs to a part, for drawing its outline. */
export const pieces = new Map<PartId, Set<THREE.Object3D>>();

/** Camera movements that depend on where it stands. Filled in by the scene. */
export const camera = {
  /** Factor of the distance: below 1 is closer. */
  zoom: (_factor: number) => {},
  /** Moves up to a part, keeping the side one looks from. `reach` is the distance wanted, mm. */
  frame: (_id: PartId, _reach?: number) => {},
  /** Returns to where one stood before moving up to parts. */
  back: () => {},
};

export const ease = (t: number) => t * t * (3 - 2 * t);
/** Assemblies separate over the first two thirds of the slider … */
export const stage1 = (e: number) => ease(Math.min(1, e / 0.66));
/** … and their inner elements over the last half. */
export const stage2 = (e: number) => ease(Math.min(1, Math.max(0, (e - 0.5) / 0.5)));
