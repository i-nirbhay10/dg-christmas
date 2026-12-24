uniform sampler2D uAtlas;
uniform vec2 uAtlasGrid;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vGlyph;
varying float vCrest;
varying float vDepth;

void main() {
  if (vAlpha < 0.008) discard;

  float idx = floor(mod(vGlyph + 0.5, uAtlasGrid.x * uAtlasGrid.y));
  float colIdx = mod(idx, uAtlasGrid.x);
  float rowIdx = floor(idx / uAtlasGrid.x);
  vec2 cellSize = 1.0 / uAtlasGrid;

  vec2 atlasUv = vec2(
    (colIdx + clamp(vUv.x, 0.01, 0.99)) * cellSize.x,
    (uAtlasGrid.y - 1.0 - rowIdx + clamp(vUv.y, 0.01, 0.99)) * cellSize.y
  );

  vec3 glyph = texture2D(uAtlas, atlasUv).rgb;
  float core = glyph.r;
  float mid = glyph.g;
  float wide = glyph.b;

  vec3 hot = mix(vColor, vec3(0.95, 0.99, 1.0), vCrest * 0.56);
  vec3 color = hot * core * (1.24 + vCrest * 0.52) + vColor * mid * 0.72 + vec3(0.62, 0.88, 1.0) * wide * 0.28;
  float alpha = clamp(core + mid * 0.6 + wide * 0.34, 0.0, 1.0) * vAlpha;

  if (alpha < 0.008) discard;
  gl_FragColor = vec4(color, alpha);
}
