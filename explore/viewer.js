import { meshVS, meshFS, planeVS, planeFS } from "../source/portable/shaders.js";

// Scene files are read straight from the build pipeline's output folder.
const DATA = "../source/portable/";

// West Palm Beach digital twin — WebGL 2 explorer.
// Renderer adapted from elcronos and contributors' Perth Synthetic Reality (MIT).
// This version adds load progress, deep links (?view=N&night=0.5), an embed
// mode for the project site (?embed=1), screenshots and a small window.wpb API.

const params = new URLSearchParams(location.search + "&" + location.hash.slice(1));
const EMBED = params.has("embed");
const $ = (s) => document.querySelector(s);
const canvas = $("canvas");
const message = $("#status");
const bar = $("#progress");
const play = $("#play");
const lighting = $("#night");
const view = $("#view");
const gl = canvas.getContext("webgl2", { alpha: false, antialias: true });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const say = (text) => { if (message) message.textContent = text; };
const tell = (type, extra = {}) => { if (parent !== window) parent.postMessage({ source: "wpb", type, ...extra }, "*"); };

export const VIEWS = [
  { name: "Waterfront", note: "Downtown skyline over the Lake Worth Lagoon" },
  { name: "Royal Park Bridge", note: "The lagoon crossing to Palm Beach" },
  { name: "Clematis Street", note: "The downtown street grid from above" },
  { name: "Clear Lake", note: "Looking across Clear Lake and the interchange" },
  { name: "Palm Beach", note: "From the barrier island back toward the mainland" },
  { name: "North expansion", note: "Neighbourhoods and canals near the northern edge" },
  { name: "South expansion", note: "The street grid toward Lake Worth Beach" },
  { name: "West expansion", note: "Lakes and cul-de-sacs at the western edge" },
];

function program(vs, fs) {
  const p = gl.createProgram();
  for (const [stage, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(stage);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  gl.useProgram(p);
  for (const [i, name] of ["sky", "ground", "shadow", "mirror", "localShadow"].entries())
    gl.uniform1i(gl.getUniformLocation(p, name), i);
  return p;
}
function texture(unit, wrap = gl.CLAMP_TO_EDGE) {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}
async function image(src, unit) {
  const img = new Image();
  img.src = src;
  await img.decode();
  texture(unit, unit === 0 ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
}

// Group triangles by 1 km cells to limit draw work beyond the haze.
const runs = [];
function group(data) {
  const a = new Int16Array(data.buffer, data.byteOffset, data.length / 2);
  const dst = new Int16Array(a.length), ids = new Uint16Array(a.length / 24);
  const offsets = new Uint32Array(1025);
  for (let i = 0; i < ids.length; i++) {
    const k = i * 24, id = (16 + Math.floor(a[k] / 2000)) + 32 * (16 + Math.floor(a[k + 2] / 2000));
    ids[i] = id; offsets[id + 1]++;
  }
  for (let i = 0; i < 1024; i++) {
    offsets[i + 1] += offsets[i];
    if (offsets[i + 1] > offsets[i]) runs.push([((i % 32) - 15.5) * 1000, ((i >> 5) - 15.5) * 1000, 3 * offsets[i], 3 * (offsets[i + 1] - offsets[i])]);
  }
  for (let i = 0; i < ids.length; i++) {
    let k = 24 * offsets[ids[i]]++;
    for (let j = 0; j < 24; j++) dst[k + j] = a[24 * i + j];
  }
  return dst;
}
function cityPass(eye) {
  for (const [x, z, start, n] of runs)
    if (Math.hypot(eye[0] - x, eye[2] - z) < 9800) gl.drawArrays(gl.TRIANGLES, start, n);
}

// Stream the city mesh so visitors can see download progress.
async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Missing city.gz. Restore the exported city file.");
  const total = Number(response.headers.get("content-length")) || 18038082;
  let data;
  if (response.body && response.body.getReader) {
    const reader = response.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      const f = Math.min(1, got / total);
      if (bar) bar.style.transform = `scaleX(${0.08 + 0.82 * f})`;
      say(`Streaming 114,454 buildings · ${(got / 1048576).toFixed(1)} MB`);
      tell("progress", { value: f });
    }
    data = new Uint8Array(got);
    let o = 0;
    for (const c of chunks) { data.set(c, o); o += c.length; }
  } else data = new Uint8Array(await response.arrayBuffer());
  return data;
}

async function scene() {
  let data = await download(DATA + "city.gz");
  // Static hosts can serve .gz raw or with Content-Encoding: gzip.
  if (data[0] === 31 && data[1] === 139) {
    say("Unpacking geometry…");
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"));
    data = new Uint8Array(await new Response(stream).arrayBuffer());
  }
  if (!data.length || data.length % 48) throw new Error("Incomplete geometry.");
  say("Uploading 1.9 million triangles to the GPU…");
  if (bar) bar.style.transform = "scaleX(.96)";
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, group(data), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 4, gl.SHORT, false, 16, 0);
  gl.vertexAttribPointer(1, 2, gl.SHORT, false, 16, 8);
  gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 16, 12);
  for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i);
  return data.length / 16;
}

