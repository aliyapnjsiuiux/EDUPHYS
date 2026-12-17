import test from 'node:test';
import assert from 'node:assert/strict';
import { createOpaqueToken, hashToken, isValidEmail, isValidPassword } from '../src/security/tokens.js';

test('one-time tokens are unguessable format and hash deterministically', () => {
  const first = createOpaqueToken();
  const second = createOpaqueToken();

  assert.notEqual(first, second);
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(hashToken(first), hashToken(first));
  assert.notEqual(hashToken(first), first);
});

test('email and password validation enforce backend bounds', () => {
  assert.equal(isValidEmail('siswa@example.id'), true);
  assert.equal(isValidEmail('invalid-address'), false);
  assert.equal(isValidEmail(`a${'x'.repeat(190)}@example.id`), false);
  assert.equal(isValidPassword('minimal8'), true);
  assert.equal(isValidPassword('aliya 123'), true);
  assert.equal(isValidPassword('short'), false);
  assert.equal(isValidPassword('x'.repeat(73)), false);
  assert.equal(isValidPassword('é'.repeat(36)), true);
  assert.equal(isValidPassword('é'.repeat(37)), false);
});
