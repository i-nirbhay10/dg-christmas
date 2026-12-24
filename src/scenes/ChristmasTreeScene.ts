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

/**
 * Scene 02 (4–8s): DG Christmas Forest.
 * Multi-tiered sculpted 3D pine tree constructed entirely from layered D & G letters,
 * spiraling golden garland ribbons, glowing D/G ornament baubles, Bethlehem star apex,
 * and misty background forest silhouette pines.
 */
export function buildChristmasTreeFormation(targetCount: number): FormationData {
  const rng = createSeededRandom(2024);
  const pts: DGParticlePoint[] = [];

  const deepPine = hexToRgb('#0D4F2E');
  const emerald = hexToRgb('#168F4D');
  const emeraldBright = hexToRgb('#34D678');
  const gold = hexToRgb('#E2B538');
  const goldBright = hexToRgb('#FFE68C');
  const warmRed = hexToRgb('#C81E2E');
  const redBright = hexToRgb('#FF404E');
  const snow = hexToRgb(DG_COLORS.snow);
  const trunkGold = hexToRgb('#8C5A2B');

  const baseY = -3.65;
  const topY = 4.0;
  const treeHeight = topY - baseY;

  const mainTreeBudget = Math.floor(targetCount * 0.62);
  const garlandBudget = Math.floor(targetCount * 0.1);
  const ornamentBudget = Math.floor(targetCount * 0.08);
  const starBudget = Math.floor(targetCount * 0.05);
  const trunkBudget = Math.floor(targetCount * 0.04);
  const forestBudget = targetCount - mainTreeBudget - garlandBudget - ornamentBudget - starBudget - trunkBudget;

  // Shared exact cone envelope so pine tiers, garlands, and baubles align seamlessly from base to tip
  const treeApexY = 3.82;
  const starY = 4.35; // matches HeroDGObjects volumetric Bethlehem star halo!
  const treeEnvelopeR = (t: number) => Math.max(0.16, 3.48 * (1 - t * 0.91) + 0.12);

  // 1) Multi-tiered scalloped evergreen boughs using stratified ring & golden-angle spacing (zero bald patches!)
  const tiers = 7;
  const perTier = Math.floor(mainTreeBudget / tiers);
  const GOLDEN_ANGLE = 2.3999632;
  for (let i = 0; i < mainTreeBudget; i++) {
    const tier = Math.min(tiers - 1, Math.floor(i / Math.max(1, perTier)));
    const idxInTier = i - tier * perTier;
    const uInTier = (idxInTier + 0.5) / Math.max(1, perTier);
    const tierFrac = tier / (tiers - 1); // 0 = bottom, 1 = top
    const tierBaseY = baseY + 0.6 + tierFrac * (treeApexY - 1.2 - (baseY + 0.6)); // -3.05 -> +2.62
    const tierHeight = 1.65 - tierFrac * 0.45; // top tier reaches +3.82 (cleanly below star at 4.35!)

    // First 44% of each tier traces a crisp scalloped outer bough rim; remaining 56% fills evenly upward
    const isRim = uInTier < 0.44;
    const localH = isRim ? (rng() * 0.14) : 0.12 + ((uInTier - 0.44) / 0.56) * 0.88;
    const angle = isRim
      ? ((idxInTier / Math.max(1, perTier * 0.44)) * Math.PI * 2 + tier * 0.42)
      : idxInTier * GOLDEN_ANGLE + tier * 0.7;

    const envBase = treeEnvelopeR(Math.min(1, (tierBaseY - (baseY + 0.6)) / (treeApexY - (baseY + 0.6))));
    const outerRadius = envBase * (1 - localH * 0.62);
    const lobes = 7 + (tier % 2) * 2;
    const lobeFactor = 0.82 + 0.2 * Math.cos(angle * lobes + tier * 0.9);
    const radialShell = isRim ? 0.96 + (rng() - 0.5) * 0.06 : 0.62 + Math.sqrt((idxInTier % 17) / 16) * 0.36;
    const r = outerRadius * lobeFactor * radialShell;

    const droop = (1 - localH) * (1 - Math.abs(lobeFactor - 0.82) * 0.4) * -0.24 * (1 - tierFrac * 0.45);
    const y = tierBaseY + localH * tierHeight + droop + (rng() - 0.5) * 0.04;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;

    // Color: deep emerald core -> bright emerald bough tips -> frosted snow tips & crisp fairy lights
    const tipAmt = radialShell * (1 - localH * 0.48);
    const isSnowTip = isRim && rng() > 0.58;
    const isFairyLight = isRim && idxInTier % 14 === 0;

    let rgb = lerpRgb(deepPine, emerald, Math.min(1, tipAmt * 1.15));
    if (tipAmt > 0.72) rgb = lerpRgb(rgb, emeraldBright, (tipAmt - 0.72) * 1.9);
    if (isSnowTip) rgb = lerpRgb(snow, gold, 0.12);
    if (isFairyLight) {
      const fPick = (tier + idxInTier) % 3;
      rgb = fPick === 0 ? goldBright : fPick === 1 ? redBright : hexToRgb('#67E8F9');
    }

    pts.push({
      x,
      y,
      z,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: isFairyLight ? 0.155 : isSnowTip ? 0.12 : 0.105 + rng() * 0.04,
      rotZ: (rng() - 0.5) * 0.35,
      opacity: isFairyLight ? 1.0 : 0.68 + tipAmt * 0.28,
      glyphIndex: isFairyLight ? 7 : i % 2 === 0 ? 0 : 1,
      role: isFairyLight ? 1 : 0,
    });
  }

  // 2) Twin spiraling golden garlands evenly spaced along the exact outer cone envelope
  for (let i = 0; i < garlandBudget; i++) {
    const strand = i % 2;
    const t = Math.floor(i / 2) / Math.max(1, Math.floor(garlandBudget / 2) - 1);
    const turns = 4.6;
    const angle = t * turns * Math.PI * 2 + strand * Math.PI;
    const y = baseY + 0.68 + t * (treeApexY - 0.2 - (baseY + 0.68)) - Math.sin(angle * 3.5) * 0.06;
    const radius = treeEnvelopeR(t * 0.96) * 0.97;
    const rgb = lerpRgb(gold, goldBright, 0.45 + 0.45 * Math.sin(t * 24));

    pts.push({
      x: Math.cos(angle) * radius,
      y,
      z: Math.sin(angle) * radius,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.115 + 0.025 * Math.abs(Math.sin(t * 18)),
      rotZ: Math.sin(angle) * 0.25,
      opacity: 0.94,
      glyphIndex: i % 2 === 0 ? 0 : 1,
      role: 1,
    });
  }

  // 3) Ornate Christmas Baubles strictly budgeted so every bauble stays crisp & full on all device tiers
  const baubleCount = Math.min(34, Math.max(14, Math.floor(ornamentBudget / 12)));
  const perBauble = Math.max(8, Math.floor(ornamentBudget / baubleCount));
  const baublePalette = [redBright, goldBright, warmRed, snow, hexToRgb('#38BDF8'), emeraldBright];
  for (let b = 0; b < baubleCount; b++) {
    const t = 0.06 + (b / baubleCount) * 0.78;
    const goldenAngle = b * GOLDEN_ANGLE;
    const by = baseY + 0.68 + t * (treeApexY - 0.3 - (baseY + 0.68));
    const br = treeEnvelopeR(t * 0.95) * 0.96;
    const bx = Math.cos(goldenAngle) * br;
    const bz = Math.sin(goldenAngle) * br;
    const rgb = baublePalette[b % baublePalette.length];

    for (let k = 0; k < perBauble; k++) {
      const phi = Math.acos(1 - 2 * ((k + 0.5) / perBauble));
      const theta = k * GOLDEN_ANGLE;
      const orbR = 0.165;
      pts.push({
        x: bx + Math.sin(phi) * Math.cos(theta) * orbR,
        y: by + Math.cos(phi) * orbR,
        z: bz + Math.sin(phi) * Math.sin(theta) * orbR,
        r: rgb[0],
        g: rgb[1],
        b: rgb[2],
        scale: 0.095,
        rotZ: theta * 0.2,
        opacity: 0.96,
        glyphIndex: k % 2 === 0 ? 0 : 1,
        role: 1,
      });
    }
  }

  // 4) Crisp 8-point Bethlehem Star seated cleanly atop the pine apex at y = 4.35
  const perRay = Math.max(4, Math.floor(starBudget / 8));
  for (let i = 0; i < starBudget; i++) {
    const ray = i % 8;
    const stepIdx = Math.floor(i / 8);
    const t = (stepIdx + 0.5) / Math.max(1, perRay);
    const a = (ray * Math.PI) / 4;
    const maxLen = ray % 2 === 0 ? 0.98 : 0.54;
    const x = Math.cos(a) * t * maxLen;
    const y = starY + Math.sin(a) * t * maxLen;
    const z = (rng() - 0.5) * 0.08;
    const rgb = t < 0.28 ? snow : goldBright;
    pts.push({
      x,
      y,
      z,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.115 + (1 - t) * 0.065,
      rotZ: a - Math.PI * 0.5,
      opacity: 0.98,
      glyphIndex: t < 0.2 ? 7 : i % 2 === 0 ? 0 : 1,
      role: 2,
    });
  }

  // 5) Trunk base & grounded glowing D/G snow skirt
  for (let i = 0; i < trunkBudget; i++) {
    if (i < trunkBudget * 0.55) {
      const a = rng() * Math.PI * 2;
      const r = 0.22 + rng() * 0.3;
      const y = baseY - 0.35 + rng() * 1.05;
      const rgb = lerpRgb(trunkGold, gold, rng() * 0.35);
      pts.push({
        x: Math.cos(a) * r,
        y,
        z: Math.sin(a) * r,
        r: rgb[0],
        g: rgb[1],
        b: rgb[2],
        scale: 0.14 + rng() * 0.06,
        rotZ: (rng() - 0.5) * 0.2,
        opacity: 0.85,
        glyphIndex: i % 2 === 0 ? 0 : 1,
        role: 0,
      });
    } else {
      // Soft sparkling snow drift ring around base of tree
      const a = rng() * Math.PI * 2;
      const r = 0.8 + Math.pow(rng(), 0.7) * 4.4;
      const rgb = rng() > 0.7 ? gold : lerpRgb(emerald, snow, 0.55);
      pts.push({
        x: Math.cos(a) * r,
        y: baseY - 0.42 + (rng() - 0.5) * 0.12,
        z: Math.sin(a) * r,
        r: rgb[0],
        g: rgb[1],
        b: rgb[2],
        scale: 0.11 + rng() * 0.09,
        rotZ: (rng() - 0.5) * 0.5,
        opacity: 0.32 + (1 - r / 5.4) * 0.35,
        glyphIndex: rng() < 0.5 ? 2 : 3,
        role: 3,
      });
    }
  }

  // 6) Distant DG Christmas Forest silhouettes (4 misty flanking pines creating true depth!)
  const sideTrees = [
    { x: -6.4, z: -4.4, h: 4.8, r: 1.65, yBase: -3.9 },
    { x: 6.5, z: -4.2, h: 5.1, r: 1.75, yBase: -3.9 },
    { x: -9.4, z: -6.8, h: 4.0, r: 1.35, yBase: -4.0 },
    { x: 9.6, z: -6.4, h: 4.3, r: 1.45, yBase: -4.0 },
  ];
  for (let i = 0; i < forestBudget; i++) {
    const st = sideTrees[i % sideTrees.length];
    const frac = rng();
    const angle = rng() * Math.PI * 2;
    const rad = st.r * (1 - frac * 0.88) * (0.65 + rng() * 0.35);
    const rgb = lerpRgb(deepPine, emerald, 0.35 + rng() * 0.45);
    pts.push({
      x: st.x + Math.cos(angle) * rad,
      y: st.yBase + frac * st.h,
      z: st.z + Math.sin(angle) * rad * 0.6,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.12 + rng() * 0.09,
      rotZ: (rng() - 0.5) * 0.45,
      opacity: 0.25 + (1 - frac * 0.25) * 0.24,
      glyphIndex: rng() < 0.5 ? 2 : 3,
      role: 0,
    });
  }

  return sortFormationByRadialAngle(packFormation(pts, targetCount, 22));
}

