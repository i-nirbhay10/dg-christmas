import { DG_COLORS } from '@/config/experience';
import {
  DGParticlePoint,
  FormationData,
  createSeededRandom,
  hexToRgb,
  lerpRgb,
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

  const emerald = hexToRgb('#2A6F97');
  const emeraldBright = hexToRgb(DG_COLORS.iceBlue);
  const deepPine = hexToRgb('#163E5E');
  const gold = hexToRgb(DG_COLORS.glacierCyan);
  const goldBright = hexToRgb(DG_COLORS.snow);
  const red = hexToRgb(DG_COLORS.redBright);
  const snow = hexToRgb(DG_COLORS.snow);

  const crestY = 2.08;
  const monogramBudget = Math.floor(targetCount * 0.24);
  const wreathBudget = Math.floor(targetCount * 0.44);
  const haloBudget = Math.floor(targetCount * 0.16);
  const curtainBudget = targetCount - monogramBudget - wreathBudget - haloBudget;

  // 1) Crisp golden "DG" centerpiece monogram formed strictly from tiny D & G letters!
  const dgRaw = sampleTextToParticles('DG', {
    worldWidth: 4.1,
    worldHeight: 2.35,
    font: '700 165px "Cinzel", Georgia, serif',
    colorHex: DG_COLORS.goldBright,
    step: 2,
    depthThickness: 0.25,
    defaultScale: 0.145,
    seed: 601,
  });
  for (let i = 0; i < monogramBudget; i++) {
    const src = dgRaw.length > 0 ? dgRaw[i % dgRaw.length] : null;
    if (src) {
      pts.push({
        ...src,
        x: src.x + (rng() - 0.5) * 0.04,
        y: crestY + src.y + (rng() - 0.5) * 0.04,
        z: 0.15 + src.z,
        scale: 0.135 + rng() * 0.055,
        opacity: 0.96,
        role: rng() > 0.72 ? 2 : 1,
      });
    } else {
      const a = (i / monogramBudget) * Math.PI * 2;
      pts.push({
        x: Math.cos(a) * 1.15,
        y: crestY + Math.sin(a) * 1.15,
        z: 0.2,
        r: goldBright[0],
        g: goldBright[1],
        b: goldBright[2],
        scale: 0.14,
        rotZ: 0,
        opacity: 0.95,
        glyphIndex: i % 2 === 0 ? 0 : 1,
        role: 1,
      });
    }
  }

  // 2) Lush evergreen laurel wreath encircling the DG monogram with crimson holly berries & golden bow
  for (let i = 0; i < wreathBudget; i++) {
    const pick = rng();
    if (pick < 0.09) {
      // Classic crimson berry clusters around wreath
      const cluster = i % 12;
      const a = (cluster / 12) * Math.PI * 2;
      const berryR = 2.02 + (rng() - 0.5) * 0.22;
      const bx = Math.cos(a) * berryR + (rng() - 0.5) * 0.14;
      const by = crestY + Math.sin(a) * berryR + (rng() - 0.5) * 0.14;
      pts.push({
        x: bx,
        y: by,
        z: 0.18 + (rng() - 0.5) * 0.2,
        r: red[0],
        g: red[1],
        b: red[2],
        scale: 0.16,
        rotZ: 0,
        opacity: 1,
        glyphIndex: i % 2 === 0 ? 0 : 1,
        role: 1,
      });
    } else if (pick < 0.18) {
      // Delicate top crown golden bow & ribbons
      const t = rng() * Math.PI * 2;
      const lobe = Math.abs(Math.cos(t));
      pts.push({
        x: Math.cos(t) * (0.28 + lobe * 0.9),
        y: crestY + 2.06 + Math.sin(t) * (0.22 + lobe * 0.28),
        z: 0.28 + (rng() - 0.5) * 0.15,
        r: goldBright[0],
        g: goldBright[1],
        b: goldBright[2],
        scale: 0.145,
        rotZ: t * 0.2,
        opacity: 0.98,
        glyphIndex: i % 2 === 0 ? 0 : 1,
        role: 1,
      });
    } else {
      const a = rng() * Math.PI * 2;
      const leafOffset = Math.sin(a * 14) * 0.16;
      const r = 1.98 + leafOffset + (rng() - 0.5) * 0.42;
      const isGoldEdge = rng() > 0.72;
      const rgb = isGoldEdge ? lerpRgb(gold, goldBright, rng() * 0.65) : lerpRgb(deepPine, emeraldBright, 0.35 + rng() * 0.6);
      pts.push({
        x: Math.cos(a) * r,
        y: crestY + Math.sin(a) * r,
        z: (rng() - 0.5) * 0.52,
        r: rgb[0],
        g: rgb[1],
        b: rgb[2],
        scale: 0.13 + rng() * 0.08,
        rotZ: a + Math.PI * 0.5 + (rng() - 0.5) * 0.4,
        opacity: 0.72 + rng() * 0.25,
        glyphIndex: isGoldEdge ? 7 : rng() < 0.5 ? 0 : 1,
        role: isGoldEdge ? 1 : 0,
      });
    }
  }

  // 3) Outer regal celestial filigree frame & bottom horizontal divider underline below greeting
  for (let i = 0; i < haloBudget; i++) {
    if (i < haloBudget * 0.72) {
      const a = (i / (haloBudget * 0.72)) * Math.PI * 2;
      const r = 2.75 + Math.sin(a * 16) * 0.08 + (rng() - 0.5) * 0.1;
      const rgb = rng() > 0.5 ? gold : snow;
      pts.push({
        x: Math.cos(a) * r,
        y: crestY + Math.sin(a) * r,
        z: -0.25 + (rng() - 0.5) * 0.2,
        r: rgb[0],
        g: rgb[1],
        b: rgb[2],
        scale: 0.1 + rng() * 0.06,
        rotZ: a,
        opacity: 0.45 + rng() * 0.35,
        glyphIndex: i % 2 === 0 ? 4 : 5,
        role: 2,
      });
    } else {
      // Hairline glowing D/G rule beneath the final greeting block
      const t = rng();
      const x = (t - 0.5) * 8.6;
      const env = Math.sin(t * Math.PI);
      const rgb = lerpRgb(gold, goldBright, env);
      pts.push({
        x,
        y: -3.28 + (rng() - 0.5) * 0.07,
        z: -0.2,
        r: rgb[0],
        g: rgb[1],
        b: rgb[2],
        scale: 0.095 + env * 0.055,
        rotZ: 0,
        opacity: env * 0.78,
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

