import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// Left to right, as KALIMBA_TINES in src/songs.ts.
const TINES = "2°° 7° 5° 3° 1° 6 4 2 1 3 5 7 2° 4° 6° 1°° 3°°".split(" ");
const BEAT = 60 / 132;
const STEEL = new THREE.Color("#DBD9D4");
const GOLD = new THREE.Color("#FF9412");

const stage = document.querySelector(".stage");
const canvas = stage.querySelector("canvas");
const rows = [...document.querySelectorAll(".now .n")];

// A note in _data/tune.json is "tine+tine:beats": the second tine, plucked softly with the first, and the beats are optional.
// The timing is the published one, in Ektaal: four bars of three beats to a row, each bar leaning on its first beat.
let end = 0;
const score = rows.flatMap((line) =>
  [...line.querySelectorAll("span")].flatMap((span) => {
    const beats = Number(span.dataset.beats);
    const at = end;
    end += beats;
    const note = { at, tine: span.textContent, volume: at % 3 ? 0.8 : 1, span, line };
    return span.dataset.with ? [note, { at, tine: span.dataset.with, volume: 0.45 }] : [note];
  }),
);
const lost = score.find((n) => !TINES.includes(n.tine));
if (lost) throw new Error(`No tine plays ${lost.tine}`);

let audio, out;
function startAudio() {
  audio = new AudioContext();
  out = new GainNode(audio, { gain: 0.35 });
  const room = audio.createBuffer(2, audio.sampleRate * 2.5, audio.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = room.getChannelData(ch);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3.5;
  }
  out.connect(audio.destination);
  out
    .connect(new ConvolverNode(audio, { buffer: room }))
    .connect(new BiquadFilterNode(audio, { type: "lowpass", frequency: 3200 }))
    .connect(new GainNode(audio, { gain: 0.65 }))
    .connect(audio.destination);
}

function ring(tine, volume) {
  const semitone = [0, 2, 4, 5, 7, 9, 11][tine[0] - 1] + 12 * (tine.length - 1);
  const pitch = 261.63 * 2 ** (semitone / 12);
  // No two plucks of a person are equally strong.
  volume *= 0.88 + 0.24 * Math.random();
  const now = audio.currentTime;
  const side = new StereoPannerNode(audio, { pan: (TINES.indexOf(tine) - 8) / 14 });
  side.connect(out);
  // The thumb leaving the tine knocks on the box.
  const knock = new GainNode(audio, { gain: volume * 0.5 });
  knock.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
  const box = new OscillatorNode(audio, { frequency: 150 });
  box.frequency.exponentialRampToValueAtTime(70, now + 0.06);
  box.connect(knock).connect(side);
  box.start(now);
  box.stop(now + 0.06);
  // A tine is a bar fixed at one end: its first overtone is about 6.27 times the note, and dies fast.
  for (const [ratio, level, seconds] of [[1, 1, 2.6 - semitone / 20], [2, 0.1, 0.9], [6.27, 0.1, 0.12]]) {
    const gain = new GainNode(audio, { gain: 0 });
    gain.gain.linearRampToValueAtTime(volume * level, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    const tone = new OscillatorNode(audio, { frequency: pitch * ratio });
    tone.connect(gain).connect(side);
    tone.start(now);
    tone.stop(now + seconds);
  }
}

const NOISE = `
  varying vec3 vPlace;
  float dice(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float soft(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    vec2 o = vec2(0, 1);
    return mix(
      mix(mix(dice(i), dice(i + o.yxx), f.x), mix(dice(i + o.xyx), dice(i + o.yyx), f.x), f.y),
      mix(mix(dice(i + o.xxy), dice(i + o.yxy), f.x), mix(dice(i + o.xyy), dice(i + o.yyy), f.x), f.y), f.z);
  }
  float cloud(vec3 p) { return 0.55 * soft(p) + 0.3 * soft(p * 2.1 + 7.0) + 0.15 * soft(p * 4.3 + 3.0); }
`;
// The model has no textures: grain and brushing are computed from the place on the part, in millimeters.
function paint(material, { color = "", roughness = "", normal = "", light = "", vertex = "", bend = { value: 0 } }) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.bend = bend;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPlace;\nuniform float bend;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvPlace = position * 1000.0;\n${vertex}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\nvec3 p = vPlace;\n${color}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${roughness}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${normal}`)
      .replace("#include <opaque_fragment>", `${light}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => color + roughness + normal + light + vertex;
}

