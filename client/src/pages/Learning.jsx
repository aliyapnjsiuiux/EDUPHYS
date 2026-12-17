import React, { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, ChevronRight, PlayCircle } from 'lucide-react';
import api from '../lib/api';
import Simulation from '../components/Simulation';
import { calculateGlb } from '../physics/glb.js';
import { calculateGlbb } from '../physics/glbb.js';
import { calculateParabola } from '../physics/parabola.js';
import { calculatePhysicsExample, formatPhysicsNumber, getPhysicsExampleSteps } from '../physics/examples.js';
import { getAdjacentLearningTopic, learningTopics, physicsExamples } from '../../../shared/learningContent.js';
import { PageTitle } from '../components/Layout';
import './learning.css';

const topicOrder = ['glb', 'glbb', 'parabola'];
const topicColors = ['lilac', 'lime', 'purple'];
const numberFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const hasStudentSession = () => Boolean(
  localStorage.getItem('eduphys_token') && localStorage.getItem('eduphys_role') === 'siswa',
);

function simulationHref(topic, values) {
  const query = new URLSearchParams({ mode: topic });
  Object.entries(values).forEach(([key, value]) => query.set(key, String(value)));
  return `/simulasi?${query.toString()}`;
}

function formatNumber(value) {
  return numberFormat.format(value);
}

export class LessonErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="wrap page-wrap">
          <PageTitle eyebrow="MATERI" title="Materi belum dapat ditampilkan." description="Terjadi masalah saat menyiapkan halaman ini. Coba muat ulang atau kembali ke daftar materi." />
          <div className="lesson-error-actions">
            <button className="button button-purple" onClick={() => window.location.reload()}>Muat ulang</button>
            <Link className="button button-plain" to="/materi">Kembali ke daftar materi</Link>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function calculateAnimationResult(topic, values) {
  if (topic === 'glb') return calculateGlb(values);
  if (topic === 'glbb') return calculateGlbb(values);
  return calculateParabola(values);
}

function LearningAnimation({ topic, values }) {
  const result = useMemo(() => calculateAnimationResult(topic, values), [topic, values]);
  const duration = topic === 'glb' ? result.t : topic === 'glbb' ? result.actualTime : result.flightTime;
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return undefined;
    if (elapsed >= duration) {
      setPlaying(false);
      return undefined;
    }
    const timer = window.setInterval(() => {
      setElapsed((time) => Math.min(duration, time + duration / 80));
    }, 50);
    return () => window.clearInterval(timer);
  }, [duration, elapsed, playing]);

  function play() {
    if (elapsed >= duration) setElapsed(0);
    setPlaying(true);
  }

  return (
    <div className="learning-animation">
      <Simulation
        mode={topic}
        glb={topic === 'glb' ? result : null}
        glbb={topic === 'glbb' ? result : null}
        parabola={topic === 'parabola' ? result : null}
        elapsed={elapsed}
      />
      <div className="learning-animation-controls">
        <button className="button button-purple" onClick={play} disabled={playing}>
          <PlayCircle size={16} /> Putar animasi
        </button>
        <button className="button button-plain" onClick={() => setPlaying(false)} disabled={!playing}>
          Jeda
        </button>
        <button className="button button-plain" onClick={() => { setPlaying(false); setElapsed(0); }}>
          Ulangi
        </button>
        <span>Waktu fisika {formatNumber(elapsed)} / {formatNumber(duration)} s</span>
      </div>
    </div>
  );
}

