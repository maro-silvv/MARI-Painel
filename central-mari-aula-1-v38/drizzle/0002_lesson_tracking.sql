CREATE TABLE IF NOT EXISTS student_lesson_tracking (
  student_id TEXT NOT NULL,
  lesson INTEGER NOT NULL CHECK (lesson BETWEEN 0 AND 7),
  score INTEGER CHECK (score BETWEEN 0 AND 100),
  progress INTEGER CHECK (progress BETWEEN 0 AND 100),
  reviewed INTEGER NOT NULL DEFAULT 0 CHECK (reviewed IN (0, 1)),
  PRIMARY KEY (student_id, lesson)
);
