import * as THREE from 'three';
import { DG_COLORS } from '@/config/experience';
import {
  evaluateReindeerGallop,
} from '@/engine/ParticlePhysics';
import {
  buildReindeerRigParticles,
  createRigTrigTable,
  precomputeRigTrig,
  writeTransformedRigParticle,
} from './ReindeerScene';
import { ATLAS_GRID_COLS, ATLAS_GRID_ROWS } from '@/engine/TypographyGenerator';
import { createSeededRandom, hexToRgb, lerpRgb } from '@/utils/particleSampler';
import particleVert from '@/shaders/particle.vert';
import particleFrag from '@/shaders/particle.frag';

interface StaticPart {
  x: number;
  y: number;
  z: number;
  r: number;
  g: number;
  b: number;
  scale: number;
  opacity: number;
  glyph: number;
  role: number;
  seed: number;
  isFill?: boolean;
}

function buildSantaAndSleigh(): StaticPart[] {
  const rng = createSeededRandom(4040);
  const out: StaticPart[] = [];

  const gold = hexToRgb('#E2B538');
  const goldBright = hexToRgb('#FFE68C');
  const crimson = hexToRgb('#C81E2E');
  const redBright = hexToRgb('#FF3B4E');
  const snow = hexToRgb(DG_COLORS.snow);
  const peach = hexToRgb('#F8C8A8');
  const emerald = hexToRgb('#1EC76B');

  const pushPt = (
    x: number,
    y: number,
    z: number,
    rgb: [number, number, number],
    scale = 0.145,
    opacity = 0.95,
    role = 0,
    glyph?: number,
    isFill = false
  ) => {
    out.push({
      x,
      y,
      z,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      scale,
      opacity,
      glyph: glyph ?? (rng() < 0.5 ? 0 : 1),
      role,
      seed: rng(),
      isFill,
    });
  };

  // === SLEIGH RUNNERS (iconic curled golden sleigh blade — seamlessly connected at t = 0.78!) ===
  for (let i = 0; i < 150; i++) {
    const t = i / 149;
    let x = -2.2 + t * 4.04;
    let y = -0.95;
    if (t > 0.78) {
      // Ornate upward spiral curl meeting straight blade cleanly at (0.95, -0.94)
      const u = (t - 0.78) / 0.22;
      const a = -Math.PI * 0.5 + u * Math.PI * 1.45;
      x = 0.95 + Math.cos(a) * 0.52;
      y = -0.42 + Math.sin(a) * 0.52;
    } else if (t < 0.1) {
      y = -0.95 + Math.pow((0.1 - t) * 10, 1.8) * 0.22;
    }
    pushPt(x, y, 0.42, lerpRgb(gold, goldBright, 0.5 + rng() * 0.5), 0.145, 0.98, 1);
    pushPt(x, y, -0.42, gold, 0.135, 0.85, 1, undefined, true);
  }
  // Runner vertical struts
  for (const sx of [-1.45, -0.45, 0.55]) {
    for (let i = 0; i < 16; i++) {
      const y = -0.95 + (i / 15) * 0.56;
      pushPt(sx, y, 0.38, goldBright, 0.125, 0.92, 1);
      pushPt(sx, y, -0.38, gold, 0.115, 0.75, 0, undefined, true);
    }
  }

  // === SLEIGH BODY (crisp deterministic golden trim outline + even Fibonacci crimson velvet fill!) ===
  const hullOutline = 156;
  for (let i = 0; i < hullOutline; i++) {
    const u = i / (hullOutline - 1);
    let x = 0;
    let y = 0;
    if (u < 0.42) {
      const t = u / 0.42;
      x = -2.05 + t * 2.85;
      y = 0.28 + Math.sin(t * Math.PI * 1.4 + 0.4) * 0.22 + (t < 0.24 ? 0.58 * (1 - t / 0.24) : 0);
    } else if (u < 0.84) {
      const t = (u - 0.42) / 0.42;
      x = -2.05 + t * 2.85;
      y = -0.48 + (t > 0.72 ? Math.pow((t - 0.72) / 0.28, 1.7) * 0.72 : 0);
    } else {
      const t = (u - 0.84) / 0.16;
      x = -2.05;
      y = -0.48 + t * (0.28 + Math.sin(0.4) * 0.22 + 0.58 + 0.48);
    }
    pushPt(x, y, 0.42, goldBright, 0.105, 0.98, 1);
    pushPt(x, y, -0.42, gold, 0.095, 0.84, 1, undefined, true);
  }
  const hullFill = 220;
  for (let i = 0; i < hullFill; i++) {
    const t = ((i * 0.6180339887) % 1);
    const v = (i + 0.5) / hullFill;
    const x = -2.0 + t * 2.75;
    const topCurve = 0.26 + Math.sin(t * Math.PI * 1.4 + 0.4) * 0.2 + (t < 0.24 ? 0.55 * (1 - t / 0.24) : 0);
    const botCurve = -0.45 + (t > 0.72 ? Math.pow((t - 0.72) / 0.28, 1.7) * 0.68 : 0);
    const y = botCurve + v * (topCurve - botCurve);
    pushPt(x, y, (rng() - 0.5) * 0.72, lerpRgb(crimson, redBright, 0.25 + v * 0.5), 0.115, 0.88, 0, undefined, true);
  }

  // === OVERFLOWING GIFT SACK behind Santa (crisp outline + even spiral fill) ===
  const sackOut = 48;
  for (let i = 0; i < sackOut; i++) {
    const a = (i / sackOut) * Math.PI * 2;
    pushPt(-1.42 + Math.cos(a) * 0.52, 0.55 + Math.sin(a) * 0.62, 0.18, lerpRgb(emerald, goldBright, 0.45), 0.105, 0.94, 0);
  }
  for (let i = 0; i < 120; i++) {
    const a = i * 2.3999632;
    const rad = Math.sqrt((i + 0.5) / 120) * 0.92;
    pushPt(-1.42 + Math.cos(a) * 0.52 * rad, 0.55 + Math.sin(a) * 0.62 * rad, (rng() - 0.5) * 0.5, lerpRgb(emerald, gold, rad * 0.35), 0.11, 0.86, 0, undefined, true);
  }

  // === SANTA CLAUS (crisp separated face, eyes, beard, belt buckle, brim, hat & waving arm!) ===
  // Broad jolly torso with clean waist belt & center gold buckle
  for (let i = 0; i < 180; i++) {
    const a = i * 2.3999632;
    const rad = Math.sqrt((i + 0.5) / 180);
    const x = -0.42 + Math.cos(a) * 0.48 * rad;
    const y = 0.62 + Math.sin(a) * 0.52 * rad;
    const isBelt = Math.abs(y - 0.44) < 0.075;
    const isFur = Math.abs(x + 0.02) < 0.085 && y > 0.48;
    const rgb = isBelt ? goldBright : isFur ? snow : lerpRgb(crimson, redBright, 0.35 + (y - 0.1) * 0.4);
    pushPt(x, y, (rng() - 0.5) * 0.36, rgb, isBelt ? 0.11 : 0.115, 0.94, isBelt ? 1 : 0, undefined, !isBelt && !isFur);
  }
  // Raised tossing/waving arm connected cleanly to shoulder with white fur cuff & red mitten
  for (let i = 0; i < 65; i++) {
    const t = i / 64;
    const x = -0.15 + t * 0.68;
    const y = 0.9 + t * 0.48 + Math.sin(t * Math.PI) * 0.08;
    const isCuff = t > 0.78 && t < 0.9;
    const isMitten = t >= 0.9;
    pushPt(x, y, 0.14, isCuff ? snow : isMitten ? goldBright : redBright, isCuff ? 0.13 : isMitten ? 0.125 : 0.105, 0.98, isCuff || isMitten ? 1 : 0);
  }
  // Distinct warm peach face profile (strictly above beard & below hat brim!)
  for (let i = 0; i < 52; i++) {
    const a = i * 2.3999632;
    const rad = Math.sqrt((i + 0.5) / 52);
    pushPt(-0.24 + Math.cos(a) * 0.22 * rad, 1.36 + Math.sin(a) * 0.16 * rad, 0.08, peach, 0.1, 0.96, 0);
  }
  // Tiny crisp eye glint & rosy cheek accent
  pushPt(-0.14, 1.39, 0.22, hexToRgb('#1E293B'), 0.095, 1.0, 0);
  pushPt(-0.11, 1.32, 0.22, redBright, 0.085, 0.92, 0);
  // Sweeping snow-white D/G beard strictly framing jaw & chest (never hides face!)
  for (let i = 0; i < 120; i++) {
    const u = (i + 0.5) / 120;
    const angle = (u * 2 - 1) * 1.15;
    const depthRow = (i % 4) / 3;
    const x = -0.14 + Math.sin(angle) * 0.22 * (0.55 + depthRow * 0.45) - (1 - depthRow) * 0.08;
    const y = 1.2 - depthRow * 0.46 - Math.cos(angle) * 0.06;
    pushPt(x, y, 0.14 + (rng() - 0.5) * 0.14, snow, 0.11, 0.98, 1);
  }
  // Crisp horizontal fluffy white fur hat brim cleanly above eyes
  for (let i = 0; i < 42; i++) {
    const t = i / 41;
    const x = -0.56 + t * 0.64;
    pushPt(x, 1.54 + Math.sin(t * Math.PI) * 0.04, 0.1, snow, 0.105, 1.0, 1);
  }
  // Curved crimson Santa hat tapering cleanly backward to white pom-pom
  for (let i = 0; i < 84; i++) {
    const t = (i + 0.5) / 84;
    const side = ((i % 3) - 1) * (1 - t) * 0.16;
    const x = -0.28 - Math.pow(t, 1.22) * 0.68;
    const y = 1.59 + Math.sin(t * Math.PI * 0.72) * 0.5 - t * 0.16 + side;
    pushPt(x, y, 0.08, redBright, 0.105, 0.98);
  }
  for (let i = 0; i < 20; i++) {
    const a = i * 2.3999632;
    const rad = Math.sqrt((i + 0.5) / 20) * 0.11;
    pushPt(-0.98 + Math.cos(a) * rad, 1.66 + Math.sin(a) * rad, 0.1, snow, 0.115, 1.0, 2);
  }

  return out;
}

