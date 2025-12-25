import React, { useState } from 'react';

const IntegrationGuide: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'client' | 'admin'>('client');
  const [repoUrl, setRepoUrl] = useState('');

  const clientPythonSnippet = `import hashlib
import platform
import subprocess
import requests
import sys

# ================= 配置 =================
# 部署后请替换为您 Worker 的真实地址
API_BASE_URL = "https://your-worker.workers.dev/api" 
# ========================================

def get_machine_id():
    """获取机器唯一指纹"""
    try:
        if platform.system() == "Windows":
            cmd = "wmic csproduct get uuid"
            uuid = subprocess.check_output(cmd, shell=True).decode().split('\\n')[1].strip()
            return hashlib.sha256(uuid.encode()).hexdigest()
        else:
            # Linux/Mac 示例
            cmd = "cat /etc/machine-id" 
            return "linux-dummy-id" 
    except:
        return "UNKNOWN-ID"

def check_license_online():
    """客户端验证授权"""
    mid = get_machine_id()
    print(f"[*] 正在验证... (Machine ID: {mid[:8]}...)")
    
    try:
        # 调用公开验证接口
        resp = requests.post(f"{API_BASE_URL}/verify", json={"machineId": mid}, timeout=5)
        data = resp.json()
        
        if data.get('valid'):
             print(f"[+] 验证成功! 有效期至: {data.get('expiresAtStr')}")
             return True
        else:
             print(f"[-] 验证失败: {data.get('message')}")
             return False

    except Exception as e:
        print(f"[-] 网络错误: {e}")
        return False

if __name__ == "__main__":
    if not check_license_online():
        sys.exit(1)
    print(">>> 启动应用程序核心逻辑...")`;

  const workerSnippet = `// Cloudflare Worker + D1 Backend (Auto-Init Version)

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    
    // CORS Headers: 允许所有来源 (Pages 前端) 访问
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, x-api-key",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    // --- 数据库结构定义 (用于自动初始化) ---
    const SCHEMA_SQL = \`
      CREATE TABLE IF NOT EXISTS licenses (
          id TEXT PRIMARY KEY,
          customerName TEXT,
          activationCode TEXT UNIQUE,
          machineId TEXT,
          token TEXT,
          createdAt INTEGER,
          expiresAt INTEGER,
          durationSeconds INTEGER,
          status TEXT, -- 'ACTIVE', 'PENDING', 'EXPIRED', 'REVOKED'
          lastCheckIn INTEGER
      );
      CREATE TABLE IF NOT EXISTS users (
          username TEXT PRIMARY KEY,
          passwordHash TEXT,
          role TEXT,
          createdAt INTEGER,
          lastLogin INTEGER
      );
      -- 默认管理员: admin / admin
      INSERT OR IGNORE INTO users (username, passwordHash, role, createdAt) 
      VALUES ('admin', 'admin', 'ADMIN', \${Date.now()});
    \`;

    // --- 鉴权辅助函数 ---
    const isAdmin = (req) => {
        // 在 CF 后台 Settings -> Variables 添加 ADMIN_SECRET
        const secret = env.ADMIN_SECRET || "default-dev-secret"; 
        return req.headers.get("x-api-key") === secret;
    };

    // ================= PUBLIC API =================

    // 1. 验证授权
    if (path === "/api/verify" && request.method === "POST") {
      try {
          const { machineId } = await request.json();
          const record = await env.DB.prepare("SELECT * FROM licenses WHERE machineId = ?").bind(machineId).first();

          if (!record) return new Response(JSON.stringify({ valid: false, message: "未授权的机器码" }), { headers: corsHeaders });
          if (record.status === 'REVOKED') return new Response(JSON.stringify({ valid: false, message: "授权已吊销" }), { headers: corsHeaders });
          
          const now = Date.now();
          if (record.expiresAt && now > record.expiresAt) {
             if (record.status !== 'EXPIRED') await env.DB.prepare("UPDATE licenses SET status = 'EXPIRED' WHERE id = ?").bind(record.id).run();
             return new Response(JSON.stringify({ valid: false, message: "授权已过期" }), { headers: corsHeaders });
          }

          await env.DB.prepare("UPDATE licenses SET lastCheckIn = ? WHERE id = ?").bind(now, record.id).run();
          return new Response(JSON.stringify({ valid: true, expiresAt: record.expiresAt, expiresAtStr: new Date(record.expiresAt).toLocaleString() }), { headers: corsHeaders });
      } catch(e) { return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: corsHeaders }); }
    }

    // ================= ADMIN API (Requires x-api-key) =================

    if (path.startsWith("/api/admin/")) {
        if (!isAdmin(request)) return new Response("Unauthorized", { status: 401, headers: corsHeaders });
    }

    // 0. 数据库初始化 (Auto Init)
    if (path === "/api/admin/init" && request.method === "POST") {
        try {
            await env.DB.exec(SCHEMA_SQL);
            return new Response(JSON.stringify({ success: true, message: "Database tables initialized successfully." }), { headers: corsHeaders });
        } catch(e) {
            return new Response(JSON.stringify({ success: false, error: e.message }), { status: 500, headers: corsHeaders });
        }
    }

    // License: List All
    if (path === "/api/admin/licenses" && request.method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM licenses ORDER BY createdAt DESC").all();
        return new Response(JSON.stringify(results), { headers: corsHeaders });
    }

    // License: Create
    if (path === "/api/admin/create" && request.method === "POST") {
        const { customerName, durationSeconds, machineId } = await request.json();
        const id = crypto.randomUUID();
        const activationCode = "LG-" + crypto.randomUUID().substring(0,8).toUpperCase();
        const now = Date.now();
        let status = machineId ? 'ACTIVE' : 'PENDING';
        let expiresAt = machineId ? (now + durationSeconds * 1000) : null;

        await env.DB.prepare(
            "INSERT INTO licenses (id, customerName, activationCode, machineId, createdAt, durationSeconds, status, expiresAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        ).bind(id, customerName, activationCode, machineId || null, now, durationSeconds, status, expiresAt).run();

        return new Response(JSON.stringify({ id, activationCode, status, customerName, createdAt: now }), { headers: corsHeaders });
    }

    // License: Extend
    if (path === "/api/admin/extend" && request.method === "POST") {
        const { id, addSeconds } = await request.json(); 
        const record = await env.DB.prepare("SELECT * FROM licenses WHERE id = ?").bind(id).first();
        if (!record) return new Response("Not Found", { status: 404, headers: corsHeaders });

        const now = Date.now();
        const currentExp = record.expiresAt || now;
        const newExpiry = (currentExp > now ? currentExp : now) + (addSeconds * 1000);

        await env.DB.prepare("UPDATE licenses SET expiresAt = ?, status = 'ACTIVE' WHERE id = ?").bind(newExpiry, id).run();
        return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
    }

    // License: Revoke
    if (path === "/api/admin/revoke" && request.method === "POST") {
        const { id } = await request.json();
        await env.DB.prepare("UPDATE licenses SET status = 'REVOKED' WHERE id = ?").bind(id).run();
        return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
    }

    // License: Delete
    if (path === "/api/admin/delete" && request.method === "POST") {
        const { id } = await request.json();
        await env.DB.prepare("DELETE FROM licenses WHERE id = ?").bind(id).run();
        return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
    }
    
    // License: Activate (Manually via ID)
    if (path === "/api/admin/activate" && request.method === "POST") {
        const { id, machineId } = await request.json();
        const record = await env.DB.prepare("SELECT * FROM licenses WHERE id = ?").bind(id).first();
        const now = Date.now();
        const expiresAt = now + (record.durationSeconds * 1000);
        await env.DB.prepare("UPDATE licenses SET status = 'ACTIVE', machineId = ?, expiresAt = ? WHERE id = ?").bind(machineId, expiresAt, id).run();
        return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
    }

    // Users: List
    if (path === "/api/admin/users" && request.method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM users").all();
        return new Response(JSON.stringify(results), { headers: corsHeaders });
    }

    // Users: Add
    if (path === "/api/admin/users/add" && request.method === "POST") {
        const { username, password, role } = await request.json();
        try {
            await env.DB.prepare("INSERT INTO users (username, passwordHash, role, createdAt) VALUES (?, ?, ?, ?)").bind(username, password, role, Date.now()).run();
            return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
        } catch(e) { return new Response(JSON.stringify({ success: false, error: "User exists" }), { headers: corsHeaders }); }
    }

    // Users: Delete
    if (path === "/api/admin/users/delete" && request.method === "POST") {
        const { username } = await request.json();
        if (username === 'admin') return new Response("Cannot delete admin", {status: 400});
        await env.DB.prepare("DELETE FROM users WHERE username = ?").bind(username).run();
        return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
    }
    
    // Users: Change Password
    if (path === "/api/admin/users/password" && request.method === "POST") {
        const { username, newPassword } = await request.json();
        await env.DB.prepare("UPDATE users SET passwordHash = ? WHERE username = ?").bind(newPassword, username).run();
        return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
    }

    return new Response("API Ready", { headers: corsHeaders });
  }
};`;

  return (
    <div className="max-w-5xl mx-auto animate-fadeIn pb-10">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
           <div>
               <h2 className="text-xl font-bold text-slate-800">分离部署架构指南</h2>
               <p className="text-slate-500 text-sm mt-1">
                 前端部署于 <span className="font-bold text-orange-600">Cloudflare Pages</span>，API 部署于 <span className="font-bold text-blue-600">Cloudflare Workers + D1</span>。
               </p>
           </div>
           <div className="flex bg-slate-100 p-1 rounded-lg self-start">
               <button 
                onClick={() => setActiveTab('client')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${activeTab === 'client' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
               >
                   客户端 (Python)
               </button>
               <button 
                onClick={() => setActiveTab('admin')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${activeTab === 'admin' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
               >
                   部署步骤 (Deploy)
               </button>
           </div>
        </div>

        <div className="p-8">
          
          {/* CLIENT TAB */}
          {activeTab === 'client' && (
              <div className="space-y-8 animate-fadeIn">
                 <section>
                    <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                      <span className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-sm font-bold">A</span>
                      Python 客户端集成
                    </h3>
                    <p className="text-slate-600 mb-4 text-sm bg-blue-50 p-4 rounded-lg border border-blue-100">
                        这是您的客户软件中需要集成的代码。请在下方配置中填入您部署好的 Cloudflare Worker 地址。
                    </p>
                    <div className="relative group">
                       <button onClick={() => navigator.clipboard.writeText(clientPythonSnippet)} className="absolute right-4 top-4 bg-white/10 hover:bg-white/20 text-white px-3 py-1 rounded border border-white/20 text-xs">复制</button>
                       <pre className="bg-slate-900 text-green-300 p-6 rounded-xl overflow-x-auto text-sm font-mono leading-relaxed shadow-inner">
                         <code>{clientPythonSnippet}</code>
                       </pre>
                    </div>
                  </section>
              </div>
          )}

          {/* ADMIN TAB (DEPLOYMENT GUIDE) */}
          {activeTab === 'admin' && (
              <div className="space-y-10 animate-fadeIn">
                 
                 {/* ONE-CLICK DEPLOY SECTION */}
                 <section className="bg-slate-900 rounded-xl p-6 text-white relative overflow-hidden shadow-lg shadow-blue-900/20">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-blue-600 rounded-full mix-blend-multiply filter blur-3xl opacity-20 -translate-y-1/2 translate-x-1/2"></div>
                    <div className="relative z-10">
                        <h3 className="text-lg font-bold mb-3 flex items-center gap-2 text-white">
                            <span className="text-[#F38020]">
                                <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm0 2c5.523 0 10 4.477 10 10s-4.477 10-10 10S2 17.523 2 12 6.477 2 12 2zm-1 4v6h2V6h-2zm0 8v2h2v-2h-2z" /></svg>
                            </span>
                            Cloudflare 一键部署 (Workers)
                        </h3>
                        <p className="text-slate-300 text-sm mb-4">
                            如果您已将本项目的 Worker 代码托管至 GitHub，请输入仓库地址，自动生成官方部署链接。
                            <br/><span className="text-xs opacity-60">* 仓库根目录需包含 wrangler.toml 和 Worker 代码文件。</span>
                        </p>

                        <div className="flex flex-col sm:flex-row gap-3">
                            <input 
                                type="text" 
                                placeholder="输入 GitHub 仓库 URL (例: https://github.com/user/my-worker-repo)" 
                                value={repoUrl}
                                onChange={(e) => setRepoUrl(e.target.value)}
                                className="flex-1 px-4 py-2.5 rounded-lg bg-white/10 border border-white/20 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#F38020] focus:border-transparent text-sm transition-all"
                            />
                            <a 
                                href={repoUrl ? `https://deploy.workers.cloudflare.com/?url=${repoUrl}` : '#'}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => { if(!repoUrl) { e.preventDefault(); alert("请先输入 GitHub 仓库地址"); }}}
                                className={`flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg font-bold text-sm transition-all whitespace-nowrap ${
                                    repoUrl 
                                    ? 'bg-[#F38020] hover:bg-[#faad4d] text-white shadow-lg shadow-orange-900/30 transform hover:-translate-y-0.5' 
                                    : 'bg-slate-700 text-slate-500 cursor-not-allowed'
                                }`}
                            >
                                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor"><path d="M19.459 17l-5.495-9.525L8.469 17h10.99zM12 2L.5 22h23L12 2zm1 19h-2v-2h2v2zm0-4h-2v-4h2v4z"/></svg>
                                Deploy to Cloudflare
                            </a>
                        </div>
                    </div>
                 </section>

                 <div className="relative py-4">
                    <div className="absolute inset-0 flex items-center" aria-hidden="true">
                        <div className="w-full border-t border-slate-200"></div>
                    </div>
                    <div className="relative flex justify-center">
                        <span className="bg-white px-2 text-sm text-slate-400">或手动部署</span>
                    </div>
                 </div>

                 {/* Step 1: Backend */}
                 <section>
                    <h3 className="text-lg font-bold text-blue-700 mb-3 flex items-center gap-2">
                         <span className="w-6 h-6 rounded bg-blue-100 text-blue-700 flex items-center justify-center text-xs">1</span>
                         部署后端 API (Cloudflare Workers)
                    </h3>
                    <div className="space-y-3 text-sm text-slate-600 mb-4">
                        <p>1. 在 Cloudflare Dashboard 创建一个新的 <strong>Worker</strong>。</p>
                        <p>2. 创建一个新的 <strong>D1 Database</strong>，并绑定到该 Worker，变量名为 <code>DB</code>。</p>
                        <p>3. 在 Worker 设置 -> Variables 中添加环境变量 <code>ADMIN_SECRET</code> (作为 API Key)。</p>
                        <p>4. 将下方代码复制并发布到 Worker 编辑器中。</p>
                        <p>5. 发布后，记下 Worker 的域名 (例如: <code>my-api.my-subdomain.workers.dev</code>)。</p>
                    </div>
                    <div className="relative group">
                       <button onClick={() => navigator.clipboard.writeText(workerSnippet)} className="absolute right-4 top-4 bg-white/10 hover:bg-white/20 text-white px-3 py-1 rounded border border-white/20 text-xs">复制 Worker 代码</button>
                       <pre className="bg-slate-900 text-blue-300 p-6 rounded-xl overflow-x-auto text-sm font-mono leading-relaxed shadow-inner h-64">
                         <code>{workerSnippet}</code>
                       </pre>
                    </div>
                 </section>

                 {/* Step 2: Frontend */}
                 <section>
                    <h3 className="text-lg font-bold text-orange-600 mb-3 flex items-center gap-2">
                         <span className="w-6 h-6 rounded bg-orange-100 text-orange-700 flex items-center justify-center text-xs">2</span>
                         部署前端界面 (Cloudflare Pages)
                    </h3>
                    <div className="bg-orange-50 border border-orange-100 rounded-lg p-5 text-sm text-slate-700 space-y-3">
                        <p className="font-bold text-orange-800">如何连接前端与后端？</p>
                        <p>在将本前端项目上传到 Cloudflare Pages 时，必须配置环境变量，否则前端将无法连接到数据库。</p>
                        <ul className="list-disc list-inside space-y-2 ml-2">
                            <li>进入 Pages 项目设置 -> <strong>Settings</strong> -> <strong>Environment Variables</strong>。</li>
                            <li>添加变量 (Production 和 Preview 都建议添加):</li>
                            <li className="font-mono bg-white inline-block px-2 py-1 rounded border border-orange-200">
                                VITE_API_BASE_URL = https://您的-worker-域名.workers.dev
                            </li>
                            <li>重新部署 (Retry deployment) 以生效。</li>
                        </ul>
                    </div>
                 </section>

                 {/* Step 3: Init */}
                 <section>
                    <h3 className="text-lg font-bold text-slate-700 mb-3 flex items-center gap-2">
                         <span className="w-6 h-6 rounded bg-slate-200 text-slate-700 flex items-center justify-center text-xs">3</span>
                         系统初始化
                    </h3>
                    <p className="text-sm text-slate-600 mb-2">
                        完成上述部署后，访问您的 Pages 域名并登录 (默认: admin / admin)。
                        进入 <strong>用户管理</strong> 页面，点击底部的 <strong>初始化数据库</strong> 按钮，即可自动创建数据表。
                    </p>
                 </section>
              </div>
          )}

        </div>
      </div>
    </div>
  );
};

export default IntegrationGuide;