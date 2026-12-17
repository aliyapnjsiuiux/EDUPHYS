import bcrypt from 'bcryptjs';
import db from './db.js';
import { isValidPassword } from './security/tokens.js';

const demoAccounts = [
  {
    name: 'Dwi Aliyah',
    email: 'aliya@gmail.com',
    role: 'siswa',
    password: process.env.DEMO_STUDENT_PASSWORD,
  },
  {
    name: 'Guru Demo EDUPHYS',
    email: 'teacher@eduphys.local',
    role: 'guru',
    password: process.env.DEMO_TEACHER_PASSWORD,
  },
  {
    name: 'Admin EDUPHYS',
    email: 'admin@eduphys.local',
    role: 'admin',
    password: process.env.DEMO_ADMIN_PASSWORD,
  },
];

async function seedDemoAccounts() {
  if (process.env.NODE_ENV !== 'development') {
    throw new Error('Seeder akun demo hanya boleh dijalankan dengan NODE_ENV=development.');
  }

  if (demoAccounts.some((account) => !isValidPassword(account.password))) {
    throw new Error('Isi DEMO_STUDENT_PASSWORD, DEMO_TEACHER_PASSWORD, dan DEMO_ADMIN_PASSWORD dengan kata sandi minimal 8 karakter (maksimal 72 byte UTF-8).');
  }

  const connection = await db.getConnection();
  let created = 0;
  let skipped = 0;
  try {
    await connection.beginTransaction();
    for (const account of demoAccounts) {
      const [existing] = await connection.execute(
        'SELECT id FROM users WHERE email=? LIMIT 1 FOR UPDATE',
        [account.email],
      );
      if (existing.length) {
        skipped += 1;
        console.log(`Akun ${account.email} sudah ada; tidak ada data yang diubah.`);
        continue;
      }

      const passwordHash = await bcrypt.hash(account.password, 12);
      const [result] = await connection.execute(
        'INSERT INTO users(name,email,password_hash,role,is_verified,status) VALUES(?,?,?,?,1,\'aktif\')',
        [account.name, account.email, passwordHash, account.role],
      );
      if (result.affectedRows === 1) {
        created += 1;
        console.log(`Akun demo ${account.email} dibuat.`);
      }
    }
    await connection.commit();
    console.log(`Seeder selesai. Dibuat: ${created}; dilewati karena sudah ada: ${skipped}.`);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
    await db.end();
  }
}

seedDemoAccounts().catch((error) => {
  console.error(`Seeder akun demo gagal: ${error.message}`);
  process.exitCode = 1;
});
