CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,

    username TEXT NOT NULL COLLATE NOCASE UNIQUE,

    password_hash TEXT NOT NULL,

    role TEXT NOT NULL DEFAULT 'user'
        CHECK (role IN('user','admin')),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
); 