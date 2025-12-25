
export enum AppView {
  DASHBOARD = 'DASHBOARD',
  CHAT = 'CHAT',
  SCANNER = 'SCANNER',
  INTEGRATION = 'INTEGRATION'
}

export interface LicenseConfig {
  expireSeconds: number;
  machineId?: string;
  customerName: string;
}

// Data structure for the Admin Database
export interface LicenseRecord {
  id: string; // Unique DB ID
  customerName: string;
  activationCode: string; // The "Card Key" (卡密) provided to customer first
  machineId: string | null; // Null if pending
  token: string | null; // Null if pending (The actual JWT)
  createdAt: number;
  expiresAt: number | null; // Null if pending (duration starts upon activation usually, but for simplicity we might set fixed expiry)
  durationSeconds: number; // Stored duration to calculate expiry upon activation
  status: 'ACTIVE' | 'PENDING' | 'EXPIRED' | 'REVOKED';
  lastCheckIn?: number; // Timestamp of the last successful online verification
}

export interface User {
  username: string;
  passwordHash: string; // In simulation, we store simple hash or plain text for demo
  role: 'ADMIN' | 'VIEWER';
  createdAt: number;
  lastLogin?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  isThinking?: boolean;
}

export interface LicenseState {
  isInstalled: boolean;
  isValid: boolean;
  machineId: string | null;
  expiryDate: number | null;
  token: string | null;
  message: string;
}
