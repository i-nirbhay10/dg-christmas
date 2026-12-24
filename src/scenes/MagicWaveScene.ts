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

export interface MagicWaveFormations {
  bell: FormationData;
  snowflake: FormationData;
  candyCane: FormationData;
  ornament: FormationData;
}

/**
 * Adds clean glowing circular halo orbit rings around each centerpiece object in Scene 05.
 */
function addOrbitRings(
  pts: DGParticlePoint[],
  count: number,
  radius: number,
  centerY: number,
  rng: () => number
) {
  const gold = hexToRgb(DG_COLORS.glacierCyan);
  const emerald = hexToRgb(DG_COLORS.borealisTeal);
  for (let i = 0; i < count; i++) {
    const ring = i % 2;
    const a = (i / count) * Math.PI * 2 * (ring === 0 ? 1 : 2);
    const r = radius + ring * 0.95 + (rng() - 0.5) * 0.14;
    const tilt = ring === 0 ? 0.35 : -0.45;
    const x = Math.cos(a) * r;
    const y = centerY + Math.sin(a) * r * tilt;
    const z = Math.sin(a) * r * 0.65;
    const rgb = ring === 0 ? gold : emerald;
    pts.push({
      x,
      y,
      z,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.12 + rng() * 0.08,
      rotZ: a * 0.4,
      opacity: 0.62 + rng() * 0.28,
      glyphIndex: i % 2 === 0 ? 2 : 3,
      role: 3,
    });
  }
}

/**
 * Scene 05 (18–23s): DG Christmas Magic Waves.
 * Four iconic morphing centerpieces floating above the custom GLSL D/G wave ocean:
 * Bell -> 6-fold Snowflake -> Candy Cane -> Royal Ornament Star.
 */
