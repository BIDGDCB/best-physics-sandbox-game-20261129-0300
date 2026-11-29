// physics.js — the simulation: rigid circles and boxes, sand/water particles,
// springs, gravity, wind, impulses, friction and stacking. No dependencies.
//
// Bodies are plain objects. The world steps at a fixed 1/120 s so the
// simulation behaves the same at any frame rate. Collisions use impulse
// resolution with positional correction; boxes use a separating-axis test.

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 800;
export const GROUND_Y = 748;

let nextBodyId = 1;

export function createWorld() {
  return {
    bodies: [],
    particles: [],
    springs: [],
    gravity: 900,
    gravityScale: 1,
    wind: 0,
    time: 0,
    stepCount: 0,
    impacts: [], // {x, y, strength} — fresh collision flashes for the renderer
    stats: { collisions: 0 },
  };
}

export function addCircle(world, x, y, radius, material, opts = {}) {
  const body = {
    id: nextBodyId++,
    kind: 'circle',
    x, y,
    vx: opts.vx ?? 0,
    vy: opts.vy ?? 0,
    angle: opts.angle ?? 0,
    av: opts.av ?? 0,
    r: radius,
    w: radius * 2,
    h: radius * 2,
    mass: Math.PI * radius * radius * material.density * 0.001,
    restitution: material.restitution,
    friction: material.friction,
    static: false,
    color: opts.color ?? material.color,
    dark: material.dark,
    material: opts.materialName ?? 'ball',
    born: world.time,
  };
  finishBody(body);
  world.bodies.push(body);
  return body;
}

export function addBox(world, x, y, w, h, material, opts = {}) {
  const body = {
    id: nextBodyId++,
    kind: 'box',
    x, y,
    vx: opts.vx ?? 0,
    vy: opts.vy ?? 0,
    angle: opts.angle ?? 0,
    av: opts.av ?? 0,
    r: 0,
    w, h,
    mass: (w * h * material.density) * 0.001,
    restitution: material.restitution,
    friction: material.friction,
    static: false,
    color: opts.color ?? material.color,
    dark: material.dark,
    material: opts.materialName ?? 'box',
    born: world.time,
  };
  finishBody(body);
  world.bodies.push(body);
  return body;
}

export function addStaticBox(world, x, y, w, h, material, opts = {}) {
  const body = {
    id: nextBodyId++,
    kind: 'box',
    x, y,
    vx: 0, vy: 0,
    angle: opts.angle ?? 0,
    av: 0,
    r: 0,
    w, h,
    mass: 0,
    restitution: material.restitution,
    friction: material.friction,
    static: true,
    color: opts.color ?? material.color,
    dark: material.dark,
    material: opts.materialName ?? 'wall',
    born: world.time,
  };
  finishBody(body);
  world.bodies.push(body);
  return body;
}

function finishBody(body) {
  body.invMass = body.static || body.mass === 0 ? 0 : 1 / body.mass;
  const inertia = body.kind === 'circle'
    ? 0.5 * body.mass * body.r * body.r
    : (body.mass * (body.w * body.w + body.h * body.h)) / 12;
  body.invInertia = body.static || inertia === 0 ? 0 : 1 / inertia;
  body.sleeping = false;
  body.sleepTimer = 0;
}

// A body at rest may fall asleep: once it has been nearly still for a
// while it is treated as static until something wakes it. Without this a
// tall stack slowly rocks itself apart — each substep's contact impulses
// inject a whisper of rotation that a tall stack amplifies — so the stack
// settles, sleeps and stands. Bodies hung from springs never sleep.
export function wakeBody(body) {
  if (!body) return;
  body.sleeping = false;
  body.sleepTimer = 0;
}

export function wakeAll(world) {
  for (const b of world.bodies) wakeBody(b);
}

function effectiveInvMass(body) {
  return body.static || body.sleeping ? 0 : body.invMass;
}

function effectiveInvInertia(body) {
  return body.static || body.sleeping ? 0 : body.invInertia;
}

