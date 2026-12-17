import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import db from '../db.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authenticate, authorize } from '../middleware/auth.js';
import {
  hasValidMediaSignature,
  materialMediaDirectory,
  parseMaterialMedia,
  publicMaterialMedia,
  receiveMaterialUpload,
  removeStoredMedia,
  validateMediaDescription,
} from '../services/materialMedia.js';
import {
  completeAttempt,
  createQuestionSnapshot,
  finalizeExpiredQuizAttempts,
  loadAttemptQuestions,
  parseNumericAnswer,
  parseQuestionSnapshot,
  saveAttemptAnswers,
  toStudentQuestion,
} from '../services/quizEngine.js';
import {
  getStudentDashboard,
  getTeacherClassReport,
  getTeacherDashboard,
} from '../services/dashboardData.js';
import { createClassReportWorkbook } from '../services/excelReport.js';

const router = Router();
const TOPICS = ['glb', 'glbb', 'parabola'];
const MAX_ANSWERS = 100;
const QUIZ_TOPICS = [...TOPICS, 'campuran'];

function isPositiveId(value) {
  return typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value);
}

function validText(value, maxLength) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxLength;
}

function validateAnswerPayload(questions, answers) {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers) || Object.keys(answers).length > MAX_ANSWERS) {
    return { error: 'Data jawaban tidak valid.' };
  }
  const questionMap = new Map(questions.map((question) => [question.id, question]));
  const normalized = {};
  for (const [questionId, value] of Object.entries(answers)) {
    const question = questionMap.get(questionId);
    if (!isPositiveId(questionId) || !question) {
      return { error: 'Jawaban berisi soal yang bukan bagian dari kuis ini.' };
    }
    if (value !== null && value !== undefined && typeof value !== 'string' && typeof value !== 'number') {
      return { error: 'Format jawaban tidak valid.' };
    }
    const text = value === null || value === undefined ? '' : String(value).trim();
    if (text.length > 100) {
      return { error: 'Jawaban terlalu panjang.' };
    }
    if (question.questionType === 'pilihan_ganda' && text !== '' && !/^(0|1|2|3)$/.test(text)) {
      return { error: 'Pilihan jawaban tidak valid.' };
    }
    normalized[questionId] = text;
  }
  return { value: normalized };
}

function validateQuestionInput(body = {}) {
  const {
    title, content, topic = 'glb', options, correctOption = 0,
    questionType = 'pilihan_ganda', numericAnswer, tolerancePercent = 1,
  } = body;
  const validOptions = Array.isArray(options) && options.length === 4
    && options.every((option) => validText(option, 500));
  const numericValue = parseNumericAnswer(numericAnswer);
  const tolerance = Number(tolerancePercent);
  if (!validText(title, 200) || !validText(content, 20000) || !TOPICS.includes(topic)
    || !['pilihan_ganda', 'isian_angka'].includes(questionType)
    || (questionType === 'pilihan_ganda' && (!validOptions || !Number.isInteger(correctOption) || correctOption < 0 || correctOption > 3))
    || (questionType === 'isian_angka' && (
      numericValue === null || Math.abs(numericValue) > 9999999999.9999
      || !Number.isFinite(tolerance) || tolerance < 0 || tolerance > 100
    ))) {
    return null;
  }
  return {
    title: title.trim(),
    content: content.trim(),
    topic,
    options: validOptions ? options.map((option) => option.trim()) : ['', '', '', ''],
    correctOption,
    questionType,
    numericAnswer: questionType === 'isian_angka' ? numericValue : null,
    tolerancePercent: questionType === 'isian_angka' ? tolerance : 1,
  };
}

function validateQuizInput(body, current = {}) {
  const title = body.title === undefined ? current.title : body.title;
  const topic = body.topic === undefined ? current.topic : body.topic;
  const timeLimitSeconds = body.timeLimitSeconds === undefined ? Number(current.time_limit_seconds ?? 600) : body.timeLimitSeconds;
  const attemptsAllowed = body.attemptsAllowed === undefined ? Number(current.attempts_allowed ?? 3) : body.attemptsAllowed;
  const passingScore = body.passingScore === undefined ? Number(current.passing_score ?? 75) : body.passingScore;
  const shuffleQuestions = body.shuffleQuestions === undefined ? Boolean(Number(current.shuffle_questions ?? 1)) : body.shuffleQuestions;
  const isPublished = body.isPublished === undefined ? Boolean(Number(current.is_published ?? 0)) : body.isPublished;
  const questionIds = body.questionIds;
  if (!validText(title, 180) || !QUIZ_TOPICS.includes(topic)
    || !Number.isInteger(timeLimitSeconds) || timeLimitSeconds < 30 || timeLimitSeconds > 7200
    || !Number.isInteger(attemptsAllowed) || attemptsAllowed < 1 || attemptsAllowed > 255
    || !Number.isInteger(passingScore) || passingScore < 0 || passingScore > 100
    || typeof shuffleQuestions !== 'boolean' || typeof isPublished !== 'boolean'
    || (questionIds !== undefined && (
      !Array.isArray(questionIds) || questionIds.length > MAX_ANSWERS
      || questionIds.some((id) => !isPositiveId(String(id)))
      || new Set(questionIds.map(String)).size !== questionIds.length
    ))) {
    return null;
  }
  return {
    title: title.trim(),
    topic,
    timeLimitSeconds,
    attemptsAllowed,
    passingScore,
    shuffleQuestions,
    isPublished,
    questionIds: questionIds === undefined ? undefined : questionIds.map(String),
  };
}

function parseLearningData(value) {
  if (!value) return null;
  const parsed = typeof value === 'string' ? JSON.parse(value) : value;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Struktur materi pembelajaran tidak valid.');
  }
  return parsed;
}

function optionalAuthenticate(req, res, next) {
  if (!req.headers.authorization) return next();
  return authenticate(req, res, next);
}

router.get('/materials', asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    'SELECT id,title,topic,content,learning_data,media_json,updated_at,(created_by IS NOT NULL) AS is_teacher_material FROM materials WHERE status=\'terbit\' ORDER BY sort_order,id',
  );
  return res.json({
    items: rows.map((row) => ({
      id: String(row.id),
      title: row.title,
      topic: row.topic,
      content: row.content,
      learningData: parseLearningData(row.learning_data),
      media: publicMaterialMedia(parseMaterialMedia(row.media_json)),
      updatedAt: row.updated_at,
      isTeacherMaterial: Boolean(Number(row.is_teacher_material)),
    })),
  });
}));

router.get('/materials/:id', optionalAuthenticate, asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isPositiveId(id)) {
    return res.status(404).json({ message: 'Materi tidak ditemukan.' });
  }
  const [[row]] = await db.execute(
    'SELECT id,title,topic,content,status,created_by,learning_data,media_json,updated_at FROM materials WHERE id=? LIMIT 1',
    [id],
  );
  const canRead = row?.status === 'terbit'
    || (row?.status === 'draf' && req.user?.role === 'guru' && String(row.created_by) === req.user.id);
  if (!canRead) {
    return res.status(404).json({ message: 'Materi tidak ditemukan.' });
  }
  return res.json({
    item: {
      id: String(row.id),
      title: row.title,
      topic: row.topic,
      content: row.content,
      learningData: parseLearningData(row.learning_data),
      media: publicMaterialMedia(parseMaterialMedia(row.media_json)),
      updatedAt: row.updated_at,
    },
  });
}));

