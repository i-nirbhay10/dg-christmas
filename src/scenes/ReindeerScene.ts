import * as THREE from 'three';
import { DG_COLORS } from '@/config/experience';
import { evaluateReindeerGallop, rotatePoint2D } from '@/engine/ParticlePhysics';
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

interface RiggedParticle {
  bone: BoneId;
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
  scaleBase = 0.17,
  depth = 0.55
) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  for (let i = 0; i < count; i++) {
    const isOutline = i < count * 0.45;
    const a = rng() * Math.PI * 2;
    const rad = isOutline ? 0.9 + rng() * 0.13 : Math.pow(rng(), 0.58) * 0.92;
    const ux = Math.cos(a) * rx * rad;
    const uy = Math.sin(a) * ry * rad;
    const lx = cx + ux * c - uy * s;
    const ly = cy + ux * s + uy * c;
    const lz = (rng() - 0.5) * depth * (isOutline ? 0.5 : 1.0);
    const rgb = lerpRgb(colorA, colorB, isOutline ? 0.65 + rng() * 0.35 : rng() * 0.55);

    out.push({
      bone,
      lx,
      ly,
      lz,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: scaleBase * (isOutline ? 1.04 : 0.86) * (0.85 + rng() * 0.3),
      rotZ: (rng() - 0.5) * 0.32,
      opacity: isOutline ? 0.98 : 0.72,
      glyph: rng() < 0.5 ? 0 : 1,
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
  scaleBase = 0.155
) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.max(0.001, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;

  for (let i = 0; i < count; i++) {
    const t = rng();
    const w = w0 + (w1 - w0) * t;
    const side = (rng() - 0.5) * 2;
    const edgeFactor = Math.abs(side) > 0.72;
    const lx = x0 + dx * t + nx * w * side;
    const ly = y0 + dy * t + ny * w * side;
    const lz = zOffset + (rng() - 0.5) * 0.18;
    const rgb = lerpRgb(colorA, colorB, edgeFactor ? 0.75 : t * 0.65);

    out.push({
      bone,
      lx,
      ly,
      lz,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale: scaleBase * (edgeFactor ? 1.0 : 0.84),
      rotZ: Math.atan2(dy, dx) * 0.15 + (rng() - 0.5) * 0.25,
      opacity: edgeFactor ? 0.96 : 0.74,
      glyph: rng() < 0.5 ? 0 : 1,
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

  // 4) Grand branching antlers (two asymmetric layers for crisp unmistakable silhouette!)
  const drawAntler = (zOff: number, xShift: number, scaleAnt: number, cA: [number, number, number]) => {
    const s = scaleAnt;
    // Main sweeping beam curving up & back then forward
    sampleBoneSegment(out, 52, 'antler', 2.22 + xShift, 1.78, 2.02 + xShift, 2.58 * s + 0.1, 0.065, 0.045, zOff, cA, snow, rng, 0.13);
    sampleBoneSegment(out, 54, 'antler', 2.02 + xShift, 2.58 * s + 0.1, 1.56 + xShift, 3.16 * s, 0.048, 0.032, zOff, cA, goldBright, rng, 0.125);
    sampleBoneSegment(out, 40, 'antler', 1.56 + xShift, 3.16 * s, 1.18 + xShift, 3.48 * s, 0.032, 0.02, zOff, goldBright, snow, rng, 0.12);
    // Brow tine curving forward
    sampleBoneSegment(out, 32, 'antler', 2.12 + xShift, 2.2, 2.66 + xShift, 2.48, 0.038, 0.018, zOff, goldBright, snow, rng, 0.12);
    sampleBoneSegment(out, 22, 'antler', 2.48 + xShift, 2.38, 2.68 + xShift, 2.74, 0.025, 0.015, zOff, snow, goldBright, rng, 0.115);
    // Upper tines (crown forks)
    sampleBoneSegment(out, 26, 'antler', 1.9 + xShift, 2.78, 2.08 + xShift, 3.32, 0.03, 0.015, zOff, goldBright, snow, rng, 0.115);
    sampleBoneSegment(out, 24, 'antler', 1.62 + xShift, 3.06, 1.78 + xShift, 3.55, 0.026, 0.015, zOff, goldBright, snow, rng, 0.115);
    sampleBoneSegment(out, 22, 'antler', 1.48 + xShift, 3.22, 1.1 + xShift, 3.12, 0.024, 0.014, zOff, gold, snow, rng, 0.11);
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

export function transformRigParticle(
  p: RiggedParticle,
  pose: ReturnType<typeof evaluateReindeerGallop>,
  time: number
): [number, number, number] {
  if (p.bone === 'trail') {
    const wave = Math.sin(time * 5.0 + p.seed * 20.0) * 0.25;
    const xDrift = p.lx - ((time * 3.2 + p.seed * 6.0) % 4.5) * 0.65;
    return [xDrift, p.ly + wave, p.lz];
  }

  let x = p.lx;
  let y = p.ly;
  const z = p.lz;

  switch (p.bone) {
    case 'torso':
      break;
    case 'tail':
      [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.tailBase.x, BONE_PIVOTS.tailBase.y, pose.tailWag);
      break;
    case 'neck':
      [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.neckBase.x, BONE_PIVOTS.neckBase.y, pose.neckPitch);
      break;
    case 'head':
    case 'antler': {
      [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.headBase.x, BONE_PIVOTS.headBase.y, pose.headNod);
      [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.neckBase.x, BONE_PIVOTS.neckBase.y, pose.neckPitch);
      break;
    }
    case 'fl_u':
      [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.flShoulder.x, BONE_PIVOTS.flShoulder.y, pose.legs.frontLeftUpper);
      break;
    case 'fl_l':
      [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.flKnee.x, BONE_PIVOTS.flKnee.y, pose.legs.frontLeftLower);
      [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.flShoulder.x, BONE_PIVOTS.flShoulder.y, pose.legs.frontLeftUpper);
      break;
    case 'fr_u':
      [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.frShoulder.x, BONE_PIVOTS.frShoulder.y, pose.legs.frontRightUpper);
      break;
    case 'fr_l':
      [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.frKnee.x, BONE_PIVOTS.frKnee.y, pose.legs.frontRightLower);
      [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.frShoulder.x, BONE_PIVOTS.frShoulder.y, pose.legs.frontRightUpper);
      break;
    case 'bl_u':
      [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.blHip.x, BONE_PIVOTS.blHip.y, pose.legs.backLeftUpper);
      break;
    case 'bl_l':
      [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.blHock.x, BONE_PIVOTS.blHock.y, pose.legs.backLeftLower);
      [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.blHip.x, BONE_PIVOTS.blHip.y, pose.legs.backLeftUpper);
      break;
    case 'br_u':
      [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.brHip.x, BONE_PIVOTS.brHip.y, pose.legs.backRightUpper);
      break;
    case 'br_l':
      [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.brHock.x, BONE_PIVOTS.brHock.y, pose.legs.backRightLower);
      [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.brHip.x, BONE_PIVOTS.brHip.y, pose.legs.backRightUpper);
      break;
  }

  [x, y] = rotatePoint2D(x, y, BONE_PIVOTS.hipCenter.x, BONE_PIVOTS.hipCenter.y, pose.bodyPitch);
  y += pose.bodyBounce;
  return [x, y, z];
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
  // Halve CPU transform & GPU buffer upload load on phones while staying crystal-sharp
  const rigData = isMobile ? fullRigData.filter((_, idx) => idx % 2 === 0) : fullRigData;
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
      uSizeScale: { value: isMobile ? 1.3 : 1.05 },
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
  const groundCount = 560;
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
  const gMat = mat.clone();
  gMat.uniforms = THREE.UniformsUtils.clone(mat.uniforms);
  gMat.uniforms.uAtlas.value = atlasTexture;
  const groundMesh = new THREE.Mesh(gGeo, gMat);
  groundMesh.frustumCulled = false;
  group.add(groundMesh);

  return {
    group,
    update: (globalTime, progress, visibility, reducedMotion, beatPulse = 0, audioHigh = 0) => {
      group.visible = visibility > 0.004;
      if (!group.visible) return;

      const tNorm = Math.max(0, Math.min(1, progress));
      // Smooth quintic ease slightly modulates entry/exit while keeping gallop lively across center
      const easedTravel = tNorm * 0.8 + (tNorm * tNorm * (3 - 2 * tNorm)) * 0.2;
      const pose = evaluateReindeerGallop(globalTime, reducedMotion ? 0.35 : 1.48);

      // Travel gracefully across viewport left -> right with gentle bounding arc
      const travelX = -10.8 + easedTravel * 21.8;
      const travelY = -0.35 + Math.sin(tNorm * Math.PI) * 0.82;
      // Softly feather trailing dissolve only as the stag clears the right mist
      const rawDissolve = Math.max(0, (tNorm - 0.78) / 0.22);
      const dissolve = rawDissolve * rawDissolve * (3 - 2 * rawDissolve);

      for (let i = 0; i < count; i++) {
        const [x, y, z] = transformRigParticle(rigData[i], pose, globalTime);
        posArr[i * 3] = x * 1.18 + travelX;
        posArr[i * 3 + 1] = y * 1.18 + travelY;
        posArr[i * 3 + 2] = z * 1.18;
      }
      posAttr.needsUpdate = true;

      mat.uniforms.uTime.value = globalTime;
      mat.uniforms.uGlobalAlpha.value = visibility * (1 - dissolve * 0.32);
      mat.uniforms.uExplode.value = dissolve * 0.78;
      mat.uniforms.uExplodeCenter.value.set(travelX - 1.2, travelY - 0.4, 0);
      mat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
      mat.uniforms.uTransitionEnergy.value = Math.min(1, dissolve * 0.9 + (1 - visibility) * 0.45);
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