export function addParticle(world, x, y, material, opts = {}) {
  if (world.particles.length >= 1400) return null;
  const p = {
    x, y,
    vx: opts.vx ?? 0,
    vy: opts.vy ?? 0,
    r: material.radius,
    color: opts.color ?? material.color,
    material: opts.materialName ?? 'sand',
    friction: material.friction,
    restitution: material.restitution,
  };
  world.particles.push(p);
  return p;
}

export function addSpring(world, a, b, ax, ay, bx, by, restLength, stiffness = 0.12) {
  const spring = {
    a, b, // bodies, or null for a fixed world anchor
    ax, ay, bx, by, // local offsets on each end (world coords when the end is fixed)
    restLength,
    stiffness,
    damping: 0.02,
  };
  world.springs.push(spring);
  return spring;
}

export function removeBody(world, body) {
  world.bodies = world.bodies.filter((b) => b !== body);
  world.springs = world.springs.filter((s) => s.a !== body && s.b !== body);
}

export function clearDynamic(world) {
  world.bodies = world.bodies.filter((b) => b.static);
  world.particles.length = 0;
  world.springs.length = 0;
  world.impacts.length = 0;
}

export function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.static) continue;
    if (b.kind === 'circle') {
      const dx = x - b.x, dy = y - b.y;
      if (dx * dx + dy * dy <= b.r * b.r) return b;
    } else {
      const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
      const lx = (x - b.x) * c - (y - b.y) * s;
      const ly = (x - b.x) * s + (y - b.y) * c;
      if (Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2) return b;
    }
  }
  return null;
}

export function explode(world, x, y, radius, power) {
  const r2 = radius * radius;
  for (const b of world.bodies) {
    if (b.static) continue;
    const dx = b.x - x, dy = b.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 > r2 || d2 < 1) continue;
    wakeBody(b);
    const d = Math.sqrt(d2);
    const f = (1 - d / radius) * power;
    b.vx += (dx / d) * f;
    b.vy += (dy / d) * f - f * 0.35;
    b.av += (Math.random() - 0.5) * 6;
  }
  for (const p of world.particles) {
    const dx = p.x - x, dy = p.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 > r2 || d2 < 1) continue;
    const d = Math.sqrt(d2);
    const f = (1 - d / radius) * power * 0.6;
    p.vx += (dx / d) * f;
    p.vy += (dy / d) * f - f * 0.4;
  }
  world.impacts.push({ x, y, strength: 1, ring: true });
}

// ---- stepping -------------------------------------------------------------

export function stepWorld(world, dt) {
  const sub = 2;
  const h = dt / sub;
  for (let i = 0; i < sub; i++) stepOnce(world, h);
  world.time += dt;
  // Fade impact flashes.
  for (let i = world.impacts.length - 1; i >= 0; i--) {
    world.impacts[i].strength -= dt * 2.2;
    if (world.impacts[i].strength <= 0) world.impacts.splice(i, 1);
  }
  // Sweep bodies that escaped the world entirely.
  world.bodies = world.bodies.filter((b) => b.static || (b.y < WORLD_HEIGHT + 600 && Math.abs(b.x) < WORLD_WIDTH + 2000));
  world.particles = world.particles.filter((p) => p.y < WORLD_HEIGHT + 200 && Math.abs(p.x) < WORLD_WIDTH + 1000);
}

