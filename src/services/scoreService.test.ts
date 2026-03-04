import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { calculateScore } from './scoreService';
import db from '../db';

// Mock the db module
vi.mock('../db', () => {
  return {
    default: {
      prepare: vi.fn(),
    },
  };
});

describe('scoreService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Set a fixed date for consistent testing
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-15T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const mockDbResponses = (responses: Record<string, any>) => {
    (db.prepare as any).mockImplementation((query: string) => {
      if (query.includes('FROM habits')) {
        return { all: () => responses.habits || [] };
      }
      if (query.includes('FROM habit_logs')) {
        return { get: () => responses.habitLogs || { count: 0 } };
      }
      if (query.includes('FROM budgets')) {
        return { all: () => responses.budgets || [] };
      }
      if (query.includes('FROM transactions')) {
        return { get: () => responses.transactions || { spent: 0 } };
      }
      if (query.includes('FROM goals WHERE id = ?')) {
        return { get: () => responses.goalData || { created_at: '2026-01-01T00:00:00Z' } };
      }
      if (query.includes('FROM goals')) {
        return { all: () => responses.goals || [] };
      }
      if (query.includes('SELECT COUNT(DISTINCT date_str)')) {
        return { get: () => responses.activeDays || { count: 0 } };
      }
      return { all: () => [], get: () => null };
    });
  };

  it('1. should return neutral score when no data is present', () => {
    mockDbResponses({});
    
    const result = calculateScore('2026-03', 'user1');
    
    expect(result.breakdown.habits).toBe(15);
    expect(result.breakdown.budgets).toBe(17);
    expect(result.breakdown.goals).toBe(12);
    expect(result.breakdown.consistency).toBe(0);
    expect(result.totalScore).toBe(44); // 15 + 17 + 12 + 0
    expect(result.labels.grade).toBe('Crítico');
  });

  it('2. should calculate correct score with perfect habits, budgets, goals, and consistency', () => {
    mockDbResponses({
      habits: [{ id: 'h1' }],
      habitLogs: { count: 15 }, // 15 days elapsed in March 2026
      budgets: [{ id: 'b1', category: 'Food', limit: 1000 }],
      transactions: { spent: 500 }, // usage = 0.5 <= 0.7 -> score 1.0
      goals: [{ id: 'g1', target_amount: 1000, current_amount: 1000, deadline: '2026-12-31T00:00:00Z' }],
      goalData: { created_at: '2026-01-01T00:00:00Z' },
      activeDays: { count: 15 } // active every day
    });

    const result = calculateScore('2026-03', 'user1');
    
    expect(result.breakdown.habits).toBe(30);
    expect(result.breakdown.budgets).toBe(35);
    expect(result.breakdown.goals).toBe(25);
    expect(result.breakdown.consistency).toBe(10);
    expect(result.totalScore).toBe(100);
    expect(result.labels.grade).toBe('Excelente');
  });

  it('3. should penalize excess budget', () => {
    mockDbResponses({
      budgets: [{ id: 'b1', category: 'Food', limit: 1000 }],
      transactions: { spent: 1500 }, // usage = 1.5 > 1.0 -> max(0, 0.5 - 0.5 * 0.5) = 0.25
    });

    const result = calculateScore('2026-03', 'user1');
    // 35 * 0.25 = 8.75 -> round to 9
    expect(result.breakdown.budgets).toBe(9);
  });

  it('4. should handle goals without deadline', () => {
    mockDbResponses({
      goals: [{ id: 'g1', target_amount: 1000, current_amount: 500, deadline: null }],
    });

    const result = calculateScore('2026-03', 'user1');
    // progress = 0.5. No deadline -> score = progress = 0.5. 25 * 0.5 = 12.5 -> round to 13
    expect(result.breakdown.goals).toBe(13);
  });

  it('5. should handle period with 1 day (e.g. 1st of month)', () => {
    vi.setSystemTime(new Date('2026-03-01T12:00:00Z'));
    
    mockDbResponses({
      habits: [{ id: 'h1' }],
      habitLogs: { count: 1 }, // 1 day elapsed
      activeDays: { count: 1 } // active 1 day
    });

    const result = calculateScore('2026-03', 'user1');
    
    expect(result.breakdown.habits).toBe(30); // 1/1 = 100%
    expect(result.breakdown.consistency).toBe(10); // 1/1 = 100%
  });

  it('6. should handle zero limit budget (net negative or zero budget)', () => {
    mockDbResponses({
      budgets: [{ id: 'b1', category: 'Food', limit: 0 }],
      transactions: { spent: 100 }, // usage = spent > 0 ? 2 : 0 -> 2. Score = max(0, 0.5 - 1.0 * 0.5) = 0
    });

    const result = calculateScore('2026-03', 'user1');
    expect(result.breakdown.budgets).toBe(0);
  });
});