router.get('/materials/:id/media/:mediaId', optionalAuthenticate, asyncHandler(async (req, res, next) => {
  const { id, mediaId } = req.params;
  if (!isPositiveId(id) || !/^[\da-f-]{36}$/i.test(mediaId)) {
    return res.status(404).json({ message: 'Media tidak ditemukan.' });
  }
  const [[material]] = await db.execute(
    'SELECT status,created_by,media_json FROM materials WHERE id=? LIMIT 1',
    [id],
  );
  const canRead = material?.status === 'terbit'
    || (material?.status === 'draf' && req.user?.role === 'guru' && String(material.created_by) === req.user.id);
  if (!canRead) {
    return res.status(404).json({ message: 'Media tidak ditemukan.' });
  }
  const media = parseMaterialMedia(material.media_json).find((item) => item.id === mediaId);
  if (!media || !/^[\da-f-]{36}\.(jpg|png|mp3|mp4)$/i.test(media.storageName || '')) {
    return res.status(404).json({ message: 'Media tidak ditemukan.' });
  }
  return res
    .type(media.mimeType)
    .set('X-Content-Type-Options', 'nosniff')
    .set('Cache-Control', 'private, no-store')
    .sendFile(join(materialMediaDirectory, media.storageName), (error) => {
      if (error && !res.headersSent) {
        if (error.code === 'ENOENT') {
          res.status(404).json({ message: 'File media tidak ditemukan.' });
        } else {
          next(error);
        }
      }
    });
}));

router.get('/student/dashboard', authenticate, authorize('siswa'), asyncHandler(async (req, res) => {
  return res.json(await getStudentDashboard(req.user.id));
}));

router.get('/student/progress', authenticate, authorize('siswa'), asyncHandler(async (req, res) => {
  const [items] = await db.execute(
    'SELECT m.id,m.title,m.topic,p.last_section AS lastSection,p.is_completed AS isCompleted,p.updated_at AS updatedAt FROM material_progress p JOIN materials m ON m.id=p.material_id WHERE p.student_id=? AND m.status=\'terbit\' ORDER BY p.updated_at DESC,m.id',
    [req.user.id],
  );
  const progress = items.map((item) => ({
    id: String(item.id),
    title: item.title,
    topic: item.topic,
    lastSection: item.lastSection,
    isCompleted: Boolean(item.isCompleted),
    updatedAt: item.updatedAt,
  }));
  return res.json({ items: progress, lastOpened: progress[0] || null });
}));

router.put('/student/materials/:id/progress', authenticate, authorize('siswa'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { lastSection, isCompleted = false } = req.body || {};
  if (!isPositiveId(id) || typeof lastSection !== 'string'
    || !/^[a-z0-9][a-z0-9_-]{0,119}$/i.test(lastSection)
    || typeof isCompleted !== 'boolean') {
    return res.status(400).json({ message: 'ID materi atau bagian progres tidak valid.' });
  }
  const [[material]] = await db.execute(
    'SELECT id FROM materials WHERE id=? AND status=\'terbit\' LIMIT 1',
    [id],
  );
  if (!material) {
    return res.status(404).json({ message: 'Materi tidak ditemukan atau belum diterbitkan.' });
  }
  await db.execute(
    'INSERT INTO material_progress(student_id,material_id,last_section,is_completed) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE last_section=?,is_completed=GREATEST(is_completed,?),updated_at=CURRENT_TIMESTAMP',
    [req.user.id, id, lastSection, Number(isCompleted), lastSection, Number(isCompleted)],
  );
  return res.json({ message: 'Progres belajar tersimpan.' });
}));

router.get('/quizzes', authenticate, authorize('siswa'), asyncHandler(async (req, res) => {
  await finalizeExpiredQuizAttempts(req.user.id);
  const [rows] = await db.execute(
    `SELECT q.id,q.title,q.topic,q.time_limit_seconds,q.attempts_allowed,q.passing_score,
      (SELECT COUNT(*) FROM quiz_questions qq JOIN questions qu ON qu.id=qq.question_id WHERE qq.quiz_id=q.id AND qu.is_active=1) AS question_count,
      (SELECT COUNT(*) FROM quiz_attempts qa WHERE qa.quiz_id=q.id AND qa.user_id=?) AS attempts_used,
      (SELECT qa.id FROM quiz_attempts qa WHERE qa.quiz_id=q.id AND qa.user_id=? AND qa.finished_at IS NULL ORDER BY qa.started_at DESC LIMIT 1) AS active_attempt_id,
      (SELECT GREATEST(0,TIMESTAMPDIFF(SECOND,NOW(),COALESCE(qa.deadline_at,DATE_ADD(qa.started_at,INTERVAL q.time_limit_seconds SECOND)))) FROM quiz_attempts qa WHERE qa.quiz_id=q.id AND qa.user_id=? AND qa.finished_at IS NULL ORDER BY qa.started_at DESC LIMIT 1) AS remaining_seconds
      FROM quizzes q WHERE q.is_published=1 ORDER BY q.created_at DESC`,
    [req.user.id, req.user.id, req.user.id],
  );
  const [materials] = await db.execute(
    "SELECT id,title,topic FROM materials WHERE status='terbit' ORDER BY sort_order,id",
  );
  return res.json({
    items: rows.map((row) => ({
      id: String(row.id),
      title: row.title,
      topic: row.topic,
      timeLimitSeconds: Number(row.time_limit_seconds),
      attemptsAllowed: Number(row.attempts_allowed),
      attemptsUsed: Number(row.attempts_used),
      attemptsRemaining: Math.max(0, Number(row.attempts_allowed) - Number(row.attempts_used)),
      passingScore: Number(row.passing_score),
      questionCount: Number(row.question_count),
      activeAttemptId: row.active_attempt_id === null ? null : String(row.active_attempt_id),
      remainingSeconds: row.remaining_seconds === null ? null : Number(row.remaining_seconds),
      relatedMaterials: materials
        .filter((material) => row.topic === 'campuran' || material.topic === row.topic)
        .map((material) => ({ id: String(material.id), title: material.title, topic: material.topic })),
    })),
  });
}));

