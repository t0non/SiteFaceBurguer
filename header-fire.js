// Fire effect for every button that has a fire canvas (header + hero CTA)
const fireCanvases = [...document.querySelectorAll('.hdr-fire-canvas, .fire-canvas')];
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const fireRenderers = new Map();
const fireOnScreen = new Map(fireCanvases.map((canvas) => [canvas, true]));

function createFireRenderer(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
  if (!gl) return null;

  const vertexSource = `
    attribute vec2 aPosition;
    void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }
  `;
  const fragmentSource = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform vec2 uSize;
    uniform vec2 uScale;
    uniform float uTime;

    float hash(vec2 p) {
      vec3 q = fract(p.xyx * vec3(.1031, .11369, .13787));
      q += dot(q, q.yzx + 19.19);
      return fract((q.x + q.y) * q.z);
    }

    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f *= f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                 mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }

    float turbulence(vec2 p) {
      return .55 * noise(p) + .28 * noise(p * 2.13 + 9.1)
             + .12 * noise(p * 4.41 - 3.4) + .05 * noise(p * 8.7 + 2.0);
    }

    void main() {
      vec2 p = gl_FragCoord.xy / uScale;
      float height = p.y - (uSize.y - 20.0);
      float edge = min(p.x - 13.0, uSize.x - 13.0 - p.x);
      float t = uTime;
      vec2 flow = vec2(p.x * .11, height * .095 - t * 1.85);
      float curl = turbulence(flow * .64 + vec2(17.2, 3.8));
      flow.x += (curl - .5) * 2.6;
      float field = turbulence(flow);
      float top = smoothstep(-5.0, 4.0, edge) * smoothstep(-8.0, 0.0, height);
      float flame = smoothstep(.08, .27, field - .17 - max(height, 0.0) * .031) * top;
      float side = (1.0 - smoothstep(0.0, 10.0, abs(edge + 1.0)))
                   * smoothstep(-35.0, -19.0, height) * (1.0 - smoothstep(2.0, 14.0, height));
      float sideFire = smoothstep(.37, .69, field) * side;
      float heat = max(flame, sideFire);
      float glow = .20 * exp(-abs(height + 1.0) * .16) * smoothstep(-8.0, 8.0, edge);
      glow += side * .13;

      float embers = 0.0;
      for (int i = 0; i < 6; i++) {
        float seed = float(i) + 1.0;
        float age = fract(t * (.51 + seed * .034) + seed * .69);
        float cycle = floor(t * (.51 + seed * .034) + seed * .69);
        float x = mix(13.0, uSize.x - 13.0, hash(vec2(seed, cycle)));
        x += sin(age * 3.7 + seed) * age * 8.0;
        float y = mix(-7.0, 19.0, age);
        float speck = 1.0 - smoothstep(.15, .95, length(vec2(p.x - x, height - y)));
        embers += speck * smoothstep(0.0, .09, age) * (1.0 - age);
      }

      vec3 color = mix(vec3(.74, .085, .008), vec3(1.0, .39, .065), smoothstep(.08, .70, heat));
      color = mix(color, vec3(1.0, .82, .48), smoothstep(.70, 1.0, max(heat, embers * 1.8)));
      // premultiplied alpha: Safari (iPhone) draws a solid box when color is not scaled by alpha
      float alpha = clamp(max(heat * .94, embers) + glow, 0.0, 1.0);
      alpha *= smoothstep(0.0, 6.0, min(p.x, uSize.x - p.x));   // fade the left/right edges of the canvas
      gl_FragColor = vec4(color * alpha, alpha);
    }
  `;

  function compileShader(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }

  const vertex = compileShader(gl.VERTEX_SHADER, vertexSource);
  const fragment = compileShader(gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  gl.useProgram(program);
  const mesh = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const size = gl.getUniformLocation(program, 'uSize');
  const scale = gl.getUniformLocation(program, 'uScale');
  const time = gl.getUniformLocation(program, 'uTime');

  let frame = 0;
  let lastDraw = -Infinity;
  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(size, width, height);
    gl.uniform2f(scale, ratio, ratio);
  }
  function tick(now) {
    if (now - lastDraw >= 1000 / 32) {
      gl.uniform1f(time, (now / 1000) % 600);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      lastDraw = now;
    }
    frame = requestAnimationFrame(tick);
  }

  new ResizeObserver(resize).observe(canvas);
  resize();
  return {
    start() {
      if (!frame) frame = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };
}

function syncFire() {
  fireCanvases.forEach((canvas) => {
    const active = !motionPreference.matches && !document.hidden && fireOnScreen.get(canvas);
    let renderer = fireRenderers.get(canvas);
    if (active) {
      if (renderer === undefined) {
        renderer = createFireRenderer(canvas);
        fireRenderers.set(canvas, renderer);
      }
      renderer?.start();
    } else {
      renderer?.stop();
    }
  });
}

// pause the flames of buttons that are scrolled out of view (saves battery on phones)
if ('IntersectionObserver' in window) {
  const fireObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => fireOnScreen.set(entry.target, entry.isIntersecting));
    syncFire();
  }, { rootMargin: '80px' });
  fireCanvases.forEach((canvas) => fireObserver.observe(canvas));
}

motionPreference.addEventListener('change', syncFire);
document.addEventListener('visibilitychange', syncFire);
syncFire();

const fireCopy = document.querySelectorAll('.hdr-fire-text');
if (fireCopy.length > 1) {
  let activeCopy = 0;
  window.setInterval(() => {
    fireCopy[activeCopy].classList.remove('is-active');
    activeCopy = (activeCopy + 1) % fireCopy.length;
    fireCopy[activeCopy].classList.add('is-active');
  }, 3000);
}
