import { readdir, readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import db from './db.js';

const migrationDirectory = fileURLToPath(new URL('../../database/migrations/', import.meta.url));

export async function runMigrations() {
  const connection = await db.getConnection();
  try {
    await connection.execute(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(190) PRIMARY KEY, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB',
    );
    const files = (await readdir(migrationDirectory))
      .filter((name) => name.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const [[applied]] = await connection.execute(
        'SELECT name FROM schema_migrations WHERE name=? LIMIT 1',
        [file],
      );
      if (applied) continue;

      const sql = await readFile(new URL(`../../database/migrations/${file}`, import.meta.url), 'utf8');
      const statements = sql.split(';').map((statement) => statement.trim()).filter(Boolean);
      for (const statement of statements) {
        await connection.query(statement);
      }
      await connection.execute('INSERT INTO schema_migrations(name) VALUES(?)', [basename(file)]);
      console.log(`Migrasi diterapkan: ${file}`);
    }
  } finally {
    connection.release();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    await runMigrations();
    await db.end();
    console.log('Migrasi database selesai tanpa menghapus data.');
  } catch (error) {
    console.error(`Migrasi gagal (${error.code || error.name || 'UNKNOWN'}). Pastikan skema dasar sudah diimpor dan koneksi database benar.`);
    process.exitCode = 1;
    await db.end();
  }
}
