
ALTER TABLE events ADD COLUMN event_code TEXT;
ALTER TABLE events ADD COLUMN name TEXT;
ALTER TABLE events ADD COLUMN venue TEXT;
ALTER TABLE events ADD COLUMN category TEXT;
ALTER TABLE events ADD COLUMN event_datetime TEXT;
ALTER TABLE events ADD COLUMN ticket_price REAL NOT NULL DEFAULT 0;
ALTER TABLE events ADD COLUMN seats_available INTEGER NOT NULL DEFAULT 0;

UPDATE events
SET
    event_code = 'EVT-' || substr(id, 1, 8),
    name = title,
    venue = location,
    category = 'other',
    event_datetime = event_date,
    seats_available = capacity
WHERE event_code IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_events_event_code
ON events(event_code);
