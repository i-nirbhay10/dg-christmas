import * as THREE from 'three';
import { DG_COLORS } from '@/config/experience';
import { evaluateReindeerGallop } from '@/engine/ParticlePhysics';
import { ATLAS_GRID_COLS, ATLAS_GRID_ROWS } from '@/engine/TypographyGenerator';
import { createSeededRandom, hexToRgb, lerpRgb } from '@/utils/particleSampler';
import particleVert from '@/shaders/particle.vert';
import particleFrag from '@/shaders/particle.frag';

type BoneId =
  | 'torso'
  | 'neck'
  | 'head'
  | 'antler'
  | 'tail'
  | 'fl_u'
  | 'fl_l'
  | 'fr_u'
  | 'fr_l'
  | 'bl_u'
  | 'bl_l'
  | 'br_u'
  | 'br_l'
  | 'trail';

const BONE_CODE = {
  torso: 0,
  neck: 1,
  head: 2,
  antler: 3,
  tail: 4,
  fl_u: 5,
  fl_l: 6,
  fr_u: 7,
  fr_l: 8,
  bl_u: 9,
  bl_l: 10,
  br_u: 11,
  br_l: 12,
  trail: 13,
} as const;

type BoneCode = (typeof BONE_CODE)[BoneId];

interface RiggedParticle {
  bone: BoneId;
  boneCode: BoneCode;
  lx: number;
  ly: number;
  lz: number;
  r: number;
  g: number;
  b: number;
  scale: number;
  rotZ: number;
  opacity: number;
  glyph: number;
  role: number;
  seed: number;
}

/** Precomputed per-pose trig table (12 cos/sin pairs per frame instead of ~12,000!). */
export interface RigTrigTable {
  bodyC: number; bodyS: number; bodyBounce: number;
  neckC: number; neckS: number;
  headC: number; headS: number;
  tailC: number; tailS: number;
  fluC: number; fluS: number; fllC: number; fllS: number;
  fruC: number; fruS: number; frlC: number; frlS: number;
  bluC: number; bluS: number; bllC: number; bllS: number;
  bruC: number; bruS: number; brlC: number; brlS: number;
}

export function createRigTrigTable(): RigTrigTable {
  return {
    bodyC: 1, bodyS: 0, bodyBounce: 0,
    neckC: 1, neckS: 0,
    headC: 1, headS: 0,
    tailC: 1, tailS: 0,
    fluC: 1, fluS: 0, fllC: 1, fllS: 0,
    fruC: 1, fruS: 0, frlC: 1, frlS: 0,
    bluC: 1, bluS: 0, bllC: 1, bllS: 0,
    bruC: 1, bruS: 0, brlC: 1, brlS: 0,
  };
}

export function precomputeRigTrig(
  pose: ReturnType<typeof evaluateReindeerGallop>,
  out: RigTrigTable
): void {
  out.bodyC = Math.cos(pose.bodyPitch); out.bodyS = Math.sin(pose.bodyPitch); out.bodyBounce = pose.bodyBounce;
  out.neckC = Math.cos(pose.neckPitch); out.neckS = Math.sin(pose.neckPitch);
  out.headC = Math.cos(pose.headNod); out.headS = Math.sin(pose.headNod);
  out.tailC = Math.cos(pose.tailWag); out.tailS = Math.sin(pose.tailWag);
  out.fluC = Math.cos(pose.legs.frontLeftUpper); out.fluS = Math.sin(pose.legs.frontLeftUpper);
  out.fllC = Math.cos(pose.legs.frontLeftLower); out.fllS = Math.sin(pose.legs.frontLeftLower);
  out.fruC = Math.cos(pose.legs.frontRightUpper); out.fruS = Math.sin(pose.legs.frontRightUpper);
  out.frlC = Math.cos(pose.legs.frontRightLower); out.frlS = Math.sin(pose.legs.frontRightLower);
  out.bluC = Math.cos(pose.legs.backLeftUpper); out.bluS = Math.sin(pose.legs.backLeftUpper);
  out.bllC = Math.cos(pose.legs.backLeftLower); out.bllS = Math.sin(pose.legs.backLeftLower);
  out.bruC = Math.cos(pose.legs.backRightUpper); out.bruS = Math.sin(pose.legs.backRightUpper);
  out.brlC = Math.cos(pose.legs.backRightLower); out.brlS = Math.sin(pose.legs.backRightLower);
}

