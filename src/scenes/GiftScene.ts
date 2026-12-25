import * as THREE from 'three';
import { DG_COLORS } from '@/config/experience';
import {
  GiftTrajectory,
  evaluateGiftPosition,
} from '@/engine/ParticlePhysics';
import { ATLAS_GRID_COLS, ATLAS_GRID_ROWS } from '@/engine/TypographyGenerator';
import { createSeededRandom, hexToRgb, lerpRgb } from '@/utils/particleSampler';
import particleVert from '@/shaders/particle.vert';
import particleFrag from '@/shaders/particle.frag';

export interface GiftSceneHandle {
  group: THREE.Group;
  update: (
    globalTime: number,
    progress: number,
    visibility: number,
    reducedMotion: boolean,
    onGiftExplode?: (giftIndex: number) => void,
    beatPulse?: number,
    audioHigh?: number
  ) => void;
  setParallax: (x: number, y: number) => void;
  resetEvents: () => void;
  dispose: () => void;
}

interface GiftParticleUnit {
  giftIndex: number;
  lx: number;
  ly: number;
  lz: number;
  dx: number;
  dy: number;
  dz: number;
  r: number;
  g: number;
  b: number;
  scale: number;
  glyph: number;
  seed: number;
}

// Gift tosses anchored cleanly to the high arc of Santa's circular 3D loop (all burst before center blast at 0.74)
export const GIFT_TRAJECTORIES: GiftTrajectory[] = [
  {
    tossTime: 0.15,
    duration: 0.2,
    startPos: new THREE.Vector3(-5.08, 2.68, 0.86),
    peakOffset: new THREE.Vector3(0.45, 0.95, 0.2),
    landPos: new THREE.Vector3(-3.4, -2.5, 0.65),
    colorHex: '#FF384C', // ruby red box + gold ribbon
    ribbonHex: '#FFE478',
    seed: 1,
  },
  {
    tossTime: 0.26,
    duration: 0.2,
    startPos: new THREE.Vector3(0.78, 3.61, 1.2),
    peakOffset: new THREE.Vector3(0.35, 0.85, -0.1),
    landPos: new THREE.Vector3(0.25, -2.35, 0.55),
    colorHex: '#1FD170', // emerald green box + gold ribbon
    ribbonHex: '#FFE478',
    seed: 2,
  },
  {
    tossTime: 0.36,
    duration: 0.18,
    startPos: new THREE.Vector3(4.98, 1.43, 0.04),
    peakOffset: new THREE.Vector3(-0.3, 0.9, 0.2),
    landPos: new THREE.Vector3(3.85, -2.4, 0.5),
    colorHex: '#F2C144', // gleaming gold box + crimson ribbon
    ribbonHex: '#FF3B4E',
    seed: 3,
  },
];

/**
 * GiftScene: Constructs 3D tumbling gift boxes made strictly of D & G letters + ribbons & bows,
 * falling gracefully from Santa's sleigh and exploding into golden stardust fountains.
 */
