import { useEffect, useState } from 'react';
import { useAuthStore } from '../store';
import { Wallet, TrendingUp, TrendingDown, Target, LineChart as LineChartIcon, Activity } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

export default function Dashboard() {
  const { token } = useAuthStore();
  const [data, setData] = useState<any>(null);
  const [forecast, setForecast] = useState<any>(null);
  const [scoreData, setScoreData] = useState<any>(null);

  useEffect(() => {
    fetch('/api/dashboard', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.json())
      .then(setData);

    fetch('/api/forecast/month', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.json())
      .then(setForecast);

    const period = new Date().toISOString().slice(0, 7);
    fetch(`/api/score?period=${period}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.json())
      .then(setScoreData);
  }, [token]);

  if (!data || !forecast || !scoreData) return <div className="text-zinc-400 animate-pulse">Loading dashboard...</div>;
  if (data.error || forecast.error || scoreData.error) return <div className="text-red-400">Error loading dashboard data. Please try again.</div>;

  // Mock chart data based on recent transactions for demo
  const chartData = data.recentTransactions.map((tx: any) => ({
    name: new Date(tx.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    amount: tx.type === 'INCOME' ? tx.amount : -tx.amount,
  })).reverse();

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-zinc-50">Overview</h1>
        <p className="text-zinc-400 mt-2">Your financial summary at a glance.</p>
      </header>

      {/* FinHabit Score */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row gap-8 items-start md:items-center">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <Activity className="w-6 h-6 text-indigo-400" />
              <h2 className="text-xl font-bold text-zinc-100">FinHabit Score</h2>
              <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                scoreData.labels.grade === 'Excelente' ? 'bg-emerald-500/20 text-emerald-400' :
                scoreData.labels.grade === 'Bien' ? 'bg-blue-500/20 text-blue-400' :
                scoreData.labels.grade === 'En riesgo' ? 'bg-yellow-500/20 text-yellow-400' :
                'bg-red-500/20 text-red-400'
              }`}>
                {scoreData.labels.grade}
              </span>
            </div>
            <div className="flex items-end gap-2 mb-4">
              <span className="text-4xl font-black text-zinc-50">{scoreData.totalScore}</span>
              <span className="text-zinc-400 mb-1">/ 100</span>
            </div>
            
            <div className="w-full h-3 bg-zinc-800 rounded-full overflow-hidden mb-6">
              <div 
                className={`h-full rounded-full transition-all duration-1000 ${
                  scoreData.labels.grade === 'Excelente' ? 'bg-emerald-500' :
                  scoreData.labels.grade === 'Bien' ? 'bg-blue-500' :
                  scoreData.labels.grade === 'En riesgo' ? 'bg-yellow-500' :
                  'bg-red-500'
                }`}
                style={{ width: `${scoreData.totalScore}%` }}
              />
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-zinc-400">Hábitos</span>
                  <span className="text-zinc-300 font-medium">{scoreData.breakdown.habits}/30</span>
                </div>
                <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${(scoreData.breakdown.habits / 30) * 100}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-zinc-400">Presupuestos</span>
                  <span className="text-zinc-300 font-medium">{scoreData.breakdown.budgets}/35</span>
                </div>
                <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${(scoreData.breakdown.budgets / 35) * 100}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-zinc-400">Metas</span>
                  <span className="text-zinc-300 font-medium">{scoreData.breakdown.goals}/25</span>
                </div>
                <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${(scoreData.breakdown.goals / 25) * 100}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-zinc-400">Consistencia</span>
                  <span className="text-zinc-300 font-medium">{scoreData.breakdown.consistency}/10</span>
                </div>
                <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${(scoreData.breakdown.consistency / 10) * 100}%` }} />
                </div>
              </div>
            </div>
          </div>
          
          <div className="flex-1 w-full md:w-auto bg-zinc-800/50 rounded-xl p-5 border border-zinc-700/50">
            <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider mb-3">Insights & Acciones</h3>
            <ul className="space-y-3">
              {scoreData.insights.map((insight: string, idx: number) => (
                <li key={idx} className="flex items-start gap-3">
                  <div className="mt-0.5 w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
                  <span className="text-sm text-zinc-300 leading-relaxed">{insight}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-4 mb-4">
            <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-xl">
              <Wallet className="w-6 h-6" />
            </div>
            <h3 className="text-zinc-400 font-medium">Total Balance</h3>
          </div>
          <p className="text-3xl font-bold text-zinc-50">${data.totalBalance.toLocaleString()}</p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-4 mb-4">
            <div className="p-3 bg-blue-500/10 text-blue-400 rounded-xl">
              <TrendingUp className="w-6 h-6" />
            </div>
            <h3 className="text-zinc-400 font-medium">Monthly Income</h3>
          </div>
          <p className="text-3xl font-bold text-zinc-50">${data.monthlyIncome.toLocaleString()}</p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-4 mb-4">
            <div className="p-3 bg-red-500/10 text-red-400 rounded-xl">
              <TrendingDown className="w-6 h-6" />
            </div>
            <h3 className="text-zinc-400 font-medium">Monthly Expenses</h3>
          </div>
          <p className="text-3xl font-bold text-zinc-50">${data.monthlyExpenses.toLocaleString()}</p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-4 mb-4">
            <div className="p-3 bg-purple-500/10 text-purple-400 rounded-xl">
              <Target className="w-6 h-6" />
            </div>
            <h3 className="text-zinc-400 font-medium">Active Goals</h3>
          </div>
          <p className="text-3xl font-bold text-zinc-50">{data.goals.length}</p>
        </div>
      </div>

      {data.habitImpacts && (data.habitImpacts.estimated > 0 || data.habitImpacts.real > 0) && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <h3 className="text-lg font-semibold text-zinc-100">Habit Financial Impact</h3>
            <p className="text-sm text-zinc-400">How your habits are affecting your wallet this month.</p>
          </div>
          <div className="flex flex-wrap gap-8">
            <div>
              <p className="text-sm text-zinc-500 uppercase tracking-wider font-semibold">Estimated Savings</p>
              <p className="text-2xl font-bold text-zinc-300">${data.habitImpacts.estimated.toLocaleString()}</p>
            </div>
            {data.habitImpacts.real > 0 && (
              <div>
                <p className="text-sm text-zinc-500 uppercase tracking-wider font-semibold">Real Savings</p>
                <p className="text-2xl font-bold text-emerald-400">${data.habitImpacts.real.toLocaleString()}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Month Forecast */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-lg">
              <LineChartIcon className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-semibold text-zinc-100">Predicción fin de mes</h3>
          </div>
          <p className="text-sm text-zinc-400">Si continúas con este ritmo...</p>
        </div>
        <div className="text-left md:text-right">
          <p className={`text-3xl font-bold ${forecast.projectedEndOfMonthBalance < 0 ? 'text-red-400' : 'text-zinc-50'}`}>
            ${Math.round(forecast.projectedEndOfMonthBalance).toLocaleString()}
          </p>
          <p className="text-sm text-zinc-500 mt-1">
            Conservador ${Math.round(forecast.conservativeBalance).toLocaleString()} · Optimista ${Math.round(forecast.optimisticBalance).toLocaleString()}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Chart */}
        <div className="lg:col-span-2 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-zinc-100 mb-6">Recent Cash Flow</h3>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis dataKey="name" stroke="#a1a1aa" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#a1a1aa" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(value) => `$${value}`} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '12px' }}
                  itemStyle={{ color: '#10b981' }}
                />
                <Line type="monotone" dataKey="amount" stroke="#10b981" strokeWidth={3} dot={{ fill: '#10b981', strokeWidth: 2 }} activeDot={{ r: 8 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-zinc-100 mb-6">Recent Transactions</h3>
          <div className="space-y-4">
            {data.recentTransactions.map((tx: any) => (
              <div key={tx.id} className="flex items-center justify-between p-3 rounded-xl hover:bg-zinc-800/50 transition-colors">
                <div>
                  <p className="font-medium text-zinc-200">{tx.description}</p>
                  <p className="text-sm text-zinc-500">{tx.category}</p>
                </div>
                <div className={`font-semibold ${tx.type === 'INCOME' ? 'text-emerald-400' : 'text-zinc-100'}`}>
                  {tx.type === 'INCOME' ? '+' : '-'}${tx.amount.toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
