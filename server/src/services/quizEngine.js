import db from '../db.js';

export function parseNumericAnswer(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim();
  if (!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(text)) return null;
  const number = Number(text.replace(',', '.'));
  return Number.isFinite(number) ? number : null;
}

export function createQuestionSnapshot(row) {
  const options = row.question_type === 'pilihan_ganda'
    ? [row.option_a, row.option_b, row.option_c, row.option_d]
    : [];
  const correctAnswer = row.question_type === 'pilihan_ganda'
    ? { index: Number(row.correct_option), text: options[Number(row.correct_option)] }
    : { value: Number(row.numeric_answer) };

  return {
    id: String(row.id),
    question: row.question,
    questionType: row.question_type,
    options,
    correctOption: Number(row.correct_option),
    numericAnswer: row.numeric_answer === null ? null : Number(row.numeric_answer),
    tolerancePercent: Number(row.tolerance_percent ?? 1),
    correctAnswer,
    explanation: row.explanation,
  };
}

export function toStudentQuestion(question) {
  return {
    id: question.id,
    q: question.question,
    type: question.questionType,
    opts: question.questionType === 'pilihan_ganda' ? question.options : [],
  };
}

export function parseQuestionSnapshot(value) {
  if (!value) return null;
  const parsed = typeof value === 'string' ? JSON.parse(value) : value;
  if (!Array.isArray(parsed) || parsed.some((question) => !question?.id || !question?.question)) {
    throw new Error('Snapshot soal kuis tidak valid.');
  }
  return parsed;
}

export function gradeQuestion(question, submitted) {
  if (question.questionType === 'pilihan_ganda') {
    const text = submitted === undefined || submitted === null ? '' : String(submitted).trim();
    const validChoice = /^(0|1|2|3)$/.test(text);
    return validChoice && Number(text) === question.correctOption;
  }

  const answer = parseNumericAnswer(submitted);
  if (answer === null || question.numericAnswer === null || !Number.isFinite(question.numericAnswer)) return false;
  const tolerance = Math.abs(question.numericAnswer) * question.tolerancePercent / 100;
  return Math.abs(answer - question.numericAnswer) <= tolerance;
}

export function gradeQuiz(questions, answers) {
  const answerMap = answers instanceof Map ? answers : new Map(Object.entries(answers || {}));
  const review = questions.map((question) => {
    const submitted = answerMap.get(question.id) ?? null;
    return {
      id: question.id,
      q: question.question,
      answer: submitted === null ? null : String(submitted),
      correctAnswer: question.correctAnswer,
      isCorrect: gradeQuestion(question, submitted),
      explanation: question.explanation,
    };
  });
  const correct = review.filter((item) => item.isCorrect).length;
  const total = questions.length;

  return {
    correct,
    total,
    score: total ? Number((correct / total * 100).toFixed(2)) : 0,
    review,
  };
}

export async function loadAttemptQuestions(connection, attempt) {
  let questions = parseQuestionSnapshot(attempt.question_snapshot) || [];
  if (questions.length) return questions;

  const [rows] = await connection.execute(
    'SELECT q.id,q.question,q.option_a,q.option_b,q.option_c,q.option_d,q.correct_option,q.question_type,q.numeric_answer,q.tolerance_percent,q.explanation FROM quiz_questions qq JOIN questions q ON q.id=qq.question_id WHERE qq.quiz_id=? ORDER BY qq.sort_order,q.id',
    [attempt.quiz_id],
  );
  questions = rows.map(createQuestionSnapshot);
  if (!questions.length) {
    throw new Error('Percobaan lama tidak memiliki snapshot soal yang dapat dipulihkan.');
  }
  await connection.execute(
    'UPDATE quiz_attempts SET question_snapshot=? WHERE id=? AND question_snapshot IS NULL',
    [JSON.stringify(questions), attempt.id],
  );
  return questions;
}

