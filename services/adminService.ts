import { LicenseRecord, User } from '../types';

/**
 * 后端服务层 (D1 数据库集成 + 本地 Mock 回退)
 * 
 * 使用说明:
 * 1. 本地开发: 默认使用 LocalStorage (Mock Mode)。
 * 2. 生产部署 (Cloudflare Pages): 
 *    请在 Pages 后台 -> Settings -> Environment Variables 添加变量:
 *    Key: VITE_API_BASE_URL 
 *    Value: https://您的-worker-名称.您的-子域名.workers.dev
 */

// ================= 配置区 =================

// 尝试获取环境变量 (兼容 Vite 和 Create-React-App)
const getEnv = (key: string, legacyKey?: string) => {
    try {
        // @ts-ignore - Vite support
        if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[key]) {
             // @ts-ignore
            return import.meta.env[key];
        }
    } catch(e) {}
    
    try {
        // @ts-ignore - Process/CRA support
        if (typeof process !== 'undefined' && process.env) {
            // @ts-ignore
            return process.env[key] || (legacyKey ? process.env[legacyKey] : undefined);
        }
    } catch(e) {}

    return null;
};

// 优先使用环境变量，否则使用默认占位符
const ENV_API_URL = getEnv('VITE_API_BASE_URL', 'REACT_APP_API_BASE_URL');
const API_BASE_URL = ENV_API_URL || "https://your-worker.workers.dev"; 

// API Key (生产环境建议通过后端校验 Origin 或使用 CF Access，此处为简易演示)
// 优先读取环境变量 ADMIN_SECRET (兼容 Vite 前缀)，否则使用默认值
const API_KEY = getEnv('VITE_ADMIN_SECRET', 'ADMIN_SECRET') || "default-dev-secret"; 

const headers = {
    'Content-Type': 'application/json',
    'x-api-key': API_KEY
};

// ================= LOCAL MOCK HELPERS (Fallback) =================
const DB_KEY_LICENSES = 'lg_admin_db_licenses';
const DB_KEY_USERS = 'lg_admin_db_users';
const MOCK_SECRET_KEY = "simulated-secret-key-for-demo";

// Check if API is configured (not using default placeholder)
const shouldUseApi = () => {
    // 如果设置了环境变量，或者手动修改了 URL，则认为 API 已启用
    return API_BASE_URL && API_BASE_URL !== "https://your-worker.workers.dev";
};