export function buildMagicWaveFormations(targetCount: number): MagicWaveFormations {
  const gold = hexToRgb(DG_COLORS.iceBlue);
  const goldBright = hexToRgb(DG_COLORS.snow);
  const emerald = hexToRgb(DG_COLORS.borealisTeal);
  const snow = hexToRgb(DG_COLORS.snow);
  const red = hexToRgb(DG_COLORS.redBright);
  const deepRed = hexToRgb(DG_COLORS.warmRed);

  const heroBudget = Math.floor(targetCount * 0.84);
  const ringBudget = targetCount - heroBudget;
  const centerY = 1.25;

  // === 1) Ornate Christmas Bell ===
  const bellRng = createSeededRandom(501);
  const bellPts: DGParticlePoint[] = [];
  for (let i = 0; i < heroBudget; i++) {
    const rChoice = bellRng();
    if (rChoice < 0.09) {
      // Crown handle loop
      const a = bellRng() * Math.PI * 2;
      bellPts.push({
        x: Math.cos(a) * 0.46,
        y: centerY + 2.42 + Math.sin(a) * 0.42,
        z: (bellRng() - 0.5) * 0.25,
        r: goldBright[0],
        g: goldBright[1],
        b: goldBright[2],
        scale: 0.15,
        rotZ: a,
        opacity: 0.96,
        glyphIndex: i % 2 === 0 ? 0 : 1,
        role: 1,
      });
    } else if (rChoice < 0.18) {
      // Hanging clapper ball
      const phi = Math.acos(1 - 2 * bellRng());
      const th = bellRng() * Math.PI * 2;
      const rad = 0.42;
      bellPts.push({
        x: Math.sin(phi) * Math.cos(th) * rad,
        y: centerY - 2.02 + Math.cos(phi) * rad,
        z: Math.sin(phi) * Math.sin(th) * rad,
        r: snow[0],
        g: snow[1],
        b: snow[2],
        scale: 0.145,
        rotZ: th * 0.3,
        opacity: 1,
        glyphIndex: i % 2 === 0 ? 0 : 1,
        role: 2,
      });
    } else if (rChoice < 0.26) {
      // Crimson ribbon bow on top of bell
      const t = bellRng() * Math.PI * 2;
      const lobe = Math.abs(Math.cos(t));
      const x = Math.cos(t) * (0.35 + lobe * 1.15);
      const y = centerY + 1.92 + Math.sin(t) * (0.28 + lobe * 0.35);
      bellPts.push({
        x,
        y,
        z: 0.45 + (bellRng() - 0.5) * 0.2,
        r: red[0],
        g: red[1],
        b: red[2],
        scale: 0.15,
        rotZ: t * 0.2,
        opacity: 0.96,
        glyphIndex: i % 2 === 0 ? 0 : 1,
        role: 1,
      });
    } else {
      // Flared sculpted bell body (3D shell!)
      const h = bellRng(); // 0 = rim, 1 = crown
      const flare = 2.15 * Math.pow(1 - h, 1.35) + 0.65 * Math.sin(Math.pow(1 - h, 0.7) * Math.PI) + 0.45;
      const radius = Math.min(2.35, flare * (0.94 + bellRng() * 0.08));
      const a = bellRng() * Math.PI * 2;
      const y = centerY - 1.75 + h * 3.65;
      const isBand = Math.abs(h - 0.12) < 0.06 || Math.abs(h - 0.55) < 0.04;
      const rgb = isBand ? snow : lerpRgb(gold, goldBright, 0.25 + bellRng() * 0.65);
      bellPts.push({
        x: Math.cos(a) * radius,
        y,
        z: Math.sin(a) * radius,
        r: rgb[0],
        g: rgb[1],
        b: rgb[2],
        scale: isBand ? 0.16 : 0.145 + bellRng() * 0.06,
        rotZ: (bellRng() - 0.5) * 0.3,
        opacity: isBand ? 1 : 0.86,
        glyphIndex: isBand ? 7 : bellRng() < 0.5 ? 0 : 1,
        role: isBand ? 1 : 0,
      });
    }
  }
  addOrbitRings(bellPts, ringBudget, 3.65, centerY, bellRng);

  // === 2) 6-Fold Crystalline Snowflake strictly built from D/G branches ===
  const snowRng = createSeededRandom(502);
  const snowPts: DGParticlePoint[] = [];
  for (let i = 0; i < heroBudget; i++) {
    const arm = i % 6;
    const armAngle = (arm * Math.PI) / 3;
    const rSel = snowRng();
    let lx = 0;
    let ly = 0;

    if (rSel < 0.48) {
      // Main crystal spine
      lx = snowRng() * 3.35;
      ly = (snowRng() - 0.5) * 0.22;
    } else if (rSel < 0.78) {
      // Diagonal chevron sub-branches (3 tiers!)
      const tier = Math.floor(snowRng() * 3);
      const base = 1.05 + tier * 0.78;
      const len = (1.15 - tier * 0.22) * snowRng();
      const side = snowRng() > 0.5 ? 1 : -1;
      lx = base + len * 0.62;
      ly = side * len * 0.78;
    } else {
      // Hexagonal inner rosette collar
      const hexT = snowRng();
      lx = 0.82 + (snowRng() - 0.5) * 0.08;
      ly = (hexT - 0.5) * 0.94;
    }

    const cs = Math.cos(armAngle);
    const sn = Math.sin(armAngle);
    const x = lx * cs - ly * sn;
    const y = centerY + lx * sn + ly * cs;
    const z = (snowRng() - 0.5) * 0.32;
    const tip = Math.min(1, Math.hypot(lx, ly) / 3.35);
    const rgb = tip > 0.75 ? goldBright : lerpRgb(snow, emerald, tip * 0.32);

    snowPts.push({
      x,
      y,
      z,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.145 + (1 - tip * 0.3) * 0.07,
      rotZ: armAngle,
      opacity: 0.92,
      glyphIndex: tip < 0.22 ? 7 : i % 2 === 0 ? 0 : 1,
      role: tip > 0.82 ? 2 : 0,
    });
  }
  addOrbitRings(snowPts, ringBudget, 4.15, centerY, snowRng);

  // === 3) Iconic Striped Candy Cane (rotated gracefully!) ===
  const caneRng = createSeededRandom(503);
  const canePts: DGParticlePoint[] = [];
  const caneTilt = -0.34;
  const ct = Math.cos(caneTilt);
  const st = Math.sin(caneTilt);
  for (let i = 0; i < heroBudget; i++) {
    const t = caneRng(); // 0..0.68 = straight stem, 0.68..1 = hooked arch
    let cx = 0;
    let cy = 0;
    let tx = 0;
    let ty = 1;
    if (t < 0.68) {
      const u = t / 0.68;
      cx = -0.68;
      cy = -2.45 + u * 3.85;
      tx = 0;
      ty = 1;
    } else {
      const u = (t - 0.68) / 0.32;
      const ang = Math.PI - u * Math.PI * 1.12;
      const arcR = 1.05;
      cx = 0.37 + Math.cos(ang) * arcR;
      cy = 1.4 + Math.sin(ang) * arcR;
      tx = Math.sin(ang);
      ty = -Math.cos(ang);
    }

    const tubeAngle = caneRng() * Math.PI * 2;
    const tubeR = 0.44 * (0.85 + caneRng() * 0.18);
    // Normal vector perpendicular to curve tangent
    const nx = -ty;
    const ny = tx;
    const lx = cx + nx * Math.cos(tubeAngle) * tubeR;
    const ly = cy + ny * Math.cos(tubeAngle) * tubeR;
    const lz = Math.sin(tubeAngle) * tubeR;

    // Diagonal classic spiral candy stripes!
    const stripeWave = Math.sin(t * 28.0 + tubeAngle * 2.0);
    const isRed = stripeWave > 0.08;
    const rgb = isRed ? lerpRgb(deepRed, red, 0.45 + caneRng() * 0.4) : lerpRgb(snow, goldBright, caneRng() * 0.2);

    const wx = lx * ct - ly * st;
    const wy = centerY + lx * st + ly * ct;

    canePts.push({
      x: wx,
      y: wy,
      z: lz,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.15 + caneRng() * 0.05,
      rotZ: caneTilt + 0.25,
      opacity: 0.96,
      glyphIndex: isRed ? 0 : 1,
      role: Math.abs(stripeWave) > 0.85 ? 1 : 0,
    });
  }
  addOrbitRings(canePts, ringBudget, 3.7, centerY, caneRng);

  // === 4) Royal Filigree Christmas Ornament Bauble ===
  const orbRng = createSeededRandom(504);
  const orbPts: DGParticlePoint[] = [];
  for (let i = 0; i < heroBudget; i++) {
    const pick = orbRng();
    if (pick < 0.08) {
      // Gold scalloped hanger cap + loop
      const a = orbRng() * Math.PI * 2;
      if (pick < 0.04) {
        orbPts.push({
          x: Math.cos(a) * 0.34,
          y: centerY + 2.48 + Math.sin(a) * 0.34,
          z: (orbRng() - 0.5) * 0.16,
          r: goldBright[0],
          g: goldBright[1],
          b: goldBright[2],
          scale: 0.145,
          rotZ: a,
          opacity: 0.98,
          glyphIndex: i % 2 === 0 ? 0 : 1,
          role: 2,
        });
      } else {
        orbPts.push({
          x: Math.cos(a) * 0.54,
          y: centerY + 1.98 + orbRng() * 0.32,
          z: Math.sin(a) * 0.54,
          r: goldBright[0],
          g: goldBright[1],
          b: goldBright[2],
          scale: 0.14,
          rotZ: 0,
          opacity: 0.98,
          glyphIndex: 0,
          role: 1,
        });
      }
    } else {
      const phi = Math.acos(1 - 2 * orbRng());
      const theta = orbRng() * Math.PI * 2;
      const rad = 1.98;
      const x = Math.sin(phi) * Math.cos(theta) * rad;
      const y = centerY + Math.cos(phi) * rad;
      const z = Math.sin(phi) * Math.sin(theta) * rad;

      const latBand = Math.abs(Math.cos(phi * 5.0));
      const rib = Math.abs(Math.sin(theta * 6.0));
      const isFiligree = latBand > 0.86 || rib > 0.92;
      const rgb = isFiligree
        ? goldBright
        : Math.cos(phi) > 0.28 || Math.cos(phi) < -0.28
          ? lerpRgb(deepRed, red, orbRng() * 0.6)
          : lerpRgb(emerald, gold, 0.22);

      orbPts.push({
        x,
        y,
        z,
        r: rgb[0],
        g: rgb[1],
        b: rgb[2],
        scale: isFiligree ? 0.165 : 0.14,
        rotZ: theta * 0.25,
        opacity: isFiligree ? 1 : 0.88,
        glyphIndex: isFiligree ? 7 : i % 2 === 0 ? 0 : 1,
        role: isFiligree ? 1 : 0,
      });
    }
  }
  addOrbitRings(orbPts, ringBudget, 3.85, centerY, orbRng);

  return {
    bell: sortFormationByRadialAngle(packFormation(bellPts, targetCount, 51)),
    snowflake: sortFormationByRadialAngle(packFormation(snowPts, targetCount, 52)),
    candyCane: sortFormationByRadialAngle(packFormation(canePts, targetCount, 53)),
    ornament: sortFormationByRadialAngle(packFormation(orbPts, targetCount, 54)),
  };
}

