// main.js — wires everything together: the fixed-step loop, mouse and
// keyboard input, the toolbar and top bar, challenges, stats and the
// screenshot demo mode (?shot=...).

import { MATERIALS } from './materials.js';
import { makeRng } from './rng.js';
import {
  GROUND_Y, WORLD_HEIGHT, WORLD_WIDTH, addStaticBox, clearDynamic,
  createWorld, stepWorld, wakeAll,
} from './physics.js';
import { createRenderer, drawWorld } from './renderer.js';
import {
  createAudio, ensureAudio, playBoom, playPop, playThud, playWin,
} from './audio.js';
import {
  CHALLENGES, buildChallengeScene, buildPreset, checkChallenge,
} from './presets.js';
import {
  TOOLS, createToolState, dragPreview, toolById, toolMove, toolPress,
  toolRelease,
} from './tools.js';
import { buildShotScene, shotFromUrl } from './shots.js';

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const world = createWorld();
const audio = createAudio();
const tools = createToolState();
const rng = makeRng((Date.now() % 100000) + 1);

// Fixed arena bounds: floor and side walls as static bodies.
addStaticBox(world, WORLD_WIDTH / 2, GROUND_Y + 26, WORLD_WIDTH, 52, MATERIALS.wall, { materialName: 'wall', color: '#3d4a2f', dark: '#2c3621' });
addStaticBox(world, -26, WORLD_HEIGHT / 2, 52, WORLD_HEIGHT, MATERIALS.wall, { materialName: 'wall', color: '#4b5563', dark: '#374151' });
addStaticBox(world, WORLD_WIDTH + 26, WORLD_HEIGHT / 2, 52, WORLD_HEIGHT, MATERIALS.wall, { materialName: 'wall', color: '#4b5563', dark: '#374151' });

const view = {
  challenge: null,
  banner: null,
  bannerUntil: 0,
  preview: null,
  paused: false,
  slowmo: false,
  muted: false,
  stars: 0,
  shotLabel: null,
};

const $ = (id) => document.getElementById(id);
const els = {
  toolbar: $('toolbar'),
  hint: $('hint'),
  stats: $('stats'),
  gravity: $('gravity'),
  gravityVal: $('gravity-val'),
  wind: $('wind'),
  windVal: $('wind-val'),
  pauseBtn: $('pause-btn'),
  clearBtn: $('clear-btn'),
  soundBtn: $('sound-btn'),
  slowBtn: $('slow-btn'),
  challengeSel: $('challenge'),
  presetBar: $('presets'),
  help: $('help'),
};

// ---- toolbar ---------------------------------------------------------------

for (const tool of TOOLS) {
  const btn = document.createElement('button');
  btn.className = 'tool';
  btn.dataset.tool = tool.id;
  btn.title = `${tool.label} — ${tool.hint}`;
  btn.innerHTML = `<span class="tool-key">${tool.key}</span><span class="tool-label">${tool.label}</span>`;
  btn.addEventListener('click', () => selectTool(tool.id));
  els.toolbar.appendChild(btn);
}
selectTool('grab');

function selectTool(id) {
  tools.active = id;
  tools.springFirst = null;
  tools.grabbed = null;
  for (const btn of els.toolbar.querySelectorAll('.tool')) {
    btn.classList.toggle('active', btn.dataset.tool === id);
  }
  els.hint.textContent = toolById(id).hint;
}

// ---- presets -----------------------------------------------------------------

const PRESETS = [
  ['tower', 'Tower'],
  ['pyramid', 'Pyramid'],
  ['domino', 'Domino run'],
  ['bridge', 'Bridge'],
  ['pendulum', 'Pendulum'],
  ['car', 'Jump car'],
];
for (const [id, label] of PRESETS) {
  const btn = document.createElement('button');
  btn.className = 'preset';
  btn.textContent = label;
  btn.addEventListener('click', () => {
    buildPreset(world, id, rng);
    playPop(audio);
    showBanner(`${label} built — now break it`);
  });
  els.presetBar.appendChild(btn);
}

// ---- challenges --------------------------------------------------------------

for (const c of CHALLENGES) {
  const opt = document.createElement('option');
  opt.value = c.id;
  opt.textContent = c.label;
  els.challengeSel.appendChild(opt);
}
els.challengeSel.addEventListener('change', () => {
  const id = els.challengeSel.value;
  view.challenge = CHALLENGES.find((c) => c.id === id) ?? null;
  if (id !== 'none') {
    buildChallengeScene(world, id, rng);
    showBanner(`Challenge: ${view.challenge.label}`);
  } else {
    view.challenge = null;
  }
});

// ---- top-bar controls ----------------------------------------------------------

els.gravity.addEventListener('input', () => {
  world.gravityScale = Number(els.gravity.value) / 100;
  els.gravityVal.textContent = `${els.gravity.value}%`;
  wakeAll(world); // new gravity, new physics: sleeping bodies re-settle
});
els.wind.addEventListener('input', () => {
  world.wind = Number(els.wind.value);
  els.windVal.textContent = els.wind > 0 ? `→ ${els.wind}` : els.wind < 0 ? `← ${-els.wind}` : '0';
  if (els.wind !== 0) wakeAll(world);
});
els.pauseBtn.addEventListener('click', togglePause);
els.clearBtn.addEventListener('click', () => {
  clearDynamic(world);
  view.challenge = null;
  els.challengeSel.value = 'none';
  playPop(audio);
});
els.soundBtn.addEventListener('click', () => {
  audio.muted = !audio.muted;
  els.soundBtn.textContent = audio.muted ? '🔇 Sound off' : '🔊 Sound on';
  els.soundBtn.classList.toggle('off', audio.muted);
});
els.slowBtn.addEventListener('click', () => {
  view.slowmo = !view.slowmo;
  els.slowBtn.classList.toggle('active', view.slowmo);
  els.slowBtn.textContent = view.slowmo ? '⏱ Slow-mo on' : '⏱ Slow-mo';
});