export interface SantaSceneHandle {
  group: THREE.Group;
  update: (globalTime: number, progress: number, visibility: number, reducedMotion: boolean, beatPulse?: number, audioHigh?: number) => void;
  setParallax: (x: number, y: number) => void;
  dispose: () => void;
}

/**
 * Scene 04 (13–18s): Santa's Magical Delivery.
 * Smooth cubic Bezier swoop with two galloping D/G reindeer pulling Santa's ornate sleigh
 * connected by shimmering golden D/G catenary reins!
 */
export function createSantaScene(atlasTexture: THREE.Texture, isMobile = false): SantaSceneHandle {
  const fullSleighParts = buildSantaAndSleigh();
  // Keep 100% of crisp face/beard/hat/arm/trim/front-runner details; thin only interior fill on light tiers
  const sleighParts = isMobile
    ? fullSleighParts.filter((p, idx) => (p.isFill ? idx % 2 === 0 : true))
    : fullSleighParts;
  // Preserve full antler/head/nose silhouette on pulling reindeer while thinning dense torso fill
  const fullDeer = buildReindeerRigParticles(4141, false);
  const deerSub = fullDeer.filter((p, idx) =>
    p.boneCode === 2 && p.role === 2
      ? true // keep Rudolph's ruby nose intact
      : idx % (isMobile ? (p.boneCode === 0 ? 5 : 3) : 3) === 0
  );
  const reinCount = isMobile ? 56 : 96;
  const trailCount = isMobile ? 160 : 380;

  const totalCount = sleighParts.length + deerSub.length * 2 + reinCount + trailCount;
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  geo.setAttribute('uv', quad.getAttribute('uv'));
  geo.instanceCount = totalCount;
  quad.dispose();

  const posArr = new Float32Array(totalCount * 3);
  const colArr = new Float32Array(totalCount * 3);
  const metaArr = new Float32Array(totalCount * 4);
  const seedArr = new Float32Array(totalCount * 4);

  const goldBright = hexToRgb('#FFE68C');
  const snow = hexToRgb(DG_COLORS.snow);
  const emerald = hexToRgb('#34D678');
  const rng = createSeededRandom(4242);

  let cursor = 0;
  const sleighStart = cursor;
  for (const p of sleighParts) {
    colArr[cursor * 3] = p.r;
    colArr[cursor * 3 + 1] = p.g;
    colArr[cursor * 3 + 2] = p.b;
    metaArr[cursor * 4] = p.scale;
    metaArr[cursor * 4 + 1] = (rng() - 0.5) * 0.28;
    metaArr[cursor * 4 + 2] = p.opacity;
    metaArr[cursor * 4 + 3] = p.glyph;
    seedArr[cursor * 4] = p.seed;
    seedArr[cursor * 4 + 1] = p.seed;
    seedArr[cursor * 4 + 2] = 0.7;
    seedArr[cursor * 4 + 3] = p.role;
    cursor++;
  }

  const deer1Start = cursor;
  for (let d = 0; d < 2; d++) {
    for (const p of deerSub) {
      colArr[cursor * 3] = p.r;
      colArr[cursor * 3 + 1] = p.g;
      colArr[cursor * 3 + 2] = p.b;
      metaArr[cursor * 4] = p.scale * 0.76;
      metaArr[cursor * 4 + 1] = p.rotZ;
      metaArr[cursor * 4 + 2] = p.opacity;
      metaArr[cursor * 4 + 3] = p.glyph;
      seedArr[cursor * 4] = p.seed;
      seedArr[cursor * 4 + 1] = p.seed;
      seedArr[cursor * 4 + 2] = 0.8;
      seedArr[cursor * 4 + 3] = p.role;
      cursor++;
    }
  }
  const deer2Start = deer1Start + deerSub.length;

  const reinStart = cursor;
  for (let i = 0; i < reinCount; i++) {
    colArr[cursor * 3] = goldBright[0];
    colArr[cursor * 3 + 1] = goldBright[1];
    colArr[cursor * 3 + 2] = goldBright[2];
    metaArr[cursor * 4] = 0.11;
    metaArr[cursor * 4 + 1] = 0;
    metaArr[cursor * 4 + 2] = 0.9;
    metaArr[cursor * 4 + 3] = i % 2 === 0 ? 0 : 1;
    seedArr[cursor * 4] = i / reinCount;
    seedArr[cursor * 4 + 1] = rng();
    seedArr[cursor * 4 + 2] = 1.1;
    seedArr[cursor * 4 + 3] = 2;
    cursor++;
  }

  const trailStart = cursor;
  const trailOffsets: Array<{ back: number; y: number; z: number; phase: number }> = [];
  for (let i = 0; i < trailCount; i++) {
    const t = i / trailCount;
    trailOffsets.push({
      back: 1.8 + t * 9.5,
      y: (rng() - 0.5) * (0.4 + t * 1.9),
      z: (rng() - 0.5) * (0.6 + t * 1.4),
      phase: rng(),
    });
    const c = lerpRgb(goldBright, rng() > 0.65 ? snow : emerald, rng() * 0.55);
    colArr[cursor * 3] = c[0];
    colArr[cursor * 3 + 1] = c[1];
    colArr[cursor * 3 + 2] = c[2];
    metaArr[cursor * 4] = (0.1 + rng() * 0.12) * (1 - t * 0.35);
    metaArr[cursor * 4 + 1] = rng() * Math.PI;
    metaArr[cursor * 4 + 2] = (1 - t * 0.85) * 0.72;
    metaArr[cursor * 4 + 3] = rng() > 0.72 ? 7 : i % 2 === 0 ? 0 : 1;
    seedArr[cursor * 4] = rng();
    seedArr[cursor * 4 + 1] = rng();
    seedArr[cursor * 4 + 2] = 1.0;
    seedArr[cursor * 4 + 3] = 3;
    cursor++;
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
      uAmbientAmp: { value: 0.015 },
      uGlobalAlpha: { value: 0 },
      uSizeScale: { value: isMobile ? 1.08 : 0.94 },
      uGlowIntensity: { value: 1.15 },
      uExplode: { value: 0 },
      uExplodeCenter: { value: new THREE.Vector3() },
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

  // Smooth wide sweeping Bezier sky arc across viewport (enters & clears cleanly off-screen)
  const flightCurve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(-12.2, 0.95, 0.2),
    new THREE.Vector3(-3.4, 3.25, -0.35),
    new THREE.Vector3(3.2, 1.55, 0.35),
    new THREE.Vector3(12.2, 3.35, -0.25)
  );

  // Precalculate 256-sample flat lookup table for flightCurve (eliminates 380 Vector3 allocations/frame!)
  const LUT_STEPS = 256;
  const curveLUT = new Float32Array((LUT_STEPS + 1) * 3);
  const tmpPt = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  for (let i = 0; i <= LUT_STEPS; i++) {
    flightCurve.getPoint(i / LUT_STEPS, tmpPt);
    curveLUT[i * 3] = tmpPt.x;
    curveLUT[i * 3 + 1] = tmpPt.y;
    curveLUT[i * 3 + 2] = tmpPt.z;
  }

  // Precalculate local catenary rein coordinates anchored directly from Santa's raised hand (-0.97, 1.38)
  // to both reindeer collars: Deer 1 (2.13, 0.20, 0.36) & Deer 2 (4.13, 0.40, -0.18)!
  const reinLocal = new Float32Array(reinCount * 3);
  const halfRein = reinCount / 2;
  for (let i = 0; i < reinCount; i++) {
    const isFar = i >= halfRein;
    const u = (i % halfRein) / Math.max(1, halfRein - 1);
    const startX = -0.97;
    const startY = 1.38;
    const startZ = 0.14;
    const endX = isFar ? 4.13 : 2.13;
    const endY = isFar ? 0.4 : 0.2;
    const endZ = isFar ? -0.18 : 0.36;
    reinLocal[i * 3] = startX + (endX - startX) * u;
    reinLocal[i * 3 + 1] = startY + (endY - startY) * u - Math.sin(u * Math.PI) * 0.42;
    reinLocal[i * 3 + 2] = startZ + (endZ - startZ) * u;
  }

  const rigTrig1 = createRigTrigTable();
  const rigTrig2 = createRigTrigTable();
  const deerTmp = new Float32Array(3);

  return {
    group,
    update: (globalTime, progress, visibility, reducedMotion, beatPulse = 0, audioHigh = 0) => {
      group.visible = visibility > 0.004;
      if (!group.visible) return;

      const t = Math.max(0, Math.min(1, progress));
      flightCurve.getPoint(t, tmpPt);
      flightCurve.getTangent(t, tmpTan);
      const px = tmpPt.x;
      const py = tmpPt.y;
      const pz = tmpPt.z;
      const bankPitch = Math.atan2(tmpTan.y, Math.max(0.1, tmpTan.x)) * 0.42;
      const cs = Math.cos(bankPitch);
      const sn = Math.sin(bankPitch);

      const sleighScale = 0.9;
      const placeLocal = (idx: number, lx: number, ly: number, lz: number) => {
        const rx = (lx * cs - ly * sn) * sleighScale;
        const ry = (lx * sn + ly * cs) * sleighScale;
        posArr[idx * 3] = px + rx;
        posArr[idx * 3 + 1] = py + ry;
        posArr[idx * 3 + 2] = pz + lz * sleighScale;
      };

      // Sleigh & Santa
      for (let i = 0; i < sleighParts.length; i++) {
        const p = sleighParts[i];
        placeLocal(sleighStart + i, p.x - 1.5, p.y, p.z);
      }

      // Twin galloping reindeer ahead of sleigh (zero-allocation precomputed trig tables)
      const speed = reducedMotion ? 0.38 : 1.55;
      precomputeRigTrig(evaluateReindeerGallop(globalTime, speed), rigTrig1);
      precomputeRigTrig(evaluateReindeerGallop(globalTime + 0.22, speed), rigTrig2);
      for (let i = 0; i < deerSub.length; i++) {
        const p = deerSub[i];
        writeTransformedRigParticle(p, rigTrig1, globalTime, deerTmp, 0, 0.56, 1.45, 0.12, 0.36);
        placeLocal(deer1Start + i, deerTmp[0], deerTmp[1], deerTmp[2]);

        writeTransformedRigParticle(p, rigTrig2, globalTime, deerTmp, 0, 0.56, 3.45, 0.32, -0.18);
        placeLocal(deer2Start + i, deerTmp[0], deerTmp[1], deerTmp[2]);
      }

      // Shimmering curved golden D/G reins (precalculated local coords)
      for (let i = 0; i < reinCount; i++) {
        placeLocal(reinStart + i, reinLocal[i * 3], reinLocal[i * 3 + 1], reinLocal[i * 3 + 2]);
      }

      // Flowing stardust flight trail read directly from flat LUT (hide before sleigh enters instead of bunching!)
      for (let i = 0; i < trailCount; i++) {
        const tr = trailOffsets[i];
        const sampleT = t - tr.back * 0.036;
        if (sampleT <= 0.01) {
          posArr[(trailStart + i) * 3] = 0;
          posArr[(trailStart + i) * 3 + 1] = 0;
          posArr[(trailStart + i) * 3 + 2] = -200;
          continue;
        }
        const lutIdx = Math.min(LUT_STEPS, Math.round(sampleT * LUT_STEPS)) * 3;
        posArr[(trailStart + i) * 3] = curveLUT[lutIdx] - 2.2 + Math.sin(globalTime * 2 + tr.phase * 12) * 0.15;
        posArr[(trailStart + i) * 3 + 1] = curveLUT[lutIdx + 1] - 0.65 + tr.y;
        posArr[(trailStart + i) * 3 + 2] = curveLUT[lutIdx + 2] + tr.z;
      }

      posAttr.needsUpdate = true;
      mat.uniforms.uTime.value = globalTime;
      mat.uniforms.uGlobalAlpha.value = visibility;
      mat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
      mat.uniforms.uTransitionEnergy.value = Math.max(0, (1 - visibility) * 0.22);
      mat.uniforms.uFlowDir.value.set(0.7, -0.35);
      mat.uniforms.uBeatPulse.value = beatPulse;
      mat.uniforms.uAudioHigh.value = audioHigh;
    },
    setParallax: (x, y) => {
      mat.uniforms.uParallax.value.set(x, y);
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

