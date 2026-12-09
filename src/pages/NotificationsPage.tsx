import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  Bell,
  BellRing,
  CheckCheck,
  MapPin,
  Trash2,
  Users,
} from 'lucide-react';
import { useSafetyData } from '../contexts/SafetyDataContext';
import {
  deleteNotificationItem,
  markAllNotificationsRead,
  markNotificationRead,
} from '../lib/safetyService';
import { formatDateTime, formatRelativeTime } from '../lib/formatters';

type NotifFilter = 'all' | 'unread' | 'sos';

export const NotificationsPage: React.FC = () => {
  const {
    notifications,
    receivedInvitations,
    browserNotifPermission,
    requestBrowserNotifications,
  } = useSafetyData();

  const [filter, setFilter] = useState<NotifFilter>('all');
  const [busy, setBusy] = useState(false);

  const pendingInvites = useMemo(
    () => receivedInvitations.filter((i) => i.status === 'pending'),
    [receivedInvitations]
  );

  const filtered = useMemo(() => {
    switch (filter) {
      case 'unread':
        return notifications.filter((n) => !n.isRead);
      case 'sos':
        return notifications.filter((n) => n.type.startsWith('sos_'));
      default:
        return notifications;
    }
  }, [notifications, filter]);

  const unreadIds = useMemo(
    () => notifications.filter((n) => !n.isRead).map((n) => n.id),
    [notifications]
  );

  const handleMarkAllRead = async () => {
    setBusy(true);
    try {
      await markAllNotificationsRead(unreadIds);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Browser Push Fallback Status Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <BellRing className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Real-Time Safety Alerts & Push Fallback
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              In-app Firestore real-time alerts and emergency banners are always active while signed
              in. Enable browser desktop notifications for additional audible/system alerts when
              supported.
            </p>
          </div>
        </div>

        <div className="shrink-0">
          {browserNotifPermission === 'granted' ? (
            <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
              Browser notifications enabled
            </span>
          ) : browserNotifPermission === 'unsupported' ? (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Using in-app real-time fallback (browser push unsupported)
            </span>
          ) : (
            <button
              type="button"
              onClick={() => void requestBrowserNotifications()}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F2140] text-white hover:bg-[#16305B] dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
            >
              Enable Browser Alerts
            </button>
          )}
        </div>
      </div>

      {/* Pending Family Invitations Alert Card */}
      {pendingInvites.length > 0 && (
        <div className="bg-teal-50 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Users className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0" />
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {pendingInvites.length} Pending Family Invitation
                {pendingInvites.length === 1 ? '' : 's'}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                From {pendingInvites.map((i) => i.fromName).join(', ')}
              </p>
            </div>
          </div>
          <Link
            to="/members"
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-600 whitespace-nowrap"
          >
            Respond Now
          </Link>
        </div>
      )}

      {/* Filter & Mark All Read Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
          {(
            [
              { id: 'all', label: `All (${notifications.length})` },
              { id: 'unread', label: `Unread (${unreadIds.length})` },
              {
                id: 'sos',
                label: `Emergency SOS (${notifications.filter((n) => n.type.startsWith('sos_')).length})`,
              },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                filter === item.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {unreadIds.length > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Mark All Read
          </button>
        )}
      </div>

      {/* Notifications List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-200 dark:divide-slate-800">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Bell className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              No notifications to display
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Sharing status changes, invitation acceptances, and SOS updates appear here in real
              time.
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            const isSos = item.type === 'sos_received';
            const targetLink = item.type.startsWith('sos_')
              ? '/sos'
              : item.type.startsWith('sharing_')
                ? '/map'
                : '/members';

            return (
              <div
                key={item.id}
                className={`p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                  !item.isRead
                    ? isSos
                      ? 'bg-red-50/70 dark:bg-red-950/25'
                      : 'bg-slate-50/80 dark:bg-slate-800/40'
                    : ''
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-lg shrink-0 flex items-center justify-center ${
                      isSos
                        ? 'bg-red-600 text-white'
                        : item.type.startsWith('sharing_')
                          ? 'bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {isSos ? (
                      <AlertOctagon className="w-4 h-4" />
                    ) : item.type.startsWith('sharing_') ? (
                      <MapPin className="w-4 h-4" />
                    ) : (
                      <Users className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                      <span className="font-mono tabular-nums">
                        {formatRelativeTime(item.createdAt)} ({formatDateTime(item.createdAt)})
                      </span>
                      {!item.isRead && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-teal-700 dark:text-teal-400">Unread</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {item.body}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    to={targetLink}
                    onClick={() => {
                      if (!item.isRead) void markNotificationRead(item.id);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    View
                  </Link>
                  {!item.isRead && (
                    <button
                      type="button"
                      onClick={() => void markNotificationRead(item.id)}
                      className="px-3 py-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
                    >
                      Mark Read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void deleteNotificationItem(item.id)}
                    aria-label="Delete notification"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
