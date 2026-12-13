
const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

// Database location
const dbPath = process.env.NODE_ENV === 'test'
    ? path.join(__dirname, 'test.sqlite')
    : path.join(__dirname, 'events.sqlite');

// Ensure directory exists
fs.mkdirSync(path.dirname(dbPath), {
    recursive: true
});

// Establish connection
const db = new Database(dbPath);

// SQLite configuration
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");
db.pragma("synchronous = NORMAL");

// Execute users table SQL
const migrationsDir = path.join(__dirname, "migrations");

const migrationFiles = [
    "001_create_users.sql",
    "002_create_events.sql",
    "003_create_bookings.sql",
    "004_update_events.sql",

];

for (const file of migrationFiles) {
    if (file === '004_update_events.sql') {
        const columns = db.pragma('table_info(events)')
            .map(column => column.name);

        if (columns.includes('event_code')) {
            continue;
        }
    }

    const sql = fs.readFileSync(
        path.join(migrationsDir, file),
        'utf8'
    );

    db.exec(sql);
}

const bookingColumns = db.pragma('table_info(bookings)')
    .map(column => column.name);

if (!bookingColumns.includes('tickets')) {
    db.exec(`
        ALTER TABLE bookings
        ADD COLUMN tickets INTEGER NOT NULL DEFAULT 1
        CHECK (tickets >= 1)
    `);
}

if (!bookingColumns.includes('total_price')) {
    db.exec(`
        ALTER TABLE bookings
        ADD COLUMN total_price REAL NOT NULL DEFAULT 0
        CHECK (total_price >= 0)
    `);
}

if (!bookingColumns.includes('booked_at')) {
    db.exec(`
        ALTER TABLE bookings ADD COLUMN booked_at TEXT
    `);

    db.exec(`
        UPDATE bookings
        SET booked_at = created_at
        WHERE booked_at IS NULL
    `);
}

console.log("SQLite connected successfully!");

// Export connection
module.exports = db;