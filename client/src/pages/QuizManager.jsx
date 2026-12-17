import React, { useEffect, useMemo, useState } from 'react';
import { Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import api from '../lib/api';
import { PageTitle } from '../components/Layout';
import './quiz.css';

const blankQuestion = {
  title: '',
  content: '',
  topic: 'glb',
  questionType: 'pilihan_ganda',
  options: ['', '', '', ''],
  correctOption: 0,
  numericAnswer: '',
  tolerancePercent: 1,
};

const blankQuiz = {
  title: '',
  topic: 'campuran',
  timeLimitSeconds: 600,
  attemptsAllowed: 3,
  passingScore: 75,
  shuffleQuestions: true,
  isPublished: false,
  questionIds: [],
};

export default function QuizManager({ initialTab = 'quizzes' }) {
  const [tab, setTab] = useState(initialTab);
  const [questions, setQuestions] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [questionForm, setQuestionForm] = useState(blankQuestion);
  const [quizForm, setQuizForm] = useState(blankQuiz);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [editingQuiz, setEditingQuiz] = useState(null);
  const [previewQuiz, setPreviewQuiz] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  async function load() {
    const [questionResponse, quizResponse] = await Promise.all([
      api.get('/teacher/questions'),
      api.get('/teacher/quizzes'),
    ]);
    setQuestions(questionResponse.data.items || []);
    setQuizzes(quizResponse.data.items || []);
  }

  useEffect(() => {
    let active = true;
    load()
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Data pengelolaan kuis belum dapat dimuat.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const previewQuestions = useMemo(() => {
    if (!previewQuiz) return [];
    return previewQuiz.questionIds
      .map((id) => questions.find((question) => question.id === String(id)))
      .filter(Boolean);
  }, [previewQuiz, questions]);

  const resetQuestionForm = () => {
    setEditingQuestion(null);
    setQuestionForm(blankQuestion);
  };

  const resetQuizForm = () => {
    setEditingQuiz(null);
    setQuizForm(blankQuiz);
    setPreviewQuiz(null);
  };

  async function saveQuestion(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const payload = {
        ...questionForm,
        correctOption: Number(questionForm.correctOption),
        tolerancePercent: Number(questionForm.tolerancePercent),
      };
      if (editingQuestion) await api.patch(`/teacher/questions/${editingQuestion}`, payload);
      else await api.post('/teacher/questions', payload);
      setMessage(editingQuestion ? 'Soal berhasil diperbarui.' : 'Soal berhasil ditambahkan.');
      resetQuestionForm();
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Soal belum dapat disimpan.');
    } finally {
      setBusy(false);
    }
  }

  function editQuestion(question) {
    setEditingQuestion(question.id);
    setQuestionForm({
      title: question.title,
      content: question.content,
      topic: question.topic,
      questionType: question.questionType,
      options: [...question.options],
      correctOption: question.correctOption,
      numericAnswer: question.numericAnswer,
      tolerancePercent: question.tolerancePercent,
    });
    setTab('questions');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function deleteQuestion(question) {
    if (!window.confirm(`Nonaktifkan soal "${question.title}"? Kuis terkait akan disimpan sebagai draf.`)) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { data } = await api.delete(`/teacher/questions/${question.id}`);
      setMessage(data.message);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Soal belum dapat dinonaktifkan.');
    } finally {
      setBusy(false);
    }
  }

  async function saveQuiz(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const payload = {
        ...quizForm,
        timeLimitSeconds: Number(quizForm.timeLimitSeconds),
        attemptsAllowed: Number(quizForm.attemptsAllowed),
        passingScore: Number(quizForm.passingScore),
        questionIds: quizForm.questionIds,
      };
      if (editingQuiz) {
        await api.patch(`/teacher/quizzes/${editingQuiz}`, payload);
        setMessage(quizForm.isPublished ? 'Kuis diterbitkan dan dapat diakses siswa.' : 'Perubahan kuis tersimpan sebagai draf.');
      } else {
        const { data } = await api.post('/teacher/quizzes', payload);
        setEditingQuiz(data.id);
        setQuizForm((current) => ({ ...current, isPublished: false }));
        setMessage('Kuis tersimpan sebagai draf. Periksa pratinjau sebelum menerbitkan.');
      }
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Kuis belum dapat disimpan.');
    } finally {
      setBusy(false);
    }
  }

  function editQuiz(quiz) {
    setEditingQuiz(quiz.id);
    setQuizForm({
      title: quiz.title,
      topic: quiz.topic,
      timeLimitSeconds: quiz.timeLimitSeconds,
      attemptsAllowed: quiz.attemptsAllowed,
      passingScore: quiz.passingScore,
      shuffleQuestions: quiz.shuffleQuestions,
      isPublished: quiz.isPublished,
      questionIds: [...quiz.questionIds],
    });
    setPreviewQuiz(quiz);
    setTab('quizzes');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function disableQuiz(quiz) {
    if (!window.confirm(`Nonaktifkan kuis "${quiz.title}"? Riwayat dan nilai siswa akan tetap tersimpan.`)) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { data } = await api.delete(`/teacher/quizzes/${quiz.id}`);
      setMessage(data.message);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Kuis belum dapat dinonaktifkan.');
    } finally {
      setBusy(false);
    }
  }

  const setQuestionField = (field, value) => setQuestionForm((current) => ({ ...current, [field]: value }));
  const setQuizField = (field, value) => setQuizForm((current) => ({ ...current, [field]: value }));
  const toggleQuestion = (questionId) => {
    setQuizForm((current) => ({
      ...current,
      questionIds: current.questionIds.includes(questionId)
        ? current.questionIds.filter((id) => id !== questionId)
        : [...current.questionIds, questionId],
    }));
  };

  return (
    <div className="wrap page-wrap">
      <PageTitle eyebrow="PENGELOLAAN GURU" title="Kuis dan evaluasi." description="Susun bank soal, atur percobaan dan durasi, lalu pratinjau sebelum menerbitkan kuis kepada siswa." />
      <div className="teacher-quiz-tabs" role="tablist" aria-label="Pengelolaan kuis">
        <button className={tab === 'quizzes' ? 'active' : ''} onClick={() => setTab('quizzes')} role="tab" aria-selected={tab === 'quizzes'}>Kuis</button>
        <button className={tab === 'questions' ? 'active' : ''} onClick={() => setTab('questions')} role="tab" aria-selected={tab === 'questions'}>Bank soal</button>
      </div>
      {error && <div className="quiz-alert" role="alert">{error}</div>}
      {message && <div className="quiz-manager-message" role="status">{message}</div>}
      {loading && <div className="quiz-empty" role="status">Memuat kuis dan bank soal…</div>}

      {!loading && tab === 'questions' && (
        <div className="teacher-quiz-layout">
          <form className="manager-form teacher-quiz-form" onSubmit={saveQuestion}>
            <h2>{editingQuestion ? 'Ubah soal' : 'Tambah soal'}</h2>
            <label>Judul / teks soal<input required maxLength="200" value={questionForm.title} onChange={(event) => setQuestionField('title', event.target.value)} /></label>
            <label>Pembahasan<textarea required rows="4" maxLength="20000" value={questionForm.content} onChange={(event) => setQuestionField('content', event.target.value)} /></label>
            <label>Topik
              <select value={questionForm.topic} onChange={(event) => setQuestionField('topic', event.target.value)}>
                <option value="glb">GLB</option><option value="glbb">GLBB</option><option value="parabola">Gerak parabola</option>
              </select>
            </label>
            <label>Jenis soal
              <select value={questionForm.questionType} onChange={(event) => setQuestionField('questionType', event.target.value)}>
                <option value="pilihan_ganda">Pilihan ganda</option><option value="isian_angka">Isian angka</option>
              </select>
            </label>
            {questionForm.questionType === 'pilihan_ganda' ? (
              <>
                <div className="teacher-quiz-options">
                  {questionForm.options.map((option, optionIndex) => (
                    <label key={optionIndex}>Pilihan {String.fromCharCode(65 + optionIndex)}
                      <input required maxLength="500" value={option} onChange={(event) => setQuestionField('options', questionForm.options.map((value, index) => index === optionIndex ? event.target.value : value))} />
                    </label>
                  ))}
                </div>
                <label>Kunci jawaban
                  <select value={questionForm.correctOption} onChange={(event) => setQuestionField('correctOption', Number(event.target.value))}>
                    {questionForm.options.map((_, optionIndex) => <option key={optionIndex} value={optionIndex}>Pilihan {String.fromCharCode(65 + optionIndex)}</option>)}
                  </select>
                </label>
              </>
            ) : (
              <>
                <label>Jawaban numerik<input required inputMode="decimal" value={questionForm.numericAnswer} onChange={(event) => setQuestionField('numericAnswer', event.target.value)} placeholder="Contoh: 9,8" /></label>
                <label>Toleransi (%)<input required type="number" min="0" max="100" step="0.01" value={questionForm.tolerancePercent} onChange={(event) => setQuestionField('tolerancePercent', event.target.value)} /></label>
              </>
            )}
            <div className="teacher-quiz-actions">
              <button className="button button-purple" disabled={busy}><Plus size={15} />{busy ? 'Menyimpan…' : editingQuestion ? 'Simpan perubahan' : 'Tambah soal'}</button>
              {editingQuestion && <button type="button" className="button button-plain" onClick={resetQuestionForm}>Batal</button>}
            </div>
          </form>
          <section className="manager-list">
            <h2>Bank soal ({questions.length})</h2>
            <div className="teacher-quiz-list">
              {questions.map((question) => (
                <article className="teacher-quiz-card" key={question.id}>
                  <span className="eyebrow">{question.topic.toUpperCase()} · {question.questionType === 'pilihan_ganda' ? 'PILIHAN GANDA' : 'ISIAN ANGKA'}{!question.isActive ? ' · NONAKTIF' : ''}</span>
                  <h3>{question.title}</h3>
                  <p>{question.content}</p>
                  {question.isActive && <div className="teacher-quiz-row-actions">
                    <button className="quiz-history-link" onClick={() => editQuestion(question)}><Pencil size={14} /> Ubah</button>
                    <button className="quiz-history-link" disabled={busy} onClick={() => deleteQuestion(question)}><Trash2 size={14} /> Nonaktifkan</button>
                  </div>}
                </article>
              ))}
              {!questions.length && <p>Belum ada soal. Tambahkan soal terlebih dahulu.</p>}
            </div>
          </section>
        </div>
      )}

      {!loading && tab === 'quizzes' && (
        <div className="teacher-quiz-layout">
          <form className="manager-form teacher-quiz-form" onSubmit={saveQuiz}>
            <h2>{editingQuiz ? 'Ubah kuis' : 'Buat kuis'}</h2>
            <label>Judul kuis<input required maxLength="180" value={quizForm.title} onChange={(event) => setQuizField('title', event.target.value)} /></label>
            <label>Topik
              <select value={quizForm.topic} onChange={(event) => setQuizField('topic', event.target.value)}>
                <option value="campuran">Campuran</option><option value="glb">GLB</option><option value="glbb">GLBB</option><option value="parabola">Gerak parabola</option>
              </select>
            </label>
            <label>Durasi (detik)<input required type="number" min="30" max="7200" value={quizForm.timeLimitSeconds} onChange={(event) => setQuizField('timeLimitSeconds', event.target.value)} /></label>
            <label>Maksimal percobaan<input required type="number" min="1" max="255" value={quizForm.attemptsAllowed} onChange={(event) => setQuizField('attemptsAllowed', event.target.value)} /></label>
            <label>Nilai minimum<input required type="number" min="0" max="100" value={quizForm.passingScore} onChange={(event) => setQuizField('passingScore', event.target.value)} /></label>
            <label className="teacher-quiz-check"><input type="checkbox" checked={quizForm.shuffleQuestions} onChange={(event) => setQuizField('shuffleQuestions', event.target.checked)} /> Acak urutan soal</label>
            {editingQuiz
              ? <label className="teacher-quiz-check"><input type="checkbox" checked={quizForm.isPublished} onChange={(event) => setQuizField('isPublished', event.target.checked)} /> Terbitkan untuk siswa</label>
              : <p className="quiz-manager-hint">Kuis baru dibuat sebagai draf. Simpan dahulu untuk membuka opsi penerbitan.</p>}
            <div className="teacher-quiz-question-choice">
              <b>Pilih soal aktif ({quizForm.questionIds.length} dipilih)</b>
              {questions.filter((question) => question.isActive).map((question) => (
                <label key={question.id}>
                  <input type="checkbox" checked={quizForm.questionIds.includes(question.id)} onChange={() => toggleQuestion(question.id)} />
                  <span>{question.title}</span>
                </label>
              ))}
              {!questions.some((question) => question.isActive) && <small>Tambahkan soal aktif pada tab Bank soal.</small>}
            </div>
            <div className="teacher-quiz-actions">
              <button className="button button-purple" disabled={busy}><Plus size={15} />{busy ? 'Menyimpan…' : editingQuiz ? 'Simpan kuis' : 'Simpan sebagai draf'}</button>
              {editingQuiz && <button type="button" className="button button-plain" onClick={resetQuizForm}>Kuis baru</button>}
              {editingQuiz && <button type="button" className="button button-plain" onClick={() => setPreviewQuiz({ title: quizForm.title, questionIds: quizForm.questionIds })}><Eye size={14} /> Pratinjau</button>}
            </div>
            {previewQuiz && (!previewQuiz.id || previewQuiz.id === editingQuiz) && (
              <div className="teacher-quiz-preview">
                <b>Pratinjau: {previewQuiz.title || quizForm.title}</b>
                <ol>{previewQuestions.map((question) => <li key={question.id}>{question.title}{question.questionType === 'pilihan_ganda' ? ` · Kunci ${String.fromCharCode(65 + question.correctOption)}` : ` · Kunci ${question.numericAnswer}`}</li>)}</ol>
              </div>
            )}
          </form>
          <section className="manager-list">
            <h2>Kuis tersimpan ({quizzes.length})</h2>
            <div className="teacher-quiz-list">
              {quizzes.map((quiz) => (
                <article className="teacher-quiz-card" key={quiz.id}>
                  <span className="eyebrow">{quiz.isPublished ? 'DITERBITKAN' : 'DRAF'} · {quiz.topic.toUpperCase()}</span>
                  <h3>{quiz.title}</h3>
                  <p>{quiz.questionCount} soal aktif · {Math.ceil(quiz.timeLimitSeconds / 60)} menit · {quiz.attemptCount} percobaan tersimpan</p>
                  <div className="teacher-quiz-row-actions">
                    <button className="quiz-history-link" onClick={() => editQuiz(quiz)}><Pencil size={14} /> Ubah</button>
                    <button className="quiz-history-link" onClick={() => setPreviewQuiz(quiz)}><Eye size={14} /> Pratinjau</button>
                    <button className="quiz-history-link" disabled={busy} onClick={() => disableQuiz(quiz)}><Trash2 size={14} /> Nonaktifkan</button>
                  </div>
                  {previewQuiz?.id === quiz.id && (
                    <div className="teacher-quiz-preview">
                      <b>Pratinjau: {quiz.title}</b>
                      <ol>{previewQuestions.map((question) => <li key={question.id}>{question.title}{question.questionType === 'pilihan_ganda' ? ` · Kunci ${String.fromCharCode(65 + question.correctOption)}` : ` · Kunci ${question.numericAnswer}`}</li>)}</ol>
                    </div>
                  )}
                </article>
              ))}
              {!quizzes.length && <p>Belum ada kuis. Buat kuis draf menggunakan soal yang sudah tersedia.</p>}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