export function LessonMedia({ materialId, media }) {
  const [src, setSrc] = useState('');
  const [loadError, setLoadError] = useState('');
  const [captionSrc, setCaptionSrc] = useState('');

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    let trackUrl = '';
    setSrc('');
    setLoadError('');

    api.get(`/materials/${materialId}/media/${media.id}`, { responseType: 'blob' })
      .then(({ data }) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(data);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (active) setLoadError('Media tidak dapat dimuat. Periksa koneksi atau izin akses.');
      });

    if (media.type === 'video' && media.caption) {
      const caption = media.caption.replace(/\r?\n/g, ' ').replace(/-->/g, '—');
      const track = new Blob([`WEBVTT\n\n00:00:00.000 --> 00:01:00.000\n${caption}\n`], { type: 'text/vtt' });
      trackUrl = URL.createObjectURL(track);
      setCaptionSrc(trackUrl);
    } else {
      setCaptionSrc('');
    }

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (trackUrl) URL.revokeObjectURL(trackUrl);
    };
  }, [materialId, media]);

  return (
    <article className="learning-media-item">
      <h3>{media.displayName}</h3>
      {loadError && <p className="form-error" role="alert">{loadError}</p>}
      {!src && !loadError && <p className="learning-media-loading">Memuat media…</p>}
      {src && media.type === 'image' && <img src={src} alt={media.altText} />}
      {src && media.type === 'audio' && <audio src={src} controls preload="none">Browser tidak mendukung pemutar audio.</audio>}
      {src && media.type === 'video' && (
        <video src={src} controls preload="none">
          {captionSrc && <track kind="captions" src={captionSrc} srcLang="id" label="Bahasa Indonesia" default />}
          Browser tidak mendukung pemutar video.
        </video>
      )}
      {media.caption && media.type === 'audio' && <p className="learning-media-caption">Transkrip: {media.caption}</p>}
    </article>
  );
}

function TopicIllustration({ topic }) {
  if (topic === 'parabola') {
    return (
      <svg className="topic-illustration" viewBox="0 0 520 180" role="img" aria-label="Ilustrasi lintasan parabola buatan EDUPHYS">
        <path d="M30 150H495M45 165V15" stroke="#77776f" strokeWidth="2" />
        <path d="M48 145 Q175 -10 430 145" fill="none" stroke="#7868f4" strokeWidth="5" />
        <circle cx="48" cy="145" r="8" fill="#eaff61" stroke="#252525" strokeWidth="2" />
        <path d="M55 140l43-37M55 140l48 0" stroke="#bd58d9" strokeWidth="3" />
        <text x="390" y="170">x (m)</text><text x="14" y="26">y (m)</text>
      </svg>
    );
  }
  if (topic === 'glbb') {
    return (
      <svg className="topic-illustration" viewBox="0 0 520 180" role="img" aria-label="Ilustrasi benda pada lintasan lurus dengan percepatan">
        <path d="M35 128H485" stroke="#77776f" strokeWidth="3" />
        <path d="M55 128h330" stroke="#7868f4" strokeWidth="5" strokeDasharray="9 10" />
        <rect x="85" y="83" width="70" height="42" rx="12" fill="#eaff61" stroke="#252525" strokeWidth="2" />
        <circle cx="103" cy="130" r="10" fill="#252525" /><circle cx="137" cy="130" r="10" fill="#252525" />
        <path d="M185 70H370m-16-13 16 13-16 13" fill="none" stroke="#bd58d9" strokeWidth="4" />
        <text x="212" y="55">a tetap</text><text x="35" y="160">posisi (m)</text>
      </svg>
    );
  }
  return (
    <svg className="topic-illustration" viewBox="0 0 520 180" role="img" aria-label="Ilustrasi benda bergerak lurus dengan kecepatan tetap">
      <path d="M35 128H485" stroke="#77776f" strokeWidth="3" />
      <path d="M55 128H420" stroke="#7868f4" strokeWidth="5" strokeDasharray="9 10" />
      <rect x="115" y="83" width="70" height="42" rx="12" fill="#eaff61" stroke="#252525" strokeWidth="2" />
      <circle cx="133" cy="130" r="10" fill="#252525" /><circle cx="167" cy="130" r="10" fill="#252525" />
      <path d="M220 70H370m-16-13 16 13-16 13" fill="none" stroke="#bd58d9" strokeWidth="4" />
      <text x="262" y="55">v tetap</text><text x="35" y="160">posisi (m)</text>
    </svg>
  );
}

