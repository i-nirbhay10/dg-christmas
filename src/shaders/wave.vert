attribute vec3 aOrigin;
attribute vec3 aColor;
attribute vec4 aMeta; // x: scale, y: rotZ, z: phase, w: glyphIndex

uniform float uTime;
uniform float uOpacity;
uniform float uWaveHeight;
uniform float uRadialPulse;
uniform float uReducedMotion;
uniform vec2 uParallax;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vGlyph;
varying float vCrest;
varying float vDepth;

void main() {
  float motionScale = mix(1.0, 0.28, uReducedMotion);
  float t = uTime * motionScale;

  vec3 p = aOrigin;

  // Multi-directional glacial Gerstner-inspired aurora waves
  float w1 = sin(p.x * 0.34 + p.z * 0.16 - t * 1.65) * 0.95;
  float w2 = cos(p.z * 0.42 - p.x * 0.22 + t * 1.25) * 0.62;
  float w3 = sin((p.x - p.z) * 0.28 + t * 0.95) * 0.42;

  // Concentric frozen ripple rings emanating from center
  float r = length(p.xz);
  float ripple = sin(r * 0.92 - t * 2.4) * exp(-r * 0.065) * 1.25 * uRadialPulse;

  float dispY = (w1 + w2 + w3 + ripple) * uWaveHeight;
  p.y += dispY;
  p.x += cos(p.x * 0.34 - t * 1.65) * 0.24 * uWaveHeight * motionScale;
  p.z += sin(p.z * 0.42 + t * 1.25) * 0.18 * uWaveHeight * motionScale;

  p.xy += uParallax * 0.35 * motionScale;

  vec4 mvCenter = modelViewMatrix * vec4(p, 1.0);
  float depthDist = max(1.0, -mvCenter.z);

  float crest = clamp((dispY + 1.55) / 3.1, 0.0, 1.0);
  float shimmer = 0.72 + 0.28 * sin(t * 2.8 + aMeta.z * 18.0 + r * 0.4);

  float spin = aMeta.y + sin(t * 0.7 + aMeta.z * 12.0) * 0.32 * motionScale;
  float cs = cos(spin);
  float sn = sin(spin);
  vec2 rotQuad = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs);

  float size = aMeta.x * (0.85 + crest * 0.62);
  mvCenter.xy += rotQuad * size;

  gl_Position = projectionMatrix * mvCenter;

  // Blend arctic sapphire trough -> borealis teal/ice cyan -> pure diamond snow crest
  vec3 deepArctic = vec3(0.08, 0.30, 0.54);
  vec3 glacierCyan = vec3(0.45, 0.84, 1.0);
  vec3 pureSnow = vec3(0.95, 0.985, 1.0);

  vec3 waveTint = mix(deepArctic, glacierCyan, smoothstep(0.28, 0.72, crest));
  waveTint = mix(waveTint, pureSnow, smoothstep(0.82, 1.0, crest) * 0.78);

  vColor = mix(aColor, waveTint, 0.66);
  vUv = uv;
  vGlyph = aMeta.w;
  vCrest = crest;
  vDepth = depthDist;

  float edgeFade = 1.0 - smoothstep(13.0, 21.5, r);
  float backFade = 1.0 - smoothstep(26.0, 48.0, depthDist);
  vAlpha = uOpacity * edgeFade * backFade * (0.38 + crest * 0.62) * shimmer;
}