function togglePause() {
  view.paused = !view.paused;
  els.pauseBtn.textContent = view.paused ? '▶ Resume' : '⏸ Pause';
  els.pauseBtn.classList.toggle('active', view.paused);
}

function showBanner(text, seconds = 3) {
  view.banner = text;
  view.bannerUntil = performance.now() + seconds * 1000;
}

// ---- input ---------------------------------------------------------------------

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * WORLD_WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * WORLD_HEIGHT,
  };
}

canvas.addEventListener('pointerdown', (event) => {
  ensureAudio(audio);
  canvas.setPointerCapture(event.pointerId);
  const p = canvasPoint(event);
  toolPress(tools, world, tools.active, p.x, p.y, { pop: () => playPop(audio), boom: () => playBoom(audio) });
  if (tools.active === 'sand' || tools.active === 'water') tools.spraying = true;
});
canvas.addEventListener('pointermove', (event) => {
  const p = canvasPoint(event);
  toolMove(tools, world, tools.active, p.x, p.y);
});
canvas.addEventListener('pointerup', (event) => {
  const p = canvasPoint(event);
  toolRelease(tools, world, tools.active, p.x, p.y, { pop: () => playPop(audio), boom: () => playBoom(audio) });
});
canvas.addEventListener('pointerleave', () => {
  tools.dragStart = null;
  tools.dragCurrent = null;
  tools.grabbed = null;
  tools.spraying = false;
});

window.addEventListener('keydown', (event) => {
  if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'SELECT')) return;
  const tool = TOOLS.find((t) => t.key === event.key);
  if (tool) { selectTool(tool.id); return; }
  if (event.code === 'Space') { event.preventDefault(); togglePause(); }
  if (event.key === 'c' || event.key === 'C') els.clearBtn.click();
  if (event.key === 'Delete' || event.key === 'Backspace') {
    clearDynamic(world);
  }
});

window.addEventListener('click', () => ensureAudio(audio), { once: true });

// ---- demo / screenshot mode ------------------------------------------------------

const shot = shotFromUrl();
if (shot) {
  view.shotLabel = buildShotScene(world, shot.shot, shot.seed);
  els.help.style.display = 'none';
  if (view.shotLabel) showBanner(view.shotLabel, 600);
  document.title = `Tumbleworks — ${shot.shot}`;
} else {
  // A friendly opening scene for first-time players.
  buildPreset(world, 'tower', rng);
}

// ---- main loop -------------------------------------------------------------------

let lastTime = performance.now();
let fpsAcc = 0, fpsCount = 0, fpsShown = 60;
let lastCollisionCount = 0;
let simAcc = 0;
const SIM_STEP = 1 / 120;

function frame(now) {
  const rawDt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  fpsAcc += rawDt; fpsCount++;
  if (fpsAcc >= 0.5) {
    fpsShown = Math.round(fpsCount / fpsAcc);
    fpsAcc = 0; fpsCount = 0;
  }

  if (!view.paused) {
    // Fixed-step simulation: a variable frame rate must never change the
    // physics, or a slow frame's clamped dt tunnels balls through boxes
    // and shakes towers apart. The sim always advances in 1/120 s steps.
    simAcc += view.slowmo ? rawDt * 0.35 : rawDt;
    let steps = 0;
    while (simAcc >= SIM_STEP && steps < 8) {
      stepWorld(world, SIM_STEP);
      simAcc -= SIM_STEP;
      steps++;
    }
    if (steps === 8) simAcc = 0; // drop backlog instead of spiralling
  }

  // Impact sounds from fresh collisions.
  if (world.stats.collisions > lastCollisionCount) {
    const fresh = world.impacts[world.impacts.length - 1];
    if (fresh) playThud(audio, fresh.strength);
  }
  lastCollisionCount = world.stats.collisions;

  // Challenge win check.
  if (view.challenge && view.challenge.id !== 'none' && !view.banner) {
    if (checkChallenge(world, view.challenge.id)) {
      view.stars += 1;
      playWin(audio);
      showBanner(`★ Challenge complete! Stars: ${view.stars}`, 4);
      view.challenge = null;
      els.challengeSel.value = 'none';
    }
  }

  if (view.banner && now > view.bannerUntil) view.banner = null;
  view.preview = tools.dragStart ? dragPreview(tools) : null;

  drawWorld(renderer, world, view);
  updateStats();
  requestAnimationFrame(frame);
}

function updateStats() {
  els.stats.textContent =
    `${world.bodies.filter((b) => !b.static).length} parts · ` +
    `${world.particles.length} grains · ${world.springs.length} springs · ` +
    `${fpsShown} fps${view.paused ? ' · PAUSED' : ''}${view.stars ? ` · ★ ${view.stars}` : ''}`;
}

requestAnimationFrame(frame);

// Expose a little debug surface for play-testing from the console.
window.tumbleworks = { world, view, tools };