const BONE_PIVOTS = {
  hipCenter: { x: 0, y: 0.1 },
  neckBase: { x: 1.45, y: 0.42 },
  headBase: { x: 2.08, y: 1.56 },
  tailBase: { x: -1.62, y: 0.46 },
  flShoulder: { x: 1.08, y: -0.22 },
  flKnee: { x: 1.18, y: -1.32 },
  frShoulder: { x: 1.24, y: -0.26 },
  frKnee: { x: 1.34, y: -1.34 },
  blHip: { x: -1.16, y: -0.18 },
  blHock: { x: -1.34, y: -1.32 },
  brHip: { x: -0.98, y: -0.22 },
  brHock: { x: -1.14, y: -1.36 },
};

function sampleEllipse(
  out: RiggedParticle[],
  count: number,
  bone: BoneId,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number,
  colorA: [number, number, number],
  colorB: [number, number, number],
  rng: () => number,
  scaleBase = 0.135,
  depth = 0.55
) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const outlineCount = Math.max(8, Math.floor(count * 0.46));
  const fillCount = Math.max(0, count - outlineCount);
  const GOLDEN_ANGLE = 2.3999632;

  for (let i = 0; i < count; i++) {
    const isOutline = i < outlineCount;
    let a: number;
    let rad: number;
    if (isOutline) {
      // Uniform perimeter spacing gives a razor-sharp continuous contour with zero gaps
      a = (i / outlineCount) * Math.PI * 2;
      rad = 0.98;
    } else {
      const k = i - outlineCount;
      // Fibonacci phyllotaxis fills interior evenly with zero clumping or bald spots
      a = k * GOLDEN_ANGLE;
      rad = Math.sqrt((k + 0.5) / Math.max(1, fillCount)) * 0.91;
    }
    const ux = Math.cos(a) * rx * rad;
    const uy = Math.sin(a) * ry * rad;
    const lx = cx + ux * c - uy * s;
    const ly = cy + ux * s + uy * c;
    const lz = (rng() - 0.5) * depth * (isOutline ? 0.35 : 0.85);
    const rgb = lerpRgb(colorA, colorB, isOutline ? 0.78 : 0.25 + rad * 0.42);

    out.push({
      bone,
      boneCode: BONE_CODE[bone],
      lx,
      ly,
      lz,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: scaleBase * (isOutline ? 0.92 : 0.78),
      rotZ: (rng() - 0.5) * 0.2,
      opacity: isOutline ? 0.98 : 0.74,
      glyph: i % 2 === 0 ? 0 : 1,
      role: isOutline ? 1 : 0,
      seed: rng(),
    });
  }
}

function sampleBoneSegment(
  out: RiggedParticle[],
  count: number,
  bone: BoneId,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w0: number,
  w1: number,
  zOffset: number,
  colorA: [number, number, number],
  colorB: [number, number, number],
  rng: () => number,
  scaleBase = 0.125
) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.max(0.001, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const segAngle = Math.atan2(dy, dx) * 0.15;

  // Place uniform twin outer edges first, then fill center evenly (zero broken legs or dotted antlers!)
  const edgeCount = Math.floor(count * 0.66);
  const perEdge = Math.max(2, Math.floor(edgeCount / 2));
  const fillCount = Math.max(0, count - perEdge * 2);

  for (let i = 0; i < count; i++) {
    let t: number;
    let side: number;
    let edgeFactor: boolean;
    if (i < perEdge * 2) {
      side = i % 2 === 0 ? 1 : -1;
      t = Math.floor(i / 2) / Math.max(1, perEdge - 1);
      edgeFactor = true;
    } else {
      const k = i - perEdge * 2;
      t = (k + 0.5) / Math.max(1, fillCount);
      side = (((k * 5) % 7) / 6 - 0.5) * 1.15;
      edgeFactor = false;
    }
    const w = w0 + (w1 - w0) * t;
    const lx = x0 + dx * t + nx * w * side;
    const ly = y0 + dy * t + ny * w * side;
    const lz = zOffset + (rng() - 0.5) * 0.12;
    const rgb = lerpRgb(colorA, colorB, edgeFactor ? 0.78 : t * 0.6);

    out.push({
      bone,
      boneCode: BONE_CODE[bone],
      lx,
      ly,
      lz,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: scaleBase * (edgeFactor ? 0.88 : 0.76),
      rotZ: segAngle,
      opacity: edgeFactor ? 0.96 : 0.76,
      glyph: i % 2 === 0 ? 0 : 1,
      role: t > 0.88 ? 1 : 0,
      seed: rng(),
    });
  }
}

