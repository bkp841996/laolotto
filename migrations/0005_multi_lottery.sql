-- One active draw per lottery (Lao 2-digit, Thai 3+2-digit) instead of the single `draw` row.
CREATE TABLE draws (
  lottery TEXT PRIMARY KEY CHECK (lottery IN ('lao', 'thai')),
  version INTEGER NOT NULL CHECK (version >= 0),
  state TEXT NOT NULL CHECK (json_valid(state)),
  write_token TEXT
);
INSERT INTO draws (lottery, version, state, write_token)
  SELECT 'lao', version, state, write_token FROM draw WHERE id = 1;
DROP TABLE draw;

ALTER TABLE draw_history ADD COLUMN lottery TEXT NOT NULL DEFAULT 'lao' CHECK (lottery IN ('lao', 'thai'));
CREATE INDEX draw_history_lottery ON draw_history (lottery, closed_at DESC);

-- NULL for account actions (login, users); 'lao' / 'thai' for draw actions.
ALTER TABLE audit_log ADD COLUMN lottery TEXT;
UPDATE audit_log SET lottery = 'lao'
  WHERE action LIKE 'bet.%' OR action LIKE 'layoff.%' OR action LIKE 'draw.%'
     OR action IN ('result', 'settings', 'history.delete');
