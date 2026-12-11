CREATE TABLE IF NOT EXISTS admin_students (
  id TEXT PRIMARY KEY NOT NULL,
  profile TEXT,
  removed_at TEXT,
  invite_nonce TEXT
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS student_studio (
  id TEXT PRIMARY KEY NOT NULL,
  answers TEXT NOT NULL DEFAULT '{}',
  submitted INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
