const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

//Database location

const dbPath = path.join(__dirname, "events.sqlite");

//Ensure directory exists

fs.mkdirSync(path.dirname(dbPath), {
    recursive: true
});

//Establish Connection

const db = new Database(dbPath);

//SQLite configuration

db.pragma("journal_mode = WAL");
db.pragma("Foreign_keys = ON");
db.pragma("busy_timeout = 5000");
db.pragma("synchronous = NORMAL");

console.log("SQLite connected successfully!");

//Export Connection

module.exports = db;

