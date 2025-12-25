/**
 * This service simulates the Backend Logic described in the prompt.
 * In a real Vercel deployment, this would be API Routes (Serverless Functions).
 * For this SPA demo, we simulate the logic using localStorage and mocked JWTs.
 */

const STORAGE_KEYS = {
  MACHINE_ID: 'lg_machine_id',
  LICENSE_TOKEN: 'lg_license_token'
};

const MOCK_SECRET = "simulated-secret-key-for-demo";

// Helper to simulate basic hashing for the "signature"
const simpleHash = async (message: string): Promise<string> => {
  const msgBuffer = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
};

// 1. Machine Code Generation
export const getMachineId = async (): Promise<string> => {
  let id = localStorage.getItem(STORAGE_KEYS.MACHINE_ID);
  
  if (!id) {
    // Simulate getting hardware info
    const randomPart = Math.random().toString(36).substring(2, 15);
    const timestamp = Date.now().toString(36);
    id = `hw-${timestamp}-${randomPart}`;
    
    // In the prompt's Node.js code, this is hashed. Let's do that.
    id = await simpleHash(id);
    localStorage.setItem(STORAGE_KEYS.MACHINE_ID, id);
    console.log("[LicenseService] 生成了新的机器码:", id);
  }
  
  return id;
};

// 2. License Installation (Generate JWT-like token)
export const setupLicense = async (expireSeconds: number): Promise<boolean> => {
  try {
    const machineId = await getMachineId();
    const now = Date.now();
    const expireTime = now + (expireSeconds * 1000); // convert to ms

    const payload = {
      activeTime: now,
      exp: expireTime,
      machineId: machineId, // keyid/jwtid equivalent
    };

    // Create a simulation of a JWT: Header.Payload.Signature
    const headerBase64 = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payloadBase64 = btoa(JSON.stringify(payload));
    const signatureInput = `${headerBase64}.${payloadBase64}`;
    const signature = await simpleHash(`${signatureInput}.${MOCK_SECRET}`);

    const token = `${headerBase64}.${payloadBase64}.${signature}`;
    
    localStorage.setItem(STORAGE_KEYS.LICENSE_TOKEN, token);
    console.log("[LicenseService] 授权已安装:", token);
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
};

// 3. License Verification
export const verifyLicense = async (): Promise<{ valid: boolean; message: string; expiry?: number }> => {
  const token = localStorage.getItem(STORAGE_KEYS.LICENSE_TOKEN);
  const currentMachineId = await getMachineId();

  if (!token) {
    return { valid: false, message: "未找到授权文件。" };
  }

  try {
    const [headerB64, payloadB64, signature] = token.split('.');
    
    // Re-verify signature
    const signatureInput = `${headerB64}.${payloadB64}`;
    const expectedSignature = await simpleHash(`${signatureInput}.${MOCK_SECRET}`);

    if (signature !== expectedSignature) {
      return { valid: false, message: "授权签名无效（被篡改）。" };
    }

    const payload = JSON.parse(atob(payloadB64));

    // Check Machine ID binding
    if (payload.machineId !== currentMachineId) {
       return { valid: false, message: "授权与当前机器不匹配。" };
    }

    // Check Expiry
    if (Date.now() > payload.exp) {
      return { valid: false, message: "授权已过期。" };
    }

    return { valid: true, message: "授权有效。", expiry: payload.exp };

  } catch (e) {
    return { valid: false, message: "授权数据损坏。" };
  }
};

// 4. Clear License
export const clearLicense = (): boolean => {
  try {
    localStorage.removeItem(STORAGE_KEYS.LICENSE_TOKEN);
    // Note: Usually we keep machine ID, but prompt logic suggests clearing both potentially.
    // We will keep machine ID as that's hardware bound usually, but allow full reset.
    // localStorage.removeItem(STORAGE_KEYS.MACHINE_ID); 
    console.log("[LicenseService] 授权已清除");
    return true;
  } catch (e) {
    return false;
  }
};