export function buildReindeerRigParticles(seed = 3030, includeTrail = true): RiggedParticle[] {
  const rng = createSeededRandom(seed);
  const out: RiggedParticle[] = [];

  const gold = hexToRgb('#D9A043');
  const goldBright = hexToRgb('#FFE08A');
  const bronzeGold = hexToRgb('#9B5C26');
  const snow = hexToRgb(DG_COLORS.snow);
  const warmRed = hexToRgb('#FF2E43'); // glowing Rudolph ruby nose & crimson harness!
  const emerald = hexToRgb('#34D678');

  // 1) Barrel torso + strong chest + rounded haunches
  sampleEllipse(out, 520, 'torso', 0.08, 0.12, 1.56, 0.66, 0.06, bronzeGold, goldBright, rng, 0.18, 0.62);
  sampleEllipse(out, 210, 'torso', 1.02, 0.16, 0.72, 0.68, 0.18, gold, goldBright, rng, 0.175, 0.56);
  sampleEllipse(out, 200, 'torso', -1.04, 0.18, 0.72, 0.64, -0.1, bronzeGold, gold, rng, 0.17, 0.56);

  // Festive crimson & gold collar harness draped across chest
  for (let i = 0; i < 65; i++) {
    const t = i / 64;
    const lx = 1.48 - t * 0.52;
    const ly = 0.66 - t * 1.02 + Math.sin(t * Math.PI) * 0.14;
    const rgb = i % 3 === 0 ? goldBright : warmRed;
    out.push({
      bone: 'torso',
      boneCode: BONE_CODE.torso,
      lx,
      ly,
      lz: (rng() - 0.5) * 0.45,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: 0.165,
      rotZ: 0,
      opacity: 1,
      glyph: i % 2 === 0 ? 0 : 1,
      role: 1,
      seed: rng(),
    });
  }

  // 2) Proud arched neck + snow-white chest ruff
  sampleBoneSegment(out, 230, 'neck', 1.32, 0.28, 2.12, 1.56, 0.5, 0.28, 0, bronzeGold, goldBright, rng, 0.17);
  sampleEllipse(out, 80, 'neck', 1.72, 0.68, 0.24, 0.44, -0.35, snow, goldBright, rng, 0.15, 0.36);

  // 3) Sculpted head, muzzle, ears, glowing warm-red nose!
  sampleEllipse(out, 170, 'head', 2.38, 1.52, 0.52, 0.28, -0.16, gold, goldBright, rng, 0.155, 0.34);
  sampleBoneSegment(out, 70, 'head', 2.58, 1.48, 2.98, 1.32, 0.18, 0.1, 0, gold, snow, rng, 0.135);
  // Ears
  sampleBoneSegment(out, 36, 'head', 2.14, 1.72, 1.9, 2.14, 0.1, 0.03, 0.08, gold, goldBright, rng, 0.125);
  sampleBoneSegment(out, 28, 'head', 2.24, 1.72, 2.08, 2.08, 0.08, 0.03, -0.12, gold, snow, rng, 0.12);
  // Glowing Rudolph-inspired nose beacon
  for (let i = 0; i < 16; i++) {
    out.push({
      bone: 'head',
      boneCode: BONE_CODE.head,
      lx: 3.01 + (rng() - 0.5) * 0.09,
      ly: 1.31 + (rng() - 0.5) * 0.09,
      lz: (rng() - 0.5) * 0.1,
      r: warmRed[0],
      g: warmRed[1],
      b: warmRed[2],
      scale: 0.21,
      rotZ: 0,
      opacity: 1,
      glyph: i % 2 === 0 ? 0 : 1,
      role: 2,
      seed: rng(),
    });
  }

  // 4) Grand branching antlers (every tine mathematically anchored to the main beam at scaleAnt!)
  const drawAntler = (zOff: number, xShift: number, scaleAnt: number, cA: [number, number, number]) => {
    const ax = (x: number) => x + xShift;
    const ay = (y: number) => 1.78 + (y - 1.78) * scaleAnt;
    // Main sweeping beam curving up & back then forward
    sampleBoneSegment(out, 52, 'antler', ax(2.22), ay(1.78), ax(2.02), ay(2.68), 0.065, 0.045, zOff, cA, snow, rng, 0.13);
    sampleBoneSegment(out, 54, 'antler', ax(2.02), ay(2.68), ax(1.56), ay(3.16), 0.048, 0.032, zOff, cA, goldBright, rng, 0.125);
    sampleBoneSegment(out, 40, 'antler', ax(1.56), ay(3.16), ax(1.18), ay(3.48), 0.032, 0.02, zOff, goldBright, snow, rng, 0.12);
    // Brow tine curving forward (anchored squarely on main beam)
    sampleBoneSegment(out, 32, 'antler', ax(2.12), ay(2.23), ax(2.66), ay(2.48), 0.038, 0.018, zOff, goldBright, snow, rng, 0.12);
    sampleBoneSegment(out, 22, 'antler', ax(2.48), ay(2.39), ax(2.68), ay(2.74), 0.025, 0.015, zOff, snow, goldBright, rng, 0.115);
    // Upper tines (crown forks anchored exactly on beam segment (2.02,2.68)->(1.56,3.16))
    sampleBoneSegment(out, 26, 'antler', ax(1.9), ay(2.8), ax(2.08), ay(3.32), 0.03, 0.015, zOff, goldBright, snow, rng, 0.115);
    sampleBoneSegment(out, 24, 'antler', ax(1.62), ay(3.1), ax(1.78), ay(3.55), 0.026, 0.015, zOff, goldBright, snow, rng, 0.115);
    sampleBoneSegment(out, 22, 'antler', ax(1.48), ay(3.23), ax(1.1), ay(3.12), 0.024, 0.014, zOff, gold, snow, rng, 0.11);
  };
  drawAntler(0.18, 0, 1.0, goldBright);
  drawAntler(-0.22, 0.14, 0.96, gold);

  // 5) Raised tufted tail
  sampleBoneSegment(out, 45, 'tail', -1.58, 0.42, -2.06, 0.78, 0.16, 0.08, 0, snow, goldBright, rng, 0.145);

  // 6) Four articulated two-segment legs + golden hooves
  const legPairs = [
    { u: 'fl_u' as BoneId, l: 'fl_l' as BoneId, sh: BONE_PIVOTS.flShoulder, kn: BONE_PIVOTS.flKnee, footX: 1.24, footY: -2.42, z: 0.24, col: goldBright },
    { u: 'fr_u' as BoneId, l: 'fr_l' as BoneId, sh: BONE_PIVOTS.frShoulder, kn: BONE_PIVOTS.frKnee, footX: 1.38, footY: -2.44, z: -0.24, col: bronzeGold },
    { u: 'bl_u' as BoneId, l: 'bl_l' as BoneId, sh: BONE_PIVOTS.blHip, kn: BONE_PIVOTS.blHock, footX: -1.18, footY: -2.42, z: 0.22, col: goldBright },
    { u: 'br_u' as BoneId, l: 'br_l' as BoneId, sh: BONE_PIVOTS.brHip, kn: BONE_PIVOTS.brHock, footX: -1.0, footY: -2.44, z: -0.22, col: bronzeGold },
  ];

  for (const leg of legPairs) {
    sampleBoneSegment(out, 78, leg.u, leg.sh.x, leg.sh.y, leg.kn.x, leg.kn.y, 0.22, 0.11, leg.z, leg.col, gold, rng, 0.145);
    sampleBoneSegment(out, 74, leg.l, leg.kn.x, leg.kn.y, leg.footX, leg.footY, 0.105, 0.075, leg.z, leg.col, snow, rng, 0.135);
    // Crisp hoof cluster
    sampleEllipse(out, 16, leg.l, leg.footX + 0.05, leg.footY - 0.04, 0.11, 0.06, 0, goldBright, snow, rng, 0.13, 0.12);
  }

  // 7) Trailing stardust kick-up particles flowing behind hooves & antlers
  if (includeTrail) {
    for (let i = 0; i < 480; i++) {
      const t = rng();
      const rgb = rng() > 0.55 ? goldBright : rng() > 0.25 ? snow : emerald;
      out.push({
        bone: 'trail',
        boneCode: BONE_CODE.trail,
        lx: -1.5 - t * 9.5,
        ly: -2.2 + Math.sin(t * 9.0 + rng() * 2) * (0.4 + t * 1.4) + (rng() - 0.3) * 3.0 * t,
        lz: (rng() - 0.5) * 2.4,
        r: rgb[0],
        g: rgb[1],
        b: rgb[2],
        scale: (0.1 + rng() * 0.14) * (1 - t * 0.35),
        rotZ: (rng() - 0.5) * Math.PI,
        opacity: (1 - t * 0.85) * 0.78,
        glyph: rng() < 0.4 ? 0 : rng() < 0.8 ? 1 : 7,
        role: rng() > 0.7 ? 2 : 3,
        seed: rng(),
      });
    }
  }

  return out;
}

