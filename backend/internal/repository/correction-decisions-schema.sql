CREATE TABLE IF NOT EXISTS assignment_correction_decisions (
 submission_id CHAR(32) NOT NULL,
 question_number TINYINT UNSIGNED NOT NULL,
 round_number TINYINT UNSIGNED NOT NULL,
 class_id CHAR(32) NOT NULL,
 answer_hash CHAR(64) NOT NULL,
 outcome VARCHAR(16) NOT NULL,
 rule_version VARCHAR(48) NOT NULL,
 created_by CHAR(32) NOT NULL,
 created_at DATETIME(6) NOT NULL,
 PRIMARY KEY(submission_id,question_number,round_number),
 FOREIGN KEY(submission_id,question_number) REFERENCES assignment_feedback(submission_id,question_number),
 FOREIGN KEY(class_id) REFERENCES classes(id),
 FOREIGN KEY(created_by) REFERENCES users(id)
);
