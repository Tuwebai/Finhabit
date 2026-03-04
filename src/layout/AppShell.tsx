import { useState, useEffect } from 'react';
import { Outlet, useLocation, Link } from 'react-router-dom';
import Sidebar from '../components/nav/Sidebar';
import BottomNav from '../components/nav/BottomNav';
import { Settings as SettingsIcon, LogOut } from 'lucide-react';
import { useAuthStore } from '../store';

export default function AppShell() {
  const [collapsed, setCollapsed] = useState(() => {
    const saved = localStorage.getItem('finhabit.sidebar.collapsed');
    return saved === 'true';
  });
  const { logout } = useAuthStore();
  const location = useLocation();

  useEffect(() => {
    localStorage.setItem('finhabit.sidebar.collapsed', String(collapsed));
  }, [collapsed]);

  // Determine page title for mobile header
  const getPageTitle = () => {
    const path = location.pathname;
    if (path === '/') return 'Dashboard';
    if (path.startsWith('/transactions')) return 'Transactions';
    if (path.startsWith('/budgets')) return 'Budgets';
    if (path.startsWith('/goals')) return 'Goals';
    if (path.startsWith('/habits')) return 'Habits';
    if (path.startsWith('/settings')) return 'Settings';
    return 'FinHabit';
  };

  return (
    <div className="flex min-h-screen bg-zinc-950 text-zinc-50 overflow-hidden">
      {/* Desktop/Tablet Sidebar */}
      <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col relative w-full h-screen overflow-hidden">
        
        {/* Mobile Header */}
        <header className="md:hidden h-14 border-b border-zinc-800 bg-zinc-900/80 backdrop-blur-md sticky top-0 z-40 flex items-center justify-between px-4 shrink-0">
          <h1 className="text-lg font-semibold text-zinc-100">{getPageTitle()}</h1>
          <div className="flex items-center gap-3">
            <Link to="/settings" className="p-2 text-zinc-400 hover:text-zinc-100 rounded-full hover:bg-zinc-800 transition-colors">
              <SettingsIcon className="w-5 h-5" />
            </Link>
            <button onClick={logout} className="p-2 text-zinc-400 hover:text-red-400 rounded-full hover:bg-zinc-800 transition-colors">
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Scrollable Main Content */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden pb-20 md:pb-8 pt-4 md:pt-8 px-3 sm:px-4 md:px-6 w-full">
          <div className="max-w-[1200px] mx-auto w-full">
            <Outlet />
          </div>
        </main>

        {/* Mobile Bottom Nav */}
        <BottomNav />
      </div>
    </div>
  );
}
