import dotenv from 'dotenv';

dotenv.config();

const required = ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_SECRET'];
const missing = required.filter((key) => process.env[key] === undefined);

if (missing.length) {
  throw new Error(`Konfigurasi environment wajib belum tersedia: ${missing.join(', ')}.`);
}

if (process.env.JWT_SECRET.length < 32 || /ganti|replace|example|development_only|change_this/i.test(process.env.JWT_SECRET)) {
  throw new Error('JWT_SECRET harus berupa secret acak minimal 32 karakter dan bukan nilai contoh.');
}

const emailMode = process.env.EMAIL_MODE;
if (!['disabled', 'smtp'].includes(emailMode)) {
  throw new Error('EMAIL_MODE wajib diisi dengan "disabled" atau "smtp".');
}

if (emailMode === 'smtp') {
  const emailRequired = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'EMAIL_FROM'];
  const emailMissing = emailRequired.filter((key) => !process.env[key]);
  if (emailMissing.length) {
    throw new Error(`Konfigurasi SMTP belum lengkap: ${emailMissing.join(', ')}.`);
  }
}

const dbPort = Number(process.env.DB_PORT);
if (!Number.isInteger(dbPort) || dbPort < 1 || dbPort > 65535) {
  throw new Error('DB_PORT harus berupa nomor port yang valid.');
}

export const config = {
  port: Number(process.env.PORT || 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  database: {
    host: process.env.DB_HOST,
    port: dbPort,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  },
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  email: {
    mode: emailMode,
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER,
    password: process.env.SMTP_PASSWORD,
    from: process.env.EMAIL_FROM,
  },
};
