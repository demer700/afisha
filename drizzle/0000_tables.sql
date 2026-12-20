CREATE TABLE IF NOT EXISTS app_meta (id INTEGER PRIMARY KEY);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL, kind TEXT NOT NULL, genre TEXT NOT NULL,
  age INTEGER NOT NULL, duration INTEGER NOT NULL, description TEXT NOT NULL,
  venue TEXT NOT NULL, address TEXT NOT NULL, image TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  starts TEXT NOT NULL,
  UNIQUE(event_id, starts)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS reservations (
  code TEXT PRIMARY KEY,
  session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL,
  event_id TEXT NOT NULL, title TEXT NOT NULL, starts TEXT NOT NULL, venue TEXT NOT NULL,
  customer TEXT NOT NULL, contact TEXT NOT NULL, seats TEXT NOT NULL,
  created_at TEXT NOT NULL, cancelled_at TEXT
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS occupied (
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE RESTRICT,
  place INTEGER NOT NULL CHECK(place BETWEEN 1 AND 80),
  code TEXT NOT NULL REFERENCES reservations(code),
  PRIMARY KEY(session_id,place)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS bookings_session ON reservations(session_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS occupied_code ON occupied(code);
