import { DG_COLORS } from '@/config/experience';
import {
  DGParticlePoint,
  FormationData,
  createSeededRandom,
  hexToRgb,
  lerpRgb,
  normalizePointsToCount,
  packFormation,
  sampleTextToParticles,
} from '@/utils/particleSampler';
import { sortFormationByRadialAngle } from '@/engine/ParticleMorph';

export interface OpeningFormations {
  scatter: FormationData;
  genesis: FormationData;
}

/**
 * Chapter I: Frost Awakening.
 * Starts as a serene, evenly distributed field of floating winter D/G stardust
 * and gracefully draws inward to reveal a crystal-clear "DG" identity framed
 * inside concentric icy rings (with an open breathing zone so letters never clip or blow out).
 */
export function buildOpeningFormations(targetCount: number): OpeningFormations {
  const rng = createSeededRandom(1001);
  const iceBlue = hexToRgb(DG_COLORS.iceBlue);
  const glacier = hexToRgb(DG_COLORS.glacierCyan);
  const frostWhite = hexToRgb(DG_COLORS.snow);
  const arcticBlue = hexToRgb('#24628E');
  const borealis = hexToRgb(DG_COLORS.borealisTeal);
  const violet = hexToRgb(DG_COLORS.auroraViolet);

  // 1) Calm, evenly distributed 3D field of floating D/G ice particles
  const scatterPts: DGParticlePoint[] = [];
  for (let i = 0; i < targetCount; i++) {
    const rNorm = Math.pow(rng(), 0.62);
    const radius = 0.6 + rNorm * 14.5;
    const angle = rng() * Math.PI * 2;
    const x = Math.cos(angle) * radius * 1.28;
    const y = (rng() - 0.5) * 11.2 + Math.sin(angle * 2.0) * 0.9;
    const z = Math.sin(angle) * radius * 0.55 - 1.4 + (rng() - 0.5) * 4.5;

    const mixVal = rng();
    let rgb = lerpRgb(arcticBlue, iceBlue, 0.35 + rng() * 0.65);
    if (mixVal > 0.84) rgb = frostWhite;
    else if (mixVal > 0.62) rgb = borealis;
    else if (mixVal < 0.16) rgb = violet;

    scatterPts.push({
      x,
      y,
      z,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.085 + rng() * 0.125,
      rotZ: (rng() - 0.5) * 1.2,
      opacity: 0.24 + rng() * 0.42,
      glyphIndex: rng() < 0.45 ? 2 : rng() < 0.88 ? 3 : rng() < 0.95 ? 4 : 5,
      role: mixVal > 0.9 ? 2 : 0,
    });
  }

  // 2) Crisp "DG" identity crest centered inside concentric icy halo rings
  const genesisPts: DGParticlePoint[] = [];
  const textBudget = Math.floor(targetCount * 0.36);
  const ringBudget = Math.floor(targetCount * 0.26);
  const rayBudget = Math.floor(targetCount * 0.1);
  const spiralBudget = targetCount - textBudget - ringBudget - rayBudget;

  // Full stratified "DG" typography (never slices off bottom rows!)
  const dgRaw = sampleTextToParticles('DG', {
    worldWidth: 4.5,
    worldHeight: 2.55,
    font: '700 180px "Cinzel", Georgia, serif',
    colorHex: DG_COLORS.snow,
    step: 2,
    depthThickness: 0.18,
    defaultScale: 0.125,
    seed: 109,
  });
  const dgSampled = normalizePointsToCount(dgRaw, textBudget, 110);

  for (let i = 0; i < textBudget; i++) {
    const src = dgSampled[i];
    const isHighlight = rng() > 0.55;
    const rgb = isHighlight ? frostWhite : glacier;
    genesisPts.push({
      x: src.x,
      y: src.y + 0.08,
      z: 0.25 + src.z * 0.7,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.1 + rng() * 0.045,
      rotZ: (rng() - 0.5) * 0.08,
      opacity: isHighlight ? 0.84 : 0.62,
      glyphIndex: i % 2 === 0 ? 0 : 1,
      role: rng() > 0.82 ? 2 : 1,
    });
  }

  // Twin delicate concentric icy rings framing "DG" with clear negative space inside
  for (let i = 0; i < ringBudget; i++) {
    const isOuter = i % 2 === 0;
    const baseR = isOuter ? 3.55 : 2.95;
    const a = (i / ringBudget) * Math.PI * 2 * (isOuter ? 1 : 2);
    const r = baseR + (rng() - 0.5) * (isOuter ? 0.14 : 0.1);
    const z = Math.sin(a * 4.0) * 0.18 + (rng() - 0.5) * 0.16;
    const rgb = isOuter
      ? lerpRgb(iceBlue, frostWhite, 0.32 + rng() * 0.48)
      : lerpRgb(borealis, iceBlue, 0.35 + rng() * 0.45);

    genesisPts.push({
      x: Math.cos(a) * r,
      y: Math.sin(a) * r + 0.08,
      z,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.095 + rng() * 0.06,
      rotZ: a + Math.PI * 0.5,
      opacity: isOuter ? 0.46 + rng() * 0.22 : 0.36 + rng() * 0.18,
      glyphIndex: rng() < 0.48 ? 2 : rng() < 0.94 ? 3 : 6,
      role: rng() > 0.86 ? 1 : 0,
    });
  }

  // Subtle 8-point crystalline frost rays radiating strictly OUTSIDE the outer ring
  for (let i = 0; i < rayBudget; i++) {
    const ray = i % 8;
    const a = (ray * Math.PI) / 4;
    const t = Math.pow(rng(), 1.3);
    const maxLen = ray % 2 === 0 ? 1.85 : 0.95;
    const r = 3.72 + t * maxLen;
    const rgb = lerpRgb(frostWhite, iceBlue, t * 0.7);
    genesisPts.push({
      x: Math.cos(a) * r + (rng() - 0.5) * 0.08,
      y: Math.sin(a) * r + 0.08 + (rng() - 0.5) * 0.08,
      z: (rng() - 0.5) * 0.2,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.09 + (1 - t) * 0.06,
      rotZ: a,
      opacity: (1 - t * 0.72) * 0.58,
      glyphIndex: t < 0.22 ? 7 : i % 2 === 0 ? 0 : 1,
      role: 2,
    });
  }

  // Delicate outer swirling frost dust arms drawing the eye gracefully inward (outside r = 3.8)
  for (let i = 0; i < spiralBudget; i++) {
    const arm = i % 4;
    const t = rng();
    const r = 3.85 + t * 6.8;
    const a = arm * ((Math.PI * 2) / 4) + (r - 3.85) * 0.46 + (rng() - 0.5) * 0.34;
    const rgb = rng() > 0.45 ? lerpRgb(arcticBlue, iceBlue, 1 - t * 0.65) : borealis;
    genesisPts.push({
      x: Math.cos(a) * r * 1.18,
      y: Math.sin(a) * r * 0.85 + 0.08,
      z: -0.6 + (rng() - 0.5) * 2.0 - t * 1.6,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.08 + (1 - t * 0.4) * 0.09,
      rotZ: (rng() - 0.5) * 0.7,
      opacity: (1 - t * 0.68) * 0.44,
      glyphIndex: rng() < 0.5 ? 2 : 3,
      role: 3,
    });
  }

  return {
    scatter: sortFormationByRadialAngle(packFormation(scatterPts, targetCount, 11)),
    genesis: sortFormationByRadialAngle(packFormation(genesisPts, targetCount, 12)),
  };
}