function stepOnce(world, h) {
  world.stepCount++;
  const g = world.gravity * world.gravityScale;
  // Sleep update: a body nearly still for 0.35 s falls asleep, unless a
  // spring holds it (a pendulum must keep swinging).
  const sprung = new Set();
  for (const s of world.springs) {
    if (s.a) sprung.add(s.a);
    if (s.b) sprung.add(s.b);
  }
  for (const b of world.bodies) {
    if (b.static || b.sleeping) continue;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed < 25 && Math.abs(b.av) < 0.3 && !sprung.has(b)) {
      b.sleepTimer += h;
      if (b.sleepTimer > 0.2) {
        b.sleeping = true;
        b.vx = 0; b.vy = 0; b.av = 0;
      }
    } else {
      b.sleepTimer = 0;
    }
  }
  for (const b of world.bodies) {
    if (b.static || b.sleeping) continue;
    b.vy += g * h;
    b.vx += world.wind * h;
    b.vx *= 0.999;
    b.vy *= 0.999;
    b.av *= 0.995;
  }
  for (const p of world.particles) {
    p.vy += g * h * (p.material === 'water' ? 0.9 : 1);
    p.vx += world.wind * h * 0.5;
    p.vx *= 0.99;
    p.vy *= 0.995;
  }
  applySprings(world, h);
  integrate(world, h);
  // Several solver passes per substep: sequential impulse gives the first
  // contact of a pair the whole impulse, which torques a resting box one
  // way every substep; later passes see the induced motion and cancel it,
  // so a stack settles instead of rocking itself apart. Penetration is
  // re-measured each pass, so the positional correction converges rather
  // than over-shooting.
  for (let pass = 0; pass < 8; pass++) collideBodies(world);
  collideParticles(world, h);
}

function applySprings(world, h) {
  for (const s of world.springs) {
    const pa = worldPoint(s.a, s.ax, s.ay);
    const pb = worldPoint(s.b, s.bx, s.by);
    const dx = pb.x - pa.x, dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    // A stretched spring wakes a sleeping body it holds.
    if (Math.abs(dist - s.restLength) > 3) {
      wakeBody(s.a);
      wakeBody(s.b);
    }
    const nx = dx / dist, ny = dy / dist;
    const stretch = dist - s.restLength;
    const relVx = (velocityAt(s.b, pb) .vx ?? 0) - (velocityAt(s.a, pa).vx ?? 0);
    const relVy = (velocityAt(s.b, pb).vy ?? 0) - (velocityAt(s.a, pa).vy ?? 0);
    const relAlong = relVx * nx + relVy * ny;
    let force = stretch * s.stiffness * 900 - relAlong * s.damping * 60;
    // A spring stretched across the world would otherwise slingshot its
    // bodies at thousands of px/s in a single substep; cap the force so
    // the worst a stretched spring does is tug hard, never explode.
    force = Math.max(-40000, Math.min(40000, force));
    applyForceAt(s.a, pa, nx * force, ny * force, h);
    applyForceAt(s.b, pb, -nx * force, -ny * force, h);
  }
}

function worldPoint(body, lx, ly) {
  if (!body) return { x: lx, y: ly };
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

function velocityAt(body, p) {
  if (!body) return { vx: 0, vy: 0 };
  const rx = p.x - body.x, ry = p.y - body.y;
  return { vx: body.vx - body.av * ry, vy: body.vy + body.av * rx };
}

function applyForceAt(body, p, fx, fy, h) {
  if (!body || body.static || body.sleeping) return;
  body.vx += fx * body.invMass * h;
  body.vy += fy * body.invMass * h;
  const rx = p.x - body.x, ry = p.y - body.y;
  body.av += (rx * fy - ry * fx) * body.invInertia * h;
}

function integrate(world, h) {
  for (const b of world.bodies) {
    if (b.static || b.sleeping) continue;
    b.x += b.vx * h;
    b.y += b.vy * h;
    b.angle += b.av * h;
  }
  for (const p of world.particles) {
    p.x += p.vx * h;
    p.y += p.vy * h;
  }
}

// ---- collisions ------------------------------------------------------------

function collideBodies(world) {
  const bodies = world.bodies;
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      if (a.static && b.static) continue;
      if (a.sleeping && b.sleeping) continue;
      // A hard hit wakes a sleeping body; a gentle rest does not.
      if (a.sleeping && !b.sleeping && Math.hypot(b.vx, b.vy) > 50) wakeBody(a);
      if (b.sleeping && !a.sleeping && Math.hypot(a.vx, a.vy) > 50) wakeBody(b);
      if (a.kind === 'circle' && b.kind === 'circle') collideCircleCircle(world, a, b);
      else if (a.kind === 'circle' && b.kind === 'box') collideCircleBox(world, a, b);
      else if (a.kind === 'box' && b.kind === 'circle') collideCircleBox(world, b, a);
      else collideBoxBox(world, a, b);
    }
  }
}

