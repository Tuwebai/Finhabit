import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuthStore } from '../store';
import { Plus, Upload, Camera, FileText, Loader2, Pencil, Trash2, Search, Filter, X } from 'lucide-react';
import toast from 'react-hot-toast';

const getCategoryColor = (category: string) => {
  const colors = [
    'bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-yellow-500', 
    'bg-lime-500', 'bg-green-500', 'bg-emerald-500', 'bg-teal-500', 
    'bg-cyan-500', 'bg-sky-500', 'bg-blue-500', 'bg-indigo-500', 
    'bg-violet-500', 'bg-purple-500', 'bg-fuchsia-500', 'bg-pink-500', 'bg-rose-500'
  ];
  
  if (!category) return 'bg-zinc-500';
  
  let hash = 0;
  for (let i = 0; i < category.length; i++) {
    hash = category.charCodeAt(i) + ((hash << 5) - hash);
  }
  
  const index = Math.abs(hash) % colors.length;
  return colors[index];
};

export default function Transactions() {
  const { token } = useAuthStore();
  const [transactions, setTransactions] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [budgets, setBudgets] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedTx, setSelectedTx] = useState<any | null>(null);
  
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    search: '',
    type: 'ALL',
    category: 'ALL',
    startDate: '',
    endDate: '',
    minAmount: '',
    maxAmount: ''
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    account_id: '',
    amount: '',
    type: 'EXPENSE',
    category: '',
    description: '',
    date: new Date().toISOString().slice(0, 10),
  });

  const fetchData = () => {
    fetch('/api/transactions', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(setTransactions);
    fetch('/api/accounts', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(data => {
        setAccounts(data);
        if (data.length > 0) setFormData(prev => ({ ...prev, account_id: data[0].id }));
      });
    fetch('/api/budgets/progress', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(setBudgets);
    fetch('/api/categories', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(setCategories);
  };

  useEffect(() => {
    fetchData();
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingId ? `/api/transactions/${editingId}` : '/api/transactions';
    const method = editingId ? 'PUT' : 'POST';
    
    await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...formData, amount: parseFloat(formData.amount) }),
    });
    
    setIsAdding(false);
    setEditingId(null);
    setFormData({
      account_id: accounts.length > 0 ? (accounts[0] as any).id : '',
      amount: '',
      type: 'EXPENSE',
      category: '',
      description: '',
      date: new Date().toISOString().slice(0, 10),
    });
    fetchData();
  };

  const handleEdit = (tx: any) => {
    setFormData({
      account_id: tx.account_id,
      amount: tx.amount.toString(),
      type: tx.type,
      category: tx.category,
      description: tx.description,
      date: tx.date.slice(0, 10),
    });
    setEditingId(tx.id);
    setIsAdding(true);
    setSelectedTx(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    await fetch(`/api/transactions/${deletingId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    setDeletingId(null);
    setSelectedTx(null);
    fetchData();
  };

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx: any) => {
      if (filters.search && !tx.description.toLowerCase().includes(filters.search.toLowerCase())) return false;
      if (filters.type !== 'ALL' && tx.type !== filters.type) return false;
      if (filters.category !== 'ALL' && tx.category !== filters.category) return false;
      if (filters.startDate && tx.date < filters.startDate) return false;
      if (filters.endDate && tx.date > filters.endDate) return false;
      if (filters.minAmount && tx.amount < parseFloat(filters.minAmount)) return false;
      if (filters.maxAmount && tx.amount > parseFloat(filters.maxAmount)) return false;
      return true;
    });
  }, [transactions, filters]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsAnalyzing(true);
    setIsAdding(true); // Open the form to show the result

    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64String = (reader.result as string).split(',')[1];
      
      try {
        const res = await fetch('/api/analyze-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ imageBase64: base64String }),
        });
        
        const data = await res.json();
        if (res.ok) {
          setFormData(prev => ({
            ...prev,
            amount: data.amount?.toString() || prev.amount,
            date: data.date || prev.date,
            category: data.category || prev.category,
            description: data.description || prev.description,
            type: 'EXPENSE'
          }));
          toast.success('Recibo analizado correctamente.');
        } else {
          toast.error('Error al analizar recibo: ' + data.error);
        }
      } catch (err) {
        toast.error('Error al analizar recibo');
      } finally {
        setIsAnalyzing(false);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-8 relative">
      {selectedTx && !deletingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-w-md w-full shadow-2xl relative">
            <button 
              onClick={() => setSelectedTx(null)}
              className="absolute top-4 right-4 p-2 text-zinc-400 hover:text-zinc-100 bg-zinc-800/50 hover:bg-zinc-800 rounded-full transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-xl font-semibold text-zinc-100 mb-6 flex items-center gap-2">
              <FileText className="w-5 h-5 text-emerald-400" />
              Transaction Details
            </h3>
            
            <div className="space-y-4 mb-8">
              <div className="flex justify-between items-center border-b border-zinc-800 pb-3">
                <span className="text-zinc-400">Amount</span>
                <span className={`text-xl font-bold ${selectedTx.type === 'INCOME' ? 'text-emerald-400' : 'text-zinc-100'}`}>
                  {selectedTx.type === 'INCOME' ? '+' : '-'}${selectedTx.amount.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between items-center border-b border-zinc-800 pb-3">
                <span className="text-zinc-400">Description</span>
                <span className="text-zinc-100 font-medium">{selectedTx.description}</span>
              </div>
              <div className="flex justify-between items-center border-b border-zinc-800 pb-3">
                <span className="text-zinc-400">Date</span>
                <span className="text-zinc-100">{new Date(selectedTx.date).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between items-center border-b border-zinc-800 pb-3">
                <span className="text-zinc-400">Category</span>
                <span className="inline-flex items-center gap-2 px-3 py-1 bg-zinc-800 text-zinc-300 rounded-full text-xs font-medium">
                  <span className={`w-2 h-2 rounded-full ${getCategoryColor(selectedTx.category)}`}></span>
                  {selectedTx.category}
                </span>
              </div>
              <div className="flex justify-between items-center border-b border-zinc-800 pb-3">
                <span className="text-zinc-400">Type</span>
                <span className="text-zinc-100">{selectedTx.type === 'INCOME' ? 'Income' : 'Expense'}</span>
              </div>
            </div>

            <div className="flex gap-3">
              <button 
                onClick={() => setDeletingId(selectedTx.id)}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold transition-colors bg-red-500/10 hover:bg-red-500/20 text-red-500"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
              <button 
                onClick={() => handleEdit(selectedTx)}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold transition-colors bg-emerald-500 hover:bg-emerald-400 text-zinc-950"
              >
                <Pencil className="w-4 h-4" />
                Edit
              </button>
            </div>
          </div>
        </div>
      )}

      {deletingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-xl font-semibold text-zinc-100 mb-2">Delete Transaction?</h3>
            <p className="text-zinc-400 mb-6">
              Are you sure you want to delete this transaction? This action cannot be undone and your account balance will be updated.
            </p>
            <div className="flex justify-end gap-3">
              <button 
                onClick={() => setDeletingId(null)}
                className="px-4 py-2 rounded-xl text-zinc-400 hover:text-zinc-100 transition-colors font-medium"
              >
                Cancel
              </button>
              <button 
                onClick={handleDelete}
                className="px-4 py-2 rounded-xl font-semibold transition-colors bg-red-500 hover:bg-red-400 text-white"
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-50">Transactions</h1>
          <p className="text-zinc-400 mt-2">Manage your income and expenses.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button 
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-colors font-medium border ${showFilters ? 'bg-zinc-800 text-zinc-100 border-zinc-700' : 'bg-transparent text-zinc-400 border-zinc-800 hover:bg-zinc-800/50'}`}
          >
            <Filter className="w-4 h-4" />
            Filters
          </button>
          <input 
            type="file" 
            accept="image/*" 
            className="hidden" 
            ref={fileInputRef}
            onChange={handleFileUpload}
          />
          <button 
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 rounded-xl transition-colors font-medium border border-zinc-700"
          >
            {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
            Scan Receipt
          </button>
          <button 
            onClick={() => {
              setEditingId(null);
              setFormData({
                account_id: accounts.length > 0 ? (accounts[0] as any).id : '',
                amount: '',
                type: 'EXPENSE',
                category: '',
                description: '',
                date: new Date().toISOString().slice(0, 10),
              });
              setIsAdding(!isAdding);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 rounded-xl transition-colors font-semibold"
          >
            <Plus className="w-4 h-4" />
            Add Manual
          </button>
        </div>
      </header>

      {showFilters && (
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-4 shadow-sm animate-in fade-in slide-in-from-top-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="lg:col-span-2 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <input 
                type="text" 
                placeholder="Search description..."
                value={filters.search}
                onChange={e => setFilters({...filters, search: e.target.value})}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-9 pr-4 py-2 text-sm text-zinc-100 focus:ring-2 focus:ring-emerald-500/50"
              />
            </div>
            <div>
              <select 
                value={filters.type}
                onChange={e => setFilters({...filters, type: e.target.value})}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-100 focus:ring-2 focus:ring-emerald-500/50"
              >
                <option value="ALL">All Types</option>
                <option value="EXPENSE">Expense</option>
                <option value="INCOME">Income</option>
              </select>
            </div>
            <div>
              <select 
                value={filters.category}
                onChange={e => setFilters({...filters, category: e.target.value})}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-100 focus:ring-2 focus:ring-emerald-500/50"
              >
                <option value="ALL">All Categories</option>
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <input 
                type="date" 
                value={filters.startDate}
                onChange={e => setFilters({...filters, startDate: e.target.value})}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-100 focus:ring-2 focus:ring-emerald-500/50"
              />
            </div>
            <div>
              <input 
                type="date" 
                value={filters.endDate}
                onChange={e => setFilters({...filters, endDate: e.target.value})}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-100 focus:ring-2 focus:ring-emerald-500/50"
              />
            </div>
          </div>
        </div>
      )}

      {isAdding && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl animate-in fade-in slide-in-from-top-4">
          <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-400" />
            {isAnalyzing ? 'Analyzing Receipt...' : editingId ? 'Edit Transaction' : 'New Transaction'}
          </h2>
          
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-1">Type</label>
              <select 
                value={formData.type}
                onChange={e => setFormData({...formData, type: e.target.value})}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-zinc-100 focus:ring-2 focus:ring-emerald-500/50"
              >
                <option value="EXPENSE">Expense</option>
                <option value="INCOME">Income</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-1">Account</label>
              <select 
                value={formData.account_id}
                onChange={e => setFormData({...formData, account_id: e.target.value})}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-zinc-100 focus:ring-2 focus:ring-emerald-500/50"
              >
                {accounts.map((acc: any) => (
                  <option key={acc.id} value={acc.id}>{acc.name} (${acc.balance})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-1">Amount</label>
              <input 
                type="number" step="0.01" required
                value={formData.amount}
                onChange={e => setFormData({...formData, amount: e.target.value})}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-zinc-100 focus:ring-2 focus:ring-emerald-500/50"
                placeholder="0.00"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-1">Date</label>
              <input 
                type="date" required
                value={formData.date}
                onChange={e => setFormData({...formData, date: e.target.value})}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-zinc-100 focus:ring-2 focus:ring-emerald-500/50"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-1">Category</label>
              <div className="relative">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 flex items-center justify-center">
                  <div className={`w-3 h-3 rounded-full ${getCategoryColor(formData.category)}`}></div>
                </div>
                <input 
                  type="text" required
                  list="category-options"
                  value={formData.category}
                  onChange={e => setFormData({...formData, category: e.target.value})}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-10 pr-4 py-3 text-zinc-100 focus:ring-2 focus:ring-emerald-500/50"
                  placeholder="e.g. Food, Transport"
                />
                <datalist id="category-options">
                  {categories.map(c => <option key={c} value={c} />)}
                </datalist>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-1">Description</label>
              <input 
                type="text" required
                value={formData.description}
                onChange={e => setFormData({...formData, description: e.target.value})}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-zinc-100 focus:ring-2 focus:ring-emerald-500/50"
                placeholder="e.g. Grocery Store"
              />
            </div>
            <div className="md:col-span-2 flex justify-end gap-3 mt-4">
              <button 
                type="button" 
                onClick={() => {
                  setIsAdding(false);
                  setEditingId(null);
                }}
                className="px-6 py-3 rounded-xl text-zinc-400 hover:text-zinc-100 transition-colors font-medium"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                disabled={isAnalyzing}
                className="px-6 py-3 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 rounded-xl transition-colors font-semibold disabled:opacity-50"
              >
                {editingId ? 'Update Transaction' : 'Save Transaction'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-sm">
        {/* Desktop Table */}
        <table className="w-full text-left border-collapse hidden md:table">
          <thead>
            <tr className="border-b border-zinc-800 text-zinc-400 text-sm">
              <th className="p-4 font-medium">Date</th>
              <th className="p-4 font-medium">Description</th>
              <th className="p-4 font-medium">Category</th>
              <th className="p-4 font-medium text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/50">
            {filteredTransactions.map((tx: any) => {
              const budget = budgets.find(b => b.category === tx.category);
              let progress = 0;
              let isOverBudget = false;
              
              if (budget && tx.type === 'EXPENSE') {
                progress = Math.min(100, Math.round((budget.spent / budget.amount) * 100));
                isOverBudget = budget.spent > budget.amount;
              }

              return (
                <tr 
                  key={tx.id} 
                  onClick={() => setSelectedTx(tx)}
                  className="hover:bg-zinc-800/30 transition-colors cursor-pointer group"
                >
                  <td className="p-4 text-zinc-300">{new Date(tx.date).toLocaleDateString()}</td>
                  <td className="p-4 font-medium text-zinc-100">{tx.description}</td>
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-2 px-3 py-1 bg-zinc-800 text-zinc-300 rounded-full text-xs font-medium">
                        <span className={`w-2 h-2 rounded-full ${getCategoryColor(tx.category)}`}></span>
                        {tx.category}
                      </span>
                      {budget && tx.type === 'EXPENSE' && (
                        <div className="flex items-center gap-2 w-24 group relative">
                          <div className="h-1.5 flex-1 bg-zinc-800 rounded-full overflow-hidden">
                            <div 
                              className={`h-full rounded-full ${isOverBudget ? 'bg-red-500' : 'bg-emerald-500'}`}
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                          <span className={`text-[10px] font-medium ${isOverBudget ? 'text-red-400' : 'text-zinc-500'}`}>
                            {progress}%
                          </span>
                          
                          {/* Tooltip */}
                          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-zinc-800 text-zinc-200 text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-10">
                            ${budget.spent.toLocaleString()} / ${budget.amount.toLocaleString()}
                          </div>
                        </div>
                      )}
                    </div>
                  </td>
                  <td className={`p-4 text-right font-semibold ${tx.type === 'INCOME' ? 'text-emerald-400' : 'text-zinc-100'}`}>
                    {tx.type === 'INCOME' ? '+' : '-'}${tx.amount.toLocaleString()}
                  </td>
                </tr>
              );
            })}
            {filteredTransactions.length === 0 && (
              <tr>
                <td colSpan={4} className="p-8 text-center text-zinc-500">
                  No transactions found. Adjust your filters or add a new one!
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Mobile Cards */}
        <div className="md:hidden flex flex-col divide-y divide-zinc-800/50">
          {filteredTransactions.map((tx: any) => {
            const budget = budgets.find(b => b.category === tx.category);
            let progress = 0;
            let isOverBudget = false;
            
            if (budget && tx.type === 'EXPENSE') {
              progress = Math.min(100, Math.round((budget.spent / budget.amount) * 100));
              isOverBudget = budget.spent > budget.amount;
            }

            return (
              <div 
                key={tx.id} 
                onClick={() => setSelectedTx(tx)}
                className="p-4 hover:bg-zinc-800/30 transition-colors cursor-pointer flex flex-col gap-2"
              >
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="font-medium text-zinc-100">{tx.description}</h4>
                    <p className="text-xs text-zinc-400 mt-0.5">{new Date(tx.date).toLocaleDateString()}</p>
                  </div>
                  <span className={`font-semibold ${tx.type === 'INCOME' ? 'text-emerald-400' : 'text-zinc-100'}`}>
                    {tx.type === 'INCOME' ? '+' : '-'}${tx.amount.toLocaleString()}
                  </span>
                </div>
                
                <div className="flex items-center justify-between mt-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-zinc-800 text-zinc-300 rounded-full text-[10px] font-medium">
                    <span className={`w-1.5 h-1.5 rounded-full ${getCategoryColor(tx.category)}`}></span>
                    {tx.category}
                  </span>
                  
                  {budget && tx.type === 'EXPENSE' && (
                    <div className="flex items-center gap-2 w-24">
                      <div className="h-1.5 flex-1 bg-zinc-800 rounded-full overflow-hidden">
                        <div 
                          className={`h-full rounded-full ${isOverBudget ? 'bg-red-500' : 'bg-emerald-500'}`}
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                      <span className={`text-[10px] font-medium ${isOverBudget ? 'text-red-400' : 'text-zinc-500'}`}>
                        {progress}%
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {filteredTransactions.length === 0 && (
            <div className="p-8 text-center text-zinc-500 text-sm">
              No transactions found. Adjust your filters or add a new one!
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
