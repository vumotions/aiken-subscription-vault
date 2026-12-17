"use client";

import { useEffect, useRef } from "react";

/**
 * Hero backdrop — volumetric smoke on the GPU.
 *
 * Budget matters more than fidelity here: smoke is low-frequency, so the pass
 * runs at half resolution, three octaves, one extra sample for lighting and a
 * 30fps cap. Upscaling costs nothing visible and cuts the per-frame work by
 * roughly an order of magnitude versus a full-res, five-octave field.
 */
export function VaultSmoke() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      premultipliedAlpha: false,
      powerPreference: "low-power",
      depth: false,
      stencil: false,
    });
    if (!gl) return;

    const vert = `
      attribute vec2 p;
      void main() { gl_Position = vec4(p, 0.0, 1.0); }
    `;

    const frag = `
      precision mediump float;
      uniform vec2 uRes;
      uniform float uTime;

      // Cheap 2D value noise — one hash per corner, no 3D lattice.
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 x) {
        vec2 i = floor(x), f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y) - 0.5;
      }

      // Three octaves is the floor at which billows still show an interior.
      float fbm(vec2 p) {
        float s = 0.0;
        s += 0.500 * noise(p);
        p *= 2.03;
        s += 0.250 * noise(p);
        p *= 2.01;
        s += 0.125 * noise(p);
        return s;
      }

      // Large, slow masses — the reference reads as a heavily defocused photo
      // of cloud, not thin wisps, so the field runs at a low spatial frequency
      // and the warp is gentle.
      float density(vec2 uv, float t) {
        vec2 q = uv * 1.05 + vec2(0.0, -t * 0.012);
        float w = fbm(q + 13.1);
        return fbm(q + 1.15 * vec2(w, -w) + vec2(t * 0.006, 0.0));
      }

      void main() {
        vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
        float t = uTime;

        float d = density(uv, t);
        // The reference's field is mostly lit cloud with dark gaps, not dark
        // with occasional cloud — so the ramp opens well below zero and the
        // bright end saturates to white.
        float m = smoothstep(-0.16, 0.10, d);

        // One offset sample gives the mass a lit side without a full gradient.
        vec2 L = vec2(-0.55, 0.84);
        float dl = density(uv + L * 0.05, t);
        float lambert = clamp(0.5 + 6.0 * (d - dl), 0.0, 1.0);
        float lit = 0.72 + 0.62 * lambert;

        // A gentle well behind the headline — enough for contrast, not a hole.
        float r = length(uv * vec2(0.62, 1.02));
        float centreClear = 0.46 + 0.54 * smoothstep(0.05, 0.62, r);
        float edgeFade = 1.0 - smoothstep(1.12, 1.75, r);

        float a = clamp(m * lit * centreClear * edgeFade, 0.0, 1.0);
        // Neutral cloud that reaches true white where it catches the key.
        vec3 col = mix(vec3(0.80, 0.805, 0.82), vec3(1.0), pow(lambert, 1.4));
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

    // Reduced backing store, upscaled by CSS. 0.62 keeps the billow edges
    // readable; below ~0.5 the upscale starts eating the lit rim.
    const SCALE = 0.62;
    const resize = () => {
      const w = Math.max(1, Math.round(canvas.clientWidth * SCALE));
      const h = Math.max(1, Math.round(canvas.clientHeight * SCALE));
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

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = !!e?.isIntersecting), { threshold: 0.01 });
    io.observe(canvas);

    const draw = (time: number) => {
      gl.uniform1f(uTime, time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    if (reduced) {
      // One static frame; no loop at all.
      draw(12);
      return () => {
        ro.disconnect();
        io.disconnect();
      };
    }

    let raf = 0;
    let last = 0;
    const start = performance.now();
    const FRAME_MS = 1000 / 30;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || now - last < FRAME_MS) return;
      last = now;
      draw((performance.now() - start) / 1000);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  return <canvas ref={ref} className="vault-hero__smoke" aria-hidden />;
}
