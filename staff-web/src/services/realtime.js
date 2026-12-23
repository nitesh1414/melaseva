import { useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';

/**
 * One socket for the whole app: joins the event room (team-wide alerts) and
 * the user's own room (messages addressed to them, e.g. "your complaint was
 * resolved"). New complaints toast instantly and refresh the work queue —
 * no polling needed while the tab is open.
 */
export function useRealtime() {
  const { user, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const socketRef = useRef(null);

  useEffect(() => {
    if (!isAuthenticated || !user) return undefined;

    const socket = io('/', { transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      // login stores event as an object — always unwrap to its id
      const eventId = user.event?._id || user.event;
      if (eventId) socket.emit('join_event', eventId);
      socket.emit('join_user', user._id);
    });

    socket.on('notification', (data) => {
      if (data?.type === 'NEW_COMPLAINT') {
        toast.success(`New complaint ${data.complaintNumber || ''}`, {
          duration: 5000,
          icon: '🆕',
        });
      } else if (data?.toUser && data?.type === 'COMPLAINT_RESOLVED') {
        // A message for me personally — the complainant may be signed in here.
        toast.success(data.message || 'Your complaint has been resolved', {
          duration: 7000,
          icon: '✅',
        });
      }
      // Refresh queues + bell counts wherever they are on screen.
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['assets'] });
    });

    socket.on('complaintUpdated', () => {
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [isAuthenticated, user, queryClient]);

  return socketRef;
}

/** Imperative access to the live socket (e.g. joining a detail page room). */
export function useSocket() {
  const ref = useRef(null);
  const register = useCallback((s) => { ref.current = s; }, []);
  return [ref, register];
}
