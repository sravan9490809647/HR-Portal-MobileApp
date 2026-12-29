import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthResponse } from '../types/models';
import { authApi, setApiToken, setUnauthorizedHandler } from '../services/api';
import { chatSocket } from '../services/chatSocket';
import { registerPushTokenIfAvailable } from '../services/notificationService';

interface AuthContextValue {
  user: AuthResponse | null;
  token: string | null;
  isRestoring: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<AuthResponse>;
  loginWithOtp: (email: string, otpCode: string) => Promise<AuthResponse>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  token: null,
  isRestoring: true,
  isAuthenticated: false,
  login: async () => {
    throw new Error('AuthProvider missing');
  },
  loginWithOtp: async () => {
    throw new Error('AuthProvider missing');
  },
  logout: async () => {},
});

const USER_KEY = 'hr_portal_user';
const TOKEN_KEY = 'hr_portal_token';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthResponse | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);

  const clearSession = useCallback(async () => {
    setApiToken(null);
    setToken(null);
    setUser(null);
    await chatSocket.disconnect();
    await AsyncStorage.multiRemove([USER_KEY, TOKEN_KEY]).catch(() => {});
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
    });

    (async () => {
      try {
        const [[, savedUser], [, savedToken]] = await AsyncStorage.multiGet([
          USER_KEY,
          TOKEN_KEY,
        ]);
        if (savedUser && savedToken) {
          const parsed = JSON.parse(savedUser) as AuthResponse;
          setApiToken(savedToken);
          setToken(savedToken);
          setUser(parsed);
          registerPushTokenIfAvailable().catch(() => {});
        }
      } catch {
        await clearSession();
      } finally {
        setIsRestoring(false);
      }
    })();
  }, [clearSession]);

  const persistSession = async (res: AuthResponse) => {
    setApiToken(res.token);
    setToken(res.token);
    setUser(res);
    await AsyncStorage.multiSet([
      [USER_KEY, JSON.stringify(res)],
      [TOKEN_KEY, res.token],
    ]);
    registerPushTokenIfAvailable().catch(() => {});
  };

  const deviceInfo = `CollabgenicsHR Mobile (${Platform.OS})`;

  const login = async (email: string, password: string) => {
    const res = await authApi.login({ email: email.trim(), password, deviceInfo });
    await persistSession(res);
    return res;
  };

  const loginWithOtp = async (email: string, otpCode: string) => {
    const res = await authApi.verifyOtp({
      email: email.trim(),
      otpCode: otpCode.trim(),
      deviceInfo,
    });
    await persistSession(res);
    return res;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isRestoring,
        isAuthenticated: !!user && !!token,
        login,
        loginWithOtp,
        logout: clearSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
