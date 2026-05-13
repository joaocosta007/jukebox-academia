const Database = require('better-sqlite3');
const path = require('path');

// Em produção (Railway), DATABASE_PATH aponta para o volume persistente
const dbPath = process.env.DATABASE_PATH || path.join(process.cwd(), 'jukebox.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    username TEXT NOT NULL,
    video_id TEXT NOT NULL,
    title TEXT NOT NULL,
    channel TEXT NOT NULL,
    thumbnail TEXT NOT NULL,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    duration_label TEXT NOT NULL DEFAULT '0:00',
    status TEXT NOT NULL DEFAULT 'pending',
    added_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
`);

module.exports = db;