router.get('/quizzes/:id', authenticate, authorize('siswa'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isPositiveId(id)) return res.status(404).json({ message: 'Kuis tidak ditemukan.' });
  await finalizeExpiredQuizAttempts(req.user.id);
  const [[row]] = await db.execute(
    `SELECT q.id,q.title,q.topic,q.time_limit_seconds,q.attempts_allowed,q.passing_score,
      (SELECT COUNT(*) FROM quiz_questions qq JOIN questions qu ON qu.id=qq.question_id WHERE qq.quiz_id=q.id AND qu.is_active=1) AS question_count,
      (SELECT COUNT(*) FROM quiz_attempts qa WHERE qa.quiz_id=q.id AND qa.user_id=?) AS attempts_used,
      (SELECT qa.id FROM quiz_attempts qa WHERE qa.quiz_id=q.id AND qa.user_id=? AND qa.finished_at IS NULL ORDER BY qa.started_at DESC LIMIT 1) AS active_attempt_id,
      (SELECT GREATEST(0,TIMESTAMPDIFF(SECOND,NOW(),COALESCE(qa.deadline_at,DATE_ADD(qa.started_at,INTERVAL q.time_limit_seconds SECOND)))) FROM quiz_attempts qa WHERE qa.quiz_id=q.id AND qa.user_id=? AND qa.finished_at IS NULL ORDER BY qa.started_at DESC LIMIT 1) AS remaining_seconds
      FROM quizzes q WHERE q.id=? AND q.is_published=1 LIMIT 1`,
    [req.user.id, req.user.id, req.user.id, id],
  );
  if (!row) return res.status(404).json({ message: 'Kuis tidak ditemukan atau belum diterbitkan.' });
  const [materials] = await db.execute(
    "SELECT id,title,topic FROM materials WHERE status='terbit' AND (?='campuran' OR topic=?) ORDER BY sort_order,id",
    [row.topic, row.topic],
  );
  return res.json({
    item: {
      id: String(row.id),
      title: row.title,
      topic: row.topic,
      timeLimitSeconds: Number(row.time_limit_seconds),
      attemptsAllowed: Number(row.attempts_allowed),
      attemptsUsed: Number(row.attempts_used),
      attemptsRemaining: Math.max(0, Number(row.attempts_allowed) - Number(row.attempts_used)),
      passingScore: Number(row.passing_score),
      questionCount: Number(row.question_count),
      activeAttemptId: row.active_attempt_id === null ? null : String(row.active_attempt_id),
      remainingSeconds: row.remaining_seconds === null ? null : Number(row.remaining_seconds),
      relatedMaterials: materials.map((material) => ({ id: String(material.id), title: material.title, topic: material.topic })),
    },
  });
}));

