// tools.js — the build/spawn toolbar: what each tool does with a click, a
// drag and a release on the canvas. Tools are data; the input layer in
// main.js just forwards mouse events here.

import { MATERIALS } from './materials.js';
import {
  GROUND_Y, addBox, addCircle, addParticle, addSpring, addStaticBox,
  bodyAt, explode, removeBody, wakeBody,
} from './physics.js';

export const TOOLS = [
  { id: 'grab', label: 'Grab', key: '1', hint: 'Drag bodies around' },
  { id: 'ball', label: 'Ball', key: '2', hint: 'Drag to set size' },
  { id: 'box', label: 'Crate', key: '3', hint: 'Drag to set size' },
  { id: 'plank', label: 'Plank', key: '4', hint: 'Click two ends' },
  { id: 'sand', label: 'Sand', key: '5', hint: 'Hold to pour' },
  { id: 'water', label: 'Water', key: '6', hint: 'Hold to pour' },
  { id: 'spring', label: 'Spring', key: '7', hint: 'Click two bodies' },
  { id: 'wall', label: 'Wall', key: '8', hint: 'Drag a static wall' },
  { id: 'bomb', label: 'Bomb', key: '9', hint: 'Click to explode' },
  { id: 'erase', label: 'Erase', key: '0', hint: 'Click a body to remove' },
];

export function toolById(id) {
  return TOOLS.find((t) => t.id === id) ?? TOOLS[0];
}

export function createToolState() {
  return {
    active: 'grab',
    dragStart: null,
    dragCurrent: null,
    grabbed: null,
    grabPoint: null,
    springFirst: null, // {body, x, y} for the spring tool's first click
    spraying: false,
    sprayAcc: 0,
  };
}

// A mouse press starts a tool's gesture. Returns true when the tool handled it.
export function toolPress(state, world, toolId, x, y, audio) {
  state.dragStart = { x, y };
  state.dragCurrent = { x, y };
  if (toolId === 'grab') {
    const body = bodyAt(world, x, y);
    if (body) {
      wakeBody(body);
      state.grabbed = body;
      state.grabPoint = { x: x - body.x, y: y - body.y };
    }
    return true;
  }
  if (toolId === 'sand' || toolId === 'water') {
    state.spraying = true;
    sprayParticles(state, world, x, y);
    return true;
  }
  if (toolId === 'bomb') {
    explode(world, x, y, 170, 900);
    if (audio) audio.boom();
    return true;
  }
  if (toolId === 'erase') {
    const body = bodyAt(world, x, y);
    if (body) removeBody(world, body);
    return true;
  }
  if (toolId === 'spring') {
    const body = bodyAt(world, x, y);
    const point = body ? { x: x - body.x, y: y - body.y } : null;
    if (!state.springFirst) {
      state.springFirst = { body, point, x, y };
    } else {
      const first = state.springFirst;
      const a = first.body, b = body;
      const ax = a ? first.point.x : first.x;
      const ay = a ? first.point.y : first.y;
      const bx = b ? point.x : x;
      const by = b ? point.y : y;
      const wx = a ? a.x + ax : first.x;
      const wy = a ? a.y + ay : first.y;
      const rest = Math.hypot(x - wx, y - wy);
      if (rest > 20) {
        addSpring(world, a, b, ax, ay, bx, by, rest, 0.25);
        if (audio) audio.pop();
      }
      state.springFirst = null;
    }
    return true;
  }
  return true;
}

export function toolMove(state, world, toolId, x, y) {
  state.dragCurrent = { x, y };
  if (toolId === 'grab' && state.grabbed) {
    // A stiff invisible spring pulls the grabbed body toward the cursor.
    const body = state.grabbed;
    wakeBody(body); // held bodies never fall back asleep mid-drag
    const gx = x - state.grabPoint.x, gy = y - state.grabPoint.y;
    const dx = gx - body.x, dy = gy - body.y;
    body.vx += dx * 0.9;
    body.vy += dy * 0.9;
    body.vx *= 0.7;
    body.vy *= 0.7;
    body.av *= 0.8;
  }
  if ((toolId === 'sand' || toolId === 'water') && state.spraying) {
    sprayParticles(state, world, x, y);
  }
}

