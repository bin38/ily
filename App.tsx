import React, { useState, useEffect } from 'react';
import AdminDashboard from './components/AdminDashboard';
import AIChat from './components/AIChat';
import LicenseScanner from './components/LicenseScanner';
import IntegrationGuide from './components/IntegrationGuide';
import Login from './components/Login';
import { AppView } from './types';

const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<AppView>(AppView.DASHBOARD);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [init, setInit] = useState(true);

  // Check for existing session on mount (Local Storage OR Session Storage)
  useEffect(() => {
    const localSession = localStorage.getItem('lg_auth_session');
    const sessionSession = sessionStorage.getItem('lg_auth_session');
    
    if (localSession === 'true' || sessionSession === 'true') {
      setIsAuthenticated(true);
    }
    setInit(false);
  }, []);

  const handleLogin = (remember: boolean) => {
    setIsAuthenticated(true);
    if (remember) {
      localStorage.setItem('lg_auth_session', 'true');
    } else {
      sessionStorage.setItem('lg_auth_session', 'true');
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    localStorage.removeItem('lg_auth_session');
    sessionStorage.removeItem('lg_auth_session');
    setCurrentView(AppView.DASHBOARD); // Reset view
  };

  const NavButton = ({ view, icon, label }: { view: AppView; icon: React.ReactNode; label: string }) => (
    <button
      onClick={() => setCurrentView(view)}
      className={`flex items-center gap-3 px-4 py-3 rounded-xl w-full text-left transition-all ${
        currentView === view 
          ? 'bg-blue-600 text-white shadow-md shadow-blue-200' 
          : 'text-slate-600 hover:bg-slate-100'
      }`}
    >
      {icon}
      <span className="font-medium">{label}</span>
    </button>
  );

  if (init) return null; // Prevent flash of login screen

  if (!isAuthenticated) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-white border-r border-slate-200 p-6 flex flex-col shrink-0 h-screen sticky top-0">
        <div className="flex items-center gap-3 mb-10 px-2">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white shadow-sm shadow-blue-200">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
          <h1 className="text-xl font-bold text-slate-800 tracking-tight">LicenseGuard</h1>
        </div>

        <nav className="space-y-2 flex-1">
          <NavButton 
            view={AppView.DASHBOARD} 
            label="后台管理" 
            icon={
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
              </svg>
            } 
          />
          <NavButton 
            view={AppView.INTEGRATION} 
            label="Python 集成" 
            icon={
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
              </svg>
            } 
          />
          <NavButton 
            view={AppView.CHAT} 
            label="AI 助手" 
            icon={
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
              </svg>
            } 
          />
          <NavButton 
            view={AppView.SCANNER} 
            label="文档扫描" 
            icon={
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            } 
          />
        </nav>

        <div className="pt-6 border-t border-slate-200">
           <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 mb-4">
             <div className="flex items-center gap-2 mb-2">
               <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-slate-500 font-bold text-xs">A</div>
               <div>
                  <div className="text-sm font-bold text-slate-700">Administrator</div>
                  <div className="text-xs text-slate-400">系统管理员</div>
               </div>
             </div>
           </div>
           
           <button 
             onClick={handleLogout}
             className="w-full flex items-center justify-center gap-2 text-slate-500 hover:text-red-600 hover:bg-red-50 py-2 rounded-lg transition-colors text-sm font-medium"
           >
             <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
             </svg>
             退出登录
           </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-8 overflow-y-auto">
        <header className="mb-8 flex justify-between items-center">
           <div>
             <h1 className="text-2xl font-bold text-slate-800">
               {currentView === AppView.DASHBOARD && '后台管理中心'}
               {currentView === AppView.INTEGRATION && '集成指南 (Python)'}
               {currentView === AppView.CHAT && 'AI 助手'}
               {currentView === AppView.SCANNER && '智能文档扫描'}
             </h1>
             <p className="text-slate-500">集中管理您的所有客户授权。</p>
           </div>
        </header>

        {currentView === AppView.DASHBOARD && <AdminDashboard />}
        {currentView === AppView.INTEGRATION && <IntegrationGuide />}
        {currentView === AppView.CHAT && <AIChat />}
        {currentView === AppView.SCANNER && <LicenseScanner />}
      </main>
    </div>
  );
};

export default App;