import React, { useState, useEffect, useRef } from 'react';
import { adminService } from '../services/adminService';
import { LicenseRecord, User } from '../types';

const AdminDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'licenses' | 'users'>('licenses');
  
  // Licenses State
  const [licenses, setLicenses] = useState<LicenseRecord[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showActivateModal, setShowActivateModal] = useState<string | null>(null);
  const [showExtendModal, setShowExtendModal] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE' | 'PENDING' | 'EXPIRED' | 'REVOKED'>('ALL');

  // Users State
  const [users, setUsers] = useState<User[]>([]);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showChangePwdModal, setShowChangePwdModal] = useState<string | null>(null); // Username to change pwd for

  // License Form State
  const [formCustomer, setFormCustomer] = useState('');
  const [formMachineId, setFormMachineId] = useState('');
  const [formDuration, setFormDuration] = useState('31536000'); 
  const [activateMachineId, setActivateMachineId] = useState('');
  const [extendDuration, setExtendDuration] = useState('2592000');

  // User Form State
  const [newUser, setNewUser] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [newRole, setNewRole] = useState<'ADMIN' | 'VIEWER'>('ADMIN');
  const [changePwdVal, setChangePwdVal] = useState('');

  const currentUser = sessionStorage.getItem('lg_current_user') || 'admin';

  useEffect(() => {
    refreshData();
    const interval = setInterval(refreshData, 30000); 
    return () => clearInterval(interval);
  }, []);

  const refreshData = async () => {
    const lic = await adminService.getAllLicenses();
    setLicenses(lic);
    const usrs = await adminService.getUsers();
    setUsers(usrs);
  };

  // --- Filtering Logic ---
  const filteredLicenses = licenses.filter(record => {
    const matchesSearch = 
        record.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        record.activationCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (record.machineId && record.machineId.toLowerCase().includes(searchTerm.toLowerCase()));
    
    const matchesStatus = filterStatus === 'ALL' || record.status === filterStatus;

    return matchesSearch && matchesStatus;
  });

  // --- License Handlers ---

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCustomer) return;
    await adminService.createLicense(formCustomer, formMachineId, parseInt(formDuration));
    setShowCreateModal(false);
    setFormCustomer('');
    setFormMachineId('');
    refreshData();
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showActivateModal || !activateMachineId) return;
    await adminService.activateLicense(showActivateModal, activateMachineId);
    setShowActivateModal(null);
    setActivateMachineId('');
    refreshData();
  };

  const handleExtend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showExtendModal) return;
    await adminService.extendLicense(showExtendModal, parseInt(extendDuration));
    setShowExtendModal(null);
    refreshData();
  };

  const handleRevoke = async (id: string) => {
    if (confirm('确定要吊销此授权吗？该操作不可逆，且客户端下次验证将立即失效。')) {
      await adminService.revokeLicense(id);
      refreshData();
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('确定要删除此记录吗？')) {
      await adminService.deleteLicense(id);
      refreshData();
    }
  };

  // --- User Handlers ---

  const handleAddUser = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!newUser || !newPwd) return;
      const success = await adminService.addUser(newUser, newPwd, newRole);
      if (success) {
          setShowAddUserModal(false);
          setNewUser('');
          setNewPwd('');
          setNewRole('ADMIN');
          refreshData();
      } else {
          alert("用户已存在或添加失败。");
      }
  };

  const handleDeleteUser = async (username: string) => {
      if (confirm(`确定要删除用户 ${username} 吗？`)) {
          const success = await adminService.deleteUser(username);
          if (!success) {
              alert("无法删除该用户（可能是超级管理员）。");
          }
          refreshData();
      }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!showChangePwdModal || !changePwdVal) return;
      const success = await adminService.changePassword(showChangePwdModal, changePwdVal);
      if (success) {
          alert("密码修改成功");
          setShowChangePwdModal(null);
          setChangePwdVal('');
          refreshData();
      } else {
          alert("修改失败");
      }
  };

  const handleInitDB = async () => {
    if (confirm("确定要初始化数据库吗？\n如果数据库表已存在，该操作不会覆盖数据。\n如果表不存在，将自动创建。")) {
        const res = await adminService.initializeDB();
        alert(res.message);
        refreshData();
    }
  };


  // --- Helper Handlers ---

  const handleTestVerify = async (machineId: string | null) => {
    if(!machineId) return;
    const result = await adminService.verifyClient(machineId);
    alert(`模拟验证结果:\n有效: ${result.valid}\n消息: ${result.message}\n(最后活跃时间已更新)`);
    refreshData();
  };

  const copyToClipboard = (text: string | null) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    alert('已复制到剪贴板');
  };

  const handleExport = async () => {
    const json = await adminService.exportData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `license-guard-backup-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target?.result as string;
      if (await adminService.importData(content)) {
        refreshData();
        alert('数据恢复成功！');
      }
    };
    reader.readAsText(file);
    e.target.value = ''; 
  };

  const stats = {
    total: licenses.length,
    active: licenses.filter(l => l.status === 'ACTIVE').length,
    pending: licenses.filter(l => l.status === 'PENDING').length,
    expired: licenses.filter(l => l.status === 'EXPIRED').length,
    revoked: licenses.filter(l => l.status === 'REVOKED').length,
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-fadeIn">
      {/* Top Stats */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <StatCard 
            label="总记录" 
            value={stats.total} 
            icon={<svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>}
            colorClass="bg-white text-slate-700 border-slate-200" 
            iconBg="bg-slate-100 text-slate-600"
        />
        <StatCard 
            label="待激活" 
            value={stats.pending} 
            icon={<svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
            colorClass="bg-white text-blue-700 border-blue-100" 
            iconBg="bg-blue-100 text-blue-600"
        />
        <StatCard 
            label="活跃中" 
            value={stats.active} 
            icon={<svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
            colorClass="bg-white text-green-700 border-green-100" 
            iconBg="bg-green-100 text-green-600"
        />
        <StatCard 
            label="已过期" 
            value={stats.expired} 
            icon={<svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
            colorClass="bg-white text-orange-700 border-orange-100" 
            iconBg="bg-orange-100 text-orange-600"
        />
        <StatCard 
            label="已吊销" 
            value={stats.revoked} 
            icon={<svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" /></svg>}
            colorClass="bg-white text-red-700 border-red-100" 
            iconBg="bg-red-100 text-red-600"
        />
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center w-full xl:w-auto">
             <div>
                <h2 className="text-xl font-bold text-slate-800">
                    {activeTab === 'licenses' ? '授权数据库' : '用户管理'}
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                    {activeTab === 'licenses' ? '实时监控授权状态与客户端活跃情况' : '管理后台登录账户与权限'}
                </p>
             </div>
             
             {/* Tab Switcher */}
             <div className="bg-slate-100 p-1 rounded-lg flex text-sm font-medium shrink-0">
                 <button 
                    onClick={() => setActiveTab('licenses')}
                    className={`px-3 py-1 rounded-md transition-all ${activeTab === 'licenses' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                 >
                     授权列表
                 </button>
                 <button 
                    onClick={() => setActiveTab('users')}
                    className={`px-3 py-1 rounded-md transition-all ${activeTab === 'users' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                 >
                     用户管理
                 </button>
             </div>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-2 w-full xl:w-auto">
            {activeTab === 'licenses' ? (
                <>
                    {/* Search & Filter Bar */}
                    <div className="flex gap-2 flex-1 sm:flex-none">
                        <div className="relative flex-1 sm:w-48">
                            <span className="absolute left-3 top-2.5 text-slate-400">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                            </span>
                            <input 
                                type="text" 
                                placeholder="搜索客户/卡密..." 
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>
                        <select 
                            value={filterStatus}
                            onChange={(e) => setFilterStatus(e.target.value as any)}
                            className="px-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white text-slate-600"
                        >
                            <option value="ALL">全部状态</option>
                            <option value="ACTIVE">正常</option>
                            <option value="PENDING">待激活</option>
                            <option value="EXPIRED">已过期</option>
                            <option value="REVOKED">已吊销</option>
                        </select>
                    </div>

                    <div className="h-8 w-px bg-slate-200 mx-1 hidden sm:block"></div>

                    <input type="file" ref={fileInputRef} className="hidden" accept=".json" onChange={handleImportFile} />
                    <button onClick={handleExport} className="justify-center px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium text-sm flex items-center gap-2 transition-colors">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                        <span className="hidden sm:inline">备份</span>
                    </button>
                    <button onClick={handleImportClick} className="justify-center px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium text-sm flex items-center gap-2 transition-colors">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
                        <span className="hidden sm:inline">恢复</span>
                    </button>
                    <button onClick={() => setShowCreateModal(true)} className="justify-center bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2 text-sm shadow-sm shadow-blue-100">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                    <span>新授权</span>
                    </button>
                </>
            ) : (
                <button onClick={() => setShowAddUserModal(true)} className="flex-1 sm:flex-none justify-center bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2 text-sm shadow-sm shadow-blue-100">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" /></svg>
                    <span>添加用户</span>
                </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto min-h-[400px]">
          {activeTab === 'licenses' ? (
            <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-xs uppercase font-semibold text-slate-500 sticky top-0 z-10">
                <tr>
                    <th className="px-6 py-4">卡密 (Key)</th>
                    <th className="px-6 py-4">客户 / 状态</th>
                    <th className="px-6 py-4">绑定机器码</th>
                    <th className="px-6 py-4">最近活跃</th>
                    <th className="px-6 py-4">过期时间</th>
                    <th className="px-6 py-4 text-right">操作</th>
                </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                {filteredLicenses.length === 0 ? (
                    <tr>
                        <td colSpan={6} className="px-6 py-16 text-center text-slate-400">
                            <div className="flex flex-col items-center gap-2">
                                <svg className="w-10 h-10 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                {licenses.length === 0 ? "暂无数据，请点击“新授权”创建" : "没有找到匹配的记录"}
                            </div>
                        </td>
                    </tr>
                ) : filteredLicenses.map((record) => (
                    <tr key={record.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-700">{record.activationCode}</span>
                            <button onClick={() => copyToClipboard(record.activationCode)} className="text-slate-400 hover:text-blue-500" title="复制卡密">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                            </button>
                        </div>
                    </td>
                    <td className="px-6 py-4">
                        <div className="font-medium text-slate-900">{record.customerName}</div>
                        <div className="mt-1"><StatusBadge status={record.status} /></div>
                    </td>
                    <td className="px-6 py-4 font-mono text-xs">
                        {record.status === 'PENDING' ? (
                            <span className="text-slate-400 italic">等待激活...</span>
                        ) : (
                            <div className="group relative cursor-pointer" onClick={() => copyToClipboard(record.machineId)}>
                                <span className="text-slate-500 border-b border-dashed border-slate-300 hover:border-blue-500 hover:text-blue-600 transition-colors">
                                {record.machineId?.substring(0, 16)}...
                                </span>
                                <div className="hidden group-hover:block absolute z-10 bg-black text-white p-2 rounded text-xs -top-8 left-0 whitespace-nowrap">点击复制完整机器码</div>
                            </div>
                        )}
                    </td>
                    <td className="px-6 py-4">
                        {record.lastCheckIn ? (
                            <div className="flex items-center gap-2">
                                <span className="relative flex h-2 w-2">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                                </span>
                                <span className="text-slate-700 font-medium">
                                    {new Date(record.lastCheckIn).toLocaleString('zh-CN', { hour: '2-digit', minute: '2-digit', month: '2-digit', day: '2-digit' })}
                                </span>
                            </div>
                        ) : (<span className="text-slate-400 text-xs">从未验证</span>)}
                    </td>
                    <td className="px-6 py-4">
                        {record.status === 'PENDING' ? (
                            <span className="text-slate-400">待激活</span>
                        ) : (
                            <span className={`${record.status === 'EXPIRED' ? 'text-red-600 font-bold' : ''}`}>
                                {new Date(record.expiresAt || 0).toLocaleDateString()}
                            </span>
                        )}
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                        {record.status === 'PENDING' ? (
                        <button onClick={() => setShowActivateModal(record.id)} className="bg-blue-100 text-blue-700 hover:bg-blue-200 px-3 py-1 rounded text-xs font-bold transition-colors">激活</button>
                        ) : (
                        <button onClick={() => handleTestVerify(record.machineId)} className="bg-slate-100 text-slate-600 hover:bg-slate-200 px-3 py-1 rounded text-xs font-bold transition-colors" title="模拟验证">测试</button>
                        )}
                        {(record.status === 'ACTIVE' || record.status === 'EXPIRED') && (
                        <button onClick={() => setShowExtendModal(record.id)} className="bg-teal-100 text-teal-700 hover:bg-teal-200 px-3 py-1 rounded text-xs font-bold transition-colors">续期</button>
                        )}
                        {record.status === 'ACTIVE' && (
                        <button onClick={() => handleRevoke(record.id)} className="bg-orange-100 text-orange-700 hover:bg-orange-200 px-3 py-1 rounded text-xs font-bold transition-colors">吊销</button>
                        )}
                        <button onClick={() => handleDelete(record.id)} className="text-red-600 hover:text-red-800 font-medium text-xs">删除</button>
                    </td>
                    </tr>
                ))}
                </tbody>
            </table>
          ) : (
            <>
            <table className="w-full text-left text-sm text-slate-600">
                 <thead className="bg-slate-50 text-xs uppercase font-semibold text-slate-500">
                    <tr>
                        <th className="px-6 py-4">用户名</th>
                        <th className="px-6 py-4">角色</th>
                        <th className="px-6 py-4">创建时间</th>
                        <th className="px-6 py-4">最后登录</th>
                        <th className="px-6 py-4 text-right">操作</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                     {users.length === 0 ? (
                         <tr><td colSpan={5} className="px-6 py-12 text-center text-slate-400 italic">暂无用户 (或未连接 API)</td></tr>
                     ) : users.map((u) => (
                         <tr key={u.username} className="hover:bg-slate-50/50">
                             <td className="px-6 py-4 font-bold text-slate-800">{u.username}</td>
                             <td className="px-6 py-4"><span className={`px-2 py-1 rounded text-xs ${u.role === 'ADMIN' ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-700'}`}>{u.role}</span></td>
                             <td className="px-6 py-4">{new Date(u.createdAt).toLocaleDateString()}</td>
                             <td className="px-6 py-4">{u.lastLogin ? new Date(u.lastLogin).toLocaleString() : '-'}</td>
                             <td className="px-6 py-4 text-right space-x-2">
                                 <button 
                                    onClick={() => setShowChangePwdModal(u.username)}
                                    className="bg-blue-50 text-blue-600 hover:bg-blue-100 px-3 py-1 rounded text-xs font-bold transition-colors"
                                 >
                                     修改密码
                                 </button>
                                 {u.username !== 'admin' && u.username !== currentUser && (
                                     <button 
                                        onClick={() => handleDeleteUser(u.username)}
                                        className="bg-red-50 text-red-600 hover:bg-red-100 px-3 py-1 rounded text-xs font-bold transition-colors"
                                     >
                                         删除
                                     </button>
                                 )}
                             </td>
                         </tr>
                     ))}
                </tbody>
            </table>
            
            <div className="p-6 bg-slate-50 border-t border-slate-100 mt-4">
                <h3 className="font-bold text-slate-700 mb-2">系统管理</h3>
                <p className="text-sm text-slate-500 mb-4">如果这是您第一次部署后端 Cloudflare Worker，您需要初始化数据库表结构。</p>
                <button 
                    onClick={handleInitDB}
                    className="bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 hover:text-slate-900 px-4 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm"
                >
                    初始化数据库 (Initialize DB)
                </button>
            </div>
            </>
          )}
        </div>
      </div>

      {/* --- MODALS --- */}

      {/* Create License Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-fadeIn">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-lg font-bold text-slate-800">生成新授权 / 卡密</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">客户名称 / 备注</label>
                <input type="text" required value={formCustomer} onChange={e => setFormCustomer(e.target.value)} placeholder="例如: 张三" className="w-full px-4 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">机器码 (可选)</label>
                <input type="text" value={formMachineId} onChange={e => setFormMachineId(e.target.value)} placeholder="留空则生成待激活卡密" className="w-full px-4 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none font-mono text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">有效期</label>
                <select value={formDuration} onChange={e => setFormDuration(e.target.value)} className="w-full px-4 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none">
                  <option value="3600">1 小时 (测试)</option>
                  <option value="86400">1 天</option>
                  <option value="2592000">30 天</option>
                  <option value="31536000">1 年</option>
                  <option value="315360000">永久 (10年)</option>
                </select>
              </div>
              <div className="pt-4 flex gap-3">
                <button type="button" onClick={() => setShowCreateModal(false)} className="flex-1 px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium">取消</button>
                <button type="submit" className="flex-1 px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 font-medium shadow-sm shadow-blue-200">{formMachineId ? '直接生成' : '生成空卡密'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Activate License Modal */}
      {showActivateModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-fadeIn">
             <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-lg font-bold text-slate-800">激活卡密</h3>
              <button onClick={() => setShowActivateModal(null)} className="text-slate-400 hover:text-slate-600">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
             <form onSubmit={handleActivate} className="p-6 space-y-4">
                <div className="bg-blue-50 p-3 rounded-lg text-sm text-blue-800 mb-4">
                    请输入客户运行脚本后返回的 Machine ID 以完成绑定。
                </div>
                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">机器码 (Machine ID)</label>
                    <input type="text" required value={activateMachineId} onChange={e => setActivateMachineId(e.target.value)} placeholder="粘贴客户发来的机器码" className="w-full px-4 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none font-mono text-sm" />
                </div>
                <div className="pt-4 flex gap-3">
                    <button type="button" onClick={() => setShowActivateModal(null)} className="flex-1 px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium">取消</button>
                    <button type="submit" className="flex-1 px-4 py-2 rounded-lg bg-green-600 text-white hover:bg-green-700 font-medium shadow-sm shadow-green-200">确认激活</button>
                </div>
             </form>
          </div>
        </div>
      )}

      {/* Extend License Modal */}
      {showExtendModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-fadeIn">
             <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-lg font-bold text-slate-800">延长授权有效期</h3>
              <button onClick={() => setShowExtendModal(null)} className="text-slate-400 hover:text-slate-600">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
             <form onSubmit={handleExtend} className="p-6 space-y-4">
                <div className="bg-teal-50 p-3 rounded-lg text-sm text-teal-800 mb-4">
                    续期将立即更新数据库中的有效期。客户端下次验证时将自动获取新时间。
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">延长时长</label>
                  <select value={extendDuration} onChange={e => setExtendDuration(e.target.value)} className="w-full px-4 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-teal-500 outline-none">
                    <option value="604800">7 天</option>
                    <option value="2592000">30 天</option>
                    <option value="7776000">90 天</option>
                    <option value="31536000">1 年</option>
                  </select>
                </div>
                <div className="pt-4 flex gap-3">
                    <button type="button" onClick={() => setShowExtendModal(null)} className="flex-1 px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium">取消</button>
                    <button type="submit" className="flex-1 px-4 py-2 rounded-lg bg-teal-600 text-white hover:bg-teal-700 font-medium shadow-sm shadow-teal-200">确认续期</button>
                </div>
             </form>
          </div>
        </div>
      )}

      {/* Add User Modal */}
      {showAddUserModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-fadeIn">
             <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-lg font-bold text-slate-800">添加新管理员</h3>
              <button onClick={() => setShowAddUserModal(false)} className="text-slate-400 hover:text-slate-600">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
             <form onSubmit={handleAddUser} className="p-6 space-y-4">
                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">用户名</label>
                    <input type="text" required value={newUser} onChange={e => setNewUser(e.target.value)} className="w-full px-4 py-2 rounded-lg border border-slate-300 outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">初始密码</label>
                    <input type="password" required value={newPwd} onChange={e => setNewPwd(e.target.value)} className="w-full px-4 py-2 rounded-lg border border-slate-300 outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">角色权限</label>
                  <select value={newRole} onChange={e => setNewRole(e.target.value as 'ADMIN' | 'VIEWER')} className="w-full px-4 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none">
                    <option value="ADMIN">超级管理员 (Full Access)</option>
                    <option value="VIEWER">观察者 (Read Only - Demo)</option>
                  </select>
                </div>
                <div className="pt-4 flex gap-3">
                    <button type="button" onClick={() => setShowAddUserModal(false)} className="flex-1 px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium">取消</button>
                    <button type="submit" className="flex-1 px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 font-medium shadow-sm shadow-blue-200">添加</button>
                </div>
             </form>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {showChangePwdModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-fadeIn">
             <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-lg font-bold text-slate-800">修改密码 ({showChangePwdModal})</h3>
              <button onClick={() => setShowChangePwdModal(null)} className="text-slate-400 hover:text-slate-600">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
             <form onSubmit={handleChangePassword} className="p-6 space-y-4">
                <div className="bg-yellow-50 p-3 rounded-lg text-sm text-yellow-800 mb-4">
                    注意：修改密码后，该用户下次登录时需使用新密码。
                </div>
                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">新密码</label>
                    <input type="password" required value={changePwdVal} onChange={e => setChangePwdVal(e.target.value)} className="w-full px-4 py-2 rounded-lg border border-slate-300 outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div className="pt-4 flex gap-3">
                    <button type="button" onClick={() => setShowChangePwdModal(null)} className="flex-1 px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium">取消</button>
                    <button type="submit" className="flex-1 px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 font-medium shadow-sm shadow-blue-200">确认修改</button>
                </div>
             </form>
          </div>
        </div>
      )}

    </div>
  );
};

