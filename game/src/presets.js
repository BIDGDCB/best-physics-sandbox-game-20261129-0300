// presets.js — one-click scenes the player can drop in and then break, plus
// the three challenges that give free play a goal. All built from the same
// spawn calls the toolbar uses, so a preset is just a saved construction.

import { MATERIALS } from './materials.js';
import {
  GROUND_Y, WORLD_WIDTH, addBox, addCircle, addSpring, addStaticBox,
} from './physics.js';

export const CHALLENGES = [
  { id: 'none', label: 'Free play' },
  { id: 'tower', label: 'Tower High — stack above the line' },
  { id: 'basket', label: 'Into the Basket — land a ball in it' },
  { id: 'domino', label: 'Domino Day — flatten every plank' },
];

export function buildPreset(world, name, rng) {
  clearForPreset(world);
  if (name === 'tower') buildTower(world, rng);
  else if (name === 'domino') buildDominoRun(world, rng);
  else if (name === 'bridge') buildBridge(world, rng);
  else if (name === 'pendulum') buildPendulum(world, rng);
  else if (name === 'car') buildCar(world, rng);
  else if (name === 'pyramid') buildPyramid(world, rng);
}

function clearForPreset(world) {
  // Keep the whole arena: the floor and both side walls. The old filter
  // only kept statics near the floor, so the first preset click silently
  // dropped the side walls and balls could roll off the edge of the world.
  world.bodies = world.bodies.filter((b) => b.static && b.material === 'wall'
    && (b.y >= GROUND_Y - 30 || b.x < 0 || b.x > WORLD_WIDTH));
  world.particles.length = 0;
  world.springs.length = 0;
}

export function buildTower(world, rng) {
  const cx = 640;
  let top = GROUND_Y; // the surface the next row rests on — moves up as we build
  for (let row = 0; row < 7; row++) {
    const count = row % 2 === 0 ? 3 : 2;
    const span = count === 3 ? 138 : 92;
    const y = top - 22; // boxes spawn already touching: no landing impact
    for (let i = 0; i < count; i++) {
      const x = cx - span / 2 + (i + 0.5) * (span / count);
      addBox(world, x, y, 44, 44, MATERIALS.box, { materialName: 'box' });
    }
    top -= 44;
    if (row % 2 === 1) {
      // A plank caps the row: it sits on the boxes, never inside them.
      addBox(world, cx, top - 6, 130, 12, MATERIALS.plank, { materialName: 'plank' });
      top -= 12;
    }
  }
  addCircle(world, 420, 200, 26, MATERIALS.ball, { materialName: 'ball', vx: 60 });
  // Both balls fall away from the tower so the scene stays built.
  addCircle(world, 860, 140, 20, MATERIALS.bouncy, { materialName: 'bouncy', vx: 40 });
}

export function buildPyramid(world, rng) {
  const cx = 640;
  const rows = 6;
  for (let row = 0; row < rows; row++) {
    const n = rows - row;
    const y = GROUND_Y - 22 - row * 44;
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * 47;
      addBox(world, x, y, 44, 44, MATERIALS.box, { materialName: 'box' });
    }
  }
  addCircle(world, 300, 160, 24, MATERIALS.ball, { materialName: 'ball', vx: 120 });
}

export function buildDominoRun(world, rng) {
  const startX = 220;
  for (let i = 0; i < 10; i++) {
    const x = startX + i * 62;
    addBox(world, x, GROUND_Y - 55, 14, 110, MATERIALS.plank, {
      materialName: 'plank',
      angle: i === 0 ? -0.35 : 0,
      color: i % 2 ? '#e86a92' : '#c98f4e',
    });
  }
  // A ball rolls in from the left to start the run.
  addCircle(world, 90, GROUND_Y - 120, 22, MATERIALS.ball, { materialName: 'ball', vx: 320 });
  // A stack to finish against.
  for (let r = 0; r < 3; r++) {
    addBox(world, 1000, GROUND_Y - 22 - r * 44, 44, 44, MATERIALS.box, { materialName: 'box' });
  }
}

export function buildBridge(world, rng) {
  // A taut deck: 8 planks spaced 64 px (2 px gaps) make an attach-point
  // chain of 510 px between supports 523 px apart, so the deck hangs
  // level instead of sagging into a V. A chain longer than its span has
  // slack and must sag; this one is shorter, so it stays up.
  // The supports stand under the end planks: each end plank rests on
  // ~49 px of support top, not on a 4 px knife edge as before, or the
  // whole chain slips off the moment a ball lands on it.
  addStaticBox(world, 345, GROUND_Y - 60, 90, 120, MATERIALS.wall, { materialName: 'wall' });
  addStaticBox(world, 850, GROUND_Y - 60, 90, 120, MATERIALS.wall, { materialName: 'wall' });
  let prev = null;
  let first = null, last = null;
  for (let i = 0; i < 8; i++) {
    const x = 372 + i * 64;
    // Planks rest on the supports (top at GROUND_Y - 120) with no overlap:
    // centre 7 px above the support top, spaced 2 px apart.
    const plank = addBox(world, x, GROUND_Y - 127, 62, 14, MATERIALS.plank, { materialName: 'plank' });
    if (i === 0) first = plank;
    if (i === 7) last = plank;
    if (prev) {
      // The springs join the planks edge to edge: the attach points are
      // 2 px apart (planks 62 wide, spaced 64), so the rest length is 2.
      addSpring(world, prev, plank, 31, 0, -31, 0, 2, 2.5);
    }
    prev = plank;
  }
  // Anchor both ends to the supports, or the whole bridge just falls down.
  // The anchors pull OUTWARD, to the outer edges of the supports: they
  // put the deck in tension. Anchors pulling inward instead compress the
  // deck and it buckles downward into a V.
  addSpring(world, null, first, 300, GROUND_Y - 120, -31, 0, 42, 3.0);
  addSpring(world, null, last, 895, GROUND_Y - 120, 31, 0, 45, 3.0);
  addCircle(world, 640, 260, 22, MATERIALS.ball, { materialName: 'ball' });
  addCircle(world, 700, 180, 18, MATERIALS.bouncy, { materialName: 'bouncy' });
}