function TopicGraphs({ topic }) {
  const graphSets = {
    glb: [
      { title: 'Posisi terhadap waktu', y: 'x (m)', path: 'M24 80 L176 25', label: 'Grafik posisi waktu berupa garis lurus miring' },
      { title: 'Kecepatan terhadap waktu', y: 'v (m/s)', path: 'M24 48 H176', label: 'Grafik kecepatan waktu berupa garis horizontal' },
    ],
    glbb: [
      { title: 'Posisi terhadap waktu', y: 'x (m)', path: 'M24 80 Q95 70 176 25', label: 'Grafik posisi waktu melengkung untuk contoh percepatan positif' },
      { title: 'Kecepatan terhadap waktu', y: 'v (m/s)', path: 'M24 78 L176 25', label: 'Grafik kecepatan waktu garis lurus untuk contoh percepatan positif' },
      { title: 'Percepatan terhadap waktu', y: 'a (m/s²)', path: 'M24 48 H176', label: 'Grafik percepatan waktu horizontal karena percepatan tetap' },
    ],
    parabola: [
      { title: 'Posisi horizontal terhadap waktu', y: 'x (m)', path: 'M24 80 L176 25', label: 'Grafik posisi horizontal waktu berupa garis lurus' },
      { title: 'Posisi vertikal terhadap waktu', y: 'y (m)', path: 'M24 78 Q100 8 176 78', label: 'Grafik posisi vertikal waktu berbentuk parabola' },
      { title: 'Lintasan y terhadap x', x: 'x (m)', y: 'y (m)', path: 'M24 78 Q100 8 176 78', label: 'Grafik lintasan benda berbentuk parabola' },
    ],
  };
  return (
    <div className="topic-graphs">
      <span className="eyebrow">SKEMA KUALITATIF GRAFIK</span>
      <div className="topic-graphs-grid">
        {graphSets[topic].map((graph) => (
          <figure key={graph.title}>
            <figcaption>{graph.title}</figcaption>
            <svg viewBox="0 0 200 110" role="img" aria-label={`${graph.label}; sumbu horizontal ${graph.x || 'waktu t (s)'}, sumbu vertikal ${graph.y}`}>
              <path d="M24 12V84H184" fill="none" stroke="#77776f" strokeWidth="1.5" />
              <path d={graph.path} fill="none" stroke="#7868f4" strokeWidth="3" />
              <text x="169" y="103">{graph.x || 't (s)'}</text>
              <text x="2" y="15">{graph.y}</text>
            </svg>
          </figure>
        ))}
      </div>
      {topic === 'glbb' && <small>Skema posisi dan kecepatan ditampilkan untuk contoh a positif; bentuk grafik berubah sesuai arah dan tanda percepatan.</small>}
    </div>
  );
}

