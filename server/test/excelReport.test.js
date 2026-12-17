import test from 'node:test';
import assert from 'node:assert/strict';
import { strFromU8, unzipSync } from 'fflate';
import { createClassReportWorkbook } from '../src/services/excelReport.js';

test('creates a valid Excel workbook with database report values as text or numbers', async () => {
  const buffer = await createClassReportWorkbook({
    class: { name: 'Kelas A & B', classCode: 'ABC123', isActive: true },
    summary: {
      students: 1,
      attempts: 1,
      average: 88,
      highest: 88,
      lowest: 88,
      passPercentage: 100,
    },
    students: [{
      name: '=2+2',
      email: 'siswa@example.test',
      joinedAt: '2026-01-02 10:00:00',
      startedMaterials: 2,
      completedMaterials: 1,
      attempts: 1,
      average: 88,
      highest: 88,
      lowest: 88,
      passed: 1,
    }],
    attempts: [],
    quizComparisons: [],
    hardestQuestions: [],
    materialProgress: [],
  });

  const files = unzipSync(new Uint8Array(buffer));
  const workbookXml = strFromU8(files['xl/workbook.xml']);
  const summaryXml = strFromU8(files['xl/worksheets/sheet1.xml']);
  const studentsXml = strFromU8(files['xl/worksheets/sheet2.xml']);

  assert.match(workbookXml, /name="Ringkasan"/);
  assert.match(workbookXml, /name="Analisis Soal"/);
  assert.match(summaryXml, /Kelas A &amp; B/);
  assert.match(studentsXml, /<t xml:space="preserve">=2\+2<\/t>/);
  assert.match(studentsXml, /<c r="D2"><v>2<\/v><\/c>/);
});