router.post('/quizzes/:id/start', authenticate, authorize('siswa'), asyncHandler(async (req, res) => {
  const { id: quizId } = req.params;
  if (!isPositiveId(quizId)) return res.status(400).json({ message: 'ID kuis tidak valid.' });
  await finalizeExpiredQuizAttempts(req.user.id);
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [[quiz]] = await connection.execute(
      'SELECT id,title,time_limit_seconds,attempts_allowed,passing_score,shuffle_questions FROM quizzes WHERE id=? AND is_published=1 LIMIT 1 FOR UPDATE',
      [quizId],
    );
    if (!quiz) {
      await connection.rollback();
      return res.status(404).json({ message: 'Kuis tidak ditemukan atau belum diterbitkan.' });
    }

    const [[activeAttempt]] = await connection.execute(
      `SELECT qa.id,qa.quiz_id,qa.user_id,qa.started_at,qa.finished_at,qa.deadline_at,
        qa.time_limit_seconds_snapshot,qa.passing_score_snapshot,qa.quiz_title_snapshot,qa.question_snapshot,
        q.time_limit_seconds,q.passing_score AS current_passing_score,q.title AS current_title,
        (COALESCE(qa.deadline_at,DATE_ADD(qa.started_at,INTERVAL q.time_limit_seconds SECOND))<=NOW()) AS expired,
        GREATEST(0,TIMESTAMPDIFF(SECOND,NOW(),COALESCE(qa.deadline_at,DATE_ADD(qa.started_at,INTERVAL q.time_limit_seconds SECOND)))) AS remaining_seconds
        FROM quiz_attempts qa JOIN quizzes q ON q.id=qa.quiz_id
        WHERE qa.quiz_id=? AND qa.user_id=? AND qa.finished_at IS NULL
        ORDER BY qa.started_at DESC LIMIT 1 FOR UPDATE`,
      [quizId, req.user.id],
    );
    if (activeAttempt) {
      if (Number(activeAttempt.expired)) {
        const result = await completeAttempt(connection, activeAttempt);
        await connection.commit();
        return res.status(409).json({ message: 'Waktu kuis telah habis. Jawaban tersimpan otomatis.', result });
      }
      const questions = await loadAttemptQuestions(connection, activeAttempt);
      const [savedRows] = await connection.execute('SELECT question_id,answer_text FROM answers WHERE attempt_id=?', [activeAttempt.id]);
      const answers = Object.fromEntries(savedRows.map((row) => [String(row.question_id), row.answer_text ?? '']));
      const remainingSeconds = Number(activeAttempt.remaining_seconds);
      await connection.commit();
      return res.json({
        attemptId: String(activeAttempt.id),
        title: activeAttempt.quiz_title_snapshot || activeAttempt.current_title,
        timeLimitSeconds: Number(activeAttempt.time_limit_seconds_snapshot || activeAttempt.time_limit_seconds),
        remainingSeconds,
        resumed: true,
        questions: questions.map(toStudentQuestion),
        answers,
      });
    }

    const [[attemptCount]] = await connection.execute(
      'SELECT COUNT(*) AS total FROM quiz_attempts WHERE user_id=? AND quiz_id=?',
      [req.user.id, quizId],
    );
    if (Number(attemptCount.total) >= Number(quiz.attempts_allowed)) {
      await connection.rollback();
      return res.status(409).json({ message: 'Kesempatan mengerjakan kuis sudah habis.' });
    }
    const [rows] = await connection.execute(
      `SELECT q.id,q.question,q.question_type,q.option_a,q.option_b,q.option_c,q.option_d,
        q.correct_option,q.numeric_answer,q.tolerance_percent,q.explanation
        FROM quiz_questions qq JOIN questions q ON q.id=qq.question_id
        WHERE qq.quiz_id=? AND q.is_active=1 ORDER BY qq.sort_order,q.id`,
      [quizId],
    );
    if (!rows.length) {
      await connection.rollback();
      return res.status(409).json({ message: 'Kuis belum memiliki soal aktif.' });
    }
    const ordered = [...rows];
    if (Number(quiz.shuffle_questions)) {
      for (let index = ordered.length - 1; index > 0; index -= 1) {
        const target = Math.floor(Math.random() * (index + 1));
        [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
      }
    }
    const questionSnapshot = ordered.map(createQuestionSnapshot);
    const [insertResult] = await connection.execute(
      `INSERT INTO quiz_attempts
        (user_id,quiz_id,score,started_at,deadline_at,time_limit_seconds_snapshot,passing_score_snapshot,quiz_title_snapshot,question_snapshot)
        VALUES(?,?,0,NOW(),DATE_ADD(NOW(),INTERVAL ? SECOND),?,?,?,?)`,
      [req.user.id, quizId, Number(quiz.time_limit_seconds), Number(quiz.time_limit_seconds), Number(quiz.passing_score), quiz.title, JSON.stringify(questionSnapshot)],
    );
    await connection.commit();
    return res.status(201).json({
      attemptId: String(insertResult.insertId),
      title: quiz.title,
      timeLimitSeconds: Number(quiz.time_limit_seconds),
      remainingSeconds: Number(quiz.time_limit_seconds),
      resumed: false,
      questions: questionSnapshot.map(toStudentQuestion),
      answers: {},
    });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.put('/quizzes/:id/attempts/:attemptId/answers', authenticate, authorize('siswa'), asyncHandler(async (req, res) => {
  const { id: quizId, attemptId } = req.params;
  if (!isPositiveId(quizId) || !isPositiveId(attemptId)) return res.status(400).json({ message: 'ID kuis atau percobaan tidak valid.' });
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [[attempt]] = await connection.execute(
      `SELECT qa.*,q.title AS current_title,q.time_limit_seconds,q.passing_score AS current_passing_score,
        (COALESCE(qa.deadline_at,DATE_ADD(qa.started_at,INTERVAL q.time_limit_seconds SECOND))<=NOW()) AS expired,
        GREATEST(0,TIMESTAMPDIFF(SECOND,NOW(),COALESCE(qa.deadline_at,DATE_ADD(qa.started_at,INTERVAL q.time_limit_seconds SECOND)))) AS remaining_seconds
        FROM quiz_attempts qa JOIN quizzes q ON q.id=qa.quiz_id
        WHERE qa.id=? AND qa.quiz_id=? AND qa.user_id=? LIMIT 1 FOR UPDATE`,
      [attemptId, quizId, req.user.id],
    );
    if (!attempt) {
      await connection.rollback();
      return res.status(404).json({ message: 'Percobaan kuis tidak ditemukan.' });
    }
    if (attempt.finished_at) {
      await connection.rollback();
      return res.status(409).json({ message: 'Jawaban percobaan yang telah dikumpulkan tidak dapat diubah.' });
    }
    const questions = await loadAttemptQuestions(connection, attempt);
    const parsed = validateAnswerPayload(questions, req.body?.answers);
    if (parsed.error) {
      await connection.rollback();
      return res.status(400).json({ message: parsed.error });
    }
    if (Number(attempt.expired)) {
      const result = await completeAttempt(connection, attempt);
      await connection.commit();
      return res.status(409).json({ message: 'Waktu kuis telah habis. Jawaban tersimpan otomatis.', result });
    }
    await saveAttemptAnswers(connection, attempt.id, questions, parsed.value);
    await connection.commit();
    return res.json({
      message: 'Jawaban tersimpan.',
      remainingSeconds: Number(attempt.remaining_seconds),
    });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.post('/quizzes/:id/attempts/:attemptId/submit', authenticate, authorize('siswa'), asyncHandler(async (req, res) => {
  const { id: quizId, attemptId } = req.params;
  if (!isPositiveId(quizId) || !isPositiveId(attemptId)) return res.status(400).json({ message: 'ID kuis atau percobaan tidak valid.' });
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [[attempt]] = await connection.execute(
      `SELECT qa.*,q.title AS current_title,q.time_limit_seconds,q.passing_score AS current_passing_score,
        (COALESCE(qa.deadline_at,DATE_ADD(qa.started_at,INTERVAL q.time_limit_seconds SECOND))<=NOW()) AS expired
        FROM quiz_attempts qa JOIN quizzes q ON q.id=qa.quiz_id
        WHERE qa.id=? AND qa.quiz_id=? AND qa.user_id=? LIMIT 1 FOR UPDATE`,
      [attemptId, quizId, req.user.id],
    );
    if (!attempt) {
      await connection.rollback();
      return res.status(404).json({ message: 'Percobaan kuis tidak ditemukan.' });
    }
    if (attempt.finished_at) {
      await connection.rollback();
      return res.status(409).json({ message: 'Percobaan kuis ini sudah dikirim.' });
    }
    const questions = await loadAttemptQuestions(connection, attempt);
    const parsed = validateAnswerPayload(questions, req.body?.answers ?? {});
    if (parsed.error) {
      await connection.rollback();
      return res.status(400).json({ message: parsed.error });
    }
    const expired = Number(attempt.expired) === 1;
    const result = await completeAttempt(connection, attempt, expired ? {} : parsed.value);
    await connection.commit();
    return res.json(result);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.get('/student/attempts', authenticate, authorize('siswa'), asyncHandler(async (req, res) => {
  await finalizeExpiredQuizAttempts(req.user.id);
  const [rows] = await db.execute(
    `SELECT qa.id,qa.quiz_id,COALESCE(qa.quiz_title_snapshot,q.title) AS title,qa.score,qa.started_at,qa.finished_at,
      COALESCE(qa.passing_score_snapshot,q.passing_score) AS passing_score,
      (qa.score>=COALESCE(qa.passing_score_snapshot,q.passing_score)) AS passed,
      TIMESTAMPDIFF(SECOND,qa.started_at,qa.finished_at) AS duration_seconds
      FROM quiz_attempts qa JOIN quizzes q ON q.id=qa.quiz_id
      WHERE qa.user_id=? ORDER BY qa.started_at DESC LIMIT 100`,
    [req.user.id],
  );
  return res.json({ items: rows.map((row) => ({
    id: String(row.id),
    quizId: String(row.quiz_id),
    title: row.title,
    score: Number(row.score),
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    passed: Boolean(Number(row.passed)),
    durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
  })) });
}));

router.get('/student/attempts/:attemptId', authenticate, authorize('siswa'), asyncHandler(async (req, res) => {
  const { attemptId } = req.params;
  if (!isPositiveId(attemptId)) return res.status(404).json({ message: 'Hasil kuis tidak ditemukan.' });
  await finalizeExpiredQuizAttempts(req.user.id);
  const [[attempt]] = await db.execute(
    `SELECT qa.id,qa.quiz_id,qa.score,qa.started_at,qa.finished_at,
      COALESCE(qa.quiz_title_snapshot,q.title) AS title,
      COALESCE(qa.passing_score_snapshot,q.passing_score) AS passing_score,
      qa.question_snapshot,TIMESTAMPDIFF(SECOND,qa.started_at,qa.finished_at) AS duration_seconds
      FROM quiz_attempts qa JOIN quizzes q ON q.id=qa.quiz_id
      WHERE qa.id=? AND qa.user_id=? LIMIT 1`,
    [attemptId, req.user.id],
  );
  if (!attempt || !attempt.finished_at) return res.status(404).json({ message: 'Hasil kuis tidak ditemukan.' });
  let questions = parseQuestionSnapshot(attempt.question_snapshot) || [];
  if (!questions.length) {
    const [legacyRows] = await db.execute(
      `SELECT a.question_id AS id,q.question,q.question_type,q.option_a,q.option_b,q.option_c,q.option_d,
        q.correct_option,q.numeric_answer,q.explanation,a.answer_text,a.is_correct
        FROM answers a JOIN questions q ON q.id=a.question_id WHERE a.attempt_id=? ORDER BY a.id`,
      [attemptId],
    );
    questions = legacyRows.map((row) => ({
      id: String(row.id), question: row.question, questionType: row.question_type,
      options: [row.option_a, row.option_b, row.option_c, row.option_d],
      correctOption: Number(row.correct_option), numericAnswer: row.numeric_answer,
      explanation: row.explanation, submittedAnswer: row.answer_text, isCorrect: Boolean(Number(row.is_correct)),
    }));
  } else {
    const [answerRows] = await db.execute('SELECT question_id,answer_text,is_correct FROM answers WHERE attempt_id=?', [attemptId]);
    const answerMap = new Map(answerRows.map((row) => [String(row.question_id), row]));
    questions = questions.map((question) => {
      const answer = answerMap.get(String(question.id));
      return { ...question, submittedAnswer: answer?.answer_text ?? null, isCorrect: Boolean(Number(answer?.is_correct ?? 0)) };
    });
  }
  const correctCount = questions.filter((question) => question.isCorrect).length;
  return res.json({
    item: {
      id: String(attempt.id),
      quizId: String(attempt.quiz_id),
      title: attempt.title,
      score: Number(attempt.score),
      passed: Number(attempt.score) >= Number(attempt.passing_score),
      passingScore: Number(attempt.passing_score),
      correct: correctCount,
      total: questions.length,
      startedAt: attempt.started_at,
      finishedAt: attempt.finished_at,
      durationSeconds: Number(attempt.duration_seconds || 0),
      review: questions.map((question) => ({
        id: String(question.id),
        q: question.question,
        type: question.questionType,
        opts: question.options || [],
        answer: question.submittedAnswer,
        correctAnswer: question.questionType === 'pilihan_ganda'
          ? { index: Number(question.correctOption), text: question.options?.[Number(question.correctOption)] }
          : { value: Number(question.numericAnswer) },
        isCorrect: Boolean(question.isCorrect),
        explanation: question.explanation,
      })),
    },
  });
}));

router.get('/student/classes', authenticate, authorize('siswa'), asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    `SELECT c.id,c.name,c.description,c.class_code,c.is_active,c.teacher_id,u.name AS teacher_name,cm.joined_at
      FROM class_members cm JOIN classes c ON c.id=cm.class_id
      JOIN users u ON u.id=c.teacher_id
      WHERE cm.student_id=? AND cm.left_at IS NULL ORDER BY cm.joined_at DESC`,
    [req.user.id],
  );
  return res.json({ items: rows.map((row) => ({
    id: String(row.id),
    name: row.name,
    description: row.description,
    classCode: row.class_code,
    isActive: Boolean(Number(row.is_active)),
    teacherId: String(row.teacher_id),
    teacherName: row.teacher_name,
    joinedAt: row.joined_at,
  })) });
}));

router.get('/student/classes/:id', authenticate, authorize('siswa'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isPositiveId(id)) return res.status(404).json({ message: 'Kelas tidak ditemukan.' });
  const [[classRow]] = await db.execute(
    `SELECT c.id,c.name,c.description,c.class_code,c.is_active,c.teacher_id,u.name AS teacher_name,cm.joined_at
      FROM class_members cm JOIN classes c ON c.id=cm.class_id
      JOIN users u ON u.id=c.teacher_id
      WHERE c.id=? AND cm.student_id=? AND cm.left_at IS NULL LIMIT 1`,
    [id, req.user.id],
  );
  if (!classRow) return res.status(404).json({ message: 'Kelas tidak ditemukan atau bukan kelas yang kamu ikuti.' });
  const [materials] = await db.execute(
    "SELECT id,title,topic FROM materials WHERE status='terbit' AND (created_by=? OR created_by IS NULL) ORDER BY sort_order,id",
    [classRow.teacher_id],
  );
  const [quizzes] = await db.execute(
    `SELECT q.id,q.title,q.topic,q.time_limit_seconds,q.attempts_allowed,q.passing_score,
      (SELECT COUNT(*) FROM quiz_questions qq JOIN questions qu ON qu.id=qq.question_id WHERE qq.quiz_id=q.id AND qu.is_active=1) AS question_count
      FROM quizzes q WHERE q.is_published=1 AND (q.created_by=? OR q.created_by IS NULL) ORDER BY q.created_at DESC`,
    [classRow.teacher_id],
  );
  return res.json({
    item: {
      id: String(classRow.id),
      name: classRow.name,
      description: classRow.description,
      classCode: classRow.class_code,
      isActive: Boolean(Number(classRow.is_active)),
      teacherId: String(classRow.teacher_id),
      teacherName: classRow.teacher_name,
      joinedAt: classRow.joined_at,
      materials: materials.map((material) => ({ id: String(material.id), title: material.title, topic: material.topic })),
      quizzes: quizzes.map((quiz) => ({
        id: String(quiz.id),
        title: quiz.title,
        topic: quiz.topic,
        timeLimitSeconds: Number(quiz.time_limit_seconds),
        attemptsAllowed: Number(quiz.attempts_allowed),
        passingScore: Number(quiz.passing_score),
        questionCount: Number(quiz.question_count),
      })),
    },
  });
}));

router.delete('/student/classes/:id', authenticate, authorize('siswa'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isPositiveId(id)) return res.status(400).json({ message: 'ID kelas tidak valid.' });
  const [result] = await db.execute(
    'UPDATE class_members SET left_at=NOW() WHERE class_id=? AND student_id=? AND left_at IS NULL',
    [id, req.user.id],
  );
  if (!result.affectedRows) return res.status(404).json({ message: 'Keanggotaan kelas tidak ditemukan.' });
  await db.execute(
    'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
    [req.user.id, 'keluar kelas', `Kelas ID ${id}`],
  );
  return res.json({ message: 'Kamu telah keluar dari kelas. Riwayat kuis dan progres tetap tersimpan.' });
}));

router.post('/classes/join', authenticate, authorize('siswa'), asyncHandler(async (req, res) => {
  const classCode = typeof req.body?.classCode === 'string' ? req.body.classCode.trim().toUpperCase() : '';
  if (!/^[A-Z0-9]{6,16}$/.test(classCode)) {
    return res.status(400).json({ message: 'Kode kelas tidak valid.' });
  }
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [[classRow]] = await connection.execute(
      'SELECT id FROM classes WHERE class_code=? AND is_active=1 LIMIT 1 FOR UPDATE',
      [classCode],
    );
    if (!classRow) {
      await connection.rollback();
      return res.status(404).json({ message: 'Kelas tidak ditemukan atau sudah dinonaktifkan.' });
    }
    const [[membership]] = await connection.execute(
      'SELECT left_at FROM class_members WHERE class_id=? AND student_id=? LIMIT 1 FOR UPDATE',
      [classRow.id, req.user.id],
    );
    if (membership && membership.left_at === null) {
      await connection.rollback();
      return res.status(409).json({ message: 'Kamu sudah bergabung dengan kelas ini.' });
    }
    if (membership) {
      await connection.execute(
        'UPDATE class_members SET left_at=NULL WHERE class_id=? AND student_id=?',
        [classRow.id, req.user.id],
      );
    } else {
      await connection.execute(
        'INSERT INTO class_members(class_id,student_id) VALUES(?,?)',
        [classRow.id, req.user.id],
      );
    }
    await connection.execute(
      'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
      [req.user.id, 'bergabung dengan kelas', `Kelas ID ${classRow.id}`],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Kamu sudah bergabung dengan kelas ini.' });
    }
    throw error;
  } finally {
    connection.release();
  }
  return res.status(201).json({ message: 'Berhasil bergabung dengan kelas.' });
}));

router.get('/teacher/dashboard', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  return res.json(await getTeacherDashboard(req.user.id));
}));

