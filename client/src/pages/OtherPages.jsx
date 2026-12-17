import React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, Clock3, Download, GraduationCap, LockKeyhole, Plus, PlayCircle, Presentation, ShieldCheck, Users, ChartNoAxesCombined } from 'lucide-react';
import api from '../lib/api';
import { notifyAuthChange, PageTitle } from '../components/Layout';
import { calculatePhysicsExample, getPhysicsExampleSteps } from '../physics/examples.js';
import { physicsExamples, learningTopics } from '../../../shared/learningContent.js';
import './learning.css';
import './auth.css';

const exampleColors = ['lilac', 'lime', 'purple'];

function ExampleIllustration({ topic, title }) {
  const isParabola = topic === 'parabola';
  return (
    <svg className="example-illustration" viewBox="0 0 360 110" role="img" aria-label={`Ilustrasi buatan EDUPHYS: ${title}`}>
      <path d="M18 86H340" stroke="#6c6c65" strokeWidth="2" />
      {isParabola
        ? <path d="M42 78Q142 4 282 78" fill="none" stroke="#7868f4" strokeWidth="4" />
        : <path d="M42 78H282" stroke="#7868f4" strokeWidth="4" strokeDasharray="8 8" />}
      <rect x="68" y="52" width="38" height="25" rx="7" fill="#eaff61" stroke="#252525" strokeWidth="2" />
      <circle cx="77" cy="80" r="5" fill="#252525" /><circle cx="97" cy="80" r="5" fill="#252525" />
      <path d="M125 47H230m-10-9 10 9-10 9" fill="none" stroke="#bd58d9" strokeWidth="3" />
      <text x="15" y="104">lintasan / posisi (m)</text>
    </svg>
  );
}

function ExampleSolution({ example, result }) {
  const lines = getPhysicsExampleSteps(example, result);
  return (
    <div className="example-solution" id={`solution-${example.id}`}>
      <h3>Langkah penyelesaian</h3>
      <ol>{lines.map((line) => <li key={line}>{line}</li>)}</ol>
      <p className="example-simplification">Penyederhanaan model: {example.simplification}</p>
    </div>
  );
}

export function Examples() {
  return (
    <div className="wrap page-wrap">
      <PageTitle eyebrow="FISIKA DI SEKITAR KITA" title="Gerak ada di mana-mana." description="Enam kasus ini memakai perhitungan dari modul fisika yang sama dengan simulasi. Buka penyelesaian saat siap memeriksa jawabanmu." />
      <div className="example-grid learning-example-grid">
        {physicsExamples.map((example, index) => (
          <ExampleCard key={example.id} item={example} color={exampleColors[index % exampleColors.length]} />
        ))}
      </div>
    </div>
  );
}

function ExampleCard({ item, color }) {
  const [show, setShow] = useState(false);
  const result = useMemo(() => calculatePhysicsExample(item), [item]);
  const simulation = new URLSearchParams({ mode: item.topic });
  Object.entries(item.params).forEach(([key, value]) => simulation.set(key, String(value)));
  return (
    <article className={`example-card learning-example-card ${color}`}>
      <span className="eyebrow">CONTOH {item.topic.toUpperCase()}</span>
      <h2>{item.title}</h2>
      <ExampleIllustration topic={item.topic} title={item.title} />
      <p>{item.description}</p>
      <div className="example-known">
        <h3>Diketahui</h3>
        <ul>{item.known.map(([label, value]) => <li key={label}><span>{label}</span><b>{value}</b></li>)}</ul>
      </div>
      <p className="example-question"><b>Pertanyaan:</b> {item.question}</p>
      <button
        className="example-toggle"
        aria-expanded={show}
        aria-controls={`solution-${item.id}`}
        onClick={() => setShow((current) => !current)}
      >
        {show ? 'Sembunyikan penyelesaian' : 'Lihat penyelesaian'} <ArrowRight size={15} />
      </button>
      {show && <ExampleSolution example={item} result={result} />}
      <Link className="button button-purple example-simulation-link" to={`/simulasi?${simulation.toString()}`}>
        Coba di simulasi <PlayCircle size={16} />
      </Link>
    </article>
  );
}
const loginRoles = [
  { value: 'student', label: 'Student', description: 'Akses materi, simulasi, kuis, dan progres pembelajaran.', icon: GraduationCap },
  { value: 'teacher', label: 'Teacher', description: 'Kelola materi, soal, kuis, kelas, dan laporan pembelajaran.', icon: Presentation },
  { value: 'admin', label: 'Admin', description: 'Kelola pengguna, hak akses, dan aktivitas sistem.', icon: ShieldCheck },
];

