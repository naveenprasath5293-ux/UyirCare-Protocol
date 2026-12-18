import { useEffect, useRef } from "react";

const MAX_RIPPLES = 6;

const ACCENT_RGB = {
  donor: [0.88, 0.70, 0.44],   // Warm Twilight Gold
  vault: [0.88, 0.70, 0.44],
  doctor: [0.42, 0.78, 0.76],  // Subtle Clinical Silver-Teal
  medical: [0.42, 0.78, 0.76],
  patient: [0.88, 0.60, 0.40], // Warm Sunset Bronze
  warm: [0.88, 0.60, 0.40],
  admin: [0.58, 0.66, 0.94],   // Cool Moonlight Indigo
};

const VERT_SRC = `
  attribute vec2 a_position;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif

  uniform vec2 u_resolution;
  uniform float u_time;
  uniform vec3 u_accent;
  uniform vec2 u_mouse;
  uniform vec3 u_ripples[6]; // xy = world xz impact point, z = start time (sec)

  // Realistic Gerstner-inspired horizontal rolling wave octave
  vec3 addWave(vec2 pos, vec2 dir, float freq, float speed, float amp, float t) {
    float phase = dot(pos, dir) * freq + t * speed;
    float s = sin(phase);
    float c = cos(phase);
    float h = exp(s - 1.0) * amp;
    return vec3(h, dir.x * c * amp * 0.52, dir.y * c * amp * 0.52);
  }

  // Subtle expanding pebble-drop concentric ripples on empty water clicks
  float clickRipples(vec2 xz) {
    float rSum = 0.0;
    for (int i = 0; i < 6; i++) {
      vec3 rp = u_ripples[i];
      float age = u_time - rp.z;
      if (rp.z >= 0.0 && age > 0.0 && age < 4.5) {
        float d = length(xz - rp.xy);
        float front = age * 2.75;
        float delta = d - front;

        // Smooth Gaussian ring packet so 2-3 clean concentric rings travel outward
        float packet = exp(-delta * delta * 0.48);
        float fadeIn = smoothstep(0.0, 0.08, age);
        float fadeOut = exp(-age * 0.88) * smoothstep(4.5, 3.3, age);
        float distDamp = 1.0 / (1.0 + d * 0.16);

        rSum += cos(delta * 4.8) * packet * fadeIn * fadeOut * distDamp * 0.16;
      }
    }
    return rSum;
  }

  float seaHeight(vec2 xz, float t) {
    vec2 p = vec2(xz.x * 0.58, xz.y * 1.15);
    float h = 0.0;
    vec3 w;

    // 7 coherent forward-rolling ocean wave layers
    w = addWave(p, normalize(vec2( 0.06, 1.00)), 0.70, 1.05, 0.26, t); h += w.x; p -= w.yz;
    w = addWave(p, normalize(vec2(-0.15, 0.99)), 1.06, 1.28, 0.17, t); h += w.x; p -= w.yz;
    w = addWave(p, normalize(vec2( 0.22, 0.97)), 1.56, 1.50, 0.105, t); h += w.x; p -= w.yz;
    w = addWave(p, normalize(vec2(-0.10, 0.99)), 2.32, 1.82, 0.060, t); h += w.x; p -= w.yz;
    w = addWave(p, normalize(vec2( 0.27, 0.96)), 3.45, 2.18, 0.032, t); h += w.x; p -= w.yz;
    w = addWave(p, normalize(vec2(-0.20, 0.98)), 5.15, 2.58, 0.017, t); h += w.x; p -= w.yz;
    w = addWave(p, normalize(vec2( 0.14, 0.99)), 7.60, 3.05, 0.009, t); h += w.x;

    // Blend interactive click ripples directly into the 3D surface height
    h += clickRipples(xz);

    return h;
  }

  vec3 getSeaNormal(vec2 xz, float t, float eps) {
    float h = seaHeight(xz, t);
    float hx = seaHeight(xz + vec2(eps, 0.0), t);
    float hz = seaHeight(xz + vec2(0.0, eps), t);
    return normalize(vec3(h - hx, eps * 1.05, h - hz));
  }

  void main() {
    vec2 uv01 = gl_FragCoord.xy / u_resolution.xy;
    vec2 uv = uv01 * 2.0 - 1.0;
    float aspect = u_resolution.x / max(u_resolution.y, 1.0);
    vec2 screen = vec2(uv.x * aspect, uv.y);

    // Low-angle cinematic camera looking across calm dark ocean swells
    vec3 ro = vec3(0.0, 2.25, 0.0);
    vec2 mouseShift = (u_mouse - 0.5) * 0.06;
    vec3 rd = normalize(vec3(screen.x * 0.95 + mouseShift.x, screen.y * 0.34 - 0.34 + mouseShift.y * 0.4, 1.48));

    // Ray-plane intersection with water surface (y = 0)
    float dist = -ro.y / min(rd.y, -0.045);
    vec3 hitPos = ro + rd * dist;

    float t = u_time * 0.85;

    // Height parallax for real 3D swell depth
    float h0 = seaHeight(hitPos.xz, t);
    hitPos += rd * (h0 * 0.45);

    float eps = clamp(dist * 0.0042, 0.014, 0.09);
    vec3 n = getSeaNormal(hitPos.xz, t, eps);

    // Physically plausible Fresnel reflectance for glossy dark water
    float ndotv = max(dot(n, -rd), 0.0);
    float fresnel = clamp(0.04 + 0.96 * pow(1.0 - ndotv, 4.2), 0.04, 0.92);

    // Twilight sky reflection
    vec3 reflDir = reflect(rd, n);
    float skyY = clamp(reflDir.y, 0.0, 1.0);
    vec3 horizonSky = vec3(0.11, 0.135, 0.165);
    vec3 zenithSky = vec3(0.014, 0.019, 0.028);
    vec3 skyRefl = mix(horizonSky, zenithSky, pow(skyY, 0.52));

    // Deep obsidian water base
    vec3 deepWater = vec3(0.010, 0.014, 0.020);
    vec3 col = mix(deepWater, skyRefl, fresnel);

    // Warm golden-bronze reflection stronger on right wave ridges
    vec3 warmLight = normalize(vec3(0.46, 0.21, 0.86));
    vec3 coolLight = normalize(vec3(-0.34, 0.30, 0.89));

    vec3 halfWarm = normalize(warmLight - rd);
    vec3 halfCool = normalize(coolLight - rd);

    float ndothW = max(dot(n, halfWarm), 0.0);
    float ndothC = max(dot(n, halfCool), 0.0);

    float rightMask = mix(0.48, 1.32, smoothstep(0.18, 0.95, uv01.x));
    vec3 warmTint = mix(vec3(0.92, 0.76, 0.54), u_accent, 0.45);

    col += warmTint * pow(ndothW, 18.0) * 0.26 * rightMask;
    col += mix(warmTint, vec3(1.0, 0.95, 0.86), 0.38) * pow(ndothW, 95.0) * 0.72 * rightMask;
    col += vec3(1.0, 0.96, 0.88) * pow(ndothW, 320.0) * 0.85 * rightMask;

    col += vec3(0.28, 0.35, 0.44) * pow(ndothC, 22.0) * 0.24;
    col += vec3(0.50, 0.58, 0.68) * pow(ndothC, 110.0) * 0.28;

    // Atmospheric distance mist near top horizon
    float fog = 1.0 - exp(-dist * dist * 0.00065);
    col = mix(col, vec3(0.018, 0.022, 0.030), clamp(fog, 0.0, 0.78));

    // Smooth dark fade at bottom for crisp UI readability
    float bottomFade = smoothstep(0.0, 0.26, uv01.y);
    col *= mix(0.22, 1.0, bottomFade);

    // Filmic tone mapping
    col = col / (col + vec3(0.72));
    col = pow(col, vec3(0.94));

    gl_FragColor = vec4(col, 1.0);
  }
`;

