import db from '../db.js';

const TOPICS = ['glb', 'glbb', 'parabola'];

function average(values) {
  return values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2)) : 0;
}

function summarizeScores(rows) {
  const scores = rows.map((row) => Number(row.score)).filter(Number.isFinite);
  const passed = rows.filter((row) => Number(row.score) >= Number(row.passing_score)).length;
  return {
    attempts: rows.length,
    average: average(scores),
    highest: scores.length ? Math.max(...scores) : 0,
    lowest: scores.length ? Math.min(...scores) : 0,
    passed,
    passPercentage: rows.length ? Number((passed / rows.length * 100).toFixed(2)) : 0,
  };
}

function sortRecent(items) {
  return items
    .sort((left, right) => new Date(right.occurredAt).getTime() - new Date(left.occurredAt).getTime())
    .slice(0, 10);
}

export async function getStudentDashboard(studentId) {
  const [materialRows] = await db.execute(
    `SELECT m.id,m.title,m.topic,p.last_section,p.is_completed,p.updated_at
      FROM materials m
      LEFT JOIN material_progress p ON p.material_id=m.id AND p.student_id=?
      WHERE m.status='terbit' ORDER BY m.sort_order,m.id`,
    [studentId],
  );
  const materials = materialRows.map((row) => ({
    id: String(row.id),
    title: row.title,
    topic: row.topic,
    lastSection: row.last_section,
    isCompleted: Boolean(Number(row.is_completed || 0)),
    updatedAt: row.updated_at,
  }));
  const byTopic = TOPICS.map((topic) => {
    const topicMaterials = materials.filter((material) => material.topic === topic);
    const completed = topicMaterials.filter((material) => material.isCompleted).length;
    return {
      topic,
      total: topicMaterials.length,
      completed,
      percentage: topicMaterials.length ? Number((completed / topicMaterials.length * 100).toFixed(2)) : 0,
      materials: topicMaterials,
    };
  });

  const [scoreRows] = await db.execute(
    `SELECT qa.score,COALESCE(qa.passing_score_snapshot,q.passing_score) AS passing_score
      FROM quiz_attempts qa JOIN quizzes q ON q.id=qa.quiz_id
      WHERE qa.user_id=? AND qa.finished_at IS NOT NULL`,
    [studentId],
  );
  const [attemptRows] = await db.execute(
    `SELECT qa.id,qa.quiz_id,COALESCE(qa.quiz_title_snapshot,q.title) AS title,qa.score,
      qa.started_at,qa.finished_at,COALESCE(qa.passing_score_snapshot,q.passing_score) AS passing_score
      FROM quiz_attempts qa JOIN quizzes q ON q.id=qa.quiz_id
      WHERE qa.user_id=? AND qa.finished_at IS NOT NULL ORDER BY qa.finished_at DESC LIMIT 10`,
    [studentId],
  );
  const [classRows] = await db.execute(
    `SELECT c.id,c.name,c.description,c.class_code,c.is_active,c.teacher_id,u.name AS teacher_name,cm.joined_at
      FROM class_members cm JOIN classes c ON c.id=cm.class_id
      JOIN users u ON u.id=c.teacher_id
      WHERE cm.student_id=? AND cm.left_at IS NULL ORDER BY cm.joined_at DESC`,
    [studentId],
  );
  const [progressActivities] = await db.execute(
    `SELECT m.title,m.topic,p.last_section,p.updated_at AS occurred_at
      FROM material_progress p JOIN materials m ON m.id=p.material_id
      WHERE p.student_id=? AND m.status='terbit' ORDER BY p.updated_at DESC LIMIT 10`,
    [studentId],
  );
  const [quizActivities] = await db.execute(
    `SELECT COALESCE(qa.quiz_title_snapshot,q.title) AS title,qa.score,qa.finished_at AS occurred_at
      FROM quiz_attempts qa JOIN quizzes q ON q.id=qa.quiz_id
      WHERE qa.user_id=? AND qa.finished_at IS NOT NULL ORDER BY qa.finished_at DESC LIMIT 10`,
    [studentId],
  );
  const recentActivities = sortRecent([
    ...progressActivities.map((row) => ({
      type: 'materi',
      title: row.title,
      detail: row.last_section ? `Bagian terakhir: ${row.last_section}` : 'Materi dibuka',
      topic: row.topic,
      occurredAt: row.occurred_at,
    })),
    ...quizActivities.map((row) => ({
      type: 'kuis',
      title: row.title,
      detail: `Nilai ${Number(row.score)}`,
      occurredAt: row.occurred_at,
    })),
  ]);
  const latestMaterial = materials
    .filter((material) => material.updatedAt)
    .sort((left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime())[0] || null;
  const completedCount = materials.filter((material) => material.isCompleted).length;
  const scores = summarizeScores(scoreRows);

  return {
    summary: {
      totalMaterials: materials.length,
      completedMaterials: completedCount,
      inProgressMaterials: materials.filter((material) => material.lastSection && !material.isCompleted).length,
      totalClasses: classRows.length,
      ...scores,
    },
    topics: byTopic,
    materials,
    lastOpened: latestMaterial,
    attempts: attemptRows.map((row) => ({
      id: String(row.id),
      quizId: String(row.quiz_id),
      title: row.title,
      score: Number(row.score),
      passingScore: Number(row.passing_score),
      passed: Number(row.score) >= Number(row.passing_score),
      startedAt: row.started_at,
      finishedAt: row.finished_at,
    })),
    classes: classRows.map((row) => ({
      id: String(row.id),
      name: row.name,
      description: row.description,
      classCode: row.class_code,
      isActive: Boolean(Number(row.is_active)),
      teacherId: String(row.teacher_id),
      teacherName: row.teacher_name,
      joinedAt: row.joined_at,
    })),
    recentActivities,
  };
}

export async function getTeacherDashboard(teacherId) {
  const [classes] = await db.execute(
    `SELECT c.id,c.name,c.description,c.class_code,c.is_active,c.created_at,COUNT(DISTINCT cm.student_id) AS student_count
      FROM classes c LEFT JOIN class_members cm ON cm.class_id=c.id AND cm.left_at IS NULL
      WHERE c.teacher_id=? GROUP BY c.id ORDER BY c.created_at DESC`,
    [teacherId],
  );
  const [[studentCount]] = await db.execute(
    'SELECT COUNT(DISTINCT cm.student_id) AS total FROM classes c JOIN class_members cm ON cm.class_id=c.id WHERE c.teacher_id=? AND cm.left_at IS NULL',
    [teacherId],
  );
  const [[contentCounts]] = await db.execute(
    `SELECT
      (SELECT COUNT(*) FROM materials WHERE created_by=? AND status='terbit') AS published_materials,
      (SELECT COUNT(*) FROM quizzes WHERE created_by=? AND is_published=1) AS published_quizzes`,
    [teacherId, teacherId],
  );
  const [attempts] = await db.execute(
    `SELECT qa.id,qa.score,COALESCE(qa.passing_score_snapshot,q.passing_score) AS passing_score
      FROM quiz_attempts qa JOIN quizzes q ON q.id=qa.quiz_id
      WHERE q.created_by=? AND qa.finished_at IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM class_members cm JOIN classes c ON c.id=cm.class_id
          WHERE cm.student_id=qa.user_id AND c.teacher_id=? AND cm.left_at IS NULL AND qa.started_at>=cm.joined_at
        )`,
    [teacherId, teacherId],
  );
  const [quizRows] = await db.execute(
    `SELECT q.id,q.title,q.topic,COUNT(qa.id) AS attempts,
      ROUND(AVG(qa.score),2) AS average_score,MAX(qa.score) AS highest_score,MIN(qa.score) AS lowest_score,
      SUM(qa.score>=COALESCE(qa.passing_score_snapshot,q.passing_score)) AS passed
      FROM quizzes q
      LEFT JOIN quiz_attempts qa ON qa.quiz_id=q.id AND qa.finished_at IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM class_members cm JOIN classes c ON c.id=cm.class_id
          WHERE cm.student_id=qa.user_id AND c.teacher_id=? AND cm.left_at IS NULL AND qa.started_at>=cm.joined_at
        )
      WHERE q.created_by=? GROUP BY q.id ORDER BY q.created_at DESC`,
    [teacherId, teacherId],
  );
  const [materialRows] = await db.execute(
    `SELECT m.id,m.title,m.topic,COUNT(DISTINCT students.student_id) AS student_count,
      COUNT(DISTINCT CASE WHEN p.is_completed=1 THEN students.student_id END) AS completed_count
      FROM materials m
      LEFT JOIN (
        SELECT DISTINCT cm.student_id FROM class_members cm JOIN classes c ON c.id=cm.class_id
        WHERE c.teacher_id=? AND cm.left_at IS NULL
      ) students ON 1=1
      LEFT JOIN material_progress p ON p.material_id=m.id AND p.student_id=students.student_id
      WHERE m.created_by=? AND m.status='terbit'
      GROUP BY m.id ORDER BY m.title`,
    [teacherId, teacherId],
  );
  const [questionRows] = await db.execute(
    `SELECT a.question_id,q.question,q.topic,COUNT(*) AS answer_count,
      SUM(a.is_correct=0) AS incorrect_count
      FROM answers a JOIN quiz_attempts qa ON qa.id=a.attempt_id
      JOIN quizzes quiz ON quiz.id=qa.quiz_id
      JOIN questions q ON q.id=a.question_id
      WHERE quiz.created_by=? AND qa.finished_at IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM class_members cm JOIN classes c ON c.id=cm.class_id
          WHERE cm.student_id=qa.user_id AND c.teacher_id=? AND cm.left_at IS NULL AND qa.started_at>=cm.joined_at
        )
      GROUP BY a.question_id,q.question,q.topic ORDER BY incorrect_count DESC,answer_count DESC LIMIT 10`,
    [teacherId, teacherId],
  );
  const [materialActivities] = await db.execute(
    `SELECT DISTINCT u.name AS student_name,m.title,m.topic,p.updated_at AS occurred_at,p.last_section
      FROM material_progress p JOIN materials m ON m.id=p.material_id
      JOIN users u ON u.id=p.student_id
      WHERE (m.created_by=? OR m.created_by IS NULL) AND m.status='terbit'
        AND EXISTS (
          SELECT 1 FROM class_members cm JOIN classes c ON c.id=cm.class_id
          WHERE cm.student_id=p.student_id AND c.teacher_id=? AND cm.left_at IS NULL AND p.updated_at>=cm.joined_at
        )
      ORDER BY p.updated_at DESC LIMIT 10`,
    [teacherId, teacherId],
  );
  const [quizActivities] = await db.execute(
    `SELECT u.name AS student_name,COALESCE(qa.quiz_title_snapshot,q.title) AS title,
      qa.score,qa.finished_at AS occurred_at
      FROM quiz_attempts qa JOIN quizzes q ON q.id=qa.quiz_id
      JOIN users u ON u.id=qa.user_id
      WHERE q.created_by=? AND qa.finished_at IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM class_members cm JOIN classes c ON c.id=cm.class_id
          WHERE cm.student_id=qa.user_id AND c.teacher_id=? AND cm.left_at IS NULL AND qa.started_at>=cm.joined_at
        )
      ORDER BY qa.finished_at DESC LIMIT 10`,
    [teacherId, teacherId],
  );
  const recentActivities = sortRecent([
    ...materialActivities.map((row) => ({
      type: 'materi',
      studentName: row.student_name,
      title: row.title,
      detail: row.last_section ? `Bagian terakhir: ${row.last_section}` : 'Materi dibuka',
      topic: row.topic,
      occurredAt: row.occurred_at,
    })),
    ...quizActivities.map((row) => ({
      type: 'kuis',
      studentName: row.student_name,
      title: row.title,
      detail: `Nilai ${Number(row.score)}`,
      occurredAt: row.occurred_at,
    })),
  ]);
  const scoreSummary = summarizeScores(attempts);
  const materialCompletion = materialRows.map((row) => ({
    id: String(row.id),
    title: row.title,
    topic: row.topic,
    studentCount: Number(row.student_count),
    completedCount: Number(row.completed_count),
    completionPercentage: Number(row.student_count)
      ? Number((Number(row.completed_count) / Number(row.student_count) * 100).toFixed(2))
      : 0,
  }));

  return {
    counts: {
      classes: classes.length,
      students: Number(studentCount.total),
      publishedMaterials: Number(contentCounts.published_materials),
      publishedQuizzes: Number(contentCounts.published_quizzes),
    },
    scores: scoreSummary,
    classes: classes.map((row) => ({
      id: String(row.id),
      name: row.name,
      description: row.description,
      classCode: row.class_code,
      isActive: Boolean(Number(row.is_active)),
      studentCount: Number(row.student_count),
    })),
    quizComparisons: quizRows.map((row) => ({
      id: String(row.id),
      title: row.title,
      topic: row.topic,
      attempts: Number(row.attempts),
      averageScore: Number(row.average_score || 0),
      highestScore: Number(row.highest_score || 0),
      lowestScore: Number(row.lowest_score || 0),
      passed: Number(row.passed || 0),
      passPercentage: Number(row.attempts) ? Number((Number(row.passed || 0) / Number(row.attempts) * 100).toFixed(2)) : 0,
    })),
    materialCompletion,
    highestCompletion: [...materialCompletion].sort((a, b) => b.completionPercentage - a.completionPercentage)[0] || null,
    lowestCompletion: [...materialCompletion].sort((a, b) => a.completionPercentage - b.completionPercentage)[0] || null,
    hardestQuestions: questionRows.map((row) => ({
      questionId: String(row.question_id),
      question: row.question,
      topic: row.topic,
      answerCount: Number(row.answer_count),
      incorrectCount: Number(row.incorrect_count),
      incorrectPercentage: Number(row.answer_count) ? Number((Number(row.incorrect_count) / Number(row.answer_count) * 100).toFixed(2)) : 0,
    })),
    recentActivities,
  };
}

export async function getTeacherClassReport(teacherId, classId) {
  const [[classRow]] = await db.execute(
    'SELECT id,name,description,class_code,is_active,created_at FROM classes WHERE id=? AND teacher_id=? LIMIT 1',
    [classId, teacherId],
  );
  if (!classRow) return null;

  const [students] = await db.execute(
    `SELECT u.id,u.name,u.email,cm.joined_at,cm.left_at,
      COUNT(DISTINCT CASE WHEN mp.is_completed=1 THEN m.id END) AS completed_materials,
      COUNT(DISTINCT CASE WHEN mp.last_section IS NOT NULL THEN m.id END) AS started_materials
      FROM class_members cm JOIN users u ON u.id=cm.student_id
      LEFT JOIN materials m ON m.status='terbit' AND (m.created_by=? OR m.created_by IS NULL)
      LEFT JOIN material_progress mp ON mp.student_id=u.id AND mp.material_id=m.id
        AND mp.updated_at>=cm.joined_at AND mp.updated_at<=COALESCE(cm.left_at,NOW())
      WHERE cm.class_id=?
      GROUP BY u.id,u.name,u.email,cm.joined_at,cm.left_at ORDER BY u.name`,
    [teacherId, classId],
  );
  const [attemptRows] = await db.execute(
    `SELECT qa.id,qa.quiz_id,qa.user_id,u.name AS student_name,
      COALESCE(qa.quiz_title_snapshot,q.title) AS quiz_title,q.topic,qa.score,
      COALESCE(qa.passing_score_snapshot,q.passing_score) AS passing_score,
      qa.started_at,qa.finished_at,COALESCE(qa.duration_seconds,TIMESTAMPDIFF(SECOND,qa.started_at,qa.finished_at)) AS duration_seconds
      FROM class_members cm JOIN users u ON u.id=cm.student_id
      JOIN quiz_attempts qa ON qa.user_id=cm.student_id AND qa.started_at>=cm.joined_at
        AND qa.started_at<=COALESCE(cm.left_at,NOW()) AND qa.finished_at IS NOT NULL
      JOIN quizzes q ON q.id=qa.quiz_id AND q.created_by=?
      WHERE cm.class_id=? ORDER BY qa.finished_at DESC`,
    [teacherId, classId],
  );
  const [quizRows] = await db.execute(
    `SELECT q.id,q.title,q.topic FROM quizzes q
      WHERE q.created_by=? ORDER BY q.created_at DESC`,
    [teacherId],
  );
  const [questionRows] = await db.execute(
    `SELECT a.question_id,q.question,q.topic,COUNT(*) AS answer_count,SUM(a.is_correct=0) AS incorrect_count
      FROM class_members cm JOIN quiz_attempts qa ON qa.user_id=cm.student_id AND qa.started_at>=cm.joined_at
        AND qa.started_at<=COALESCE(cm.left_at,NOW()) AND qa.finished_at IS NOT NULL
      JOIN quizzes quiz ON quiz.id=qa.quiz_id AND quiz.created_by=?
      JOIN answers a ON a.attempt_id=qa.id JOIN questions q ON q.id=a.question_id
      WHERE cm.class_id=?
      GROUP BY a.question_id,q.question,q.topic ORDER BY incorrect_count DESC,answer_count DESC`,
    [teacherId, classId],
  );
  const [materialRows] = await db.execute(
    `SELECT m.id,m.title,m.topic,COUNT(DISTINCT cm.student_id) AS student_count,
      COUNT(DISTINCT CASE WHEN mp.is_completed=1 THEN cm.student_id END) AS completed_count
      FROM materials m CROSS JOIN class_members cm
      LEFT JOIN material_progress mp ON mp.material_id=m.id AND mp.student_id=cm.student_id
        AND mp.updated_at>=cm.joined_at AND mp.updated_at<=COALESCE(cm.left_at,NOW())
      WHERE cm.class_id=? AND m.status='terbit' AND (m.created_by=? OR m.created_by IS NULL)
      GROUP BY m.id ORDER BY m.title`,
    [classId, teacherId],
  );
  const [materialActivities] = await db.execute(
    `SELECT u.name AS student_name,m.title,m.topic,p.last_section,p.updated_at AS occurred_at
      FROM material_progress p JOIN class_members cm ON cm.student_id=p.student_id AND cm.class_id=?
      JOIN users u ON u.id=p.student_id JOIN materials m ON m.id=p.material_id
      WHERE m.status='terbit' AND (m.created_by=? OR m.created_by IS NULL)
        AND p.updated_at>=cm.joined_at AND p.updated_at<=COALESCE(cm.left_at,NOW())
      ORDER BY p.updated_at DESC LIMIT 15`,
    [classId, teacherId],
  );

  const attempts = attemptRows.map((row) => ({
    id: String(row.id),
    quizId: String(row.quiz_id),
    studentId: String(row.user_id),
    studentName: row.student_name,
    quizTitle: row.quiz_title,
    topic: row.topic,
    score: Number(row.score),
    passingScore: Number(row.passing_score),
    passed: Number(row.score) >= Number(row.passing_score),
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    durationSeconds: Number(row.duration_seconds || 0),
  }));
  const scoreSummary = summarizeScores(attempts.map((attempt) => ({
    score: attempt.score,
    passing_score: attempt.passingScore,
  })));
  const activeStudentCount = students.filter((row) => row.left_at === null).length;
  const studentsWithStats = students.map((row) => {
    const studentAttempts = attempts.filter((attempt) => attempt.studentId === String(row.id));
    const scores = summarizeScores(studentAttempts.map((attempt) => ({
      score: attempt.score,
      passing_score: attempt.passingScore,
    })));
    return {
      id: String(row.id),
      name: row.name,
      email: row.email,
      joinedAt: row.joined_at,
      leftAt: row.left_at,
      isActive: row.left_at === null,
      completedMaterials: Number(row.completed_materials),
      startedMaterials: Number(row.started_materials),
      ...scores,
    };
  });
  const comparisons = quizRows.map((quiz) => {
    const quizAttempts = attempts.filter((attempt) => attempt.quizId === String(quiz.id));
    const scores = summarizeScores(quizAttempts.map((attempt) => ({
      score: attempt.score,
      passing_score: attempt.passingScore,
    })));
    return {
      id: String(quiz.id),
      title: quiz.title,
      topic: quiz.topic,
      ...scores,
    };
  });
  const materialProgress = materialRows.map((row) => ({
    id: String(row.id),
    title: row.title,
    topic: row.topic,
    studentCount: Number(row.student_count),
    completedCount: Number(row.completed_count),
    completionPercentage: Number(row.student_count)
      ? Number((Number(row.completed_count) / Number(row.student_count) * 100).toFixed(2))
      : 0,
  }));
  const [quizActivities] = await db.execute(
    `SELECT u.name AS student_name,COALESCE(qa.quiz_title_snapshot,q.title) AS title,qa.score,
      qa.finished_at AS occurred_at
      FROM class_members cm JOIN users u ON u.id=cm.student_id
      JOIN quiz_attempts qa ON qa.user_id=cm.student_id AND qa.started_at>=cm.joined_at
        AND qa.started_at<=COALESCE(cm.left_at,NOW()) AND qa.finished_at IS NOT NULL
      JOIN quizzes q ON q.id=qa.quiz_id AND q.created_by=?
      WHERE cm.class_id=? ORDER BY qa.finished_at DESC LIMIT 15`,
    [teacherId, classId],
  );
  const recentActivities = sortRecent([
    ...materialActivities.map((row) => ({
      type: 'materi',
      studentName: row.student_name,
      title: row.title,
      detail: row.last_section ? `Bagian terakhir: ${row.last_section}` : 'Materi dibuka',
      topic: row.topic,
      occurredAt: row.occurred_at,
    })),
    ...quizActivities.map((row) => ({
      type: 'kuis',
      studentName: row.student_name,
      title: row.title,
      detail: `Nilai ${Number(row.score)}`,
      occurredAt: row.occurred_at,
    })),
  ]);

  return {
    class: {
      id: String(classRow.id),
      name: classRow.name,
      description: classRow.description,
      classCode: classRow.class_code,
      isActive: Boolean(Number(classRow.is_active)),
      createdAt: classRow.created_at,
    },
    summary: {
      students: activeStudentCount,
      formerStudents: students.length - activeStudentCount,
      ...scoreSummary,
      materialsWithProgress: materialProgress.length,
      highestCompletion: [...materialProgress].sort((a, b) => b.completionPercentage - a.completionPercentage)[0] || null,
      lowestCompletion: [...materialProgress].sort((a, b) => a.completionPercentage - b.completionPercentage)[0] || null,
    },
    students: studentsWithStats,
    attempts,
    quizComparisons: comparisons,
    hardestQuestions: questionRows.map((row) => ({
      questionId: String(row.question_id),
      question: row.question,
      topic: row.topic,
      answerCount: Number(row.answer_count),
      incorrectCount: Number(row.incorrect_count),
      incorrectPercentage: Number(row.answer_count) ? Number((Number(row.incorrect_count) / Number(row.answer_count) * 100).toFixed(2)) : 0,
    })),
    materialProgress,
    recentActivities,
  };
}
