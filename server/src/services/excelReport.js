import { strToU8, zipSync } from 'fflate';

function xml(value) {
  return String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function columnName(index) {
  let value = index + 1;
  let name = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

function cellXml(reference, value, header = false) {
  const style = header ? ' s="1"' : '';
  if (value === null || value === undefined || value === '') return `<c r="${reference}"${style}/>`;
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `<c r="${reference}"${style}><v>${value}</v></c>`;
  }
  const text = value instanceof Date ? value.toISOString() : String(value);
  return `<c r="${reference}" t="inlineStr"${style}><is><t xml:space="preserve">${xml(text)}</t></is></c>`;
}

function sheetXml(columns, rows) {
  const table = [
    columns.map((column) => column.header),
    ...rows.map((row) => columns.map((column) => row[column.key] ?? '')),
  ];
  const rowsXml = table.map((values, rowIndex) => {
    const cells = values.map((value, columnIndex) => cellXml(
      `${columnName(columnIndex)}${rowIndex + 1}`,
      value,
      rowIndex === 0,
    )).join('');
    return `<row r="${rowIndex + 1}">${cells}</row>`;
  }).join('');
  const widths = columns.map((column, index) => (
    `<col min="${index + 1}" max="${index + 1}" width="${column.width || 18}" customWidth="1"/>`
  )).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
      <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
      <cols>${widths}</cols><sheetData>${rowsXml}</sheetData>
    </worksheet>`;
}

function workbookFiles(sheets) {
  const sheetEntries = sheets.map((sheet, index) => (
    `<sheet name="${xml(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`
  )).join('');
  const sheetRelations = sheets.map((sheet, index) => (
    `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`
  )).join('');
  const files = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
        <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
        ${sheets.map((sheet, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}
      </Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
      </Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <sheets>${sheetEntries}</sheets>
      </workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        ${sheetRelations}
        <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
      </Relationships>`,
    'xl/styles.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
        <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAFF61"/><bgColor indexed="64"/></patternFill></fill></fills>
        <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
        <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
        <cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>
        <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
      </styleSheet>`,
  };
  sheets.forEach((sheet, index) => {
    files[`xl/worksheets/sheet${index + 1}.xml`] = sheetXml(sheet.columns, sheet.rows);
  });
  return Object.fromEntries(Object.entries(files).map(([path, content]) => [path, strToU8(content)]));
}

function table(name, columns, rows) {
  return { name, columns, rows };
}

export async function createClassReportWorkbook(report) {
  const summaryRows = [
    { label: 'Kelas', value: report.class.name },
    { label: 'Kode kelas', value: report.class.classCode },
    { label: 'Status kelas', value: report.class.isActive ? 'Aktif' : 'Nonaktif' },
    { label: 'Jumlah siswa', value: report.summary.students },
    { label: 'Mantan anggota', value: report.summary.formerStudents || 0 },
    { label: 'Jumlah percobaan kuis selesai', value: report.summary.attempts },
    { label: 'Rata-rata nilai', value: report.summary.average },
    { label: 'Nilai tertinggi', value: report.summary.highest },
    { label: 'Nilai terendah', value: report.summary.lowest },
    { label: 'Persentase kelulusan', value: report.summary.passPercentage },
  ];
  const sheets = [
    table('Ringkasan', [
      { header: 'Ringkasan pembelajaran EDUPHYS', key: 'label', width: 38 },
      { header: 'Nilai', key: 'value', width: 36 },
    ], summaryRows),
    table('Siswa', [
      { header: 'Nama siswa', key: 'name', width: 28 },
      { header: 'Email', key: 'email', width: 34 },
      { header: 'Bergabung', key: 'joinedAt', width: 22 },
      { header: 'Materi dimulai', key: 'startedMaterials', width: 18 },
      { header: 'Materi selesai', key: 'completedMaterials', width: 18 },
      { header: 'Percobaan selesai', key: 'attempts', width: 20 },
      { header: 'Rata-rata nilai', key: 'average', width: 18 },
      { header: 'Nilai tertinggi', key: 'highest', width: 18 },
      { header: 'Nilai terendah', key: 'lowest', width: 18 },
      { header: 'Lulus', key: 'passed', width: 12 },
    ], report.students),
    table('Riwayat Kuis', [
      { header: 'Siswa', key: 'studentName', width: 28 },
      { header: 'Kuis', key: 'quizTitle', width: 34 },
      { header: 'Topik', key: 'topic', width: 18 },
      { header: 'Nilai', key: 'score', width: 12 },
      { header: 'Nilai minimum', key: 'passingScore', width: 16 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Mulai', key: 'startedAt', width: 22 },
      { header: 'Selesai', key: 'finishedAt', width: 22 },
      { header: 'Durasi (detik)', key: 'durationSeconds', width: 18 },
    ], report.attempts.map((attempt) => ({
      ...attempt,
      status: attempt.passed ? 'Lulus' : 'Belum lulus',
    }))),
    table('Perbandingan Kuis', [
      { header: 'Kuis', key: 'title', width: 34 },
      { header: 'Topik', key: 'topic', width: 18 },
      { header: 'Percobaan', key: 'attempts', width: 14 },
      { header: 'Rata-rata', key: 'average', width: 16 },
      { header: 'Tertinggi', key: 'highest', width: 16 },
      { header: 'Terendah', key: 'lowest', width: 16 },
      { header: 'Lulus', key: 'passed', width: 12 },
      { header: 'Kelulusan (%)', key: 'passPercentage', width: 18 },
    ], report.quizComparisons),
    table('Analisis Soal', [
      { header: 'Soal', key: 'question', width: 60 },
      { header: 'Topik', key: 'topic', width: 18 },
      { header: 'Jumlah jawaban', key: 'answerCount', width: 18 },
      { header: 'Jawaban salah', key: 'incorrectCount', width: 18 },
      { header: 'Salah (%)', key: 'incorrectPercentage', width: 14 },
    ], report.hardestQuestions),
    table('Progres Materi', [
      { header: 'Materi', key: 'title', width: 42 },
      { header: 'Topik', key: 'topic', width: 18 },
      { header: 'Jumlah siswa', key: 'studentCount', width: 16 },
      { header: 'Selesai', key: 'completedCount', width: 14 },
      { header: 'Penyelesaian (%)', key: 'completionPercentage', width: 20 },
    ], report.materialProgress),
  ];
  return Buffer.from(zipSync(workbookFiles(sheets), { level: 6 }));
}
