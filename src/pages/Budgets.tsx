import React, { useEffect, useState } from 'react';
import { useAuthStore } from '../store';
import { PieChart, TrendingDown, TrendingUp, AlertCircle } from 'lucide-react';
import { motion } from 'framer-motion';

export default function Budgets() {
  const { token } = useAuthStore();
  const [budgets, setBudgets] = useState<any[]>([]);

  useEffect(() => {
    fetch('/api/budgets/progress', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(data => setBudgets(data || []));
  }, [token]);

  return (
    <div className="space-y-8 max-w-5xl">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-zinc-50">Budgets</h1>
        <p className="text-zinc-400 mt-2">Monitor your monthly spending limits.</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {budgets.map((budget: any, index: number) => {
          const progress = Math.min(100, Math.round((budget.spent / budget.amount) * 100));
          const isOverBudget = budget.spent > budget.amount;
          const isNearLimit = progress >= 80 && !isOverBudget;

          return (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              key={budget.id || budget.category} 
              className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-sm relative overflow-hidden flex flex-col"
            >
              <div className="flex items-start justify-between mb-6 relative z-10">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${isOverBudget ? 'bg-red-500/10 text-red-400' : isNearLimit ? 'bg-amber-500/10 text-amber-400' : 'bg-emerald-500/10 text-emerald-400'}`}>
                    <PieChart className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-semibold text-zinc-100">{budget.category}</h3>
                </div>
                {isOverBudget && (
                  <AlertCircle className="w-5 h-5 text-red-400" />
                )}
              </div>

              <div className="space-y-4 relative z-10 flex-1 flex flex-col justify-end">
                <div className="flex items-end justify-between">
                  <div>
                    <p className={`text-2xl font-bold tracking-tight ${isOverBudget ? 'text-red-400' : 'text-zinc-50'}`}>
                      ${budget.spent.toLocaleString()}
                    </p>
                    <p className="text-xs text-zinc-500 font-medium mt-1">
                      of ${budget.amount.toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${isOverBudget ? 'bg-red-500/10 text-red-400' : isNearLimit ? 'bg-amber-500/10 text-amber-400' : 'bg-emerald-500/10 text-emerald-400'}`}>
                      {isOverBudget ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                      {progress}%
                    </span>
                  </div>
                </div>

                <div className="relative pt-2">
                  <div className="h-3 bg-zinc-950 rounded-full overflow-hidden border border-zinc-800/50 p-0.5">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      transition={{ duration: 1, ease: "easeOut", delay: 0.2 + (index * 0.1) }}
                      className={`h-full rounded-full relative overflow-hidden ${isOverBudget ? 'bg-red-500' : isNearLimit ? 'bg-amber-500' : 'bg-emerald-500'}`}
                    />
                  </div>
                </div>
                
                <div className="flex justify-between text-xs font-medium text-zinc-500 mt-1">
                  <span>$0</span>
                  <span>${Math.max(0, budget.amount - budget.spent).toLocaleString()} left</span>
                </div>
              </div>
            </motion.div>
          );
        })}
        {budgets.length === 0 && (
          <div className="col-span-full p-12 border-2 border-dashed border-zinc-800 rounded-3xl text-center text-zinc-500">
            No budgets configured yet.
          </div>
        )}
      </div>
    </div>
  );
}
