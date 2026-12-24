import * as THREE from 'three';
import { FormationData } from '@/utils/particleSampler';

export interface MorphState {
  fromKey: string;
  toKey: string;
  progress: number;
  spread: number;
  swirlAmp: number;
}

/**
 * Ensures consistent GPU attribute binding when morphing between any two DG formations.
 */
export function applyFormationToAttributes(
  formation: FormationData,
  posAttr: THREE.InstancedBufferAttribute,
  colorAttr: THREE.InstancedBufferAttribute,
  metaAttr: THREE.InstancedBufferAttribute,
  seedAttr?: THREE.InstancedBufferAttribute
): void {
  const posArr = posAttr.array as Float32Array;
  const colArr = colorAttr.array as Float32Array;
  const metaArr = metaAttr.array as Float32Array;

  posArr.set(formation.positions.subarray(0, posArr.length));
  colArr.set(formation.colors.subarray(0, colArr.length));
  metaArr.set(formation.meta.subarray(0, metaArr.length));

  posAttr.needsUpdate = true;
  colorAttr.needsUpdate = true;
  metaAttr.needsUpdate = true;

  if (seedAttr) {
    const seedArr = seedAttr.array as Float32Array;
    const count = Math.min(formation.count, seedArr.length / 4);
    for (let i = 0; i < count; i++) {
      seedArr[i * 4 + 3] = formation.roles[i];
    }
    seedAttr.needsUpdate = true;
  }
}

export function sortFormationByRadialAngle(f: FormationData): FormationData {
  // Stable deterministic angular sort makes morph ribbons sweep poetically instead of crisscrossing randomly
  const count = f.count;
  const order = new Int32Array(count);
  const angles = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    order[i] = i;
    const x = f.positions[i * 3];
    const y = f.positions[i * 3 + 1];
    angles[i] = Math.atan2(y, x) + (x * x + y * y) * 0.02;
  }

  order.sort((a, b) => angles[a] - angles[b]);

  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const meta = new Float32Array(count * 4);
  const roles = new Float32Array(count);

  for (let dst = 0; dst < count; dst++) {
    const src = order[dst];
    positions[dst * 3] = f.positions[src * 3];
    positions[dst * 3 + 1] = f.positions[src * 3 + 1];
    positions[dst * 3 + 2] = f.positions[src * 3 + 2];

    colors[dst * 3] = f.colors[src * 3];
    colors[dst * 3 + 1] = f.colors[src * 3 + 1];
    colors[dst * 3 + 2] = f.colors[src * 3 + 2];

    meta[dst * 4] = f.meta[src * 4];
    meta[dst * 4 + 1] = f.meta[src * 4 + 1];
    meta[dst * 4 + 2] = f.meta[src * 4 + 2];
    meta[dst * 4 + 3] = f.meta[src * 4 + 3];

    roles[dst] = f.roles[src];
  }

  return { count, positions, colors, meta, roles };
}

