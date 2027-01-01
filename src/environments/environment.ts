/**
 * Central environment configuration for Collabgenics HR Portal Mobile App.
 *
 * Change `apiBaseUrl` below to point to your backend server:
 *  - Android Emulator -> 'http://10.0.2.2:5005'
 *  - iOS Simulator    -> 'http://localhost:5005'
 *  - Physical Device  -> 'http://<YOUR_PC_LAN_IP>:5005'
 *  - Production       -> 'https://hrportalbackend.runasp.net'
 */
export interface AppEnvironment {
  production: boolean;
  appName: string;
  version: string;
  apiBaseUrl: string;
  signalRHubPath: string;
  requestTimeoutMs: number;
  maxUploadBytes: number;
  iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }>;
}

export const environment: AppEnvironment = {
  production: false,
  appName: 'Collabgenics HR',
  version: '1.2.2',
  apiBaseUrl: 'https://hrportalbackend.runasp.net',
  signalRHubPath: '/hubs/chat',
  requestTimeoutMs: 25000,
  maxUploadBytes: 25 * 1024 * 1024, // 25 MB (matches backend ChatController)
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
};

export const getApiUrl = (path: string): string => {
  const base = environment.apiBaseUrl.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${cleanPath}`;
};

export const getChatHubUrl = (): string => {
  return getApiUrl(environment.signalRHubPath);
};