router.get('/teacher/classes', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    `SELECT c.id,c.name,c.description,c.class_code,c.is_active,c.created_at,
      COUNT(CASE WHEN cm.left_at IS NULL THEN cm.student_id END) AS student_count FROM classes c
      LEFT JOIN class_members cm ON cm.class_id=c.id
      WHERE c.teacher_id=? GROUP BY c.id ORDER BY c.created_at DESC`,
    [req.user.id],
  );
  return res.json({ items: rows.map((row) => ({
    id: String(row.id),
    name: row.name,
    description: row.description,
    classCode: row.class_code,
    isActive: Boolean(Number(row.is_active)),
    createdAt: row.created_at,
    studentCount: Number(row.student_count),
  })) });
}));

router.post('/teacher/classes', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const { name } = req.body || {};
  const rawDescription = req.body?.description;
  const description = rawDescription === undefined || rawDescription === null || rawDescription.trim?.() === ''
    ? null
    : rawDescription;
  if (!validText(name, 120) || name.trim().length < 2) {
    return res.status(400).json({ message: 'Nama kelas wajib diisi (2–120 karakter).' });
  }
  if (description !== null && !validText(description, 500)) {
    return res.status(400).json({ message: 'Deskripsi kelas harus berupa teks maksimal 500 karakter.' });
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const classCode = randomBytes(6).toString('hex').toUpperCase();
    try {
      const [result] = await db.execute(
        'INSERT INTO classes(name,description,class_code,teacher_id,is_active) VALUES(?,?,?,?,1)',
        [name.trim(), description?.trim() || null, classCode, req.user.id],
      );
      await db.execute(
        'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
        [req.user.id, 'buat kelas', `Kelas ID ${result.insertId}`],
      );
      return res.status(201).json({ id: String(result.insertId), name: name.trim(), description, classCode, isActive: true });
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY' || attempt === 4) throw error;
    }
  }
  return res.status(500).json({ message: 'Kode kelas tidak dapat dibuat.' });
}));

