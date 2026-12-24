import * as THREE from 'three';
import { ATLAS_GRID_COLS, ATLAS_GRID_ROWS } from './TypographyGenerator';
import { createSeededRandom, hexToRgb } from '@/utils/particleSampler';
import { DG_COLORS } from '@/config/experience';

const SNOW_VERT = /* glsl */ `
attribute vec3 aBase;
attribute vec4 aParams; // x: size, y: fallSpeed, z: driftPhase, w: glyphIndex
attribute vec3 aColor;

uniform float uTime;
uniform float uOpacity;
uniform float uWindOffset;
uniform float uReducedMotion;
uniform vec2 uParallax;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vGlyph;

void main() {
  float m = mix(1.0, 0.35, uReducedMotion);
  float t = uTime * m;

  vec3 p = aBase;
  float spanY = 20.0;
  float fall = mod(t * aParams.y + aParams.z * spanY, spanY);
  p.y = 10.0 - fall;

  float sway = sin(t * (0.48 + aParams.y * 0.22) + aParams.z * 25.0) * 1.15;
  // Integrated uWindOffset guarantees C1-continuous drift (never teleports when wind changes!)
  float driftX = mod(aBase.x + sway + uWindOffset * m + 20.0, 40.0) - 20.0;
  p.x = driftX;
  p.z += cos(t * 0.38 + aParams.z * 19.0) * 0.7;
  p.xy += uParallax * clamp((p.z + 10.0) / 18.0, 0.0, 1.0) * 0.35 * m;

  vec4 mvCenter = modelViewMatrix * vec4(p, 1.0);
  float depth = max(1.5, -mvCenter.z);

  float spin = t * (0.35 + fract(aParams.z * 7.3) * 0.7) * (aParams.z > 0.5 ? 1.0 : -1.0);
  float cs = cos(spin);
  float sn = sin(spin);
  vec2 rot = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs);
  mvCenter.xy += rot * aParams.x;

  gl_Position = projectionMatrix * mvCenter;
  vUv = uv;
  vColor = aColor;
  vGlyph = aParams.w;

  float edgeY = smoothstep(10.0, 7.2, p.y) * smoothstep(-10.0, -7.2, p.y);
  float twinkle = 0.68 + 0.32 * sin(t * 2.1 + aParams.z * 31.0);
  float depthFade = 1.0 - smoothstep(22.0, 38.0, depth);
  vAlpha = uOpacity * edgeY * depthFade * twinkle;
}
`;

const SNOW_FRAG = /* glsl */ `
uniform sampler2D uAtlas;
uniform vec2 uAtlasGrid;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vGlyph;

void main() {
  if (vAlpha < 0.008) discard;
  float idx = floor(mod(vGlyph + 0.5, uAtlasGrid.x * uAtlasGrid.y));
  float colIdx = mod(idx, uAtlasGrid.x);
  float rowIdx = floor(idx / uAtlasGrid.x);
  vec2 cell = 1.0 / uAtlasGrid;
  vec2 atlasUv = vec2(
    (colIdx + clamp(vUv.x, 0.01, 0.99)) * cell.x,
    (uAtlasGrid.y - 1.0 - rowIdx + clamp(vUv.y, 0.01, 0.99)) * cell.y
  );

  vec3 g = texture2D(uAtlas, atlasUv).rgb;
  vec3 col = vColor * (g.r * 1.15 + g.g * 0.7 + g.b * 0.34);
  float alpha = clamp(g.r + g.g * 0.68 + g.b * 0.4, 0.0, 1.0) * vAlpha;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

const BOKEH_SNOW_VERT = /* glsl */ `
attribute vec4 aFall; // x: size, y: fallSpeed, z: phase, w: swayAmp

uniform float uTime;
uniform float uWindOffset;
uniform float uPixelRatio;
uniform float uReducedMotion;
uniform vec2 uParallax;

varying float vAlpha;
varying float vTint;

