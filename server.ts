import express from 'express';
import { createServer as createViteServer } from 'vite';
import cors from 'cors';
import { initDb } from './src/db.js';
import db from './src/db.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { GoogleGenAI } from '@google/genai';
import webpush from 'web-push';
import { z } from 'zod';

const moneyRuleSchema = z.object({
  type: z.enum(['expense_avoidance', 'expense_reduction', 'income_increase']),
  category_id: z.string().nullable().optional(),
  amount_per_occurrence: z.number().positive(),
  baseline_frequency_per_week: z.number().min(0).max(21),
  currency: z.string().default('ARS'),
  is_active: z.boolean().default(true)
});

function computeHabitImpact(userId: string, habitId: string, period: string) {
  const rule = db.prepare('SELECT * FROM habit_money_rules WHERE habit_id = ? AND user_id = ? AND is_active = 1').get(habitId, userId) as any;
  if (!rule) return null;

  const baseline_monthly_occurrences = rule.baseline_frequency_per_week * 4.345;
  const estimated_monthly_savings = baseline_monthly_occurrences * rule.amount_per_occurrence;

  let real_savings = null;

  if ((rule.type === 'expense_avoidance' || rule.type === 'expense_reduction') && rule.category_id) {
    const expenses = db.prepare(`
      SELECT SUM(amount) as total 
      FROM transactions 
      WHERE user_id = ? AND type = 'EXPENSE' AND category = ? AND date LIKE ?
    `).get(userId, rule.category_id, `${period}%`) as any;

    const actual_month_spend = expenses?.total || 0;
    const baseline_monthly_spend = baseline_monthly_occurrences * rule.amount_per_occurrence;
    
    real_savings = Math.max(0, baseline_monthly_spend - actual_month_spend);
  } else if (rule.type === 'income_increase' && rule.category_id) {
    const income = db.prepare(`
      SELECT SUM(amount) as total 
      FROM transactions 
      WHERE user_id = ? AND type = 'INCOME' AND category = ? AND date LIKE ?
    `).get(userId, rule.category_id, `${period}%`) as any;

    const actual_month_income = income?.total || 0;
    const baseline_monthly_income = baseline_monthly_occurrences * rule.amount_per_occurrence;
    
    real_savings = Math.max(0, actual_month_income - baseline_monthly_income);
  }

  const existing = db.prepare('SELECT id FROM habit_money_impact_snapshots WHERE habit_id = ? AND period = ?').get(habitId, period) as any;
  if (existing) {
    db.prepare(`
      UPDATE habit_money_impact_snapshots 
      SET estimated_savings = ?, real_savings = ?, computed_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(estimated_monthly_savings, real_savings, existing.id);
  } else {
    db.prepare(`
      INSERT INTO habit_money_impact_snapshots (id, user_id, habit_id, period, estimated_savings, real_savings)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(`snap-${Date.now()}-${Math.random()}`, userId, habitId, period, estimated_monthly_savings, real_savings);
  }

  return { estimated_savings: estimated_monthly_savings, real_savings };
}

let aiClient: GoogleGenAI | null = null;
function getAiClient() {
  if (!aiClient) {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY environment variable is required');
    }
    aiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return aiClient;
}

import { calculateMonthForecast, calculateGoalForecast } from './src/utils/forecastMath.js';
import { calculateScore } from './src/services/scoreService.js';

const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-key-for-demo';

// Hardcoded VAPID keys for demo purposes to survive server restarts
const vapidKeys = {
  publicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
  privateKey: 'CGcgZdFWlYrsWwP9j9SRBgwzj9LBNY0O5oO_Ro5Q2Gw'
};

webpush.setVapidDetails(
  'mailto:admin@example.com',
  vapidKeys.publicKey,
  vapidKeys.privateKey
);

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Initialize DB
  initDb();

  app.use(cors());
  app.use(express.json({ limit: '50mb' }));

  // --- API Routes ---

  // Auth Middleware
  const authenticate = (req: any, res: any, next: any) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).json({ error: 'No token provided' });
    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      req.user = decoded;
      next();
    } catch (err) {
      res.status(401).json({ error: 'Invalid token' });
    }
  };

  // Auth Routes
  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body;
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as any;
    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '24h' });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  });

  app.get('/api/auth/me', authenticate, (req: any, res) => {
    const user = db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  });

  // Score API
  app.get('/api/score', authenticate, (req: any, res) => {
    const userId = req.user.id;
    const periodSchema = z.string().regex(/^\d{4}-\d{2}$/, 'Invalid period format. Use YYYY-MM');
    const periodResult = periodSchema.safeParse(req.query.period);
    
    if (!periodResult.success) {
      return res.status(400).json({ error: periodResult.error.issues[0].message });
    }
    
    try {
      const score = calculateScore(periodResult.data, userId);
      res.json(score);
    } catch (error) {
      console.error('Error calculating score:', error);
      res.status(500).json({ error: 'Failed to calculate score' });
    }
  });

  // Dashboard Data
  app.get('/api/dashboard', authenticate, (req: any, res) => {
    const userId = req.user.id;
    const accounts = db.prepare('SELECT SUM(balance) as totalBalance FROM accounts WHERE user_id = ?').get(userId) as any;
    
    // Calculate current month's expenses
    const currentMonth = new Date().toISOString().slice(0, 7);
    const expenses = db.prepare(`
      SELECT SUM(amount) as totalExpenses 
      FROM transactions 
      WHERE user_id = ? AND type = 'EXPENSE' AND date LIKE ?
    `).get(userId, `${currentMonth}%`) as any;

    const income = db.prepare(`
      SELECT SUM(amount) as totalIncome 
      FROM transactions 
      WHERE user_id = ? AND type = 'INCOME' AND date LIKE ?
    `).get(userId, `${currentMonth}%`) as any;

    const goals = db.prepare('SELECT * FROM goals WHERE user_id = ?').all(userId);
    const recentTransactions = db.prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY date DESC LIMIT 5').all(userId);

    const habitImpacts = db.prepare(`
      SELECT SUM(estimated_savings) as totalEstimated, SUM(real_savings) as totalReal
      FROM habit_money_impact_snapshots
      WHERE user_id = ? AND period = ?
    `).get(userId, currentMonth) as any;

    res.json({
      totalBalance: accounts?.totalBalance || 0,
      monthlyExpenses: expenses?.totalExpenses || 0,
      monthlyIncome: income?.totalIncome || 0,
      goals,
      recentTransactions,
      habitImpacts: {
        estimated: habitImpacts?.totalEstimated || 0,
        real: habitImpacts?.totalReal || 0
      }
    });
  });

  // Transactions
  app.get('/api/transactions', authenticate, (req: any, res) => {
    const txs = db.prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY date DESC').all(req.user.id);
    res.json(txs);
  });

  // Forecast
  app.get('/api/forecast/month', authenticate, (req: any, res) => {
    const userId = req.user.id;
    const period = req.query.period || new Date().toISOString().slice(0, 7);
    
    const today = new Date();
    const year = parseInt(period.split('-')[0]);
    const month = parseInt(period.split('-')[1]);
    
    const monthEnd = new Date(year, month, 0);
    const daysInMonth = monthEnd.getDate();
    
    let daysElapsed = today.getDate();
    if (today.getFullYear() !== year || today.getMonth() + 1 !== month) {
      daysElapsed = daysInMonth; 
    }
    
    const income = db.prepare(`SELECT SUM(amount) as total FROM transactions WHERE user_id = ? AND type = 'INCOME' AND date LIKE ?`).get(userId, `${period}%`) as any;
    const expense = db.prepare(`SELECT SUM(amount) as total FROM transactions WHERE user_id = ? AND type = 'EXPENSE' AND date LIKE ?`).get(userId, `${period}%`) as any;
    
    const incomeSoFar = income?.total || 0;
    const expenseSoFar = expense?.total || 0;
    
    const accounts = db.prepare('SELECT SUM(balance) as totalBalance FROM accounts WHERE user_id = ?').get(userId) as any;
    const currentBalance = accounts?.totalBalance || 0;
    
    const forecast = calculateMonthForecast(incomeSoFar, expenseSoFar, currentBalance, daysElapsed, daysInMonth);
    
    res.json(forecast);
  });

  app.get('/api/forecast/goals', authenticate, (req: any, res) => {
    const userId = req.user.id;
    const period = req.query.period || new Date().toISOString().slice(0, 7);
    
    const today = new Date();
    const year = parseInt(period.split('-')[0]);
    const month = parseInt(period.split('-')[1]);
    const monthEnd = new Date(year, month, 0);
    const daysInMonth = monthEnd.getDate();
    
    let daysElapsed = today.getDate();
    if (today.getFullYear() !== year || today.getMonth() + 1 !== month) {
      daysElapsed = daysInMonth; 
    }
    
    const income = db.prepare(`SELECT SUM(amount) as total FROM transactions WHERE user_id = ? AND type = 'INCOME' AND date LIKE ?`).get(userId, `${period}%`) as any;
    const expense = db.prepare(`SELECT SUM(amount) as total FROM transactions WHERE user_id = ? AND type = 'EXPENSE' AND date LIKE ?`).get(userId, `${period}%`) as any;
    
    const incomeSoFar = income?.total || 0;
    const expenseSoFar = expense?.total || 0;
    const safeDaysElapsed = Math.max(1, daysElapsed);
    const netPerDay = (incomeSoFar - expenseSoFar) / safeDaysElapsed;
    
    const goals = db.prepare('SELECT * FROM goals WHERE user_id = ?').all(userId) as any[];
    
    const goalsForecast = goals.map(g => {
      const forecast = calculateGoalForecast(g.target_amount, g.current_amount, g.deadline, netPerDay, daysInMonth, today);
      return {
        goalId: g.id,
        ...forecast
      };
    });
    
    res.json(goalsForecast);
  });

  app.post('/api/transactions', authenticate, (req: any, res) => {
    const { account_id, amount, type, category, description, date } = req.body;
    const id = `tx-${Date.now()}`;
    db.prepare(`
      INSERT INTO transactions (id, account_id, user_id, amount, type, category, description, date) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, account_id, req.user.id, amount, type, category, description, date);
    
    // Update account balance
    if (type === 'INCOME') {
      db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(amount, account_id);
    } else {
      db.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ?').run(amount, account_id);
      
      // Check budget thresholds
      const month = date.slice(0, 7);
      const budget = db.prepare('SELECT * FROM budgets WHERE user_id = ? AND category = ? AND month = ?').get(req.user.id, category, month) as any;
      
      if (budget) {
        const expenses = db.prepare(`
          SELECT SUM(amount) as total 
          FROM transactions 
          WHERE user_id = ? AND type = 'EXPENSE' AND category = ? AND date LIKE ?
        `).get(req.user.id, category, `${month}%`) as any;
        
        const total = expenses.total || 0;
        const previousTotal = total - amount;
        
        const threshold70 = budget.amount * 0.7;
        const threshold90 = budget.amount * 0.9;
        const threshold100 = budget.amount;

        if (previousTotal < threshold100 && total >= threshold100) {
          sendPushNotification(req.user.id, 'Budget Exceeded!', `You have exceeded your ${category} budget for this month.`, 'budget');
        } else if (previousTotal < threshold90 && total >= threshold90) {
          sendPushNotification(req.user.id, 'Budget Alert', `You have used 90% of your ${category} budget.`, 'budget');
        } else if (previousTotal < threshold70 && total >= threshold70) {
          sendPushNotification(req.user.id, 'Budget Alert', `You have used 70% of your ${category} budget.`, 'budget');
        }
      }
    }
    
    // Recompute habit impacts
    const period = date.slice(0, 7);
    const rules = db.prepare('SELECT habit_id FROM habit_money_rules WHERE user_id = ? AND is_active = 1 AND category_id = ?').all(req.user.id, category) as any[];
    for (const r of rules) {
      computeHabitImpact(req.user.id, r.habit_id, period);
    }
    
    res.json({ id, success: true });
  });

  app.put('/api/transactions/:id', authenticate, (req: any, res) => {
    const { id } = req.params;
    const { account_id, amount, type, category, description, date } = req.body;
    const userId = req.user.id;

    const oldTx = db.prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?').get(id, userId) as any;
    if (!oldTx) return res.status(404).json({ error: 'Not found' });

    // Revert old transaction's effect on balance
    const oldMultiplier = oldTx.type === 'INCOME' ? -1 : 1;
    db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(oldTx.amount * oldMultiplier, oldTx.account_id);

    // Apply new transaction's effect on balance
    const newMultiplier = type === 'INCOME' ? 1 : -1;
    db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(amount * newMultiplier, account_id);

    db.prepare(`
      UPDATE transactions 
      SET account_id = ?, amount = ?, type = ?, category = ?, description = ?, date = ?
      WHERE id = ? AND user_id = ?
    `).run(account_id, amount, type, category, description, date, id, userId);

    // Recompute habit impacts
    const period = date.slice(0, 7);
    const oldPeriod = oldTx.date.slice(0, 7);
    
    const rules = db.prepare('SELECT habit_id FROM habit_money_rules WHERE user_id = ? AND is_active = 1 AND (category_id = ? OR category_id = ?)').all(userId, category, oldTx.category) as any[];
    for (const r of rules) {
      computeHabitImpact(userId, r.habit_id, period);
      if (period !== oldPeriod) {
        computeHabitImpact(userId, r.habit_id, oldPeriod);
      }
    }

    res.json({ success: true });
  });

  app.delete('/api/transactions/:id', authenticate, (req: any, res) => {
    const { id } = req.params;
    const userId = req.user.id;

    const oldTx = db.prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?').get(id, userId) as any;
    if (!oldTx) return res.status(404).json({ error: 'Not found' });

    // Revert transaction's effect on balance
    const oldMultiplier = oldTx.type === 'INCOME' ? -1 : 1;
    db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(oldTx.amount * oldMultiplier, oldTx.account_id);

    db.prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?').run(id, userId);
    
    // Recompute habit impacts
    const period = oldTx.date.slice(0, 7);
    const rules = db.prepare('SELECT habit_id FROM habit_money_rules WHERE user_id = ? AND is_active = 1 AND category_id = ?').all(userId, oldTx.category) as any[];
    for (const r of rules) {
      computeHabitImpact(userId, r.habit_id, period);
    }
    
    res.json({ success: true });
  });

  app.get('/api/categories', authenticate, (req: any, res) => {
    const categories = db.prepare("SELECT DISTINCT category FROM transactions WHERE user_id = ? AND category IS NOT NULL AND category != '' ORDER BY category").all(req.user.id);
    res.json(categories.map((c: any) => c.category));
  });

  // Accounts
  app.get('/api/accounts', authenticate, (req: any, res) => {
    const accounts = db.prepare('SELECT * FROM accounts WHERE user_id = ?').all(req.user.id);
    res.json(accounts);
  });

  // Habits
  app.get('/api/habits', authenticate, (req: any, res) => {
    const habits = db.prepare('SELECT * FROM habits WHERE user_id = ?').all(req.user.id);
    const today = new Date().toISOString().slice(0, 10);
    
    // Attach today's log status
    const habitsWithLogs = habits.map((h: any) => {
      const log = db.prepare('SELECT completed FROM habit_logs WHERE habit_id = ? AND date = ?').get(h.id, today) as any;
      return { ...h, completedToday: !!log?.completed };
    });
    
    res.json(habitsWithLogs);
  });

  app.post('/api/habits/:id/toggle', authenticate, (req: any, res) => {
    const { id } = req.params;
    const today = new Date().toISOString().slice(0, 10);
    const log = db.prepare('SELECT id, completed FROM habit_logs WHERE habit_id = ? AND date = ?').get(id, today) as any;
    
    if (log) {
      db.prepare('UPDATE habit_logs SET completed = ? WHERE id = ?').run(log.completed ? 0 : 1, log.id);
    } else {
      db.prepare('INSERT INTO habit_logs (id, habit_id, date, completed) VALUES (?, ?, ?, ?)').run(
        `log-${Date.now()}`, id, today, 1
      );
    }
    
    // Recompute impact
    const period = today.slice(0, 7);
    computeHabitImpact(req.user.id, id, period);
    
    res.json({ success: true });
  });

  app.post('/api/habits/:id/money-rule', authenticate, (req: any, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;
      const data = moneyRuleSchema.parse(req.body);
      
      const existing = db.prepare('SELECT id FROM habit_money_rules WHERE habit_id = ? AND user_id = ?').get(id, userId) as any;
      
      if (existing) {
        db.prepare(`
          UPDATE habit_money_rules 
          SET type = ?, category_id = ?, amount_per_occurrence = ?, baseline_frequency_per_week = ?, currency = ?, is_active = ?
          WHERE id = ?
        `).run(data.type, data.category_id || null, data.amount_per_occurrence, data.baseline_frequency_per_week, data.currency, data.is_active ? 1 : 0, existing.id);
      } else {
        db.prepare(`
          INSERT INTO habit_money_rules (id, user_id, habit_id, type, category_id, amount_per_occurrence, baseline_frequency_per_week, currency, is_active)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(`rule-${Date.now()}`, userId, id, data.type, data.category_id || null, data.amount_per_occurrence, data.baseline_frequency_per_week, data.currency, data.is_active ? 1 : 0);
      }
      
      const period = new Date().toISOString().slice(0, 7);
      computeHabitImpact(userId, id, period);
      
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.errors || 'Invalid data' });
    }
  });

  app.get('/api/habits/money-impacts', authenticate, (req: any, res) => {
    const userId = req.user.id;
    const period = req.query.period || new Date().toISOString().slice(0, 7);
    
    const impacts = db.prepare(`
      SELECT s.*, r.currency, r.type, r.category_id, r.amount_per_occurrence, r.baseline_frequency_per_week
      FROM habit_money_impact_snapshots s
      JOIN habit_money_rules r ON s.habit_id = r.habit_id
      WHERE s.user_id = ? AND s.period = ? AND r.is_active = 1
    `).all(userId, period);
    
    res.json(impacts);
  });

  app.post('/api/habits/money-impacts/recompute', authenticate, (req: any, res) => {
    const userId = req.user.id;
    const period = req.query.period || new Date().toISOString().slice(0, 7);
    
    const rules = db.prepare('SELECT habit_id FROM habit_money_rules WHERE user_id = ? AND is_active = 1').all(userId) as any[];
    for (const r of rules) {
      computeHabitImpact(userId, r.habit_id, period);
    }
    
    res.json({ success: true });
  });

  // Gemini Image Analysis for Receipts
  app.post('/api/analyze-receipt', authenticate, async (req: any, res) => {
    try {
      const { imageBase64 } = req.body; // Expecting base64 string without data:image/... prefix
      if (!imageBase64) return res.status(400).json({ error: 'No image provided' });

      const prompt = `Analyze this receipt or invoice. Extract the following information and return ONLY a JSON object with these exact keys:
      - "amount": The total amount (number only)
      - "date": The date of the transaction in YYYY-MM-DD format
      - "category": A suggested category (e.g., Food, Transport, Housing, Utilities, Shopping)
      - "description": The merchant name or a short description
      Do not include any markdown formatting or extra text, just the raw JSON object.`;

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-pro-preview',
        contents: {
          parts: [
            { inlineData: { data: imageBase64, mimeType: 'image/jpeg' } },
            { text: prompt }
          ]
        }
      });

      const text = response.text || '{}';
      // Clean up markdown if model still returns it
      const cleanedText = text.replace(/```json/g, '').replace(/```/g, '').trim();
      const data = JSON.parse(cleanedText);
      res.json(data);
    } catch (error: any) {
      console.error('Gemini API Error:', error);
      res.status(500).json({ error: 'Failed to analyze receipt' });
    }
  });

  // Budgets
  app.get('/api/budgets/progress', authenticate, (req: any, res) => {
    const userId = req.user.id;
    const currentMonth = new Date().toISOString().slice(0, 7);
    
    const budgets = db.prepare('SELECT * FROM budgets WHERE user_id = ? AND month = ?').all(userId, currentMonth) as any[];
    
    const progress = budgets.map(budget => {
      const expenses = db.prepare(`
        SELECT SUM(amount) as total 
        FROM transactions 
        WHERE user_id = ? AND type = 'EXPENSE' AND category = ? AND date LIKE ?
      `).get(userId, budget.category, `${currentMonth}%`) as any;
      
      return {
        ...budget,
        spent: expenses?.total || 0
      };
    });
    
    res.json(progress);
  });

  // --- Notifications ---
  app.get('/api/notifications/vapid-public-key', (req, res) => {
    res.send(vapidKeys.publicKey);
  });

  app.post('/api/notifications/subscribe', authenticate, (req: any, res) => {
    const subscription = req.body;
    const userId = req.user.id;
    const id = `sub-${Date.now()}`;
    
    // Check if subscription already exists for this endpoint
    const existing = db.prepare('SELECT id FROM push_subscriptions WHERE endpoint = ?').get(subscription.endpoint);
    if (!existing) {
      db.prepare(`
        INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth)
        VALUES (?, ?, ?, ?, ?)
      `).run(id, userId, subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth);
    }
    
    // Ensure preferences exist
    const prefs = db.prepare('SELECT user_id FROM notification_preferences WHERE user_id = ?').get(userId);
    if (!prefs) {
      db.prepare('INSERT INTO notification_preferences (user_id) VALUES (?)').run(userId);
    }
    
    res.status(201).json({ success: true });
  });

  app.post('/api/notifications/unsubscribe', authenticate, (req: any, res) => {
    const { endpoint } = req.body;
    const userId = req.user.id;
    
    db.prepare('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?').run(userId, endpoint);
    
    res.json({ success: true });
  });

  app.get('/api/notifications/preferences', authenticate, (req: any, res) => {
    const prefs = db.prepare('SELECT * FROM notification_preferences WHERE user_id = ?').get(req.user.id);
    if (!prefs) {
      return res.json({ habit_reminders: 1, budget_alerts: 1, financial_summaries: 1, summary_frequency: 'WEEKLY' });
    }
    res.json(prefs);
  });

  app.put('/api/notifications/preferences', authenticate, (req: any, res) => {
    const { habit_reminders, budget_alerts, financial_summaries, summary_frequency } = req.body;
    const userId = req.user.id;
    
    const existing = db.prepare('SELECT user_id FROM notification_preferences WHERE user_id = ?').get(userId);
    if (existing) {
      db.prepare(`
        UPDATE notification_preferences 
        SET habit_reminders = ?, budget_alerts = ?, financial_summaries = ?, summary_frequency = ?
        WHERE user_id = ?
      `).run(habit_reminders ? 1 : 0, budget_alerts ? 1 : 0, financial_summaries ? 1 : 0, summary_frequency, userId);
    } else {
      db.prepare(`
        INSERT INTO notification_preferences (user_id, habit_reminders, budget_alerts, financial_summaries, summary_frequency)
        VALUES (?, ?, ?, ?, ?)
      `).run(userId, habit_reminders ? 1 : 0, budget_alerts ? 1 : 0, financial_summaries ? 1 : 0, summary_frequency);
    }
    res.json({ success: true });
  });

  app.post('/api/notifications/test', authenticate, async (req: any, res) => {
    const userId = req.user.id;
    const subs = db.prepare('SELECT * FROM push_subscriptions WHERE user_id = ?').all(userId) as any[];
    
    const payload = JSON.stringify({
      title: 'Conexión Exitosa',
      body: 'Tu dispositivo está configurado correctamente para recibir alertas financieras de Tuwebai.',
      icon: '/icon.png'
    });

    for (const sub of subs) {
      try {
        await webpush.sendNotification({
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth }
        }, payload);
      } catch (err: any) {
        if (err.statusCode === 410 || err.statusCode === 404) {
          db.prepare('DELETE FROM push_subscriptions WHERE id = ?').run(sub.id);
        }
      }
    }
    res.json({ success: true, sentTo: subs.length });
  });

  app.post('/api/notifications/trigger-reminders', authenticate, async (req: any, res) => {
    const userId = req.user.id;
    const today = new Date().toISOString().slice(0, 10);
    
    // Find habits not completed today
    const habits = db.prepare(`
      SELECT h.* 
      FROM habits h
      LEFT JOIN habit_logs hl ON h.id = hl.habit_id AND hl.date = ?
      WHERE h.user_id = ? AND hl.id IS NULL
    `).all(today, userId) as any[];

    let title = 'Recordatorio de Hábitos';
    let body = '';
    if (habits.length > 0) {
      body = `Tienes ${habits.length} hábito(s) pendiente(s) hoy. Mantén tu racha y asegura tu crecimiento financiero.`;
    } else {
      body = `¡Excelente trabajo! Has completado todos tus hábitos financieros de hoy. Tu disciplina construye tu futuro.`;
    }

    await sendPushNotification(userId, title, body, 'habit', true);
    
    res.json({ success: true, habitsPending: habits.length });
  });

  app.post('/api/notifications/trigger-summary', authenticate, async (req: any, res) => {
    const userId = req.user.id;
    const currentMonth = new Date().toISOString().slice(0, 7);
    
    const expenses = db.prepare(`
      SELECT SUM(amount) as total 
      FROM transactions 
      WHERE user_id = ? AND type = 'EXPENSE' AND date LIKE ?
    `).get(userId, `${currentMonth}%`) as any;

    const income = db.prepare(`
      SELECT SUM(amount) as total 
      FROM transactions 
      WHERE user_id = ? AND type = 'INCOME' AND date LIKE ?
    `).get(userId, `${currentMonth}%`) as any;

    const totalExpenses = expenses?.total || 0;
    const totalIncome = income?.total || 0;
    const net = totalIncome - totalExpenses;

    const formatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
    
    let title = 'Resumen Financiero Mensual';
    let body = `Ingresos: ${formatter.format(totalIncome)} | Gastos: ${formatter.format(totalExpenses)}\nFlujo Neto: ${formatter.format(net)}. Revisa tu panel para más detalles.`;

    await sendPushNotification(userId, title, body, 'summary', true);

    res.json({ success: true });
  });

  // Helper to send push notifications
  const sendPushNotification = async (userId: string, title: string, body: string, type: string, force: boolean = false) => {
    const prefs = db.prepare('SELECT * FROM notification_preferences WHERE user_id = ?').get(userId) as any;
    
    if (!force && prefs) {
      if (type === 'budget' && !prefs.budget_alerts) return;
      if (type === 'habit' && !prefs.habit_reminders) return;
      if (type === 'summary' && !prefs.financial_summaries) return;
    }

    const subs = db.prepare('SELECT * FROM push_subscriptions WHERE user_id = ?').all(userId) as any[];
    const payload = JSON.stringify({ title, body, icon: '/icon.png' });

    for (const sub of subs) {
      try {
        await webpush.sendNotification({
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth }
        }, payload);
      } catch (err: any) {
        if (err.statusCode === 410 || err.statusCode === 404) {
          db.prepare('DELETE FROM push_subscriptions WHERE id = ?').run(sub.id);
        }
      }
    }
  };

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
