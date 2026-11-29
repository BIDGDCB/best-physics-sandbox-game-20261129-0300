// materials.js — every buildable material: how heavy it is, how bouncy, how
// grippy, and what colour it wears. Tools read this table; the renderer too.

export const MATERIALS = {
  ball: {
    label: 'Ball',
    kind: 'circle',
    color: '#ff5d5d',
    dark: '#c93333',
    density: 1.0,
    restitution: 0.55,
    friction: 0.35,
    defaultRadius: 22,
  },
  box: {
    label: 'Crate',
    kind: 'box',
    color: '#f2a541',
    dark: '#b97a1e',
    density: 1.0,
    restitution: 0.1,
    friction: 0.55,
    defaultSize: 46,
  },
  plank: {
    label: 'Plank',
    kind: 'box',
    color: '#c98f4e',
    dark: '#8a5f2c',
    density: 0.7,
    restitution: 0.15,
    friction: 0.5,
    defaultSize: 110,
  },
  steel: {
    label: 'Steel',
    kind: 'box',
    color: '#8fa3b8',
    dark: '#5d7186',
    density: 2.6,
    restitution: 0.05,
    friction: 0.4,
    defaultSize: 40,
  },
  bouncy: {
    label: 'Bouncy',
    kind: 'circle',
    color: '#39d98a',
    dark: '#1d9e5c',
    density: 0.8,
    restitution: 0.92,
    friction: 0.2,
    defaultRadius: 20,
  },
  sand: {
    label: 'Sand',
    kind: 'particle',
    color: '#e8c87a',
    dark: '#b8934a',
    density: 1.0,
    restitution: 0.0,
    friction: 0.9,
    radius: 3.5,
  },
  water: {
    label: 'Water',
    kind: 'particle',
    color: '#3fa9f5',
    dark: '#1f6fb8',
    density: 0.8,
    restitution: 0.0,
    friction: 0.05,
    radius: 4,
  },
  wall: {
    label: 'Wall',
    kind: 'static',
    color: '#6b7280',
    dark: '#4b5563',
    density: 0,
    restitution: 0.2,
    friction: 0.6,
  },
};

export function materialColor(name) {
  const m = MATERIALS[name];
  return m ? m.color : '#cccccc';
}
