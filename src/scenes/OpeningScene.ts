import { DG_COLORS } from '@/config/experience';
import {
  DGParticlePoint,
  FormationData,
  createSeededRandom,
  hexToRgb,
  lerpRgb,
  packFormation,
} from '@/utils/particleSampler';
import { sortFormationByRadialAngle } from '@/engine/ParticleMorph';

export interface OpeningFormations {
  scatter: FormationData;
  genesis: FormationData;
}

/**
 * Scene 01 (0–4s): Magical Beginning.
 * Starts as sparse floating cosmic D/G stardust and converges into a luminous golden DG genesis ring.
 */
export function buildOpeningFormations(targetCount: number): OpeningFormations {
  const rng = createSeededRandom(1001);
  const iceBlue = hexToRgb(DG_COLORS.iceBlue);
  const frostWhite = hexToRgb(DG_COLORS.snow);
  const arcticBlue = hexToRgb('#1F5B88');
  const borealis = hexToRgb(DG_COLORS.borealisTeal);
  const violet = hexToRgb(DG_COLORS.auroraViolet);

  // 1) Wide glacial crystal nebula scatter
  const scatterPts: DGParticlePoint[] = [];
  for (let i = 0; i < targetCount; i++) {
    const t = i / targetCount;
    const arm = i % 3;
    const radius = 3.2 + Math.pow(rng(), 0.72) * 14.5;
    const angle = arm * ((Math.PI * 2) / 3) + radius * 0.42 + (rng() - 0.5) * 1.4;
    const x = Math.cos(angle) * radius * 1.3;
    const y = (rng() - 0.5) * 11.5 + Math.sin(angle * 2) * 1.4;
    const z = Math.sin(angle) * radius * 0.65 - 2.0 + (rng() - 0.5) * 5;

    const mixVal = rng();
    let rgb = lerpRgb(arcticBlue, iceBlue, t * 0.65 + rng() * 0.35);
    if (mixVal > 0.85) rgb = frostWhite;
    else if (mixVal > 0.62) rgb = borealis;
    else if (mixVal < 0.18) rgb = violet;

    scatterPts.push({
      x,
      y,
      z,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.1 + rng() * 0.16,
      rotZ: (rng() - 0.5) * Math.PI,
      opacity: 0.32 + rng() * 0.55,
      glyphIndex: rng() < 0.45 ? 0 : rng() < 0.9 ? 1 : rng() < 0.95 ? 4 : 5,
      role: mixVal > 0.9 ? 2 : mixVal > 0.7 ? 1 : 0,
    });
  }

  // 2) Luminous DG Genesis Portal + spiral halo star
  const genesisPts: DGParticlePoint[] = [];
  const ringCount = Math.floor(targetCount * 0.46);
  const spiralCount = Math.floor(targetCount * 0.32);
  const centerBurst = targetCount - ringCount - spiralCount;

  // Twin interlocking sacred circles + faint inner monogram rays
  for (let i = 0; i < ringCount; i++) {
    const isOuter = i % 2 === 0;
    const baseR = isOuter ? 4.15 : 2.95;
    const a = (i / ringCount) * Math.PI * 2 * (isOuter ? 1 : 2);
    const jitterR = (rng() - 0.5) * (isOuter ? 0.38 : 0.28);
    const r = baseR + jitterR;
    const z = Math.sin(a * 3) * 0.45 + (rng() - 0.5) * 0.35;
    const rgb = isOuter
      ? lerpRgb(iceBlue, frostWhite, 0.38 + rng() * 0.58)
      : lerpRgb(borealis, iceBlue, 0.3 + rng() * 0.48);

    genesisPts.push({
      x: Math.cos(a) * r,
      y: Math.sin(a) * r * 0.92,
      z,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.14 + rng() * 0.14,
      rotZ: a + Math.PI * 0.5 + (rng() - 0.5) * 0.25,
      opacity: 0.62 + rng() * 0.34,
      glyphIndex: rng() < 0.48 ? 0 : rng() < 0.94 ? 1 : 6,
      role: rng() > 0.8 ? 1 : 0,
    });
  }

  // Fibonacci golden converging arms
  for (let i = 0; i < spiralCount; i++) {
    const arm = i % 5;
    const t = rng();
    const r = 0.5 + t * 8.6;
    const a = arm * ((Math.PI * 2) / 5) + r * 0.68 + (rng() - 0.5) * 0.36;
    const rgb = rng() > 0.38 ? lerpRgb(arcticBlue, frostWhite, 1 - t) : borealis;
    genesisPts.push({
      x: Math.cos(a) * r * 1.15,
      y: Math.sin(a) * r * 0.82,
      z: (rng() - 0.5) * 1.8 - t * 1.2,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.11 + (1 - t) * 0.15,
      rotZ: (rng() - 0.5) * 0.7,
      opacity: (1 - t * 0.55) * 0.85,
      glyphIndex: rng() < 0.5 ? 2 : 3,
      role: t < 0.25 ? 2 : 3,
    });
  }

  // Central diamond star core composed of crisp D/G & DG rosettes
  for (let i = 0; i < centerBurst; i++) {
    const ray = i % 8;
    const a = (ray * Math.PI) / 4;
    const t = Math.pow(rng(), 1.5);
    const maxLen = ray % 2 === 0 ? 2.65 : 1.55;
    const r = t * maxLen;
    const rgb = t < 0.35 ? frostWhite : iceBlue;
    genesisPts.push({
      x: Math.cos(a) * r + (rng() - 0.5) * 0.14,
      y: Math.sin(a) * r + (rng() - 0.5) * 0.14,
      z: (rng() - 0.5) * 0.45,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.14 + (1 - t) * 0.16,
      rotZ: a * 0.25,
      opacity: 0.8 + (1 - t) * 0.2,
      glyphIndex: t < 0.2 ? 6 : i % 3 === 0 ? 7 : i % 2 === 0 ? 0 : 1,
      role: 2,
    });
  }

  return {
    scatter: sortFormationByRadialAngle(packFormation(scatterPts, targetCount, 11)),
    genesis: sortFormationByRadialAngle(packFormation(genesisPts, targetCount, 12)),
  };
}

