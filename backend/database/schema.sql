CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(30) NOT NULL,
  is_approved TINYINT(1) DEFAULT 1,
  profile JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tracks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  description TEXT,
  instructor_id INT,
  level VARCHAR(30) DEFAULT 'beginner',
  duration_weeks INT DEFAULT 8,
  category VARCHAR(60) DEFAULT 'General',
  skills JSON,
  curriculum JSON,
  pass_mark INT DEFAULT 70,
  certificate_required TINYINT(1) DEFAULT 1,
  CONSTRAINT fk_tracks_instructor FOREIGN KEY (instructor_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS opportunities (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employer_id INT,
  title VARCHAR(180) NOT NULL,
  company VARCHAR(180) NOT NULL,
  location VARCHAR(120) NOT NULL,
  type VARCHAR(60) NOT NULL,
  description TEXT,
  post_mode VARCHAR(20) DEFAULT 'manual',
  status VARCHAR(20) DEFAULT 'pending',
  tags JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_opportunities_employer FOREIGN KEY (employer_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS track_enrollments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  track_id INT NOT NULL,
  learner_id INT NOT NULL,
  progress_percent DECIMAL(5,2) DEFAULT 0,
  status VARCHAR(20) DEFAULT 'in_progress',
  topic_state JSON,
  current_topic_index INT DEFAULT 0,
  certificate_status VARCHAR(20) DEFAULT 'not_required',
  enrolled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  CONSTRAINT uq_track_learner UNIQUE (track_id, learner_id),
  CONSTRAINT fk_track_enrollments_track FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE,
  CONSTRAINT fk_track_enrollments_learner FOREIGN KEY (learner_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ai_generated_contents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  content_type VARCHAR(50) NOT NULL,
  owner_id INT,
  track_id INT NULL,
  payload JSON NOT NULL,
  status VARCHAR(30) DEFAULT 'pending_approval',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ai_generated_owner FOREIGN KEY (owner_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS ai_reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id INT,
  mentor_id INT,
  score INT,
  strengths JSON,
  weaknesses JSON,
  recommendations JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ai_reviews_mentor FOREIGN KEY (mentor_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS ai_job_descriptions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employer_id INT,
  title VARCHAR(180),
  payload JSON,
  approved BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ai_job_desc_employer FOREIGN KEY (employer_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT,
  role VARCHAR(30),
  action VARCHAR(80),
  input_tokens INT DEFAULT 0,
  output_tokens INT DEFAULT 0,
  cost_usd DECIMAL(10, 4) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ai_usage_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS project_scores (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id INT,
  technical_score INT,
  clean_code_score INT,
  documentation_score INT,
  innovation_score INT,
  recommendation VARCHAR(40),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS resume_analysis (
  id INT AUTO_INCREMENT PRIMARY KEY,
  learner_id INT,
  skills JSON,
  experience_level VARCHAR(80),
  best_track VARCHAR(180),
  missing_skills JSON,
  recommended_opportunities JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_resume_analysis_learner FOREIGN KEY (learner_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS certificates (
  id INT AUTO_INCREMENT PRIMARY KEY,
  learner_id INT NOT NULL,
  certificate_id VARCHAR(60) NOT NULL,
  unique_hash_id VARCHAR(64) UNIQUE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_certificates_learner FOREIGN KEY (learner_id) REFERENCES users(id)
);