router.patch('/teacher/classes/:id', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  if (!isPositiveId(id)) {
    return res.status(400).json({ message: 'ID kelas tidak valid.' });
  }
  const [[current]] = await db.execute(
    'SELECT id,name,description,is_active FROM classes WHERE id=? AND teacher_id=? LIMIT 1',
    [id, req.user.id],
  );
  if (!current) return res.status(404).json({ message: 'Kelas tidak ditemukan atau bukan milik akun ini.' });

  const name = body.name === undefined ? current.name : body.name;
  const description = body.description === undefined ? current.description : body.description;
  const isActive = body.isActive === undefined ? Boolean(Number(current.is_active)) : body.isActive;
  if (!validText(name, 120) || name.trim().length < 2
    || (description !== null && !validText(description, 500))
    || typeof isActive !== 'boolean'
    || !['name', 'description', 'isActive'].some((key) => Object.prototype.hasOwnProperty.call(body, key))) {
    return res.status(400).json({ message: 'Perubahan kelas tidak valid.' });
  }
  await db.execute(
    'UPDATE classes SET name=?,description=?,is_active=? WHERE id=? AND teacher_id=?',
    [name.trim(), description?.trim() || null, Number(isActive), id, req.user.id],
  );
  await db.execute(
    'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
    [req.user.id, 'ubah kelas', `Kelas ID ${id}`],
  );
  return res.json({ item: { id: String(id), name: name.trim(), description: description?.trim() || null, isActive } });
}));

router.get('/teacher/classes/:id/members', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isPositiveId(id)) {
    return res.status(400).json({ message: 'ID kelas tidak valid.' });
  }
  const [[ownedClass]] = await db.execute('SELECT id FROM classes WHERE id=? AND teacher_id=?', [id, req.user.id]);
  if (!ownedClass) {
    return res.status(404).json({ message: 'Kelas tidak ditemukan atau bukan milik akun ini.' });
  }
  const report = await getTeacherClassReport(req.user.id, id);
  return res.json({ items: report.students.filter((student) => student.isActive) });
}));

router.delete('/teacher/classes/:id/members/:studentId', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const { id, studentId } = req.params;
  if (!isPositiveId(id) || !isPositiveId(studentId)) return res.status(400).json({ message: 'ID kelas atau siswa tidak valid.' });
  const [[ownedClass]] = await db.execute('SELECT id FROM classes WHERE id=? AND teacher_id=?', [id, req.user.id]);
  if (!ownedClass) return res.status(404).json({ message: 'Kelas tidak ditemukan atau bukan milik akun ini.' });
  const [result] = await db.execute(
    'UPDATE class_members SET left_at=NOW() WHERE class_id=? AND student_id=? AND left_at IS NULL',
    [id, studentId],
  );
  if (!result.affectedRows) return res.status(404).json({ message: 'Siswa bukan anggota kelas ini.' });
  await db.execute(
    'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
    [req.user.id, 'keluarkan siswa dari kelas', `Kelas ID ${id}, siswa ID ${studentId}`],
  );
  return res.json({ message: 'Siswa dikeluarkan dari kelas. Riwayat dan progres belajar tetap tersimpan.' });
}));

router.get('/teacher/classes/:id/report', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isPositiveId(id)) return res.status(400).json({ message: 'ID kelas tidak valid.' });
  const report = await getTeacherClassReport(req.user.id, id);
  if (!report) return res.status(404).json({ message: 'Kelas tidak ditemukan atau bukan milik akun ini.' });
  return res.json({ item: report });
}));

router.get('/teacher/classes/:id/report.xlsx', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isPositiveId(id)) return res.status(400).json({ message: 'ID kelas tidak valid.' });
  const report = await getTeacherClassReport(req.user.id, id);
  if (!report) return res.status(404).json({ message: 'Kelas tidak ditemukan atau bukan milik akun ini.' });
  const buffer = await createClassReportWorkbook(report);
  return res
    .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    .set('Content-Disposition', `attachment; filename="eduphys-kelas-${id}-laporan.xlsx"`)
    .send(buffer);
}));

router.get('/teacher/quizzes', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    `SELECT q.id,q.title,q.topic,q.time_limit_seconds,q.attempts_allowed,q.passing_score,q.shuffle_questions,q.is_published,q.created_at,
      (SELECT COUNT(*) FROM quiz_questions qq JOIN questions qu ON qu.id=qq.question_id WHERE qq.quiz_id=q.id AND qu.is_active=1) AS question_count,
      (SELECT COUNT(*) FROM quiz_attempts qa WHERE qa.quiz_id=q.id) AS attempt_count
      FROM quizzes q WHERE q.created_by=? ORDER BY q.created_at DESC`,
    [req.user.id],
  );
  const [relations] = rows.length
    ? await db.execute(
      'SELECT qq.quiz_id,qq.question_id FROM quiz_questions qq JOIN quizzes q ON q.id=qq.quiz_id WHERE q.created_by=? ORDER BY qq.quiz_id,qq.sort_order',
      [req.user.id],
    )
    : [[]];
  const questionIdsByQuiz = new Map();
  for (const relation of relations) {
    const quizId = String(relation.quiz_id);
    if (!questionIdsByQuiz.has(quizId)) questionIdsByQuiz.set(quizId, []);
    questionIdsByQuiz.get(quizId).push(String(relation.question_id));
  }
  return res.json({ items: rows.map((row) => ({
    id: String(row.id),
    title: row.title,
    topic: row.topic,
    timeLimitSeconds: Number(row.time_limit_seconds),
    attemptsAllowed: Number(row.attempts_allowed),
    passingScore: Number(row.passing_score),
    shuffleQuestions: Boolean(Number(row.shuffle_questions)),
    isPublished: Boolean(Number(row.is_published)),
    questionCount: Number(row.question_count),
    questionIds: questionIdsByQuiz.get(String(row.id)) || [],
    attemptCount: Number(row.attempt_count),
    createdAt: row.created_at,
  })) });
}));

