import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { LogOut, Menu, MoveRight } from 'lucide-react';
import api from '../lib/api';
import './layout.css';

const publicNavigation = [
  ['Beranda', '/'],
  ['Materi', '/materi'],
  ['Simulasi', '/simulasi'],
  ['Contoh Sehari-hari', '/contoh'],
];

const navigationByRole = {
  siswa: [...publicNavigation, ['Kuis', '/kuis']],
  guru: [
    ...publicNavigation,
    ['Materi Guru', '/guru/materi'],
    ['Bank Soal', '/guru/soal'],
    ['Kuis Guru', '/guru/kuis'],
    ['Kelas', '/guru/kelas'],
  ],
  admin: [...publicNavigation, ['Pengguna', '/admin/pengguna'], ['Aktivitas', '/admin/aktivitas']],
};

const roleLabels = { siswa: 'Student', guru: 'Guru', admin: 'Admin' };
const dashboardPaths = { siswa: '/progres', guru: '/guru', admin: '/admin' };

function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('eduphys_user') || '{}');
  } catch {
    return {};
  }
}

export function notifyAuthChange() {
  window.dispatchEvent(new Event('eduphys-auth-change'));
}

export function Header() {
  const [open, setOpen] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [, setAuthVersion] = useState(0);
  const { pathname } = useLocation();
  const token = localStorage.getItem('eduphys_token');
  const role = token ? localStorage.getItem('eduphys_role') : null;
  const user = token ? readStoredUser() : {};
  const displayName = typeof user.name === 'string' ? user.name.trim() : '';
  const nav = navigationByRole[role] || publicNavigation;

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    const refreshAuth = () => setAuthVersion((version) => version + 1);
    window.addEventListener('eduphys-auth-change', refreshAuth);
    window.addEventListener('storage', refreshAuth);
    return () => {
      window.removeEventListener('eduphys-auth-change', refreshAuth);
      window.removeEventListener('storage', refreshAuth);
    };
  }, []);

  async function logout() {
    setLogoutError('');
    try {
      await api.post('/auth/logout');
    } catch (error) {
      if (error.response?.status !== 401) {
        setLogoutError(error.response?.data?.message || 'Tidak dapat menghubungi server untuk logout. Coba lagi.');
        return;
      }
    }
    localStorage.removeItem('eduphys_token');
    localStorage.removeItem('eduphys_role');
    localStorage.removeItem('eduphys_user');
    notifyAuthChange();
    window.location.assign('/');
  }

  return (
    <header className="site-header">
      <Link to="/" className="brand"><span className="brand-mark">✳</span> EDUPHYS<span className="brand-dot">.</span></Link>
      <button className="mobile-menu" onClick={() => setOpen(!open)} aria-label={open ? 'Tutup navigasi' : 'Buka navigasi'}><Menu /></button>
      <nav className={open ? 'nav-open' : ''}>
        {nav.map(([name, path]) => <NavLink key={path} to={path} onClick={() => setOpen(false)}>{name}</NavLink>)}
      </nav>
      <div className="header-actions">
        {token ? (
          <>
            <div className="user-identity" aria-label={`${displayName || 'Pengguna'}, ${roleLabels[role] || 'akun'}`}>
              <strong>{displayName || 'Pengguna'}</strong>
              <small>{roleLabels[role] || 'Akun'}</small>
            </div>
            <Link className="text-link dashboard-link" to={dashboardPaths[role] || '/'}>Dashboard <MoveRight size={15} /></Link>
            <button className="avatar" aria-label="Keluar dari akun" title="Keluar" onClick={logout}><LogOut size={16} /></button>
          </>
        ) : (
          <>
            <Link className="text-link" to="/login">Masuk</Link>
            <Link className="pill-button" to="/register">Mulai belajar <MoveRight size={15} /></Link>
          </>
        )}
      </div>
      {logoutError && <p className="form-error" role="alert">{logoutError}</p>}
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div><Link to="/" className="brand"><span className="brand-mark">✳</span> EDUPHYS.</Link><p>Belajar gerak, pahami dunia.</p></div>
      <div className="footer-links"><Link to="/materi">Materi</Link><Link to="/simulasi">Simulasi</Link><Link to="/kebijakan">Kebijakan Privasi</Link><a href="mailto:halo@eduphys.id">Kontak</a></div>
      <small>© 2026 EDUPHYS. Platform pembelajaran fisika interaktif.</small>
    </footer>
  );
}

export function Shell({ children }) {
  return <><Header /><main>{children}</main><Footer /></>;
}

export function PageTitle({ eyebrow, title, description }) {
  return <div className="page-title"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{description && <p>{description}</p>}</div>;
}
