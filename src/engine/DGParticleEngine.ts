import * as THREE from 'three';
import gsap from 'gsap';
import particleVert from '@/shaders/particle.vert';
import particleFrag from '@/shaders/particle.frag';
import { ATLAS_GRID_COLS, ATLAS_GRID_ROWS } from './TypographyGenerator';
import { FormationData, createSeededRandom } from '@/utils/particleSampler';
import { applyFormationToAttributes } from './ParticleMorph';

export interface DGParticleEngineOptions {
  count: number;
  atlasTexture: THREE.Texture;
  sizeScale?: number;
  glowIntensity?: number;
  fogColor?: string;
}

export interface MorphOptions {
  duration?: number;
  ease?: string;
  spread?: number;
  swirlAmp?: number;
  onComplete?: () => void;
}

/**
 * Core GPU-accelerated D & G Particle Engine built on InstancedBufferGeometry.
 * Renders up to 15,000+ crisp rotating D & G letter quads in a single draw call.
 */
export class DGParticleEngine {
  readonly count: number;
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly material: THREE.ShaderMaterial;
  readonly geometry: THREE.InstancedBufferGeometry;

  private readonly posAAttr: THREE.InstancedBufferAttribute;
  private readonly posBAttr: THREE.InstancedBufferAttribute;
  private readonly colorAAttr: THREE.InstancedBufferAttribute;
  private readonly colorBAttr: THREE.InstancedBufferAttribute;
  private readonly metaAAttr: THREE.InstancedBufferAttribute;
  private readonly metaBAttr: THREE.InstancedBufferAttribute;
  private readonly seedAttr: THREE.InstancedBufferAttribute;

  private formations = new Map<string, FormationData>();
  private currentFrom = '';
  private currentTo = '';

  constructor(options: DGParticleEngineOptions) {
    this.count = options.count;

    const baseQuad = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = baseQuad.index;
    geo.setAttribute('position', baseQuad.getAttribute('position'));
    geo.setAttribute('uv', baseQuad.getAttribute('uv'));
    geo.instanceCount = this.count;
    baseQuad.dispose();

    const posA = new Float32Array(this.count * 3);
    const posB = new Float32Array(this.count * 3);
    const colA = new Float32Array(this.count * 3);
    const colB = new Float32Array(this.count * 3);
    const metaA = new Float32Array(this.count * 4);
    const metaB = new Float32Array(this.count * 4);
    const seed = new Float32Array(this.count * 4);

    const rng = createSeededRandom(2026);
    for (let i = 0; i < this.count; i++) {
      seed[i * 4] = rng(); // phase
      seed[i * 4 + 1] = rng(); // stagger delay
      seed[i * 4 + 2] = 0.4 + rng() * 0.9; // twinkle speed
      seed[i * 4 + 3] = 0; // role
      metaA[i * 4] = 0.2;
      metaA[i * 4 + 2] = 0;
      metaB[i * 4] = 0.2;
      metaB[i * 4 + 2] = 0;
    }

    this.posAAttr = new THREE.InstancedBufferAttribute(posA, 3);
    this.posBAttr = new THREE.InstancedBufferAttribute(posB, 3);
    this.colorAAttr = new THREE.InstancedBufferAttribute(colA, 3);
    this.colorBAttr = new THREE.InstancedBufferAttribute(colB, 3);
    this.metaAAttr = new THREE.InstancedBufferAttribute(metaA, 4);
    this.metaBAttr = new THREE.InstancedBufferAttribute(metaB, 4);
    this.seedAttr = new THREE.InstancedBufferAttribute(seed, 4);

    geo.setAttribute('aPosA', this.posAAttr);
    geo.setAttribute('aPosB', this.posBAttr);
    geo.setAttribute('aColorA', this.colorAAttr);
    geo.setAttribute('aColorB', this.colorBAttr);
    geo.setAttribute('aMetaA', this.metaAAttr);
    geo.setAttribute('aMetaB', this.metaBAttr);
    geo.setAttribute('aSeed', this.seedAttr);
    // Large bounding sphere prevents accidental frustum culling during wide morph sweeps
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 80);

    this.geometry = geo;

    this.material = new THREE.ShaderMaterial({
      vertexShader: particleVert,
      fragmentShader: particleFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uAtlas: { value: options.atlasTexture },
        uAtlasGrid: { value: new THREE.Vector2(ATLAS_GRID_COLS, ATLAS_GRID_ROWS) },
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uMorphSpread: { value: 0.36 },
        uSwirlAmp: { value: 1.8 },
        uAmbientAmp: { value: 0.025 },
        uGlobalAlpha: { value: 1 },
        uSizeScale: { value: options.sizeScale ?? 1.0 },
        uGlowIntensity: { value: options.glowIntensity ?? 1.0 },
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
        uFogColor: { value: new THREE.Color(options.fogColor ?? '#0E2740') },
      },
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
  }

  registerFormation(key: string, formation: FormationData): void {
    this.formations.set(key, formation);
  }

  hasFormation(key: string): boolean {
    return this.formations.has(key);
  }

