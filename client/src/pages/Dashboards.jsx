import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  ArrowRight, BookOpen, CheckCircle2, Download, GraduationCap, Plus,
  RefreshCw, Users,
} from 'lucide-react';
import api from '../lib/api';
import { PageTitle } from '../components/Layout';
import { learningTopics } from '../../../shared/learningContent.js';
import './dashboards.css';

const topicLabels = { glb: 'GLB', glbb: 'GLBB', parabola: 'Parabola' };

function ErrorMessage({ children }) {
  return children ? <p className="form-error" role="alert">{children}</p> : null;
}

function Stat({ icon: Icon, label, value, tone = '' }) {
  return <article className={`dashboard-stat ${tone}`}><Icon size={20} /><strong>{value}</strong><span>{label}</span></article>;
}

function EmptyState({ children }) {
  return <p className="dashboard-empty">{children}</p>;
}

export function StudentProgress() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [classDetail, setClassDetail] = useState(null);
  const [classLoading, setClassLoading] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const { data: result } = await api.get('/student/dashboard');
      setData(result);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Dashboard siswa tidak dapat dimuat.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function joinClass(event) {
    event.preventDefault();
    setMessage('');
    setError('');
    try {
      await api.post('/classes/join', { classCode: code });
      setCode('');
      setMessage('Berhasil bergabung dengan kelas.');
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Tidak dapat bergabung dengan kelas.');
    }
  }

  async function leaveClass(classId) {
    if (!window.confirm('Keluar dari kelas ini? Riwayat dan progres belajar tetap tersimpan.')) return;
    setError('');
    try {
      await api.delete(`/student/classes/${classId}`);
      if (selectedClassId === classId) {
        setSelectedClassId('');
        setClassDetail(null);
      }
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Tidak dapat keluar dari kelas.');
    }
  }

  async function toggleClassDetails(classId) {
    if (selectedClassId === classId) {
      setSelectedClassId('');
      setClassDetail(null);
      return;
    }
    setSelectedClassId(classId);
    setClassDetail(null);
    setClassLoading(true);
    setError('');
    try {
      const { data: result } = await api.get(`/student/classes/${classId}`);
      setClassDetail(result.item);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Informasi kelas tidak dapat dimuat.');
    } finally { setClassLoading(false); }
  }

  const summary = data?.summary;
  const user = (() => {
    try { return JSON.parse(localStorage.getItem('eduphys_user') || '{}'); } catch { return {}; }
  })();
  const displayName = typeof user.name === 'string' ? user.name.trim() : '';

  return (
    <div className="wrap page-wrap">
      <PageTitle eyebrow="DASHBOARD SISWA" title={`Hai, ${displayName || 'teman belajar'}!`} description="Progres, kelas, dan hasil kuismu tersimpan pada akunmu." />
      <ErrorMessage>{error}</ErrorMessage>
      {message && <p className="dashboard-message" role="status">{message}</p>}
      {!data ? (error ? <EmptyState>Periksa koneksi backend, lalu muat ulang dashboard.</EmptyState> : <p>Memuat data pembelajaran…</p>) : <>
        <section className="dashboard-stats dashboard-stats-four">
          <Stat icon={BookOpen} label="Materi selesai" value={`${summary.completedMaterials}/${summary.totalMaterials}`} />
          <Stat icon={RefreshCw} label="Sedang dipelajari" value={summary.inProgressMaterials} tone="stat-purple" />
          <Stat icon={CheckCircle2} label="Rata-rata nilai" value={`${summary.average}`} />
          <Stat icon={Users} label="Kelas diikuti" value={summary.totalClasses} tone="stat-purple" />
        </section>

        {data.lastOpened && <section className="dashboard-panel continue-learning-panel">
          <div><span className="eyebrow">LANJUTKAN BELAJAR</span><h2>{data.lastOpened.title}</h2><p>{topicLabels[data.lastOpened.topic] || data.lastOpened.topic}{data.lastOpened.lastSection ? ` · Bagian terakhir: ${data.lastOpened.lastSection}` : ''}</p></div>
          <Link className="button button-purple" to={`/materi/${data.lastOpened.topic}${data.lastOpened.lastSection ? `?section=${encodeURIComponent(data.lastOpened.lastSection)}` : ''}`}>Lanjutkan <ArrowRight size={15} /></Link>
        </section>}

        <section className="dashboard-panel">
          <div className="dashboard-section-heading"><div><span className="eyebrow">MATERI PEMBELAJARAN</span><h2>Progres per topik</h2></div><Link className="text-link" to="/materi">Semua materi <ArrowRight size={15} /></Link></div>
          <div className="topic-progress-grid">
            {(data.topics || []).map((topic) => {
              const details = learningTopics[topic.topic];
              const latest = (topic.materials || [])
                .filter((material) => material.lastSection)
                .sort((left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime())[0];
              const section = details?.sections.find((entry) => entry.id === latest?.lastSection);
              return <article className="topic-progress-card" key={topic.topic}>
                <div className="topic-progress-top"><span className="eyebrow">{topicLabels[topic.topic] || topic.topic}</span><b>{topic.percentage}%</b></div>
                <h3>{details?.title || topicLabels[topic.topic]}</h3>
                <div className="progress-track"><span style={{ width: `${topic.percentage}%` }} /></div>
                <p>{topic.completed} dari {topic.total} materi selesai{section ? ` · terakhir: ${section.title}` : ''}</p>
                <Link className="button button-purple" to={`/materi/${topic.topic}${latest?.lastSection ? `?section=${encodeURIComponent(latest.lastSection)}` : ''}`}>
                  {latest ? 'Lanjutkan belajar' : 'Mulai belajar'} <ArrowRight size={14} />
                </Link>
              </article>;
            })}
          </div>
        </section>

        <div className="dashboard-two-column">
          <section className="dashboard-panel">
            <div className="dashboard-section-heading"><div><span className="eyebrow">HASIL BELAJAR</span><h2>Riwayat kuis</h2></div><Link className="text-link" to="/kuis">Buka kuis <ArrowRight size={15} /></Link></div>
            {(data.attempts || []).length ? <div className="dashboard-table-wrap"><table className="dashboard-table"><thead><tr><th>Kuis</th><th>Nilai</th><th>Status</th><th>Selesai</th></tr></thead><tbody>
              {data.attempts.map((attempt) => <tr key={attempt.id}><td>{attempt.title}</td><td>{attempt.score}</td><td><span className={`status-chip ${attempt.passed ? 'is-good' : 'is-warn'}`}>{attempt.passed ? 'Lulus' : 'Belum lulus'}</span></td><td>{attempt.finishedAt ? new Date(attempt.finishedAt).toLocaleDateString('id-ID') : '—'}</td></tr>)}
            </tbody></table></div> : <EmptyState>Belum ada kuis yang dikumpulkan.</EmptyState>}
            <p className="dashboard-footnote">Nilai tertinggi <b>{summary.highest}</b> · Nilai rata-rata <b>{summary.average}</b> · {summary.passed} percobaan lulus</p>
          </section>
          <section className="dashboard-panel">
            <div className="dashboard-section-heading"><div><span className="eyebrow">AKTIVITAS</span><h2>Terbaru</h2></div></div>
            {(data.recentActivities || []).length ? <div className="activity-list">{data.recentActivities.slice(0, 7).map((activity, index) => <div className="activity-item" key={`${activity.type}-${activity.occurredAt}-${index}`}><span className="activity-dot" /><div><b>{activity.title}</b><small>{activity.detail}</small></div><time>{new Date(activity.occurredAt).toLocaleDateString('id-ID')}</time></div>)}</div> : <EmptyState>Aktivitas belajar akan muncul di sini.</EmptyState>}
          </section>
        </div>

        <section className="dashboard-panel class-panel">
          <div className="dashboard-section-heading"><div><span className="eyebrow">KELAS</span><h2>Kelas yang diikuti</h2></div></div>
          <form className="inline-form" onSubmit={joinClass}><label htmlFor="join-class-code">Bergabung dengan kode kelas</label><input id="join-class-code" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} maxLength="16" required placeholder="Contoh: 4A8F12" /><button className="button button-purple"><Plus size={15} /> Gabung</button></form>
          <div className="class-card-grid">
            {(data.classes || []).map((item) => <article className="class-card" key={item.id}><div className="class-card-heading"><Users size={18} /><span className={`status-chip ${item.isActive ? 'is-good' : 'is-muted'}`}>{item.isActive ? 'Aktif' : 'Nonaktif'}</span></div><h3>{item.name}</h3><p>{item.description || 'Kelas pembelajaran EDUPHYS'}</p><small>Guru: {item.teacherName} · Bergabung {new Date(item.joinedAt).toLocaleDateString('id-ID')}</small><button className="text-button" onClick={() => toggleClassDetails(item.id)}>{selectedClassId === item.id ? 'Tutup materi dan kuis' : 'Lihat materi dan kuis'}</button><button className="text-button" onClick={() => leaveClass(item.id)}>Keluar dari kelas</button></article>)}
          </div>
          {!data.classes?.length && <EmptyState>Kamu belum mengikuti kelas. Minta kode kelas kepada guru.</EmptyState>}
          {selectedClassId && <div className="class-resources">
            <h3>{classDetail?.name || 'Materi dan kuis kelas'}</h3>
            {classLoading && <p>Memuat materi kelas…</p>}
            {classDetail && <>
              <div><b>Materi tersedia</b>{classDetail.materials.length ? classDetail.materials.map((material) => <Link key={material.id} to={`/materi/${material.topic}`}>{material.title} <ArrowRight size={13} /></Link>) : <small>Belum ada materi terbit dari guru kelas.</small>}</div>
              <div><b>Kuis tersedia</b>{classDetail.quizzes.length ? classDetail.quizzes.map((quiz) => <Link key={quiz.id} to="/kuis">{quiz.title} · {quiz.questionCount} soal <ArrowRight size={13} /></Link>) : <small>Belum ada kuis yang diterbitkan guru kelas.</small>}</div>
            </>}
          </div>}
        </section>
      </>}
    </div>
  );
}

