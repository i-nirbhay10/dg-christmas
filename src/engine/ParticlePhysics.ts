import * as THREE from 'three';

export interface ReindeerRigPose {
  neckPitch: number;
  headNod: number;
  bodyPitch: number;
  bodyBounce: number;
  tailWag: number;
  legs: {
    frontLeftUpper: number;
    frontLeftLower: number;
    frontRightUpper: number;
    frontRightLower: number;
    backLeftUpper: number;
    backLeftLower: number;
    backRightUpper: number;
    backRightLower: number;
  };
}

/**
 * Computes a realistic 4-beat gallop skeletal pose for our procedural D/G reindeer rig.
 */
export function evaluateReindeerGallop(cycleTime: number, speed = 1.0): ReindeerRigPose {
  const phase = cycleTime * speed * Math.PI * 2;

  const frontSwing = (offset: number) => {
    const p = phase + offset;
    const upper = Math.sin(p) * 0.78 - 0.08;
    // Knee bends strongly on recovery stroke (moving forward)
    const lower = Math.max(0.08, Math.cos(p - 0.55) * 0.7 + 0.52);
    return { upper, lower };
  };

  const backSwing = (offset: number) => {
    const p = phase + offset;
    const upper = Math.sin(p) * 0.72 + 0.14;
    // Hock kicks back on push-off and tucks under on recovery
    const lower = Math.max(0.08, -Math.cos(p + 0.35) * 0.68 + 0.45);
    return { upper, lower };
  };

  const fl = frontSwing(0.0);
  const fr = frontSwing(0.55);
  const bl = backSwing(Math.PI + 0.15);
  const br = backSwing(Math.PI + 0.72);

  const bodyBounce = Math.sin(phase - 0.6) * 0.24;
  const bodyPitch = Math.cos(phase - 0.3) * 0.11;

  return {
    neckPitch: -0.06 + Math.sin(phase - 0.8) * 0.09,
    headNod: Math.sin(phase - 1.2) * 0.08,
    bodyPitch,
    bodyBounce,
    tailWag: Math.sin(phase * 1.5) * 0.22,
    legs: {
      // Natural deer anatomy: front knee folds backward (-X), hind cannon sweeps forward (+X)
      frontLeftUpper: fl.upper,
      frontLeftLower: -fl.lower * 0.85,
      frontRightUpper: fr.upper,
      frontRightLower: -fr.lower * 0.85,
      backLeftUpper: bl.upper,
      backLeftLower: bl.lower * 0.72,
      backRightUpper: br.upper,
      backRightLower: br.lower * 0.72,
    },
  };
}

export function rotatePoint2D(
  px: number,
  py: number,
  pivotX: number,
  pivotY: number,
  angle: number
): [number, number] {
  const dx = px - pivotX;
  const dy = py - pivotY;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [pivotX + dx * c - dy * s, pivotY + dx * s + dy * c];
}

/**
 * Cubic Bezier flight path helper for Santa's sleigh and tossed gift trajectories.
 */
export function evaluateCubicBezier(
  curve: THREE.CubicBezierCurve3,
  t: number
): { position: THREE.Vector3; tangent: THREE.Vector3 } {
  const clamped = Math.max(0, Math.min(1, t));
  return {
    position: curve.getPoint(clamped),
    tangent: curve.getTangent(clamped),
  };
}

export interface GiftTrajectory {
  tossTime: number; // local scene time (0..5s)
  duration: number;
  startPos: THREE.Vector3;
  peakOffset: THREE.Vector3;
  landPos: THREE.Vector3;
  colorHex: string;
  ribbonHex: string;
  seed: number;
}

export function evaluateGiftPosition(
  gift: GiftTrajectory,
  localTime: number,
  out: THREE.Vector3
): { active: boolean; progress: number; exploding: boolean; explodeProgress: number } {
  const elapsed = localTime - gift.tossTime;
  if (elapsed < 0) {
    return { active: false, progress: 0, exploding: false, explodeProgress: 0 };
  }

  const explodeDur = 1.45;
  if (elapsed < gift.duration) {
    const t = elapsed / gift.duration;
    // Smooth quadratic arc with gentle gravity feel
    const oneMinus = 1 - t;
    const midX = (gift.startPos.x + gift.landPos.x) * 0.5 + gift.peakOffset.x;
    const midY = Math.max(gift.startPos.y, gift.landPos.y) + gift.peakOffset.y;
    const midZ = (gift.startPos.z + gift.landPos.z) * 0.5 + gift.peakOffset.z;

    out.set(
      oneMinus * oneMinus * gift.startPos.x + 2 * oneMinus * t * midX + t * t * gift.landPos.x,
      oneMinus * oneMinus * gift.startPos.y + 2 * oneMinus * t * midY + t * t * gift.landPos.y,
      oneMinus * oneMinus * gift.startPos.z + 2 * oneMinus * t * midZ + t * t * gift.landPos.z
    );
    return { active: true, progress: t, exploding: false, explodeProgress: 0 };
  }

  const expT = (elapsed - gift.duration) / explodeDur;
  if (expT <= 1) {
    out.copy(gift.landPos);
    return { active: true, progress: 1, exploding: true, explodeProgress: expT };
  }

  return { active: false, progress: 1, exploding: false, explodeProgress: 1 };
}

