// Cloudflare Worker + D1 Backend (Auto-Init Version)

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
    const SCHEMA_SQL = `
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
      VALUES ('admin', 'admin', 'ADMIN', ${Date.now()});
    `;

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
};