export function createGiftScene(atlasTexture: THREE.Texture): GiftSceneHandle {
  const units: GiftParticleUnit[] = [];
  const rng = createSeededRandom(4400);

  const halfSize = 0.46;
  for (let gIdx = 0; gIdx < GIFT_TRAJECTORIES.length; gIdx++) {
    const gt = GIFT_TRAJECTORIES[gIdx];
    const boxCol = hexToRgb(gt.colorHex);
    const ribCol = hexToRgb(gt.ribbonHex);

    // 6 cube faces sampled cleanly as D/G grids
    const steps = 6;
    for (let face = 0; face < 6; face++) {
      for (let u = 0; u < steps; u++) {
        for (let v = 0; v < steps; v++) {
          const fu = (u / (steps - 1) - 0.5) * 2 * halfSize;
          const fv = (v / (steps - 1) - 0.5) * 2 * halfSize;
          let lx = 0, ly = 0, lz = 0;
          if (face === 0) { lx = fu; ly = fv; lz = halfSize; }
          else if (face === 1) { lx = fu; ly = fv; lz = -halfSize; }
          else if (face === 2) { lx = halfSize; ly = fv; lz = fu; }
          else if (face === 3) { lx = -halfSize; ly = fv; lz = fu; }
          else if (face === 4) { lx = fu; ly = halfSize; lz = fv; }
          else { lx = fu; ly = -halfSize; lz = fv; }

          const isRibbon = Math.abs(fu) < 0.13 || Math.abs(fv) < 0.13;
          const rgb = isRibbon ? ribCol : lerpRgb(boxCol, ribCol, rng() * 0.18);
          const dir = new THREE.Vector3(lx, ly, lz).normalize();
          const speed = 1.6 + rng() * 3.1;

          units.push({
            giftIndex: gIdx,
            lx,
            ly,
            lz,
            dx: dir.x * speed + (rng() - 0.5) * 1.4,
            dy: dir.y * speed + 1.2 + rng() * 2.2,
            dz: dir.z * speed + (rng() - 0.5) * 1.4,
            r: rgb[0],
            g: rgb[1],
            b: rgb[2],
            scale: isRibbon ? 0.13 : 0.112,
            glyph: (u + v + face) % 2 === 0 ? 0 : 1,
            seed: rng(),
          });
        }
      }
    }

    // Top looped bow built from D/G petals
    for (let b = 0; b < 32; b++) {
      const a = (b / 32) * Math.PI * 2;
      const lobe = Math.abs(Math.cos(a * 2));
      const lx = Math.cos(a) * (0.14 + lobe * 0.24);
      const lz = Math.sin(a) * (0.1 + lobe * 0.14);
      const ly = halfSize + 0.12 + lobe * 0.22;
      units.push({
        giftIndex: gIdx,
        lx,
        ly,
        lz,
        dx: Math.cos(a) * (2.2 + rng() * 1.8),
        dy: 2.4 + rng() * 2.2,
        dz: Math.sin(a) * (1.8 + rng() * 1.5),
        r: ribCol[0],
        g: ribCol[1],
        b: ribCol[2],
        scale: 0.125,
        glyph: b % 4 === 0 ? 7 : b % 2 === 0 ? 0 : 1,
        seed: rng(),
      });
    }
  }

  const count = units.length;
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  geo.setAttribute('uv', quad.getAttribute('uv'));
  geo.instanceCount = count;
  quad.dispose();

  const posArr = new Float32Array(count * 3);
  const colArr = new Float32Array(count * 3);
  const metaArr = new Float32Array(count * 4);
  const seedArr = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    const u = units[i];
    colArr[i * 3] = u.r;
    colArr[i * 3 + 1] = u.g;
    colArr[i * 3 + 2] = u.b;
    metaArr[i * 4] = u.scale;
    metaArr[i * 4 + 1] = 0;
    metaArr[i * 4 + 2] = 0;
    metaArr[i * 4 + 3] = u.glyph;
    seedArr[i * 4] = u.seed;
    seedArr[i * 4 + 1] = u.seed;
    seedArr[i * 4 + 2] = 0.9;
    seedArr[i * 4 + 3] = 1;
  }

  const posAttr = new THREE.InstancedBufferAttribute(posArr, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const metaAttr = new THREE.InstancedBufferAttribute(metaArr, 4);
  metaAttr.setUsage(THREE.DynamicDrawUsage);

  geo.setAttribute('aPosA', posAttr);
  geo.setAttribute('aPosB', posAttr);
  geo.setAttribute('aColorA', new THREE.InstancedBufferAttribute(colArr, 3));
  geo.setAttribute('aColorB', new THREE.InstancedBufferAttribute(colArr, 3));
  geo.setAttribute('aMetaA', metaAttr);
  geo.setAttribute('aMetaB', metaAttr);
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
      uAmbientAmp: { value: 0.01 },
      uGlobalAlpha: { value: 1 },
      uSizeScale: { value: 1.05 },
      uGlowIntensity: { value: 1.25 },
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

  const explodedFlags = new Set<number>();
  const giftPositions = GIFT_TRAJECTORIES.map(() => new THREE.Vector3());
  // Precomputed 3x3 rotation matrices (1 per gift instead of 744 Euler transforms/frame)
  const stateBuffer = GIFT_TRAJECTORIES.map((_, idx) => ({
    active: false,
    progress: 0,
    exploding: false,
    explodeProgress: 0,
    pos: giftPositions[idx],
    m00: 1, m01: 0, m02: 0,
    m10: 0, m11: 1, m12: 0,
    m20: 0, m21: 0, m22: 1,
  }));
  let hadActiveLastFrame = false;

  return {
    group,
    resetEvents: () => {
      explodedFlags.clear();
    },
    update: (globalTime, progress, visibility, reducedMotion, onGiftExplode, beatPulse = 0, audioHigh = 0) => {
      group.visible = visibility > 0.004;
      if (!group.visible) return;

      const tNorm = Math.max(0, Math.min(1, progress));
      let anyActive = false;
      const spinRate = reducedMotion ? 0.5 : 2.1;

      for (let idx = 0; idx < GIFT_TRAJECTORIES.length; idx++) {
        const g = GIFT_TRAJECTORIES[idx];
        const sb = stateBuffer[idx];
        const st = evaluateGiftPosition(g, tNorm, sb.pos);
        const elapsedAfterLand = Math.max(0, tNorm - (g.tossTime + g.duration));
        const customExplodeT = Math.min(1, elapsedAfterLand / 0.22);
        const exploding = tNorm >= g.tossTime + g.duration && customExplodeT < 1;
        if (exploding && !explodedFlags.has(idx)) {
          explodedFlags.add(idx);
          onGiftExplode?.(idx);
        } else if (tNorm < g.tossTime + g.duration) {
          explodedFlags.delete(idx);
        }
        sb.active = st.active || exploding;
        sb.progress = st.progress;
        sb.exploding = exploding;
        sb.explodeProgress = customExplodeT;
        if (sb.active) {
          anyActive = true;
          if (!exploding) {
            const spin = globalTime * spinRate + idx * 1.1;
            const ax = spin * 0.72;
            const ay = spin;
            const az = spin * 0.42;
            const cx = Math.cos(ax), sx = Math.sin(ax);
            const cy = Math.cos(ay), sy = Math.sin(ay);
            const cz = Math.cos(az), sz = Math.sin(az);
            // XYZ intrinsic Euler rotation matrix computed once per gift
            sb.m00 = cy * cz;
            sb.m01 = -cy * sz;
            sb.m02 = sy;
            sb.m10 = cz * sx * sy + cx * sz;
            sb.m11 = cx * cz - sx * sy * sz;
            sb.m12 = -cy * sx;
            sb.m20 = -cx * cz * sy + sx * sz;
            sb.m21 = cz * sx + cx * sy * sz;
            sb.m22 = cx * cy;
          }
        }
      }

      if (anyActive || hadActiveLastFrame) {
        const expMul = reducedMotion ? 0.45 : 1.0;
        for (let i = 0; i < count; i++) {
          const u = units[i];
          const st = stateBuffer[u.giftIndex];
          if (!st.active) {
            metaArr[i * 4 + 2] = 0;
            continue;
          }

          if (!st.exploding) {
            posArr[i * 3] = st.pos.x + st.m00 * u.lx + st.m01 * u.ly + st.m02 * u.lz;
            posArr[i * 3 + 1] = st.pos.y + st.m10 * u.lx + st.m11 * u.ly + st.m12 * u.lz;
            posArr[i * 3 + 2] = st.pos.z + st.m20 * u.lx + st.m21 * u.ly + st.m22 * u.lz;
            metaArr[i * 4] = u.scale * (0.85 + Math.min(0.24, st.progress * 0.24));
            metaArr[i * 4 + 2] = 0.96 * Math.min(1, st.progress * 5.0);
          } else {
            const e = st.explodeProgress;
            const inv = 1 - e;
            const easeOut = 1 - inv * inv * inv;
            posArr[i * 3] = st.pos.x + u.lx + u.dx * easeOut * expMul;
            posArr[i * 3 + 1] = st.pos.y + u.ly + (u.dy * easeOut - 1.9 * e * e) * expMul;
            posArr[i * 3 + 2] = st.pos.z + u.lz + u.dz * easeOut * expMul;
            metaArr[i * 4] = u.scale * (1.28 - e * 0.52);
            metaArr[i * 4 + 2] = Math.max(0, Math.pow(inv, 1.35) * 1.05);
          }
        }
        posAttr.needsUpdate = true;
        metaAttr.needsUpdate = true;
      }
      hadActiveLastFrame = anyActive;
      mesh.visible = anyActive;

      mat.uniforms.uTime.value = globalTime;
      mat.uniforms.uGlobalAlpha.value = visibility;
      mat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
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
