import mysql from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config();

const poolConfig = process.env.DATABASE_URL
  ? {
      uri: process.env.DATABASE_URL
    }
  : {
      host: process.env.DB_HOST || "localhost",
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "62001",
      database: process.env.DB_NAME || "talent_bridge",
      port: Number(process.env.DB_PORT || 3306)
    };

const pool = mysql.createPool({
  ...poolConfig,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

export async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function runSchemaStatement(sql, retries = 5) {
  for (let attempt = 0; attempt < retries; attempt += 1) {
    try {
      await query(sql);
      return;
    } catch (e) {
      const isDuplicateColumn = e?.code === "ER_DUP_FIELDNAME";
      const isDeadlockLike = e?.code === "ER_LOCK_DEADLOCK" || e?.code === "ER_LOCK_WAIT_TIMEOUT";
      if (isDuplicateColumn) return;
      if (!isDeadlockLike || attempt === retries - 1) throw e;
      await sleep(150 * (attempt + 1));
    }
  }
}

export async function ensureSchema() {
  // Keep `users` table aligned with role-based registration payloads.
  await query(
    `CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(180) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role VARCHAR(30) NOT NULL,
      is_approved TINYINT(1) DEFAULT 1,
      profile JSON NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`
  );

  try {
    await runSchemaStatement("ALTER TABLE users ADD COLUMN profile JSON NULL AFTER role");
  } catch (e) {
    if (e?.code !== "ER_DUP_FIELDNAME") throw e;
  }
  try {
    await runSchemaStatement("ALTER TABLE users ADD COLUMN is_approved TINYINT(1) DEFAULT 1 AFTER role");
  } catch (e) {
    if (e?.code !== "ER_DUP_FIELDNAME") throw e;
  }
  try {
    await runSchemaStatement("ALTER TABLE users ADD COLUMN two_factor_enabled TINYINT(1) DEFAULT 0 AFTER is_approved");
  } catch (e) {
    if (e?.code !== "ER_DUP_FIELDNAME") throw e;
  }
  try {
    await runSchemaStatement("ALTER TABLE users ADD COLUMN two_factor_secret VARCHAR(255) NULL AFTER two_factor_enabled");
  } catch (e) {
    if (e?.code !== "ER_DUP_FIELDNAME") throw e;
  }
  try {
    await runSchemaStatement("ALTER TABLE users ADD COLUMN is_blocked TINYINT(1) DEFAULT 0 AFTER is_approved");
  } catch (e) {
    if (e?.code !== "ER_DUP_FIELDNAME") throw e;
  }

  await query(
    `CREATE TABLE IF NOT EXISTS tracks (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(180) NOT NULL,
      description TEXT,
      instructor_id INT,
      level VARCHAR(30) DEFAULT 'beginner',
      duration_weeks INT DEFAULT 8,
      category VARCHAR(60) DEFAULT 'General',
      skills JSON,
      cover_image_url TEXT,
      CONSTRAINT fk_tracks_instructor FOREIGN KEY (instructor_id) REFERENCES users(id)
    )`
  );
  await query(
    `CREATE TABLE IF NOT EXISTS ai_generated_contents (
      id INT AUTO_INCREMENT PRIMARY KEY,
      content_type VARCHAR(50) NOT NULL,
      owner_id INT,
      track_id INT NULL,
      payload JSON NOT NULL,
      status VARCHAR(30) DEFAULT 'pending_approval',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_ai_generated_owner FOREIGN KEY (owner_id) REFERENCES users(id)
    )`
  );
  await query(
    `CREATE TABLE IF NOT EXISTS ai_usage_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NULL,
      role VARCHAR(30) NULL,
      action VARCHAR(120) NOT NULL,
      input_tokens INT DEFAULT 0,
      output_tokens INT DEFAULT 0,
      cost_usd DECIMAL(10,6) DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_ai_usage_logs_created_at (created_at),
      INDEX idx_ai_usage_logs_action (action),
      INDEX idx_ai_usage_logs_user_id (user_id),
      CONSTRAINT fk_ai_usage_logs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    )`
  );

  await query(
    `CREATE TABLE IF NOT EXISTS opportunities (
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
    )`
  );

  const trackColumnGuards = [
    "ALTER TABLE tracks ADD COLUMN level VARCHAR(30) DEFAULT 'beginner'",
    "ALTER TABLE tracks ADD COLUMN duration_weeks INT DEFAULT 8",
    "ALTER TABLE tracks ADD COLUMN category VARCHAR(60) DEFAULT 'General'",
    "ALTER TABLE tracks ADD COLUMN skills JSON",
    "ALTER TABLE tracks ADD COLUMN curriculum JSON",
    "ALTER TABLE tracks ADD COLUMN pass_mark INT DEFAULT 70",
    "ALTER TABLE tracks ADD COLUMN certificate_required TINYINT(1) DEFAULT 1",
    "ALTER TABLE tracks ADD COLUMN required_lessons_count INT NULL",
    "ALTER TABLE tracks ADD COLUMN cover_image_url TEXT"
  ];
  for (const statement of trackColumnGuards) {
    await runSchemaStatement(statement);
  }
  try {
    await runSchemaStatement("ALTER TABLE ai_generated_contents ADD COLUMN track_id INT NULL AFTER owner_id");
  } catch (e) {
    if (e?.code !== "ER_DUP_FIELDNAME") throw e;
  }

  const opportunityColumnGuards = [
    "ALTER TABLE opportunities ADD COLUMN description TEXT",
    "ALTER TABLE opportunities ADD COLUMN post_mode VARCHAR(20) DEFAULT 'manual'",
    "ALTER TABLE opportunities ADD COLUMN status VARCHAR(20) DEFAULT 'pending'",
    "ALTER TABLE opportunities ADD COLUMN application_form JSON",
    "ALTER TABLE opportunities ADD COLUMN company_intro TEXT"
  ];
  for (const statement of opportunityColumnGuards) {
    await runSchemaStatement(statement);
  }

  await query(
    `CREATE TABLE IF NOT EXISTS track_enrollments (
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
    )`
  );

  const trackEnrollmentGuards = [
    "ALTER TABLE track_enrollments ADD COLUMN topic_state JSON",
    "ALTER TABLE track_enrollments ADD COLUMN current_topic_index INT DEFAULT 0",
    "ALTER TABLE track_enrollments ADD COLUMN certificate_status VARCHAR(20) DEFAULT 'not_required'"
  ];
  for (const statement of trackEnrollmentGuards) {
    await runSchemaStatement(statement);
  }

  await query(
    `CREATE TABLE IF NOT EXISTS certificates (
      id INT AUTO_INCREMENT PRIMARY KEY,
      learner_id INT NOT NULL,
      certificate_id VARCHAR(60) NOT NULL,
      unique_hash_id VARCHAR(64) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_certificates_unique_hash_id (unique_hash_id),
      CONSTRAINT fk_certificates_learner FOREIGN KEY (learner_id) REFERENCES users(id)
    )`
  );

  await query(
    `CREATE TABLE IF NOT EXISTS opportunity_views (
      id INT AUTO_INCREMENT PRIMARY KEY,
      opportunity_id INT NOT NULL,
      viewer_id INT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_opportunity_views_opportunity FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE,
      CONSTRAINT fk_opportunity_views_viewer FOREIGN KEY (viewer_id) REFERENCES users(id) ON DELETE CASCADE
    )`
  );

  await query(
    `CREATE TABLE IF NOT EXISTS opportunity_applications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      opportunity_id INT NOT NULL,
      applicant_id INT NOT NULL,
      cover_letter TEXT,
      application_answers JSON,
      cv_file_name VARCHAR(255),
      cv_text LONGTEXT,
      cover_letter_file_name VARCHAR(255),
      ai_analysis JSON,
      status VARCHAR(30) DEFAULT 'applied',
      ai_match_score DECIMAL(5,2) DEFAULT 0,
      employer_reply TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT uq_opportunity_applicant UNIQUE (opportunity_id, applicant_id),
      CONSTRAINT fk_opportunity_applications_opportunity FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE,
      CONSTRAINT fk_opportunity_applications_applicant FOREIGN KEY (applicant_id) REFERENCES users(id) ON DELETE CASCADE
    )`
  );

  await runSchemaStatement("ALTER TABLE opportunity_applications ADD COLUMN application_answers JSON");
  await runSchemaStatement("ALTER TABLE opportunity_applications ADD COLUMN cv_file_name VARCHAR(255)");
  await runSchemaStatement("ALTER TABLE opportunity_applications ADD COLUMN cv_text LONGTEXT");
  await runSchemaStatement("ALTER TABLE opportunity_applications ADD COLUMN cover_letter_file_name VARCHAR(255)");
  await runSchemaStatement("ALTER TABLE opportunity_applications ADD COLUMN ai_analysis JSON");

  await query(
    `CREATE TABLE IF NOT EXISTS quiz_attempts (
      id INT AUTO_INCREMENT PRIMARY KEY,
      quiz_content_id INT NOT NULL,
      track_id INT NOT NULL,
      enrollment_id INT NOT NULL,
      learner_id INT NOT NULL,
      answers JSON,
      quiz_score DECIMAL(8,2) DEFAULT 0,
      project_score DECIMAL(8,2) DEFAULT 0,
      total_score DECIMAL(8,2) DEFAULT 0,
      status VARCHAR(30) DEFAULT 'started',
      started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      submitted_at TIMESTAMP NULL,
      time_limit_minutes INT DEFAULT 20,
      CONSTRAINT fk_quiz_attempts_quiz_content FOREIGN KEY (quiz_content_id) REFERENCES ai_generated_contents(id) ON DELETE CASCADE,
      CONSTRAINT fk_quiz_attempts_track FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE,
      CONSTRAINT fk_quiz_attempts_enrollment FOREIGN KEY (enrollment_id) REFERENCES track_enrollments(id) ON DELETE CASCADE,
      CONSTRAINT fk_quiz_attempts_learner FOREIGN KEY (learner_id) REFERENCES users(id) ON DELETE CASCADE
    )`
  );
  await runSchemaStatement("ALTER TABLE quiz_attempts ADD COLUMN variant_payload LONGTEXT NULL");

  await query(
    `CREATE TABLE IF NOT EXISTS support_tickets (
      id INT AUTO_INCREMENT PRIMARY KEY,
      requester_id INT NOT NULL,
      subject VARCHAR(180) NOT NULL,
      question TEXT NOT NULL,
      status VARCHAR(20) DEFAULT 'open',
      admin_reply TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      replied_at TIMESTAMP NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_support_tickets_requester FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE
    )`
  );

  await query(
    `CREATE TABLE IF NOT EXISTS support_messages (
      id INT AUTO_INCREMENT PRIMARY KEY,
      sender_id INT NOT NULL,
      receiver_id INT NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_support_messages_sender FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_support_messages_receiver FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
    )`
  );
}

export default pool;
