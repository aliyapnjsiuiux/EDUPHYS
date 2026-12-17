import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useParams } from 'react-router-dom';
import { Shell } from './components/Layout';
import api from './lib/api';

const Home = lazy(() => import('./pages/Home'));
const Materials = lazy(() => import('./pages/Learning').then((module) => ({ default: module.Materials })));
const LessonPage = lazy(async () => {
  const module = await import('./pages/Learning');
  function LessonPageRoute() {
    const { topic } = useParams();
    return <module.LessonErrorBoundary key={topic}><module.Lesson /></module.LessonErrorBoundary>;
  }
  return { default: LessonPageRoute };
});
const PublishedMaterial = lazy(() => import('./pages/Learning').then((module) => ({ default: module.PublishedMaterial })));
const SimulationPage = lazy(() => import('./pages/SimulationPage'));
const Auth = lazy(() => import('./pages/OtherPages').then((module) => ({ default: module.Auth })));
const Examples = lazy(() => import('./pages/OtherPages').then((module) => ({ default: module.Examples })));
const Quiz = lazy(() => import('./pages/Quiz'));
const AdminDashboard = lazy(() => import('./pages/Dashboards').then((module) => ({ default: module.AdminDashboard })));
const StudentProgress = lazy(() => import('./pages/Dashboards').then((module) => ({ default: module.StudentProgress })));
const TeacherDashboard = lazy(() => import('./pages/Dashboards').then((module) => ({ default: module.TeacherDashboard })));
const MaterialManager = lazy(() => import('./pages/MaterialManager'));
const QuizManager = lazy(() => import('./pages/QuizManager'));
const VerifyEmail = lazy(() => import('./pages/AuthFlows').then((module) => ({ default: module.VerifyEmail })));
const ResendVerification = lazy(() => import('./pages/AuthFlows').then((module) => ({ default: module.ResendVerification })));
const ForgotPassword = lazy(() => import('./pages/AuthFlows').then((module) => ({ default: module.ForgotPassword })));
const ResetPassword = lazy(() => import('./pages/AuthFlows').then((module) => ({ default: module.ResetPassword })));

function Guard({ children, roles }) {
  const token = localStorage.getItem('eduphys_token');
  const roleKey = roles ? roles.join('|') : '*';
  const [attempt, setAttempt] = useState(0);
  const [access, setAccess] = useState({ status: 'checking' });

  useEffect(() => {
    let active = true;
    if (!token) {
      setAccess({ status: 'unauthenticated' });
      return () => { active = false; };
    }

    setAccess({ status: 'checking' });
    api.get('/auth/me').then(({ data }) => {
      if (!active) return;
      const user = data.user;
      const allowedRoles = roleKey === '*' ? null : roleKey.split('|');
      localStorage.setItem('eduphys_role', user.role);
      localStorage.setItem('eduphys_user', JSON.stringify(user));
      window.dispatchEvent(new Event('eduphys-auth-change'));
      setAccess({
        status: allowedRoles && !allowedRoles.includes(user.role) ? 'forbidden' : 'allowed',
        role: user.role,
      });
    }).catch((error) => {
      if (!active) return;
      if (error.response?.status === 401) {
        localStorage.removeItem('eduphys_token');
        localStorage.removeItem('eduphys_role');
        localStorage.removeItem('eduphys_user');
        window.dispatchEvent(new Event('eduphys-auth-change'));
        setAccess({ status: 'unauthenticated' });
      } else {
        setAccess({ status: 'error' });
      }
    });

    return () => { active = false; };
  }, [token, roleKey, attempt]);

  if (access.status === 'checking') return <LoadingPage />;
  if (access.status === 'unauthenticated') return <Navigate to="/login" replace />;
  if (access.status === 'forbidden') {
    const home = { siswa: '/progres', guru: '/guru', admin: '/admin' }[access.role] || '/';
    return <Navigate to={home} replace />;
  }
  if (access.status === 'error') {
    return <div className="wrap page-wrap"><p className="form-error" role="alert">Sesi belum dapat diverifikasi. Periksa koneksi server lalu coba lagi.</p><button className="button button-purple" onClick={() => setAttempt((value) => value + 1)}>Coba lagi</button></div>;
  }
  return children;
}

function LoadingPage() {
  return <div className="wrap page-wrap" role="status">Memuat halaman…</div>;
}

export default function App() {
  return (
    <Shell>
      <Suspense fallback={<LoadingPage />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/materi" element={<Materials />} />
          <Route path="/materi/:topic/:materialId" element={<PublishedMaterial />} />
          <Route path="/materi/:topic" element={<LessonPage />} />
          <Route path="/simulasi" element={<SimulationPage />} />
          <Route path="/contoh" element={<Examples />} />
          <Route path="/kuis" element={<Guard roles={['siswa']}><Quiz /></Guard>} />
          <Route path="/login" element={<Auth />} />
          <Route path="/register" element={<Auth register />} />
          <Route path="/verifikasi-email" element={<VerifyEmail />} />
          <Route path="/verifikasi-ulang" element={<ResendVerification />} />
          <Route path="/lupa-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/progres" element={<Guard roles={['siswa']}><StudentProgress /></Guard>} />
          <Route path="/guru" element={<Guard roles={['guru']}><TeacherDashboard /></Guard>} />
          <Route path="/guru/materi" element={<Guard roles={['guru']}><MaterialManager /></Guard>} />
          <Route path="/guru/kuis" element={<Guard roles={['guru']}><QuizManager initialTab="quizzes" /></Guard>} />
          <Route path="/guru/soal" element={<Guard roles={['guru']}><QuizManager initialTab="questions" /></Guard>} />
          <Route path="/guru/kelas" element={<Guard roles={['guru']}><TeacherDashboard /></Guard>} />
          <Route path="/admin" element={<Guard roles={['admin']}><AdminDashboard /></Guard>} />
          <Route path="/admin/pengguna" element={<Guard roles={['admin']}><AdminDashboard /></Guard>} />
          <Route path="/admin/aktivitas" element={<Guard roles={['admin']}><AdminDashboard /></Guard>} />
          <Route path="*" element={<div className="wrap page-wrap"><h1>Halaman tidak ditemukan.</h1></div>} />
        </Routes>
      </Suspense>
    </Shell>
  );
}
