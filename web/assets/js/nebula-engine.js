/*!
 * TRUTHLINE v15.12 Shared Background Engine
 * - Dark Mode: 2-Pass WebGL (Domain-Warped Nebula Flux + 100,000 GPU Particles)
 * - White Mode: Zero-Particle 2D Architectural Contour Lines (18) + Silk Aurora + 3-Ring Vector Shockwave
 * - Global Click Pulse anywhere on viewport with dynamic signal color detection
 */
(function (global) {
  'use strict';

  const DEFAULT_COLORS = {
    violet: [0.55, 0.36, 0.96],
    prism: [0.76, 0.44, 0.99],
    emerald: [0.20, 0.83, 0.60],
    amber: [0.98, 0.75, 0.14],
    crimson: [0.97, 0.44, 0.44],
    cyan: [0.22, 0.74, 0.97]
  };

  function hexToRgb01(hex) {
    if (!hex) return DEFAULT_COLORS.violet;
    const clean = hex.replace('#', '').trim();
    if (clean.length === 3) {
      return [
        parseInt(clean[0] + clean[0], 16) / 255,
        parseInt(clean[1] + clean[1], 16) / 255,
        parseInt(clean[2] + clean[2], 16) / 255
      ];
    }
    if (clean.length === 6) {
      return [
        parseInt(clean.slice(0, 2), 16) / 255,
        parseInt(clean.slice(2, 4), 16) / 255,
        parseInt(clean.slice(4, 6), 16) / 255
      ];
    }
    return DEFAULT_COLORS.violet;
  }

  function rgb01ToCss(rgb, alpha) {
    const r = Math.round(rgb[0] * 255);
    const g = Math.round(rgb[1] * 255);
    const b = Math.round(rgb[2] * 255);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  const FIXED_DENSITY = 100000;
  const FIXED_MOTION = 'active';

  class TruthlineBgEngine {
    constructor(options = {}) {
      this.theme = options.theme || document.documentElement.getAttribute('data-theme') || 'dark';
      this.mode = options.mode || 'nebula'; // 'nebula' | 'wave' | 'orb'
      this.density = FIXED_DENSITY; // Locked 100K
      this.motion = FIXED_MOTION;   // Locked active
      this.maxParticles = FIXED_DENSITY;

      this.mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, active: 0 };
      this.scrollNorm = 0;
      this.time = 0;
      this.lastTs = 0;
      this.rafId = null;
      this.destroyed = false;

      // Active pulses for both WebGL (latest) and 2D (multi-pulse queue)
      this.glPulse = { x: 0.5, y: 0.5, age: 99, color: DEFAULT_COLORS.violet };
      this.whitePulses = [];

      this._setupCanvases(options);
      this._initWebGL();
      this._bindEvents();
      this.resize();
      this._applyThemeVisibility();
      this._loop(performance.now());
    }

    _setupCanvases(options) {
      this.glCanvas = document.getElementById(options.glCanvasId || 'tl-gl-canvas');
      if (!this.glCanvas) {
        this.glCanvas = document.createElement('canvas');
        this.glCanvas.id = 'tl-gl-canvas';
        document.body.prepend(this.glCanvas);
      }
      Object.assign(this.glCanvas.style, {
        position: 'fixed', inset: '0', width: '100vw', height: '100vh',
        zIndex: '0', pointerEvents: 'none', display: 'block'
      });

      this.whiteCanvas = document.getElementById(options.whiteCanvasId || 'tl-white-canvas');
      if (!this.whiteCanvas) {
        this.whiteCanvas = document.createElement('canvas');
        this.whiteCanvas.id = 'tl-white-canvas';
        document.body.prepend(this.whiteCanvas);
      }
      Object.assign(this.whiteCanvas.style, {
        position: 'fixed', inset: '0', width: '100vw', height: '100vh',
        zIndex: '0', pointerEvents: 'none', display: 'none'
      });
      this.ctx2d = this.whiteCanvas.getContext('2d');
    }

    _compileShader(gl, type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.warn('[TruthlineBgEngine] Shader compile error:', gl.getShaderInfoLog(sh));
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }

    _createProgram(gl, vsSrc, fsSrc) {
      const vs = this._compileShader(gl, gl.VERTEX_SHADER, vsSrc);
      const fs = this._compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
      if (!vs || !fs) return null;
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.warn('[TruthlineBgEngine] Program link error:', gl.getProgramInfoLog(prog));
        gl.deleteProgram(prog);
        return null;
      }
      return prog;
    }

    _initWebGL() {
      const gl = this.glCanvas.getContext('webgl', {
        alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance'
      });
      this.gl = gl;
      if (!gl) return;

      // PASS 1: Fullscreen Shader (Mode 0: True Nebula Flux, Mode 1: Violet Wave, Mode 2: Shader Reminder Ring Orb)
      const bgVS = `
        attribute vec2 aPos;
        varying vec2 vUv;
        void main() {
          vUv = aPos * 0.5 + 0.5;
          gl_Position = vec4(aPos, 0.0, 1.0);
        }
      `;

      const bgFS = `
        precision highp float;
        varying vec2 vUv;
        uniform vec2 uRes;
        uniform float uTime;
        uniform vec2 uMouse;
        uniform int uMode;
        uniform vec2 uPulsePos;
        uniform float uPulseAge;
        uniform vec3 uPulseColor;
        uniform float uScroll;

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
          float a = 0.52;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 5; i++) {
            v += a * noise(p);
            p = rot * p * 2.02 + vec2(1.7, 9.2);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
          vec2 uv = vUv;
          vec2 p = (uv - 0.5) * aspect;
          vec2 m = (uMouse - 0.5) * aspect;
          float t = uTime;

          vec3 col = vec3(0.022, 0.024, 0.052);

          if (uMode == 0) {
            // TRUE NEBULA FLUX (Diagonal galactic domain-warped FBM, zero circular ring)
            vec2 flow = vec2(p.x * 0.72 + p.y * 0.45, -p.x * 0.38 + p.y * 0.82);
            flow.y += uScroll * 0.35;
            vec2 q = vec2(
              fbm(flow * 1.45 + vec2(t * 0.055, -t * 0.032)),
              fbm(flow * 1.45 + vec2(-t * 0.042 + 4.1, t * 0.048 + 1.8))
            );
            vec2 r = vec2(
              fbm(flow * 2.1 + 2.4 * q + vec2(1.7, 9.2) + t * 0.045),
              fbm(flow * 2.1 + 2.4 * q + vec2(8.3, 2.8) - t * 0.038)
            );
            float f = fbm(flow * 1.85 + 2.2 * r);

            // Diagonal cosmic river mask
            float river = exp(-pow((p.y - p.x * 0.38 + (q.x - 0.5) * 0.55), 2.0) * 3.2);
            float filament = smoothstep(0.42, 0.88, f) * (0.55 + 0.75 * river);
            float deepIndigo = smoothstep(0.18, 0.72, length(q));
            float magentaRidge = smoothstep(0.58, 0.92, r.x * f * 1.45) * (0.45 + 0.85 * river);
            float cyanEdge = smoothstep(0.64, 0.94, r.y * (1.0 - f * 0.35)) * 0.42;

            col += vec3(0.06, 0.07, 0.22) * deepIndigo * 1.15;
            col += vec3(0.32, 0.13, 0.68) * filament * 0.92;
            col += vec3(0.62, 0.16, 0.74) * magentaRidge * 0.65;
            col += vec3(0.08, 0.44, 0.68) * cyanEdge * river;

            // Soft cursor nebula bloom
            float md = length(p - m);
            col += vec3(0.45, 0.25, 0.85) * exp(-md * md * 7.5) * 0.20;

          } else if (uMode == 1) {
            // VIOLET SILK WAVE
            float wave1 = sin(p.x * 3.1 + t * 0.55 + fbm(p * 1.5 + t * 0.12) * 2.4) * 0.22;
            float wave2 = cos(p.x * 2.2 - t * 0.42 + fbm(p * 1.9 - t * 0.1) * 2.0) * 0.28;
            float band1 = exp(-pow((p.y - wave1) * 3.6, 2.0));
            float band2 = exp(-pow((p.y - wave2 + 0.12) * 2.9, 2.0));
            col += vec3(0.35, 0.14, 0.72) * band1 * 0.72;
            col += vec3(0.10, 0.32, 0.68) * band2 * 0.55;
            col += vec3(0.70, 0.22, 0.78) * band1 * band2 * 0.65;
            float md = length(p - m);
            col += vec3(0.52, 0.28, 0.92) * exp(-md * md * 8.0) * 0.22;

          } else {
            // SHADER REMINDER RING ORB (Explicitly toggled only)
            vec2 op = p - m * 0.08;
            float ang = atan(op.y, op.x);
            float rad = length(op);
            float wobble = 0.038 * sin(ang * 3.0 + t * 0.9) + 0.024 * cos(ang * 5.0 - t * 0.7) + (fbm(op * 2.4 + t * 0.15) - 0.5) * 0.085;
            float ringDist = abs(rad - (0.31 + wobble));
            float ringCore = exp(-ringDist * 26.0);
            float ringHalo = exp(-ringDist * 6.5);
            float innerCore = exp(-rad * rad * 9.5);
            float leftArc = smoothstep(-0.3, 0.95, -cos(ang + 0.65));
            col += vec3(0.05, 0.18, 0.42) * innerCore * 0.85;
            col += vec3(0.10, 0.28, 0.58) * ringHalo * (1.0 - leftArc * 0.55) * 0.78;
            col += vec3(0.68, 0.22, 0.88) * ringHalo * leftArc * 0.85;
            col += vec3(0.95, 0.72, 1.00) * ringCore * (0.45 + 0.85 * leftArc) * 0.95;
          }

          // GLOBAL CLICK SHOCKWAVE PULSE
          if (uPulseAge < 2.2) {
            vec2 pp = (uPulsePos - 0.5) * aspect;
            float d = length(p - pp);
            float radius = uPulseAge * 1.18;
            float fade = exp(-uPulseAge * 1.75);
            float ring = exp(-pow((d - radius) * 22.0, 2.0)) * fade;
            float inner = exp(-pow((d - radius * 0.72) * 28.0, 2.0)) * fade * 0.55;
            float flash = exp(-d * d * 18.0) * exp(-uPulseAge * 4.5) * 0.55;
            col += uPulseColor * (ring * 0.75 + inner * 0.45 + flash);
          }

          // Subtle vignette for crisp typography contrast
          float vig = 1.0 - smoothstep(0.45, 1.35, length(p));
          col *= (0.76 + 0.24 * vig);

          gl_FragColor = vec4(col, 1.0);
        }
      `;

      this.bgProg = this._createProgram(gl, bgVS, bgFS);
      const quadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
      this.quadBuf = quadBuf;

      // PASS 2: 100,000 GPU Particles Vertex Shader
      const ptVS = `
        precision highp float;
        attribute vec4 aSeed; // x: lane/angle, y: offset, z: speed/radius, w: size/hue
        attribute vec2 aRand; // x: extra1, y: extra2
        uniform vec2 uRes;
        uniform float uTime;
        uniform vec2 uMouse;
        uniform float uMouseActive;
        uniform int uMode;
        uniform vec2 uPulsePos;
        uniform float uPulseAge;
        uniform vec3 uPulseColor;
        uniform float uScroll;
        uniform float uDpr;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float aspect = uRes.x / max(uRes.y, 1.0);
          float t = uTime;
          vec2 pos = vec2(0.0);
          float layer = aRand.x;

          if (uMode == 0) {
            // TRUE 100K NEBULA FLUX STREAMS (Diagonal cosmic dust river + scattered starfield)
            float isStream = step(0.24, layer);
            float flowX = fract(aSeed.x + t * (0.012 + aSeed.z * 0.028)) * 2.6 - 1.3;
            float bandId = floor(aRand.y * 5.0) - 2.0;
            float wave = sin(flowX * 2.8 + bandId * 1.4 + t * 0.35) * 0.16
                       + cos(flowX * 5.2 - t * 0.22 + aSeed.y * 4.0) * 0.055;
            float spread = (aSeed.y - 0.5) * (0.34 + 0.22 * sin(flowX * 1.8 + t * 0.2));
            vec2 streamPos = vec2(flowX, flowX * 0.32 + bandId * 0.24 + wave + spread);

            // Background ambient stardust
            vec2 starPos = vec2(
              (aSeed.x * 2.0 - 1.0) * 1.15,
              fract(aSeed.y + uScroll * 0.18 + t * 0.004 * aSeed.z) * 2.2 - 1.1
            );
            pos = mix(starPos, streamPos, isStream);
            pos.y += (uScroll - 0.5) * -0.14 * (0.4 + aSeed.z);

          } else if (uMode == 1) {
            // VIOLET WAVE FLOW
            float x = fract(aSeed.x + t * (0.018 + aSeed.z * 0.022)) * 2.4 - 1.2;
            float lane = (floor(aRand.y * 6.0) - 2.5) * 0.25;
            float y = lane + sin(x * 3.4 + t * 0.65 + lane * 2.0) * 0.18 + (aSeed.y - 0.5) * 0.14;
            pos = vec2(x, y);

          } else {
            // ORB CORONA & RING
            float ang = aSeed.x * 6.2831853 + t * (0.14 + aSeed.z * 0.22) * (layer > 0.5 ? 1.0 : -0.65);
            float rBase = layer < 0.25 ? (0.12 + aSeed.y * 1.1) : (0.34 + (aSeed.y - 0.5) * 0.14);
            float rWob = 0.025 * sin(ang * 3.0 + t * 0.9);
            pos = vec2(cos(ang) * (rBase + rWob) / max(aspect, 0.7), sin(ang) * (rBase + rWob));
          }

          // Cursor Repulsion + Rim Compression Glow
          vec2 mNdc = uMouse * 2.0 - 1.0;
          vec2 diff = pos - mNdc;
          diff.x *= aspect;
          float md = length(diff);
          float repelRadius = 0.24;
          float compress = 0.0;
          if (uMouseActive > 0.01 && md < repelRadius && md > 0.0001) {
            float push = (1.0 - md / repelRadius);
            float ease = push * push * 0.16 * uMouseActive;
            vec2 dir = normalize(diff);
            pos += vec2(dir.x / aspect, dir.y) * ease;
            compress = smoothstep(0.05, 0.24, md) * push * 1.25;
          }

          // Global Click Shockwave Particle Displacement
          float pulseBoost = 0.0;
          if (uPulseAge < 2.2) {
            vec2 pNdc = uPulsePos * 2.0 - 1.0;
            vec2 pd = pos - pNdc;
            pd.x *= aspect;
            float dist = length(pd);
            float rad = uPulseAge * 1.55;
            float band = exp(-pow((dist - rad) * 14.0, 2.0)) * exp(-uPulseAge * 1.45);
            if (dist > 0.0001) {
              vec2 pdir = normalize(pd);
              pos += vec2(pdir.x / aspect, pdir.y) * band * 0.11;
            }
            pulseBoost = band;
          }

          // Color palette: Deep Violet / Lavender / Magenta / Cyan Stardust
          float h = aSeed.w;
          vec3 cViolet  = vec3(0.56, 0.36, 0.98);
          vec3 cMagenta = vec3(0.86, 0.34, 0.92);
          vec3 cCyan    = vec3(0.28, 0.76, 0.98);
          vec3 cWhite   = vec3(0.92, 0.90, 1.00);

          vec3 baseCol = h < 0.45
            ? mix(cViolet, cMagenta, h / 0.45)
            : (h < 0.78 ? mix(cMagenta, cCyan, (h - 0.45) / 0.33) : mix(cViolet, cWhite, (h - 0.78) / 0.22));

          baseCol = mix(baseCol, cWhite, clamp(compress * 0.65, 0.0, 0.85));
          baseCol = mix(baseCol, uPulseColor * 1.35, clamp(pulseBoost * 0.85, 0.0, 1.0));
          vColor = baseCol;

          float twinkle = 0.72 + 0.28 * sin(t * (1.5 + aSeed.z * 3.0) + aSeed.x * 20.0);
          vAlpha = (0.14 + 0.18 * aSeed.z) * twinkle + compress * 0.35 + pulseBoost * 0.55;

          gl_Position = vec4(pos, 0.0, 1.0);
          gl_PointSize = clamp((1.05 + aSeed.w * 1.15 + compress * 1.1 + pulseBoost * 1.6) * uDpr, 1.0, 4.2);
        }
      `;

      const ptFS = `
        precision mediump float;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float r2 = dot(c, c);
          if (r2 > 0.25) discard;
          float soft = exp(-r2 * 13.0);
          gl_FragColor = vec4(vColor, vAlpha * soft);
        }
      `;

      this.ptProg = this._createProgram(gl, ptVS, ptFS);

      // Generate 100,000 particle seeds deterministically
      const seedData = new Float32Array(this.maxParticles * 4);
      const randData = new Float32Array(this.maxParticles * 2);
      let s = 133742;
      const rnd = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
      for (let i = 0; i < this.maxParticles; i++) {
        seedData[i * 4 + 0] = rnd();
        seedData[i * 4 + 1] = rnd();
        seedData[i * 4 + 2] = rnd();
        seedData[i * 4 + 3] = rnd();
        randData[i * 2 + 0] = rnd();
        randData[i * 2 + 1] = rnd();
      }
      this.seedBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.seedBuf);
      gl.bufferData(gl.ARRAY_BUFFER, seedData, gl.STATIC_DRAW);

      this.randBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.randBuf);
      gl.bufferData(gl.ARRAY_BUFFER, randData, gl.STATIC_DRAW);

      // Cache uniform locations
      this.bgLoc = {
        aPos: gl.getAttribLocation(this.bgProg, 'aPos'),
        uRes: gl.getUniformLocation(this.bgProg, 'uRes'),
        uTime: gl.getUniformLocation(this.bgProg, 'uTime'),
        uMouse: gl.getUniformLocation(this.bgProg, 'uMouse'),
        uMode: gl.getUniformLocation(this.bgProg, 'uMode'),
        uPulsePos: gl.getUniformLocation(this.bgProg, 'uPulsePos'),
        uPulseAge: gl.getUniformLocation(this.bgProg, 'uPulseAge'),
        uPulseColor: gl.getUniformLocation(this.bgProg, 'uPulseColor'),
        uScroll: gl.getUniformLocation(this.bgProg, 'uScroll')
      };

      this.ptLoc = {
        aSeed: gl.getAttribLocation(this.ptProg, 'aSeed'),
        aRand: gl.getAttribLocation(this.ptProg, 'aRand'),
        uRes: gl.getUniformLocation(this.ptProg, 'uRes'),
        uTime: gl.getUniformLocation(this.ptProg, 'uTime'),
        uMouse: gl.getUniformLocation(this.ptProg, 'uMouse'),
        uMouseActive: gl.getUniformLocation(this.ptProg, 'uMouseActive'),
        uMode: gl.getUniformLocation(this.ptProg, 'uMode'),
        uPulsePos: gl.getUniformLocation(this.ptProg, 'uPulsePos'),
        uPulseAge: gl.getUniformLocation(this.ptProg, 'uPulseAge'),
        uPulseColor: gl.getUniformLocation(this.ptProg, 'uPulseColor'),
        uScroll: gl.getUniformLocation(this.ptProg, 'uScroll'),
        uDpr: gl.getUniformLocation(this.ptProg, 'uDpr')
      };
    }

    _bindEvents() {
      this._onResize = () => this.resize();
      this._onMove = (e) => {
        this.mouse.tx = e.clientX / Math.max(window.innerWidth, 1);
        this.mouse.ty = 1.0 - (e.clientY / Math.max(window.innerHeight, 1));
        this.mouse.active = 1.0;
      };
      this._onLeave = () => {
        this.mouse.active = 0.0;
      };
      this._onScroll = () => {
        const docH = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
        this.scrollNorm = Math.min(Math.max(window.scrollY / docH, 0), 1);
      };
      this._onPointerDown = (e) => {
        const target = e.target && e.target.closest ? e.target.closest('[data-pulse-color]') : null;
        const colorAttr = target ? target.getAttribute('data-pulse-color') : null;
        this.triggerPulse(e.clientX, e.clientY, colorAttr);
      };

      window.addEventListener('resize', this._onResize, { passive: true });
      window.addEventListener('pointermove', this._onMove, { passive: true });
      window.addEventListener('pointerleave', this._onLeave, { passive: true });
      window.addEventListener('scroll', this._onScroll, { passive: true });
      window.addEventListener('pointerdown', this._onPointerDown, { passive: true });
    }

    triggerPulse(clientX, clientY, colorSpec) {
      const x = clientX !== undefined ? clientX : window.innerWidth * 0.5;
      const y = clientY !== undefined ? clientY : window.innerHeight * 0.42;
      let rgb = DEFAULT_COLORS.violet;
      if (typeof colorSpec === 'string') {
        if (DEFAULT_COLORS[colorSpec]) rgb = DEFAULT_COLORS[colorSpec];
        else if (colorSpec.startsWith('#')) rgb = hexToRgb01(colorSpec);
      }
      const isPrism = colorSpec === 'prism';
      this.glPulse = {
        x: x / Math.max(window.innerWidth, 1),
        y: 1.0 - (y / Math.max(window.innerHeight, 1)),
        age: 0,
        color: rgb,
        prism: isPrism
      };
      this.whitePulses.push({ x, y, age: 0, color: rgb, prism: isPrism });
      if (this.whitePulses.length > 6) this.whitePulses.shift();
    }

    setTheme(theme) {
      this.theme = theme === 'light' ? 'light' : 'dark';
      this._applyThemeVisibility();
    }

    setMode(mode) {
      if (mode === 'nebula' || mode === 'wave' || mode === 'orb') {
        this.mode = mode;
      }
    }

    setDensity() {
      this.density = FIXED_DENSITY;
    }

    setMotion() {
      this.motion = FIXED_MOTION;
    }

    _applyThemeVisibility() {
      if (this.theme === 'dark') {
        this.glCanvas.style.display = 'block';
        this.whiteCanvas.style.display = 'none';
      } else {
        this.glCanvas.style.display = 'none';
        this.whiteCanvas.style.display = 'block';
      }
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      this.dpr = dpr;
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.width = w;
      this.height = h;

      this.glCanvas.width = Math.floor(w * dpr);
      this.glCanvas.height = Math.floor(h * dpr);
      if (this.gl) this.gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);

      this.whiteCanvas.width = Math.floor(w * dpr);
      this.whiteCanvas.height = Math.floor(h * dpr);
      if (this.ctx2d) this.ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _renderDark(dt) {
      const gl = this.gl;
      if (!gl || !this.bgProg || !this.ptProg) return;

      const modeInt = this.mode === 'nebula' ? 0 : (this.mode === 'wave' ? 1 : 2);
      this.glPulse.age += dt;

      // Pass 1: Background Shader
      gl.disable(gl.BLEND);
      gl.useProgram(this.bgProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
      gl.enableVertexAttribArray(this.bgLoc.aPos);
      gl.vertexAttribPointer(this.bgLoc.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(this.bgLoc.uRes, this.glCanvas.width, this.glCanvas.height);
      gl.uniform1f(this.bgLoc.uTime, this.time);
      gl.uniform2f(this.bgLoc.uMouse, this.mouse.x, this.mouse.y);
      gl.uniform1i(this.bgLoc.uMode, modeInt);
      gl.uniform2f(this.bgLoc.uPulsePos, this.glPulse.x, this.glPulse.y);
      gl.uniform1f(this.bgLoc.uPulseAge, this.glPulse.age);
      gl.uniform3fv(this.bgLoc.uPulseColor, this.glPulse.color);
      gl.uniform1f(this.bgLoc.uScroll, this.scrollNorm);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Pass 2: 100K GPU Particles
      if (this.motion !== 'off') {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.useProgram(this.ptProg);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.seedBuf);
        gl.enableVertexAttribArray(this.ptLoc.aSeed);
        gl.vertexAttribPointer(this.ptLoc.aSeed, 4, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.randBuf);
        gl.enableVertexAttribArray(this.ptLoc.aRand);
        gl.vertexAttribPointer(this.ptLoc.aRand, 2, gl.FLOAT, false, 0, 0);

        gl.uniform2f(this.ptLoc.uRes, this.glCanvas.width, this.glCanvas.height);
        gl.uniform1f(this.ptLoc.uTime, this.time);
        gl.uniform2f(this.ptLoc.uMouse, this.mouse.x, this.mouse.y);
        gl.uniform1f(this.ptLoc.uMouseActive, this.mouse.active);
        gl.uniform1i(this.ptLoc.uMode, modeInt);
        gl.uniform2f(this.ptLoc.uPulsePos, this.glPulse.x, this.glPulse.y);
        gl.uniform1f(this.ptLoc.uPulseAge, this.glPulse.age);
        gl.uniform3fv(this.ptLoc.uPulseColor, this.glPulse.color);
        gl.uniform1f(this.ptLoc.uScroll, this.scrollNorm);
        gl.uniform1f(this.ptLoc.uDpr, this.dpr);

        gl.drawArrays(gl.POINTS, 0, this.density);
      }
    }

    _renderWhite(dt) {
      const ctx = this.ctx2d;
      if (!ctx) return;
      const w = this.width;
      const h = this.height;
      const t = this.time;

      // Update pulses
      for (let i = this.whitePulses.length - 1; i >= 0; i--) {
        this.whitePulses[i].age += dt;
        if (this.whitePulses[i].age > 2.0) this.whitePulses.splice(i, 1);
      }

      // Base warm architectural paper white
      ctx.fillStyle = '#F7F8FC';
      ctx.fillRect(0, 0, w, h);

      // 1. Silk Aurora Pastel Veils (Zero Particles)
      const blobs = [
        { x: w * (0.22 + 0.06 * Math.sin(t * 0.28)), y: h * (0.18 + 0.05 * Math.cos(t * 0.22)), r: Math.max(w, h) * 0.48, c: 'rgba(139, 92, 246, 0.14)' },
        { x: w * (0.78 + 0.05 * Math.cos(t * 0.24)), y: h * (0.25 + 0.06 * Math.sin(t * 0.26)), r: Math.max(w, h) * 0.44, c: 'rgba(56, 189, 248, 0.11)' },
        { x: w * (0.55 + 0.07 * Math.sin(t * 0.19)), y: h * (0.76 + 0.04 * Math.cos(t * 0.21)), r: Math.max(w, h) * 0.46, c: 'rgba(217, 70, 239, 0.085)' }
      ];
      for (const b of blobs) {
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        g.addColorStop(0, b.c);
        g.addColorStop(1, 'rgba(247, 248, 252, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }

      // 2. Subtle Architectural Hairline Grid
      const gridStep = 40;
      ctx.strokeStyle = 'rgba(109, 40, 217, 0.038)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = 0; gx < w; gx += gridStep) {
        ctx.moveTo(gx + 0.5, 0);
        ctx.lineTo(gx + 0.5, h);
      }
      for (let gy = 0; gy < h; gy += gridStep) {
        ctx.moveTo(0, gy + 0.5);
        ctx.lineTo(w, gy + 0.5);
      }
      ctx.stroke();

      // 3. 18 Flowing Topographic Contour Lines with Cursor & Pulse Physical Deflection
      const mx = this.mouse.x * w;
      const my = (1.0 - this.mouse.y) * h;
      const lineCount = 18;
      const stepX = Math.max(18, Math.floor(w / 72));

      for (let i = 0; i < lineCount; i++) {
        const ratio = i / (lineCount - 1);
        const baseY = h * (0.06 + ratio * 0.88);
        ctx.beginPath();
        const isAccent = i % 4 === 1;
        ctx.strokeStyle = isAccent
          ? 'rgba(109, 40, 217, 0.18)'
          : 'rgba(71, 85, 105, 0.11)';
        ctx.lineWidth = isAccent ? 1.15 : 0.85;

        for (let x = -20; x <= w + 20; x += stepX) {
          const nx = x / w;
          let y = baseY
            + Math.sin(nx * 5.2 + t * 0.42 + i * 0.48) * 26
            + Math.cos(nx * 9.1 - t * 0.30 + i * 0.72) * 11
            + (this.scrollNorm - 0.5) * 32 * (ratio - 0.5);

          // Cursor smooth deflection
          if (this.mouse.active > 0.01) {
            const dx = x - mx;
            const dy = y - my;
            const d2 = dx * dx + dy * dy;
            if (d2 < 36000) {
              const d = Math.sqrt(d2);
              const f = (1 - d / 190);
              y += (dy >= 0 ? 1 : -1) * f * f * 26 * this.mouse.active;
            }
          }

          // Pulse physical deflection on contour lines
          for (const p of this.whitePulses) {
            const dx = x - p.x;
            const dy = y - p.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const radius = p.age * 540;
            const diff = Math.abs(dist - radius);
            if (diff < 85) {
              const fade = Math.max(0, 1 - p.age / 1.8);
              const wave = Math.cos((diff / 85) * Math.PI * 0.5);
              y += (dy >= 0 ? 1 : -1) * wave * fade * 28;
            }
          }

          if (x === -20) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // 4. Enhanced 3-Ring Vector Shockwave + Center Glow Flash on Click
      for (const p of this.whitePulses) {
        const fade = Math.max(0, 1 - p.age / 1.75);
        const r1 = p.age * 520;
        const r2 = Math.max(0, (p.age - 0.08) * 430);
        const r3 = Math.max(0, (p.age - 0.16) * 340);

        // Center flash
        if (p.age < 0.45) {
          const ff = 1 - p.age / 0.45;
          const fg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 90 + p.age * 120);
          fg.addColorStop(0, rgb01ToCss(p.color, ff * 0.34));
          fg.addColorStop(1, rgb01ToCss(p.color, 0));
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 90 + p.age * 120, 0, Math.PI * 2);
          ctx.fill();
        }

        // Ring 1 (Primary crisp shockwave)
        const c1 = p.prism ? [0.55, 0.36, 0.96] : p.color;
        const c2 = p.prism ? [0.96, 0.45, 0.71] : p.color;
        const c3 = p.prism ? [0.22, 0.74, 0.97] : p.color;

        ctx.strokeStyle = rgb01ToCss(c1, fade * 0.64);
        ctx.lineWidth = 2.4 * fade + 0.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r1, 0, Math.PI * 2);
        ctx.stroke();

        // Ring 2
        if (r2 > 1) {
          ctx.strokeStyle = rgb01ToCss(c2, fade * 0.48);
          ctx.lineWidth = 1.6 * fade + 0.4;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r2, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Ring 3 (Dashed harmonic echo)
        if (r3 > 1) {
          ctx.save();
          ctx.setLineDash([6, 6]);
          ctx.strokeStyle = rgb01ToCss(c3, fade * 0.38);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r3, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    _loop(ts) {
      if (this.destroyed) return;
      const rawDt = Math.min((ts - (this.lastTs || ts)) / 1000, 0.05);
      this.lastTs = ts;

      const speedMul = this.motion === 'active' ? 1.0 : (this.motion === 'calm' ? 0.24 : 0.0);
      this.time += rawDt * speedMul;

      // Smooth cursor interpolation
      this.mouse.x += (this.mouse.tx - this.mouse.x) * Math.min(1, rawDt * 9);
      this.mouse.y += (this.mouse.ty - this.mouse.y) * Math.min(1, rawDt * 9);

      if (this.theme === 'dark') {
        this._renderDark(rawDt);
      } else {
        this._renderWhite(rawDt);
      }
      this.rafId = requestAnimationFrame((nextTs) => this._loop(nextTs));
    }

    destroy() {
      this.destroyed = true;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      window.removeEventListener('resize', this._onResize);
      window.removeEventListener('pointermove', this._onMove);
      window.removeEventListener('pointerleave', this._onLeave);
      window.removeEventListener('scroll', this._onScroll);
      window.removeEventListener('pointerdown', this._onPointerDown);
    }
  }

  global.TruthlineBgEngine = TruthlineBgEngine;
})(window);
