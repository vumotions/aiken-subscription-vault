"use client";

import { useEffect, useRef } from "react";

/**
 * Hero backdrop — volumetric smoke rendered on the GPU.
 *
 * An SVG `feTurbulence` can only ever be a flat noise sheet: no depth, no
 * lighting, so it reads as grey wash. This is the real thing — domain-warped
 * 3D fbm sampled per pixel, shaded by the density gradient against a key
 * light, which is what gives the billows an interior and a lit edge.
 */
export function VaultSmoke() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: false });
    if (!gl) return;

    const vert = `
      attribute vec2 p;
      void main() { gl_Position = vec4(p, 0.0, 1.0); }
    `;

    const frag = `
      precision highp float;
      uniform vec2 uRes;
      uniform float uTime;

      // --- value noise + fbm -------------------------------------------------
      vec3 hash3(vec3 p) {
        p = vec3(dot(p, vec3(127.1, 311.7, 74.7)),
                 dot(p, vec3(269.5, 183.3, 246.1)),
                 dot(p, vec3(113.5, 271.9, 124.6)));
        return fract(sin(p) * 43758.5453123);
      }

      float noise(vec3 x) {
        vec3 i = floor(x), f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        float n000 = dot(hash3(i + vec3(0,0,0)) - 0.5, vec3(1.0));
        float n100 = dot(hash3(i + vec3(1,0,0)) - 0.5, vec3(1.0));
        float n010 = dot(hash3(i + vec3(0,1,0)) - 0.5, vec3(1.0));
        float n110 = dot(hash3(i + vec3(1,1,0)) - 0.5, vec3(1.0));
        float n001 = dot(hash3(i + vec3(0,0,1)) - 0.5, vec3(1.0));
        float n101 = dot(hash3(i + vec3(1,0,1)) - 0.5, vec3(1.0));
        float n011 = dot(hash3(i + vec3(0,1,1)) - 0.5, vec3(1.0));
        float n111 = dot(hash3(i + vec3(1,1,1)) - 0.5, vec3(1.0));
        return mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
                   mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
      }

      float fbm(vec3 p) {
        float a = 0.5, s = 0.0;
        for (int i = 0; i < 5; i++) {
          s += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return s;
      }

      // Density field: fbm warped by another fbm — the warp is what turns
      // noise into something that curls like smoke instead of tiling like fog.
      float density(vec2 uv, float t) {
        vec3 q = vec3(uv * 2.4, t * 0.045);
        vec3 w = vec3(fbm(q + 11.3), fbm(q + 27.1), fbm(q + 41.7));
        float d = fbm(q + 1.9 * w + vec3(0.0, -t * 0.03, 0.0));
        return d;
      }

      void main() {
        vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
        float t = uTime;

        float d = density(uv, t);
        // Lift into 0..1 and push contrast so billows have an edge.
        float m = smoothstep(0.02, 0.42, d + 0.18);

        // Shade by the density gradient against a high key light — this is the
        // step that makes it look volumetric instead of painted.
        float e = 0.012;
        float dx = density(uv + vec2(e, 0.0), t) - density(uv - vec2(e, 0.0), t);
        float dy = density(uv + vec2(0.0, e), t) - density(uv - vec2(0.0, e), t);
        vec3 n = normalize(vec3(-dx, -dy, 0.22));
        vec3 L = normalize(vec3(-0.45, 0.75, 0.48));
        float lambert = clamp(dot(n, L), 0.0, 1.0);
        float lit = 0.26 + 0.92 * pow(lambert, 1.35);

        // Keep the centre clear so the headline stays legible, and fade out at
        // the frame edge so the panel edge never shows a hard cut.
        float r = length(uv * vec2(0.72, 1.12));
        float centreClear = smoothstep(0.12, 0.72, r);
        float edgeFade = 1.0 - smoothstep(0.95, 1.5, r);

        float a = m * lit * centreClear * edgeFade;
        a = clamp(a, 0.0, 1.0) * 0.78;

        // Cool-neutral smoke; slightly brighter where it is lit hardest.
        vec3 col = mix(vec3(0.62, 0.64, 0.69), vec3(1.0), pow(lambert, 2.0) * 0.8);
        gl_FragColor = vec4(col * a, a);
      }
    `;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };

    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vert));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, "uRes");
    const uTime = gl.getUniformLocation(prog, "uTime");

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // Cap the backing store: this is a soft, low-frequency effect, so a full
    // DPR buffer costs fill rate it cannot visibly repay.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.4);
    const resize = () => {
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.uniform2f(uRes, canvas.width, canvas.height);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    // Only run while the hero is on screen, and never for reduced motion.
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = !!e?.isIntersecting), { threshold: 0.01 });
    io.observe(canvas);

    let raf = 0;
    const start = performance.now();
    const loop = () => {
      if (visible) {
        gl.uniform1f(uTime, reduced ? 12 : (performance.now() - start) / 1000);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      raf = requestAnimationFrame(loop);
      if (reduced) cancelAnimationFrame(raf);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  return <canvas ref={ref} className="vault-hero__smoke" aria-hidden />;
}
