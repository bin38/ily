import React, { useState, useEffect } from 'react';
import { getMachineId, setupLicense, verifyLicense, clearLicense } from '../services/licenseService';
import { LicenseState } from '../types';

const LicenseDashboard: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [expiryInput, setExpiryInput] = useState<string>("3600"); // Default 1 hour
  const [state, setState] = useState<LicenseState>({
    isInstalled: false,
    isValid: false,
    machineId: null,
    expiryDate: null,
    token: null,
    message: "就绪",
  });

  const refreshStatus = async () => {
    setLoading(true);
    const id = await getMachineId();
    const verifyResult = await verifyLicense();
    
    setState(prev => ({
      ...prev,
      machineId: id,
      isValid: verifyResult.valid,
      message: verifyResult.message,
      expiryDate: verifyResult.expiry || null,
      isInstalled: verifyResult.message !== "未找到授权文件。"
    }));
    setLoading(false);
  };

  useEffect(() => {
    refreshStatus();
  }, []);

  const handleSetup = async () => {
    setLoading(true);
    const success = await setupLicense(parseInt(expiryInput, 10));
    await refreshStatus();
    if (success) {
      setState(prev => ({ ...prev, message: "授权安装成功。" }));
    }
    setLoading(false);
  };

  const handleVerify = async () => {
    setLoading(true);
    await refreshStatus();
    setLoading(false);
  };

  const handleClear = () => {
    if (confirm("您确定要清除授权信息吗？")) {
      clearLicense();
      refreshStatus();
    }
  };

  const formatDate = (ts: number | null) => {
    if (!ts) return "无";
    return new Date(ts).toLocaleString('zh-CN');
  };

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-8 animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <div className="flex items-center justify-between mb-8">
          <h2 className="text-2xl font-bold text-slate-800">授权状态</h2>
          <div className={`px-4 py-2 rounded-full text-sm font-semibold flex items-center gap-2 ${state.isValid ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
            <span className={`w-2 h-2 rounded-full ${state.isValid ? 'bg-green-500' : 'bg-red-500'}`}></span>
            {state.isValid ? '已激活' : '未激活'}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">机器码 (Machine ID)</label>
            <div className="mt-1 font-mono text-slate-700 break-all">{state.machineId || "生成中..."}</div>
          </div>
           <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">过期时间</label>
            <div className="mt-1 font-mono text-slate-700">{formatDate(state.expiryDate)}</div>
          </div>
        </div>

        <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 mb-8">
          <p className="text-sm text-blue-800">
            <span className="font-bold">系统日志：</span> {state.message}
          </p>
        </div>

        <div className="border-t border-slate-100 pt-8">
          <h3 className="text-lg font-semibold text-slate-800 mb-4">操作面板</h3>
          <div className="flex flex-wrap gap-4 items-end">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-sm font-medium text-slate-700 mb-1">有效期（秒）</label>
              <input 
                type="number" 
                value={expiryInput}
                onChange={(e) => setExpiryInput(e.target.value)}
                className="w-full px-4 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
              />
            </div>
            
            <button 
              onClick={handleSetup}
              disabled={loading}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
            >
              安装授权
            </button>
            
            <button 
              onClick={handleVerify}
              disabled={loading}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-6 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
            >
              验证授权
            </button>
            
            <button 
              onClick={handleClear}
              disabled={loading}
              className="bg-red-50 hover:bg-red-100 text-red-600 px-6 py-2 rounded-lg font-medium transition-colors disabled:opacity-50 ml-auto"
            >
              清除授权
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LicenseDashboard;