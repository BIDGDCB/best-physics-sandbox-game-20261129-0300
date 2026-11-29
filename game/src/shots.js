// shots.js — deterministic demo scenes for screenshots. A URL like
// ?shot=play&seed=7 builds the same scene every time from the same spawn
// calls the player uses, so each screenshot is a real render of the game.

import { MATERIALS } from './materials.js';
import { makeRng } from './rng.js';
import {
  GROUND_Y, WORLD_WIDTH, addBox, addCircle, addParticle, addSpring,
  addStaticBox,
} from './physics.js';
import { buildCar, buildDominoRun, buildTower } from './presets.js';

export function shotFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return null;
  const seed = Number.parseInt(params.get('seed') ?? '1', 10) || 1;
  return { shot, seed };
}

// Build the scene for a named shot. Returns a label the HUD can show.
export function buildShotScene(world, shot, seed) {
  const rng = makeRng(seed);
  // Keep the whole arena (floor plus both side walls), not just the floor.
  world.bodies = world.bodies.filter((b) => b.static && b.material === 'wall'
    && (b.y >= GROUND_Y - 30 || b.x < 0 || b.x > WORLD_WIDTH));
  world.particles.length = 0;
  world.springs.length = 0;

  if (shot === 'start') {
    // A tower mid-build with balls in the air and sand pouring in.
    buildTower(world, rng);
    // A pouring stream: grains spaced wider than their diameter, or they
    // spawn overlapped and burst apart.
    for (let i = 0; i < 45; i++) {
      addParticle(world, 1050 + rng() * 12 - 6, 110 + i * 8, MATERIALS.sand, {
        materialName: 'sand', vx: (rng() - 0.5) * 20, vy: rng() * 40,
      });
    }
    addCircle(world, 180, 240, 26, MATERIALS.ball, { materialName: 'ball', vx: 90 });
    addCircle(world, 1080, 180, 20, MATERIALS.bouncy, { materialName: 'bouncy', vx: -70 });
    return 'Tumbleworks — build it, break it';
  }

  if (shot === 'play') {
    // Domino run mid-collapse, with a crate stack for the last domino to hit.
    buildDominoRun(world, rng);
    addCircle(world, 640, 150, 24, MATERIALS.ball, { materialName: 'ball' });
    return 'Domino run mid-collapse';
  }

  if (shot === 'play2') {
    // Water pouring into a walled pool, sand piling beside it, pendulum swinging.
    addStaticBox(world, 420, GROUND_Y - 50, 20, 100, MATERIALS.wall, { materialName: 'wall' });
    addStaticBox(world, 760, GROUND_Y - 50, 20, 100, MATERIALS.wall, { materialName: 'wall' });
    for (let i = 0; i < 260; i++) {
      addParticle(world, 470 + rng() * 220, 300 + rng() * 180, MATERIALS.water, {
        materialName: 'water', vx: (rng() - 0.5) * 30, vy: rng() * 60,
      });
    }
    for (let i = 0; i < 120; i++) {
      addParticle(world, 950 + rng() * 100, 500 + rng() * 130, MATERIALS.sand, {
        materialName: 'sand', vx: (rng() - 0.5) * 10, vy: rng() * 20,
      });
    }
    // The bob hangs straight below its anchor at exactly the spring's
    // rest length, so with no sideways push it would only bob up and
    // down — give it a sideways kick so the shot shows a real swing.
    const bob = addCircle(world, 300, 420, 28, MATERIALS.ball, { materialName: 'ball', vx: 260 });
    addSpring(world, null, bob, 300, 120, 0, 0, 300, 0.05);
    addBox(world, 300, GROUND_Y - 23, 46, 46, MATERIALS.box, { materialName: 'box' });
    return 'Water, sand and a swinging pendulum';
  }

  if (shot === 'end') {
    // The springy car mid-flight off the ramp, landing stack waiting.
    buildCar(world, rng);
    addCircle(world, 900, 200, 20, MATERIALS.bouncy, { materialName: 'bouncy', vx: -60 });
    return 'The car flies — build your own';
  }

  return null;
}

export { WORLD_WIDTH };
