export function calculateMonthForecast(
  incomeSoFar: number,
  expenseSoFar: number,
  currentBalance: number,
  daysElapsed: number,
  daysInMonth: number
) {
  const safeDaysElapsed = Math.max(1, daysElapsed);
  const daysRemaining = Math.max(0, daysInMonth - daysElapsed);
  
  const incomePerDay = incomeSoFar / safeDaysElapsed;
  const expensePerDay = expenseSoFar / safeDaysElapsed;
  const netPerDay = incomePerDay - expensePerDay;
  
  const projectedIncome = incomePerDay * daysInMonth;
  const projectedExpense = expensePerDay * daysInMonth;
  const projectedNet = projectedIncome - projectedExpense;
  
  const projectedEndOfMonthBalance = currentBalance + (netPerDay * daysRemaining);
  const conservativeBalance = currentBalance + ((netPerDay * 0.8) * daysRemaining);
  const optimisticBalance = currentBalance + ((netPerDay * 1.2) * daysRemaining);
  
  return {
    incomeSoFar,
    expenseSoFar,
    netSoFar: incomeSoFar - expenseSoFar,
    projectedNet,
    projectedEndOfMonthBalance,
    conservativeBalance,
    optimisticBalance,
    daysElapsed,
    daysRemaining
  };
}

export function calculateGoalForecast(
  goalTarget: number,
  goalCurrentSaved: number,
  goalDeadline: string | null,
  netPerDay: number,
  daysInMonth: number,
  todayDate: Date
) {
  const remaining = Math.max(0, goalTarget - goalCurrentSaved);
  const monthlySavingsRate = Math.max(0, netPerDay * daysInMonth);
  
  if (monthlySavingsRate === 0 || remaining === 0) {
    return {
      remaining,
      monthlySavingsRate,
      monthsToGoal: null,
      predictedAchieveDate: null,
      vsDeadlineText: remaining === 0 ? "Meta alcanzada" : "A este ritmo no llegarás con el flujo actual"
    };
  }
  
  const monthsToGoal = Math.ceil(remaining / monthlySavingsRate);
  
  const predictedDate = new Date(todayDate);
  predictedDate.setMonth(predictedDate.getMonth() + monthsToGoal);
  const predictedAchieveDate = predictedDate.toISOString().slice(0, 10);
  
  let vsDeadlineText = null;
  if (goalDeadline) {
    const deadlineDate = new Date(goalDeadline);
    // Difference in months
    const diffTime = deadlineDate.getTime() - predictedDate.getTime();
    const diffDays = diffTime / (1000 * 3600 * 24);
    const diffMonths = Math.round(diffDays / 30);
    
    if (diffMonths > 0) {
      vsDeadlineText = `${diffMonths} meses antes`;
    } else if (diffMonths < 0) {
      vsDeadlineText = `${Math.abs(diffMonths)} meses tarde`;
    } else {
      vsDeadlineText = `A tiempo`;
    }
  }
  
  return {
    remaining,
    monthlySavingsRate,
    monthsToGoal,
    predictedAchieveDate,
    vsDeadlineText
  };
}
