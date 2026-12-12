
const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

// Database location
const dbPath = path.join(__dirname, "events.sqlite");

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
const usersTableSQL = fs.readFileSync(
    path.join(__dirname, "migrations", "001_create_users.sql"),
    "utf8"
);

db.exec(usersTableSQL);

console.log("SQLite connected successfully!");

// Export connection
module.exports = db;