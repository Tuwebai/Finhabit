import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';

const dbPath = path.resolve(process.cwd(), 'data.db');
const db = new Database(dbPath);

// Enable foreign keys
db.pragma('foreign_keys = ON');

export function initDb() {
  // Create tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'USER',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL, -- 'CHECKING', 'SAVINGS', 'CREDIT'
      balance REAL DEFAULT 0,
      currency TEXT DEFAULT 'USD',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      amount REAL NOT NULL,
      type TEXT NOT NULL, -- 'INCOME', 'EXPENSE'
      category TEXT NOT NULL,
      description TEXT,
      date DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      category TEXT NOT NULL,
      amount REAL NOT NULL,
      month TEXT NOT NULL, -- 'YYYY-MM'
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS goals (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      target_amount REAL NOT NULL,
      current_amount REAL DEFAULT 0,
      deadline DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS habits (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      frequency TEXT NOT NULL, -- 'DAILY', 'WEEKLY'
      financial_impact REAL DEFAULT 0, -- e.g., saving $5 by not buying coffee
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS habit_logs (
      id TEXT PRIMARY KEY,
      habit_id TEXT NOT NULL,
      date TEXT NOT NULL, -- 'YYYY-MM-DD'
      completed BOOLEAN DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (habit_id) REFERENCES habits(id) ON DELETE CASCADE,
      UNIQUE(habit_id, date)
    );

    CREATE TABLE IF NOT EXISTS habit_money_rules (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      habit_id TEXT NOT NULL,
      type TEXT NOT NULL, -- 'expense_avoidance' | 'expense_reduction' | 'income_increase'
      category_id TEXT, -- nullable
      amount_per_occurrence REAL NOT NULL,
      baseline_frequency_per_week REAL NOT NULL,
      currency TEXT DEFAULT 'ARS',
      is_active BOOLEAN DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (habit_id) REFERENCES habits(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS habit_money_impact_snapshots (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      habit_id TEXT NOT NULL,
      period TEXT NOT NULL, -- 'YYYY-MM'
      estimated_savings REAL NOT NULL,
      real_savings REAL,
      computed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (habit_id) REFERENCES habits(id) ON DELETE CASCADE,
      UNIQUE(habit_id, period)
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notification_preferences (
      user_id TEXT PRIMARY KEY,
      habit_reminders BOOLEAN DEFAULT 1,
      budget_alerts BOOLEAN DEFAULT 1,
      financial_summaries BOOLEAN DEFAULT 1,
      summary_frequency TEXT DEFAULT 'WEEKLY', -- 'WEEKLY', 'MONTHLY'
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // Seed data if empty
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (userCount.count === 0) {
    const adminId = 'user-1';
    const hashedPassword = bcrypt.hashSync('admin123', 10);
    db.prepare('INSERT INTO users (id, name, email, password, role) VALUES (?, ?, ?, ?, ?)').run(
      adminId, 'Admin User', 'admin@example.com', hashedPassword, 'ADMIN'
    );

    const accountId = 'acc-1';
    db.prepare('INSERT INTO accounts (id, user_id, name, type, balance) VALUES (?, ?, ?, ?, ?)').run(
      accountId, adminId, 'Main Checking', 'CHECKING', 5000
    );

    db.prepare('INSERT INTO accounts (id, user_id, name, type, balance) VALUES (?, ?, ?, ?, ?)').run(
      'acc-2', adminId, 'Savings', 'SAVINGS', 12000
    );

    // Add some transactions
    const insertTx = db.prepare('INSERT INTO transactions (id, account_id, user_id, amount, type, category, description, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    insertTx.run('tx-1', accountId, adminId, 3000, 'INCOME', 'Salary', 'Monthly Salary', new Date().toISOString());
    insertTx.run('tx-2', accountId, adminId, 1500, 'EXPENSE', 'Housing', 'Rent', new Date().toISOString());
    insertTx.run('tx-3', accountId, adminId, 200, 'EXPENSE', 'Food', 'Groceries', new Date().toISOString());
    insertTx.run('tx-4', accountId, adminId, 50, 'EXPENSE', 'Transport', 'Gas', new Date(Date.now() - 86400000).toISOString());

    // Budgets
    db.prepare('INSERT INTO budgets (id, user_id, category, amount, month) VALUES (?, ?, ?, ?, ?)').run(
      'bud-1', adminId, 'Food', 500, new Date().toISOString().slice(0, 7)
    );

    // Goals
    db.prepare('INSERT INTO goals (id, user_id, name, target_amount, current_amount, deadline) VALUES (?, ?, ?, ?, ?, ?)').run(
      'goal-1', adminId, 'Emergency Fund', 20000, 12000, new Date(Date.now() + 31536000000).toISOString()
    );

    // Habits
    const habitId = 'hab-1';
    db.prepare('INSERT INTO habits (id, user_id, name, description, frequency, financial_impact) VALUES (?, ?, ?, ?, ?, ?)').run(
      habitId, adminId, 'No Coffee Shop', 'Make coffee at home', 'DAILY', 5
    );

    // Habit Logs
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    db.prepare('INSERT INTO habit_logs (id, habit_id, date, completed) VALUES (?, ?, ?, ?)').run(
      'log-1', habitId, today, 1
    );
    db.prepare('INSERT INTO habit_logs (id, habit_id, date, completed) VALUES (?, ?, ?, ?)').run(
      'log-2', habitId, yesterday, 1
    );

    // Habit Money Rule
    db.prepare(`
      INSERT INTO habit_money_rules (id, user_id, habit_id, type, category_id, amount_per_occurrence, baseline_frequency_per_week, currency, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('rule-1', adminId, habitId, 'expense_avoidance', 'Food', 5.0, 5.0, 'USD', 1);

    // Habit Money Impact Snapshot
    db.prepare(`
      INSERT INTO habit_money_impact_snapshots (id, user_id, habit_id, period, estimated_savings, real_savings)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run('snap-1', adminId, habitId, today.slice(0, 7), 108.62, 25.0);
  }
}

export default db;
