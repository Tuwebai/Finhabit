import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LayoutDashboard, Receipt, Target, Activity, Settings as SettingsIcon, LogOut, ChevronLeft, ChevronRight, PieChart } from 'lucide-react';
import { useAuthStore } from '../../../store';

interface SidebarProps {
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
}

export default function Sidebar({ collapsed, setCollapsed }: SidebarProps) {
  const { logout } = useAuthStore();
  const location = useLocation();

  const navItems = [
    { path: '/', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/transactions', label: 'Transactions', icon: Receipt },
    { path: '/budgets', label: 'Budgets', icon: PieChart },
    { path: '/goals', label: 'Goals', icon: Target },
    { path: '/habits', label: 'Habits', icon: Activity },
    { path: '/settings', label: 'Settings', icon: SettingsIcon },
  ];

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 80 : 256 }}
      className="hidden md:flex flex-col border-r border-zinc-800 bg-zinc-900/50 h-screen sticky top-0 shrink-0 z-20"
    >
      <div className="p-6 flex items-center justify-between h-20">
        <div className="flex items-center gap-3 overflow-hidden">
          <Activity className="w-6 h-6 text-emerald-400 shrink-0" />
          {!collapsed && (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="text-xl font-bold tracking-tight text-emerald-400 whitespace-nowrap"
            >
              FinHabit
            </motion.span>
          )}
        </div>
      </div>
      
      <nav className="flex-1 px-3 space-y-2 overflow-y-auto overflow-x-hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`group flex items-center gap-3 px-3 py-3 rounded-xl transition-colors relative ${
                isActive 
                  ? 'bg-emerald-500/10 text-emerald-400' 
                  : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-100'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon className="w-5 h-5 shrink-0" />
              {!collapsed && (
                <span className="font-medium whitespace-nowrap">{item.label}</span>
              )}
              {collapsed && (
                <div className="absolute left-full ml-4 px-2 py-1 bg-zinc-800 text-zinc-100 text-xs rounded opacity-0 group-hover:opacity-100 pointer-events-none whitespace-nowrap z-50 transition-opacity">
                  {item.label}
                </div>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-zinc-800 space-y-2">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="flex items-center gap-3 px-3 py-3 w-full rounded-xl text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-100 transition-colors"
        >
          {collapsed ? <ChevronRight className="w-5 h-5 shrink-0" /> : <ChevronLeft className="w-5 h-5 shrink-0" />}
          {!collapsed && <span className="font-medium whitespace-nowrap">Collapse</span>}
        </button>
        <button
          onClick={logout}
          className="flex items-center gap-3 px-3 py-3 w-full rounded-xl text-zinc-400 hover:bg-red-500/10 hover:text-red-400 transition-colors group relative"
        >
          <LogOut className="w-5 h-5 shrink-0" />
          {!collapsed && <span className="font-medium whitespace-nowrap">Logout</span>}
          {collapsed && (
            <div className="absolute left-full ml-4 px-2 py-1 bg-zinc-800 text-zinc-100 text-xs rounded opacity-0 group-hover:opacity-100 pointer-events-none whitespace-nowrap z-50 transition-opacity">
              Logout
            </div>
          )}
        </button>
      </div>
    </motion.aside>
  );
}
