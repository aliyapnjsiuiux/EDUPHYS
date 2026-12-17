import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import db from '../db.js';

export async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ message: 'Silakan login terlebih dahulu.' });
  }

  try {
    const claims = jwt.verify(token, config.jwtSecret);
    if (!claims.id || !claims.jti) {
      return res.status(401).json({ message: 'Sesi tidak valid atau sudah berakhir.' });
    }

    const [[session]] = await db.execute(
      'SELECT jti FROM auth_sessions WHERE jti=? AND user_id=? AND revoked_at IS NULL AND expires_at>NOW()',
      [claims.jti, claims.id],
    );
    if (!session) {
      return res.status(401).json({ message: 'Sesi sudah berakhir. Silakan login kembali.' });
    }

    const [users] = await db.execute(
      'SELECT id,name,email,role,is_verified,status FROM users WHERE id=? LIMIT 1',
      [claims.id],
    );
    const user = users[0];
    if (!user || user.status !== 'aktif' || !user.is_verified) {
      return res.status(401).json({ message: 'Akun tidak aktif atau belum diverifikasi.' });
    }

    req.user = {
      id: String(user.id),
      name: user.name,
      email: user.email,
      role: user.role,
      jti: claims.jti,
      exp: claims.exp,
    };
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Sesi tidak valid atau sudah berakhir.' });
    }
    return next(error);
  }
}

export function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Kamu tidak memiliki izin untuk melakukan tindakan ini.' });
    }
    return next();
  };
}
