CREATE TABLE IF NOT EXISTS assignment_published_comments (
 submission_id CHAR(32) PRIMARY KEY,
 class_id CHAR(32) NOT NULL,
 comments JSON NOT NULL,
 revision BIGINT UNSIGNED NOT NULL,
 created_by CHAR(32) NOT NULL,
 updated_by CHAR(32) NOT NULL,
 created_at DATETIME(6) NOT NULL,
 updated_at DATETIME(6) NOT NULL,
 FOREIGN KEY(submission_id) REFERENCES assignment_submissions(id),
 FOREIGN KEY(class_id) REFERENCES classes(id),
 FOREIGN KEY(created_by) REFERENCES users(id),
 FOREIGN KEY(updated_by) REFERENCES users(id)
);
