ALTER TABLE quiz_attempts
 ADD COLUMN IF NOT EXISTS quiz_title_snapshot VARCHAR(180) NULL AFTER quiz_id,
 ADD COLUMN IF NOT EXISTS time_limit_seconds_snapshot INT UNSIGNED NULL AFTER quiz_title_snapshot,
 ADD COLUMN IF NOT EXISTS passing_score_snapshot TINYINT UNSIGNED NULL AFTER time_limit_seconds_snapshot,
 ADD COLUMN IF NOT EXISTS question_snapshot LONGTEXT NULL AFTER passing_score_snapshot,
 ADD COLUMN IF NOT EXISTS deadline_at DATETIME NULL AFTER started_at,
 ADD COLUMN IF NOT EXISTS duration_seconds INT UNSIGNED NULL AFTER finished_at;

ALTER TABLE answers
 ADD COLUMN IF NOT EXISTS question_snapshot LONGTEXT NULL AFTER answer_text;