export function toolRelease(state, world, toolId, x, y, audio) {
  const start = state.dragStart ?? { x, y };
  const dx = x - start.x, dy = y - start.y;
  const dist = Math.hypot(dx, dy);
  if (toolId === 'ball') {
    const r = Math.max(10, Math.min(70, dist === 0 ? MATERIALS.ball.defaultRadius : dist));
    addCircle(world, start.x, start.y, r, MATERIALS.ball, { materialName: 'ball' });
    if (audio) audio.pop();
  } else if (toolId === 'box') {
    const w = Math.max(18, Math.min(160, Math.abs(dx) || MATERIALS.box.defaultSize));
    const h = Math.max(18, Math.min(160, Math.abs(dy) || MATERIALS.box.defaultSize));
    const cx = dist === 0 ? start.x : (start.x + x) / 2;
    const cy = dist === 0 ? start.y : (start.y + y) / 2;
    addBox(world, cx, cy, w, h, MATERIALS.box, { materialName: 'box' });
    if (audio) audio.pop();
  } else if (toolId === 'plank') {
    const len = Math.max(50, Math.min(320, dist || 120));
    const angle = dist === 0 ? 0 : Math.atan2(dy, dx);
    const cx = (start.x + x) / 2, cy = (start.y + y) / 2;
    addBox(world, cx, cy, len, 14, MATERIALS.plank, { materialName: 'plank', angle });
    if (audio) audio.pop();
  } else if (toolId === 'wall') {
    const w = Math.max(16, Math.abs(dx) || 60);
    const h = Math.max(16, Math.abs(dy) || 16);
    const cx = (start.x + x) / 2, cy = (start.y + y) / 2;
    addStaticBox(world, cx, cy, w, h, MATERIALS.wall, { materialName: 'wall' });
    if (audio) audio.pop();
  }
  state.dragStart = null;
  state.dragCurrent = null;
  state.grabbed = null;
  state.grabPoint = null;
  state.spraying = false;
}

function sprayParticles(state, world, x, y) {
  const materialName = state.active;
  const material = MATERIALS[materialName];
  state.sprayAcc += 1;
  for (let i = 0; i < 3; i++) {
    addParticle(world, x + (Math.random() - 0.5) * 14, y + (Math.random() - 0.5) * 8, material, {
      materialName,
      vx: (Math.random() - 0.5) * 40,
      vy: Math.random() * 30,
    });
  }
}

// What the renderer shows as a ghost while the player drags.
export function dragPreview(state) {
  if (!state.dragStart || !state.dragCurrent) return null;
  const toolId = state.active;
  const s = state.dragStart, c = state.dragCurrent;
  const dist = Math.hypot(c.x - s.x, c.y - s.y);
  if (toolId === 'ball') {
    return { kind: 'circle', x: s.x, y: s.y, r: Math.max(10, Math.min(70, dist)), color: MATERIALS.ball.color };
  }
  if (toolId === 'box') {
    return {
      kind: 'box', x: (s.x + c.x) / 2, y: (s.y + c.y) / 2,
      w: Math.max(18, Math.abs(c.x - s.x)), h: Math.max(18, Math.abs(c.y - s.y)),
      angle: 0, color: MATERIALS.box.color,
    };
  }
  if (toolId === 'plank') {
    return {
      kind: 'box', x: (s.x + c.x) / 2, y: (s.y + c.y) / 2,
      w: Math.max(50, dist), h: 14, angle: Math.atan2(c.y - s.y, c.x - s.x),
      color: MATERIALS.plank.color,
    };
  }
  if (toolId === 'wall') {
    return {
      kind: 'box', x: (s.x + c.x) / 2, y: (s.y + c.y) / 2,
      w: Math.max(16, Math.abs(c.x - s.x)), h: Math.max(16, Math.abs(c.y - s.y)),
      angle: 0, color: MATERIALS.wall.color,
    };
  }
  if (toolId === 'spring' && state.springFirst) {
    return { kind: 'line', x0: state.springFirst.x, y0: state.springFirst.y, x1: c.x, y1: c.y, color: '#ffd65a' };
  }
  return null;
}

export { GROUND_Y };
