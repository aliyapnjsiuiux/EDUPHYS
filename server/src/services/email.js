import nodemailer from 'nodemailer';
import { config } from '../config.js';

export function isEmailConfigured() {
  return config.email.mode === 'smtp';
}

export async function sendAccountEmail({ to, name, purpose, token }) {
  if (!isEmailConfigured()) {
    throw new Error('Pengiriman email belum dikonfigurasi. Atur EMAIL_MODE=smtp dan variabel SMTP.');
  }

  const action = purpose === 'verifikasi_email' ? 'verifikasi alamat email' : 'atur ulang kata sandi';
  const path = purpose === 'verifikasi_email' ? 'verifikasi-email' : 'reset-password';
  const link = new URL(`/${path}?token=${encodeURIComponent(token)}`, config.clientOrigin).toString();
  const transporter = nodemailer.createTransport({
    host: config.email.host,
    port: config.email.port,
    secure: config.email.secure,
    auth: { user: config.email.user, pass: config.email.password },
  });

  await transporter.sendMail({
    from: config.email.from,
    to,
    subject: `EDUPHYS — ${action}`,
    text: `Halo ${name}, gunakan tautan berikut untuk ${action}. Tautan berlaku 60 menit: ${link}`,
    html: `<p>Halo ${escapeHtml(name)},</p><p>Gunakan tautan berikut untuk ${action}. Tautan berlaku 60 menit.</p><p><a href="${link}">Lanjutkan</a></p>`,
  });
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}
