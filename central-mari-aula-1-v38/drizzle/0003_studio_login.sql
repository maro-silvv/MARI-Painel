CREATE TABLE IF NOT EXISTS studio_accounts (
  student_id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS studio_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','student')),
  student_id TEXT,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS studio_sessions_student ON studio_sessions(student_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS studio_login_limits (
  key TEXT PRIMARY KEY NOT NULL,
  window INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
