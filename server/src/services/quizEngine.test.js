import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '3306';
process.env.DB_USER = 'test';
process.env.DB_PASSWORD = '';
process.env.DB_NAME = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-only-for-unit-tests-32-chars';
process.env.EMAIL_MODE = 'disabled';

const {
  gradeQuestion,
  gradeQuiz,
  parseNumericAnswer,
  toStudentQuestion,
} = await import('./quizEngine.js');

test('parses decimal input with comma or point and rejects invalid arithmetic', () => {
  assert.equal(parseNumericAnswer('9,8'), 9.8);
  assert.equal(parseNumericAnswer('9.8'), 9.8);
  assert.equal(parseNumericAnswer(''), null);
  assert.equal(parseNumericAnswer('1/0'), null);
  assert.equal(parseNumericAnswer('NaN'), null);
});

test('grades numeric answers at the inclusive one-percent tolerance boundary', () => {
  const question = {
    questionType: 'isian_angka',
    numericAnswer: 100,
    tolerancePercent: 1,
  };
  assert.equal(gradeQuestion(question, '101'), true);
  assert.equal(gradeQuestion(question, '101.01'), false);
  assert.equal(gradeQuestion(question, '100,5'), true);
  assert.equal(gradeQuestion(question, ''), false);
});

test('handles a zero expected numeric answer without division by zero', () => {
  const question = {
    questionType: 'isian_angka',
    numericAnswer: 0,
    tolerancePercent: 1,
  };
  assert.equal(gradeQuestion(question, '0'), true);
  assert.equal(gradeQuestion(question, '0.001'), false);
});

test('keeps grading server-side and never includes answer keys in student question payloads', () => {
  const question = {
    id: '4',
    question: 'Pilih jawaban yang benar',
    questionType: 'pilihan_ganda',
    options: ['A', 'B', 'C', 'D'],
    correctOption: 2,
    correctAnswer: { index: 2, text: 'C' },
  };
  assert.deepEqual(toStudentQuestion(question), {
    id: '4',
    q: 'Pilih jawaban yang benar',
    type: 'pilihan_ganda',
    opts: ['A', 'B', 'C', 'D'],
  });
  assert.equal(gradeQuiz([question], { 4: '2' }).score, 100);
  assert.equal(gradeQuiz([question], { 4: '1' }).score, 0);
});
