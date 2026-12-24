import * as THREE from 'three';
import { DG_COLORS } from '@/config/experience';
import {
  evaluateCubicBezier,
  evaluateReindeerGallop,
} from '@/engine/ParticlePhysics';
import { buildReindeerRigParticles, transformRigParticle } from './ReindeerScene';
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
}

function buildSantaAndSleigh(): StaticPart[] {
  const rng = createSeededRandom(4040);
  const out: StaticPart[] = [];

  const gold = hexToRgb(DG_COLORS.glacierCyan);
  const goldBright = hexToRgb(DG_COLORS.snow);
  const crimson = hexToRgb(DG_COLORS.warmRed);
  const redBright = hexToRgb(DG_COLORS.redBright);
  const snow = hexToRgb(DG_COLORS.snow);
  const peach = hexToRgb('#F6D8CC');
  const emerald = hexToRgb(DG_COLORS.borealisTeal);

  const pushPt = (
    x: number,
    y: number,
    z: number,
    rgb: [number, number, number],
    scale = 0.145,
    opacity = 0.95,
    role = 0,
    glyph?: number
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
    });
  };

  // === SLEIGH RUNNERS (iconic curled golden sleigh blade!) ===
  for (let i = 0; i < 150; i++) {
    const t = i / 149;
    let x = -2.2 + t * 3.7;
    let y = -0.95;
    if (t > 0.78) {
      // Ornate upward spiral curl at front of runner
      const u = (t - 0.78) / 0.22;
      const a = -Math.PI * 0.5 + u * Math.PI * 1.45;
      x = 0.95 + Math.cos(a) * 0.52;
      y = -0.42 + Math.sin(a) * 0.52;
    } else if (t < 0.1) {
      y = -0.95 + Math.pow((0.1 - t) * 10, 1.8) * 0.22;
    }
    pushPt(x, y, 0.42, lerpRgb(gold, goldBright, 0.5 + rng() * 0.5), 0.145, 0.98, 1);
    pushPt(x, y, -0.42, gold, 0.135, 0.85, 1);
  }
  // Runner vertical struts
  for (const sx of [-1.45, -0.45, 0.55]) {
    for (let i = 0; i < 16; i++) {
      const y = -0.95 + (i / 15) * 0.56;
      pushPt(sx, y, 0.38, goldBright, 0.125, 0.92, 1);
      pushPt(sx, y, -0.38, gold, 0.115, 0.75, 0);
    }
  }

  // === SLEIGH BODY (scalloped crimson velvet hull + golden trim rail!) ===
  for (let i = 0; i < 420; i++) {
    const t = rng();
    const x = -2.05 + t * 2.85;
    const topCurve = 0.28 + Math.sin(t * Math.PI * 1.4 + 0.4) * 0.22 + (t < 0.24 ? 0.58 * (1 - t / 0.24) : 0);
    const botCurve = -0.48 + (t > 0.72 ? Math.pow((t - 0.72) / 0.28, 1.7) * 0.72 : 0);
    const v = rng();
    const y = botCurve + v * (topCurve - botCurve);
    const isTrim = v > 0.88 || v < 0.1 || t < 0.06 || t > 0.93;
    const rgb = isTrim ? goldBright : lerpRgb(crimson, redBright, 0.3 + v * 0.45);
    pushPt(x, y, (rng() - 0.5) * 0.85, rgb, isTrim ? 0.14 : 0.15, isTrim ? 1.0 : 0.86, isTrim ? 1 : 0);
  }

  // === OVERFLOWING GIFT SACK behind Santa ===
  for (let i = 0; i < 180; i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.pow(rng(), 0.52);
    const sx = -1.42 + Math.cos(a) * 0.52 * rad;
    const sy = 0.55 + Math.sin(a) * 0.62 * rad;
    const isHighlight = rad > 0.82 && rng() > 0.5;
    pushPt(sx, sy, (rng() - 0.5) * 0.6, isHighlight ? goldBright : lerpRgb(emerald, gold, rng() * 0.4), 0.145, 0.9);
  }

  // === SANTA CLAUS (unmistakable crimson coat, white beard, hat & waving arm!) ===
  // Broad jolly torso
  for (let i = 0; i < 210; i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.pow(rng(), 0.55);
    const x = -0.42 + Math.cos(a) * 0.52 * rad;
    const y = 0.62 + Math.sin(a) * 0.55 * rad;
    const isBelt = Math.abs(y - 0.44) < 0.08;
    const isFur = Math.abs(x + 0.02) < 0.1 && rad > 0.4;
    const rgb = isBelt ? goldBright : isFur ? snow : lerpRgb(crimson, redBright, 0.4 + rng() * 0.3);
    pushPt(x, y, (rng() - 0.5) * 0.48, rgb, isBelt ? 0.15 : 0.155, 0.96, isBelt ? 1 : 0);
  }
  // Raised tossing/waving arm
  for (let i = 0; i < 65; i++) {
    const t = i / 64;
    const x = -0.15 + t * 0.68;
    const y = 0.9 + t * 0.48 + Math.sin(t * Math.PI) * 0.08;
    const isCuff = t > 0.82;
    pushPt(x, y, 0.14 + (rng() - 0.5) * 0.16, isCuff ? snow : redBright, isCuff ? 0.16 : 0.14, 0.98, isCuff ? 1 : 0);
  }
  // Face profile
  for (let i = 0; i < 55; i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.pow(rng(), 0.55);
    pushPt(-0.28 + Math.cos(a) * 0.24 * rad, 1.32 + Math.sin(a) * 0.23 * rad, (rng() - 0.5) * 0.24, peach, 0.135, 0.95);
  }
  // Full billowing snow-white D/G beard & mustache
  for (let i = 0; i < 140; i++) {
    const t = rng();
    const angle = rng() * Math.PI * 1.15 - Math.PI * 0.45;
    const x = -0.12 + Math.cos(angle) * 0.36 * t - t * 0.12;
    const y = 1.24 - Math.pow(t, 0.85) * 0.58 + (rng() - 0.5) * 0.1;
    pushPt(x, y, 0.12 + (rng() - 0.5) * 0.26, snow, 0.15, 0.98, 1);
  }
  // Fluffy white fur hat brim
  for (let i = 0; i < 52; i++) {
    const x = -0.62 + (i / 51) * 0.66;
    pushPt(x, 1.54 + (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.25, snow, 0.145, 1.0, 1);
  }
  // Curved crimson Santa hat + snow pom-pom
  for (let i = 0; i < 85; i++) {
    const t = rng();
    const baseW = (1 - t) * 0.32;
    const x = -0.32 - Math.pow(t, 1.25) * 0.62 + (rng() - 0.5) * baseW * 1.4;
    const y = 1.58 + Math.sin(t * Math.PI * 0.72) * 0.52 - t * 0.15;
    pushPt(x, y, (rng() - 0.5) * 0.22, redBright, 0.14, 0.98);
  }
  for (let i = 0; i < 20; i++) {
    pushPt(-0.96 + (rng() - 0.5) * 0.14, 1.66 + (rng() - 0.5) * 0.14, (rng() - 0.5) * 0.12, snow, 0.16, 1.0, 2);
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
  const sleighParts = isMobile ? fullSleighParts.filter((_, idx) => idx % 2 === 0) : fullSleighParts;
  // Use lighter skeletal clones for the twin pulling reindeer
  const fullDeer = buildReindeerRigParticles(4141, false);
  const deerSub = fullDeer.filter((_, idx) => idx % (isMobile ? 5 : 3) === 0);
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

  const goldBright = hexToRgb(DG_COLORS.snow);
  const snow = hexToRgb(DG_COLORS.glacierCyan);
  const emerald = hexToRgb(DG_COLORS.borealisTeal);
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
      uSizeScale: { value: isMobile ? 1.24 : 1.0 },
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

  return {
    group,
    update: (globalTime, progress, visibility, reducedMotion, beatPulse = 0, audioHigh = 0) => {
      group.visible = visibility > 0.004;
      if (!group.visible) return;

      const t = Math.max(0, Math.min(1, progress));
      const { position, tangent } = evaluateCubicBezier(flightCurve, t);
      const bankPitch = Math.atan2(tangent.y, Math.max(0.1, tangent.x)) * 0.42;
      const cs = Math.cos(bankPitch);
      const sn = Math.sin(bankPitch);

      const sleighScale = 0.9;
      const placeLocal = (idx: number, lx: number, ly: number, lz: number) => {
        const rx = (lx * cs - ly * sn) * sleighScale;
        const ry = (lx * sn + ly * cs) * sleighScale;
        posArr[idx * 3] = position.x + rx;
        posArr[idx * 3 + 1] = position.y + ry;
        posArr[idx * 3 + 2] = position.z + lz * sleighScale;
      };

      // Sleigh & Santa
      for (let i = 0; i < sleighParts.length; i++) {
        const p = sleighParts[i];
        placeLocal(sleighStart + i, p.x - 1.5, p.y, p.z);
      }

      // Twin galloping reindeer ahead of sleigh synced smoothly to continuous globalTime
      const pose1 = evaluateReindeerGallop(globalTime, reducedMotion ? 0.38 : 1.55);
      const pose2 = evaluateReindeerGallop(globalTime + 0.22, reducedMotion ? 0.38 : 1.55);
      for (let i = 0; i < deerSub.length; i++) {
        const p = deerSub[i];
        const [x1, y1, z1] = transformRigParticle(p, pose1, globalTime);
        placeLocal(deer1Start + i, x1 * 0.56 + 1.45, y1 * 0.56 + 0.12, z1 * 0.56 + 0.36);

        const [x2, y2, z2] = transformRigParticle(p, pose2, globalTime);
        placeLocal(deer2Start + i, x2 * 0.56 + 3.45, y2 * 0.56 + 0.32, z2 * 0.56 - 0.18);
      }

      // Shimmering curved golden D/G reins linking Santa to both reindeer
      for (let i = 0; i < reinCount; i++) {
        const isFar = i >= reinCount / 2;
        const u = (i % (reinCount / 2)) / (reinCount / 2 - 1);
        const startX = -1.25;
        const startY = 0.88;
        const endX = isFar ? 4.2 : 2.25;
        const endY = isFar ? 0.72 : 0.52;
        const rx = startX + (endX - startX) * u;
        const ry = startY + (endY - startY) * u - Math.sin(u * Math.PI) * 0.36;
        const rz = isFar ? -0.14 : 0.32;
        placeLocal(reinStart + i, rx, ry, rz);
      }

      // Flowing stardust flight trail following Bezier arc behind runners
      for (let i = 0; i < trailCount; i++) {
        const tr = trailOffsets[i];
        const sampleT = Math.max(0, t - tr.back * 0.036);
        const pt = flightCurve.getPoint(sampleT);
        posArr[(trailStart + i) * 3] = pt.x - 1.5 + Math.sin(globalTime * 2 + tr.phase * 12) * 0.15;
        posArr[(trailStart + i) * 3 + 1] = pt.y - 0.65 + tr.y;
        posArr[(trailStart + i) * 3 + 2] = pt.z + tr.z;
      }

      posAttr.needsUpdate = true;
      mat.uniforms.uTime.value = globalTime;
      mat.uniforms.uGlobalAlpha.value = visibility;
      mat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
      mat.uniforms.uTransitionEnergy.value = Math.max(0, (1 - visibility) * 0.55);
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

