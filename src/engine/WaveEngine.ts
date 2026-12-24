import * as THREE from 'three';
import waveVert from '@/shaders/wave.vert';
import waveFrag from '@/shaders/wave.frag';
import { ATLAS_GRID_COLS, ATLAS_GRID_ROWS } from './TypographyGenerator';
import { createSeededRandom, hexToRgb } from '@/utils/particleSampler';
import { DG_COLORS } from '@/config/experience';

export interface WaveEngineOptions {
  count: number;
  atlasTexture: THREE.Texture;
  width?: number;
  depth?: number;
  yOffset?: number;
}

export interface WaveEngineHandle {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  material: THREE.ShaderMaterial;
  update: (time: number, opacity: number, waveHeight: number, radialPulse: number) => void;
  setParallax: (x: number, y: number) => void;
  setReducedMotion: (reduced: boolean) => void;
  dispose: () => void;
}

/**
 * Creates a full-screen GPU-displaced ocean wave made entirely of glowing D & G letters.
 */
export function createParticleWave(options: WaveEngineOptions): WaveEngineHandle {
  const count = options.count;
  const width = options.width ?? 36;
  const depth = options.depth ?? 26;
  const yOffset = options.yOffset ?? -2.4;

  const baseQuad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = baseQuad.index;
  geo.setAttribute('position', baseQuad.getAttribute('position'));
  geo.setAttribute('uv', baseQuad.getAttribute('uv'));
  geo.instanceCount = count;
  baseQuad.dispose();

  const origins = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const meta = new Float32Array(count * 4);

  const cols = Math.ceil(Math.sqrt(count * (width / depth)));
  const rows = Math.ceil(count / cols);
  const rng = createSeededRandom(5555);

  const iceCyan = hexToRgb(DG_COLORS.iceBlue);
  const borealis = hexToRgb(DG_COLORS.borealisTeal);
  const arcticBlue = hexToRgb('#1E6091');
  const snow = hexToRgb(DG_COLORS.snow);
  const violet = hexToRgb(DG_COLORS.auroraViolet);

  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const nx = (col + (rng() - 0.5) * 0.7) / Math.max(1, cols - 1);
    const nz = (row + (rng() - 0.5) * 0.7) / Math.max(1, rows - 1);

    const x = (nx - 0.5) * width;
    const z = (nz - 0.5) * depth;
    origins[i * 3] = x;
    origins[i * 3 + 1] = yOffset;
    origins[i * 3 + 2] = z;

    // Luminous glacial ribbon accents across the frozen D/G ocean
    const ribbon = Math.sin(nx * Math.PI * 3.0 + nz * 2.2);
    let c = arcticBlue;
    if (ribbon > 0.72) c = snow;
    else if (ribbon > 0.25) c = iceCyan;
    else if (rng() > 0.92) c = violet;
    else if (rng() > 0.82) c = borealis;

    colors[i * 3] = c[0];
    colors[i * 3 + 1] = c[1];
    colors[i * 3 + 2] = c[2];

    meta[i * 4] = 0.2 + rng() * 0.16; // scale
    meta[i * 4 + 1] = (rng() - 0.5) * 0.45; // rotZ
    meta[i * 4 + 2] = rng(); // phase
    meta[i * 4 + 3] = rng() < 0.45 ? 0 : rng() < 0.88 ? 1 : rng() < 0.94 ? 4 : 5;
  }

  geo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(origins, 3));
  geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3));
  geo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(meta, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, yOffset, 0), 50);

  const material = new THREE.ShaderMaterial({
    vertexShader: waveVert,
    fragmentShader: waveFrag,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uAtlas: { value: options.atlasTexture },
      uAtlasGrid: { value: new THREE.Vector2(ATLAS_GRID_COLS, ATLAS_GRID_ROWS) },
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uWaveHeight: { value: 1.0 },
      uRadialPulse: { value: 1.0 },
      uReducedMotion: { value: 0 },
      uParallax: { value: new THREE.Vector2(0, 0) },
    },
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;

  return {
    mesh,
    material,
    update: (time, opacity, waveHeight, radialPulse) => {
      mesh.visible = opacity > 0.005;
      material.uniforms.uTime.value = time;
      material.uniforms.uOpacity.value = opacity;
      material.uniforms.uWaveHeight.value = waveHeight;
      material.uniforms.uRadialPulse.value = radialPulse;
    },
    setParallax: (x, y) => {
      material.uniforms.uParallax.value.set(x, y);
    },
    setReducedMotion: (reduced) => {
      material.uniforms.uReducedMotion.value = reduced ? 1 : 0;
    },
    dispose: () => {
      geo.dispose();
      material.dispose();
    },
  };
}

