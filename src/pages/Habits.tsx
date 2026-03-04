import React, { useEffect, useState } from 'react';
import { useAuthStore } from '../store';
import { CheckCircle2, Circle, Flame, TrendingUp, DollarSign, X } from 'lucide-react';

export default function Habits() {
  const { token } = useAuthStore();
  const [habits, setHabits] = useState([]);
  const [impacts, setImpacts] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  
  const [linkingHabit, setLinkingHabit] = useState<any | null>(null);
  const [ruleForm, setRuleForm] = useState({
    type: 'expense_avoidance',
    category_id: '',
    amount_per_occurrence: '',
    baseline_frequency_per_week: '',
    currency: 'USD'
  });

  const fetchData = async () => {
    const [habitsRes, impactsRes, catRes] = await Promise.all([
      fetch('/api/habits', { headers: { Authorization: `Bearer ${token}` } }),
      fetch('/api/habits/money-impacts', { headers: { Authorization: `Bearer ${token}` } }),
      fetch('/api/categories', { headers: { Authorization: `Bearer ${token}` } })
    ]);
    
    setHabits(await habitsRes.json());
    setImpacts(await impactsRes.json());
    setCategories(await catRes.json());
  };

  useEffect(() => {
    fetchData();
  }, [token]);

  const toggleHabit = async (id: string) => {
    await fetch(`/api/habits/${id}/toggle`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` }
    });
    fetchData();
  };

  const handleLinkMoney = (habit: any) => {
    const existingImpact = impacts.find(i => i.habit_id === habit.id);
    if (existingImpact) {
      setRuleForm({
        type: existingImpact.type,
        category_id: existingImpact.category_id || '',
        amount_per_occurrence: existingImpact.amount_per_occurrence.toString(),
        baseline_frequency_per_week: existingImpact.baseline_frequency_per_week.toString(),
        currency: existingImpact.currency
      });
    } else {
      setRuleForm({
        type: 'expense_avoidance',
        category_id: '',
        amount_per_occurrence: '',
        baseline_frequency_per_week: '',
        currency: 'USD'
      });
    }
    setLinkingHabit(habit);
  };

  const saveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkingHabit) return;

    await fetch(`/api/habits/${linkingHabit.id}/money-rule`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}` 
      },
      body: JSON.stringify({
        type: ruleForm.type,
        category_id: ruleForm.category_id || null,
        amount_per_occurrence: parseFloat(ruleForm.amount_per_occurrence),
        baseline_frequency_per_week: parseFloat(ruleForm.baseline_frequency_per_week),
        currency: ruleForm.currency,
        is_active: true
      })
    });
    
    setLinkingHabit(null);
    fetchData();
  };

  return (
    <div className="space-y-8 relative">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-zinc-50">Atomic Habits</h1>
        <p className="text-zinc-400 mt-2">Track habits that impact your financial goals.</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {habits.map((habit: any) => {
          const impact = impacts.find(i => i.habit_id === habit.id);
          
          return (
            <div key={habit.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-sm hover:border-zinc-700 transition-colors group relative">
              <button 
                onClick={() => handleLinkMoney(habit)}
                className="absolute top-4 right-14 p-2 text-zinc-500 hover:text-emerald-400 transition-colors"
                title="Link to Money"
              >
                <DollarSign className="w-5 h-5" />
              </button>
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="text-lg font-semibold text-zinc-100">{habit.name}</h3>
                  <p className="text-sm text-zinc-400 mt-1">{habit.description}</p>
                </div>
                <button 
                  onClick={() => toggleHabit(habit.id)}
                  className="text-zinc-500 hover:text-emerald-400 transition-colors"
                  title={habit.completedToday ? "Mark incomplete" : "Mark complete"}
                >
                  {habit.completedToday ? (
                    <CheckCircle2 className="w-8 h-8 text-emerald-400" />
                  ) : (
                    <Circle className="w-8 h-8" />
                  )}
                </button>
              </div>
              
              {impact && (
                <div className="mt-4 bg-zinc-950/50 rounded-xl p-4 border border-zinc-800/50">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs text-zinc-500 uppercase font-semibold tracking-wider">Estimated Savings</span>
                    <span className="text-sm font-medium text-zinc-300">${impact.estimated_savings.toLocaleString()}</span>
                  </div>
                  {impact.real_savings !== null && (
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-zinc-500 uppercase font-semibold tracking-wider">Real Savings</span>
                      <span className="text-sm font-bold text-emerald-400">${impact.real_savings.toLocaleString()}</span>
                    </div>
                  )}
                  {impact.real_savings > 0 && (
                    <p className="text-xs text-emerald-500/80 mt-2">
                      Este hábito te ahorró ${impact.real_savings.toLocaleString()} este mes.
                    </p>
                  )}
                </div>
              )}

              <div className="mt-6 pt-6 border-t border-zinc-800/50 flex items-center justify-between text-sm">
                <div className="flex items-center gap-2 text-orange-400 font-medium">
                  <Flame className="w-4 h-4" />
                  <span>3 Day Streak</span>
                </div>
              </div>
            </div>
          );
        })}
        {habits.length === 0 && (
          <div className="col-span-full p-12 border-2 border-dashed border-zinc-800 rounded-2xl text-center text-zinc-500">
            No habits configured yet.
          </div>
        )}
      </div>

      {linkingHabit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-w-md w-full shadow-2xl relative">
            <button 
              onClick={() => setLinkingHabit(null)}
              className="absolute top-4 right-4 p-2 text-zinc-400 hover:text-zinc-100 bg-zinc-800/50 hover:bg-zinc-800 rounded-full transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-xl font-semibold text-zinc-100 mb-6 flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-emerald-400" />
              Link Habit to Money
            </h3>
            
            <form onSubmit={saveRule} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">Impact Type</label>
                <select 
                  value={ruleForm.type}
                  onChange={e => setRuleForm({...ruleForm, type: e.target.value})}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-zinc-100 focus:ring-2 focus:ring-emerald-500/50"
                >
                  <option value="expense_avoidance">Expense Avoidance</option>
                  <option value="expense_reduction">Expense Reduction</option>
                  <option value="income_increase">Income Increase</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">Affected Category (Optional)</label>
                <select 
                  value={ruleForm.category_id}
                  onChange={e => setRuleForm({...ruleForm, category_id: e.target.value})}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-zinc-100 focus:ring-2 focus:ring-emerald-500/50"
                >
                  <option value="">None</option>
                  {categories.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">Amount per occurrence</label>
                <input 
                  type="number" step="0.01" required min="0.01"
                  value={ruleForm.amount_per_occurrence}
                  onChange={e => setRuleForm({...ruleForm, amount_per_occurrence: e.target.value})}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-zinc-100 focus:ring-2 focus:ring-emerald-500/50"
                  placeholder="e.g. 5.00"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">Baseline frequency per week</label>
                <input 
                  type="number" step="0.1" required min="0" max="21"
                  value={ruleForm.baseline_frequency_per_week}
                  onChange={e => setRuleForm({...ruleForm, baseline_frequency_per_week: e.target.value})}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-zinc-100 focus:ring-2 focus:ring-emerald-500/50"
                  placeholder="e.g. 3"
                />
              </div>
              
              <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800/50 mt-4">
                <p className="text-sm text-zinc-400">
                  Estimated Monthly Savings: <span className="text-emerald-400 font-bold">
                    ${((parseFloat(ruleForm.baseline_frequency_per_week) || 0) * 4.345 * (parseFloat(ruleForm.amount_per_occurrence) || 0)).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </span>
                </p>
              </div>

              <div className="flex gap-3 pt-4">
                <button 
                  type="submit" 
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold transition-colors bg-emerald-500 hover:bg-emerald-400 text-zinc-950"
                >
                  Save Rule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