function recordImpact(world, x, y, speed) {
  if (speed < 220) return;
  world.stats.collisions++;
  if (world.impacts.length < 24) {
    world.impacts.push({ x, y, strength: Math.min(1, speed / 900) });
  }
}

function resolveImpulse(world, a, b, nx, ny, px, py, penetration) {
  const ra = { x: px - a.x, y: py - a.y };
  const rb = { x: px - b.x, y: py - b.y };
  const va = { x: a.vx - a.av * ra.y, y: a.vy + a.av * ra.x };
  const vb = { x: b.vx - b.av * rb.y, y: b.vy + b.av * rb.x };
  const rvx = vb.x - va.x, rvy = vb.y - va.y;
  const velAlong = rvx * nx + rvy * ny;
  // Restitution only bites on a real impact. A resting contact gains
  // a few px/s of approach speed from gravity every substep; bouncing
  // that back at 10% each time pumps energy into a stack until it
  // walks itself apart. Below the threshold the contact just cancels
  // the approach, so towers settle instead of jittering to pieces.
  const impactSpeed = -velAlong;
  const e = impactSpeed > 60 ? Math.min(a.restitution, b.restitution) : 0;
  const raCrossN = ra.x * ny - ra.y * nx;
  const rbCrossN = rb.x * ny - rb.y * nx;
  const invMassSum = effectiveInvMass(a) + effectiveInvMass(b)
    + raCrossN * raCrossN * effectiveInvInertia(a)
    + rbCrossN * rbCrossN * effectiveInvInertia(b);
  if (invMassSum === 0) return;
  let j = -(1 + e) * velAlong / invMassSum;
  if (velAlong > 0) j = 0; // separating already; only fix overlap
  const jx = j * nx, jy = j * ny;
  applyImpulse(a, -jx, -jy, ra);
  applyImpulse(b, jx, jy, rb);
  // Friction.
  const tx = -ny, ty = nx;
  const vt = rvx * tx + rvy * ty;
  const mu = Math.sqrt(a.friction * b.friction);
  let jt = -vt / invMassSum;
  const maxFriction = Math.abs(j) * mu;
  jt = Math.max(-maxFriction, Math.min(maxFriction, jt));
  applyImpulse(a, -jt * tx, -jt * ty, ra);
  applyImpulse(b, jt * tx, jt * ty, rb);
  // Positional correction.
  const percent = 0.8, slop = 0.5;
  const correction = (Math.max(penetration - slop, 0) / (effectiveInvMass(a) + effectiveInvMass(b))) * percent;
  if (correction > 0) {
    a.x -= nx * correction * effectiveInvMass(a);
    a.y -= ny * correction * effectiveInvMass(a);
    b.x += nx * correction * effectiveInvMass(b);
    b.y += ny * correction * effectiveInvMass(b);
  }
  if (velAlong < 0) recordImpact(world, px, py, -velAlong);
}

function applyImpulse(body, ix, iy, r) {
  if (body.static || body.sleeping) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  body.av += (r.x * iy - r.y * ix) * body.invInertia;
}

function collideCircleCircle(world, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = a.r + b.r;
  if (dist >= minDist || dist === 0) return;
  const nx = dx / dist, ny = dy / dist;
  resolveImpulse(world, a, b, nx, ny, (a.x + b.x) / 2, (a.y + b.y) / 2, minDist - dist);
}

