import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Clock3, LockKeyhole } from 'lucide-react';
import api from '../lib/api';
import { PageTitle } from '../components/Layout';
import './quiz.css';

const topicLabels = { glb: 'GLB', glbb: 'GLBB', parabola: 'Gerak parabola', campuran: 'Campuran' };

function formatTime(seconds) {
  const safeSeconds = Math.max(0, seconds || 0);
  return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, '0')}`;
}

export default function Quiz() {
  const [quizzes, setQuizzes] = useState([]);
  const [history, setHistory] = useState([]);
  const [selectedQuiz, setSelectedQuiz] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [index, setIndex] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const countdownTimer = useRef(null);
  const autosaveTimer = useRef(null);
  const answersRef = useRef({});
  const attemptRef = useRef(null);
  const submitRef = useRef(null);
  const authenticated = Boolean(localStorage.getItem('eduphys_token'));

  const refresh = useCallback(async () => {
    const [quizResponse, historyResponse] = await Promise.all([
      api.get('/quizzes'),
      api.get('/student/attempts'),
    ]);
    setQuizzes(quizResponse.data.items || []);
    setHistory(historyResponse.data.items || []);
  }, []);

  useEffect(() => {
    if (!authenticated) {
      setLoading(false);
      return undefined;
    }
    let active = true;
    Promise.all([api.get('/quizzes'), api.get('/student/attempts')])
      .then(([quizResponse, historyResponse]) => {
        if (!active) return;
        setQuizzes(quizResponse.data.items || []);
        setHistory(historyResponse.data.items || []);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Kuis belum dapat dimuat dari server.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [authenticated]);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    attemptRef.current = attempt;
  }, [attempt]);

  const finishExpired = useCallback((completed) => {
    if (completed) {
      setResult(completed);
      setAttempt(null);
      setConfirmSubmit(false);
      refresh().catch((refreshError) => {
        setError(refreshError.response?.data?.message || 'Kuis terkumpul otomatis, tetapi riwayat belum dapat diperbarui.');
      });
    }
  }, [refresh]);

  const submitQuiz = useCallback(async (automatic = false) => {
    const currentAttempt = attemptRef.current;
    if (!currentAttempt || submitting.current || result) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    try {
      const { data } = await api.post(
        `/quizzes/${currentAttempt.quizId}/attempts/${currentAttempt.attemptId}/submit`,
        { answers: answersRef.current },
      );
      setResult(data);
      setAttempt(null);
      setConfirmSubmit(false);
      refresh().catch((refreshError) => {
        setError(refreshError.response?.data?.message || 'Jawaban terkumpul, tetapi daftar riwayat belum dapat diperbarui.');
      });
    } catch (requestError) {
      const completed = requestError.response?.data?.result;
      if (completed) {
        finishExpired(completed);
      } else if (requestError.response?.status === 409) {
        try {
          const response = await api.get(`/student/attempts/${currentAttempt.attemptId}`);
          setResult(response.data.item);
          setAttempt(null);
          await refresh();
        } catch (loadError) {
          setError(loadError.response?.data?.message || requestError.response?.data?.message || 'Hasil kuis belum dapat dimuat.');
        }
      } else {
        setError(requestError.response?.data?.message || 'Jawaban belum dapat dikirim.');
      }
    } finally {
      submitting.current = false;
      setBusy(false);
      if (automatic) setConfirmSubmit(false);
    }
  }, [finishExpired, refresh, result]);

  useEffect(() => {
    submitRef.current = submitQuiz;
  }, [submitQuiz]);

  useEffect(() => {
    if (!attempt) return undefined;
    const deadline = Date.now() + Math.max(0, attempt.remainingSeconds) * 1000;
    const updateTime = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSeconds(remaining);
      if (remaining === 0) submitRef.current?.(true);
    };
    updateTime();
    countdownTimer.current = window.setInterval(updateTime, 250);
    return () => {
      if (countdownTimer.current) window.clearInterval(countdownTimer.current);
      countdownTimer.current = null;
    };
  }, [attempt?.attemptId]);

  const startQuiz = async (quiz) => {
    setBusy(true);
    setError('');
    setResult(null);
    setSelectedQuiz(null);
    try {
      const { data } = await api.post(`/quizzes/${quiz.id}/start`);
      setAttempt({
        attemptId: data.attemptId,
        quizId: quiz.id,
        title: data.title,
        questions: data.questions || [],
        remainingSeconds: Number(data.remainingSeconds),
      });
      setAnswers(data.answers || {});
      answersRef.current = data.answers || {};
      setIndex(0);
    } catch (requestError) {
      if (requestError.response?.data?.result) {
        setResult(requestError.response.data.result);
        await refresh();
      } else {
        setError(requestError.response?.data?.message || 'Kuis tidak dapat dimulai.');
      }
    } finally {
      setBusy(false);
    }
  };

  const updateAnswer = (questionId, value) => {
    const next = { ...answersRef.current, [questionId]: value };
    answersRef.current = next;
    setAnswers(next);
    if (!attempt) return;
    if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    autosaveTimer.current = window.setTimeout(async () => {
      try {
        const { data } = await api.put(
          `/quizzes/${attempt.quizId}/attempts/${attempt.attemptId}/answers`,
          { answers: next },
        );
        setSeconds(Number(data.remainingSeconds));
      } catch (requestError) {
        if (requestError.response?.data?.result) finishExpired(requestError.response.data.result);
        else setError(requestError.response?.data?.message || 'Jawaban belum tersimpan otomatis.');
      }
    }, 350);
  };

  const openResult = async (item) => {
    if (!item.finishedAt) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.get(`/student/attempts/${item.id}`);
      setResult(data.item);
      setSelectedQuiz(null);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Hasil kuis belum dapat dimuat.');
    } finally {
      setBusy(false);
    }
  };

  const currentQuestion = attempt?.questions[index];
  const pageTitle = (
    <PageTitle
      eyebrow="UJI PEMAHAMAN"
      title="Seberapa paham kamu?"
      description="Jawaban disimpan dan dinilai oleh server. Kunci jawaban dan pembahasan hanya tersedia setelah kuis dikumpulkan."
    />
  );

  if (!authenticated) {
    return (
      <div className="wrap page-wrap">
        {pageTitle}
        <div className="quiz-shell">
          <LockKeyhole />
          <h2>Kuis khusus siswa</h2>
          <p>Masuk dengan akun siswa terverifikasi untuk mengikuti kuis.</p>
          <Link className="button button-purple" to="/login">Masuk <ArrowRight size={16} /></Link>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap page-wrap">
      {pageTitle}
      {error && <div className="quiz-alert" role="alert">{error}</div>}
      {loading && <div className="quiz-shell" role="status">Memuat kuis…</div>}

      {!loading && result && (
        <section className="quiz-result">
          <span className="eyebrow">HASIL KUIS · {result.title}</span>
          <h2>{Number(result.score).toFixed(2)}<small>/100</small></h2>
          <p>{result.passed ? 'Tuntas!' : 'Belum tuntas.'} Jawaban benar {result.correct}, salah {result.total - result.correct} dari {result.total} soal.</p>
          <p className="quiz-result-meta">Waktu pengerjaan: {formatTime(result.durationSeconds)} · Nilai minimum: {result.passingScore ?? 75}</p>
          <div className="quiz-review">
            {result.review?.map((item, position) => (
              <article key={item.id}>
                <b>{position + 1}. {item.q}</b>
                <p className={item.isCorrect ? 'correct' : 'incorrect'}>
                  {item.isCorrect ? 'Jawaban benar' : 'Jawaban belum tepat'} — {item.correctAnswer?.text ?? item.correctAnswer?.value ?? '—'}
                </p>
                <small>Jawabanmu: {item.answer ?? 'Tidak dijawab'}</small>
                {item.explanation && <p className="quiz-explanation">{item.explanation}</p>}
              </article>
            ))}
          </div>
          <button className="button button-purple" onClick={() => { setResult(null); setSelectedQuiz(null); }}>
            Kembali ke daftar kuis
          </button>
        </section>
      )}

      {!loading && !result && attempt && currentQuestion && (
        <section className="quiz-shell">
          <div className="quiz-top">
            <div><span className="eyebrow">{attempt.title}</span><p className="quiz-number">Soal {index + 1} dari {attempt.questions.length}</p></div>
            <span className={`timer ${seconds < 60 ? 'timer-urgent' : ''}`}><Clock3 size={16} /> {formatTime(seconds)}</span>
          </div>
          <div className="quiz-progress"><span style={{ width: `${((index + 1) / attempt.questions.length) * 100}%` }} /></div>
          <nav className="quiz-question-nav" aria-label="Navigasi soal">
            {attempt.questions.map((question, questionIndex) => (
              <button
                type="button"
                key={question.id}
                className={`${index === questionIndex ? 'current' : ''} ${answers[question.id] !== undefined && answers[question.id] !== '' ? 'answered' : ''}`}
                aria-label={`Soal ${questionIndex + 1}${answers[question.id] !== undefined && answers[question.id] !== '' ? ', sudah dijawab' : ', belum dijawab'}`}
                aria-current={index === questionIndex ? 'step' : undefined}
                onClick={() => setIndex(questionIndex)}
              >
                {questionIndex + 1}
              </button>
            ))}
          </nav>
          <div className="quiz-question">
            <span className="eyebrow">PERTANYAAN {index + 1}</span>
            <h2>{currentQuestion.q}</h2>
            {currentQuestion.type === 'pilihan_ganda' ? (
              <div className="quiz-options">
                {currentQuestion.opts.map((option, optionIndex) => (
                  <button
                    type="button"
                    key={`${currentQuestion.id}-${optionIndex}`}
                    className={String(answers[currentQuestion.id]) === String(optionIndex) ? 'selected' : ''}
                    aria-pressed={String(answers[currentQuestion.id]) === String(optionIndex)}
                    onClick={() => updateAnswer(currentQuestion.id, String(optionIndex))}
                  >
                    <span>{String.fromCharCode(65 + optionIndex)}</span>{option}
                  </button>
                ))}
              </div>
            ) : (
              <label className="quiz-answer">
                Jawaban angka
                <input
                  inputMode="decimal"
                  value={answers[currentQuestion.id] ?? ''}
                  onChange={(event) => updateAnswer(currentQuestion.id, event.target.value)}
                  placeholder="Gunakan titik atau koma untuk desimal"
                />
              </label>
            )}
          </div>
          <div className="quiz-bottom">
            <button type="button" className="button button-plain" disabled={index === 0} onClick={() => setIndex((value) => value - 1)}>
              <ArrowLeft size={16} /> Sebelumnya
            </button>
            {index < attempt.questions.length - 1 && (
              <button type="button" className="button button-purple" onClick={() => setIndex((value) => value + 1)}>
                Berikutnya <ArrowRight size={16} />
              </button>
            )}
            <button type="button" className="button button-dark" disabled={busy} onClick={() => setConfirmSubmit(true)}>
              Akhiri kuis
            </button>
          </div>
        </section>
      )}

      {!loading && !result && !attempt && selectedQuiz && (
        <section className="quiz-shell quiz-detail">
          <button type="button" className="quiz-back" onClick={() => setSelectedQuiz(null)}><ArrowLeft size={15} /> Daftar kuis</button>
          <span className="eyebrow">{topicLabels[selectedQuiz.topic] || selectedQuiz.topic}</span>
          <h2>{selectedQuiz.title}</h2>
          <div className="quiz-detail-stats">
            <div><b>{selectedQuiz.questionCount}</b><small>soal</small></div>
            <div><b>{Math.ceil(selectedQuiz.timeLimitSeconds / 60)} menit</b><small>durasi</small></div>
            <div><b>{selectedQuiz.attemptsRemaining}/{selectedQuiz.attemptsAllowed}</b><small>percobaan tersisa</small></div>
            <div><b>{selectedQuiz.passingScore}</b><small>nilai minimum</small></div>
          </div>
          <p>Jawaban akan tersimpan otomatis. Jika halaman dimuat ulang, kamu dapat melanjutkan percobaan aktif dengan sisa waktu dari server.</p>
          {!!selectedQuiz.relatedMaterials?.length && (
            <div className="quiz-related-materials">
              <b>Materi terkait</b>
              {selectedQuiz.relatedMaterials.map((material) => (
                <Link key={material.id} to={`/materi/${material.topic}`}>{material.title} <ArrowRight size={14} /></Link>
              ))}
            </div>
          )}
          <button
            className="button button-purple"
            disabled={busy || (!selectedQuiz.activeAttemptId && selectedQuiz.attemptsRemaining <= 0)}
            onClick={() => startQuiz(selectedQuiz)}
          >
            {busy ? 'Membuka kuis…' : selectedQuiz.activeAttemptId ? 'Lanjutkan kuis' : 'Mulai kuis'} <ArrowRight size={16} />
          </button>
        </section>
      )}

      {!loading && !result && !attempt && !selectedQuiz && (
        <div className="quiz-dashboard">
          <section>
            <div className="quiz-section-heading"><div><span className="eyebrow">TERSEDIA UNTUKMU</span><h2>Daftar kuis</h2></div></div>
            {quizzes.length ? (
              <div className="quiz-list">
                {quizzes.map((quiz) => (
                  <article className="quiz-list-card" key={quiz.id}>
                    <span className="eyebrow">{topicLabels[quiz.topic] || quiz.topic}</span>
                    <h3>{quiz.title}</h3>
                    <p>{quiz.questionCount} soal · {Math.ceil(quiz.timeLimitSeconds / 60)} menit · nilai minimum {quiz.passingScore}</p>
                    <div className="quiz-list-bottom">
                      <small>{quiz.activeAttemptId ? `Sedang berjalan · ${formatTime(quiz.remainingSeconds)}` : `${quiz.attemptsRemaining} dari ${quiz.attemptsAllowed} percobaan tersisa`}</small>
                      <button className="button button-purple" onClick={() => setSelectedQuiz(quiz)}>{quiz.activeAttemptId ? 'Lanjutkan' : 'Lihat kuis'} <ArrowRight size={15} /></button>
                    </div>
                  </article>
                ))}
              </div>
            ) : <div className="quiz-empty">Belum ada kuis yang diterbitkan.</div>}
          </section>
          <section className="quiz-history">
            <div className="quiz-section-heading"><div><span className="eyebrow">AKTIVITAS BELAJAR</span><h2>Riwayat percobaan</h2></div></div>
            {history.length ? history.map((item) => (
              <article className="quiz-history-item" key={item.id}>
                <div><b>{item.title}</b><small>{item.finishedAt ? `Nilai ${item.score} · ${item.passed ? 'Tuntas' : 'Belum tuntas'}` : 'Percobaan masih berlangsung'}</small></div>
                {item.finishedAt
                  ? <button className="quiz-history-link" disabled={busy} onClick={() => openResult(item)}>Lihat hasil <ArrowRight size={14} /></button>
                  : <span className="quiz-in-progress"><Clock3 size={14} /> Aktif</span>}
              </article>
            )) : <div className="quiz-empty">Riwayat kuismu akan muncul di sini.</div>}
          </section>
        </div>
      )}

      {confirmSubmit && attempt && (
        <div className="quiz-modal-backdrop" role="presentation">
          <section className="quiz-confirm" role="dialog" aria-modal="true" aria-labelledby="quiz-confirm-title">
            <CheckCircle2 size={26} />
            <h2 id="quiz-confirm-title">Kumpulkan jawaban?</h2>
            <p>{attempt.questions.length - Object.values(answers).filter((value) => value !== '' && value !== null && value !== undefined).length} soal belum dijawab. Setelah dikumpulkan, jawaban tidak dapat diubah.</p>
            <div><button className="button button-plain" onClick={() => setConfirmSubmit(false)}>Lanjut mengerjakan</button><button className="button button-dark" disabled={busy} onClick={() => submitQuiz(false)}>{busy ? 'Mengirim…' : 'Kumpulkan sekarang'}</button></div>
          </section>
        </div>
      )}
    </div>
  );
}