router.post('/teacher/quizzes', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const input = validateQuizInput(req.body || {});
  if (!input || !input.questionIds?.length) {
    return res.status(400).json({ message: 'Data kuis tidak valid.' });
  }
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const placeholders = input.questionIds.map(() => '?').join(',');
    const [ownedQuestions] = await connection.execute(
      `SELECT id FROM questions WHERE created_by=? AND is_active=1 AND id IN (${placeholders})`,
      [req.user.id, ...input.questionIds],
    );
    if (ownedQuestions.length !== input.questionIds.length) {
      await connection.rollback();
      return res.status(400).json({ message: 'Kuis hanya dapat berisi soal milik guru yang membuatnya.' });
    }
    const [quizResult] = await connection.execute(
      'INSERT INTO quizzes(title,topic,time_limit_seconds,attempts_allowed,passing_score,shuffle_questions,is_published,created_by) VALUES(?,?,?,?,?,?,0,?)',
      [input.title, input.topic, input.timeLimitSeconds, input.attemptsAllowed, input.passingScore, Number(input.shuffleQuestions), req.user.id],
    );
    for (const [sortOrder, questionId] of input.questionIds.entries()) {
      await connection.execute(
        'INSERT INTO quiz_questions(quiz_id,question_id,sort_order) VALUES(?,?,?)',
        [quizResult.insertId, questionId, sortOrder],
      );
    }
    await connection.execute(
      'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
      [req.user.id, 'buat kuis', `Kuis ID ${quizResult.insertId}`],
    );
    await connection.commit();
    return res.status(201).json({ id: String(quizResult.insertId), message: 'Kuis dibuat sebagai draf.' });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.patch('/teacher/quizzes/:id', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isPositiveId(id)) return res.status(400).json({ message: 'ID kuis tidak valid.' });
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [[current]] = await connection.execute('SELECT * FROM quizzes WHERE id=? AND created_by=? LIMIT 1 FOR UPDATE', [id, req.user.id]);
    if (!current) {
      await connection.rollback();
      return res.status(404).json({ message: 'Kuis tidak ditemukan atau bukan milik akun ini.' });
    }
    const input = validateQuizInput(req.body || {}, current);
    if (!input) {
      await connection.rollback();
      return res.status(400).json({ message: 'Data kuis tidak valid.' });
    }
    let questionIds = input.questionIds;
    if (questionIds === undefined) {
      const [rows] = await connection.execute('SELECT question_id FROM quiz_questions WHERE quiz_id=? ORDER BY sort_order', [id]);
      questionIds = rows.map((row) => String(row.question_id));
    }
    if (!questionIds.length && input.isPublished) {
      await connection.rollback();
      return res.status(400).json({ message: 'Kuis harus memiliki soal aktif sebelum diterbitkan.' });
    }
    if (questionIds.length && (input.questionIds !== undefined || input.isPublished)) {
      const placeholders = questionIds.map(() => '?').join(',');
      const [ownedQuestions] = await connection.execute(
        `SELECT id FROM questions WHERE created_by=? AND is_active=1 AND id IN (${placeholders})`,
        [req.user.id, ...questionIds],
      );
      if (ownedQuestions.length !== questionIds.length) {
        await connection.rollback();
        return res.status(400).json({ message: 'Kuis hanya dapat berisi soal aktif milik guru ini.' });
      }
    }
    await connection.execute(
      'UPDATE quizzes SET title=?,topic=?,time_limit_seconds=?,attempts_allowed=?,passing_score=?,shuffle_questions=?,is_published=? WHERE id=? AND created_by=?',
      [input.title, input.topic, input.timeLimitSeconds, input.attemptsAllowed, input.passingScore, Number(input.shuffleQuestions), Number(input.isPublished), id, req.user.id],
    );
    if (input.questionIds !== undefined) {
      await connection.execute('DELETE FROM quiz_questions WHERE quiz_id=?', [id]);
      for (const [sortOrder, questionId] of questionIds.entries()) {
        await connection.execute('INSERT INTO quiz_questions(quiz_id,question_id,sort_order) VALUES(?,?,?)', [id, questionId, sortOrder]);
      }
    }
    await connection.execute(
      'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
      [req.user.id, input.isPublished ? 'terbitkan kuis' : 'ubah kuis', `Kuis ID ${id}`],
    );
    await connection.commit();
    return res.json({ message: input.isPublished ? 'Kuis diterbitkan.' : 'Kuis diperbarui sebagai draf.' });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.delete('/teacher/quizzes/:id', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isPositiveId(id)) return res.status(400).json({ message: 'ID kuis tidak valid.' });
  const [[quiz]] = await db.execute('SELECT id FROM quizzes WHERE id=? AND created_by=? LIMIT 1', [id, req.user.id]);
  if (!quiz) return res.status(404).json({ message: 'Kuis tidak ditemukan atau bukan milik akun ini.' });
  await db.execute('UPDATE quizzes SET is_published=0 WHERE id=? AND created_by=?', [id, req.user.id]);
  await db.execute('INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)', [req.user.id, 'nonaktifkan kuis', `Kuis ID ${id}`]);
  return res.json({ message: 'Kuis dinonaktifkan tanpa menghapus riwayat pengerjaan.' });
}));

router.get('/teacher/materials', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    'SELECT id,title,topic,content,status,media_json,created_by FROM materials WHERE created_by=? OR created_by IS NULL ORDER BY id DESC',
    [req.user.id],
  );
  return res.json({
    items: rows.map((row) => ({
      id: String(row.id),
      title: row.title,
      topic: row.topic,
      content: row.content,
      status: row.status,
      owned: String(row.created_by) === req.user.id,
      media: publicMaterialMedia(parseMaterialMedia(row.media_json)),
    })),
  });
}));

router.post('/teacher/materials', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const { title, content, topic = 'glb' } = req.body || {};
  if (!validText(title, 180) || !validText(content, 100000) || !TOPICS.includes(topic)) {
    return res.status(400).json({ message: 'Judul, isi materi, atau topik tidak valid.' });
  }
  const [result] = await db.execute(
    'INSERT INTO materials(title,topic,content,created_by,status) VALUES(?,?,?,?,\'draf\')',
    [title.trim(), topic, content.trim(), req.user.id],
  );
  await db.execute(
    'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
    [req.user.id, 'tambah materi', title.trim()],
  );
  return res.status(201).json({ id: String(result.insertId), message: 'Materi disimpan sebagai draf.' });
}));

router.patch('/teacher/materials/:id', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { title, content, topic, status } = req.body || {};
  if (!isPositiveId(id) || !validText(title, 180) || !validText(content, 100000)
    || !TOPICS.includes(topic) || !['draf', 'terbit', 'arsip'].includes(status)) {
    return res.status(400).json({ message: 'Data materi tidak valid.' });
  }
  const [result] = await db.execute(
    'UPDATE materials SET title=?,content=?,topic=?,status=? WHERE id=? AND created_by=?',
    [title.trim(), content.trim(), topic, status, id, req.user.id],
  );
  if (!result.affectedRows) {
    const [[owned]] = await db.execute('SELECT id FROM materials WHERE id=? AND created_by=?', [id, req.user.id]);
    if (!owned) return res.status(404).json({ message: 'Materi tidak ditemukan atau bukan milik akun ini.' });
  }
  await db.execute(
    'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
    [req.user.id, 'ubah materi', `Materi ID ${id}; status=${status}`],
  );
  return res.json({ message: 'Materi diperbarui.' });
}));