  /**
   * Immediately sets the morph pair (fromKey -> toKey) at progress `t` in [0, 1].
   * Designed for deterministic GSAP master-timeline scrubbing & seeking.
   */
  setMorphPair(fromKey: string, toKey: string, progress: number, spread = 0.32, swirlAmp = 1.6): void {
    if (this.currentFrom !== fromKey) {
      const f = this.formations.get(fromKey);
      if (f) {
        applyFormationToAttributes(f, this.posAAttr, this.colorAAttr, this.metaAAttr, this.seedAttr);
        this.currentFrom = fromKey;
      }
    }
    if (this.currentTo !== toKey) {
      const f = this.formations.get(toKey);
      if (f) {
        applyFormationToAttributes(f, this.posBAttr, this.colorBAttr, this.metaBAttr, progress > 0.5 ? this.seedAttr : undefined);
        this.currentTo = toKey;
      }
    }
    this.material.uniforms.uMorph.value = Math.max(0, Math.min(1, progress));
    this.material.uniforms.uMorphSpread.value = spread;
    this.material.uniforms.uSwirlAmp.value = swirlAmp;
  }

  /**
   * Smoothly morphs particles from their current state to a registered target formation via GSAP.
   */
  morphParticles(targetKey: string, options: MorphOptions = {}): gsap.core.Tween | null {
    const target = this.formations.get(targetKey);
    if (!target) return null;

    const fromKey = this.currentTo || this.currentFrom || targetKey;
    const fromFormation = this.formations.get(fromKey) ?? target;
    applyFormationToAttributes(fromFormation, this.posAAttr, this.colorAAttr, this.metaAAttr);
    applyFormationToAttributes(target, this.posBAttr, this.colorBAttr, this.metaBAttr, this.seedAttr);
    this.currentFrom = fromKey;
    this.currentTo = targetKey;

    this.material.uniforms.uMorph.value = 0;
    this.material.uniforms.uMorphSpread.value = options.spread ?? 0.34;
    this.material.uniforms.uSwirlAmp.value = options.swirlAmp ?? 1.8;

    return gsap.to(this.material.uniforms.uMorph, {
      value: 1,
      duration: options.duration ?? 1.6,
      ease: options.ease ?? 'power2.inOut',
      onComplete: options.onComplete,
    });
  }

  /**
   * Triggers a radial GPU particle explosion outward from `center`.
   */
  explodeParticles(center = new THREE.Vector3(0, 0, 0), amount = 1, duration = 1.2): gsap.core.Tween {
    this.material.uniforms.uExplodeCenter.value.copy(center);
    if (duration <= 0) {
      this.material.uniforms.uExplode.value = amount;
      return gsap.to(this.material.uniforms.uExplode, { value: amount, duration: 0.001 });
    }
    return gsap.to(this.material.uniforms.uExplode, {
      value: amount,
      duration,
      ease: 'power3.out',
    });
  }

  setExplodeImmediate(center: THREE.Vector3, amount: number): void {
    this.material.uniforms.uExplodeCenter.value.copy(center);
    this.material.uniforms.uExplode.value = amount;
  }

  /**
   * Directly updates slot B or A positions (used for real-time articulated skeletal rigs!).
   */
  getMutableSlotA(): {
    positions: Float32Array;
    colors: Float32Array;
    meta: Float32Array;
    markDirty: () => void;
  } {
    this.currentFrom = '__dynamic__';
    return {
      positions: this.posAAttr.array as Float32Array,
      colors: this.colorAAttr.array as Float32Array,
      meta: this.metaAAttr.array as Float32Array,
      markDirty: () => {
        this.posAAttr.needsUpdate = true;
        this.colorAAttr.needsUpdate = true;
        this.metaAAttr.needsUpdate = true;
      },
    };
  }

  setGlobalAlpha(alpha: number): void {
    this.material.uniforms.uGlobalAlpha.value = alpha;
    this.mesh.visible = alpha > 0.005;
  }

  setTime(elapsed: number): void {
    this.material.uniforms.uTime.value = elapsed;
  }

  setParallax(x: number, y: number): void {
    this.material.uniforms.uParallax.value.set(x, y);
  }

  setReducedMotion(reduced: boolean): void {
    this.material.uniforms.uReducedMotion.value = reduced ? 1 : 0;
  }

  setTransitionEffect(energy: number, flowX: number, flowY: number, waveAmp = 0): void {
    this.material.uniforms.uTransitionEnergy.value = energy;
    this.material.uniforms.uFlowDir.value.set(flowX, flowY);
    this.material.uniforms.uWaveAmp.value = waveAmp;
  }

  setAudioBeat(beatPulse: number, audioHigh: number): void {
    this.material.uniforms.uBeatPulse.value = beatPulse;
    this.material.uniforms.uAudioHigh.value = audioHigh;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * Reusable factory matching the DG Particle Engine API.
 */
export function createDGParticles(options: DGParticleEngineOptions): DGParticleEngine {
  return new DGParticleEngine(options);
}

