import { describe, it, expect } from 'vitest';
import { calculateMonthForecast, calculateGoalForecast } from './forecastMath';

describe('forecastMath', () => {
  describe('calculateMonthForecast', () => {
    it('should calculate correctly for mid-month', () => {
      const result = calculateMonthForecast(
        1500, // incomeSoFar
        500,  // expenseSoFar
        1000, // currentBalance
        15,   // daysElapsed
        30    // daysInMonth
      );
      
      // netSoFar = 1000
      // netPerDay = 1000 / 15 = 66.666
      // projectedNet = 66.666 * 30 = 2000
      // daysRemaining = 15
      // projectedEndOfMonthBalance = 1000 + (66.666 * 15) = 2000
      // conservativeBalance = 1000 + (66.666 * 0.8 * 15) = 1800
      // optimisticBalance = 1000 + (66.666 * 1.2 * 15) = 2200
      
      expect(result.netSoFar).toBe(1000);
      expect(Math.round(result.projectedNet)).toBe(2000);
      expect(Math.round(result.projectedEndOfMonthBalance)).toBe(2000);
      expect(Math.round(result.conservativeBalance)).toBe(1800);
      expect(Math.round(result.optimisticBalance)).toBe(2200);
    });

    it('should handle day 1 (mes recién empezado)', () => {
      const result = calculateMonthForecast(
        100, // incomeSoFar
        0,   // expenseSoFar
        500, // currentBalance
        1,   // daysElapsed
        31   // daysInMonth
      );
      
      // netPerDay = 100
      // projectedEndOfMonthBalance = 500 + (100 * 30) = 3500
      expect(result.projectedEndOfMonthBalance).toBe(3500);
    });

    it('should handle negative net', () => {
      const result = calculateMonthForecast(
        0,    // incomeSoFar
        500,  // expenseSoFar
        1000, // currentBalance
        10,   // daysElapsed
        30    // daysInMonth
      );
      
      // netPerDay = -50
      // projectedEndOfMonthBalance = 1000 + (-50 * 20) = 0
      expect(result.projectedEndOfMonthBalance).toBe(0);
      expect(result.conservativeBalance).toBe(200); // 1000 + (-50 * 0.8 * 20) = 1000 - 800 = 200
      expect(result.optimisticBalance).toBe(-200); // 1000 + (-50 * 1.2 * 20) = 1000 - 1200 = -200
    });
  });

  describe('calculateGoalForecast', () => {
    it('should calculate months to goal correctly', () => {
      const today = new Date('2026-03-04T00:00:00Z');
      const result = calculateGoalForecast(
        1000, // goalTarget
        200,  // goalCurrentSaved
        '2026-11-04T00:00:00Z', // goalDeadline
        10,   // netPerDay
        30,   // daysInMonth
        today
      );
      
      // remaining = 800
      // monthlySavingsRate = 300
      // monthsToGoal = ceil(800 / 300) = 3
      // predictedAchieveDate = 2026-06-04
      // deadline = 2026-11-04
      // diff = 5 months before
      
      expect(result.remaining).toBe(800);
      expect(result.monthlySavingsRate).toBe(300);
      expect(result.monthsToGoal).toBe(3);
      expect(result.predictedAchieveDate).toBe('2026-06-04');
      expect(result.vsDeadlineText).toBe('5 meses antes');
    });

    it('should handle zero or negative savings rate', () => {
      const today = new Date('2026-03-04T00:00:00Z');
      const result = calculateGoalForecast(
        1000, 200, null, -5, 30, today
      );
      
      expect(result.monthlySavingsRate).toBe(0);
      expect(result.monthsToGoal).toBeNull();
      expect(result.vsDeadlineText).toBe('A este ritmo no llegarás con el flujo actual');
    });

    it('should handle goal already achieved', () => {
      const today = new Date('2026-03-04T00:00:00Z');
      const result = calculateGoalForecast(
        1000, 1000, null, 10, 30, today
      );
      
      expect(result.remaining).toBe(0);
      expect(result.vsDeadlineText).toBe('Meta alcanzada');
    });
  });
});