/**
 * Zero-allocation rig particle transform using precomputed bone cos/sin table.
 * Writes directly into `out[0..2]` (eliminates ~10,000 array allocations & trig calls/frame).
 */
export function writeTransformedRigParticle(
  p: RiggedParticle,
  tr: RigTrigTable,
  time: number,
  out: Float32Array,
  offset: number,
  scaleMul: number,
  addX: number,
  addY: number,
  addZ: number
): void {
  if (p.boneCode === 13) {
    const wave = Math.sin(time * 5.0 + p.seed * 20.0) * 0.25;
    const xDrift = p.lx - ((time * 3.2 + p.seed * 6.0) % 4.5) * 0.65;
    out[offset] = xDrift * scaleMul + addX;
    out[offset + 1] = (p.ly + wave) * scaleMul + addY;
    out[offset + 2] = p.lz * scaleMul + addZ;
    return;
  }

  let x = p.lx;
  let y = p.ly;
  let dx = 0;
  let dy = 0;

  switch (p.boneCode) {
    case 0: // torso
      break;
    case 4: // tail
      dx = x - BONE_PIVOTS.tailBase.x; dy = y - BONE_PIVOTS.tailBase.y;
      x = BONE_PIVOTS.tailBase.x + dx * tr.tailC - dy * tr.tailS;
      y = BONE_PIVOTS.tailBase.y + dx * tr.tailS + dy * tr.tailC;
      break;
    case 1: // neck
      dx = x - BONE_PIVOTS.neckBase.x; dy = y - BONE_PIVOTS.neckBase.y;
      x = BONE_PIVOTS.neckBase.x + dx * tr.neckC - dy * tr.neckS;
      y = BONE_PIVOTS.neckBase.y + dx * tr.neckS + dy * tr.neckC;
      break;
    case 2: // head
    case 3: // antler
      dx = x - BONE_PIVOTS.headBase.x; dy = y - BONE_PIVOTS.headBase.y;
      x = BONE_PIVOTS.headBase.x + dx * tr.headC - dy * tr.headS;
      y = BONE_PIVOTS.headBase.y + dx * tr.headS + dy * tr.headC;
      dx = x - BONE_PIVOTS.neckBase.x; dy = y - BONE_PIVOTS.neckBase.y;
      x = BONE_PIVOTS.neckBase.x + dx * tr.neckC - dy * tr.neckS;
      y = BONE_PIVOTS.neckBase.y + dx * tr.neckS + dy * tr.neckC;
      break;
    case 5: // fl_u
      dx = x - BONE_PIVOTS.flShoulder.x; dy = y - BONE_PIVOTS.flShoulder.y;
      x = BONE_PIVOTS.flShoulder.x + dx * tr.fluC - dy * tr.fluS;
      y = BONE_PIVOTS.flShoulder.y + dx * tr.fluS + dy * tr.fluC;
      break;
    case 6: // fl_l
      dx = x - BONE_PIVOTS.flKnee.x; dy = y - BONE_PIVOTS.flKnee.y;
      x = BONE_PIVOTS.flKnee.x + dx * tr.fllC - dy * tr.fllS;
      y = BONE_PIVOTS.flKnee.y + dx * tr.fllS + dy * tr.fllC;
      dx = x - BONE_PIVOTS.flShoulder.x; dy = y - BONE_PIVOTS.flShoulder.y;
      x = BONE_PIVOTS.flShoulder.x + dx * tr.fluC - dy * tr.fluS;
      y = BONE_PIVOTS.flShoulder.y + dx * tr.fluS + dy * tr.fluC;
      break;
    case 7: // fr_u
      dx = x - BONE_PIVOTS.frShoulder.x; dy = y - BONE_PIVOTS.frShoulder.y;
      x = BONE_PIVOTS.frShoulder.x + dx * tr.fruC - dy * tr.fruS;
      y = BONE_PIVOTS.frShoulder.y + dx * tr.fruS + dy * tr.fruC;
      break;
    case 8: // fr_l
      dx = x - BONE_PIVOTS.frKnee.x; dy = y - BONE_PIVOTS.frKnee.y;
      x = BONE_PIVOTS.frKnee.x + dx * tr.frlC - dy * tr.frlS;
      y = BONE_PIVOTS.frKnee.y + dx * tr.frlS + dy * tr.frlC;
      dx = x - BONE_PIVOTS.frShoulder.x; dy = y - BONE_PIVOTS.frShoulder.y;
      x = BONE_PIVOTS.frShoulder.x + dx * tr.fruC - dy * tr.fruS;
      y = BONE_PIVOTS.frShoulder.y + dx * tr.fruS + dy * tr.fruC;
      break;
    case 9: // bl_u
      dx = x - BONE_PIVOTS.blHip.x; dy = y - BONE_PIVOTS.blHip.y;
      x = BONE_PIVOTS.blHip.x + dx * tr.bluC - dy * tr.bluS;
      y = BONE_PIVOTS.blHip.y + dx * tr.bluS + dy * tr.bluC;
      break;
    case 10: // bl_l
      dx = x - BONE_PIVOTS.blHock.x; dy = y - BONE_PIVOTS.blHock.y;
      x = BONE_PIVOTS.blHock.x + dx * tr.bllC - dy * tr.bllS;
      y = BONE_PIVOTS.blHock.y + dx * tr.bllS + dy * tr.bllC;
      dx = x - BONE_PIVOTS.blHip.x; dy = y - BONE_PIVOTS.blHip.y;
      x = BONE_PIVOTS.blHip.x + dx * tr.bluC - dy * tr.bluS;
      y = BONE_PIVOTS.blHip.y + dx * tr.bluS + dy * tr.bluC;
      break;
    case 11: // br_u
      dx = x - BONE_PIVOTS.brHip.x; dy = y - BONE_PIVOTS.brHip.y;
      x = BONE_PIVOTS.brHip.x + dx * tr.bruC - dy * tr.bruS;
      y = BONE_PIVOTS.brHip.y + dx * tr.bruS + dy * tr.bruC;
      break;
    case 12: // br_l
      dx = x - BONE_PIVOTS.brHock.x; dy = y - BONE_PIVOTS.brHock.y;
      x = BONE_PIVOTS.brHock.x + dx * tr.brlC - dy * tr.brlS;
      y = BONE_PIVOTS.brHock.y + dx * tr.brlS + dy * tr.brlC;
      dx = x - BONE_PIVOTS.brHip.x; dy = y - BONE_PIVOTS.brHip.y;
      x = BONE_PIVOTS.brHip.x + dx * tr.bruC - dy * tr.bruS;
      y = BONE_PIVOTS.brHip.y + dx * tr.bruS + dy * tr.bruC;
      break;
  }

  dx = x - BONE_PIVOTS.hipCenter.x; dy = y - BONE_PIVOTS.hipCenter.y;
  const fx = BONE_PIVOTS.hipCenter.x + dx * tr.bodyC - dy * tr.bodyS;
  const fy = BONE_PIVOTS.hipCenter.y + dx * tr.bodyS + dy * tr.bodyC + tr.bodyBounce;

  out[offset] = fx * scaleMul + addX;
  out[offset + 1] = fy * scaleMul + addY;
  out[offset + 2] = p.lz * scaleMul + addZ;
}

