import { PhysicsInputError, sampleTimes, validateRange } from './shared.js';

export function calculateGlbb({ x0, v0, a, t, braking = false }) {
  validateRange(x0, -1000, 1000, 'Posisi awal x₀ (m)');
  validateRange(v0, -100, 100, 'Kecepatan awal v₀ (m/s)');
  validateRange(a, -50, 50, 'Percepatan a (m/s²)');
  validateRange(t, 0, 3600, 'Waktu t (s)', { minExclusive: true });

  let stoppingTime = null;
  if (braking) {
    if (v0 === 0 || a === 0 || v0 * a >= 0) {
      throw new PhysicsInputError('Mode pengereman', 'Untuk pengereman, v₀ harus tidak nol dan percepatan harus berlawanan arah dengan kecepatan.');
    }
    stoppingTime = -v0 / a;
  }

  const motionTime = braking ? Math.min(t, stoppingTime) : t;
  const displacement = v0 * motionTime + 0.5 * a * motionTime ** 2;
  const finalVelocity = braking && t >= stoppingTime ? 0 : v0 + a * motionTime;
  const finalPosition = x0 + displacement;
  const zeroVelocityTime = a === 0 ? null : -v0 / a;
  const turnedAround = !braking && zeroVelocityTime !== null
    && zeroVelocityTime > 0 && zeroVelocityTime < t;
  let distance;

  if (turnedAround) {
    const positionAtTurn = x0 + v0 * zeroVelocityTime + 0.5 * a * zeroVelocityTime ** 2;
    distance = Math.abs(positionAtTurn - x0) + Math.abs(finalPosition - positionAtTurn);
  } else {
    distance = Math.abs(displacement);
  }

  const stopped = braking && t >= stoppingTime;
  return {
    x0,
    v0,
    a,
    requestedTime: t,
    actualTime: t,
    motionTime,
    displacement,
    finalPosition,
    finalVelocity,
    distance,
    zeroVelocityTime: zeroVelocityTime !== null && zeroVelocityTime > 0 && zeroVelocityTime <= t
      ? zeroVelocityTime
      : null,
    zeroVelocityPosition: zeroVelocityTime !== null && zeroVelocityTime > 0 && zeroVelocityTime <= t
      ? x0 + v0 * zeroVelocityTime + 0.5 * a * zeroVelocityTime ** 2
      : null,
    turnedAround,
    braking,
    stoppingTime,
    stopped,
    brakingDistance: stopped ? Math.abs(displacement) : null,
  };
}

export function positionAtGlbb(result, time) {
  const t = Math.max(0, Math.min(time, result.actualTime));
  const motionTime = Math.min(t, result.motionTime);
  return result.x0 + result.v0 * motionTime + 0.5 * result.a * motionTime ** 2;
}

export function velocityAtGlbb(result, time) {
  if (result.braking && time >= result.stoppingTime) return 0;
  const t = Math.max(0, Math.min(time, result.motionTime));
  return result.v0 + result.a * t;
}

export function sampleGlbb(result, count = 21) {
  const extraTimes = result.zeroVelocityTime === null ? [] : [result.zeroVelocityTime];
  return sampleTimes(result.actualTime, count, extraTimes).map((time) => ({
    time,
    position: positionAtGlbb(result, time),
    velocity: velocityAtGlbb(result, time),
  }));
}

export function velocityFromDisplacement({ v0, a, s, direction = 1 }) {
  validateRange(v0, -100, 100, 'Kecepatan awal v₀ (m/s)');
  validateRange(a, -50, 50, 'Percepatan a (m/s²)');
  if (!Number.isFinite(s)) {
    throw new PhysicsInputError('Perpindahan s (m)', 'Perpindahan harus berupa angka yang valid.');
  }
  const radicand = v0 ** 2 + 2 * a * s;
  if (radicand < 0) {
    throw new PhysicsInputError('Perpindahan s (m)', 'Nilai masukan menghasilkan akar negatif; periksa arah dan perpindahan.');
  }
  if (direction !== 1 && direction !== -1) {
    throw new PhysicsInputError('Arah kecepatan', 'Pilih cabang kecepatan positif atau negatif.');
  }
  return direction * Math.sqrt(radicand);
}

export function timeToZeroVelocity({ v0, a }) {
  validateRange(v0, -100, 100, 'Kecepatan awal v₀ (m/s)');
  validateRange(a, -50, 50, 'Percepatan a (m/s²)');
  if (a === 0) return null;
  const time = -v0 / a;
  return time >= 0 ? time : null;
}
