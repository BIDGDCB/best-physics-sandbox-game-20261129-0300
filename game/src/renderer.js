// renderer.js — draws the world on a 2D canvas: sky, ground, springs, bodies
// with shading and outlines, sand/water particles, impact flashes, challenge
// markers (target line, basket) and the drag preview.

import { GROUND_Y, WORLD_HEIGHT, WORLD_WIDTH } from './physics.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  return { canvas, ctx };
}

export function drawWorld(renderer, world, view) {
  const { ctx } = renderer;
  const W = WORLD_WIDTH, H = WORLD_HEIGHT;
  ctx.clearRect(0, 0, W, H);

  drawSky(ctx, W, H);
  drawGrid(ctx, W, H);
  drawGround(ctx, W, H);
  drawChallengeMarkers(ctx, view);
  drawSprings(ctx, world);
  drawBodies(ctx, world);
  drawParticles(ctx, world);
  drawImpacts(ctx, world);
  drawPreview(ctx, view);
  drawBanner(ctx, view);
}

function drawSky(ctx, W, H) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#1b2a4a');
  sky.addColorStop(0.55, '#274b6d');
  sky.addColorStop(1, '#2f5d54');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // Soft sun and a few stars for depth.
  ctx.fillStyle = 'rgba(255, 236, 170, 0.9)';
  ctx.beginPath();
  ctx.arc(1120, 90, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 236, 170, 0.25)';
  ctx.beginPath();
  ctx.arc(1120, 90, 52, 0, Math.PI * 2);
  ctx.fill();
}

function drawGrid(ctx, W, H) {
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 64) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 0; y <= H; y += 64) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
}

function drawGround(ctx, W, H) {
  ctx.fillStyle = '#3d4a2f';
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = '#55703f';
  ctx.fillRect(0, GROUND_Y, W, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let x = 24; x < W; x += 72) {
    ctx.fillRect(x, GROUND_Y + 14, 26, 4);
  }
}

function drawChallengeMarkers(ctx, view) {
  const challenge = view.challenge;
  if (!challenge) return;
  ctx.save();
  if (challenge.id === 'tower') {
    ctx.strokeStyle = 'rgba(255, 214, 90, 0.9)';
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(60, 220); ctx.lineTo(WORLD_WIDTH - 60, 220);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd65a';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('TOWER LINE — stack something above this line', 70, 206);
  } else if (challenge.id === 'basket') {
    ctx.strokeStyle = '#ffd65a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(1060, 560); ctx.lineTo(1060, 700);
    ctx.lineTo(1220, 700); ctx.lineTo(1220, 560);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 214, 90, 0.12)';
    ctx.fillRect(1060, 560, 160, 140);
    ctx.fillStyle = '#ffd65a';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('BASKET — land a ball inside', 1052, 544);
  } else if (challenge.id === 'domino') {
    ctx.fillStyle = '#ffd65a';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('DOMINO DAY — knock every target plank flat', 70, 40);
  }
  ctx.restore();
}

function drawSprings(ctx, world) {
  for (const s of world.springs) {
    const pa = springEnd(s.a, s.ax, s.ay);
    const pb = springEnd(s.b, s.bx, s.by);
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const coils = 7;
    const dx = pb.x - pa.x, dy = pb.y - pa.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len, ny = dy / len;
    const px = -ny, py = nx;
    ctx.moveTo(pa.x, pa.y);
    for (let i = 1; i < coils; i++) {
      const t = i / coils;
      const off = (i % 2 === 0 ? 1 : -1) * 7;
      ctx.lineTo(pa.x + dx * t + px * off, pa.y + dy * t + py * off);
    }
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
    ctx.fillStyle = '#ffd65a';
    for (const p of [pa, pb]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function springEnd(body, lx, ly) {
  if (!body) return { x: lx, y: ly };
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

function drawBodies(ctx, world) {
  for (const b of world.bodies) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    if (b.kind === 'circle') {
      const grad = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.35, b.r * 0.1, 0, 0, b.r);
      grad.addColorStop(0, lighten(b.color));
      grad.addColorStop(1, b.dark);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Spin marker so rolling reads.
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(b.r * 0.8, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.45, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const grad = ctx.createLinearGradient(0, -b.h / 2, 0, b.h / 2);
      grad.addColorStop(0, lighten(b.color));
      grad.addColorStop(1, b.dark);
      ctx.fillStyle = grad;
      roundRect(ctx, -b.w / 2, -b.h / 2, b.w, b.h, Math.min(6, b.h / 3));
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (b.material === 'box') {
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-b.w / 2 + 4, 0);
        ctx.lineTo(b.w / 2 - 4, 0);
        ctx.stroke();
      }
      if (b.material === 'plank') {
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.arc(i * b.w / 4, 0, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    if (p.material === 'water') {
      ctx.fillStyle = 'rgba(63, 169, 245, 0.85)';
    } else {
      ctx.fillStyle = p.color;
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawImpacts(ctx, world) {
  for (const imp of world.impacts) {
    if (imp.ring) {
      ctx.strokeStyle = `rgba(255, 214, 90, ${imp.strength})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(imp.x, imp.y, (1 - imp.strength) * 90 + 12, 0, Math.PI * 2);
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = `rgba(255, 255, 255, ${imp.strength * 0.7})`;
    ctx.beginPath();
    ctx.arc(imp.x, imp.y, 3 + imp.strength * 9, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPreview(ctx, view) {
  if (!view.preview) return;
  const pv = view.preview;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = pv.color ?? '#ffffff';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  if (pv.kind === 'circle') {
    ctx.beginPath();
    ctx.arc(pv.x, pv.y, pv.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (pv.kind === 'box') {
    ctx.save();
    ctx.translate(pv.x, pv.y);
    ctx.rotate(pv.angle ?? 0);
    ctx.fillRect(-pv.w / 2, -pv.h / 2, pv.w, pv.h);
    ctx.strokeRect(-pv.w / 2, -pv.h / 2, pv.w, pv.h);
    ctx.restore();
  } else if (pv.kind === 'line') {
    ctx.beginPath();
    ctx.moveTo(pv.x0, pv.y0);
    ctx.lineTo(pv.x1, pv.y1);
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  ctx.restore();
}

function drawBanner(ctx, view) {
  if (!view.banner) return;
  const text = view.banner;
  ctx.save();
  ctx.font = 'bold 30px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 48;
  const x = (WORLD_WIDTH - w) / 2, y = 92;
  ctx.fillStyle = 'rgba(10, 20, 30, 0.78)';
  roundRect(ctx, x, y, w, 56, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd65a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffd65a';
  ctx.textAlign = 'center';
  ctx.fillText(text, WORLD_WIDTH / 2, y + 38);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function lighten(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 60);
  const g = Math.min(255, ((n >> 8) & 255) + 60);
  const b = Math.min(255, (n & 255) + 60);
  return `rgb(${r},${g},${b})`;
}
