import { PhysicsInputError, sampleTimes, validateRange } from './shared.js';

export function calculateParabola({ v0, theta, h0, g }) {
  validateRange(v0, 0, 100, 'Kecepatan awal v₀ (m/s)', { minExclusive: true });
  validateRange(theta, 0, 90, 'Sudut θ (°)');
  validateRange(h0, 0, 1000, 'Ketinggian awal h₀ (m)');
  validateRange(g, 1, 30, 'Gravitasi g (m/s²)');
  if (theta === 0 && h0 === 0) {
    throw new PhysicsInputError('Sudut θ dan ketinggian h₀', 'Sudut 0° memerlukan ketinggian awal lebih dari 0 m agar benda mencapai tanah.');
  }

  const radians = theta * Math.PI / 180;
  const vx = v0 * Math.cos(radians);
  const v0y = v0 * Math.sin(radians);
  const peakTime = v0y / g;
  const maxHeight = h0 + v0y ** 2 / (2 * g);
  const flightTime = (v0y + Math.sqrt(v0y ** 2 + 2 * g * h0)) / g;
  const range = vx * flightTime;
  const impactVy = v0y - g * flightTime;
  const impactSpeed = Math.hypot(vx, impactVy);

  return {
    v0,
    theta,
    h0,
    g,
    vx,
    v0y,
    peakTime,
    maxHeight,
    flightTime,
    range,
    impactVx: vx,
    impactVy,
    impactSpeed,
  };
}

export function positionAtParabola(result, time) {
  const t = Math.max(0, Math.min(time, result.flightTime));
  return {
    time: t,
    x: result.vx * t,
    y: result.h0 + result.v0y * t - 0.5 * result.g * t ** 2,
    vx: result.vx,
    vy: result.v0y - result.g * t,
  };
}

export function sampleParabola(result, count = 21) {
  return sampleTimes(result.flightTime, count, [result.peakTime])
    .map((time) => positionAtParabola(result, time));
}