function wood() {
  const material = new THREE.MeshPhysicalMaterial({ roughness: 0.55, clearcoat: 0.7, clearcoatRoughness: 0.16 });
  paint(material, {
    // A plank cut beside the heart of the tree: rings around an axis that runs along the tines.
    color: `
      vec3 q = p + vec3(9.0, 9.0, 0.0) * (cloud(p * vec3(0.022, 0.022, 0.007)) - 0.5) * 2.0;
      float ring = length(q.xy - vec2(24.0, -46.0)) * 0.16 + 0.35 * cloud(p * vec3(0.12, 0.12, 0.015));
      float year = fract(ring);
      float late = smoothstep(0.15, 0.85, year) * (1.0 - smoothstep(0.9, 1.0, year));
      late *= 0.55 + 0.45 * dice(vec3(floor(ring), 1.0, 1.0));
      float fibre = cloud(p * vec3(1.6, 1.6, 0.045));
      float fine = 1.0 - smoothstep(0.25, 0.8, max(fwidth(p.x), fwidth(p.y)) * 3.0);
      float pore = smoothstep(0.7, 0.86, soft(p * vec3(3.0, 3.0, 0.16))) * fine;
      vec3 tone = mix(vec3(0.19, 0.078, 0.032), vec3(0.075, 0.027, 0.012), late);
      tone *= 0.72 + 0.5 * fibre;
      tone *= 0.85 + 0.3 * cloud(p * vec3(0.03, 0.03, 0.012) + 5.0);
      diffuseColor.rgb = mix(tone, tone * 0.35, 0.65 * pore);`,
    roughness: "roughnessFactor = 0.42 + 0.25 * fibre + 0.2 * pore;",
    // Little light gets through the sound hole, and less the deeper it goes.
    light: "if (length(p.xz - vec2(0.0, 52.0)) < 31.5) outgoingLight *= mix(0.12, 1.0, smoothstep(12.0, 29.8, p.y));",
  });
  return material;
}

// Soft boxes in a dark room: metal looks like metal only when it has something to mirror.
function studio() {
  const room = new THREE.Scene();
  const panel = (color, power, [w, h], [x, y, z]) => {
    const light = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }),
    );
    light.position.set(x, y, z);
    light.lookAt(0, 0, 0);
    room.add(light);
  };
  room.background = new THREE.Color("#3A332D");
  panel("#FFF1DE", 9, [5, 3], [-4, 6, -2]);
  panel("#FFFFFF", 5, [1.2, 9], [1.5, 6, -5]);
  panel("#FFD9AE", 4, [3, 5], [7, 3, 1]);
  panel("#EAF0FF", 2.6, [11, 5], [0, 5, 8]);
  return room;
}

// The dark line where the body meets the table.
function contactShadow() {
  const face = document.createElement("canvas");
  face.width = face.height = 512;
  const pen = face.getContext("2d");
  pen.shadowColor = "#3A1C06";
  pen.shadowBlur = 46;
  pen.shadowOffsetX = 1000;
  pen.beginPath();
  pen.roundRect(-1000 + 128, 80, 256, 352, 48);
  pen.fill();
  const map = new THREE.CanvasTexture(face);
  map.colorSpace = THREE.SRGBColorSpace;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.25), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.0004;
  return shadow;
}

// lift() in kalimba.sculta, plus half the tine's thickness. In meters.
const topOf = (s, l) => 0.00122 + 0.0035 * (s / l) - 0.0028 * (Math.max(s - l + 0.014, 0) / 0.014) ** 2;

