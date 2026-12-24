uniform float uTime;
uniform vec2 uCenter;
uniform vec3 uAccent;
uniform float uAuroraIntensity;
uniform float uWarmth;
uniform float uReducedMotion;
uniform float uTransitionFog;  // 0..1 luminous winter mist sweep during handoffs
uniform float uAuroraPulse;    // 0..1 aurora wave swell during handoffs
uniform float uFrostBloom;     // 0..1 crystalline edge shimmer during handoffs
uniform float uBeatPulse;      // 0..1 live musical kick pulse
uniform float uAudioEnergy;    // 0..1 overall track loudness

varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.05;
    a *= 0.5;
  }
  return v;
}

void main() {
  float t = uTime * mix(1.0, 0.25, uReducedMotion);
  vec2 uv = vUv;
  vec2 aspectUv = (uv - uCenter) * vec2(1.5, 1.0);
  float dist = length(aspectUv);

  // Luminous Arctic Twilight Sky -> Frosted Glacial Horizon
  vec3 arcticAbyss = vec3(0.027, 0.078, 0.133);    // #071422
  vec3 glacialNavy = vec3(0.055, 0.165, 0.275);    // #0E2A46
  vec3 frostHorizon = vec3(0.165, 0.365, 0.525);   // #2A5D86
  vec3 snowMist = vec3(0.76, 0.89, 0.98);          // #C2E3FA
  vec3 iceCyan = vec3(0.49, 0.83, 0.99);           // #7DD3FC
  vec3 borealisTeal = vec3(0.37, 0.92, 0.83);      // #5EEAD4
  vec3 auroraViolet = vec3(0.60, 0.67, 0.98);      // #99ABFA

  // Vertical arctic sky gradient with misty lower snow glow
  float skyGrad = smoothstep(0.95, 0.08, uv.y);
  vec3 col = mix(arcticAbyss, glacialNavy, skyGrad * 0.92);
  col = mix(col, frostHorizon, smoothstep(0.55, 0.0, uv.y) * 0.72);

  // Full Arctic Moon & crisp icy moondog halo in upper right twilight sky
  vec2 moonPos = vec2(0.76, 0.76) + (uCenter - 0.5) * 0.12;
  float moonDist = length((uv - moonPos) * vec2(1.65, 1.0));
  float moonDisc = smoothstep(0.048, 0.040, moonDist);
  float moonHalo = exp(-moonDist * moonDist * 26.0) * (0.38 + uBeatPulse * 0.24);
  float iceRing = exp(-pow(moonDist - 0.17 - uBeatPulse * 0.012, 2.0) * 260.0) * (0.16 + uBeatPulse * 0.18); // glacial halo pulses on beat
  col += snowMist * (moonDisc * 0.72 + moonHalo + iceRing);

  // Shimmering Aurora Borealis curtains undulating softly across upper sky
  float waveA = sin(uv.x * 5.8 + t * 0.24 + fbm(vec2(uv.x * 3.0, uv.y * 2.0 + t * 0.08)) * 2.6);
  float waveB = cos(uv.x * 4.1 - t * 0.19 + uv.y * 2.8);
  float auroraMask = smoothstep(0.24, 0.78, uv.y) * smoothstep(1.04, 0.42, uv.y);
  float auroraCurtain = pow(max(0.0, 0.5 + 0.5 * waveA * waveB), 2.1) * auroraMask;
  vec3 auroraCol = mix(borealisTeal, iceCyan, smoothstep(0.2, 0.8, uv.x));
  auroraCol = mix(auroraCol, auroraViolet, 0.28 * sin(uv.x * 3.5 + t * 0.2) + 0.28);
  auroraCol = mix(auroraCol, uAccent, 0.2);
  col += auroraCol * auroraCurtain * (0.22 * uAuroraIntensity + 0.16 * uAuroraPulse + 0.24 * uAudioEnergy);

  // Subtle aurora-inspired diagonal light ribbon sweeping across sky during transitions
  if (uAuroraPulse > 0.005) {
    float sweep = sin(uv.x * 3.4 - uv.y * 1.9 + t * 0.55) * 0.5 + 0.5;
    float sweepBand = pow(sweep, 4.0) * smoothstep(0.05, 0.55, uv.y) * smoothstep(0.98, 0.45, uv.y);
    col += mix(borealisTeal, iceCyan, sweep) * sweepBand * 0.12 * uAuroraPulse;
  }

  // Volumetric diamond-frost hero spotlight behind center formation
  float heroGlow = exp(-dist * dist * 2.8);
  col += mix(iceCyan, snowMist, 0.45 + 0.3 * uWarmth) * heroGlow * (0.14 + 0.08 * uWarmth);

  // Crisp diagonal arctic sky light shafts
  float shaftCoord = aspectUv.x * 1.9 + aspectUv.y * 0.55;
  float shafts = pow(max(0.0, sin(shaftCoord * 4.2 + t * 0.16) * 0.5 + 0.5), 4.5);
  float shaftMask = smoothstep(1.1, 0.18, dist) * smoothstep(0.05, 0.75, uv.y);
  col += snowMist * shafts * shaftMask * 0.065 * uAuroraIntensity;

  // Soft undulating snowy winter hills glowing along lower horizon
  float hillBack = 0.145 + sin(uv.x * 4.8 + 0.5) * 0.025 + fbm(vec2(uv.x * 6.0, 1.2)) * 0.025;
  float hillFront = 0.095 + cos(uv.x * 6.2 - 0.8) * 0.022 + fbm(vec2(uv.x * 8.0, 3.4)) * 0.018;
  float maskBack = smoothstep(hillBack + 0.018, hillBack - 0.012, uv.y);
  float maskFront = smoothstep(hillFront + 0.014, hillFront - 0.01, uv.y);
  float ridgeBack = exp(-pow(uv.y - hillBack, 2.0) * 1800.0) * 0.22;
  float ridgeFront = exp(-pow(uv.y - hillFront, 2.0) * 2200.0) * 0.3;

  col = mix(col, mix(glacialNavy, frostHorizon, 0.72), maskBack * 0.55);
  col = mix(col, mix(frostHorizon, snowMist, 0.36), maskFront * 0.58);
  col += snowMist * (ridgeBack + ridgeFront);

  // Delicate icy crystalline frost pattern creeping inward along viewport edges
  float edgeDist = length((uv - 0.5) * vec2(1.15, 1.12));
  float frostMask = smoothstep(0.46 - uFrostBloom * 0.08, 0.84, edgeDist);
  float crystalNoise = fbm(uv * 16.0 + vec2(fbm(uv * 9.0) * 1.4));
  float veins = pow(max(0.0, 1.0 - abs(crystalNoise - 0.5) * 4.2), 3.0);
  float frostGlow = frostMask * (veins * (0.22 + uFrostBloom * 0.24 + uBeatPulse * 0.18) + crystalNoise * (0.08 + uFrostBloom * 0.06));
  col += mix(iceCyan, snowMist, 0.65) * frostGlow;

  // Soft luminous winter mist veil gliding across during scene transitions (never fades to black)
  if (uTransitionFog > 0.004) {
    float fogNoise = fbm(vec2(uv.x * 3.8 + t * 0.22, uv.y * 2.4 - t * 0.08));
    float mistBand = smoothstep(0.0, 0.65, 1.0 - abs(uv.y - 0.44) * 1.55);
    col = mix(col, mix(frostHorizon, snowMist, 0.48), mistBand * fogNoise * 0.22 * uTransitionFog);
  }

  // Soft outer winter vignette + anti-banding dither
  float vignette = smoothstep(1.62, 0.48, length((uv - 0.5) * vec2(1.15, 1.05)));
  col *= mix(0.62, 1.0, vignette);
  col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) * 0.004;

  gl_FragColor = vec4(col, 1.0);
}
