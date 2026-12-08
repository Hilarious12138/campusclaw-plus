CREATE TABLE IF NOT EXISTS assignment_correction_returns (
 submission_id CHAR(32) NOT NULL,
 question_number TINYINT UNSIGNED NOT NULL,
 round_number TINYINT UNSIGNED NOT NULL,
 class_id CHAR(32) NOT NULL,
 answer TEXT NOT NULL,
 reason VARCHAR(300) NOT NULL,
 returned_by CHAR(32) NOT NULL,
 returned_at DATETIME(6) NOT NULL,
 PRIMARY KEY(submission_id,question_number,round_number),
 FOREIGN KEY(submission_id,question_number) REFERENCES assignment_feedback(submission_id,question_number),
 FOREIGN KEY(returned_by) REFERENCES users(id)
);