function numberOn(tine, length) {
  const face = document.createElement("canvas");
  face.width = 128;
  face.height = 192;
  const pen = face.getContext("2d");
  pen.font = "700 125px Notes";
  pen.textAlign = "center";
  pen.fillStyle = "#0E0A07";
  pen.fillText(tine, 64, 160);
  const map = new THREE.CanvasTexture(face);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;
  // Bent to lie on the curved tip.
  const label = new THREE.PlaneGeometry(0.005, 0.0075, 1, 10);
  const spots = label.attributes.position;
  for (let i = 0; i < spots.count; i++) {
    const s = length - 0.0088 - spots.getY(i);
    spots.setXYZ(i, spots.getX(i), topOf(s, length), s);
  }
  return new THREE.Mesh(
    label,
    new THREE.MeshBasicMaterial({ map, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
}

async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const [{ scene: kalimba }] = await Promise.all([
    new GLTFLoader().loadAsync("/kalimba.glb"),
    document.fonts.load("700 120px Notes", "1°"),
  ]);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(studio(), 0.02).texture;
  scene.environmentIntensity = 0.75;
  const sun = new THREE.DirectionalLight("#FFE6C8", 2.6);
  sun.position.set(-0.24, 0.36, -0.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 4.5;
  sun.shadow.normalBias = 0.0004;
  Object.assign(sun.shadow.camera, { left: -0.16, right: 0.16, top: 0.16, bottom: -0.16, near: 0.1, far: 0.8 });
  const table = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: "#4A2508", opacity: 0.24 }));
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  scene.add(sun, table, kalimba);

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 2);
  camera.position.set(0, 0.42, 0.33);
  camera.lookAt(0, 0.012, 0.004);

  kalimba.traverse((part) => {
    if (!part.isMesh) return;
    part.castShadow = part.receiveShadow = true;
    if (part.material.name !== "wood") return;
    part.material = wood();
    // The slowest material to draw goes last, so what the tines cover is skipped.
    part.renderOrder = 1;
  });
  kalimba.add(contactShadow());
  const tines = new Map(
    TINES.map((name, i) => {
      const fromMiddle = Math.abs(i - 8);
      const mesh = kalimba.getObjectByName(`tine_${fromMiddle}`).clone();
      const length = mesh.geometry.boundingBox.max.z;
      const bend = { value: 0 };
      mesh.position.x = (i - 8) * 0.0067;
      mesh.material = mesh.material.clone();
      mesh.material.emissive.set("#FF5A00");
      paint(mesh.material, {
        bend,
        vertex: "float along = max(position.z, 0.0); transformed.y += bend * along * along;",
        roughness: "roughnessFactor = 0.22 + 0.1 * cloud(p * vec3(9.0, 9.0, 0.12));",
        normal: "normal.x += 0.05 * (cloud(p * vec3(7.0, 0.0, 0.05)) - 0.5); normal = normalize(normal);",
      });

      const number = numberOn(name, length);
      mesh.add(number);
      kalimba.add(mesh);
      return [name, { mesh, bend, number, length, plucked: -Infinity, volume: 0 }];
    }),
  );
  for (let i = 0; i < 9; i++) kalimba.getObjectByName(`tine_${i}`).removeFromParent();

  let beat = 0;
  let next = 0;
  let time = 0;
  let last;
  let sound = true;
  let playing = false;
  let visible = true;
  const audible = () => sound && audio.state === "running";

  function draw() {
    for (const { mesh, bend, number, length, plucked, volume } of tines.values()) {
      const age = time - plucked;
      const tip = age < 2 ? -0.0032 * volume * Math.exp(-3.5 * age) * Math.cos(age * 60) : 0;
      bend.value = tip / length ** 2;
      number.position.y = bend.value * (length - 0.0088) ** 2;
      const glow = Math.sqrt(volume) * Math.exp(-2 * age);
      mesh.material.color.lerpColors(STEEL, GOLD, glow);
      mesh.material.emissiveIntensity = 0.3 * glow;
    }
    kalimba.rotation.y = 0.32 + 0.14 * Math.sin(time * 0.35);
    renderer.render(scene, camera);
  }

  function pluck({ tine, volume, span, line }) {
    Object.assign(tines.get(tine), { plucked: time, volume });
    if (audible()) ring(tine, volume);
    if (!span) return;
    for (const other of rows) other.hidden = other !== line;
    document.querySelector(".now .on")?.classList.remove("on");
    span.classList.add("on");
  }

  function frame(ms) {
    if (!playing) return;
    // A hidden tab stops frames; do not rush through the notes it missed.
    const passed = Math.min((ms - (last ?? ms)) / 1000, 0.1);
    last = ms;
    time += passed;
    beat += passed / BEAT;
    while (score[next].at <= beat) {
      pluck(score[next]);
      if (++next === score.length) {
        next = 0;
        beat -= end;
      }
    }
    if (visible) draw();
    requestAnimationFrame(frame);
  }

  const playButton = document.getElementById("play");
  const soundButton = document.getElementById("sound");
  function setPlaying(on) {
    if (on && !playing) {
      last = undefined;
      requestAnimationFrame(frame);
    }
    playing = on;
    playButton.ariaPressed = on;
  }
  playButton.onclick = () => setPlaying(!playing);
  const showSound = () => { soundButton.ariaPressed = audible(); };
  soundButton.onclick = () => {
    sound = !audible();
    if (sound) {
      audio.resume();
      setPlaying(true);
    }
    showSound();
  };
  startAudio();
  audio.onstatechange = showSound;
  showSound();
  // Most browsers keep a page silent until the visitor does something on it.
  for (const type of ["pointerup", "keydown"]) {
    document.addEventListener(type, (event) => { if (!event.target.closest(".player")) audio.resume(); });
  }

  await renderer.compileAsync(scene, camera);
  new ResizeObserver(() => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(stage.clientWidth, stage.clientWidth, false);
    draw();
  }).observe(stage);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(stage);
  stage.classList.add("live");
  playButton.hidden = soundButton.hidden = false;
  setPlaying(!matchMedia("(prefers-reduced-motion: reduce)").matches);
}

// Without WebGL the picture stays.
start().catch(console.error);
