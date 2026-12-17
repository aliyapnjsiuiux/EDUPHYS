import { Router } from 'express';
import bcrypt from 'bcryptjs';
import db from '../db.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { isEmailConfigured, sendAccountEmail } from '../services/email.js';
import { createOpaqueToken, hashToken, isValidEmail, isValidPassword } from '../security/tokens.js';

const router = Router();
router.use(authenticate, authorize('admin'));

router.get('/dashboard', asyncHandler(async (req, res) => {
  const [[counts]] = await db.execute(
    `SELECT COUNT(*) AS total,
      SUM(role='siswa') AS students,
      SUM(role='guru') AS teachers,
      SUM(role='admin') AS admins,
      SUM(status='aktif') AS active,
      SUM(status='nonaktif') AS inactive
      FROM users`,
  );
  const [[activity]] = await db.execute(
    `SELECT COUNT(*) AS events,
      SUM(created_at>=DATE_SUB(NOW(),INTERVAL 7 DAY)) AS events_last_week
      FROM activity_logs`,
  );
  const [recent] = await db.execute(
    'SELECT l.id,u.name,l.activity,l.detail,l.created_at FROM activity_logs l LEFT JOIN users u ON u.id=l.user_id ORDER BY l.created_at DESC LIMIT 8',
  );
  return res.json({
    counts: Object.fromEntries(Object.entries(counts).map(([key, value]) => [key, Number(value || 0)])),
    activity: Object.fromEntries(Object.entries(activity).map(([key, value]) => [key, Number(value || 0)])),
    recent,
  });
}));

router.get('/users', asyncHandler(async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const role = typeof req.query.role === 'string' ? req.query.role : '';
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  if (search.length > 100 || (role && role !== 'all' && !['siswa', 'guru', 'admin'].includes(role))
    || (status && status !== 'all' && !['aktif', 'nonaktif'].includes(status))) {
    return res.status(400).json({ message: 'Kata pencarian atau filter role/status tidak valid.' });
  }
  const conditions = [];
  const parameters = [];
  if (search) {
    conditions.push('(name LIKE ? OR email LIKE ?)');
    parameters.push(`%${search}%`, `%${search}%`);
  }
  if (role && role !== 'all') {
    conditions.push('role=?');
    parameters.push(role);
  }
  if (status && status !== 'all') {
    conditions.push('status=?');
    parameters.push(status);
  }
  const [rows] = await db.execute(
    `SELECT id,name,email,role,status,created_at,last_login FROM users${conditions.length ? ` WHERE ${conditions.join(' AND ')}` : ''} ORDER BY created_at DESC LIMIT 200`,
    parameters,
  );
  return res.json({ items: rows });
}));

router.post('/users/teachers', asyncHandler(async (req, res) => {
  const { name, email, password } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 120) {
    return res.status(400).json({ message: 'Nama wajib diisi (2–120 karakter).' });
  }
  if (!isValidEmail(email) || !isValidPassword(password)) {
    return res.status(400).json({ message: 'Email atau kata sandi tidak valid. Kata sandi minimal 8 karakter dan maksimal 72 byte UTF-8.' });
  }
  if (!isEmailConfigured()) {
    return res.status(503).json({ message: 'Pembuatan akun guru memerlukan layanan email SMTP.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, 12);
  const token = createOpaqueToken();
  const connection = await db.getConnection();
  let teacher;
  try {
    await connection.beginTransaction();
    const [existing] = await connection.execute('SELECT id FROM users WHERE email=? LIMIT 1', [normalizedEmail]);
    if (existing.length) {
      await connection.rollback();
      return res.status(409).json({ message: 'Email sudah terdaftar.' });
    }
    const [result] = await connection.execute(
      'INSERT INTO users(name,email,password_hash,role,is_verified,status) VALUES(?,?,?,\'guru\',0,\'aktif\')',
      [name.trim(), normalizedEmail, passwordHash],
    );
    teacher = { id: String(result.insertId), name: name.trim(), email: normalizedEmail };
    await connection.execute(
      'INSERT INTO auth_tokens(user_id,purpose,token_hash,expires_at) VALUES(?,\'verifikasi_email\',?,DATE_ADD(NOW(),INTERVAL 60 MINUTE))',
      [teacher.id, hashToken(token)],
    );
    await connection.execute(
      'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
      [req.user.id, 'buat akun guru', `Akun guru dibuat untuk ${normalizedEmail}`],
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
    await sendAccountEmail({ to: teacher.email, name: teacher.name, purpose: 'verifikasi_email', token });
  } catch {
    return res.status(503).json({
      message: 'Akun guru tersimpan tetapi email verifikasi belum terkirim. Periksa SMTP lalu gunakan kirim ulang verifikasi.',
    });
  }
  return res.status(201).json({ message: 'Akun guru dibuat dan tautan verifikasi dikirim.' });
}));

router.patch('/users/:id', asyncHandler(async (req, res) => {
  const id = req.params.id;
  if (!/^[1-9]\d{0,19}$/.test(id)) {
    return res.status(400).json({ message: 'ID pengguna tidak valid.' });
  }
  const { role, status } = req.body || {};
  if (role !== undefined && !['siswa', 'guru', 'admin'].includes(role)) {
    return res.status(400).json({ message: 'Peran tidak valid.' });
  }
  if (status !== undefined && !['aktif', 'nonaktif'].includes(status)) {
    return res.status(400).json({ message: 'Status akun tidak valid.' });
  }
  if (role === undefined && status === undefined) {
    return res.status(400).json({ message: 'Peran atau status harus diperbarui.' });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT id,role,status FROM users WHERE id=? LIMIT 1 FOR UPDATE',
      [id],
    );
    const target = rows[0];
    if (!target) {
      await connection.rollback();
      return res.status(404).json({ message: 'Pengguna tidak ditemukan.' });
    }

    const nextRole = role === undefined ? target.role : role;
    const nextStatus = status === undefined ? target.status : status;
    if (target.role === 'admin' && target.status === 'aktif' && (nextRole !== 'admin' || nextStatus !== 'aktif')) {
      await connection.execute(
        'SELECT id FROM users WHERE role=\'admin\' AND status=\'aktif\' ORDER BY id FOR UPDATE',
      );
      const [[count]] = await connection.execute(
        'SELECT COUNT(*) AS total FROM users WHERE role=\'admin\' AND status=\'aktif\' AND id<>?',
        [id],
      );
      if (Number(count.total) === 0) {
        await connection.rollback();
        return res.status(409).json({ message: 'Admin aktif terakhir tidak dapat dinonaktifkan atau diturunkan perannya.' });
      }
    }

    await connection.execute(
      'UPDATE users SET role=?,status=? WHERE id=?',
      [nextRole, nextStatus, id],
    );
    await connection.execute(
      'UPDATE auth_sessions SET revoked_at=NOW() WHERE user_id=? AND revoked_at IS NULL',
      [id],
    );
    await connection.execute(
      'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
      [req.user.id, 'ubah pengguna', `User ID ${id}; role=${nextRole}; status=${nextStatus}`],
    );
    await connection.commit();
    return res.json({ message: 'Data pengguna diperbarui.' });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.get('/logs', asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    'SELECT l.id,u.name,l.activity,l.detail,l.created_at FROM activity_logs l LEFT JOIN users u ON u.id=l.user_id ORDER BY l.created_at DESC LIMIT 200',
  );
  return res.json({ items: rows });
}));

export default router;