void main() {
  float m = mix(1.0, 0.35, uReducedMotion);
  float t = uTime * m;

  vec3 p = position;
  float spanY = 26.0;
  p.y = 13.0 - mod(t * aFall.y + aFall.z * spanY, spanY);
  p.x = mod(position.x + sin(t * (0.35 + aFall.y * 0.18) + aFall.z * 21.0) * aFall.w + uWindOffset * m + 26.0, 52.0) - 26.0;
  p.xy += uParallax * 0.16 * m;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float depth = max(2.0, -mv.z);
  float edgeY = smoothstep(13.0, 9.2, p.y) * smoothstep(-13.0, -9.2, p.y);
  float shimmer = 0.62 + 0.38 * sin(t * 1.7 + aFall.z * 37.0);
  vAlpha = edgeY * shimmer * (1.0 - smoothstep(28.0, 48.0, depth));
  vTint = fract(aFall.z * 7.13);

  gl_PointSize = clamp(aFall.x * uPixelRatio * (22.0 / depth), 1.5, 16.0);
}
`;

const BOKEH_SNOW_FRAG = /* glsl */ `
uniform float uOpacity;
varying float vAlpha;
varying float vTint;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv) * 2.0;
  if (d > 1.0) discard;

  // Soft crystalline snow bokeh with delicate icy core glint
  float invD = 1.0 - d;
  float soft = invD * invD;
  float core = exp(-d * d * 10.0) * 0.65;
  float crossRay = (exp(-abs(uv.x) * 14.0) * exp(-abs(uv.y) * 4.5) + exp(-abs(uv.y) * 14.0) * exp(-abs(uv.x) * 4.5)) * 0.22;
  float alpha = (soft * 0.72 + core + crossRay * step(0.65, vTint)) * vAlpha * uOpacity;
  if (alpha < 0.008) discard;

  vec3 snowCol = vec3(0.95, 0.985, 1.0);
  vec3 iceCol = vec3(0.58, 0.85, 1.0);
  vec3 col = mix(snowCol, iceCol, step(0.72, vTint) * 0.62);
  gl_FragColor = vec4(col, alpha);
}
`;

export interface SnowfallHandle {
  farSnowMesh: THREE.Points;
  snowMesh: THREE.Mesh;
  starsMesh: THREE.Points;
  update: (time: number, snowOpacity: number, windOffset: number, starsOpacity: number) => void;
  setParallax: (x: number, y: number) => void;
  setPixelRatio: (dpr: number) => void;
  setReducedMotion: (reduced: boolean) => void;
  dispose: () => void;
}

/**
 * Generates a continuous multi-layer snowfall backdrop that runs smoothly on monotonic time:
 * 1. Deep twinkling starfield (renderOrder: -8)
 * 2. Continuous soft winter bokeh snowfall across full background (renderOrder: -6)
 * 3. Drifting D, G & 6-petal D/G rosette typography snowflakes (renderOrder: 2)
 */
export function createSnowfall(
  snowCount: number,
  starCount: number,
  atlasTexture: THREE.Texture
): SnowfallHandle {
  const rng = createSeededRandom(1225);
  const initialDpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 1, 2);

  // Layer 1: Continuous soft background bokeh snowfall (strictly device-aware count!)
  const farCount = Math.max(180, Math.floor(snowCount * 0.92));
  const farGeo = new THREE.BufferGeometry();
  const farPos = new Float32Array(farCount * 3);
  const farFall = new Float32Array(farCount * 4);
  for (let i = 0; i < farCount; i++) {
    farPos[i * 3] = (rng() - 0.5) * 50;
    farPos[i * 3 + 1] = (rng() - 0.5) * 26;
    farPos[i * 3 + 2] = -3 - rng() * 19;
    farFall[i * 4] = 2.6 + Math.pow(rng(), 2.0) * 6.8; // size
    farFall[i * 4 + 1] = 0.65 + rng() * 1.35; // fallSpeed
    farFall[i * 4 + 2] = rng(); // phase
    farFall[i * 4 + 3] = 0.65 + rng() * 1.25; // swayAmp
  }
  farGeo.setAttribute('position', new THREE.BufferAttribute(farPos, 3));
  farGeo.setAttribute('aFall', new THREE.BufferAttribute(farFall, 4));
  const farMat = new THREE.ShaderMaterial({
    vertexShader: BOKEH_SNOW_VERT,
    fragmentShader: BOKEH_SNOW_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.58 },
      uWindOffset: { value: 0 },
      uPixelRatio: { value: initialDpr },
      uReducedMotion: { value: 0 },
      uParallax: { value: new THREE.Vector2(0, 0) },
    },
  });
  const farSnowMesh = new THREE.Points(farGeo, farMat);
  farSnowMesh.renderOrder = -6;
  farSnowMesh.frustumCulled = false;

  // Layer 2: Crisp D, G & 6-petal D/G rosette typography snowflakes
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  geo.setAttribute('uv', quad.getAttribute('uv'));
  geo.instanceCount = snowCount;
  quad.dispose();

  const base = new Float32Array(snowCount * 3);
  const params = new Float32Array(snowCount * 4);
  const colors = new Float32Array(snowCount * 3);

  const snow = hexToRgb(DG_COLORS.snow);
  const ice = hexToRgb(DG_COLORS.glacierCyan);
  const borealis = hexToRgb(DG_COLORS.borealisTeal);

  for (let i = 0; i < snowCount; i++) {
    base[i * 3] = (rng() - 0.5) * 38;
    base[i * 3 + 1] = (rng() - 0.5) * 20;
    base[i * 3 + 2] = (rng() - 0.5) * 20 - 1;

    const r = rng();
    const isRosette = r > 0.66;
    const isIceFlake = r > 0.84;
    params[i * 4] = isRosette ? 0.18 + rng() * 0.28 : 0.09 + rng() * 0.15;
    params[i * 4 + 1] = 0.65 + rng() * 1.3;
    params[i * 4 + 2] = rng();
    // Strict DG typography: every snowflake is a D, G, or 6-petal D/G rosette!
    params[i * 4 + 3] = isRosette ? 7 : r < 0.33 ? 2 : 3;

    const c = isIceFlake ? ice : r < 0.08 ? borealis : snow;
    colors[i * 3] = c[0];
    colors[i * 3 + 1] = c[1];
    colors[i * 3 + 2] = c[2];
  }

  geo.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 3));
  geo.setAttribute('aParams', new THREE.InstancedBufferAttribute(params, 4));
  geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);

  const snowMat = new THREE.ShaderMaterial({
    vertexShader: SNOW_VERT,
    fragmentShader: SNOW_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uAtlas: { value: atlasTexture },
      uAtlasGrid: { value: new THREE.Vector2(ATLAS_GRID_COLS, ATLAS_GRID_ROWS) },
      uTime: { value: 0 },
      uOpacity: { value: 0.72 },
      uWindOffset: { value: 0 },
      uReducedMotion: { value: 0 },
      uParallax: { value: new THREE.Vector2(0, 0) },
    },
  });

  const snowMesh = new THREE.Mesh(geo, snowMat);
  snowMesh.renderOrder = 5;
  snowMesh.frustumCulled = false;

  // Deep sky twinkling starfield
  const starGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(starCount * 3);
  const sSize = new Float32Array(starCount);
  const sPhase = new Float32Array(starCount);

  for (let i = 0; i < starCount; i++) {
    sPos[i * 3] = (rng() - 0.5) * 60;
    sPos[i * 3 + 1] = (rng() - 0.28) * 32;
    sPos[i * 3 + 2] = -14 - rng() * 24;
    sSize[i] = 1.2 + Math.pow(rng(), 3) * 4.5;
    sPhase[i] = rng() * Math.PI * 2;
  }

  starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhase, 1));

  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.85 },
      uPixelRatio: { value: initialDpr },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vTwinkle;
      varying float vTint;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float sTw = max(0.0, sin(uTime * (0.9 + fract(aPhase) * 2.2) + aPhase));
        vTwinkle = 0.35 + 0.65 * (sTw * sTw);
        vTint = fract(aPhase * 3.17);
        gl_PointSize = clamp(aSize * uPixelRatio * (0.85 + vTwinkle * 0.45), 1.0, 18.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vTwinkle;
      varying float vTint;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        float core = exp(-d * d * 24.0);
        float rays = exp(-abs(uv.x) * 20.0) * exp(-abs(uv.y) * 5.0) + exp(-abs(uv.y) * 20.0) * exp(-abs(uv.x) * 5.0);
        float alpha = (core + rays * 0.28) * vTwinkle * uOpacity;
        if (alpha < 0.01) discard;
        vec3 col = mix(vec3(0.95, 0.985, 1.0), vec3(0.62, 0.87, 1.0), step(0.42, vTint));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const starsMesh = new THREE.Points(starGeo, starMat);
  starsMesh.renderOrder = -8;
  starsMesh.frustumCulled = false;

  return {
    farSnowMesh,
    snowMesh,
    starsMesh,
    update: (time, snowOpacity, windOffset, starsOpacity) => {
      const clampedSnow = Math.max(0, Math.min(1, snowOpacity));
      const clampedStars = Math.max(0, Math.min(1, starsOpacity));

      farSnowMesh.visible = clampedSnow > 0.004;
      snowMesh.visible = clampedSnow > 0.004;
      starsMesh.visible = clampedStars > 0.004;

      if (farSnowMesh.visible) {
        farMat.uniforms.uTime.value = time;
        farMat.uniforms.uOpacity.value = Math.min(0.68, clampedSnow * 0.8);
        farMat.uniforms.uWindOffset.value = windOffset * 0.72;
      }
      if (snowMesh.visible) {
        snowMat.uniforms.uTime.value = time;
        snowMat.uniforms.uOpacity.value = clampedSnow;
        snowMat.uniforms.uWindOffset.value = windOffset;
      }
      if (starsMesh.visible) {
        starMat.uniforms.uTime.value = time;
        starMat.uniforms.uOpacity.value = clampedStars;
      }
    },
    setParallax: (x, y) => {
      farMat.uniforms.uParallax.value.set(x, y);
      snowMat.uniforms.uParallax.value.set(x, y);
    },
    setPixelRatio: (dpr) => {
      farMat.uniforms.uPixelRatio.value = dpr;
      starMat.uniforms.uPixelRatio.value = dpr;
    },
    setReducedMotion: (reduced) => {
      farMat.uniforms.uReducedMotion.value = reduced ? 1 : 0;
      snowMat.uniforms.uReducedMotion.value = reduced ? 1 : 0;
    },
    dispose: () => {
      farGeo.dispose();
      farMat.dispose();
      geo.dispose();
      snowMat.dispose();
      starGeo.dispose();
      starMat.dispose();
    },
  };
}