const dashboardForRole = { siswa: '/progres', guru: '/guru', admin: '/admin' };

export function Auth({ register = false }) {
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [selectedRole, setSelectedRole] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const nav = useNavigate();

  async function submit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!register && !selectedRole) {
      setError('Pilih role sebelum masuk.');
      return;
    }

    setLoading(true);
    try {
      const payload = register ? form : { email: form.email, password: form.password, role: selectedRole };
      const response = await api.post(register ? '/auth/register' : '/auth/login', payload);
      if (!response.data.token) {
        setMessage(response.data.message || 'Periksa email untuk verifikasi akun.');
        return;
      }

      const user = response.data.user;
      const expectedRole = { student: 'siswa', teacher: 'guru', admin: 'admin' }[selectedRole];
      if (register || user.role !== expectedRole || !dashboardForRole[user.role]) {
        setError('Respons autentikasi tidak sesuai dengan role akun.');
        return;
      }

      localStorage.setItem('eduphys_token', response.data.token);
      localStorage.setItem('eduphys_role', user.role);
      localStorage.setItem('eduphys_user', JSON.stringify(user));
      notifyAuthChange();
      nav(dashboardForRole[user.role], { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Tidak dapat terhubung ke server. Pastikan backend sudah berjalan.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-wrap">
      <form className={`auth-card${register ? '' : ' auth-card-role'}`} onSubmit={submit}>
        <span className="eyebrow">EDUPHYS / ACCOUNT</span>
        <h1>{register ? 'Mulai perjalanan belajarmu.' : 'Selamat datang di EDUPHYS'}</h1>
        <p>{register ? 'Buat akun untuk menyimpan progres dan mengikuti kuis.' : 'Masuk untuk melanjutkan pembelajaranmu.'}</p>

        {!register && (
          <fieldset className="role-picker">
            <legend>Pilih role untuk masuk</legend>
            <div className="role-options">
              {loginRoles.map(({ value, label, description, icon: Icon }) => (
                <button
                  aria-pressed={selectedRole === value}
                  className={`role-option${selectedRole === value ? ' is-selected' : ''}`}
                  key={value}
                  onClick={() => { setSelectedRole(value); setError(''); }}
                  type="button"
                >
                  <Icon aria-hidden="true" size={20} />
                  <span className="role-option-title">{label}</span>
                  <span className="role-option-description">{description}</span>
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {(register || selectedRole) && (
          <>
            {register && <label htmlFor="auth-name">Nama lengkap<input id="auth-name" autoComplete="name" required maxLength="120" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Nama kamu" /></label>}
            <label htmlFor="auth-email">Email<input id="auth-email" autoComplete="email" type="email" required maxLength="190" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="nama@email.com" /></label>
            <label htmlFor="auth-password">Password<input id="auth-password" autoComplete={register ? 'new-password' : 'current-password'} type="password" minLength="8" maxLength="72" required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder="Min. 8 karakter, maks. 72 byte" /></label>
            {error && <div className="form-error" role="alert">{error}</div>}
            {message && <div role="status">{message}</div>}
            <button className="button button-purple" disabled={loading} type="submit">
              {loading ? 'Memproses…' : register ? 'Buat akun' : 'Masuk'} <ArrowRight size={16} />
            </button>
            <small>
              {register ? 'Sudah punya akun? ' : selectedRole === 'student' ? 'Belum punya akun? ' : ''}
              {(register || selectedRole === 'student') && <Link to={register ? '/login' : '/register'}>{register ? 'Masuk' : 'Daftar'}</Link>}
            </small>
            {!register && <small><Link to="/lupa-password">Lupa Password?</Link> · <Link to="/verifikasi-ulang">Kirim ulang verifikasi</Link></small>}
          </>
        )}

        {!register && error && !selectedRole && <div className="form-error" role="alert">{error}</div>}
        <div className="auth-foot"><LockKeyhole size={14} /> Kata sandi disimpan menggunakan bcrypt.</div>
      </form>
    </div>
  );
}
export function StudentProgress() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  let user = {};
  try {
    user = JSON.parse(localStorage.getItem('eduphys_user') || '{}');
  } catch {
    user = {};
  }

  useEffect(() => {
    let active = true;
    api.get('/student/progress')
      .then(({ data }) => { if (active) setItems(data.items || []); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Progres belajar belum dapat dimuat dari server.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const completed = new Set(items.filter((item) => item.isCompleted).map((item) => item.topic)).size;
  const progressByTopic = new Map();
  for (const item of items) {
    if (!progressByTopic.has(item.topic)) progressByTopic.set(item.topic, item);
  }
  const lastOpened = items[0];

  return (
    <div className="wrap page-wrap">
      <PageTitle eyebrow="DASHBOARD SISWA" title={`Hai, ${user.name || 'teman belajar'}!`} description="Progres tersimpan di akunmu dan dapat dilanjutkan dari bagian terakhir yang dibuka." />
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dashboard-stats">
        <div><BookOpen /><strong>{completed}/3</strong><small>Materi selesai</small></div>
        <div><ChartNoAxesCombined /><strong>{lastOpened ? learningTopics[lastOpened.topic]?.short || '—' : '—'}</strong><small>Materi terakhir dibuka</small></div>
        <div><CheckCircle2 /><strong>{items.length}</strong><small>Materi tersimpan</small></div>
      </div>
      <section className="dashboard-panel">
        <h2>Materi belajarmu</h2>
        {loading && <p>Memuat progres dari server…</p>}
        <div className="student-material-progress">
          {Object.values(learningTopics).map((topic) => {
            const progress = progressByTopic.get(topic.topic);
            const section = topic.sections.find((entry) => entry.id === progress?.lastSection);
            const href = `/materi/${topic.topic}${progress?.lastSection ? `?section=${encodeURIComponent(progress.lastSection)}` : ''}`;
            return (
              <article key={topic.topic}>
                <span className="eyebrow">{topic.short}</span>
                <h3>{topic.title}</h3>
                <p>{progress?.isCompleted ? 'Selesai' : section ? `Terakhir dibuka: ${section.title}` : 'Belum ada progres tersimpan.'}</p>
                <Link className="button button-purple" to={href}>{progress ? 'Lanjutkan belajar' : 'Mulai belajar'} <ArrowRight size={15} /></Link>
              </article>
            );
          })}
        </div>
        <p><Link className="text-link" to="/materi">Jelajahi semua materi <ArrowRight size={15} /></Link></p>
      </section>
    </div>
  );
}
export function TeacherDashboard(){return <div className="wrap page-wrap"><PageTitle eyebrow="DASHBOARD GURU" title="Ruang kendali pembelajaran." description="Kelola konten, bank soal, kelas, dan pantau hasil belajar siswa."/><div className="dashboard-stats"><div><BookOpen/><strong>3</strong><small>Topik materi awal</small></div><div><Users/><strong>—</strong><small>Anggota kelas</small></div><div><ChartNoAxesCombined/><strong>—</strong><small>Rata-rata nilai</small></div></div><div className="admin-grid"><Link to="/guru/materi"><BookOpen/><h3>Kelola materi</h3><p>Tambah, edit, pratinjau, dan terbitkan materi.</p><ArrowRight/></Link><Link to="/guru/kuis"><CheckCircle2/><h3>Kelola kuis</h3><p>Buat kuis, atur evaluasi, dan tinjau hasil siswa.</p><ArrowRight/></Link><Link to="/guru/soal"><CheckCircle2/><h3>Bank soal</h3><p>Susun soal pilihan ganda dan numerik beserta pembahasannya.</p><ArrowRight/></Link><Link to="/guru/kelas"><Users/><h3>Kelola kelas</h3><p>Buat kelas dan pantau progres siswa.</p><ArrowRight/></Link></div></div>}
export function AdminDashboard(){return <div className="wrap page-wrap"><PageTitle eyebrow="DASHBOARD ADMIN" title="Administrasi platform." description="Kelola akun, hak akses, dan aktivitas sistem."/><div className="admin-grid"><Link to="/admin/pengguna"><Users/><h3>Pengelolaan pengguna</h3><p>Lihat akun dan ubah peran pengguna.</p><ArrowRight/></Link><Link to="/admin/aktivitas"><ChartNoAxesCombined/><h3>Log aktivitas</h3><p>Audit aktivitas dan perubahan data.</p><ArrowRight/></Link></div></div>}
export function ContentManager({type='materi'}){const [items,setItems]=useState([]);const [title,setTitle]=useState('');const [body,setBody]=useState('');const [options,setOptions]=useState(['','','','']);const [correctOption,setCorrectOption]=useState(0);const [message,setMessage]=useState('');const endpoint=type==='materi'?'/teacher/materials':'/teacher/questions';useEffect(()=>{api.get(endpoint).then(r=>setItems(r.data.items||[])).catch(()=>setMessage('Login dengan akun guru untuk mengakses data ini.'))},[endpoint]);async function save(e){e.preventDefault();try{const payload={title,content:body,topic:'glb'};if(type==='soal')Object.assign(payload,{options,correctOption});await api.post(endpoint,payload);setMessage('Data berhasil disimpan.');setTitle('');setBody('');setOptions(['','','','']);setCorrectOption(0);const r=await api.get(endpoint);setItems(r.data.items||[])}catch(e){setMessage(e.response?.data?.message||'Gagal menyimpan data.')}}return <div className="wrap page-wrap"><PageTitle eyebrow="PENGELOLAAN GURU" title={type==='materi'?'Kelola materi':'Kelola bank soal'} description="Konten tersimpan di database dan dikelola oleh guru yang membuatnya."/><div className="manager-layout"><form className="manager-form" onSubmit={save}><h2>{type==='materi'?'Tambah materi':'Tambah soal'}</h2><label>Judul<input required maxLength="200" value={title} onChange={e=>setTitle(e.target.value)}/></label><label>{type==='materi'?'Isi materi / penjelasan':'Pertanyaan dan pembahasan'}<textarea required rows="7" value={body} onChange={e=>setBody(e.target.value)}/></label>{type==='soal'&&<>{options.map((option,index)=><label key={index}>Pilihan {String.fromCharCode(65+index)}<input required maxLength="500" value={option} onChange={e=>setOptions(options.map((value,i)=>i===index?e.target.value:value))}/></label>)}<label>Kunci jawaban<select value={correctOption} onChange={e=>setCorrectOption(Number(e.target.value))}><option value={0}>Pilihan A</option><option value={1}>Pilihan B</option><option value={2}>Pilihan C</option><option value={3}>Pilihan D</option></select></label></>}<button className="button button-purple"><Plus size={16}/> Simpan</button>{message&&<p role="status">{message}</p>}</form><div className="manager-list"><h2>Data tersimpan</h2>{items.length?items.map(x=><div className="manager-item" key={x.id}><b>{x.title||x.question}</b><small>{x.topic||'Konten pembelajaran'}</small></div>):<p>Belum ada data yang ditampilkan.</p>}</div></div></div>}