// Mock Helper: Sign Token
const signTokenMock = async (payload: any): Promise<string> => {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = btoa(JSON.stringify(payload));
  const signatureInput = `${header}.${body}`;
  const msgBuffer = new TextEncoder().encode(`${signatureInput}.${MOCK_SECRET_KEY}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const signature = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  return `${header}.${body}.${signature}`;
};

// Mock Helper: Generate Code
const generateActivationCode = (): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = 'LG-';
  for (let i = 0; i < 4; i++) result += chars.charAt(Math.floor(Math.random() * chars.length));
  result += '-';
  for (let i = 0; i < 4; i++) result += chars.charAt(Math.floor(Math.random() * chars.length));
  return result;
};

// Mock Helper: Init User
const initDefaultUser = () => {
    const users = localStorage.getItem(DB_KEY_USERS);
    if (!users) {
        const defaultAdmin: User = {
            username: 'admin',
            passwordHash: 'admin',
            role: 'ADMIN',
            createdAt: Date.now()
        };
        localStorage.setItem(DB_KEY_USERS, JSON.stringify([defaultAdmin]));
    }
};

// Initialize mock data immediately
if (typeof window !== 'undefined') {
    initDefaultUser();
}

export const adminService = {
  // ================= SYSTEM =================
  initializeDB: async (): Promise<{success: boolean, message: string}> => {
      if (shouldUseApi()) {
          try {
              const res = await fetch(`${API_BASE_URL}/api/admin/init`, {
                  method: 'POST',
                  headers
              });
              const data = await res.json();
              if (res.ok) {
                  return { success: true, message: "数据库初始化成功 (D1)" };
              } else {
                  return { success: false, message: data.error || "初始化失败" };
              }
          } catch (e) {
              return { success: false, message: "无法连接到 Worker" };
          }
      }
      return { success: true, message: "本地演示模式无需初始化 (Mock)" };
  },

  // ================= LICENSE MANAGEMENT =================

  getAllLicenses: async (): Promise<LicenseRecord[]> => {
    if (shouldUseApi()) {
        try {
            const res = await fetch(`${API_BASE_URL}/api/admin/licenses`, { headers });
            if (!res.ok) throw new Error("Fetch failed");
            return await res.json();
        } catch (e) {
            console.warn("API Error, falling back to local mock:", e);
        }
    }

    // Mock Fallback
    const data = localStorage.getItem(DB_KEY_LICENSES);
    if (!data) return [];
    const records: LicenseRecord[] = JSON.parse(data);
    const now = Date.now();
    return records.map(r => {
        // Auto-expire check for UI
        if (r.status === 'ACTIVE' && r.expiresAt && now > r.expiresAt) return { ...r, status: 'EXPIRED' as const };
        if (r.status === 'PENDING' && r.expiresAt && now > r.expiresAt) return { ...r, status: 'EXPIRED' as const };
        return r;
    }).sort((a, b) => b.createdAt - a.createdAt);
  },

  createLicense: async (customerName: string, machineId: string, durationSeconds: number): Promise<LicenseRecord | null> => {
    if (shouldUseApi()) {
        try {
            const res = await fetch(`${API_BASE_URL}/api/admin/create`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ customerName, machineId, durationSeconds })
            });
            if (!res.ok) throw new Error("Create failed");
            return await res.json();
        } catch (e) { console.warn("API Error, falling back:", e); }
    }

    // Mock Fallback
    const now = Date.now();
    let token: string | null = null;
    let status: 'ACTIVE' | 'PENDING' = 'PENDING';
    let expiresAt: number | null = null;

    if (machineId) {
       expiresAt = now + (durationSeconds * 1000);
       token = await signTokenMock({ sub: customerName, iat: Math.floor(now/1000), exp: expiresAt, machineId });
       status = 'ACTIVE';
    } else {
        // For PENDING in mock, we might set a long expiry for the activation code validity itself, or leave null
        expiresAt = now + (365 * 24 * 3600 * 1000); // Code valid for 1 year
    }

    const newRecord: LicenseRecord = {
      id: crypto.randomUUID(),
      customerName,
      activationCode: generateActivationCode(),
      machineId: machineId || null,
      token,
      createdAt: now,
      expiresAt,
      durationSeconds,
      status
    };

    const currentDB = JSON.parse(localStorage.getItem(DB_KEY_LICENSES) || '[]');
    localStorage.setItem(DB_KEY_LICENSES, JSON.stringify([newRecord, ...currentDB]));
    return newRecord;
  },

  activateLicense: async (id: string, machineId: string): Promise<boolean> => {
     if (shouldUseApi()) {
        try {
            const res = await fetch(`${API_BASE_URL}/api/admin/activate`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ id, machineId })
            });
            const data = await res.json();
            return data.success;
        } catch (e) { console.warn("API Error, falling back:", e); }
    }

    // Mock Fallback
    const currentDB: LicenseRecord[] = JSON.parse(localStorage.getItem(DB_KEY_LICENSES) || '[]');
    const idx = currentDB.findIndex(r => r.id === id);
    if (idx === -1) return false;
    
    const now = Date.now();
    const expiresAt = now + (currentDB[idx].durationSeconds * 1000);
    const token = await signTokenMock({ sub: currentDB[idx].customerName, iat: Math.floor(now/1000), exp: expiresAt, machineId });
    
    currentDB[idx] = { ...currentDB[idx], status: 'ACTIVE', machineId, expiresAt, token };
    localStorage.setItem(DB_KEY_LICENSES, JSON.stringify(currentDB));
    return true;
  },

  extendLicense: async (id: string, addSeconds: number): Promise<boolean> => {
    if (shouldUseApi()) {
        try {
            const res = await fetch(`${API_BASE_URL}/api/admin/extend`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ id, addSeconds })
            });
            const data = await res.json();
            return data.success;
        } catch (e) { console.warn("API Error, falling back:", e); }
    }

    // Mock Fallback
    const currentDB: LicenseRecord[] = JSON.parse(localStorage.getItem(DB_KEY_LICENSES) || '[]');
    const idx = currentDB.findIndex(r => r.id === id);
    if (idx === -1) return false;

    const now = Date.now();
    const base = (currentDB[idx].expiresAt && currentDB[idx].expiresAt! > now) ? currentDB[idx].expiresAt! : now;
    const newExpiresAt = base + (addSeconds * 1000);
    
    const token = await signTokenMock({ 
        sub: currentDB[idx].customerName, 
        iat: Math.floor(now/1000), 
        exp: newExpiresAt, 
        machineId: currentDB[idx].machineId 
    });

    currentDB[idx] = { ...currentDB[idx], expiresAt: newExpiresAt, status: 'ACTIVE', token };
    localStorage.setItem(DB_KEY_LICENSES, JSON.stringify(currentDB));
    return true;
  },

  revokeLicense: async (id: string) => {
    if (shouldUseApi()) {
        try {
            await fetch(`${API_BASE_URL}/api/admin/revoke`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ id })
            });
            return;
        } catch (e) { console.warn("API Error, falling back:", e); }
    }

    // Mock Fallback
    const currentDB: LicenseRecord[] = JSON.parse(localStorage.getItem(DB_KEY_LICENSES) || '[]');
    const updated = currentDB.map(r => r.id === id ? { ...r, status: 'REVOKED' as const } : r);
    localStorage.setItem(DB_KEY_LICENSES, JSON.stringify(updated));
  },

  deleteLicense: async (id: string) => {
    if (shouldUseApi()) {
        try {
            await fetch(`${API_BASE_URL}/api/admin/delete`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ id })
            });
            return;
        } catch (e) { console.warn("API Error, falling back:", e); }
    }

    // Mock Fallback
    const currentDB: LicenseRecord[] = JSON.parse(localStorage.getItem(DB_KEY_LICENSES) || '[]');
    const updated = currentDB.filter(r => r.id !== id);
    localStorage.setItem(DB_KEY_LICENSES, JSON.stringify(updated));
  },

  // ================= USER MANAGEMENT =================

  getUsers: async (): Promise<User[]> => {
     if (shouldUseApi()) {
         try {
            const res = await fetch(`${API_BASE_URL}/api/admin/users`, { headers });
            if (!res.ok) throw new Error("Failed");
            return await res.json();
        } catch (e) { console.warn("API Error, falling back:", e); }
     }

     // Mock Fallback
     const data = localStorage.getItem(DB_KEY_USERS);
     return data ? JSON.parse(data) : [];
  },

  authenticate: async (username: string, password: string): Promise<boolean> => {
    const users = await adminService.getUsers();
    const user = users.find(u => u.username === username && u.passwordHash === password);
    return !!user;
  },

  addUser: async (username: string, password: string, role: 'ADMIN' | 'VIEWER' = 'ADMIN'): Promise<boolean> => {
     if (shouldUseApi()) {
        try {
            const res = await fetch(`${API_BASE_URL}/api/admin/users/add`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ username, password, role })
            });
            const data = await res.json();
            return data.success;
        } catch (e) { console.warn("API Error, falling back:", e); }
     }

     // Mock Fallback
     const users: User[] = await adminService.getUsers();
     if (users.find(u => u.username === username)) return false;
     users.push({ username, passwordHash: password, role, createdAt: Date.now() });
     localStorage.setItem(DB_KEY_USERS, JSON.stringify(users));
     return true;
  },

  deleteUser: async (username: string): Promise<boolean> => {
     if (shouldUseApi()) {
        try {
            const res = await fetch(`${API_BASE_URL}/api/admin/users/delete`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ username })
            });
            const data = await res.json();
            return data.success;
        } catch (e) { console.warn("API Error, falling back:", e); }
     }

     // Mock Fallback
     if (username === 'admin') return false;
     let users: User[] = await adminService.getUsers();
     users = users.filter(u => u.username !== username);
     localStorage.setItem(DB_KEY_USERS, JSON.stringify(users));
     return true;
  },

  changePassword: async (username: string, newPassword: string): Promise<boolean> => {
     if (shouldUseApi()) {
        try {
            const res = await fetch(`${API_BASE_URL}/api/admin/users/password`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ username, newPassword })
            });
            const data = await res.json();
            return data.success;
        } catch (e) { console.warn("API Error, falling back:", e); }
     }

     // Mock Fallback
     const users: User[] = await adminService.getUsers();
     const idx = users.findIndex(u => u.username === username);
     if (idx === -1) return false;
     users[idx].passwordHash = newPassword;
     localStorage.setItem(DB_KEY_USERS, JSON.stringify(users));
     return true;
  },

  // ================= DATA PERSISTENCE =================

  exportData: async (): Promise<string> => {
    const licenses = await adminService.getAllLicenses();
    const users = await adminService.getUsers();
    return JSON.stringify({ licenses, users });
  },

  importData: async (jsonStr: string): Promise<boolean> => {
    if (shouldUseApi()) {
        alert("API 模式下不支持直接前端导入，请联系管理员操作数据库。");
        return false;
    }

    try {
        const data = JSON.parse(jsonStr);
        if (data.licenses) localStorage.setItem(DB_KEY_LICENSES, JSON.stringify(data.licenses));
        if (data.users) localStorage.setItem(DB_KEY_USERS, JSON.stringify(data.users));
        return true;
    } catch (e) { return false; }
  },

  verifyClient: async (machineId: string): Promise<{ valid: boolean; message: string; expiresAt?: number }> => {
     if (shouldUseApi()) {
        try {
            const res = await fetch(`${API_BASE_URL}/api/verify`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ machineId })
            });
            return await res.json();
        } catch (e) { return { valid: false, message: "Network Error" }; }
    }

    // Mock Fallback (Simple check)
    const licenses = await adminService.getAllLicenses();
    const record = licenses.find(l => l.machineId === machineId);
    
    if (!record) return { valid: false, message: '未找到授权' };
    if (record.status === 'REVOKED') return { valid: false, message: '授权已吊销' };
    if (record.expiresAt && Date.now() > record.expiresAt) return { valid: false, message: '授权已过期' };

    // Update checkin (Mock)
    const all = JSON.parse(localStorage.getItem(DB_KEY_LICENSES) || '[]');
    const idx = all.findIndex((r: LicenseRecord) => r.id === record.id);
    if(idx !== -1) {
        all[idx].lastCheckIn = Date.now();
        localStorage.setItem(DB_KEY_LICENSES, JSON.stringify(all));
    }

    return { valid: true, message: 'Mock验证通过', expiresAt: record.expiresAt || 0 };
  }
};