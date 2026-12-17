import { validateRange, PhysicsInputError, sampleTimes } from './shared.js';

export function calculateGlb({ x0, v, t }) {
  validateRange(x0, -1000, 1000, 'Posisi awal x₀ (m)');
  validateRange(v, -100, 100, 'Kecepatan v (m/s)');
  validateRange(t, 0, 3600, 'Waktu t (s)', { minExclusive: true });

  const displacement = v * t;
  return {
    x0,
    v,
    t,
    displacement,
    finalPosition: x0 + displacement,
    distance: Math.abs(v) * t,
    finalVelocity: v,
  };
}

export function solveGlb({ s, v, t }) {
  const values = { s, v, t };
  const unknowns = ['s', 'v', 't'].filter((key) => values[key] === null || values[key] === undefined || values[key] === '');
  if (unknowns.length !== 1) {
    throw new PhysicsInputError('Kalkulator GLB', 'Isi tepat dua besaran; kosongkan besaran yang ingin dicari.');
  }

  const target = unknowns[0];
  const known = Object.fromEntries(Object.entries(values)
    .filter(([key]) => key !== target)
    .map(([key, value]) => [key, Number(value)]));
  if (Object.values(known).some((value) => !Number.isFinite(value))) {
    throw new PhysicsInputError('Kalkulator GLB', 'Dua besaran yang diketahui harus berupa angka.');
  }

  if (target === 's') {
    validateRange(known.t, 0, 3600, 'Waktu t (s)', { minExclusive: true });
    validateRange(known.v, -100, 100, 'Kecepatan v (m/s)');
    return { target, value: known.v * known.t, formula: 's = v × t' };
  }
  if (target === 'v') {
    validateRange(known.t, 0, 3600, 'Waktu t (s)', { minExclusive: true });
    validateRange(known.s, -360000, 360000, 'Perpindahan s (m)');
    const value = known.s / known.t;
    validateRange(value, -100, 100, 'Kecepatan v (m/s)');
    return { target, value, formula: 'v = s ÷ t' };
  }

  validateRange(known.v, -100, 100, 'Kecepatan v (m/s)');
  validateRange(known.s, -360000, 360000, 'Perpindahan s (m)');
  if (known.v === 0) {
    throw new PhysicsInputError('Kecepatan v (m/s)', 'Kecepatan tidak boleh nol saat mencari waktu dari s = v × t.');
  }
  const value = known.s / known.v;
  validateRange(value, 0, 3600, 'Waktu t (s)', { minExclusive: true });
  return { target, value, formula: 't = s ÷ v' };
}

export function sampleGlb(result, count = 21) {
  return sampleTimes(result.t, count).map((time) => ({
    time,
    position: result.x0 + result.v * time,
    velocity: result.v,
  }));
}
