import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  apiRequest,
  getApiBaseUrl,
  getInMemoryToken,
  setInMemoryToken,
  USE_REMOTE_BACKEND,
} from '../lib/api.ts';
import { localEvents } from '../lib/local-backend.ts';
import { firebaseSignOut } from '../lib/firebase.ts';
import type { AuthUser } from '../types.ts';

interface RealtimeClient {
  on: (event: string, listener: (...args: any[]) => void) => unknown;
  off: (event: string, listener: (...args: any[]) => void) => unknown;
  emit: (event: string, ...args: any[]) => unknown;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  socket: RealtimeClient | null;
  unreadNotifications: number;
  unreadMessages: number;
  setSession: (token: string | null, user: AuthUser | null) => void;
  refreshMe: () => Promise<void>;
  logout: () => Promise<void>;
  setUnreadNotifications: React.Dispatch<React.SetStateAction<number>>;
  setUnreadMessages: React.Dispatch<React.SetStateAction<number>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [socket, setSocket] = useState<RealtimeClient | null>(null);
  const socketRef = useRef<Socket | null>(null);

  const refreshMe = useCallback(async () => {
    try {
      const data = await apiRequest<{
        user: AuthUser | null;
        unreadNotifications?: number;
        unreadMessages?: number;
      }>('/api/auth/me');
      setUser(data.user);
      setUnreadNotifications(data.unreadNotifications ?? 0);
      setUnreadMessages(data.unreadMessages ?? 0);
    } catch {
      setUser(null);
      setUnreadNotifications(0);
      setUnreadMessages(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    if (!user) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setSocket(null);
      }
      return;
    }

    if (!USE_REMOTE_BACKEND) {
      const onNotif = () => refreshMe();
      const onMsg = (msg: { senderUserId?: number }) => {
        if (msg && msg.senderUserId !== user.id) {
          setUnreadMessages((prev) => prev + 1);
        }
      };
      localEvents.on('notification:new', onNotif);
      localEvents.on('message:new', onMsg as (payload: unknown) => void);
      setSocket(localEvents as RealtimeClient);
      return () => {
        localEvents.off('notification:new', onNotif);
        localEvents.off('message:new', onMsg as (payload: unknown) => void);
      };
    }

    const token = getInMemoryToken();
    const socketOrigin = getApiBaseUrl() || window.location.origin;
    const s = io(socketOrigin, {
      withCredentials: true,
      auth: token ? { token } : undefined,
      transports: ['websocket', 'polling'],
    });

    s.on('notification:new', () => {
      setUnreadNotifications((prev) => prev + 1);
    });

    s.on('message:new', (msg: { senderUserId?: number }) => {
      if (msg && msg.senderUserId !== user.id) {
        setUnreadMessages((prev) => prev + 1);
      }
    });

    socketRef.current = s;
    setSocket(s);

    return () => {
      s.disconnect();
      socketRef.current = null;
    };
  }, [user?.id, refreshMe]);

  const setSession = useCallback((token: string | null, nextUser: AuthUser | null) => {
    setInMemoryToken(token);
    setUser(nextUser);
    if (!nextUser) {
      setUnreadMessages(0);
      setUnreadNotifications(0);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network error and still clear local state
    }
    try {
      await firebaseSignOut();
    } catch {
      // User may not have signed in via Firebase
    }
    setInMemoryToken(null);
    setUser(null);
    setUnreadMessages(0);
    setUnreadNotifications(0);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        socket,
        unreadNotifications,
        unreadMessages,
        setSession,
        refreshMe,
        logout,
        setUnreadNotifications,
        setUnreadMessages,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