// Static geometry casts two shadow maps at different scales. The colour
// target captures the city mirrored across the lagoon whenever the view changes.
function target(unit, width, height) {
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  const tex = texture(unit);
  if (unit !== 3) {
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
  } else {
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  }
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw new Error("This GPU could not allocate a render target.");
  return { fbo, width, height };
}

async function start() {
  if (!gl) throw new Error("Please enable WebGL 2 and hardware acceleration in this browser.");
  const city = program(meshVS, meshFS);
  const background = program(planeVS, planeFS);
  const caster = program(meshVS, "#version 300 es\nprecision highp float; void main(){}");
  const [count] = await Promise.all([scene(), image(DATA + "sky.jpg", 0), image(DATA + "ground.jpg", 1)]);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  const shadows = [[target(2, 2048, 2048), 0], [target(4, 2048, 2048), 3]];
  let shadowElevation;
  const reflection = target(3, 1024, 768);

  // East, elevation, south (metres from 26.712° N, 80.050° W), orbit radius, yaw, pitch.
  const presets = [
    [-270, 48, 100, 1340, 1.21, .16],
    [270, 35, 810, 1050, 2.28, .22],
    [-540, 40, -142, 780, 1.53, .32],
    [-1990, 40, -160, 2000, -1.46, .35],
    [1420, 30, -270, 1560, 1.65, .22],
    [-5500, 25, -11200, 1190, .14, .62],
    [-520, 24, 10500, 1300, 2.88, .54],
    [-10500, 28, -500, 1180, -1.38, .56],
  ];
  const keys = new Set();
  const readout = $("#readout");
  const initial = clamp(parseInt(params.get("view") || "0", 10) || 0, 0, presets.length - 1);
  let [x, y, z, r, yaw, pitch] = presets[initial];
  const cam = (params.get("cam") || "").split(",").map(Number);
  if (cam.length === 6 && cam.every(Number.isFinite)) [x, y, z, r, yaw, pitch] = cam;
  if (view) view.selectedIndex = initial;
  if (lighting && params.has("night")) { lighting.value = clamp(Number(params.get("night")) || 0, 0, 1); lighting.dispatchEvent(new Event("input")); }
  let paused = reduced && !EMBED;
  let elapsed = 0, previous = 0, dirty = true, pointer = null, pinch = null;

  function pause(value) {
    paused = value;
    if (play) {
      play.setAttribute("aria-pressed", String(!paused));
      play.querySelector("span").textContent = paused ? "Orbit" : "Stop orbit";
    }
    dirty = true;
  }
  function setView(i) {
    i = clamp(i | 0, 0, presets.length - 1);
    [x, y, z, r, yaw, pitch] = presets[i];
    if (view) view.selectedIndex = i;
    document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-current", String(+b.dataset.view === i)));
    const label = $("#viewNote");
    if (label) label.textContent = VIEWS[i].note;
    if (!EMBED) history.replaceState(null, "", `?view=${i}${lighting && +lighting.value ? `&night=${lighting.value}` : ""}`);
    dirty = true;
  }
  pause(paused);
  if (cam.length === 6 && cam.every(Number.isFinite)) { if (view) view.selectedIndex = initial; } else setView(initial);
  if (play) play.onclick = () => pause(!paused);
  if (view) view.onchange = () => setView(view.selectedIndex);
  document.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => setView(+b.dataset.view)));
  if (lighting) lighting.oninput = () => {
    dirty = true;
    if (!EMBED) history.replaceState(null, "", `?view=${view ? view.selectedIndex : 0}${+lighting.value ? `&night=${lighting.value}` : ""}`);
  };
  addEventListener("resize", () => (dirty = true));

  if (!EMBED) {
    addEventListener("keydown", (e) => {
      if (e.target.matches && e.target.matches("input,button,select")) return;
      if (!e.ctrlKey && !e.metaKey && ["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE"].includes(e.code)) { keys.add(e.code); pause(true); }
      if (e.code === "Space") { e.preventDefault(); pause(!paused); }
      if (/^Digit[1-8]$/.test(e.code)) setView(+e.code.slice(5) - 1);
    });
    addEventListener("keyup", (e) => keys.delete(e.code));
    addEventListener("blur", () => keys.clear());
    const pointers = new Map();
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, e);
      pointer = e;
      if (pointers.size === 2) { const [p, q] = [...pointers.values()]; pinch = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY); }
      document.activeElement && document.activeElement.blur();
      pause(true);
    };
    canvas.onpointermove = (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, e);
      if (pointers.size === 2) {
        const [p, q] = [...pointers.values()];
        const d = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY);
        if (pinch) r = clamp(r * pinch / d, 45, 5200);
        pinch = d; dirty = true; return;
      }
      if (pointer?.pointerId !== e.pointerId) return;
      yaw -= (e.clientX - pointer.clientX) * 0.004;
      pitch = clamp(pitch + (e.clientY - pointer.clientY) * 0.003, 0.03, 1.18);
      pointer = e;
      dirty = true;
    };
    canvas.onlostpointercapture = (e) => { pointers.delete(e.pointerId); pinch = null; pointer = pointers.values().next().value || null; };
    canvas.onwheel = (e) => { e.preventDefault(); r = clamp(r * Math.exp(e.deltaY * 0.001), 45, 5200); dirty = true; };
  }

  let frames = 0, fpsClock = 0, offscreen = false, eyeClock = 0;
  function frame(now) {
    const dt = Math.min(0.075, (now - previous) * 0.001);
    previous = now;
    if (keys.size) {
      const f = (keys.has("KeyW") - keys.has("KeyS")) * dt * 270, d = (keys.has("KeyD") - keys.has("KeyA")) * dt * 270;
      x = clamp(x + Math.cos(yaw) * d - Math.sin(yaw) * f, -12500, 4200);
      z = clamp(z - Math.sin(yaw) * d - Math.cos(yaw) * f, -12100, 12500);
      y = clamp(y + dt * 150 * (keys.has("KeyE") - keys.has("KeyQ")), 4, 1900);
      dirty = true;
    }
    if (!paused) { elapsed += dt; yaw += (EMBED ? 0.035 : 0.055) * dt; dirty = true; }
    if (paused && !reduced) { elapsed += dt; dirty = true; }
    if (dirty && !document.hidden && !offscreen) draw();
    if (EMBED && (eyeClock += dt) > 0.25) { eyeClock = 0; tell("eye", { lat: 26.712 - lastEye[2] / 111000, lon: 80.05 - lastEye[0] / 99500, alt: lastEye[1] }); }
    dirty = false;
    frames++; fpsClock += dt;
    if (fpsClock > 1) { const el = $("#fps"); if (el) el.textContent = Math.round(frames / fpsClock) + " fps"; frames = 0; fpsClock = 0; }
    requestAnimationFrame(frame);
  }
  let lastEye = [0, 0, 0];
  function draw(fixedW, fixedH) {
    const scale = Math.min(EMBED ? Math.min(devicePixelRatio, 1.25) : devicePixelRatio, 3840 / innerWidth, 2160 / innerHeight);
    const width = fixedW || Math.round(innerWidth * scale), height = fixedH || Math.round(innerHeight * scale);
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    const s = Math.sin(yaw), c = Math.cos(yaw);
    const elevation = Math.max(pitch, 0.02);
    const a = Math.sin(elevation), b = Math.cos(elevation);
    const eye = [x + s * b * r, y + a * r, z + c * b * r];
    lastEye = eye;
    if (readout) readout.textContent = (26.712 - eye[2] / 111000).toFixed(4) + "° N, " + (80.05 - eye[0] / 99500).toFixed(4) + "° W, " + Math.round(eye[1]) + " m up";
    const fx = Math.min(2.1, (1.82 * height) / width), fy = (fx * width) / height;
    // Keep the panorama fixed while the sun descends from 8.8° to civil dusk.
    const night = lighting ? Number(lighting.value) : Number(params.get("night") || 0);
    const altitude = ((8.8 - 14.8 * night) * Math.PI) / 180;
    const horizontal = Math.cos(altitude) / Math.hypot(.893, .425);
    const sun = [-.893 * horizontal, Math.sin(altitude), .425 * horizontal];
    if (altitude > 0 && shadowElevation !== altitude) {
      gl.useProgram(caster);
      gl.uniform3fv(gl.getUniformLocation(caster, "sun"), sun);
      for (const [shadow, pass] of shadows) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.fbo);
        gl.uniform1i(gl.getUniformLocation(caster, "pass"), pass);
        gl.viewport(0, 0, shadow.width, shadow.height);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, count);
      }
      shadowElevation = altitude;
    }
    for (const prog of [city, background]) {
      gl.useProgram(prog);
      const loc = (name) => gl.getUniformLocation(prog, name);
      gl.uniform3fv(loc("eye"), eye);
      gl.uniform3f(loc("forward"), -s * b, -a, -c * b);
      gl.uniform3f(loc("right"), c * fx, 0, -s * fx);
      gl.uniform3f(loc("up"), -s * a * fy, b * fy, -c * a * fy);
      gl.uniform3fv(loc("sun"), sun);
      gl.uniform1f(loc("night"), night);
      gl.uniform1f(loc("time"), elapsed);
    }
    gl.useProgram(city);
    gl.bindFramebuffer(gl.FRAMEBUFFER, reflection.fbo);
    gl.viewport(0, 0, reflection.width, reflection.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(gl.getUniformLocation(city, "pass"), 1);
    cityPass(eye);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(background);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(city);
    gl.uniform1i(gl.getUniformLocation(city, "pass"), 2);
    cityPass(eye);
  }

  function snapshot() {
    draw();
    const link = document.createElement("a");
    link.download = `west-palm-beach-twin-${VIEWS[view ? view.selectedIndex : 0].name.replace(/\W+/g, "-").toLowerCase()}.jpg`;
    link.href = canvas.toDataURL("image/jpeg", 0.93);
    link.click();
  }
  const shot = $("#shot");
  if (shot) shot.onclick = snapshot;

  // Small API for the project site, offline stills and tests.
  window.wpb = {
    setView, pause, snapshot,
    capture(i, night = 0, w, h, t = 0) {
      paused = true;
      if (i != null) [x, y, z, r, yaw, pitch] = presets[i];
      if (lighting) lighting.value = night;
      elapsed = t;
      draw(w, h);
      return canvas.toDataURL("image/jpeg", 0.92);
    },
    look(c, night = 0, w, h, t = 0) {
      paused = true;
      [x, y, z, r, yaw, pitch] = c;
      if (lighting) lighting.value = night;
      elapsed = t;
      draw(w, h);
      return canvas.toDataURL("image/jpeg", 0.92);
    },
    orbit(t, w, h, night = 0) {
      paused = true; elapsed = t; yaw = 1.13 + t * .058; r = 1380 - t * 32; pitch = .16; y = 48; x = -270; z = 100;
      if (lighting) lighting.value = night;
      draw(w, h);
      return canvas.toDataURL("image/jpeg", 0.92);
    },
    get eye() { return lastEye; },
  };
  addEventListener("message", (e) => {
    const d = e.data || {};
    if (d.target !== "wpb") return;
    if (d.view != null) setView(d.view);
    if (d.night != null && lighting) { lighting.value = d.night; dirty = true; }
    if (d.pause != null) pause(!!d.pause);
    if (d.visible != null) { offscreen = !d.visible; dirty = true; }
  });

  frame(performance.now());
  if (gl.getError() !== gl.NO_ERROR) throw new Error("The WebGL scene failed to render.");
  if (bar) bar.style.transform = "scaleX(1)";
  document.body.classList.add("ready");
  tell("ready");
}
start().catch((error) => {
  console.error(error);
  document.body.classList.add("failed");
  say(error.message);
  tell("error", { message: error.message });
});
