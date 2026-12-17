import test from 'node:test';
import assert from 'node:assert/strict';
import { getAllowedClientOrigins } from './clientOrigins.js';

test('local Vite origins allow localhost and IPv4 loopback only', () => {
  assert.deepEqual(
    getAllowedClientOrigins('http://localhost:5173'),
    ['http://localhost:5173', 'http://127.0.0.1:5173'],
  );
  assert.deepEqual(
    getAllowedClientOrigins('http://127.0.0.1:5173'),
    ['http://127.0.0.1:5173', 'http://localhost:5173'],
  );
});

test('non-local configured client origin is not broadened', () => {
  assert.deepEqual(
    getAllowedClientOrigins('https://eduphys.example'),
    ['https://eduphys.example'],
  );
});
