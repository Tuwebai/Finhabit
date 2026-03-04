import { useEffect, useState } from 'react';
import { useAuthStore } from '../store';
import { Target, Calendar, TrendingUp, Clock } from 'lucide-react';
import { motion } from 'framer-motion';

export default function Goals() {
  const { token } = useAuthStore();
  const [goals, setGoals] = useState<any[]>([]);
  const [forecasts, setForecasts] = useState<any[]>([]);

  useEffect(() => {
    fetch('/api/dashboard', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(data => setGoals(data.goals || []));

    fetch('/api/forecast/goals', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(data => setForecasts(data || []));
  }, [token]);

  return (
    <div className="space-y-8 max-w-5xl">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-zinc-50">Financial Goals</h1>
        <p className="text-zinc-400 mt-2">Track progress towards your big milestones.</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {goals.map((goal: any, index: number) => {
          const progress = Math.min(100, Math.round((goal.current_amount / goal.target_amount) * 100));
          const deadline = new Date(goal.deadline).toLocaleDateString();
          const forecast = forecasts.find(f => f.goalId === goal.id);
          
          return (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              key={goal.id} 
              className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-sm relative overflow-hidden"
            >
              {/* Background gradient for visual flair */}
              <div className="absolute top-0 right-0 -mt-16 -mr-16 w-48 h-48 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />

              <div className="flex items-start justify-between mb-8 relative z-10">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-2xl">
                    <Target className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold text-zinc-100">{goal.name}</h3>
                    <p className="text-sm text-zinc-400 flex items-center gap-2 mt-1">
                      <Calendar className="w-4 h-4" />
                      Target: {deadline}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-4 relative z-10">
                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-3xl font-bold text-zinc-50 tracking-tight">
                      ${goal.current_amount.toLocaleString()}
                    </p>
                    <p className="text-sm text-zinc-500 font-medium mt-1">
                      of ${goal.target_amount.toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-sm font-semibold">
                      <TrendingUp className="w-4 h-4" />
                      {progress}%
                    </span>
                  </div>
                </div>

                <div className="relative pt-2">
                  <div className="flex justify-between text-xs font-medium text-zinc-500 mb-2">
                    <span>$0</span>
                    <span>${(goal.target_amount - goal.current_amount).toLocaleString()} left</span>
                  </div>
                  <div className="h-4 bg-zinc-950 rounded-full overflow-hidden border border-zinc-800/50 p-0.5">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      transition={{ duration: 1.5, ease: "easeOut", delay: 0.2 + (index * 0.1) }}
                      className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 rounded-full relative overflow-hidden"
                    >
                      {/* Shimmer effect */}
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-shimmer" />
                    </motion.div>
                  </div>
                </div>

                {forecast && forecast.remaining > 0 && (
                  <div className="mt-6 pt-4 border-t border-zinc-800/50">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-lg shrink-0">
                        <Clock className="w-4 h-4" />
                      </div>
                      <div>
                        {forecast.predictedAchieveDate ? (
                          <>
                            <p className="text-sm font-medium text-zinc-200">
                              A este ritmo: {new Date(forecast.predictedAchieveDate).toLocaleDateString()}
                            </p>
                            {forecast.vsDeadlineText && (
                              <p className={`text-xs mt-1 font-medium ${forecast.vsDeadlineText.includes('tarde') ? 'text-red-400' : 'text-emerald-400'}`}>
                                {forecast.vsDeadlineText}
                              </p>
                            )}
                          </>
                        ) : (
                          <p className="text-sm font-medium text-red-400">
                            {forecast.vsDeadlineText}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          );
        })}
        {goals.length === 0 && (
          <div className="col-span-full p-12 border-2 border-dashed border-zinc-800 rounded-3xl text-center text-zinc-500">
            No goals configured yet.
          </div>
        )}
      </div>
    </div>
  );
}
