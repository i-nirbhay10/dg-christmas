import * as THREE from 'three';
import { createExtrudedDGLetterGeometry } from './TypographyGenerator';
import { DG_COLORS } from '@/config/experience';
import { createSeededRandom } from '@/utils/particleSampler';

export interface HeroDGObjectsHandle {
  group: THREE.Group;
  starGroup: THREE.Group;
  floorGlow: THREE.Mesh;
  update: (time: number, opts: {
    ornamentAlpha: number;
    starAlpha: number;
    floorAlpha: number;
    monogramAlpha: number;
    streakAlpha: number;
  }) => void;
  dispose: () => void;
}

/**
 * Adds genuine extruded 3D metallic D & G InstancedMesh ornaments, volumetric star rays,
 * golden floor reflection halo, and curved golden light streaks.
 */
export function createHeroDGObjects(enableExtruded: boolean): HeroDGObjectsHandle {
  const group = new THREE.Group();
  const rng = createSeededRandom(2412);

  // Soft golden floor glow ellipse giving grounded 3D cinematic depth
  const floorGeo = new THREE.CircleGeometry(7.2, 64);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uAlpha: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uAlpha;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 c = (vUv - 0.5) * 2.0;
        float r = length(c);
        float glow = exp(-r * r * 3.8);
        float ring = exp(-pow(r - 0.58, 2.0) * 95.0) * (0.45 + 0.25 * sin(uTime * 1.4));
        float ring2 = exp(-pow(r - 0.86, 2.0) * 140.0) * 0.25;
        vec3 col = mix(vec3(0.09, 0.56, 0.35), vec3(0.95, 0.8, 0.34), smoothstep(0.85, 0.05, r));
        col += vec3(0.75, 0.92, 1.0) * (ring + ring2);
        gl_FragColor = vec4(col, (glow * 0.48 + ring * 0.58 + ring2 * 0.38) * uAlpha);
      }
    `,
  });
  const floorGlow = new THREE.Mesh(floorGeo, floorMat);
  floorGlow.position.set(0, -4.1, 0);
  group.add(floorGlow);

  // Volumetric Bethlehem Star halo (radiating D/G light rays!)
  const starGroup = new THREE.Group();
  starGroup.position.set(0, 4.35, 0);
  const starRayGeo = new THREE.PlaneGeometry(4.4, 4.4);
  const starRayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uAlpha: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uAlpha;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 c = vUv - 0.5;
        float d = length(c);
        float core = exp(-d * d * 48.0);
        float halo = exp(-d * d * 8.5);
        float spikeV = exp(-abs(c.x) * 46.0) * exp(-abs(c.y) * 5.0);
        float spikeH = exp(-abs(c.y) * 46.0) * exp(-abs(c.x) * 6.5);
        vec2 r45 = vec2(c.x * 0.7071 - c.y * 0.7071, c.x * 0.7071 + c.y * 0.7071);
        float diag = (exp(-abs(r45.x) * 55.0) * exp(-abs(r45.y) * 11.0) +
                      exp(-abs(r45.y) * 55.0) * exp(-abs(r45.x) * 11.0)) * 0.55;
        float pulse = 0.85 + 0.15 * sin(uTime * 3.2);
        vec3 warmGold = vec3(1.0, 0.86, 0.4);
        vec3 white = vec3(1.0, 0.98, 0.92);
        vec3 col = white * (core * 1.65 + (spikeV + spikeH) * 0.72) + warmGold * (halo * 0.88 + diag);
        float a = clamp(core + halo * 0.65 + (spikeV + spikeH) * 0.85 + diag, 0.0, 1.0) * pulse * uAlpha;
        gl_FragColor = vec4(col, a);
      }
    `,
  });
  const starHalo = new THREE.Mesh(starRayGeo, starRayMat);
  starGroup.add(starHalo);
  group.add(starGroup);

  // Subtle curved golden light streaks spiraling in 3D (Scene 01 & Scene 05)
  const streakGroup = new THREE.Group();
  const streakMaterials: THREE.MeshBasicMaterial[] = [];
  const streakGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const pts: THREE.Vector3[] = [];
    const baseAngle = (i / 6) * Math.PI * 2;
    const radius = 3.6 + (i % 3) * 1.15;
    for (let s = 0; s <= 40; s++) {
      const t = s / 40;
      const a = baseAngle + t * Math.PI * 1.7;
      const r = radius * (1.0 - t * 0.18);
      pts.push(
        new THREE.Vector3(
          Math.cos(a) * r,
          (t - 0.5) * 4.8 + Math.sin(t * Math.PI * 2 + i) * 0.6,
          Math.sin(a) * r * 0.6
        )
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 64, 0.022, 6, false);
    const tubeMat = new THREE.MeshBasicMaterial({
      color: i % 3 === 0 ? DG_COLORS.snow : i % 3 === 1 ? DG_COLORS.iceBlue : DG_COLORS.borealisTeal,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    streakGeos.push(tubeGeo);
    streakMaterials.push(tubeMat);
    streakGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
  }
  group.add(streakGroup);

  // Extruded 3D metallic D & G InstancedMesh ornaments (subtle specular glint around scenes)
  let instD: THREE.InstancedMesh | null = null;
  let instG: THREE.InstancedMesh | null = null;
  let monoD: THREE.Mesh | null = null;
  let monoG: THREE.Mesh | null = null;
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  if (enableExtruded) {
    const geoD = createExtrudedDGLetterGeometry('D', 0.18);
    const geoG = createExtrudedDGLetterGeometry('G', 0.18);
    disposableGeos.push(geoD, geoG);

    const silverMat = new THREE.MeshStandardMaterial({
      color: DG_COLORS.frostSilver,
      emissive: '#29638A',
      emissiveIntensity: 0.52,
      metalness: 0.94,
      roughness: 0.16,
      transparent: true,
      opacity: 0,
    });
    disposableMats.push(silverMat);

    const countPerLetter = 22;
    instD = new THREE.InstancedMesh(geoD, silverMat, countPerLetter);
    instG = new THREE.InstancedMesh(geoG, silverMat, countPerLetter);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const palette = ['#FFE082', '#FF3B4E', '#22D172', '#BAE6FD'];

    for (let i = 0; i < countPerLetter; i++) {
      const aD = (i / countPerLetter) * Math.PI * 2 + rng() * 0.25;
      const rD = 5.4 + rng() * 4.2;
      dummy.position.set(Math.cos(aD) * rD, (rng() - 0.5) * 6.5, Math.sin(aD) * rD * 0.45 - 1.2);
      dummy.rotation.set(rng() * 0.8, rng() * Math.PI * 2, (rng() - 0.5) * 0.5);
      const sD = 0.2 + rng() * 0.18;
      dummy.scale.set(sD, sD, sD);
      dummy.updateMatrix();
      instD.setMatrixAt(i, dummy.matrix);
      instD.setColorAt(i, color.set(palette[i % palette.length]));

      const aG = (i / countPerLetter) * Math.PI * 2 + 0.14 + rng() * 0.25;
      const rG = 5.4 + rng() * 4.2;
      dummy.position.set(Math.cos(aG) * rG, (rng() - 0.5) * 6.5, Math.sin(aG) * rG * 0.45 - 1.2);
      dummy.rotation.set(rng() * 0.8, rng() * Math.PI * 2, (rng() - 0.5) * 0.5);
      const sG = 0.2 + rng() * 0.18;
      dummy.scale.set(sG, sG, sG);
      dummy.updateMatrix();
      instG.setMatrixAt(i, dummy.matrix);
      instG.setColorAt(i, color.set(palette[(i + 1) % palette.length]));
    }
    instD.instanceMatrix.needsUpdate = true;
    instG.instanceMatrix.needsUpdate = true;
    if (instD.instanceColor) instD.instanceColor.needsUpdate = true;
    if (instG.instanceColor) instG.instanceColor.needsUpdate = true;
    group.add(instD, instG);

    // Regal 3D extruded festive metallic gold DG monogram centerpiece for Scene 06 greeting crown
    const monoMat = new THREE.MeshStandardMaterial({
      color: '#FFE082',
      emissive: '#9B6B12',
      emissiveIntensity: 0.62,
      metalness: 0.94,
      roughness: 0.16,
      transparent: true,
      opacity: 0,
    });
    disposableMats.push(monoMat);
    monoD = new THREE.Mesh(geoD, monoMat);
    monoG = new THREE.Mesh(geoG, monoMat);
    monoD.position.set(-0.62, 2.08, 0.25);
    monoG.position.set(0.62, 2.08, 0.25);
    monoD.scale.setScalar(1.65);
    monoG.scale.setScalar(1.65);
    group.add(monoD, monoG);
  }

  return {
    group,
    starGroup,
    floorGlow,
    update: (time, opts) => {
      floorGlow.visible = opts.floorAlpha > 0.005;
      if (floorGlow.visible) {
        floorMat.uniforms.uAlpha.value = opts.floorAlpha;
        floorMat.uniforms.uTime.value = time;
      }

      starGroup.visible = opts.starAlpha > 0.005;
      if (starGroup.visible) {
        starMatUpdate(starRayMat, time, opts.starAlpha);
        starHalo.rotation.z = Math.sin(time * 0.4) * 0.08;
      }

      streakGroup.visible = opts.streakAlpha > 0.005;
      if (streakGroup.visible) {
        streakGroup.rotation.y = time * 0.22;
        streakGroup.rotation.x = Math.sin(time * 0.28) * 0.16;
        for (let i = 0; i < streakMaterials.length; i++) {
          streakMaterials[i].opacity = opts.streakAlpha * (0.28 + 0.22 * Math.sin(time * 1.9 + i * 1.3));
        }
      }

      if (instD && instG) {
        const showInst = opts.ornamentAlpha > 0.01;
        instD.visible = showInst;
        instG.visible = showInst;
        if (showInst) {
          (instD.material as THREE.MeshStandardMaterial).opacity = opts.ornamentAlpha;
          instD.rotation.y = time * 0.12;
          instG.rotation.y = -time * 0.1;
        }
      }

      if (monoD && monoG) {
        const showMono = opts.monogramAlpha > 0.01;
        monoD.visible = showMono;
        monoG.visible = showMono;
        if (showMono) {
          (monoD.material as THREE.MeshStandardMaterial).opacity = opts.monogramAlpha;
          const floatY = 2.08 + Math.sin(time * 1.1) * 0.06;
          monoD.position.y = floatY;
          monoG.position.y = floatY;
          monoD.rotation.y = Math.sin(time * 0.55) * 0.16;
          monoG.rotation.y = -Math.sin(time * 0.55) * 0.16;
        }
      }
    },
    dispose: () => {
      floorGeo.dispose();
      floorMat.dispose();
      starRayGeo.dispose();
      starRayMat.dispose();
      streakGeos.forEach((g) => g.dispose());
      streakMaterials.forEach((m) => m.dispose());
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}

function starMatUpdate(mat: THREE.ShaderMaterial, time: number, alpha: number): void {
  mat.uniforms.uTime.value = time;
  mat.uniforms.uAlpha.value = alpha;
}