export async function saveAttemptAnswers(connection, attemptId, questions, answers) {
  for (const [questionId, value] of Object.entries(answers)) {
    const question = questions.find((item) => item.id === questionId);
    if (!question) {
      const error = new Error('Jawaban berisi soal yang bukan bagian dari kuis ini.');
      error.status = 400;
      throw error;
    }
    const answerText = value === null || value === undefined ? null : String(value).trim();
    await connection.execute(
      'INSERT INTO answers(attempt_id,question_id,answer_text,is_correct,question_snapshot) VALUES(?,?,?,0,?) ON DUPLICATE KEY UPDATE answer_text=VALUES(answer_text),question_snapshot=VALUES(question_snapshot)',
      [attemptId, questionId, answerText || null, JSON.stringify(question)],
    );
  }
}

export async function completeAttempt(connection, attempt, submittedAnswers = {}) {
  const questions = await loadAttemptQuestions(connection, attempt);
  await saveAttemptAnswers(connection, attempt.id, questions, submittedAnswers);
  const [savedRows] = await connection.execute(
    'SELECT question_id,answer_text FROM answers WHERE attempt_id=?',
    [attempt.id],
  );
  const answers = new Map(savedRows.map((row) => [String(row.question_id), row.answer_text]));
  const result = gradeQuiz(questions, answers);

  for (const question of questions) {
    await connection.execute(
      'INSERT INTO answers(attempt_id,question_id,answer_text,is_correct,question_snapshot) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE is_correct=VALUES(is_correct),question_snapshot=VALUES(question_snapshot)',
      [
        attempt.id,
        question.id,
        answers.get(question.id) || null,
        Number(result.review.find((item) => item.id === question.id)?.isCorrect || false),
        JSON.stringify(question),
      ],
    );
  }

  await connection.execute(
    'UPDATE quiz_attempts SET score=?,finished_at=NOW(),duration_seconds=LEAST(COALESCE(time_limit_seconds_snapshot,?,600),GREATEST(0,TIMESTAMPDIFF(SECOND,started_at,NOW()))) WHERE id=? AND finished_at IS NULL',
    [result.score, Number(attempt.current_time_limit ?? attempt.time_limit_seconds ?? 600), attempt.id],
  );
  const [[duration]] = await connection.execute(
    'SELECT duration_seconds FROM quiz_attempts WHERE id=?',
    [attempt.id],
  );
  return {
    attemptId: String(attempt.id),
    quizId: String(attempt.quiz_id),
    title: attempt.quiz_title_snapshot || attempt.current_title,
    passingScore: Number(attempt.passing_score_snapshot ?? attempt.current_passing_score),
    ...result,
    passed: result.score >= Number(attempt.passing_score_snapshot ?? attempt.current_passing_score),
    durationSeconds: Number(duration.duration_seconds || 0),
  };
}

export async function finalizeExpiredQuizAttempts(userId) {
  const params = [];
  let ownerFilter = '';
  if (userId) {
    ownerFilter = ' AND qa.user_id=?';
    params.push(userId);
  }
  const [expired] = await db.execute(
    `SELECT qa.id,qa.quiz_id,qa.user_id FROM quiz_attempts qa JOIN quizzes q ON q.id=qa.quiz_id WHERE qa.finished_at IS NULL AND COALESCE(qa.deadline_at,DATE_ADD(qa.started_at,INTERVAL q.time_limit_seconds SECOND))<=NOW()${ownerFilter} ORDER BY qa.started_at LIMIT 100`,
    params,
  );

  for (const item of expired) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const [[attempt]] = await connection.execute(
        'SELECT qa.id,qa.quiz_id,qa.user_id,qa.started_at,qa.finished_at,qa.question_snapshot,qa.quiz_title_snapshot,qa.time_limit_seconds_snapshot,qa.passing_score_snapshot,q.title AS current_title,q.time_limit_seconds AS current_time_limit,q.passing_score AS current_passing_score,(COALESCE(qa.deadline_at,DATE_ADD(qa.started_at,INTERVAL q.time_limit_seconds SECOND))<=NOW()) AS expired FROM quiz_attempts qa JOIN quizzes q ON q.id=qa.quiz_id WHERE qa.id=? AND qa.user_id=? LIMIT 1 FOR UPDATE',
        [item.id, item.user_id],
      );
      if (attempt && !attempt.finished_at && attempt.expired) {
        await completeAttempt(connection, attempt);
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  return expired.length;
}
