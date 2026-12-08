CREATE TABLE IF NOT EXISTS assignment_grading_results (
 submission_id CHAR(32) PRIMARY KEY,
 class_id CHAR(32) NOT NULL,
 rule_version VARCHAR(48) NOT NULL,
 automatic_marks JSON NOT NULL,
 FOREIGN KEY(submission_id) REFERENCES assignment_submissions(id),
 FOREIGN KEY(class_id) REFERENCES classes(id)
);
