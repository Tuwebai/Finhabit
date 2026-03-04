import { Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Receipt, Target, Activity, PieChart } from 'lucide-react';
import { motion } from 'framer-motion';

export default function BottomNav() {
  const location = useLocation();

  const navItems = [
    { path: '/', label: 'Home', icon: LayoutDashboard },
    { path: '/transactions', label: 'Transact', icon: Receipt },
    { path: '/budgets', label: 'Budgets', icon: PieChart },
    { path: '/goals', label: 'Goals', icon: Target },
    { path: '/habits', label: 'Habits', icon: Activity },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-zinc-900 border-t border-zinc-800 z-50 flex items-center justify-around px-2 pb-safe">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = location.pathname === item.path;
        
        return (
          <Link
            key={item.path}
            to={item.path}
            className={`flex flex-col items-center justify-center w-full h-full space-y-1 relative ${
              isActive ? 'text-emerald-400' : 'text-zinc-500 hover:text-zinc-300'
            }`}
            aria-current={isActive ? 'page' : undefined}
          >
            {isActive && (
              <motion.div
                layoutId="bottomNavIndicator"
                className="absolute top-0 w-8 h-1 bg-emerald-500 rounded-b-full"
                transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              />
            )}
            <Icon className={`w-5 h-5 ${isActive ? 'scale-110' : ''} transition-transform`} />
            <span className="text-[10px] font-medium tracking-wide">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
