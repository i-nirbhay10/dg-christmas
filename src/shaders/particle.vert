attribute vec3 aPosA;
attribute vec3 aPosB;
attribute vec3 aColorA;
attribute vec3 aColorB;
attribute vec4 aMetaA; // x: scale, y: rotZ, z: opacity, w: glyphIndex
attribute vec4 aMetaB;
attribute vec4 aSeed;  // x: phase, y: staggerDelay, z: twinkleSpeed, w: role (0=base, 1=light/ornament, 2=star, 3=trail)

uniform float uTime;
uniform float uMorph;
uniform float uMorphSpread;
uniform float uSwirlAmp;
uniform float uAmbientAmp;
uniform float uGlobalAlpha;
uniform float uSizeScale;
uniform float uExplode;
uniform vec3 uExplodeCenter;
uniform float uWaveAmp;
uniform float uDynamicBlend;
uniform float uReducedMotion;
uniform float uTransitionEnergy; // 0..1 smooth bell curve peaking mid-handoff
uniform vec2 uFlowDir;           // directional winter breeze carrying particles into next scene
uniform float uBeatPulse;        // 0..1 real-time musical beat kick impulse
uniform float uAudioHigh;        // 0..1 sleigh-bell / high-frequency sparkle
uniform vec2 uParallax;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vGlyph;
varying float vSparkle;
varying float vDepth;
varying float vRole;
varying float vTransition;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

vec3 swirlOffset(vec3 p, float t, float seed, float amp) {
  float envelope = sin(t * 3.14159265);
  float angle = envelope * (1.2 + seed * 2.2) * (seed > 0.5 ? 1.0 : -1.0);
  float s = sin(angle);
  float c = cos(angle);
  vec2 rotXZ = mat2(c, -s, s, c) * p.xz;
  float radialPush = envelope * amp * (0.35 + seed * 0.9);
  float lift = envelope * sin(seed * 24.0 + t * 5.0) * amp * 0.45;
  vec3 dir = normalize(p + vec3(0.0001, 0.0002, 0.0001));
  return (vec3(rotXZ.x, p.y, rotXZ.y) - p) * 0.55 + dir * radialPush + vec3(0.0, lift, 0.0);
}