export function buildPendulum(world, rng) {
  const anchorX = 640, anchorY = 120;
  const bob = addCircle(world, anchorX + 220, 380, 30, MATERIALS.ball, { materialName: 'ball' });
  addSpring(world, null, bob, anchorX, anchorY, 0, 0, 300, 0.05);
  const bob2 = addCircle(world, anchorX - 180, 420, 22, MATERIALS.bouncy, { materialName: 'bouncy' });
  addSpring(world, null, bob2, anchorX, anchorY, 0, 0, 300, 0.05);
  // Cups of sand to pour through the swing.
  for (let i = 0; i < 5; i++) {
    addBox(world, 300 + i * 90, GROUND_Y - 23, 44, 44, MATERIALS.box, { materialName: 'box' });
  }
}

export function buildCar(world, rng) {
  // A ramp on the left, a springy car that launches off it.
  addStaticBox(world, 260, GROUND_Y - 40, 420, 18, MATERIALS.wall, {
    materialName: 'wall', angle: -0.28, color: '#7a6a53',
  });
  const chassis = addBox(world, 300, GROUND_Y - 190, 150, 34, MATERIALS.steel, { materialName: 'steel' });
  const wheelL = addCircle(world, 250, GROUND_Y - 150, 26, MATERIALS.ball, { materialName: 'ball', color: '#222831', dark: '#111418' });
  const wheelR = addCircle(world, 355, GROUND_Y - 150, 26, MATERIALS.ball, { materialName: 'ball', color: '#222831', dark: '#111418' });
  addSpring(world, chassis, wheelL, -50, 10, 0, 0, 42, 0.5);
  addSpring(world, chassis, wheelR, 50, 10, 0, 0, 42, 0.5);
  chassis.vx = 420;
  wheelL.vx = 420; wheelR.vx = 420;
  wheelL.av = 8; wheelR.av = 8;
  // Landing stack on the right.
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 3 - r; i++) {
      addBox(world, 1020 + (i - (2 - r) / 2) * 47, GROUND_Y - 22 - r * 44, 44, 44, MATERIALS.box, { materialName: 'box' });
    }
  }
}

// ---- challenge state -------------------------------------------------------

export function buildChallengeScene(world, challengeId, rng) {
  clearForPreset(world);
  if (challengeId === 'domino') {
    for (let i = 0; i < 5; i++) {
      addBox(world, 420 + i * 70, GROUND_Y - 55, 14, 110, MATERIALS.plank, {
        materialName: 'plank', color: '#e86a92',
      });
    }
    addCircle(world, 240, 200, 24, MATERIALS.ball, { materialName: 'ball' });
  } else if (challengeId === 'basket') {
    addCircle(world, 420, 160, 24, MATERIALS.ball, { materialName: 'ball' });
    addCircle(world, 500, 120, 20, MATERIALS.bouncy, { materialName: 'bouncy' });
  } else if (challengeId === 'tower') {
    for (let i = 0; i < 6; i++) {
      addBox(world, 560 + (i % 2) * 48, GROUND_Y - 22 - Math.floor(i / 2) * 44, 44, 44, MATERIALS.box, { materialName: 'box' });
    }
  }
}

export function checkChallenge(world, challengeId) {
  if (challengeId === 'tower') {
    // Any dynamic body resting (slow) with its top above the line wins.
    for (const b of world.bodies) {
      if (b.static) continue;
      const top = b.kind === 'circle' ? b.y - b.r : b.y - b.h / 2;
      const speed = Math.hypot(b.vx, b.vy);
      if (top < 220 && speed < 60) return true;
    }
    return false;
  }
  if (challengeId === 'basket') {
    for (const b of world.bodies) {
      if (b.static || b.kind !== 'circle') continue;
      if (b.x > 1062 && b.x < 1218 && b.y > 560 && b.y < 700) return true;
    }
    return false;
  }
  if (challengeId === 'domino') {
    const planks = world.bodies.filter((b) => b.material === 'plank' && !b.static);
    if (planks.length === 0) return false;
    return planks.every((b) => Math.abs(Math.sin(b.angle)) > 0.7 || Math.abs(b.angle % Math.PI) > 1.1);
  }
  return false;
}
