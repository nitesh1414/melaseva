import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { mastersAPI } from '../services/api';
import { useAuthStore } from '../contexts/AuthContext';
import { FiBell, FiX, FiCheck, FiClock, FiAlertCircle, FiCheckCircle, FiZap } from 'react-icons/fi';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useRealtime } from '../contexts/RealtimeContext';

export default function NotificationPanel({ isOpen, onClose }) {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const panelRef = useRef(null);
  const { enablePush } = useRealtime();
  const [pushOn, setPushOn] = useState(
    typeof Notification !== 'undefined' && Notification.permission === 'granted'
  );
  const [pushBusy, setPushBusy] = useState(false);

  const handleEnablePush = async () => {
    if (pushOn || pushBusy) return;
    setPushBusy(true);
    const res = await enablePush();
    if (res.ok) {
      setPushOn(true);
      toast.success('Device notifications enabled — you’ll be alerted even with this tab closed');
    } else if (res.reason === 'denied') {
      toast.error('Notifications are blocked — allow them in your browser settings');
    } else if (res.reason === 'not-configured') {
      toast('Push is not configured on the server yet (VAPID keys missing).', { icon: 'ℹ️' });
    } else {
      toast.error('Could not enable notifications in this browser');
    }
    setPushBusy(false);
  };

  // Fetch notifications — shared ['notifications'] cache with the topbar bell
  // badge, refreshed by the realtime layer the moment one arrives.
  const { data: notificationsData, isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => mastersAPI.listNotifications({ limit: 50, channel: 'IN_APP' }).then(res => res.data),
    enabled: !!user?._id,
    refetchInterval: isOpen ? 15000 : false,
  });

  // Mark as read mutation
  const markReadMutation = useMutation({
    mutationFn: (id) => mastersAPI.markNotificationRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries(['notifications']);
    },
  });

  const notifications = notificationsData?.data || [];
  const unreadCount = notifications.filter(n => !n.read).length;

  // Close panel when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose]);

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'COMPLAINT_REGISTERED':
        return <FiAlertCircle className="text-blue-500" size={20} />;
      case 'COMPLAINT_ASSIGNED':
        return <FiCheck className="text-green-500" size={20} />;
      case 'COMPLAINT_RESOLVED':
      case 'COMPLAINT_CLOSED':
        return <FiCheckCircle className="text-green-500" size={20} />;
      case 'SLA_WARNING':
      case 'SLA_BREACH':
        return <FiClock className="text-orange-500" size={20} />;
      default:
        return <FiBell className="text-gray-500" size={20} />;
    }
  };

  const getNotificationLink = (notification) => {
    if (notification.relatedComplaint) {
      return `/complaints/${notification.relatedComplaint}`;
    }
    return null;
  };

  const handleMarkAsRead = (notification) => {
    if (!notification.read) {
      markReadMutation.mutate(notification._id);
    }
  };

  const getTimeAgo = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onClick={onClose}>
      <div 
        ref={panelRef}
        className="w-full max-w-md bg-white shadow-2xl h-full overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-primary-600 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FiBell size={24} />
            <div>
              <h2 className="text-lg font-semibold">Notifications</h2>
              {unreadCount > 0 && (
                <p className="text-sm text-primary-100">{unreadCount} unread</p>
              )}
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-white hover:text-primary-100 transition-colors"
          >
            <FiX size={24} />
          </button>
        </div>

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-gray-500">
              <FiBell size={48} className="mb-4 text-gray-300" />
              <p className="text-lg font-medium">No notifications</p>
              <p className="text-sm">You're all caught up!</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-200">
              {notifications.map((notification) => {
                const link = getNotificationLink(notification);
                const Content = (
                  <div 
                    className={`p-4 hover:bg-gray-50 transition-colors cursor-pointer ${
                      !notification.read ? 'bg-blue-50' : ''
                    }`}
                    onClick={() => {
                      handleMarkAsRead(notification);
                      if (link) {
                        onClose();
                      }
                    }}
                  >
                    <div className="flex gap-3">
                      <div className="flex-shrink-0 mt-1">
                        {getNotificationIcon(notification.type)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className={`text-sm font-medium ${!notification.read ? 'text-gray-900' : 'text-gray-700'}`}>
                            {notification.title}
                          </h3>
                          {!notification.read && (
                            <span className="flex-shrink-0 w-2 h-2 bg-blue-500 rounded-full"></span>
                          )}
                        </div>
                        <p className="text-sm text-gray-600 mt-1 line-clamp-2">
                          {notification.message}
                        </p>
                        <p className="text-xs text-gray-400 mt-2">
                          {getTimeAgo(notification.createdAt)}
                        </p>
                      </div>
                    </div>
                  </div>
                );

                if (link) {
                  return (
                    <Link key={notification._id} to={link} onClick={onClose}>
                      {Content}
                    </Link>
                  );
                }

                return <div key={notification._id}>{Content}</div>;
              })}
            </div>
          )}
        </div>

        {/* Device push opt-in — the tab-independent alert channel */}
        <div className="border-t border-gray-200 bg-gray-50 px-4 py-3">
          {pushOn ? (
            <p className="flex items-center justify-center gap-2 text-xs font-semibold text-green-700">
              <FiCheckCircle size={14} aria-hidden="true" /> Device notifications are on
            </p>
          ) : (
            <button
              onClick={handleEnablePush}
              disabled={pushBusy}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 py-2.5
                         text-xs font-bold text-white shadow-sm transition-all hover:bg-primary-700
                         hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-60
                         focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
            >
              <FiZap size={14} aria-hidden="true" />
              {pushBusy ? 'Enabling…' : 'Turn on device notifications'}
            </button>
          )}
          <p className="mt-1.5 text-center text-[10px] text-gray-400">
            Get a push the moment a complaint is raised — even with this tab closed.
          </p>
        </div>
      </div>
    </div>
  );
}
