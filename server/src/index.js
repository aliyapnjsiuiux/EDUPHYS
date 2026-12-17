import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { getAllowedClientOrigins } from './http/clientOrigins.js';
import db from './db.js';
import { runMigrations } from './migrate.js';
import auth from './routes/auth.js';
import content from './routes/content.js';
import admin from './routes/admin.js';
import { seedLearningMaterials } from './services/materialSeed.js';
import { finalizeExpiredQuizAttempts } from './services/quizEngine.js';

const app = express();
app.use(helmet());
app.use(cors({ origin: getAllowedClientOrigins(config.clientOrigin) }));
app.use(express.json({ limit: '2mb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 100 }), auth);
app.use('/api', content);
app.use('/api/admin', admin);
app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'EDUPHYS API' }));
app.use((req, res) => res.status(404).json({ message: 'Endpoint tidak ditemukan.' }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  console.error(`API error: ${error.code || error.name || 'UNKNOWN'}`);
  const status = error.type === 'entity.too.large' ? 413 : 500;
  return res.status(status).json({
    message: status === 413 ? 'Ukuran permintaan terlalu besar.' : 'Terjadi kesalahan server.',
  });
});

try {
  await db.query('SELECT 1');
  await runMigrations();
  await seedLearningMaterials();
  const server = app.listen(config.port, () => {
    console.log(`EDUPHYS API berjalan di http://localhost:${config.port}`);
  });
  const quizExpiryTimer = setInterval(() => {
    finalizeExpiredQuizAttempts().catch((error) => {
      console.error(`Finalisasi kuis kedaluwarsa gagal (${error.code || error.name || 'UNKNOWN'}).`);
    });
  }, 5000);
  quizExpiryTimer.unref();
  const shutdown = () => {
    clearInterval(quizExpiryTimer);
    server.close(async () => {
      await db.end();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
} catch (error) {
  console.error(`Server tidak dapat dimulai (${error.code || error.name || 'UNKNOWN'}). Periksa DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME dan pastikan schema.sql sudah diterapkan.`);
  await db.end();
  process.exitCode = 1;
}
