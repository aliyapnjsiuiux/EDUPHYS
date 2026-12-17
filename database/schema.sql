CREATE DATABASE IF NOT EXISTS eduphys_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE eduphys_db;

CREATE TABLE IF NOT EXISTS users (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 name VARCHAR(120) NOT NULL,
 email VARCHAR(190) NOT NULL UNIQUE,
 password_hash VARCHAR(255) NOT NULL,
 role ENUM('siswa','guru','admin') NOT NULL DEFAULT 'siswa',
 is_verified TINYINT(1) NOT NULL DEFAULT 0,
 status ENUM('aktif','nonaktif') NOT NULL DEFAULT 'aktif',
 failed_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
 locked_until DATETIME NULL,
 last_login DATETIME NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 INDEX idx_users_role_status(role,status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS auth_tokens (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT UNSIGNED NOT NULL,
 purpose ENUM('verifikasi_email','reset_password') NOT NULL,
 token_hash CHAR(64) NOT NULL UNIQUE,
 expires_at DATETIME NOT NULL,
 used_at DATETIME NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 INDEX idx_auth_tokens_user_purpose(user_id,purpose,used_at),
 INDEX idx_auth_tokens_expiry(expires_at),
 CONSTRAINT fk_auth_tokens_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS auth_sessions (
 jti VARCHAR(64) PRIMARY KEY,
 user_id BIGINT UNSIGNED NOT NULL,
 expires_at DATETIME NOT NULL,
 revoked_at DATETIME NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 INDEX idx_auth_sessions_user(user_id,revoked_at),
 INDEX idx_auth_sessions_expiry(expires_at),
 CONSTRAINT fk_auth_session_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS classes (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 name VARCHAR(120) NOT NULL,
 description VARCHAR(500) NULL,
 class_code VARCHAR(16) NOT NULL UNIQUE,
 teacher_id BIGINT UNSIGNED NOT NULL,
 is_active TINYINT(1) NOT NULL DEFAULT 1,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_classes_teacher FOREIGN KEY(teacher_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS class_members (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 class_id BIGINT UNSIGNED NOT NULL,
 student_id BIGINT UNSIGNED NOT NULL,
 joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 left_at DATETIME NULL,
 UNIQUE KEY uq_class_student(class_id,student_id),
 CONSTRAINT fk_member_class FOREIGN KEY(class_id) REFERENCES classes(id) ON DELETE CASCADE,
 CONSTRAINT fk_member_student FOREIGN KEY(student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS materials (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 title VARCHAR(180) NOT NULL,
 topic ENUM('glb','glbb','parabola') NOT NULL,
 content LONGTEXT NOT NULL,
 status ENUM('draf','terbit','arsip') NOT NULL DEFAULT 'draf',
 sort_order INT NOT NULL DEFAULT 0,
 created_by BIGINT UNSIGNED NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 CONSTRAINT fk_material_author FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS material_progress (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 student_id BIGINT UNSIGNED NOT NULL,
 material_id BIGINT UNSIGNED NOT NULL,
 last_section VARCHAR(120) NULL,
 is_completed TINYINT(1) NOT NULL DEFAULT 0,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 UNIQUE KEY uq_progress(student_id,material_id),
 CONSTRAINT fk_progress_student FOREIGN KEY(student_id) REFERENCES users(id) ON DELETE CASCADE,
 CONSTRAINT fk_progress_material FOREIGN KEY(material_id) REFERENCES materials(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS quizzes (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 title VARCHAR(180) NOT NULL,
 topic ENUM('glb','glbb','parabola','campuran') NOT NULL DEFAULT 'campuran',
 time_limit_seconds INT NOT NULL DEFAULT 600,
 attempts_allowed TINYINT UNSIGNED NOT NULL DEFAULT 3,
 passing_score TINYINT UNSIGNED NOT NULL DEFAULT 75,
 shuffle_questions TINYINT(1) NOT NULL DEFAULT 1,
 is_published TINYINT(1) NOT NULL DEFAULT 1,
 created_by BIGINT UNSIGNED NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_quiz_author FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS questions (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 topic ENUM('glb','glbb','parabola') NOT NULL,
 question TEXT NOT NULL,
 option_a VARCHAR(500) NOT NULL,
 option_b VARCHAR(500) NOT NULL,
 option_c VARCHAR(500) NOT NULL,
 option_d VARCHAR(500) NOT NULL,
 correct_option TINYINT UNSIGNED NOT NULL,
 explanation TEXT NOT NULL,
 numeric_answer DECIMAL(14,4) NULL,
 tolerance_percent DECIMAL(5,2) NOT NULL DEFAULT 1.00,
 question_type ENUM('pilihan_ganda','isian_angka') NOT NULL DEFAULT 'pilihan_ganda',
 is_active TINYINT(1) NOT NULL DEFAULT 1,
 created_by BIGINT UNSIGNED NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_question_author FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE SET NULL,
 CHECK(correct_option BETWEEN 0 AND 3)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS quiz_questions (
 quiz_id BIGINT UNSIGNED NOT NULL,
 question_id BIGINT UNSIGNED NOT NULL,
 sort_order INT NOT NULL DEFAULT 0,
 PRIMARY KEY(quiz_id,question_id),
 CONSTRAINT fk_qq_quiz FOREIGN KEY(quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
 CONSTRAINT fk_qq_question FOREIGN KEY(question_id) REFERENCES questions(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS quiz_attempts (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT UNSIGNED NOT NULL,
 quiz_id BIGINT UNSIGNED NOT NULL,
 score DECIMAL(5,2) NOT NULL DEFAULT 0,
 started_at DATETIME NOT NULL,
 finished_at DATETIME NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_attempt_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 CONSTRAINT fk_attempt_quiz FOREIGN KEY(quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS answers (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 attempt_id BIGINT UNSIGNED NOT NULL,
 question_id BIGINT UNSIGNED NOT NULL,
 answer_text TEXT NULL,
 is_correct TINYINT(1) NOT NULL DEFAULT 0,
 CONSTRAINT fk_answer_attempt FOREIGN KEY(attempt_id) REFERENCES quiz_attempts(id) ON DELETE CASCADE,
 CONSTRAINT fk_answer_question FOREIGN KEY(question_id) REFERENCES questions(id) ON DELETE CASCADE,
 UNIQUE KEY uq_attempt_question(attempt_id,question_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS activity_logs (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT UNSIGNED NULL,
 activity VARCHAR(100) NOT NULL,
 detail TEXT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_log_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE SET NULL,
 INDEX idx_log_created(created_at)
) ENGINE=InnoDB;

INSERT INTO materials(title,topic,content,status,sort_order)
SELECT 'Mengenal Gerak Lurus Beraturan','glb','GLB adalah gerak pada lintasan lurus dengan kecepatan tetap. Rumus perpindahan: s = v × t.','terbit',1
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM materials WHERE title='Mengenal Gerak Lurus Beraturan' AND topic='glb');
INSERT INTO materials(title,topic,content,status,sort_order)
SELECT 'Mengenal Gerak Lurus Berubah Beraturan','glbb','GLBB adalah gerak pada lintasan lurus dengan percepatan tetap. Rumus kecepatan akhir: v = v0 + a × t.','terbit',2
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM materials WHERE title='Mengenal Gerak Lurus Berubah Beraturan' AND topic='glbb');
INSERT INTO materials(title,topic,content,status,sort_order)
SELECT 'Pengayaan: Gerak Parabola','parabola','Gerak parabola menggabungkan GLB pada sumbu horizontal dan GLBB pada sumbu vertikal.','terbit',3
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM materials WHERE title='Pengayaan: Gerak Parabola' AND topic='parabola');

INSERT INTO quizzes(title,topic,time_limit_seconds,attempts_allowed,passing_score,is_published)
SELECT 'Kuis Dasar Kinematika','campuran',600,3,75,1 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE title='Kuis Dasar Kinematika');
INSERT INTO questions(topic,question,option_a,option_b,option_c,option_d,correct_option,explanation)
SELECT 'glb','Sebuah benda bergerak dengan kecepatan tetap 5 m/s selama 4 sekon. Berapa perpindahannya?','9 m','20 m','25 m','1,25 m',1,'Gunakan s = v × t = 5 × 4 = 20 meter.' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE question='Sebuah benda bergerak dengan kecepatan tetap 5 m/s selama 4 sekon. Berapa perpindahannya?');
INSERT INTO questions(topic,question,option_a,option_b,option_c,option_d,correct_option,explanation)
SELECT 'glb','Pada gerak lurus beraturan (GLB), nilai percepatan benda adalah ...','Tetap positif','Selalu negatif','Nol','Berubah-ubah',2,'Kecepatan GLB tetap, sehingga percepatannya nol.' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE question='Pada gerak lurus beraturan (GLB), nilai percepatan benda adalah ...');
INSERT INTO questions(topic,question,option_a,option_b,option_c,option_d,correct_option,explanation)
SELECT 'glbb','Motor dari keadaan diam dipercepat 3 m/s² selama 2 sekon. Kecepatan akhirnya adalah ...','3 m/s','5 m/s','6 m/s','9 m/s',2,'v = v0 + a × t = 0 + 3 × 2 = 6 m/s.' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE question='Motor dari keadaan diam dipercepat 3 m/s² selama 2 sekon. Kecepatan akhirnya adalah ...');
INSERT INTO questions(topic,question,option_a,option_b,option_c,option_d,correct_option,explanation)
SELECT 'glbb','Benda memiliki kecepatan awal 20 m/s dan perlambatan 4 m/s². Berapa waktu hingga berhenti?','4 s','5 s','8 s','10 s',1,'t = -v0/a = -20/-4 = 5 sekon.' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE question='Benda memiliki kecepatan awal 20 m/s dan perlambatan 4 m/s². Berapa waktu hingga berhenti?');
INSERT INTO questions(topic,question,option_a,option_b,option_c,option_d,correct_option,explanation)
SELECT 'parabola','Pada gerak parabola tanpa hambatan udara, komponen kecepatan horizontal ...','Selalu bertambah','Selalu berkurang','Tetap','Nol di titik tertinggi',2,'Komponen horizontal merupakan GLB sehingga tetap.' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE question='Pada gerak parabola tanpa hambatan udara, komponen kecepatan horizontal ...');
INSERT IGNORE INTO quiz_questions(quiz_id,question_id,sort_order)
SELECT qz.id,q.id,q.id FROM quizzes qz JOIN questions q
WHERE qz.title='Kuis Dasar Kinematika'
AND q.question IN (
 'Sebuah benda bergerak dengan kecepatan tetap 5 m/s selama 4 sekon. Berapa perpindahannya?',
 'Pada gerak lurus beraturan (GLB), nilai percepatan benda adalah ...',
 'Motor dari keadaan diam dipercepat 3 m/s² selama 2 sekon. Kecepatan akhirnya adalah ...',
 'Benda memiliki kecepatan awal 20 m/s dan perlambatan 4 m/s². Berapa waktu hingga berhenti?',
 'Pada gerak parabola tanpa hambatan udara, komponen kecepatan horizontal ...'
);