void main() {
  float motionScale = mix(1.0, 0.25, uReducedMotion);
  float stagger = aSeed.y * uMorphSpread;
  float denom = max(0.001, 1.0 - uMorphSpread);
  float localT = clamp((uMorph - stagger) / denom, 0.0, 1.0);
  float easedT = localT * localT * localT * (localT * (localT * 6.0 - 15.0) + 10.0);

  vec3 pos = mix(aPosA, aPosB, easedT);
  vec3 col = mix(aColorA, aColorB, easedT);
  vec4 meta = mix(aMetaA, aMetaB, easedT);

  // Living swirl arc during morph transitions
  if (uMorph > 0.001 && uMorph < 0.999 && uSwirlAmp > 0.001) {
    pos += swirlOffset(pos, easedT, aSeed.x, uSwirlAmp * motionScale);
  }

  // Organic wind-ribbon flow & curling turbulence bridging adjacent scenes
  float transEnv = clamp(uTransitionEnergy, 0.0, 1.0) * motionScale;
  if (transEnv > 0.001) {
    float phSeed = aSeed.x * 6.2831853;
    float driftWave = sin(pos.y * 0.58 + uTime * 2.1 + phSeed) * cos(pos.x * 0.42 - uTime * 1.45);
    float windStrength = transEnv * (0.35 + aSeed.y * 0.85);
    pos.xy += uFlowDir * windStrength * 1.18;
    pos.x += driftWave * transEnv * 0.55;
    pos.y += sin(pos.x * 0.52 + uTime * 1.85 + phSeed * 1.4) * transEnv * 0.42;
    pos.z += cos(pos.y * 0.48 - uTime * 1.35 + phSeed) * transEnv * 0.48;
  }

  // Gentle breathing ambient drift
  float ph = aSeed.x * 6.2831853;
  float driftSpeed = 0.75 + aSeed.z * 0.45;
  pos.x += sin(uTime * driftSpeed + ph + pos.y * 0.35) * uAmbientAmp * motionScale;
  pos.y += cos(uTime * (driftSpeed * 0.85) + ph * 1.3 + pos.x * 0.25) * uAmbientAmp * 0.85 * motionScale;
  pos.z += sin(uTime * 0.6 + ph * 1.7) * uAmbientAmp * 0.65 * motionScale;

  // Optional harmonic wave ripple
  if (uWaveAmp > 0.001) {
    float wave = sin(pos.x * 0.48 - uTime * 1.45) * 0.65 + cos(pos.z * 0.42 + uTime * 1.05) * 0.35;
    pos.y += wave * uWaveAmp * motionScale;
  }

  // Optional particle explosion burst
  if (uExplode > 0.001) {
    vec3 outDir = pos - uExplodeCenter;
    float dist = length(outDir);
    vec3 safeDir = dist > 0.001 ? outDir / dist : vec3(0.0, 1.0, 0.0);
    float randSpeed = 0.4 + hash11(aSeed.x * 91.7 + aSeed.y * 37.3) * 1.6;
    vec3 jitter = vec3(
      sin(aSeed.x * 73.1),
      cos(aSeed.y * 59.7),
      sin(aSeed.z * 41.3)
    ) * 0.45;
    pos += (safeDir + jitter) * uExplode * randSpeed * 5.8 * motionScale;
    pos.y -= uExplode * uExplode * 1.9 * motionScale;
  }

  // Subtle depth-based pointer parallax
  float depthParallax = clamp((pos.z + 6.0) / 14.0, 0.0, 1.2);
  pos.xy += uParallax * depthParallax * 0.32 * motionScale;

  vec4 mvCenter = modelViewMatrix * vec4(pos, 1.0);
  float depthDist = max(1.0, -mvCenter.z);

  // Twinkle & shimmer
  float tw = sin(uTime * (1.8 + aSeed.z * 3.4) + ph * 3.1);
  float twinkle = 0.72 + 0.28 * tw;
  if (aSeed.w > 0.8 && aSeed.w < 1.5) {
    float twL = max(0.0, sin(uTime * (2.6 + aSeed.z * 2.5) + ph * 7.0));
    twinkle = 0.52 + 0.68 * (twL * twL);
  } else if (aSeed.w >= 1.5 && aSeed.w < 2.5) {
    twinkle = 0.85 + 0.55 * sin(uTime * 4.2 + ph * 5.0);
  }

  // Subtle crystalline spin acceleration during transitions
  float spin = meta.y + sin(uTime * (0.35 + aSeed.z * 0.35) + ph) * (0.14 + transEnv * 0.45) * motionScale;
  float cs = cos(spin);
  float sn = sin(spin);
  vec2 localQuad = position.xy;
  vec2 rotated = vec2(localQuad.x * cs - localQuad.y * sn, localQuad.x * sn + localQuad.y * cs);

  float pulseScale = 1.0 + (aSeed.w > 0.8 ? 0.16 * (twinkle - 0.8) : 0.0) + uBeatPulse * (aSeed.w > 0.8 ? 0.16 : 0.08);
  float glyphSize = meta.x * uSizeScale * pulseScale;
  // Smooth C2 size bloom envelope during morph transitions (zero threshold snap)
  float morphBoost = 1.0 + sin(easedT * 3.14159265) * 0.11 * smoothstep(0.0, 0.75, uSwirlAmp) + transEnv * 0.08;
  mvCenter.xy += rotated * glyphSize * morphBoost;

  gl_Position = projectionMatrix * mvCenter;

  vUv = uv;
  vColor = col;
  // Briefly shimmer a subset of transitioning D/G particles into 6-petal D/G snowflake rosettes
  float baseGlyph = easedT < 0.5 ? aMetaA.w : aMetaB.w;
  bool glintFlake = transEnv > 0.32 && aSeed.x > 0.84;
  vGlyph = glintFlake ? 7.0 : baseGlyph;
  vRole = aSeed.w;
  vSparkle = twinkle + transEnv * 0.35 + uBeatPulse * 0.42 + uAudioHigh * 0.32;
  vDepth = depthDist;
  vTransition = transEnv;

  float nearFade = smoothstep(1.2, 3.2, depthDist);
  float farFade = 1.0 - smoothstep(32.0, 56.0, depthDist);
  float explodeFade = 1.0 - smoothstep(0.55, 1.0, uExplode) * 0.65;
  vAlpha = meta.z * uGlobalAlpha * nearFade * farFade * explodeFade * (0.78 + 0.22 * twinkle);
}

