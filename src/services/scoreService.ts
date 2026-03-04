import db from '../db';

export interface ScoreBreakdown {
  habits: number;
  budgets: number;
  goals: number;
  consistency: number;
}

export interface ScoreResult {
  totalScore: number;
  breakdown: ScoreBreakdown;
  labels: {
    grade: 'Excelente' | 'Bien' | 'En riesgo' | 'Crítico';
  };
  insights: string[];
}

export function calculateScore(period: string, userId: string): ScoreResult {
  // Parse period (YYYY-MM)
  const [yearStr, monthStr] = period.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  
  // Calculate days in period
  const now = new Date();
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() + 1 === month;
  const daysInMonth = new Date(year, month, 0).getDate();
  const periodDays = isCurrentMonth ? now.getDate() : daysInMonth;

  const startDate = `${period}-01`;
  const endDate = `${period}-${daysInMonth.toString().padStart(2, '0')}`;

  // --- A) Habits (0-30) ---
  const habits = db.prepare('SELECT id FROM habits WHERE user_id = ?').all(userId) as { id: string }[];
  let habitsScore = 15; // Neutral default
  
  if (habits.length > 0) {
    const habitIds = habits.map(h => h.id);
    const placeholders = habitIds.map(() => '?').join(',');
    
    // Count completed checks in the period
    const logs = db.prepare(`
      SELECT COUNT(*) as count 
      FROM habit_logs 
      WHERE habit_id IN (${placeholders}) 
      AND date >= ? AND date <= ? 
      AND completed = 1
    `).get(...habitIds, startDate, endDate) as { count: number };
    
    const completedChecks = logs.count;
    // Assuming DAILY habits for simplicity, total checks = active habits * periodDays
    const totalChecks = habits.length * periodDays;
    
    const habitCompletionRate = totalChecks > 0 ? completedChecks / totalChecks : 0;
    habitsScore = Math.min(30, Math.max(0, 30 * habitCompletionRate));
  }

  // --- B) Budgets (0-35) ---
  const budgets = db.prepare('SELECT id, category, amount as "limit" FROM budgets WHERE user_id = ? AND month = ?').all(userId, period) as { id: string, category: string, limit: number }[];
  let budgetsScore = 17; // Neutral default
  
  if (budgets.length > 0) {
    let totalBudgetScore = 0;
    
    for (const budget of budgets) {
      const spentRow = db.prepare(`
        SELECT SUM(amount) as spent 
        FROM transactions 
        WHERE user_id = ? AND category = ? AND type = 'EXPENSE' 
        AND date >= ? AND date <= ?
      `).get(userId, budget.category, startDate, endDate + 'T23:59:59.999Z') as { spent: number | null };
      
      const spent = spentRow.spent || 0;
      const usage = budget.limit > 0 ? spent / budget.limit : (spent > 0 ? 2 : 0);
      
      let budgetScore = 0;
      if (usage <= 0.7) {
        budgetScore = 1.0;
      } else if (usage <= 1.0) {
        budgetScore = 1.0 - ((usage - 0.7) / 0.3) * 0.5;
      } else {
        budgetScore = Math.max(0, 0.5 - (usage - 1.0) * 0.5);
      }
      totalBudgetScore += budgetScore;
    }
    
    budgetsScore = 35 * (totalBudgetScore / budgets.length);
  }

  // --- C) Goals (0-25) ---
  const goals = db.prepare('SELECT id, target_amount, current_amount, deadline FROM goals WHERE user_id = ?').all(userId) as { id: string, target_amount: number, current_amount: number, deadline: string | null }[];
  let goalsScore = 12; // Neutral default
  
  if (goals.length > 0) {
    let totalGoalScore = 0;
    
    for (const goal of goals) {
      const progress = goal.target_amount > 0 ? Math.min(1, goal.current_amount / goal.target_amount) : 0;
      
      if (goal.deadline) {
        const deadlineDate = new Date(goal.deadline);
        const monthsLeft = (deadlineDate.getFullYear() - now.getFullYear()) * 12 + (deadlineDate.getMonth() - now.getMonth());
        
        // Simple forecast: if we need to save X more in Y months, are we saving enough?
        // For simplicity, we just check if current progress is on track linearly
        const totalMonths = goal.id ? 12 : 12; // We don't have created_at easily here, let's just use a simple heuristic or fetch created_at
        
        // Let's fetch created_at to do a proper linear forecast
        const goalData = db.prepare('SELECT created_at FROM goals WHERE id = ?').get(goal.id) as { created_at: string };
        const createdDate = new Date(goalData.created_at);
        const totalDurationMs = deadlineDate.getTime() - createdDate.getTime();
        const elapsedMs = now.getTime() - createdDate.getTime();
        
        const expectedProgress = totalDurationMs > 0 ? Math.min(1, Math.max(0, elapsedMs / totalDurationMs)) : 1;
        const onTrack = progress >= expectedProgress ? 1 : 0;
        
        totalGoalScore += 0.6 * progress + 0.4 * onTrack;
      } else {
        totalGoalScore += progress;
      }
    }
    
    goalsScore = 25 * (totalGoalScore / goals.length);
  }

  // --- D) Consistency (0-10) ---
  // Active days: days with >= 1 transaction OR habit check
  const activeDaysRow = db.prepare(`
    SELECT COUNT(DISTINCT date_str) as count FROM (
      SELECT substr(date, 1, 10) as date_str FROM transactions WHERE user_id = ? AND date >= ? AND date <= ?
      UNION
      SELECT date as date_str FROM habit_logs hl JOIN habits h ON hl.habit_id = h.id WHERE h.user_id = ? AND hl.date >= ? AND hl.date <= ? AND hl.completed = 1
    )
  `).get(userId, startDate, endDate + 'T23:59:59.999Z', userId, startDate, endDate) as { count: number };
  
  const activeDays = activeDaysRow.count;
  const consistencyScore = Math.min(10, Math.max(0, 10 * (activeDays / periodDays)));

  // --- Total Score ---
  const totalScore = Math.round(habitsScore + budgetsScore + goalsScore + consistencyScore);
  const clampedScore = Math.min(100, Math.max(0, totalScore));

  // --- Labels ---
  let grade: 'Excelente' | 'Bien' | 'En riesgo' | 'Crítico' = 'Crítico';
  if (clampedScore >= 85) grade = 'Excelente';
  else if (clampedScore >= 70) grade = 'Bien';
  else if (clampedScore >= 50) grade = 'En riesgo';

  // --- Insights ---
  const insights: string[] = [];
  
  // Find the weakest component relative to its max score
  const ratios = {
    habits: habitsScore / 30,
    budgets: budgetsScore / 35,
    goals: goalsScore / 25,
    consistency: consistencyScore / 10
  };
  
  const minRatio = Math.min(ratios.habits, ratios.budgets, ratios.goals, ratios.consistency);
  
  if (minRatio === ratios.budgets && ratios.budgets < 0.8) {
    insights.push("Tus gastos están cerca o superan el límite. Revisa tus presupuestos.");
  } else if (minRatio === ratios.habits && ratios.habits < 0.8) {
    insights.push("Tu constancia en hábitos ha bajado. Intenta completar tus hábitos hoy.");
  } else if (minRatio === ratios.goals && ratios.goals < 0.8) {
    insights.push("Tus metas están avanzando lento. Considera aumentar tus aportes.");
  } else if (minRatio === ratios.consistency && ratios.consistency < 0.8) {
    insights.push("Registra tus gastos y hábitos regularmente para mantener el control.");
  }
  
  if (insights.length === 0) {
    insights.push("¡Excelente trabajo! Mantén este ritmo financiero.");
  }

  return {
    totalScore: clampedScore,
    breakdown: {
      habits: Math.round(habitsScore),
      budgets: Math.round(budgetsScore),
      goals: Math.round(goalsScore),
      consistency: Math.round(consistencyScore)
    },
    labels: { grade },
    insights
  };
}