function SectionContent({ section, topic }) {
  return (
    <>
      {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      {section.bullets && <ul className="learning-bullets">{section.bullets.map((item) => <li key={item}>{item}</li>)}</ul>}
      {section.formulas && (
        <div className="learning-formula-list">
          {section.formulas.map(([label, formula]) => (
            <div className="learning-formula-row" key={label}><span>{label}</span><strong>{formula}</strong></div>
          ))}
        </div>
      )}
      {section.symbols && (
        <div className="learning-symbol-table">
          {section.symbols.map(([symbol, meaning, unit]) => (
            <div key={symbol}><b>{symbol}</b><span>{meaning}</span><small>{unit}</small></div>
          ))}
        </div>
      )}
      {section.id === 'grafik' && <TopicGraphs topic={topic} />}
    </>
  );
}

function LessonExample({ exampleId }) {
  const [showSolution, setShowSolution] = useState(false);
  const example = physicsExamples.find((item) => item.id === exampleId);
  const result = useMemo(() => (example ? calculatePhysicsExample(example) : null), [example]);
  if (!example || !result) return <p>Contoh soal belum tersedia.</p>;
  const steps = getPhysicsExampleSteps(example, result);
  const simulation = simulationHref(example.topic, example.params);

  return (
    <div className="lesson-example">
      <p>{example.description}</p>
      <h3>Diketahui</h3>
      <ul className="example-known-list">
        {example.known.map(([label, value]) => <li key={label}><span>{label}</span><b>{value}</b></li>)}
      </ul>
      <p><b>Pertanyaan:</b> {example.question}</p>
      <button className="example-toggle" aria-expanded={showSolution} onClick={() => setShowSolution((current) => !current)}>
        {showSolution ? 'Sembunyikan penyelesaian' : 'Lihat penyelesaian'}
      </button>
      {showSolution && (
        <div className="example-solution">
          <h3>Langkah penyelesaian</h3>
          <ol>{steps.map((step) => <li key={step}>{step}</li>)}</ol>
          <p className="example-simplification">Penyederhanaan model: {example.simplification}</p>
          {example.model === 'glb' && <p>Hasil jarak tempuh: {formatPhysicsNumber(result.distance)} m.</p>}
        </div>
      )}
      <Link className="button button-purple example-simulation-link" to={simulation}>Coba contoh ini di simulasi <PlayCircle size={16} /></Link>
    </div>
  );
}

export function Materials() {
  const [published, setPublished] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/materials')
      .then(({ data }) => { if (active) setPublished(data.items || []); })
      .catch(() => { if (active) setError('Materi terbit dari server belum dapat dimuat. Materi pengantar tetap tersedia di halaman topik.'); });
    return () => { active = false; };
  }, []);

  return (
    <div className="wrap page-wrap">
      <PageTitle eyebrow="RUANG BELAJAR" title="Pilih gerak yang ingin kamu pahami." description="Pelajari konsep, kenali rumus, lalu lanjutkan ke simulasi untuk menguji pemahamanmu." />
      {error && <p className="form-error learning-api-message" role="alert">{error}</p>}
      <div className="learning-list">
        {topicOrder.map((topic, index) => {
          const item = learningTopics[topic];
          const materials = published.filter((material) => material.topic === topic);
          return (
            <Link to={`/materi/${topic}`} className={`learning-row ${topicColors[index]}`} key={topic}>
              <div className="learning-index">0{index + 1}</div>
              <div className="learning-main">
                <span className="eyebrow">{item.short} / MATERI PEMBELAJARAN</span>
                <h2>{item.title}</h2>
                <p>{item.intro}</p>
                <div className="formula-chip">{item.sections.find((section) => section.id === 'persamaan')?.formulas[0][1] || 'Gerak dua dimensi'}</div>
                <small className="learning-published-count">{materials.length} materi terbit dari server</small>
              </div>
              <span className="circle-arrow"><ArrowRight /></span>
            </Link>
          );
        })}
      </div>
      {published.some((material) => material.isTeacherMaterial) && (
        <section className="published-teacher-materials" aria-labelledby="published-teacher-materials-title">
          <div className="published-teacher-heading">
            <span className="eyebrow">MATERI TERBIT DARI GURU</span>
            <h2 id="published-teacher-materials-title">Materi pembelajaran terbaru</h2>
            <p>Materi yang dipublikasikan Guru tersedia di sini untuk dibaca.</p>
          </div>
          <div className="published-teacher-material-list">
            {published.filter((material) => material.isTeacherMaterial).map((material) => {
              const summary = material.content?.trim() || 'Buka materi untuk membaca konten lengkap.';
              return (
                <Link
                  className="published-teacher-material-card"
                  to={`/materi/${material.topic}/${material.id}`}
                  key={material.id}
                >
                  <span className="eyebrow">{learningTopics[material.topic]?.short || material.topic.toUpperCase()}</span>
                  <h2>{material.title}</h2>
                  <p>{summary.length > 180 ? `${summary.slice(0, 180).trimEnd()}…` : summary}</p>
                  <span className="published-teacher-material-link">Baca materi <ArrowRight size={16} /></span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

export function PublishedMaterial() {
  const { materialId, topic } = useParams();
  const [material, setMaterial] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setMaterial(null);
    setError('');
    api.get(`/materials/${materialId}`)
      .then(({ data }) => {
        if (active) setMaterial(data.item);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Materi tidak dapat dimuat.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [materialId]);

  return (
    <div className="wrap page-wrap published-material-page">
      {loading && <p role="status">Memuat materi…</p>}
      {!loading && error && <p className="form-error" role="alert">{error}</p>}
      {!loading && material && (
        <>
          <PageTitle
            eyebrow={`MATERI GURU / ${learningTopics[material.topic]?.short || topic?.toUpperCase()}`}
            title={material.title}
            description="Materi pembelajaran yang dipublikasikan."
          />
          <article className="lesson-panel published-material-content">
            <div>{material.content}</div>
            {material.media?.length > 0 && (
              <div className="learning-media-grid">
                {material.media.map((media) => (
                  <LessonMedia key={media.id} materialId={material.id} media={media} />
                ))}
              </div>
            )}
          </article>
        </>
      )}
      <Link className="button button-plain published-material-back" to="/materi">
        <ArrowLeft size={16} /> Kembali ke materi
      </Link>
    </div>
  );
}

export function Lesson() {
  const { topic } = useParams();
  const [searchParams] = useSearchParams();
  const fallbackItem = learningTopics[topic];
  const [published, setPublished] = useState([]);
  const [serverItem, setServerItem] = useState(null);
  const [materialsLoading, setMaterialsLoading] = useState(Boolean(fallbackItem));
  const [materialError, setMaterialError] = useState('');
  const [progressError, setProgressError] = useState('');
  const [progress, setProgress] = useState(null);
  const [progressLoaded, setProgressLoaded] = useState(false);
  const [activeSection, setActiveSection] = useState('konsep');
  const queueRef = useRef(Promise.resolve());
  const lastSavedSection = useRef('');
  const isStudent = hasStudentSession();

  useEffect(() => {
    if (!fallbackItem) {
      setMaterialsLoading(false);
      return undefined;
    }
    let active = true;
    setServerItem(null);
    setMaterialError('');
    setPublished([]);
    setMaterialsLoading(true);
    api.get('/materials')
      .then(({ data }) => {
        if (!active) return;
        const materials = data.items || [];
        setPublished(materials);
        const canonical = materials.find((material) => (
          material.topic === topic && material.title === fallbackItem.canonicalTitle
        ));
        setServerItem(canonical?.learningData || null);
      })
      .catch(() => {
        if (active) setMaterialError('Materi versi server tidak dapat dimuat. Konten pengantar tetap tersedia; coba muat ulang untuk mengambil pembaruan.');
      })
      .finally(() => { if (active) setMaterialsLoading(false); });
    return () => { active = false; };
  }, [fallbackItem, topic]);

  const item = serverItem || fallbackItem;
  const topicMaterials = published.filter((material) => material.topic === topic);
  const primaryMaterial = topicMaterials.find((material) => material.title === item?.canonicalTitle) || topicMaterials[0];
  const additionalMaterials = topicMaterials.filter((material) => material.id !== primaryMaterial?.id);

  useEffect(() => {
    if (!fallbackItem || !isStudent) return undefined;
    let active = true;
    setProgressLoaded(false);
    setProgress(null);
    setProgressError('');
    lastSavedSection.current = '';
    api.get('/student/progress')
      .then(({ data }) => {
        if (!active) return;
        const saved = (data.items || []).find((entry) => entry.topic === topic);
        setProgress(saved || null);
        lastSavedSection.current = saved?.lastSection || '';
        setProgressLoaded(true);
      })
      .catch((error) => {
        if (active) {
          setProgressError(error.response?.data?.message || 'Progres belajar belum dapat dimuat.');
          setProgressLoaded(true);
        }
      });
    return () => { active = false; };
  }, [fallbackItem, isStudent, topic]);

  useEffect(() => {
    const requestedSection = searchParams.get('section');
    if (!requestedSection || !item?.sections.some((section) => section.id === requestedSection)) return undefined;
    const timer = window.setTimeout(() => {
      document.getElementById(requestedSection)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [item, searchParams]);

  const saveProgress = useCallback((sectionId, completed = false) => {
    setActiveSection(sectionId);
    if (!isStudent || !primaryMaterial?.id) return;
    if (lastSavedSection.current === sectionId && !completed) return;
    lastSavedSection.current = sectionId;
    queueRef.current = queueRef.current
      .then(() => api.put(`/student/materials/${primaryMaterial.id}/progress`, {
        lastSection: sectionId,
        isCompleted: completed,
      }))
      .then(() => {
        setProgress((current) => ({ ...current, lastSection: sectionId, isCompleted: current?.isCompleted || completed }));
        setProgressError('');
      })
      .catch((error) => setProgressError(error.response?.data?.message || 'Progres belajar gagal disimpan.'));
  }, [isStudent, primaryMaterial?.id]);

  useEffect(() => {
    if (!isStudent || !progressLoaded || progress || progressError || !primaryMaterial?.id) return;
    const firstSection = searchParams.get('section') || item?.sections[0]?.id;
    if (firstSection && item?.sections.some((section) => section.id === firstSection)) {
      saveProgress(firstSection);
    }
  }, [isStudent, item, primaryMaterial?.id, progress, progressError, progressLoaded, saveProgress, searchParams]);

  useEffect(() => {
    if (!item || !isStudent || !primaryMaterial?.id || !progressLoaded) return undefined;
    let userNavigated = false;
    const enableProgressTracking = () => { userNavigated = true; };
    const enableForKeyboard = (event) => {
      if (['ArrowDown', 'PageDown', 'Space', 'End'].includes(event.code)) enableProgressTracking();
    };
    window.addEventListener('wheel', enableProgressTracking, { passive: true });
    window.addEventListener('touchmove', enableProgressTracking, { passive: true });
    window.addEventListener('keydown', enableForKeyboard);
    const observer = new IntersectionObserver((entries) => {
      if (!userNavigated) return;
      const current = entries
        .filter((entry) => entry.isIntersecting)
        .sort((left, right) => right.intersectionRatio - left.intersectionRatio)[0];
      if (current?.target.id) saveProgress(current.target.id);
    }, { threshold: [0.2] });
    document.querySelectorAll('.learning-section').forEach((section) => observer.observe(section));
    return () => {
      observer.disconnect();
      window.removeEventListener('wheel', enableProgressTracking);
      window.removeEventListener('touchmove', enableProgressTracking);
      window.removeEventListener('keydown', enableForKeyboard);
    };
  }, [item, isStudent, primaryMaterial?.id, progressLoaded, saveProgress]);

  function resumeLearning() {
    const sectionId = progress?.lastSection;
    if (!sectionId) return;
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    saveProgress(sectionId);
  }

  if (!item) {
    return <div className="wrap page-wrap"><PageTitle eyebrow="MATERI" title="Topik tidak ditemukan." /><Link className="button button-purple" to="/materi">Kembali ke materi</Link></div>;
  }

  const allMedia = [
    ...(primaryMaterial?.media || []).map((media) => ({ materialId: primaryMaterial.id, media })),
    ...additionalMaterials.flatMap((material) => (material.media || []).map((media) => ({ materialId: material.id, media }))),
  ];
  const animationValues = item.animationCase;
  const previousTopic = getAdjacentLearningTopic(topic, -1);
  const nextTopic = getAdjacentLearningTopic(topic, 1);
  const simulationLink = simulationHref(topic, item.simulation);

  return (
    <div className="wrap page-wrap learning-page">
      <Link to="/materi" className="back-link"><ArrowLeft size={15} /> Semua materi</Link>
      <PageTitle eyebrow={`MATERI / ${item.short}`} title={item.title} description={item.intro} />
      {materialsLoading && <p className="learning-loading" role="status">Memuat materi terbaru…</p>}
      {materialError && <p className="form-error learning-api-message" role="alert">{materialError}</p>}
      <div className="learning-progress-row">
        <span><BookOpen size={16} /> {item.objectives.length} tujuan pembelajaran</span>
        {isStudent && progress?.lastSection && (
          <button className="button button-plain" onClick={resumeLearning}>Lanjutkan dari bagian terakhir</button>
        )}
        {isStudent && progress?.isCompleted && <span className="learning-completed"><CheckCircle2 size={16} /> Materi selesai</span>}
      </div>
      {progressError && <p className="form-error learning-api-message" role="alert">{progressError}</p>}

      <div className="learning-layout">
        <article className="lesson-content">
          <section className="lesson-panel learning-objectives" id="tujuan">
            <span className="eyebrow">TUJUAN PEMBELAJARAN</span>
            <ul className="check-list">{item.objectives.map((objective) => <li key={objective}><CheckCircle2 size={18} />{objective}</li>)}</ul>
          </section>

          <section className="lesson-panel learning-illustration">
            <span className="eyebrow">ILUSTRASI KONSEP</span>
            <TopicIllustration topic={topic} />
            <h2>Amati gerak, bukan hanya rumus.</h2>
            <p>Ilustrasi vektor dibuat khusus untuk EDUPHYS. Tidak menggunakan aset pihak ketiga.</p>
          </section>

          <section className="lesson-panel learning-animation-panel">
            <span className="eyebrow">ANIMASI INTERAKTIF</span>
            <h2>Gerak menggunakan perhitungan fisika</h2>
            <p>Animasi memakai modul perhitungan Tahap 3. Animasi tidak berjalan otomatis.</p>
            <LearningAnimation topic={topic} values={animationValues} />
          </section>

          {item.sections.map((section) => (
            <section className="lesson-panel learning-section" id={section.id} key={section.id}>
              <span className="eyebrow">{item.short} / KONSEP</span>
              <h2>{section.title}</h2>
              {section.exampleId ? <LessonExample exampleId={section.exampleId} /> : <SectionContent section={section} topic={topic} />}
              {isStudent && (
                <button className="learning-section-open" onClick={() => saveProgress(section.id)}>
                  Tandai bagian ini sebagai bagian terakhir
                </button>
              )}
            </section>
          ))}

          <section className="lesson-panel learning-media-panel" id="media">
            <span className="eyebrow">MEDIA PEMBELAJARAN</span>
            <h2>Media pendukung</h2>
            {allMedia.length
              ? <div className="learning-media-grid">{allMedia.map(({ materialId, media }) => <LessonMedia key={media.id} materialId={materialId} media={media} />)}</div>
              : (
                <div className="learning-media-placeholder">
                  <p>Gambar, audio, dan video khusus topik ini belum diunggah. Tamu dan siswa tetap dapat mempelajari materi teks serta animasi di atas.</p>
                  <small>Guru dapat menambahkan JPG/PNG, MP3, atau MP4 melalui dashboard pengelolaan materi. Video wajib memiliki takarir; gambar wajib memiliki teks alternatif.</small>
                </div>
              )}
          </section>

          <section className="lesson-panel learning-finish" id="selesai">
            <span className="eyebrow">RANGKUMAN</span>
            <h2>Siap mencoba?</h2>
            <p>{item.sections.find((section) => section.id === 'kesimpulan')?.paragraphs[0]}</p>
            <div className="lesson-actions">
              <Link to={simulationLink} className="button button-purple">Coba simulasi {item.short} <PlayCircle size={17} /></Link>
              {isStudent && <button className="button button-dark" onClick={() => saveProgress('kesimpulan', true)}>Tandai materi selesai <CheckCircle2 size={16} /></button>}
            </div>
          </section>

          {additionalMaterials.length > 0 && (
            <section className="lesson-panel teacher-materials">
              <span className="eyebrow">MATERI TERBIT DARI GURU</span>
              {additionalMaterials.map((material) => (
                <article key={material.id}>
                  <h2>{material.title}</h2>
                  <p>{material.content}</p>
                  {material.media?.map((media) => <LessonMedia key={media.id} materialId={material.id} media={media} />)}
                </article>
              ))}
            </section>
          )}

          <nav className="learning-prev-next" aria-label="Navigasi materi">
            {previousTopic
              ? <Link to={`/materi/${previousTopic}`}><ArrowLeft size={16} /> Materi sebelumnya</Link>
              : <span className="learning-nav-unavailable" aria-disabled="true"><ArrowLeft size={16} /> Awal materi</span>}
            {nextTopic
              ? <Link to={`/materi/${nextTopic}`}>Materi berikutnya <ArrowRight size={16} /></Link>
              : <span className="learning-nav-unavailable" aria-disabled="true">Akhir materi <ArrowRight size={16} /></span>}
          </nav>
        </article>

        <aside className="lesson-aside learning-aside">
          <div className="aside-sticky">
            <span className="eyebrow">NAVIGASI MATERI</span>
            <h3>Bagian yang dipelajari</h3>
            <nav className="learning-toc" aria-label="Bagian materi">
              {item.sections.map((section, index) => (
                <a
                  key={section.id}
                  className={activeSection === section.id ? 'active' : ''}
                  href={`#${section.id}`}
                  onClick={() => saveProgress(section.id)}
                >
                  <span>0{index + 1}</span>{section.title}
                </a>
              ))}
            </nav>
            <Link to={simulationLink} className="aside-link">Coba di simulasi <ChevronRight size={16} /></Link>
            <div className="aside-doodle">{item.short}</div>
          </div>
        </aside>
      </div>
    </div>
  );
}
