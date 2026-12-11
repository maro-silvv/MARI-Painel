CREATE TABLE IF NOT EXISTS reference_artists (
  key TEXT PRIMARY KEY NOT NULL,
  handle TEXT NOT NULL,
  niche TEXT NOT NULL,
  url TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS activity_fields (
  record_id TEXT NOT NULL,
  field TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (record_id, field)
);
