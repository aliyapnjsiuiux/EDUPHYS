import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateGlb } from '../src/physics/glb.js';
import { calculateGlbb } from '../src/physics/glbb.js';
import { calculateParabola } from '../src/physics/parabola.js';
import { getAdjacentLearningTopic, physicsExamples, learningTopics } from '../../shared/learningContent.js';

function calculate(example) {
  if (example.model === 'glb') return calculateGlb(example.params);
  if (example.model === 'glbb') return calculateGlbb(example.params);
  return calculateParabola(example.params);
}

function closeTo(actual, expected) {
  assert.ok(Math.abs(actual - expected) <= 0.01, `expected ${actual} to be within 0.01 of ${expected}`);
}

test('all three learning topics have curriculum and simulation parameters', () => {
  assert.deepEqual(Object.keys(learningTopics), ['glb', 'glbb', 'parabola']);
  for (const topic of Object.values(learningTopics)) {
    assert.ok(topic.objectives.length >= 3);
    assert.ok(topic.sections.length >= 5);
    assert.ok(topic.simulation);
  }
});

test('learning navigation follows configured order and stops at both ends', () => {
  assert.equal(getAdjacentLearningTopic('glb', 1), 'glbb');
  assert.equal(getAdjacentLearningTopic('glbb', 1), 'parabola');
  assert.equal(getAdjacentLearningTopic('parabola', -1), 'glbb');
  assert.equal(getAdjacentLearningTopic('glb', -1), null);
  assert.equal(getAdjacentLearningTopic('parabola', 1), null);
  assert.equal(getAdjacentLearningTopic('unknown', 1), null);
});

test('the six daily-life examples use the Stage 3 calculation modules', () => {
  assert.equal(physicsExamples.length, 6);
  assert.deepEqual(
    Object.fromEntries(['glb', 'glbb', 'parabola'].map((topic) => [
      topic,
      physicsExamples.filter((example) => example.topic === topic).length,
    ])),
    { glb: 2, glbb: 2, parabola: 2 },
  );

  const results = Object.fromEntries(physicsExamples.map((example) => [example.id, calculate(example)]));
  closeTo(results['glb-escalator'].distance, 12);
  closeTo(results['glb-train'].distance, 3000);
  closeTo(results['glbb-motor'].finalVelocity, 10);
  closeTo(results['glbb-motor'].displacement, 20);
  closeTo(results['glbb-mango'].finalVelocity, 9.8);
  closeTo(results['glbb-mango'].displacement, 4.9);
  closeTo(results['parabola-football'].flightTime, 2.04);
  closeTo(results['parabola-football'].maxHeight, 5.1);
  closeTo(results['parabola-football'].range, 35.35);
  closeTo(results['parabola-table'].flightTime, 0.4);
  closeTo(results['parabola-table'].range, 0.61);
});