export function TeacherDashboard() {
  const location = useLocation();
  const managingClasses = location.pathname === '/guru/kelas';
  const [data, setData] = useState(null);
  const [classes, setClasses] = useState([]);
  const [report, setReport] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [classForm, setClassForm] = useState({ name: '', description: '' });
  const [editForm, setEditForm] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError('');
    try {
      const requests = [api.get('/teacher/dashboard'), api.get('/teacher/classes')];
      const [dashboardResponse, classResponse] = await Promise.all(requests);
      setData(dashboardResponse.data);
      setClasses(classResponse.data.items || []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Dashboard guru tidak dapat dimuat.');
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function openReport(classId) {
    setSelectedId(classId);
    setError('');
    try {
      const { data: result } = await api.get(`/teacher/classes/${classId}/report`);
      setReport(result.item);
      setEditForm({ name: result.item.class.name, description: result.item.class.description || '', isActive: result.item.class.isActive });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Laporan kelas tidak dapat dimuat.');
    }
  }

  async function createClass(event) {
    event.preventDefault();
    setError(''); setMessage('');
    try {
      await api.post('/teacher/classes', classForm);
      setClassForm({ name: '', description: '' });
      setMessage('Kelas berhasil dibuat.');
      await load();
    } catch (requestError) { setError(requestError.response?.data?.message || 'Kelas tidak dapat dibuat.'); }
  }

  async function updateClass(event) {
    event.preventDefault();
    if (!selectedId || !editForm) return;
    setError(''); setMessage('');
    try {
      await api.patch(`/teacher/classes/${selectedId}`, editForm);
      setMessage('Informasi kelas diperbarui.');
      await Promise.all([load(), openReport(selectedId)]);
    } catch (requestError) { setError(requestError.response?.data?.message || 'Kelas tidak dapat diperbarui.'); }
  }

  async function removeStudent(studentId) {
    if (!window.confirm('Keluarkan siswa dari kelas ini? Riwayat kuis dan progres tidak akan dihapus.')) return;
    try {
      await api.delete(`/teacher/classes/${selectedId}/members/${studentId}`);
      await openReport(selectedId);
      await load();
    } catch (requestError) { setError(requestError.response?.data?.message || 'Keanggotaan tidak dapat dihapus.'); }
  }

  async function exportReport() {
    if (!selectedId) return;
    setError('');
    try {
      const { data: blobData } = await api.get(`/teacher/classes/${selectedId}/report.xlsx`, { responseType: 'blob' });
      const blob = new Blob([blobData], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `eduphys-kelas-${selectedId}-laporan.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (requestError) { setError(requestError.response?.data?.message || 'Ekspor laporan gagal.'); }
  }

  if (loading) return <div className="wrap page-wrap"><p>Memuat dashboard guru…</p></div>;

  return <div className="wrap page-wrap">
    <PageTitle eyebrow={managingClasses ? 'MANAJEMEN KELAS' : 'DASHBOARD GURU'} title={managingClasses ? 'Kelas dan laporan belajar.' : 'Ruang kendali pembelajaran.'} description={managingClasses ? 'Kelola anggota, lihat progres, dan unduh laporan kelas.' : 'Pantau aktivitas siswa dan hasil pembelajaran dari kelas yang kamu kelola.'} />
    <ErrorMessage>{error}</ErrorMessage>
    {message && <p className="dashboard-message" role="status">{message}</p>}
    {!managingClasses && data && <>
      <section className="dashboard-stats dashboard-stats-four">
        <Stat icon={Users} label="Kelas dikelola" value={data.counts.classes} />
        <Stat icon={GraduationCap} label="Siswa terdaftar" value={data.counts.students} tone="stat-purple" />
        <Stat icon={BookOpen} label="Materi diterbitkan" value={data.counts.publishedMaterials} />
        <Stat icon={CheckCircle2} label="Kuis diterbitkan" value={data.counts.publishedQuizzes} tone="stat-purple" />
      </section>
      <section className="dashboard-stats dashboard-stats-three">
        <Stat icon={CheckCircle2} label="Rata-rata nilai" value={data.scores.average} />
        <Stat icon={GraduationCap} label="Kelulusan" value={`${data.scores.passPercentage}%`} tone="stat-purple" />
        <Stat icon={Users} label="Nilai tertinggi / terendah" value={`${data.scores.highest} / ${data.scores.lowest}`} />
      </section>
      <div className="dashboard-panel"><div className="dashboard-section-heading"><div><span className="eyebrow">PENGELOLAAN</span><h2>Ruang kerja guru</h2></div></div><div className="admin-grid"><Link to="/guru/materi"><BookOpen/><h3>Kelola materi</h3><p>Tambah, edit, pratinjau, dan terbitkan materi.</p><ArrowRight/></Link><Link to="/guru/kuis"><CheckCircle2/><h3>Kelola kuis</h3><p>Buat kuis dan tinjau hasil siswa.</p><ArrowRight/></Link><Link to="/guru/soal"><CheckCircle2/><h3>Bank soal</h3><p>Susun soal pilihan ganda dan numerik.</p><ArrowRight/></Link><Link to="/guru/kelas"><Users/><h3>Kelola kelas</h3><p>Buat kelas, kelola anggota dan ekspor laporan.</p><ArrowRight/></Link></div></div>
      <div className="dashboard-two-column dashboard-chart-row">
        <section className="dashboard-panel"><div className="dashboard-section-heading"><div><span className="eyebrow">EVALUASI</span><h2>Rata-rata nilai per kuis</h2></div></div>
          {data.quizComparisons.length ? <div className="dashboard-chart"><ResponsiveContainer width="100%" height={260}><BarChart data={data.quizComparisons}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="title" tick={{ fontSize: 10 }} /><YAxis domain={[0, 100]} /><Tooltip /><Bar dataKey="averageScore" name="Rata-rata" fill="#7868f4" radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer></div> : <EmptyState>Belum ada data percobaan kuis untuk kelas yang dikelola.</EmptyState>}
        </section>
        <section className="dashboard-panel"><div className="dashboard-section-heading"><div><span className="eyebrow">MATERI</span><h2>Progres penyelesaian</h2></div></div>
          {data.materialCompletion.length ? <div className="dashboard-chart"><ResponsiveContainer width="100%" height={260}><BarChart data={data.materialCompletion}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="title" tick={{ fontSize: 10 }} /><YAxis domain={[0, 100]} /><Tooltip /><Bar dataKey="completionPercentage" name="Selesai (%)" fill="#d2e844" radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer></div> : <EmptyState>Belum ada materi yang diterbitkan untuk siswa.</EmptyState>}
          {data.highestCompletion && <p className="dashboard-footnote">Tertinggi: {data.highestCompletion.title} ({data.highestCompletion.completionPercentage}%) · Terendah: {data.lowestCompletion.title} ({data.lowestCompletion.completionPercentage}%)</p>}
        </section>
      </div>
      <div className="dashboard-two-column">
        <section className="dashboard-panel"><div className="dashboard-section-heading"><div><span className="eyebrow">ANALISIS SOAL</span><h2>Paling banyak dijawab salah</h2></div></div>
          {data.hardestQuestions.length ? <div className="dashboard-table-wrap"><table className="dashboard-table"><thead><tr><th>Pertanyaan</th><th>Topik</th><th>Salah</th></tr></thead><tbody>{data.hardestQuestions.slice(0, 6).map((question) => <tr key={question.questionId}><td>{question.question}</td><td>{topicLabels[question.topic]}</td><td>{question.incorrectCount}/{question.answerCount} ({question.incorrectPercentage}%)</td></tr>)}</tbody></table></div> : <EmptyState>Belum ada jawaban kuis untuk dianalisis.</EmptyState>}
        </section>
        <section className="dashboard-panel"><div className="dashboard-section-heading"><div><span className="eyebrow">AKTIVITAS SISWA</span><h2>Terbaru</h2></div></div>
          {data.recentActivities.length ? <div className="activity-list">{data.recentActivities.slice(0, 8).map((activity, index) => <div className="activity-item" key={`${activity.type}-${activity.occurredAt}-${index}`}><span className="activity-dot" /><div><b>{activity.studentName} · {activity.title}</b><small>{activity.detail}</small></div><time>{new Date(activity.occurredAt).toLocaleDateString('id-ID')}</time></div>)}</div> : <EmptyState>Aktivitas siswa akan muncul di sini.</EmptyState>}
        </section>
      </div>
    </>}

    {managingClasses && <div className="teacher-class-layout">
      <section className="dashboard-panel"><div className="dashboard-section-heading"><div><span className="eyebrow">BUAT KELAS</span><h2>Kelas baru</h2></div></div>
        <form className="stacked-form" onSubmit={createClass}><label>Nama kelas<input required minLength="2" maxLength="120" value={classForm.name} onChange={(event) => setClassForm({ ...classForm, name: event.target.value })} /></label><label>Deskripsi<textarea rows="3" maxLength="500" value={classForm.description} onChange={(event) => setClassForm({ ...classForm, description: event.target.value })} /></label><button className="button button-purple"><Plus size={15} /> Buat kelas</button></form>
      </section>
      <section className="dashboard-panel"><div className="dashboard-section-heading"><div><span className="eyebrow">KELAS SAYA</span><h2>Pilih kelas</h2></div></div>
        <div className="teacher-class-list">{classes.map((item) => <button className={`teacher-class-item ${selectedId === item.id ? 'selected' : ''}`} key={item.id} onClick={() => openReport(item.id)}><span><b>{item.name}</b><small>{item.studentCount} siswa · kode {item.classCode}</small></span><span className={`status-chip ${item.isActive ? 'is-good' : 'is-muted'}`}>{item.isActive ? 'Aktif' : 'Nonaktif'}</span></button>)}</div>
        {!classes.length && <EmptyState>Belum ada kelas. Buat kelas untuk mulai mengelola siswa.</EmptyState>}
      </section>
      {report && editForm && <section className="dashboard-panel teacher-report-panel">
        <div className="dashboard-section-heading"><div><span className="eyebrow">LAPORAN KELAS</span><h2>{report.class.name}</h2><p>Kode bergabung: <b>{report.class.classCode}</b></p></div><button className="button button-dark" onClick={exportReport}><Download size={15} /> Ekspor Excel</button></div>
        <div className="dashboard-stats dashboard-stats-four compact-stats"><Stat icon={Users} label="Siswa" value={report.summary.students} /><Stat icon={CheckCircle2} label="Rata-rata nilai" value={report.summary.average} tone="stat-purple" /><Stat icon={GraduationCap} label="Kelulusan" value={`${report.summary.passPercentage}%`} /><Stat icon={BookOpen} label="Percobaan selesai" value={report.summary.attempts} tone="stat-purple" /></div>
        <form className="inline-edit-form" onSubmit={updateClass}><label>Nama<input required minLength="2" maxLength="120" value={editForm.name} onChange={(event) => setEditForm({ ...editForm, name: event.target.value })} /></label><label>Deskripsi<input maxLength="500" value={editForm.description} onChange={(event) => setEditForm({ ...editForm, description: event.target.value })} /></label><label>Status<select value={editForm.isActive ? 'active' : 'inactive'} onChange={(event) => setEditForm({ ...editForm, isActive: event.target.value === 'active' })}><option value="active">Aktif</option><option value="inactive">Nonaktif</option></select></label><button className="button button-purple">Simpan perubahan</button></form>
        <div className="dashboard-table-wrap"><table className="dashboard-table"><thead><tr><th>Siswa</th><th>Status</th><th>Bergabung</th><th>Materi selesai</th><th>Nilai rata-rata</th><th>Nilai tertinggi</th><th>Kelulusan</th><th></th></tr></thead><tbody>{report.students.map((student) => <tr key={student.id}><td>{student.name}<small className="table-subtext">{student.email}</small></td><td><span className={`status-chip ${student.isActive ? 'is-good' : 'is-muted'}`}>{student.isActive ? 'Aktif' : 'Keluar'}</span></td><td>{new Date(student.joinedAt).toLocaleDateString('id-ID')}</td><td>{student.completedMaterials}/{report.materialProgress.length}</td><td>{student.average}</td><td>{student.highest}</td><td>{student.passPercentage}%</td><td>{student.isActive && <button className="text-button danger-text" onClick={() => removeStudent(student.id)}>Keluarkan</button>}</td></tr>)}</tbody></table></div>
        {!report.students.length && <EmptyState>Belum ada siswa yang bergabung ke kelas ini.</EmptyState>}
        <div className="dashboard-two-column report-detail-grid"><div><h3>Progres materi</h3>{report.materialProgress.map((material) => <p key={material.id} className="report-line"><span>{material.title}</span><b>{material.completionPercentage}%</b></p>)}</div><div><h3>Percobaan kuis terbaru</h3>{report.attempts.slice(0, 8).map((attempt) => <p key={attempt.id} className="report-line"><span>{attempt.studentName} · {attempt.quizTitle}</span><b>{attempt.score}</b></p>)}</div></div>
      </section>}
    </div>}
  </div>;
}

export function AdminDashboard() {
  const location = useLocation();
  const usersPage = location.pathname === '/admin/pengguna';
  const logsPage = location.pathname === '/admin/aktivitas';
  const [dashboard, setDashboard] = useState(null);
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [filters, setFilters] = useState({ search: '', role: 'all', status: 'all' });
  const [teacherForm, setTeacherForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadDashboard = useCallback(async () => {
    try { const { data } = await api.get('/admin/dashboard'); setDashboard(data); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Ringkasan admin tidak dapat dimuat.'); }
  }, []);

  const loadUsers = useCallback(async () => {
    setError('');
    try {
      const { data } = await api.get('/admin/users', { params: filters });
      setUsers(data.items || []);
    } catch (requestError) { setError(requestError.response?.data?.message || 'Daftar pengguna tidak dapat dimuat.'); }
  }, [filters]);

  const loadLogs = useCallback(async () => {
    setError('');
    try { const { data } = await api.get('/admin/logs'); setLogs(data.items || []); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Log aktivitas tidak dapat dimuat.'); }
  }, []);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);
  useEffect(() => { if (usersPage) loadUsers(); }, [usersPage, loadUsers]);
  useEffect(() => { if (logsPage) loadLogs(); }, [logsPage, loadLogs]);

  async function updateUser(user, changes) {
    setError(''); setMessage('');
    try {
      await api.patch(`/admin/users/${user.id}`, changes);
      setMessage('Akun diperbarui.');
      await Promise.all([loadUsers(), loadDashboard()]);
    } catch (requestError) { setError(requestError.response?.data?.message || 'Akun tidak dapat diperbarui.'); }
  }

  async function createTeacher(event) {
    event.preventDefault();
    setError(''); setMessage('');
    try {
      const { data } = await api.post('/admin/users/teachers', teacherForm);
      setTeacherForm({ name: '', email: '', password: '' });
      setMessage(data.message || 'Akun guru dibuat.');
      await Promise.all([loadUsers(), loadDashboard()]);
    } catch (requestError) { setError(requestError.response?.data?.message || 'Akun guru tidak dapat dibuat.'); }
  }

  return <div className="wrap page-wrap">
    <PageTitle eyebrow={usersPage ? 'ADMINISTRASI PENGGUNA' : logsPage ? 'AUDIT SISTEM' : 'DASHBOARD ADMIN'} title={usersPage ? 'Akun dan hak akses.' : logsPage ? 'Aktivitas platform.' : 'Administrasi platform.'} description="Kelola pengguna dengan kontrol akses backend dan pantau aktivitas sistem." />
    <ErrorMessage>{error}</ErrorMessage>
    {message && <p className="dashboard-message" role="status">{message}</p>}
    <div className="admin-subnav"><Link className={!usersPage && !logsPage ? 'active' : ''} to="/admin">Ringkasan</Link><Link className={usersPage ? 'active' : ''} to="/admin/pengguna">Pengguna</Link><Link className={logsPage ? 'active' : ''} to="/admin/aktivitas">Log aktivitas</Link></div>

    {!usersPage && !logsPage && dashboard && <>
      <section className="dashboard-stats dashboard-stats-three">
        <Stat icon={Users} label="Total pengguna" value={dashboard.counts.total} />
        <Stat icon={GraduationCap} label="Siswa" value={dashboard.counts.students} tone="stat-purple" />
        <Stat icon={BookOpen} label="Guru" value={dashboard.counts.teachers} />
        <Stat icon={CheckCircle2} label="Admin" value={dashboard.counts.admins} tone="stat-purple" />
        <Stat icon={CheckCircle2} label="Akun aktif" value={dashboard.counts.active} />
        <Stat icon={RefreshCw} label="Akun nonaktif" value={dashboard.counts.inactive} tone="stat-purple" />
      </section>
      <div className="dashboard-two-column">
        <section className="dashboard-panel"><div className="dashboard-section-heading"><div><span className="eyebrow">AKTIVITAS 7 HARI</span><h2>{dashboard.activity.eventsLastWeek} aktivitas baru</h2></div></div><p>Total log sistem: {dashboard.activity.events}</p><Link className="text-link" to="/admin/aktivitas">Tinjau log aktivitas <ArrowRight size={15} /></Link></section>
        <section className="dashboard-panel"><div className="dashboard-section-heading"><div><span className="eyebrow">AKSI CEPAT</span><h2>Administrasi</h2></div></div><div className="admin-quick-links"><Link className="button button-purple" to="/admin/pengguna"><Users size={15} /> Kelola pengguna</Link><Link className="button button-dark" to="/admin/aktivitas">Lihat audit sistem</Link></div></section>
      </div>
      <section className="dashboard-panel"><div className="dashboard-section-heading"><div><span className="eyebrow">LOG TERBARU</span><h2>Aktivitas sistem</h2></div><Link className="text-link" to="/admin/aktivitas">Lihat semua <ArrowRight size={15} /></Link></div><ActivityTable items={dashboard.recent || []} /></section>
    </>}

    {usersPage && <>
      <div className="admin-user-layout">
        <section className="dashboard-panel"><div className="dashboard-section-heading"><div><span className="eyebrow">AKUN GURU</span><h2>Buat akun guru</h2></div></div><form className="stacked-form" onSubmit={createTeacher}><label>Nama<input required minLength="2" maxLength="120" value={teacherForm.name} onChange={(event) => setTeacherForm({ ...teacherForm, name: event.target.value })} /></label><label>Email<input type="email" required maxLength="190" value={teacherForm.email} onChange={(event) => setTeacherForm({ ...teacherForm, email: event.target.value })} /></label><label>Kata sandi sementara<input type="password" required minLength="8" maxLength="72" value={teacherForm.password} onChange={(event) => setTeacherForm({ ...teacherForm, password: event.target.value })} /></label><button className="button button-purple"><Plus size={15} /> Buat akun guru</button><small>Memerlukan SMTP aktif agar verifikasi akun dapat dikirim.</small></form></section>
        <section className="dashboard-panel"><div className="dashboard-section-heading"><div><span className="eyebrow">PENCARIAN</span><h2>Filter pengguna</h2></div></div><div className="filter-fields"><label>Cari nama atau email<input value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} placeholder="Ketik pencarian" /></label><label>Role<select value={filters.role} onChange={(event) => setFilters({ ...filters, role: event.target.value })}><option value="all">Semua role</option><option value="siswa">Student</option><option value="guru">Guru</option><option value="admin">Admin</option></select></label><label>Status<select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="all">Semua status</option><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option></select></label></div></section>
      </div>
      <section className="dashboard-panel"><div className="dashboard-section-heading"><div><span className="eyebrow">PENGGUNA (MAKS. 200 HASIL)</span><h2>Daftar akun</h2></div></div>
        <div className="dashboard-table-wrap"><table className="dashboard-table"><thead><tr><th>Nama / email</th><th>Role</th><th>Status</th><th>Dibuat</th><th>Login terakhir</th></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td>{user.name}<small className="table-subtext">{user.email}</small></td><td><select aria-label={`Role ${user.name}`} value={user.role} onChange={(event) => updateUser(user, { role: event.target.value })}><option value="siswa">Student</option><option value="guru">Guru</option><option value="admin">Admin</option></select></td><td><select aria-label={`Status ${user.name}`} value={user.status} onChange={(event) => updateUser(user, { status: event.target.value })}><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option></select></td><td>{new Date(user.created_at).toLocaleDateString('id-ID')}</td><td>{user.last_login ? new Date(user.last_login).toLocaleString('id-ID') : '—'}</td></tr>)}</tbody></table></div>
        {!users.length && <EmptyState>Tidak ada pengguna yang cocok dengan filter.</EmptyState>}
      </section>
    </>}

    {logsPage && <section className="dashboard-panel"><div className="dashboard-section-heading"><div><span className="eyebrow">AUDIT TRAIL</span><h2>Log aktivitas terbaru</h2></div></div><ActivityTable items={logs} /></section>}
  </div>;
}

function ActivityTable({ items }) {
  return items.length ? <div className="dashboard-table-wrap"><table className="dashboard-table"><thead><tr><th>Pengguna</th><th>Aktivitas</th><th>Detail</th><th>Waktu</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td>{item.name || 'Sistem'}</td><td>{item.activity}</td><td>{item.detail || '—'}</td><td>{new Date(item.created_at).toLocaleString('id-ID')}</td></tr>)}</tbody></table></div> : <EmptyState>Belum ada aktivitas tercatat.</EmptyState>;
}
