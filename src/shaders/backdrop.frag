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

// Ultra-fast single-pass trigonometric wave (eliminates dependent nested sin/cos chains!)
float fastWaveNoise(vec2 p) {
  return 0.5 + 0.25 * sin(p.x * 1.7 + p.y * 0.9) + 0.25 * cos(p.y * 2.1 - p.x * 1.1);
}

void main() {
  float t = uTime * mix(1.0, 0.25, uReducedMotion);
  vec2 uv = vUv;
  vec2 aspectUv = (uv - uCenter) * vec2(1.5, 1.0);
  float distSq = dot(aspectUv, aspectUv);

  // Luminous Arctic Twilight Sky -> Frosted Glacial Horizon
  vec3 arcticAbyss = vec3(0.027, 0.078, 0.133);    // #071422
  vec3 glacialNavy = vec3(0.055, 0.165, 0.275);    // #0E2A46
  vec3 frostHorizon = vec3(0.165, 0.365, 0.525);   // #2A5D86
  vec3 snowMist = vec3(0.76, 0.89, 0.98);          // #C2E3FA
  vec3 iceCyan = vec3(0.49, 0.83, 0.99);           // #7DD3FC
  vec3 borealisTeal = vec3(0.37, 0.92, 0.83);      // #5EEAD4
  vec3 auroraViolet = vec3(0.60, 0.67, 0.98);      // #99ABFA

  float skyGrad = smoothstep(0.95, 0.08, uv.y);
  vec3 col = mix(arcticAbyss, glacialNavy, skyGrad * 0.92);
  col = mix(col, frostHorizon, smoothstep(0.55, 0.0, uv.y) * 0.72);

  // Full Arctic Moon & crisp icy moondog halo (skip math outside moon region!)
  if (uv.x > 0.48 && uv.y > 0.45) {
    vec2 moonPos = vec2(0.76, 0.76) + (uCenter - 0.5) * 0.12;
    float moonDist = length((uv - moonPos) * vec2(1.65, 1.0));
    if (moonDist < 0.42) {
      float moonDisc = smoothstep(0.048, 0.040, moonDist);
      float moonHalo = exp(-moonDist * moonDist * 26.0) * (0.38 + uBeatPulse * 0.24);
      float ringDelta = moonDist - 0.17 - uBeatPulse * 0.012;
      float iceRing = exp(-(ringDelta * ringDelta) * 260.0) * (0.16 + uBeatPulse * 0.18);
      col += snowMist * (moonDisc * 0.72 + moonHalo + iceRing);
    }
  }

  // Fast shimmering Aurora Borealis curtains undulating softly across upper sky
  if (uv.y > 0.22 && uv.y < 1.02) {
    float waveA = sin(uv.x * 5.8 + t * 0.24 + fastWaveNoise(vec2(uv.x * 3.0, uv.y * 2.0 + t * 0.08)) * 2.2);
    float waveB = cos(uv.x * 4.1 - t * 0.19 + uv.y * 2.8);
    float auroraMask = smoothstep(0.24, 0.78, uv.y) * smoothstep(1.04, 0.42, uv.y);
    float aBase = max(0.0, 0.5 + 0.5 * waveA * waveB);
    float auroraCurtain = aBase * aBase * auroraMask;
    vec3 auroraCol = mix(borealisTeal, iceCyan, smoothstep(0.2, 0.8, uv.x));
    auroraCol = mix(auroraCol, auroraViolet, 0.28 * sin(uv.x * 3.5 + t * 0.2) + 0.28);
    auroraCol = mix(auroraCol, uAccent, 0.2);
    col += auroraCol * auroraCurtain * (0.22 * uAuroraIntensity + 0.16 * uAuroraPulse + 0.24 * uAudioEnergy);
  }

  // Sweeping aurora ribbon during transitions
  if (uAuroraPulse > 0.008 && uv.y > 0.05 && uv.y < 0.98) {
    float sweep = sin(uv.x * 3.4 - uv.y * 1.9 + t * 0.55) * 0.5 + 0.5;
    float s2 = sweep * sweep;
    float sweepBand = (s2 * s2) * smoothstep(0.05, 0.55, uv.y) * smoothstep(0.98, 0.45, uv.y);
    col += mix(borealisTeal, iceCyan, sweep) * sweepBand * 0.12 * uAuroraPulse;
  }

  // Volumetric diamond-frost hero spotlight
  float heroGlow = exp(-distSq * 2.8);
  col += mix(iceCyan, snowMist, 0.45 + 0.3 * uWarmth) * heroGlow * (0.14 + 0.08 * uWarmth);

  // Crisp diagonal arctic sky light shafts
  if (distSq < 1.21 && uv.y > 0.05) {
    float shaftCoord = aspectUv.x * 1.9 + aspectUv.y * 0.55;
    float sh = sin(shaftCoord * 4.2 + t * 0.16) * 0.5 + 0.5;
    float sh2 = sh * sh;
    float shafts = sh2 * sh2;
    float shaftMask = smoothstep(1.21, 0.04, distSq) * smoothstep(0.05, 0.75, uv.y);
    col += snowMist * shafts * shaftMask * 0.065 * uAuroraIntensity;
  }

  // Soft undulating snowy winter hills glowing along lower horizon (skip on upper 78% of screen!)
  if (uv.y < 0.22) {
    float hillBack = 0.145 + sin(uv.x * 4.8 + 0.5) * 0.025 + sin(uv.x * 11.2 + 1.2) * 0.011;
    float hillFront = 0.095 + cos(uv.x * 6.2 - 0.8) * 0.022 + cos(uv.x * 14.0 - 0.4) * 0.009;
    float maskBack = smoothstep(hillBack + 0.018, hillBack - 0.012, uv.y);
    float maskFront = smoothstep(hillFront + 0.014, hillFront - 0.01, uv.y);
    float hB = uv.y - hillBack;
    float hF = uv.y - hillFront;
    float ridgeBack = exp(-(hB * hB) * 1800.0) * 0.22;
    float ridgeFront = exp(-(hF * hF) * 2200.0) * 0.3;

    col = mix(col, mix(glacialNavy, frostHorizon, 0.72), maskBack * 0.55);
    col = mix(col, mix(frostHorizon, snowMist, 0.36), maskFront * 0.58);
    col += snowMist * (ridgeBack + ridgeFront);
  }

  // Fast crystalline frost pattern creeping along outer viewport edges
  float edgeDist = length((uv - 0.5) * vec2(1.15, 1.12));
  float frostMask = smoothstep(0.46 - uFrostBloom * 0.08, 0.84, edgeDist);
  if (frostMask > 0.005) {
    float c1 = fastWaveNoise(uv * 11.0);
    float c2 = fastWaveNoise(uv * 19.0 + vec2(c1 * 1.6));
    float vBase = max(0.0, 1.0 - abs(c2 - 0.5) * 4.0);
    float veins = vBase * vBase * vBase;
    float frostGlow = frostMask * (veins * (0.2 + uFrostBloom * 0.24 + uBeatPulse * 0.16) + c1 * 0.07);
    col += mix(iceCyan, snowMist, 0.65) * frostGlow;
  }

  // Soft luminous winter mist veil gliding across during scene transitions
  if (uTransitionFog > 0.008) {
    float fogTex = fastWaveNoise(vec2(uv.x * 4.0 + t * 0.22, uv.y * 2.4 - t * 0.08));
    float mistBand = smoothstep(0.0, 0.65, 1.0 - abs(uv.y - 0.44) * 1.55);
    col = mix(col, mix(frostHorizon, snowMist, 0.48), mistBand * fogTex * 0.22 * uTransitionFog);
  }

  float vignette = smoothstep(1.62, 0.48, edgeDist);
  col *= mix(0.62, 1.0, vignette);

  gl_FragColor = vec4(col, 1.0);
}
