// The post pass's GLSL (section 11.1/11.2), split out of post-pass.ts so
// that file stays JS/orchestration and this stays verbatim shader source.

// Section 11.1, verbatim.
export const POST_VERTEX = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

// Section 11.2, verbatim.
export const POST_FRAGMENT = /* glsl */ `
  uniform sampler2D uScene;
  uniform vec2 uRes;
  uniform float uPr;
  uniform vec2 uInk;
  uniform vec3 uTop;
  uniform vec3 uFoot;
  uniform vec3 uLine;
  uniform vec3 uGlow;
  uniform vec2 uMaskBox;
  uniform float uMaskAmount;
  uniform float uClipY;
  uniform float uFillGain;
  uniform float uEdge;
  uniform float uInnerEdge;
  uniform float uSheen;
  uniform float uFillIn;

  vec4 fetch(vec2 px) {
    return texture2D(uScene, clamp(px, vec2(0.5), uRes - 0.5) / uRes);
  }

  struct Px { float a; float raw; float tone; float shade; float light; float z; };
  Px decode(vec4 s) {
    Px o;
    o.a = clamp(s.a, 0.0, 1.0);
    o.raw = o.a;
    o.light = s.g;
    float ia = 1.0 / max(s.a, 1e-3);
    float r = s.r * ia;
    o.tone = step(3.5, r);
    r -= 4.0 * o.tone;
    float wall = step(1.5, r);
    o.shade = clamp(r - 2.0 * wall, 0.0, 1.0);
    o.z = s.b * ia;
    o.a *= 1.0 - wall;
    return o;
  }

  float empty(vec2 p, vec2 dir) {
    return (1.0 - decode(fetch(p + dir)).a)
      * (1.0 - decode(fetch(p + 2.0 * dir)).a)
      * (1.0 - decode(fetch(p + 3.0 * dir)).a);
  }
  float silhouette(vec2 p, float w) {
    return max(max(empty(p, vec2(w, 0.0)), empty(p, vec2(-w, 0.0))),
      max(empty(p, vec2(0.0, w)), empty(p, vec2(0.0, -w))));
  }

  float crease(Px c, vec2 p, vec2 dir) {
    Px n = decode(fetch(p + dir));
    if (n.a < 0.5) return 0.0;
    Px m = decode(fetch(p - dir));
    float back = m.a < 0.5 ? 0.0 : c.z - m.z;
    float dz = ((n.z - c.z) - max(back, 0.0)) / max(c.z, 1.0);
    float byDepth = smoothstep(0.008, 0.016, dz);
    float byTone = abs(c.tone - n.tone) * step(c.tone, n.tone);
    return max(byDepth, byTone);
  }

  void main() {
    vec2 p = gl_FragCoord.xy;
    Px c = decode(fetch(p));

    float g = clamp((p.y - uInk.y) / max(uInk.x - uInk.y, 1.0), 0.0, 1.0);
    float down = 1.0 - g;
    float k1 = smoothstep(0.0, 0.44, down);
    vec3 fillCol = mix(uTop, uFoot, k1);
    float fillA = mix(mix(0.085, 0.045, k1), mix(0.2, 0.1, k1), c.tone);
    fillA = mix(fillA, fillA * mix(0.33, 0.32, c.tone), smoothstep(0.44, 0.92, down));
    fillA *= uFillGain * mix(0.5, 1.0, smoothstep(0.3, 0.6, c.shade)) * c.a
      * mix(0.3, 1.0, uFillIn);
    vec3 col = fillCol * fillA;
    float alpha = fillA;

    #if STYLE == 2
      float sh = uSheen * smoothstep(0.55, 1.0, g) * c.a * mix(0.6, 1.0, c.tone);
      col = col * (1.0 - sh) + vec3(1.0) * sh;
      alpha = alpha + sh * (1.0 - alpha);
    #endif

    float edgeA = mix(0.5, 1.0, c.tone) * mix(0.65, 1.0, g);
    float sil = silhouette(p, 1.5 * uPr) * c.a;
    float stroke = sil * uEdge * edgeA;
    float lineMask = sil;
    #if STYLE == 1
      if (c.a > 0.5) {
        float w = uPr;
        float cr = max(max(crease(c, p, vec2(w, 0.0)), crease(c, p, vec2(-w, 0.0))),
          max(crease(c, p, vec2(0.0, w)), crease(c, p, vec2(0.0, -w))));
        cr *= 1.0 - sil;
        stroke = max(stroke, cr * uInnerEdge * edgeA);
        lineMask = max(lineMask, cr);
      }
    #endif
    col = col * (1.0 - stroke) + uLine * stroke;
    alpha = alpha + stroke * (1.0 - alpha);

    float lw = c.raw < 0.1 ? 1.0 : 0.0;
    if (c.a > 0.02) {
      lw = lineMask;
      if (c.light > 0.01) {
        lw = max(lw, silhouette(p, 2.0 * uPr));
        lw = max(lw, 0.3 * silhouette(p, 5.0 * uPr));
      }
    }
    float lit = clamp(c.light * lw * 2.4, 0.0, 1.0);
    col = col * (1.0 - lit) + uGlow * lit;
    alpha = alpha + lit * (1.0 - alpha);

    float maskRel = (uMaskBox.x - p.y) / max(uMaskBox.x - uMaskBox.y, 1.0);
    float maskA = mix(1.0, mix(1.0, 0.35, clamp((maskRel - 0.62) / 0.38, 0.0, 1.0)), uMaskAmount);
    maskA *= 1.0 - uMaskAmount * (1.0 - step(uClipY, p.y));
    gl_FragColor = vec4(col, alpha) * maskA;
  }
`