const StatCard = ({ label, value, colorClass, icon, iconBg }: { label: string, value: number, colorClass: string, icon?: React.ReactNode, iconBg?: string }) => (
  <div className={`p-5 rounded-xl border shadow-sm flex items-center gap-4 transition-transform hover:-translate-y-1 ${colorClass}`}>
    {icon && (
        <div className={`w-12 h-12 rounded-lg flex items-center justify-center shrink-0 ${iconBg || 'bg-slate-100'}`}>
            {icon}
        </div>
    )}
    <div>
        <div className="text-xs font-bold uppercase tracking-wide opacity-70 mb-0.5">{label}</div>
        <div className="text-2xl font-bold">{value}</div>
    </div>
  </div>
);

const StatusBadge = ({ status }: { status: string }) => {
  const styles: any = {
    ACTIVE: "bg-green-100 text-green-700 border-green-200",
    PENDING: "bg-blue-100 text-blue-700 border-blue-200",
    EXPIRED: "bg-orange-100 text-orange-700 border-orange-200",
    REVOKED: "bg-red-100 text-red-700 border-red-200",
  };
  const labels: any = {
    ACTIVE: "正常",
    PENDING: "待激活",
    EXPIRED: "已过期",
    REVOKED: "已吊销"
  };
  return (
    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${styles[status]}`}>
      {labels[status]}
    </span>
  );
};

export default AdminDashboard;