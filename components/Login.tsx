import React, { useState } from 'react';
import { adminService } from '../services/adminService';

interface LoginProps {
  onLogin: (remember: boolean) => void;
}

const Login: React.FC<LoginProps> = ({ onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 600));

    const isAuthenticated = await adminService.authenticate(username, password);

    if (isAuthenticated) {
        // Save current user for Dashboard usage
        sessionStorage.setItem('lg_current_user', username);
        onLogin(rememberMe);
    } else {
        setError('用户名或密码错误');
        setIsLoading(false);
    }
  };

  const inputBorderClass = error 
    ? "border-red-300 focus:border-red-500 focus:ring-red-100" 
    : "border-slate-200 focus:border-blue-500 focus:ring-blue-100";

  const iconColorClass = error ? "text-red-400" : "text-slate-400";

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden animate-fadeIn">
        {/* Logo Header */}
        <div className="p-8 text-center border-b border-slate-100 bg-slate-50/50">
          <div className="w-16 h-16 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-2xl flex items-center justify-center text-white mx-auto mb-4 shadow-lg shadow-blue-200 ring-4 ring-blue-50">
            <svg className="w-9 h-9" fill="none" viewBox="0 0 24 24" stroke="currentColor">
               <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
            LicenseGuard <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">AI Admin</span>
          </h1>
          <p className="text-slate-500 text-sm mt-2">企业级软件授权管理后台</p>
        </div>
        
        <form onSubmit={handleSubmit} className="p-8 space-y-5">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5 ml-1">管理员账号</label>
            <div className="relative">
                <span className={`absolute left-4 top-3.5 transition-colors ${iconColorClass}`}>
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                </span>
                <input 
                type="text" 
                value={username}
                onChange={(e) => { setUsername(e.target.value); setError(''); }}
                className={`w-full pl-11 pr-4 py-3 rounded-xl border focus:ring-2 outline-none transition-all bg-slate-50 focus:bg-white text-slate-800 placeholder-slate-400 ${inputBorderClass}`}
                placeholder="默认: admin"
                />
            </div>
          </div>
          
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5 ml-1">密码</label>
            <div className="relative">
                <span className={`absolute left-4 top-3.5 transition-colors ${iconColorClass}`}>
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
                </span>
                <input 
                type="password" 
                value={password}
                onChange={(e) => { setPassword(e.target.value); setError(''); }}
                className={`w-full pl-11 pr-4 py-3 rounded-xl border focus:ring-2 outline-none transition-all bg-slate-50 focus:bg-white text-slate-800 placeholder-slate-400 ${inputBorderClass}`}
                placeholder="默认: admin"
                />
            </div>
          </div>

          <div className="flex items-center">
            <input
              id="remember-me"
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 focus:ring-2 accent-blue-600 cursor-pointer"
            />
            <label htmlFor="remember-me" className="ml-2 text-sm text-slate-600 cursor-pointer select-none font-medium">
              记住我 <span className="text-slate-400 font-normal">(下次自动登录)</span>
            </label>
          </div>

          {error && (
            <div className="p-3 bg-red-50 text-red-600 text-sm font-medium rounded-lg flex items-center gap-2 animate-pulse border border-red-100">
              <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
              {error}
            </div>
          )}

          <button 
            type="submit"
            disabled={isLoading}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-blue-200 mt-4 flex justify-center items-center"
          >
            {isLoading ? (
                <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
            ) : (
                '登录系统'
            )}
          </button>
        </form>
        
        <div className="px-8 py-4 bg-slate-50 border-t border-slate-100 flex justify-between items-center text-xs text-slate-400">
          <span>&copy; 2024 LicenseGuard</span>
          <span>v1.2.0 (CF D1 Ready)</span>
        </div>
      </div>
    </div>
  );
};

export default Login;