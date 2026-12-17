import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateGlb, sampleGlb, solveGlb } from '../src/physics/glb.js';
import { calculateGlbb, sampleGlbb, timeToZeroVelocity, velocityFromDisplacement } from '../src/physics/glbb.js';
import { calculateParabola, positionAtParabola, sampleParabola } from '../src/physics/parabola.js';
import { parseLocalizedNumber, PhysicsInputError } from '../src/physics/shared.js';

function closeTo(actual, expected, tolerance = 0.01) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be within ${tolerance} of ${expected}`);
}

test('GLB reference: escalator', () => {
  closeTo(calculateGlb({ x0: 0, v: 0.5, t: 24 }).displacement, 12);
});

test('GLB reference: train', () => {
  closeTo(calculateGlb({ x0: 0, v: 25, t: 120 }).displacement, 3000);
});

test('GLB keeps negative displacement signed and distance nonnegative', () => {
  const result = calculateGlb({ x0: 10, v: -5, t: 3 });
  closeTo(result.displacement, -15);
  closeTo(result.finalPosition, -5);
  closeTo(result.distance, 15);
});

test('GLB calculator solves each missing variable and rejects division by zero', () => {
  closeTo(solveGlb({ s: null, v: 0.5, t: 24 }).value, 12);
  closeTo(solveGlb({ s: 12, v: null, t: 24 }).value, 0.5);
  closeTo(solveGlb({ s: 12, v: 0.5, t: null }).value, 24);
  assert.throws(() => solveGlb({ s: 12, v: 0, t: null }), PhysicsInputError);
});

test('localized decimal input accepts comma and dot', () => {
  assert.equal(parseLocalizedNumber('0,5', 'Kecepatan'), 0.5);
  assert.equal(parseLocalizedNumber('0.5', 'Kecepatan'), 0.5);
  assert.throws(() => parseLocalizedNumber('1,2.3', 'Kecepatan'), PhysicsInputError);
});

test('graph samples match GLB, GLBB reversal and braking calculations', () => {
  const glb = sampleGlb(calculateGlb({ x0: 3, v: 4, t: 2 }), 3);
  assert.deepEqual(glb, [
    { time: 0, position: 3, velocity: 4 },
    { time: 1, position: 7, velocity: 4 },
    { time: 2, position: 11, velocity: 4 },
  ]);

  const reversal = calculateGlbb({ x0: 0, v0: 20, a: -5, t: 6 });
  const reversalSamples = sampleGlbb(reversal, 4);
  const turningPoint = reversalSamples.find((sample) => sample.time === 4);
  assert.ok(turningPoint);
  closeTo(turningPoint.position, 40);
  closeTo(turningPoint.velocity, 0);
  closeTo(reversalSamples.at(-1).position, reversal.finalPosition);

  const braking = calculateGlbb({ x0: 0, v0: 20, a: -4, t: 8, braking: true });
  const brakingSamples = sampleGlbb(braking, 5);
  closeTo(brakingSamples.at(-1).position, braking.finalPosition);
  closeTo(brakingSamples.at(-1).velocity, 0);
});

test('GLB rejects zero time and values outside the specified bounds', () => {
  assert.throws(() => calculateGlb({ x0: 0, v: 1, t: 0 }), PhysicsInputError);
  assert.throws(() => calculateGlb({ x0: 1001, v: 1, t: 1 }), PhysicsInputError);
  assert.throws(() => calculateGlb({ x0: 0, v: 101, t: 1 }), PhysicsInputError);
  assert.throws(() => calculateGlb({ x0: 0, v: 1, t: 3601 }), PhysicsInputError);
});

test('GLBB reference: accelerated motor', () => {
  const result = calculateGlbb({ x0: 0, v0: 0, a: 2.5, t: 4 });
  closeTo(result.finalVelocity, 10);
  closeTo(result.displacement, 20);
});

test('GLBB reference: free fall', () => {
  const result = calculateGlbb({ x0: 0, v0: 0, a: 9.8, t: 1 });
  closeTo(result.finalVelocity, 9.8);
  closeTo(result.displacement, 4.9);
});

test('GLBB braking stops at zero and prevents reverse movement', () => {
  const exactStop = calculateGlbb({ x0: 0, v0: 20, a: -4, t: 5, braking: true });
  closeTo(exactStop.finalVelocity, 0);
  closeTo(exactStop.displacement, 50);
  closeTo(exactStop.brakingDistance, 50);

  const longerRequest = calculateGlbb({ x0: 0, v0: 20, a: -4, t: 9, braking: true });
  closeTo(longerRequest.actualTime, 9);
  closeTo(longerRequest.motionTime, 5);
  closeTo(longerRequest.finalPosition, 50);
  closeTo(longerRequest.finalVelocity, 0);
  assert.throws(() => calculateGlbb({ x0: 0, v0: 20, a: 4, t: 5, braking: true }), PhysicsInputError);
});

test('GLBB direction reversal separates distance from displacement', () => {
  const result = calculateGlbb({ x0: 0, v0: 20, a: -5, t: 6 });
  closeTo(result.finalVelocity, -10);
  closeTo(result.displacement, 30);
  closeTo(result.distance, 50);
  closeTo(result.zeroVelocityTime, 4);
  closeTo(result.zeroVelocityPosition, 40);
});

test('GLBB supports zero acceleration and reports zero-velocity time safely', () => {
  const result = calculateGlbb({ x0: 3, v0: -2, a: 0, t: 5 });
  closeTo(result.displacement, -10);
  closeTo(result.distance, 10);
  assert.equal(result.zeroVelocityTime, null);
  assert.equal(timeToZeroVelocity({ v0: 2, a: 0 }), null);
  assert.throws(() => timeToZeroVelocity({ v0: 1, a: 51 }), PhysicsInputError);
});

test('GLBB velocity-from-displacement handles zero acceleration and rejects impossible roots', () => {
  closeTo(velocityFromDisplacement({ v0: -4, a: 0, s: 10 }), 4);
  closeTo(velocityFromDisplacement({ v0: -4, a: 0, s: 10, direction: -1 }), -4);
  assert.throws(() => velocityFromDisplacement({ v0: 0, a: -5, s: 1 }), PhysicsInputError);
  assert.throws(() => velocityFromDisplacement({ v0: 2, a: 1, s: 1, direction: 0 }), PhysicsInputError);
});

test('parabola reference: football kick', () => {
  const result = calculateParabola({ v0: 20, theta: 30, h0: 0, g: 9.8 });
  closeTo(result.flightTime, 2.04);
  closeTo(result.maxHeight, 5.10);
  closeTo(result.range, 35.35);
});

test('parabola reference: horizontal launch from a table', () => {
  const result = calculateParabola({ v0: 1.5, theta: 0, h0: 0.8, g: 9.8 });
  closeTo(result.flightTime, 0.40);
  closeTo(result.range, 0.61);
  closeTo(result.peakTime, 0);
});

test('parabola trajectory samples include the apex and ground impact', () => {
  const result = calculateParabola({ v0: 20, theta: 30, h0: 0, g: 9.8 });
  const apex = positionAtParabola(result, result.peakTime);
  closeTo(apex.y, result.maxHeight);
  const samples = sampleParabola(result, 5);
  assert.ok(samples.some((point) => Math.abs(point.time - result.peakTime) < 1e-8));
  closeTo(samples.at(-1).x, result.range);
  closeTo(samples.at(-1).y, 0);
});

test('parabola computes impact speed and accepts boundary angle/height combinations', () => {
  const vertical = calculateParabola({ v0: 100, theta: 90, h0: 1000, g: 30 });
  closeTo(vertical.range, 0);
  assert.ok(vertical.impactSpeed > 0);
  assert.throws(() => calculateParabola({ v0: 20, theta: 0, h0: 0, g: 9.8 }), PhysicsInputError);
  assert.throws(() => calculateParabola({ v0: 0, theta: 45, h0: 1, g: 9.8 }), PhysicsInputError);
  assert.throws(() => calculateParabola({ v0: 20, theta: 91, h0: 1, g: 9.8 }), PhysicsInputError);
  assert.throws(() => calculateParabola({ v0: 20, theta: 45, h0: 1, g: 0 }), PhysicsInputError);
});