function collideCircleBox(world, circle, box) {
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const dx = circle.x - box.x, dy = circle.y - box.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const qx = Math.max(-box.w / 2, Math.min(box.w / 2, lx));
  const qy = Math.max(-box.h / 2, Math.min(box.h / 2, ly));
  let nx, ny, penetration, px, py;
  const inside = lx === qx && ly === qy;
  if (inside) {
    // Circle centre is inside the box: push out along the smallest axis.
    // (nx, ny) start in the box's local frame, so rotate them into the
    // world frame before resolving — an unrotated normal is only right
    // for an axis-aligned box and shoves circles sideways off ramps and
    // tipped dominoes.
    const ox = box.w / 2 - Math.abs(lx), oy = box.h / 2 - Math.abs(ly);
    let lnx, lny;
    if (ox < oy) {
      lnx = lx >= 0 ? 1 : -1; lny = 0; penetration = ox + circle.r;
    } else {
      lnx = 0; lny = ly >= 0 ? 1 : -1; penetration = oy + circle.r;
    }
    const cc = Math.cos(box.angle), ss = Math.sin(box.angle);
    nx = lnx * cc - lny * ss;
    ny = lnx * ss + lny * cc;
    px = circle.x; py = circle.y;
  } else {
    const ddx = lx - qx, ddy = ly - qy;
    const dist = Math.hypot(ddx, ddy);
    if (dist >= circle.r) return;
    const cc = Math.cos(box.angle), ss = Math.sin(box.angle);
    // (nx, ny) here points from the box toward the circle (the push-out
    // direction); resolveImpulse wants the normal from the circle to the
    // box, so it is flipped at the call below.
    nx = (ddx / dist) * cc - (ddy / dist) * ss;
    ny = (ddx / dist) * ss + (ddy / dist) * cc;
    penetration = circle.r - dist;
    px = box.x + qx * cc - qy * ss;
    py = box.y + qx * ss + qy * cc;
  }
  resolveImpulse(world, circle, box, -nx, -ny, px, py, penetration);
}

function boxCorners(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const hw = b.w / 2, hh = b.h / 2;
  return [
    { x: b.x + (-hw * c - -hh * s), y: b.y + (-hw * s + -hh * c) },
    { x: b.x + (hw * c - -hh * s), y: b.y + (hw * s + -hh * c) },
    { x: b.x + (hw * c - hh * s), y: b.y + (hw * s + hh * c) },
    { x: b.x + (-hw * c - hh * s), y: b.y + (-hw * s + hh * c) },
  ];
}

function projectOnto(corners, ax, ay) {
  let min = Infinity, max = -Infinity;
  for (const p of corners) {
    const v = p.x * ax + p.y * ay;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
}

function collideBoxBox(world, a, b) {
  const ca = boxCorners(a), cb = boxCorners(b);
  const axes = [];
  for (const ang of [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2]) {
    axes.push({ x: Math.cos(ang), y: Math.sin(ang) });
  }
  let minOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const pa = projectOnto(ca, axis.x, axis.y);
    const pb = projectOnto(cb, axis.x, axis.y);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = axis;
    }
  }
  // Normal must point from a to b.
  let nx = bestAxis.x, ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
  // A two-point contact manifold: the two deepest corners of either box
  // inside the other. One averaged point cannot resist rotation, so a
  // stack rocks itself apart; two points pin both corners and it settles.
  const points = [];
  const minB = projectOnto(cb, nx, ny).min;
  const maxA = projectOnto(ca, nx, ny).max;
  for (const p of ca) {
    if (pointInBox(p, b)) points.push({ x: p.x, y: p.y, depth: p.x * nx + p.y * ny - minB });
  }
  for (const p of cb) {
    if (pointInBox(p, a)) points.push({ x: p.x, y: p.y, depth: maxA - (p.x * nx + p.y * ny) });
  }
  points.sort((p, q) => q.depth - p.depth);
  // Alternate the manifold order every substep: resolving the same corner
  // first every time torques a resting stack one way, so the order flips
  // and the bias averages out instead of accumulating into a lean.
  if (world.stepCount % 2 === 1) points.reverse();
  // Only corners that truly penetrate count: pointInBox admits a 1 px
  // tolerance, so a corner resting exactly on a face would carry a
  // negative depth and swallow the positional correction.
  const manifold = points.filter((p) => p.depth > 0.01).slice(0, 2);
  if (manifold.length === 0) {
    manifold.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, depth: minOverlap });
  }
  // Resolve each contact in turn; the penetration is shared across the
  // manifold so the positional correction does not over-push.
  for (const pt of manifold) {
    resolveImpulse(world, a, b, nx, ny, pt.x, pt.y, pt.depth / manifold.length);
  }
}

