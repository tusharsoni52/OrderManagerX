const sqlite3 = require('sqlite3').verbose();
const path = require('path');
require('dotenv').config();

const DB_PATH = process.env.DB_PATH || './database.sqlite';

class Database {
  constructor() {
    this.db = null;
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.db = new sqlite3.Database(DB_PATH, (err) => {
        if (err) {
          console.error('Database connection error:', err.message);
          reject(err);
        } else {
          console.log('Connected to SQLite database');
          this.initializeSchema()
            .then(() => resolve(this.db))
            .catch(reject);
        }
      });
    });
  }

  initializeSchema() {
    return new Promise((resolve, reject) => {
      const schema = `
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL,
          email TEXT UNIQUE NOT NULL,
          password TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS order_book (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          order_number INTEGER UNIQUE NOT NULL,
          product_id TEXT NOT NULL,
          product_type TEXT,
          quantity INTEGER DEFAULT 0,
          status TEXT,
          delivery_address TEXT,
          expected_delivery_date TEXT,
          tracking_number TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS audit_trail (
          id             INTEGER  PRIMARY KEY AUTOINCREMENT,
          order_number   INTEGER  NOT NULL,
          user_id        INTEGER  NOT NULL,
          change_type    TEXT     NOT NULL DEFAULT 'status',
          original_value TEXT     NOT NULL,
          new_value      TEXT     NOT NULL,
          changed_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (order_number) REFERENCES order_book(order_number),
          FOREIGN KEY (user_id)      REFERENCES users(id)
        );

        CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
        CREATE INDEX IF NOT EXISTS idx_order_book_order_number ON order_book(order_number);
        CREATE INDEX IF NOT EXISTS idx_audit_trail_changed_at ON audit_trail(changed_at);
        CREATE INDEX IF NOT EXISTS idx_audit_trail_order ON audit_trail(order_number);
      `;

      this.db.exec(schema, (err) => {
        if (err) {
          console.error('Schema initialization error:', err.message);
          reject(err);
        } else {
          console.log('Database schema initialized');
          resolve();
        }
      });
    });
  }

  getDb() {
    return this.db;
  }

  run(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.run(sql, params, function(err) {
        if (err) reject(err);
        else resolve({ id: this.lastID, changes: this.changes });
      });
    });
  }

  get(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  all(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  close() {
    return new Promise((resolve, reject) => {
      if (this.db) {
        this.db.close((err) => {
          if (err) reject(err);
          else {
            console.log('Database connection closed');
            resolve();
          }
        });
      } else {
        resolve();
      }
    });
  }
}

module.exports = new Database();
