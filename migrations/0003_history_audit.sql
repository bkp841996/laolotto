-- Random token written with each draw update so companion rows (audit / history)
-- in the same D1 batch commit only when this writer won the optimistic lock.
ALTER TABLE draw ADD COLUMN write_token TEXT;

CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  username TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL
);
CREATE INDEX audit_log_at ON audit_log (at DESC);

-- Snapshot of each finished draw, archived when a new draw is started.
CREATE TABLE draw_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  draw_name TEXT NOT NULL,
  state TEXT NOT NULL CHECK (json_valid(state)),
  gross REAL NOT NULL,
  net_held REAL NOT NULL,
  payout REAL NOT NULL,
  net_profit REAL NOT NULL,
  win_top TEXT NOT NULL,
  win_bottom TEXT NOT NULL,
  bet_count INTEGER NOT NULL,
  closed_at INTEGER NOT NULL,
  closed_by TEXT NOT NULL
);
CREATE INDEX draw_history_closed_at ON draw_history (closed_at DESC);
