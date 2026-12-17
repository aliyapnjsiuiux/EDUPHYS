import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import api from '../lib/api';

function AuthFlowCard({ title, description, children }) {
  return (
    <div className="auth-wrap">
      <section className="auth-card">
        <span className="eyebrow">EDUPHYS / ACCOUNT</span>
        <h1>{title}</h1>
        <p>{description}</p>
        {children}
        <div className="auth-foot"><LockKeyhole size={14} /> Tautan akun berlaku maksimal 60 menit.</div>
      </section>
    </div>
  );
}

export function VerifyEmail() {
  const [params] = useSearchParams();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function verify() {
    const token = params.get('token');
    if (!token) {
      setError('Token verifikasi tidak tersedia.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/auth/verify-email', { params: { token } });
      setMessage(response.data.message);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Verifikasi tidak dapat diselesaikan.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthFlowCard title="Verifikasi email" description="Konfirmasi alamat email untuk mengaktifkan akun EDUPHYS.">
      <button className="button button-purple" onClick={verify} disabled={loading}>
        {loading ? 'Memverifikasi…' : 'Verifikasi email'} <ArrowRight size={16} />
      </button>
      {message && <p role="status">{message} <Link to="/login">Masuk</Link></p>}
      {error && <div className="form-error" role="alert">{error}</div>}
    </AuthFlowCard>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setError('');
    try {
      const response = await api.post('/auth/password/forgot', { email });
      setMessage(response.data.message);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Permintaan tidak dapat diproses.');
    }
  }

  return (
    <AuthFlowCard title="Atur ulang kata sandi" description="Kami akan mengirim tautan pengaturan ulang jika akun memenuhi syarat.">
      <form className="manager-form" onSubmit={submit}>
        <label>Email<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <button className="button button-purple" type="submit">Kirim tautan <ArrowRight size={16} /></button>
      </form>
      {message && <p role="status">{message}</p>}
      {error && <div className="form-error" role="alert">{error}</div>}
      <small><Link to="/login">Kembali ke login</Link></small>
    </AuthFlowCard>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setError('');
    try {
      const response = await api.post('/auth/password/reset', { token: params.get('token'), password });
      setMessage(response.data.message);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Kata sandi tidak dapat diperbarui.');
    }
  }

  return (
    <AuthFlowCard title="Buat kata sandi baru" description="Masukkan kata sandi baru dengan minimal 8 karakter.">
      <form className="manager-form" onSubmit={submit}>
        <label>Kata sandi baru<input type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        <button className="button button-purple" type="submit">Simpan kata sandi <ArrowRight size={16} /></button>
      </form>
      {message && <p role="status">{message} <Link to="/login">Masuk</Link></p>}
      {error && <div className="form-error" role="alert">{error}</div>}
    </AuthFlowCard>
  );
}

export function ResendVerification() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setError('');
    try {
      const response = await api.post('/auth/verification/resend', { email });
      setMessage(response.data.message);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Permintaan tidak dapat diproses.');
    }
  }

  return (
    <AuthFlowCard title="Kirim ulang verifikasi" description="Masukkan email akun untuk meminta tautan verifikasi baru.">
      <form className="manager-form" onSubmit={submit}>
        <label>Email<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <button className="button button-purple" type="submit">Kirim ulang <ArrowRight size={16} /></button>
      </form>
      {message && <p role="status">{message}</p>}
      {error && <div className="form-error" role="alert">{error}</div>}
    </AuthFlowCard>
  );
}