export default function WaterRippleBackground({ accent = "donor" }) {
  const canvasRef = useRef(null);
  const targetAccentRef = useRef(ACCENT_RGB[accent] || ACCENT_RGB.donor);

  useEffect(() => {
    targetAccentRef.current = ACCENT_RGB[accent] || ACCENT_RGB.donor;
  }, [accent]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl =
      canvas.getContext("webgl", {
        alpha: false,
        antialias: false,
        powerPreference: "high-performance",
      }) || canvas.getContext("experimental-webgl");

    if (!gl) return;

    const compile = (type, src) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.warn("Water shader error:", gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const resLoc = gl.getUniformLocation(program, "u_resolution");
    const timeLoc = gl.getUniformLocation(program, "u_time");
    const accentLoc = gl.getUniformLocation(program, "u_accent");
    const mouseLoc = gl.getUniformLocation(program, "u_mouse");
    const ripplesLoc =
      gl.getUniformLocation(program, "u_ripples") ||
      gl.getUniformLocation(program, "u_ripples[0]");

    let rafId = 0;
    const start = performance.now();
    const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
    const currentAccent = [...targetAccentRef.current];

    // Circular buffer for up to 6 simultaneous 3D click ripples
    const rippleData = new Float32Array(MAX_RIPPLES * 3);
    for (let i = 0; i < MAX_RIPPLES; i++) {
      rippleData[i * 3 + 2] = -100.0;
    }
    let rippleIdx = 0;

    const onMouseMove = (e) => {
      mouse.tx = e.clientX / Math.max(window.innerWidth, 1);
      mouse.ty = 1.0 - e.clientY / Math.max(window.innerHeight, 1);
    };

    const onPointerDown = (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;

      // Ignore clicks on UI cards, forms, buttons, inputs, links, navbar & banner
      const target = e.target;
      if (
        e.clientY < 102 ||
        (target &&
          typeof target.closest === "function" &&
          target.closest(
            "form, button, a, input, select, textarea, label, header, nav, [role='dialog'], .backdrop-blur-2xl, .backdrop-blur-xl"
          ))
      ) {
        return;
      }

      // Project exact screen click onto the 3D water plane (y = 0) matching shader math
      const w = Math.max(window.innerWidth, 1);
      const h = Math.max(window.innerHeight, 1);
      const uv01x = e.clientX / w;
      const uv01y = 1.0 - e.clientY / h;
      const uvx = uv01x * 2.0 - 1.0;
      const uvy = uv01y * 2.0 - 1.0;
      const aspect = w / h;

      const mouseShiftX = (mouse.x - 0.5) * 0.06;
      const mouseShiftY = (mouse.y - 0.5) * 0.06;

      const rx = uvx * aspect * 0.95 + mouseShiftX;
      const ry = uvy * 0.34 - 0.34 + mouseShiftY * 0.4;
      const rz = 1.48;
      const len = Math.hypot(rx, ry, rz) || 1.0;

      const rdx = rx / len;
      const rdy = ry / len;
      const rdz = rz / len;

      const dist = -2.25 / Math.min(rdy, -0.045);
      const hitX = rdx * dist;
      const hitZ = rdz * dist;
      const nowSec = (performance.now() - start) * 0.001;

      const offset = rippleIdx * 3;
      rippleData[offset] = hitX;
      rippleData[offset + 1] = hitZ;
      rippleData[offset + 2] = nowSec;
      rippleIdx = (rippleIdx + 1) % MAX_RIPPLES;
    };

    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener("resize", resize);

    const render = (now) => {
      const elapsed = (now - start) * 0.001;
      mouse.x += (mouse.tx - mouse.x) * 0.035;
      mouse.y += (mouse.ty - mouse.y) * 0.035;

      const target = targetAccentRef.current;
      for (let i = 0; i < 3; i++) {
        currentAccent[i] += (target[i] - currentAccent[i]) * 0.06;
      }

      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.uniform1f(timeLoc, elapsed);
      gl.uniform3f(accentLoc, currentAccent[0], currentAccent[1], currentAccent[2]);
      gl.uniform2f(mouseLoc, mouse.x, mouse.y);
      if (ripplesLoc) {
        gl.uniform3fv(ripplesLoc, rippleData);
      }

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("pointerdown", onPointerDown);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#04060a]"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div className="absolute inset-0 bg-gradient-to-b from-[#04060a]/35 via-transparent to-[#04060a]/80" />
    </div>
  );
}
