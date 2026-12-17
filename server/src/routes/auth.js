import { randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../db.js';
import { config } from '../config.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authenticate } from '../middleware/auth.js';
import { sendAccountEmail, isEmailConfigured } from '../services/email.js';
import { createOpaqueToken, hashToken, isValidEmail, isValidPassword } from '../security/tokens.js';
import { loginRoleMatches, resolveLoginRole } from '../security/loginRole.js';

const router = Router();
async function createActionToken(connection, userId, purpose) {
  const token = createOpaqueToken();
  await connection.execute(
    'UPDATE auth_tokens SET used_at=NOW() WHERE user_id=? AND purpose=? AND used_at IS NULL',
    [userId, purpose],
  );
  await connection.execute(
    'INSERT INTO auth_tokens(user_id,purpose,token_hash,expires_at) VALUES(?,?,?,DATE_ADD(NOW(),INTERVAL 60 MINUTE))',
    [userId, purpose, hashToken(token)],
  );
  return token;
}

async function createAndSendActionEmail(user, purpose) {
  const connection = await db.getConnection();
  let token;
  try {
    await connection.beginTransaction();
    token = await createActionToken(connection, user.id, purpose);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  try {
    await sendAccountEmail({ to: user.email, name: user.name, purpose, token });
  } catch (error) {
    const deliveryError = new Error('Email belum dapat dikirim. Silakan periksa konfigurasi email atau coba lagi.');
    deliveryError.code = 'EMAIL_DELIVERY_FAILED';
    throw deliveryError;
  }
}

router.post('/register', asyncHandler(async (req, res) => {
  const { name, email, password } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 120) {
    return res.status(400).json({ message: 'Nama wajib diisi (2–120 karakter).' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ message: 'Format email tidak valid.' });
  }
  if (!isValidPassword(password)) {
    return res.status(400).json({ message: 'Kata sandi minimal 8 karakter dan maksimal 72 byte UTF-8.' });
  }
  if (!isEmailConfigured()) {
    return res.status(503).json({ message: 'Pendaftaran memerlukan layanan email. Konfigurasikan SMTP terlebih dahulu.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const hash = await bcrypt.hash(password, 12);
  const connection = await db.getConnection();
  let user;
  let token;
  try {
    await connection.beginTransaction();
    const [existing] = await connection.execute('SELECT id FROM users WHERE email=? LIMIT 1 FOR UPDATE', [normalizedEmail]);
    if (existing.length) {
      await connection.rollback();
      return res.status(409).json({ message: 'Email sudah terdaftar.' });
    }

    const [result] = await connection.execute(
      'INSERT INTO users(name,email,password_hash,role,is_verified,status) VALUES(?,?,?,\'siswa\',0,\'aktif\')',
      [name.trim(), normalizedEmail, hash],
    );
    user = { id: String(result.insertId), name: name.trim(), email: normalizedEmail };
    token = await createActionToken(connection, user.id, 'verifikasi_email');
    await connection.execute(
      'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
      [user.id, 'registrasi', 'Akun siswa dibuat; verifikasi email menunggu'],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Email sudah terdaftar.' });
    }
    throw error;
  } finally {
    connection.release();
  }

  try {
    await sendAccountEmail({ to: user.email, name: user.name, purpose: 'verifikasi_email', token });
  } catch {
    return res.status(503).json({
      message: 'Akun tersimpan tetapi email verifikasi belum terkirim. Periksa konfigurasi SMTP lalu gunakan kirim ulang verifikasi.',
    });
  }
  return res.status(201).json({ message: 'Akun dibuat. Periksa email untuk memverifikasi akun sebelum login.' });
}));

router.post('/verification/resend', asyncHandler(async (req, res) => {
  if (!isEmailConfigured()) {
    return res.status(503).json({ message: 'Layanan email belum dikonfigurasi.' });
  }
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!isValidEmail(email)) {
    return res.status(400).json({ message: 'Format email tidak valid.' });
  }
  const [rows] = await db.execute(
    'SELECT id,name,email FROM users WHERE email=? AND is_verified=0 AND status=\'aktif\' LIMIT 1',
    [email],
  );
  if (rows[0]) {
    try {
      await createAndSendActionEmail(rows[0], 'verifikasi_email');
    } catch (error) {
      if (error.code === 'EMAIL_DELIVERY_FAILED') {
        return res.status(503).json({ message: error.message });
      }
      throw error;
    }
  }
  return res.json({ message: 'Jika akun memerlukan verifikasi, tautan baru akan dikirim ke alamat tersebut.' });
}));

router.get('/verify-email', asyncHandler(async (req, res) => {
  const token = req.query.token;
  if (typeof token !== 'string' || token.length > 100) {
    return res.status(400).json({ message: 'Tautan verifikasi tidak valid atau kedaluwarsa.' });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT id,user_id FROM auth_tokens WHERE purpose=\'verifikasi_email\' AND token_hash=? AND used_at IS NULL AND expires_at>NOW() LIMIT 1 FOR UPDATE',
      [hashToken(token)],
    );
    if (!rows[0]) {
      await connection.rollback();
      return res.status(400).json({ message: 'Tautan verifikasi tidak valid atau kedaluwarsa.' });
    }
    const [updatedUser] = await connection.execute(
      'UPDATE users SET is_verified=1 WHERE id=? AND status=\'aktif\'',
      [rows[0].user_id],
    );
    if (!updatedUser.affectedRows) {
      await connection.rollback();
      return res.status(400).json({ message: 'Tautan verifikasi tidak valid atau kedaluwarsa.' });
    }
    await connection.execute('UPDATE auth_tokens SET used_at=NOW() WHERE id=?', [rows[0].id]);
    await connection.execute(
      'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
      [rows[0].user_id, 'verifikasi email', 'Alamat email diverifikasi'],
    );
    await connection.commit();
    return res.json({ message: 'Email berhasil diverifikasi. Silakan login.' });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.post('/password/forgot', asyncHandler(async (req, res) => {
  if (!isEmailConfigured()) {
    return res.status(503).json({ message: 'Layanan email belum dikonfigurasi.' });
  }
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!isValidEmail(email)) {
    return res.status(400).json({ message: 'Format email tidak valid.' });
  }
  const [rows] = await db.execute(
    'SELECT id,name,email FROM users WHERE email=? AND is_verified=1 AND status=\'aktif\' LIMIT 1',
    [email],
  );
  if (rows[0]) {
    try {
      await createAndSendActionEmail(rows[0], 'reset_password');
    } catch (error) {
      if (error.code === 'EMAIL_DELIVERY_FAILED') {
        return res.status(503).json({ message: error.message });
      }
      throw error;
    }
  }
  return res.json({ message: 'Jika akun memenuhi syarat, tautan pengaturan ulang akan dikirim ke email tersebut.' });
}));

router.post('/password/reset', asyncHandler(async (req, res) => {
  const { token, password } = req.body || {};
  if (typeof token !== 'string' || token.length > 100 || !isValidPassword(password)) {
    return res.status(400).json({ message: 'Tautan tidak valid atau kata sandi baru minimal 8 karakter (maksimal 72 byte UTF-8).' });
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT id,user_id FROM auth_tokens WHERE purpose=\'reset_password\' AND token_hash=? AND used_at IS NULL AND expires_at>NOW() LIMIT 1 FOR UPDATE',
      [hashToken(token)],
    );
    if (!rows[0]) {
      await connection.rollback();
      return res.status(400).json({ message: 'Tautan tidak valid atau sudah kedaluwarsa.' });
    }
    const [updatedUser] = await connection.execute(
      'UPDATE users SET password_hash=?,failed_attempts=0,locked_until=NULL WHERE id=? AND status=\'aktif\'',
      [passwordHash, rows[0].user_id],
    );
    if (!updatedUser.affectedRows) {
      await connection.rollback();
      return res.status(400).json({ message: 'Tautan tidak valid atau sudah kedaluwarsa.' });
    }
    await connection.execute('UPDATE auth_tokens SET used_at=NOW() WHERE id=?', [rows[0].id]);
    await connection.execute(
      'UPDATE auth_tokens SET used_at=NOW() WHERE user_id=? AND purpose=\'reset_password\' AND used_at IS NULL',
      [rows[0].user_id],
    );
    await connection.execute(
      'UPDATE auth_sessions SET revoked_at=NOW() WHERE user_id=? AND revoked_at IS NULL',
      [rows[0].user_id],
    );
    await connection.execute(
      'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
      [rows[0].user_id, 'reset kata sandi', 'Kata sandi berhasil diatur ulang'],
    );
    await connection.commit();
    return res.json({ message: 'Kata sandi berhasil diperbarui. Silakan login kembali.' });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.post('/login', asyncHandler(async (req, res) => {
  const { email, password, role: selectedRole } = req.body || {};
  if (!isValidEmail(email) || typeof password !== 'string' || password.length === 0
    || Buffer.byteLength(password, 'utf8') > 72 || !resolveLoginRole(selectedRole)) {
    return res.status(400).json({ message: 'Email, kata sandi, dan pilihan role yang valid wajib diisi.' });
  }
  const credentialError = 'Email, kata sandi, atau role tidak cocok.';
  const [rows] = await db.execute(
    'SELECT id,name,email,password_hash,role,is_verified,status,failed_attempts,(locked_until>NOW()) AS is_locked FROM users WHERE email=? LIMIT 1',
    [email.trim().toLowerCase()],
  );
  const user = rows[0];
  if (!user) {
    await db.execute(
      'INSERT INTO activity_logs(user_id,activity,detail) VALUES(NULL,?,?)',
      ['login gagal', 'Email atau kata sandi tidak cocok'],
    );
    return res.status(401).json({ message: credentialError });
  }
  if (user.status !== 'aktif') {
    return res.status(403).json({ message: 'Akun tidak aktif.' });
  }
  if (user.is_locked) {
    return res.status(429).json({ message: 'Terlalu banyak percobaan gagal. Coba lagi setelah 15 menit.' });
  }

  await db.execute(
    'UPDATE users SET failed_attempts=0,locked_until=NULL WHERE id=? AND locked_until IS NOT NULL AND locked_until<=NOW()',
    [user.id],
  );
  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    await db.execute(
      'UPDATE users SET locked_until=IF(failed_attempts>=4,DATE_ADD(NOW(),INTERVAL 15 MINUTE),locked_until),failed_attempts=failed_attempts+1 WHERE id=?',
      [user.id],
    );
    await db.execute(
      'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
      [user.id, 'login gagal', 'Kata sandi tidak cocok'],
    );
    const [[attempt]] = await db.execute(
      'SELECT failed_attempts FROM users WHERE id=?',
      [user.id],
    );
    if (attempt.failed_attempts >= 5) {
      return res.status(429).json({ message: 'Terlalu banyak percobaan gagal. Coba lagi setelah 15 menit.' });
    }
    return res.status(401).json({ message: credentialError });
  }
  if (!loginRoleMatches(user.role, selectedRole)) {
    await db.execute(
      'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
      [user.id, 'login gagal', 'Pilihan role tidak sesuai dengan akun'],
    );
    return res.status(401).json({ message: credentialError });
  }
  if (!user.is_verified) {
    return res.status(403).json({ message: 'Verifikasi email sebelum login. Jika perlu, minta tautan verifikasi baru.' });
  }

  await db.execute('UPDATE users SET failed_attempts=0,locked_until=NULL,last_login=NOW() WHERE id=?', [user.id]);
  await db.execute('DELETE FROM auth_sessions WHERE expires_at<=NOW()');
  await db.execute(
    'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
    [user.id, 'login', 'Pengguna berhasil masuk'],
  );
  const jti = randomUUID();
  const token = jwt.sign(
    { id: String(user.id), name: user.name, email: user.email, role: user.role },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn, jwtid: jti },
  );
  const claims = jwt.decode(token);
  await db.execute(
    'INSERT INTO auth_sessions(jti,user_id,expires_at) VALUES(?,?,?)',
    [jti, user.id, new Date(claims.exp * 1000)],
  );
  return res.json({
    token,
    user: { id: String(user.id), name: user.name, email: user.email, role: user.role },
  });
}));

router.post('/logout', authenticate, asyncHandler(async (req, res) => {
  await db.execute(
    'UPDATE auth_sessions SET revoked_at=NOW() WHERE jti=? AND user_id=? AND revoked_at IS NULL',
    [req.user.jti, req.user.id],
  );
  return res.json({ message: 'Logout berhasil.' });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  return res.json({
    user: { id: req.user.id, name: req.user.name, email: req.user.email, role: req.user.role },
  });
}));

export default router;