router.post('/teacher/materials/:id/media', authenticate, authorize('guru'), receiveMaterialUpload, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const file = req.file;
  if (!isPositiveId(id) || !file) {
    if (file) await removeStoredMedia({ storageName: file.filename });
    return res.status(400).json({ message: 'ID materi tidak valid atau file belum dipilih.' });
  }
  if (!await hasValidMediaSignature(file.path, file.mimetype)) {
    await removeStoredMedia({ storageName: file.filename });
    return res.status(415).json({ message: 'Isi file tidak sesuai dengan format media yang diizinkan.' });
  }
  const validation = validateMediaDescription(file, req.body || {});
  if (validation.error) {
    await removeStoredMedia({ storageName: file.filename });
    return res.status(400).json({ message: validation.error });
  }

  const connection = await db.getConnection();
  let committed = false;
  try {
    await connection.beginTransaction();
    const [[material]] = await connection.execute(
      'SELECT id,status,media_json FROM materials WHERE id=? AND created_by=? LIMIT 1 FOR UPDATE',
      [id, req.user.id],
    );
    if (!material || material.status === 'arsip') {
      await connection.rollback();
      await removeStoredMedia({ storageName: file.filename });
      return res.status(404).json({ message: 'Materi tidak ditemukan atau tidak dapat menerima media.' });
    }
    const media = parseMaterialMedia(material.media_json);
    media.push(validation.value);
    await connection.execute('UPDATE materials SET media_json=? WHERE id=?', [JSON.stringify(media), id]);
    await connection.execute(
      'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
      [req.user.id, 'unggah media materi', `Materi ID ${id}; tipe=${validation.value.type}`],
    );
    await connection.commit();
    committed = true;
    return res.status(201).json({
      message: 'Media berhasil diunggah.',
      media: publicMaterialMedia([validation.value])[0],
    });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
    if (!committed) await removeStoredMedia({ storageName: file.filename });
  }
}));

router.delete('/teacher/materials/:id/media/:mediaId', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const { id, mediaId } = req.params;
  if (!isPositiveId(id) || !/^[\da-f-]{36}$/i.test(mediaId)) {
    return res.status(400).json({ message: 'ID materi atau media tidak valid.' });
  }
  const [[material]] = await db.execute(
    'SELECT media_json FROM materials WHERE id=? AND created_by=? LIMIT 1',
    [id, req.user.id],
  );
  if (!material) return res.status(404).json({ message: 'Materi tidak ditemukan atau bukan milik akun ini.' });
  const media = parseMaterialMedia(material.media_json);
  const removed = media.find((item) => item.id === mediaId);
  if (!removed) return res.status(404).json({ message: 'Media tidak ditemukan.' });
  await db.execute('UPDATE materials SET media_json=? WHERE id=? AND created_by=?', [JSON.stringify(media.filter((item) => item.id !== mediaId)), id, req.user.id]);
  await removeStoredMedia(removed);
  await db.execute(
    'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
    [req.user.id, 'hapus media materi', `Materi ID ${id}`],
  );
  return res.json({ message: 'Media dihapus.' });
}));

router.delete('/teacher/materials/:id', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isPositiveId(id)) {
    return res.status(400).json({ message: 'ID materi tidak valid.' });
  }
  const [[material]] = await db.execute(
    'SELECT media_json FROM materials WHERE id=? AND created_by=? LIMIT 1',
    [id, req.user.id],
  );
  if (!material) {
    return res.status(404).json({ message: 'Materi tidak ditemukan atau bukan milik akun ini.' });
  }
  const [result] = await db.execute(
    'DELETE FROM materials WHERE id=? AND created_by=?',
    [id, req.user.id],
  );
  if (!result.affectedRows) {
    return res.status(404).json({ message: 'Materi tidak ditemukan atau bukan milik akun ini.' });
  }
  await db.execute(
    'INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)',
    [req.user.id, 'hapus materi', `Materi ID ${id}`],
  );
  for (const media of parseMaterialMedia(material.media_json)) {
    await removeStoredMedia(media);
  }
  return res.json({ message: 'Materi dihapus.' });
}));

router.get('/teacher/questions', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    `SELECT id,question,topic,explanation,option_a,option_b,option_c,option_d,correct_option,
      question_type,numeric_answer,tolerance_percent,is_active
      FROM questions WHERE created_by=? ORDER BY id DESC`,
    [req.user.id],
  );
  return res.json({ items: rows.map((row) => ({
    id: String(row.id),
    title: row.question,
    content: row.explanation,
    topic: row.topic,
    options: [row.option_a, row.option_b, row.option_c, row.option_d],
    correctOption: Number(row.correct_option),
    questionType: row.question_type,
    numericAnswer: row.numeric_answer === null ? '' : String(row.numeric_answer),
    tolerancePercent: Number(row.tolerance_percent),
    isActive: Boolean(Number(row.is_active)),
  })) });
}));

router.post('/teacher/questions', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const input = validateQuestionInput(req.body || {});
  if (!input) return res.status(400).json({ message: 'Data soal tidak valid.' });
  const [result] = await db.execute(
    `INSERT INTO questions
      (question,option_a,option_b,option_c,option_d,correct_option,explanation,topic,numeric_answer,tolerance_percent,question_type,created_by,is_active)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1)`,
    [
      input.title, ...input.options, input.correctOption, input.content, input.topic,
      input.numericAnswer, input.tolerancePercent, input.questionType, req.user.id,
    ],
  );
  await db.execute('INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)', [req.user.id, 'buat soal', `Soal ID ${result.insertId}`]);
  return res.status(201).json({ id: String(result.insertId), message: 'Soal berhasil ditambahkan.' });
}));

router.patch('/teacher/questions/:id', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isPositiveId(id)) return res.status(400).json({ message: 'ID soal tidak valid.' });
  const input = validateQuestionInput(req.body || {});
  if (!input) return res.status(400).json({ message: 'Data soal tidak valid.' });
  const [result] = await db.execute(
    `UPDATE questions SET question=?,option_a=?,option_b=?,option_c=?,option_d=?,correct_option=?,
      explanation=?,topic=?,numeric_answer=?,tolerance_percent=?,question_type=?
      WHERE id=? AND created_by=? AND is_active=1`,
    [
      input.title, ...input.options, input.correctOption, input.content, input.topic,
      input.numericAnswer, input.tolerancePercent, input.questionType, id, req.user.id,
    ],
  );
  if (!result.affectedRows) return res.status(404).json({ message: 'Soal tidak ditemukan atau bukan milik akun ini.' });
  await db.execute('INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)', [req.user.id, 'ubah soal', `Soal ID ${id}`]);
  return res.json({ message: 'Soal diperbarui.' });
}));

router.delete('/teacher/questions/:id', authenticate, authorize('guru'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isPositiveId(id)) return res.status(400).json({ message: 'ID soal tidak valid.' });
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute('UPDATE questions SET is_active=0 WHERE id=? AND created_by=? AND is_active=1', [id, req.user.id]);
    if (!result.affectedRows) {
      await connection.rollback();
      return res.status(404).json({ message: 'Soal tidak ditemukan atau bukan milik akun ini.' });
    }
    await connection.execute(
      'UPDATE quizzes q JOIN quiz_questions qq ON qq.quiz_id=q.id SET q.is_published=0 WHERE qq.question_id=? AND q.created_by=?',
      [id, req.user.id],
    );
    await connection.execute('INSERT INTO activity_logs(user_id,activity,detail) VALUES(?,?,?)', [req.user.id, 'nonaktifkan soal', `Soal ID ${id}`]);
    await connection.commit();
    return res.json({ message: 'Soal dinonaktifkan; kuis terkait disimpan sebagai draf dan riwayat tetap utuh.' });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.post('/quizzes/:id/submit', authenticate, authorize('siswa'), (req, res) => {
  return res.status(410).json({ message: 'Gunakan alur mulai kuis dan kirim jawaban pada percobaan aktif.' });
});

export default router;