function pointInBox(p, b) {
  const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
  const lx = (p.x - b.x) * c - (p.y - b.y) * s;
  const ly = (p.x - b.x) * s + (p.y - b.y) * c;
  return Math.abs(lx) <= b.w / 2 + 1 && Math.abs(ly) <= b.h / 2 + 1;
}

// ---- particles -------------------------------------------------------------

function collideParticles(world, h) {
  const ps = world.particles;
  if (ps.length === 0) return;
  // Spatial hash so a thousand grains stay cheap.
  const cell = 9;
  const grid = new Map();
  const key = (x, y) => `${x},${y}`;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    const k = key(Math.floor(p.x / cell), Math.floor(p.y / cell));
    let bucket = grid.get(k);
    if (!bucket) { bucket = []; grid.set(k, bucket); }
    bucket.push(i);
  }
  const relax = (i, j) => {
    const a = ps[i], b = ps[j];
    const dx = b.x - a.x, dy = b.y - a.y;
    const minD = a.r + b.r - 0.5;
    const d2 = dx * dx + dy * dy;
    if (d2 >= minD * minD || d2 === 0) return;
    const d = Math.sqrt(d2);
    const nx = dx / d, ny = dy / d;
    const push = (minD - d) / 2;
    a.x -= nx * push; a.y -= ny * push;
    b.x += nx * push; b.y += ny * push;
    const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
    const along = rvx * nx + rvy * ny;
    if (along < 0) {
      const imp = -along * 0.4;
      a.vx -= nx * imp; a.vy -= ny * imp;
      b.vx += nx * imp; b.vy += ny * imp;
    }
  };
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const bucket = grid.get(key(cx + ox, cy + oy));
        if (!bucket) continue;
        for (const j of bucket) {
          if (j > i) relax(i, j);
        }
      }
    }
  }
  // Particles against bodies (circle or box) and the floor.
  for (const p of ps) {
    for (const b of world.bodies) {
      if (b.kind === 'circle') {
        const dx = p.x - b.x, dy = p.y - b.y;
        const minD = p.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 < minD * minD && d2 > 0) {
          const d = Math.sqrt(d2);
          const nx = dx / d, ny = dy / d;
          p.x = b.x + nx * minD;
          p.y = b.y + ny * minD;
          const along = (p.vx - b.vx) * nx + (p.vy - b.vy) * ny;
          if (along < 0) {
            p.vx -= nx * along * 1.2;
            p.vy -= ny * along * 1.2;
          }
        }
      } else {
        const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
        const dx = p.x - b.x, dy = p.y - b.y;
        const lx = dx * c - dy * s, ly = dx * s + dy * c;
        const qx = Math.max(-b.w / 2, Math.min(b.w / 2, lx));
        const qy = Math.max(-b.h / 2, Math.min(b.h / 2, ly));
        const ddx = lx - qx, ddy = ly - qy;
        const d2 = ddx * ddx + ddy * ddy;
        if (d2 < p.r * p.r) {
          const cc = Math.cos(b.angle), ss = Math.sin(b.angle);
          let nx, ny;
          if (d2 === 0) {
            const ox = b.w / 2 - Math.abs(lx), oy = b.h / 2 - Math.abs(ly);
            if (ox < oy) { nx = lx >= 0 ? cc : -cc; ny = lx >= 0 ? ss : -ss; }
            else { nx = ly >= 0 ? -ss : ss; ny = ly >= 0 ? cc : -cc; }
          } else {
            const d = Math.sqrt(d2);
            nx = (ddx / d) * cc - (ddy / d) * ss;
            ny = (ddx / d) * ss + (ddy / d) * cc;
          }
          p.x += nx * (p.r - Math.sqrt(d2) + 0.5);
          p.y += ny * (p.r - Math.sqrt(d2) + 0.5);
          const along = p.vx * nx + p.vy * ny;
          if (along < 0) {
            p.vx -= nx * along * 1.1;
            p.vy -= ny * along * 1.1;
            p.vx *= 0.98; p.vy *= 0.98;
          }
        }
      }
    }
  }
  void h;
}