export function transformRigParticle(
  p: RiggedParticle,
  pose: ReturnType<typeof evaluateReindeerGallop>,
  time: number
): [number, number, number] {
  const tr = createRigTrigTable();
  precomputeRigTrig(pose, tr);
  const tmp = new Float32Array(3);
  writeTransformedRigParticle(p, tr, time, tmp, 0, 1, 0, 0, 0);
  return [tmp[0], tmp[1], tmp[2]];
}

export interface ReindeerSceneHandle {
  group: THREE.Group;
  update: (globalTime: number, progress: number, visibility: number, reducedMotion: boolean, beatPulse?: number, audioHigh?: number) => void;
  setParallax: (x: number, y: number) => void;
  dispose: () => void;
}

/**
 * Scene 03 (8–13s): Moving DG Reindeer.
 * Dedicated real-time GPU particle layer driven by a procedural 4-beat gallop skeletal rig.
 */
export function createReindeerScene(atlasTexture: THREE.Texture, isMobile = false): ReindeerSceneHandle {
  const fullRigData = buildReindeerRigParticles(3030, true);
  // Keep 100% of crisp nose/head/antler/leg silhouettes; thin only dense torso fill & trailing dust on light tiers
  const rigData = isMobile
    ? fullRigData.filter((p, idx) =>
        p.boneCode === 0 || p.boneCode === 13 ? idx % 2 === 0 : true
      )
    : fullRigData;
  const count = rigData.length;

  const baseQuad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = baseQuad.index;
  geo.setAttribute('position', baseQuad.getAttribute('position'));
  geo.setAttribute('uv', baseQuad.getAttribute('uv'));
  geo.instanceCount = count;
  baseQuad.dispose();

  const posArr = new Float32Array(count * 3);
  const colArr = new Float32Array(count * 3);
  const metaArr = new Float32Array(count * 4);
  const seedArr = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    const p = rigData[i];
    colArr[i * 3] = p.r;
    colArr[i * 3 + 1] = p.g;
    colArr[i * 3 + 2] = p.b;
    metaArr[i * 4] = p.scale;
    metaArr[i * 4 + 1] = p.rotZ;
    metaArr[i * 4 + 2] = p.opacity;
    metaArr[i * 4 + 3] = p.glyph;
    seedArr[i * 4] = p.seed;
    seedArr[i * 4 + 1] = p.seed;
    seedArr[i * 4 + 2] = 0.5 + p.seed * 0.8;
    seedArr[i * 4 + 3] = p.role;
  }

  const posAttr = new THREE.InstancedBufferAttribute(posArr, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);

  geo.setAttribute('aPosA', posAttr);
  geo.setAttribute('aPosB', posAttr);
  geo.setAttribute('aColorA', new THREE.InstancedBufferAttribute(colArr, 3));
  geo.setAttribute('aColorB', new THREE.InstancedBufferAttribute(colArr, 3));
  geo.setAttribute('aMetaA', new THREE.InstancedBufferAttribute(metaArr, 4));
  geo.setAttribute('aMetaB', new THREE.InstancedBufferAttribute(metaArr, 4));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seedArr, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60);

  const mat = new THREE.ShaderMaterial({
    vertexShader: particleVert,
    fragmentShader: particleFrag,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uAtlas: { value: atlasTexture },
      uAtlasGrid: { value: new THREE.Vector2(ATLAS_GRID_COLS, ATLAS_GRID_ROWS) },
      uTime: { value: 0 },
      uMorph: { value: 0 },
      uMorphSpread: { value: 0 },
      uSwirlAmp: { value: 0 },
      uAmbientAmp: { value: 0.02 },
      uGlobalAlpha: { value: 0 },
      uSizeScale: { value: isMobile ? 1.12 : 0.96 },
      uGlowIntensity: { value: 1.15 },
      uExplode: { value: 0 },
      uExplodeCenter: { value: new THREE.Vector3(0, 0, 0) },
      uWaveAmp: { value: 0 },
      uDynamicBlend: { value: 0 },
      uReducedMotion: { value: 0 },
      uTransitionEnergy: { value: 0 },
      uFlowDir: { value: new THREE.Vector2(0, 0) },
      uBeatPulse: { value: 0 },
      uAudioHigh: { value: 0 },
      uParallax: { value: new THREE.Vector2(0, 0) },
      uFogColor: { value: new THREE.Color(DG_COLORS.deepGreen) },
    },
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  const group = new THREE.Group();
  group.add(mesh);

  // Subtle snowy ground mist ridge built from D/G letters underneath the galloping deer
  const groundCount = isMobile ? 220 : 400;
  const gQuad = new THREE.PlaneGeometry(1, 1);
  const gGeo = new THREE.InstancedBufferGeometry();
  gGeo.index = gQuad.index;
  gGeo.setAttribute('position', gQuad.getAttribute('position'));
  gGeo.setAttribute('uv', gQuad.getAttribute('uv'));
  gGeo.instanceCount = groundCount;
  gQuad.dispose();
  const gPos = new Float32Array(groundCount * 3);
  const gCol = new Float32Array(groundCount * 3);
  const gMeta = new Float32Array(groundCount * 4);
  const gSeed = new Float32Array(groundCount * 4);
  const rng = createSeededRandom(3199);
  const snowRgb = hexToRgb(DG_COLORS.snow);
  const emeraldRgb = hexToRgb('#7DD3FC');
  for (let i = 0; i < groundCount; i++) {
    const x = (rng() - 0.5) * 28;
    const z = (rng() - 0.5) * 6 - 0.5;
    const y = -3.45 + Math.sin(x * 0.25) * 0.35 + (rng() - 0.5) * 0.16;
    const c = lerpRgb(emeraldRgb, snowRgb, 0.35 + rng() * 0.65);
    gPos[i * 3] = x;
    gPos[i * 3 + 1] = y;
    gPos[i * 3 + 2] = z;
    gCol[i * 3] = c[0];
    gCol[i * 3 + 1] = c[1];
    gCol[i * 3 + 2] = c[2];
    gMeta[i * 4] = 0.12 + rng() * 0.1;
    gMeta[i * 4 + 1] = (rng() - 0.5) * 0.35;
    gMeta[i * 4 + 2] = 0.22 + rng() * 0.35;
    gMeta[i * 4 + 3] = rng() < 0.5 ? 2 : 3;
    gSeed[i * 4] = rng();
    gSeed[i * 4 + 1] = rng();
    gSeed[i * 4 + 2] = 0.5;
    gSeed[i * 4 + 3] = 3;
  }
  gGeo.setAttribute('aPosA', new THREE.InstancedBufferAttribute(gPos, 3));
  gGeo.setAttribute('aPosB', new THREE.InstancedBufferAttribute(gPos, 3));
  gGeo.setAttribute('aColorA', new THREE.InstancedBufferAttribute(gCol, 3));
  gGeo.setAttribute('aColorB', new THREE.InstancedBufferAttribute(gCol, 3));
  gGeo.setAttribute('aMetaA', new THREE.InstancedBufferAttribute(gMeta, 4));
  gGeo.setAttribute('aMetaB', new THREE.InstancedBufferAttribute(gMeta, 4));
  gGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(gSeed, 4));
  gGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -3.45, 0), 32);
  const gMat = mat.clone();
  gMat.uniforms = THREE.UniformsUtils.clone(mat.uniforms);
  gMat.uniforms.uAtlas.value = atlasTexture;
  const groundMesh = new THREE.Mesh(gGeo, gMat);
  groundMesh.frustumCulled = false;
  group.add(groundMesh);

  const rigTrig = createRigTrigTable();

  return {
    group,
    update: (globalTime, progress, visibility, reducedMotion, beatPulse = 0, audioHigh = 0) => {
      group.visible = visibility > 0.004;
      if (!group.visible) return;

      const tNorm = Math.max(0, Math.min(1, progress));
      // Smooth quintic ease slightly modulates entry/exit while keeping gallop lively across center
      const easedTravel = tNorm * 0.8 + (tNorm * tNorm * (3 - 2 * tNorm)) * 0.2;
      const pose = evaluateReindeerGallop(globalTime, reducedMotion ? 0.35 : 1.48);
      precomputeRigTrig(pose, rigTrig);

      // Travel gracefully across viewport left -> right with gentle bounding arc
      const travelX = -10.8 + easedTravel * 21.8;
      const travelY = -0.35 + Math.sin(tNorm * Math.PI) * 0.82;
      // Softly feather trailing dissolve only as the stag clears the right mist
      const rawDissolve = Math.max(0, (tNorm - 0.78) / 0.22);
      const dissolve = rawDissolve * rawDissolve * (3 - 2 * rawDissolve);

      for (let i = 0; i < count; i++) {
        writeTransformedRigParticle(rigData[i], rigTrig, globalTime, posArr, i * 3, 1.18, travelX, travelY, 0);
      }
      posAttr.needsUpdate = true;

      mat.uniforms.uTime.value = globalTime;
      mat.uniforms.uGlobalAlpha.value = visibility * (1 - dissolve * 0.32);
      mat.uniforms.uExplode.value = dissolve * 0.78;
      mat.uniforms.uExplodeCenter.value.set(travelX - 1.2, travelY - 0.4, 0);
      mat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
      mat.uniforms.uTransitionEnergy.value = Math.min(1, dissolve * 0.85 + (1 - visibility) * 0.14);
      mat.uniforms.uFlowDir.value.set(0.85, 0.45);
      mat.uniforms.uBeatPulse.value = beatPulse;
      mat.uniforms.uAudioHigh.value = audioHigh;

      gMat.uniforms.uTime.value = globalTime;
      gMat.uniforms.uGlobalAlpha.value = visibility * 0.85;
      gMat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
    },
    setParallax: (x, y) => {
      mat.uniforms.uParallax.value.set(x, y);
      gMat.uniforms.uParallax.value.set(x, y);
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
      gGeo.dispose();
      gMat.dispose();
    },
  };
}

