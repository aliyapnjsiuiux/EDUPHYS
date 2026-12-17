import { calculateGlb } from './glb.js';
import { calculateGlbb } from './glbb.js';
import { calculateParabola } from './parabola.js';

const numberFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });

export function calculatePhysicsExample(example) {
  if (example.model === 'glb') return calculateGlb(example.params);
  if (example.model === 'glbb') return calculateGlbb(example.params);
  return calculateParabola(example.params);
}

export function formatPhysicsNumber(value) {
  return numberFormat.format(value);
}

export function getPhysicsExampleSteps(example, result) {
  if (example.model === 'glb') {
    return [
      `Diketahui: v = ${formatPhysicsNumber(result.v)} m/s dan t = ${formatPhysicsNumber(result.t)} s.`,
      'Rumus: s = v × t.',
      `Substitusi: s = ${formatPhysicsNumber(result.v)} × ${formatPhysicsNumber(result.t)} = ${formatPhysicsNumber(result.displacement)} m.`,
      `Jadi, jarak yang ditempuh adalah ${formatPhysicsNumber(result.distance)} m.`,
    ];
  }
  if (example.model === 'glbb') {
    return [
      `Diketahui: v₀ = ${formatPhysicsNumber(result.v0)} m/s, a = ${formatPhysicsNumber(result.a)} m/s², dan t = ${formatPhysicsNumber(result.requestedTime)} s.`,
      `Kecepatan akhir: v = v₀ + at = ${formatPhysicsNumber(result.finalVelocity)} m/s.`,
      `Perpindahan: s = v₀t + ½at² = ${formatPhysicsNumber(result.displacement)} m.`,
      `Jarak tempuh: ${formatPhysicsNumber(result.distance)} m.`,
    ];
  }
  return [
    `Komponen kecepatan: vₓ = ${formatPhysicsNumber(result.vx)} m/s dan v₀ᵧ = ${formatPhysicsNumber(result.v0y)} m/s.`,
    `Waktu di udara: T = ${formatPhysicsNumber(result.flightTime)} s.`,
    `Tinggi maksimum: hₘₐₖₛ = ${formatPhysicsNumber(result.maxHeight)} m.`,
    `Jangkauan: R = ${formatPhysicsNumber(result.range)} m.`,
    `Laju saat menyentuh tanah: ${formatPhysicsNumber(result.impactSpeed)} m/s.`,
  ];
}
