uniform sampler2D uAtlas;
uniform vec2 uAtlasGrid; // (4.0, 2.0) => 8 crisp D/G glyph variations
uniform float uGlowIntensity;
uniform vec3 uFogColor;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vGlyph;
varying float vSparkle;
varying float vDepth;
varying float vRole;
varying float vTransition;

void main() {
  if (vAlpha < 0.006) discard;

  float idx = floor(mod(vGlyph + 0.5, uAtlasGrid.x * uAtlasGrid.y));
  float colIdx = mod(idx, uAtlasGrid.x);
  float rowIdx = floor(idx / uAtlasGrid.x);

  // Flip row index so row 0 is top of canvas texture
  vec2 cellSize = 1.0 / uAtlasGrid;
  vec2 atlasUv = vec2(
    (colIdx + clamp(vUv.x, 0.01, 0.99)) * cellSize.x,
    (uAtlasGrid.y - 1.0 - rowIdx + clamp(vUv.y, 0.01, 0.99)) * cellSize.y
  );

  // R = razor-sharp glyph core, G = tight inner frost halo, B = wide crystalline aura
  vec3 glyph = texture2D(uAtlas, atlasUv).rgb;
  float core = glyph.r;
  float midGlow = glyph.g;
  float wideGlow = glyph.b;

  float sparkleBoost = max(0.0, vSparkle - 0.62);
  float roleGlow = vRole > 1.5 && vRole < 2.5 ? 1.55 : (vRole > 0.8 && vRole < 1.5 ? 1.32 : 1.0);

  // Preserve rich true object hues (reds, evergreens, golds) with a warm-ivory core sparkle
  // Only blend subtle icy aurora edge tint during active transition wind sweeps
  vec3 auroraEdge = vec3(0.55, 0.88, 1.0);
  vec3 hotCoreColor = mix(vColor, vec3(1.0, 0.98, 0.92), clamp(0.28 + sparkleBoost * 0.48, 0.0, 0.82));
  vec3 trailTint = mix(vColor, auroraEdge, vTransition * 0.22);
  float trailBoost = 1.0 + vTransition * 0.36;
  vec3 finalColor =
    hotCoreColor * core * (1.28 + sparkleBoost * 0.5) +
    trailTint * midGlow * 0.78 * uGlowIntensity * roleGlow * trailBoost +
    mix(trailTint, vColor, 0.65) * wideGlow * 0.28 * uGlowIntensity * roleGlow * (1.0 + vTransition * 0.45);

  float energy = clamp(core * 1.12 + midGlow * 0.65 + wideGlow * 0.36, 0.0, 1.0);
  float alpha = energy * vAlpha;

  if (alpha < 0.008) discard;

  // Soft glacial mist haze blending distant particles into the snowy horizon
  float fogFactor = smoothstep(22.0, 50.0, vDepth) * 0.52;
  finalColor = mix(finalColor, uFogColor, fogFactor);

  gl_FragColor = vec4(finalColor, alpha);
}
