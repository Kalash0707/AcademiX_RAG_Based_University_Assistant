import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User, LoginCredentials, RegisterData, AuthContextType } from '../types/auth';
import { authService } from '../services/authService';
import { useAppStore, normalizeAppLanguage } from '../store/useAppStore';

const TOKEN_KEY = 'scholarai_auth_token';
const GUEST_LANG_KEY = 'scholarai_guest_language';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const initializeAuth = async () => {
      const storedToken = localStorage.getItem(TOKEN_KEY);
      if (storedToken) {
        try {
          const profile = await authService.getMe();
          setUser(profile);
          setToken(storedToken);
          if (profile.language) {
            useAppStore.getState().setLanguage(normalizeAppLanguage(profile.language));
          }
        } catch (error) {
          console.warn('Failed to validate stored auth token, logging out:', error);
          localStorage.removeItem(TOKEN_KEY);
          setUser(null);
          setToken(null);
        }
      } else {
        setUser(null);
        setToken(null);
        const guestLang = localStorage.getItem(GUEST_LANG_KEY);
        if (guestLang) {
          useAppStore.getState().setLanguage(normalizeAppLanguage(guestLang));
        }
      }
      setIsLoading(false);
    };

    initializeAuth();
  }, []);

  const login = async (credentials: LoginCredentials) => {
    const response = await authService.login(credentials);
    localStorage.setItem(TOKEN_KEY, response.access_token);
    setToken(response.access_token);
    setUser(response.user);
    useAppStore.getState().setLanguage(normalizeAppLanguage(response.user.language));
  };

  const register = async (data: RegisterData) => {
    const response = await authService.register(data);
    localStorage.setItem(TOKEN_KEY, response.access_token);
    setToken(response.access_token);
    setUser(response.user);
    useAppStore.getState().setLanguage(normalizeAppLanguage(response.user.language));
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    const guestLang = localStorage.getItem(GUEST_LANG_KEY);
    useAppStore.getState().setLanguage(normalizeAppLanguage(guestLang));
  };

  const value: AuthContextType = {
    user,
    token,
    isAuthenticated: !!token && !!user,
    isLoading,
    login,
    register,
    logout
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
