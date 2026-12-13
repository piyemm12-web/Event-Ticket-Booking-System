
ALTER TABLE bookings ADD COLUMN tickets INTEGER NOT NULL DEFAULT 1
    CHECK (tickets >= 1);

ALTER TABLE bookings ADD COLUMN total_price REAL NOT NULL DEFAULT 0
    CHECK (total_price >= 0);

ALTER TABLE bookings ADD COLUMN booked_at TEXT;
    
UPDATE bookings
SET booked_at = created_at
WHERE booked_at IS NULL;
