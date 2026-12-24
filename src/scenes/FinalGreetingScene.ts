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

/**
 * Scene 06 (23–30s): Final Greeting.
 * Converges all particles into a regal emerald & gold DG Christmas Wreath crown +
 * illuminated "DG" typography centerpiece perched above the crisp greeting window.
 */
export function buildFinalGreetingFormation(targetCount: number): FormationData {
  const rng = createSeededRandom(6060);
  const pts: DGParticlePoint[] = [];

  const emerald = hexToRgb('#168F4D');
  const emeraldBright = hexToRgb('#34D678');
  const deepPine = hexToRgb('#0C4D2B');
  const gold = hexToRgb('#E2B538');
  const goldBright = hexToRgb('#FFE68C');
  const red = hexToRgb('#FF384C');
  const snow = hexToRgb(DG_COLORS.snow);

  const crestY = 2.08;
  const monogramBudget = Math.floor(targetCount * 0.24);
  const wreathBudget = Math.floor(targetCount * 0.44);
  const haloBudget = Math.floor(targetCount * 0.16);
  const curtainBudget = targetCount - monogramBudget - wreathBudget - haloBudget;

  // 1) Crisp golden "DG" centerpiece monogram matching sampleTextToParticles 2:1 aspect ratio inside the wreath
  const dgRaw = sampleTextToParticles('DG', {
    worldWidth: 2.8,
    worldHeight: 1.4,
    font: '700 165px "Cinzel", Georgia, serif',
    colorHex: '#FFE68C',
    step: 2,
    depthThickness: 0.14,
    defaultScale: 0.085,
    seed: 601,
  });
  const dgSampled = normalizePointsToCount(dgRaw, monogramBudget, 602);
  for (let i = 0; i < monogramBudget; i++) {
    const src = dgSampled[i];
    pts.push({
      ...src,
      x: src.x,
      y: crestY + src.y,
      z: 0.15 + src.z * 0.55,
      scale: 0.072 + (i % 3) * 0.008,
      opacity: 0.9,
      role: rng() > 0.8 ? 2 : 1,
    });
  }

  // 2) Structured evergreen laurel wreath with crisp circular contour, 12 crimson holly berry trios & symmetric top bow
  const berryBudget = Math.floor(wreathBudget * 0.09);
  const bowBudget = Math.floor(wreathBudget * 0.12);
  const leafBudget = wreathBudget - berryBudget - bowBudget;
  for (let i = 0; i < berryBudget; i++) {
    const cluster = Math.floor(i / 3) % 12;
    const pip = i % 3;
    const a = (cluster / 12) * Math.PI * 2 + Math.PI / 12;
    const berryR = 2.02 + (pip === 0 ? 0.1 : -0.07);
    const tangent = a + Math.PI * 0.5;
    const side = pip === 0 ? 0 : pip === 1 ? 0.09 : -0.09;
    pts.push({
      x: Math.cos(a) * berryR + Math.cos(tangent) * side,
      y: crestY + Math.sin(a) * berryR + Math.sin(tangent) * side,
      z: 0.22,
      r: red[0],
      g: red[1],
      b: red[2],
      scale: 0.11,
      rotZ: 0,
      opacity: 1,
      glyphIndex: i % 2 === 0 ? 0 : 1,
      role: 1,
    });
  }
  // Symmetric top crown golden ribbon bow (70% loops + 30% hanging tails)
  const bowLoopCount = Math.floor(bowBudget * 0.7);
  for (let i = 0; i < bowBudget; i++) {
    if (i < bowLoopCount) {
      const t = (i / Math.max(1, bowLoopCount)) * Math.PI * 2;
      const lobe = Math.abs(Math.cos(t));
      pts.push({
        x: Math.cos(t) * (0.18 + lobe * 0.78),
        y: crestY + 2.08 + Math.sin(t) * (0.16 + lobe * 0.26),
        z: 0.28,
        r: goldBright[0],
        g: goldBright[1],
        b: goldBright[2],
        scale: 0.1,
        rotZ: t * 0.2,
        opacity: 0.98,
        glyphIndex: i % 2 === 0 ? 0 : 1,
        role: 1,
      });
    } else {
      const idx = i - bowLoopCount;
      const side = idx % 2 === 0 ? -1 : 1;
      const u = Math.floor(idx / 2) / Math.max(1, Math.floor((bowBudget - bowLoopCount) / 2));
      pts.push({
        x: side * (0.14 + u * 0.34),
        y: crestY + 2.0 - u * 0.65,
        z: 0.25,
        r: goldBright[0],
        g: goldBright[1],
        b: goldBright[2],
        scale: 0.095,
        rotZ: side * -0.45,
        opacity: 0.96,
        glyphIndex: idx % 2 === 0 ? 0 : 1,
        role: 1,
      });
    }
  }
  // Stratified inner/outer laurel leaf ring + uniform layered fill (zero bald gaps!)
  for (let i = 0; i < leafBudget; i++) {
    const u = i / Math.max(1, leafBudget);
    const a = u * Math.PI * 2;
    const band = i % 4; // 0: crisp inner edge, 1: crisp outer edge, 2-3: layered middle body
    const leafWave = Math.sin(a * 14) * 0.12;
    const r =
      band === 0
        ? 1.72 + leafWave * 0.45
        : band === 1
          ? 2.24 + leafWave
          : 1.84 + ((i * 7) % 11) * 0.032 + leafWave * 0.7;
    const isGoldEdge = band === 1 && i % 8 === 1;
    const rgb = isGoldEdge
      ? lerpRgb(gold, goldBright, 0.55)
      : lerpRgb(deepPine, emeraldBright, band === 0 ? 0.5 : band === 1 ? 0.85 : 0.42 + (i % 5) * 0.09);
    pts.push({
      x: Math.cos(a) * r,
      y: crestY + Math.sin(a) * r,
      z: (band === 2 ? -0.08 : 0.08) + (rng() - 0.5) * 0.12,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: isGoldEdge ? 0.115 : band <= 1 ? 0.105 : 0.095,
      rotZ: a + Math.PI * 0.5,
      opacity: band <= 1 ? 0.94 : 0.78,
      glyphIndex: isGoldEdge ? 7 : i % 2 === 0 ? 0 : 1,
      role: isGoldEdge ? 1 : 0,
    });
  }

  // 3) Uniform outer filigree frame ring & crisp horizontal hairline divider beneath greeting
  const ringCount = Math.floor(haloBudget * 0.72);
  for (let i = 0; i < haloBudget; i++) {
    if (i < ringCount) {
      const a = (i / Math.max(1, ringCount)) * Math.PI * 2;
      const r = 2.66 + Math.sin(a * 16) * 0.06;
      const rgb = i % 2 === 0 ? gold : snow;
      pts.push({
        x: Math.cos(a) * r,
        y: crestY + Math.sin(a) * r,
        z: -0.22,
        r: rgb[0],
        g: rgb[1],
        b: rgb[2],
        scale: 0.082,
        rotZ: a,
        opacity: 0.72,
        glyphIndex: i % 2 === 0 ? 4 : 5,
        role: 2,
      });
    } else {
      // Evenly spaced hairline glowing D/G rule beneath the final greeting block
      const lineCount = Math.max(1, haloBudget - ringCount);
      const t = (i - ringCount) / Math.max(1, lineCount - 1);
      const x = (t - 0.5) * 8.4;
      const env = Math.sin(t * Math.PI);
      const rgb = lerpRgb(gold, goldBright, env);
      pts.push({
        x,
        y: -3.28,
        z: -0.2,
        r: rgb[0],
        g: rgb[1],
        b: rgb[2],
        scale: 0.078 + env * 0.032,
        rotZ: 0,
        opacity: 0.2 + env * 0.65,
        glyphIndex: i % 2 === 0 ? 0 : 1,
        role: 2,
      });
    }
  }

  // 4) Soft wide cinematic stardust veil framing the dark center so greeting text is razor-legible
  for (let i = 0; i < curtainBudget; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (4.35 + rng() * 6.8);
    const y = (rng() - 0.5) * 9.5;
    const z = -2.2 - rng() * 5.2;
    const rgb = rng() > 0.58 ? gold : rng() > 0.25 ? emerald : snow;
    pts.push({
      x,
      y,
      z,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.11 + rng() * 0.14,
      rotZ: (rng() - 0.5) * Math.PI,
      opacity: 0.22 + rng() * 0.38,
      glyphIndex: rng() < 0.3 ? 7 : rng() < 0.65 ? 2 : 3,
      role: 3,
    });
  }

  return sortFormationByRadialAngle(packFormation(pts, targetCount, 66));
}

