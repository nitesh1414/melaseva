import { createContext, useContext, useState, useCallback, useMemo } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

const readUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null');
  } catch {
    return null;
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readUser);
  const [booting, setBooting] = useState(false);

  const login = useCallback(async (credentials) => {
    const res = await api.post('/auth/login', credentials);
    const { user: u, accessToken, refreshToken } = res.data.data;
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
    localStorage.setItem('user', JSON.stringify(u));
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(() => {
    try {
      api.post('/auth/logout').catch(() => {});
    } catch { /* best-effort */ }
    ['accessToken', 'refreshToken', 'user'].forEach((k) => localStorage.removeItem(k));
    setUser(null);
    window.location.href = '/login';
  }, []);

  const value = useMemo(
    () => ({ user, isAuthenticated: !!user, login, logout, booting, setBooting }),
    [user, login, logout, booting]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
