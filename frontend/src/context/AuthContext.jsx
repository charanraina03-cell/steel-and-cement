import { createContext, useContext, useEffect, useState } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('dms_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [customer, setCustomer] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('dms_token');
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me')
      .then((res) => {
        setUser(res.data.data.user);
        setCustomer(res.data.data.customer);
        localStorage.setItem('dms_user', JSON.stringify(res.data.data.user));
      })
      .catch(() => {
        localStorage.removeItem('dms_token');
        localStorage.removeItem('dms_user');
        setUser(null);
        setCustomer(null);
      })
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const res = await api.post('/auth/login', { email, password });
    const { token, user: loggedUser, customer: loggedCust } = res.data.data;
    localStorage.setItem('dms_token', token);
    localStorage.setItem('dms_user', JSON.stringify(loggedUser));
    setUser(loggedUser);
    setCustomer(loggedCust || null);
    return loggedUser;
  }

  async function register(payload) {
    const res = await api.post('/auth/register', payload);
    const { token, user: newUser } = res.data.data;
    localStorage.setItem('dms_token', token);
    localStorage.setItem('dms_user', JSON.stringify(newUser));
    setUser(newUser);
    return newUser;
  }

  function logout() {
    localStorage.removeItem('dms_token');
    localStorage.removeItem('dms_user');
    setUser(null);
    setCustomer(null);
  }

  function hasPermission(perm) {
    if (!user) return false;
    if (user.role === 'super_admin' || user.role === 'admin') return true;
    const perms = user.permissions || [];
    if (Array.isArray(perm)) return perm.some((p) => perms.includes(p));
    return perms.includes(perm);
  }

  return (
    <AuthContext.Provider value={{ user, customer, loading, login, register, logout, hasPermission }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
