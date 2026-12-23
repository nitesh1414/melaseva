import { createContext, useContext, useEffect, useMemo, useCallback } from 'react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from './AuthContext';
import api from '../services/api';

/**
 * The app's single realtime layer.
 *
 * One socket for every authenticated page: it joins the event room (team-wide
 * alerts) and the user's own room (messages addressed to them — e.g. "your
 * complaint was resolved"). Every notification toasts where the user is and
 * refreshes the relevant query caches, so lists, the bell badge and the
 * dashboard all update without a reload.
 *
 * Pages no longer open their own sockets — that used to double-toast and leak
 * connections when navigating between Dashboard and Control Room.
 */
const RealtimeContext = createContext(null);

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || '';

export function RealtimeProvider({ children }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isAuthenticated || !user) return undefined;

    const socket = io(SOCKET_URL || '/', { transports: ['websocket', 'polling'] });

    socket.on('connect', () => {
      const eventId = user.event?._id || user.event;
      if (eventId) socket.emit('join_event', eventId);
      if (user._id) socket.emit('join_user', user._id);
    });

    socket.on('notification', (data) => {
      if (data?.type === 'NEW_COMPLAINT') {
        toast.success(`New complaint ${data.complaintNumber || 'received'}`, {
          duration: 5000,
          icon: '🆕',
        });
      } else if (data?.toUser && data?.type === 'COMPLAINT_RESOLVED') {
        // A message addressed to this signed-in user (they raised it).
        toast.success(data.message || 'Your complaint has been resolved', {
          duration: 7000,
          icon: '✅',
        });
      } else if (data?.type === 'COMPLAINT_ASSIGNED') {
        toast(data.title || 'A complaint was assigned', { icon: '👤', duration: 4000 });
      }

      // Refresh everything that could have changed, wherever it is mounted.
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-trend'] });
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
      queryClient.invalidateQueries({ queryKey: ['complaint'] });
      queryClient.invalidateQueries({ queryKey: ['crStats'] });
      queryClient.invalidateQueries({ queryKey: ['complaintMap'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    });

    socket.on('complaintUpdated', () => {
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
      queryClient.invalidateQueries({ queryKey: ['complaint'] });
      queryClient.invalidateQueries({ queryKey: ['crStats'] });
      queryClient.invalidateQueries({ queryKey: ['complaintMap'] });
    });

    return () => socket.disconnect();
  }, [isAuthenticated, user, queryClient]);

  /**
   * Opt this browser into Web Push (device-level notification, works with the
   * tab in the background). Permission is only ever requested from this
   * explicit user gesture.
   */
  const enablePush = useCallback(async () => {
    if (typeof Notification === 'undefined') {
      return { ok: false, reason: 'unsupported' };
    }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return { ok: false, reason: 'denied' };
    }
    try {
      const reg = await navigator.serviceWorker?.ready;
      const keyRes = await api.get('/notifications/public-key');
      const publicKey = keyRes.data?.data?.publicKey;
      if (!reg || !publicKey) {
        return { ok: false, reason: 'not-configured' };
      }
      const padding = '='.repeat((4 - (publicKey.length % 4)) % 4);
      const base64 = (publicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
      const raw = atob(base64);
      const output = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: output,
      });
      await api.post('/notifications/subscribe', {
        subscription: sub.toJSON(),
        origin: window.location.origin,
      });
      return { ok: true };
    } catch (error) {
      console.error('push subscribe failed', error);
      return { ok: false, reason: 'error' };
    }
  }, []);

  const value = useMemo(() => ({ enablePush }), [enablePush]);

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtime() {
  return useContext(RealtimeContext) || { enablePush: async () => ({ ok: false, reason: 'unavailable' }) };
}
