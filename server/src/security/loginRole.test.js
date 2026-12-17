import test from 'node:test';
import assert from 'node:assert/strict';
import { loginRoleMatches, resolveLoginRole } from './loginRole.js';

test('maps the three login selections to existing database roles', () => {
  assert.equal(resolveLoginRole('student'), 'siswa');
  assert.equal(resolveLoginRole('teacher'), 'guru');
  assert.equal(resolveLoginRole('admin'), 'admin');
});

test('rejects unknown selections and never treats the selected role as account authority', () => {
  assert.equal(resolveLoginRole('owner'), null);
  assert.equal(resolveLoginRole(undefined), null);
  assert.equal(loginRoleMatches('guru', 'teacher'), true);
  assert.equal(loginRoleMatches('guru', 'admin'), false);
  assert.equal(loginRoleMatches('admin', 'student'), false);
});
