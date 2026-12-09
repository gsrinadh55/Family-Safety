import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  Mail,
  MapPin,
  Phone,
  Shield,
  UserPlus,
} from 'lucide-react';
import { useSafetyData } from '../contexts/SafetyDataContext';
import { Avatar } from '../components/Avatar';
import { ALERT_STATUS_LABELS, LiveLocation } from '../types/safety';
import {
  formatDateTime,
  formatRelativeTime,
  isLocationActivelyLive,
} from '../lib/formatters';

export const FamilyDashboardPage: React.FC = () => {
  const {
    incomingGrants,
    sharedFamilyLocations,
    activeAlerts,
    allAlerts,
    transitionAlertStatus,
  } = useSafetyData();

  const locationByUser = useMemo(() => {
    const record: Record<string, LiveLocation> = {};
    sharedFamilyLocations.forEach((loc) => {
      record[loc.userId] = loc;
    });
    return record;
  }, [sharedFamilyLocations]);

  const memberSummaries = useMemo(() => {
    return incomingGrants.map((grant) => {
      const loc = locationByUser[grant.sharerUid] || null;
      const hasCoords = Boolean(loc && loc.hasCoordinates);
      const isLive = Boolean(
        grant.canViewLocation && loc && isLocationActivelyLive(loc.isSharing, loc.updatedAt)
      );
      return {
        grant,
        loc,
        hasCoords,
        isLive,
      };
    });
  }, [incomingGrants, locationByUser]);

  const liveCount = memberSummaries.filter((m) => m.isLive).length;
  const notSharingCount = memberSummaries.length - liveCount;

  return (
    <div className="space-y-8">
      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Connected Family Members
          </p>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#0F2140] dark:text-white mt-2">
            {memberSummaries.length}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Sharing Live Location
          </p>
          <p className="text-3xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400 mt-2">
            {liveCount}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Not Currently Sharing
          </p>
          <p className="text-3xl font-bold font-mono tabular-nums text-slate-700 dark:text-slate-300 mt-2">
            {notSharingCount}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active Emergency Alerts
          </p>
          <p
            className={`text-3xl font-bold font-mono tabular-nums mt-2 ${
              activeAlerts.length > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            {activeAlerts.length}
          </p>
        </div>
      </div>

      {/* Active Emergency Alerts Block */}
      {activeAlerts.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-red-700 dark:text-red-400 flex items-center gap-2">
              <AlertOctagon className="w-5 h-5" />
              Active Emergency Alerts
            </h2>
            <Link
              to="/sos"
              className="text-xs font-semibold text-red-700 dark:text-red-400 hover:underline"
            >
              Open Full SOS Console
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {activeAlerts.map((alert) => (
              <div
                key={alert.id}
                className="bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 rounded-2xl p-5"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-red-800 dark:text-red-300 mb-1">
                  <span className="font-bold">{ALERT_STATUS_LABELS[alert.status]}</span>
                  <span className="font-mono tabular-nums">{formatRelativeTime(alert.createdAt)}</span>
                </div>
                <p className="text-base font-bold text-slate-900 dark:text-white">
                  {alert.senderName}: &ldquo;{alert.messageText}&rdquo;
                </p>
                <p className="text-xs text-slate-700 dark:text-slate-300 mt-1.5 font-mono tabular-nums">
                  {alert.hasLocation
                    ? `GPS: ${alert.latitude.toFixed(5)}, ${alert.longitude.toFixed(5)}`
                    : 'Location unavailable'}
                </p>
                <div className="flex flex-wrap items-center gap-2 mt-4">
                  {(alert.status === 'sos_sent' || alert.status === 'alert_received') && (
                    <button
                      type="button"
                      onClick={() => void transitionAlertStatus(alert, 'acknowledged')}
                      className="px-3.5 py-2 text-xs font-bold rounded-lg bg-red-600 text-white hover:bg-red-700"
                    >
                      Acknowledge Assistance
                    </button>
                  )}
                  {alert.hasLocation && (
                    <Link
                      to={`/map?alert=${alert.id}`}
                      className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-white dark:bg-slate-900 border border-red-300 dark:border-red-800 text-red-800 dark:text-red-200"
                    >
                      View on Map
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Individual Family Member Cards */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Family Member Status
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Locations appear only when the member has granted you permission and shared coordinates.
            </p>
          </div>
          <Link
            to="/members"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F2140] text-white hover:bg-[#16305B] dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Invite Family Member
          </Link>
        </div>

        {memberSummaries.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
            <Shield className="w-9 h-9 text-slate-400 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              No connected family members yet
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto mt-1.5 mb-5">
              Send an email invitation to your parents or relatives. Once they accept and turn on
              location sharing, their live status will appear here.
            </p>
            <Link
              to="/members"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#0F2140] text-white hover:bg-[#16305B] dark:bg-teal-600"
            >
              <UserPlus className="w-4 h-4" />
              Send First Invitation
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {memberSummaries.map(({ grant, loc, hasCoords, isLive }) => (
              <div
                key={grant.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-start gap-3.5">
                    <Avatar name={grant.sharerName} photoUrl={grant.sharerPhotoUrl} size="lg" />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                        {grant.sharerName}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {grant.relationship} · {grant.sharerEmail}
                      </p>
                      <p
                        className={`text-xs font-bold mt-2 ${
                          isLive
                            ? 'text-teal-700 dark:text-teal-400'
                            : grant.canViewLocation && hasCoords
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {isLive
                          ? 'LIVE — Sharing location'
                          : grant.canViewLocation && hasCoords
                            ? 'STOPPED — Last known location'
                            : grant.canViewLocation
                              ? 'Permitted — No location shared yet'
                              : 'Not sharing location with you'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                    {grant.canViewLocation && loc && hasCoords ? (
                      <>
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                          <span>Coordinates</span>
                          <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                            {loc.latitude.toFixed(4)}, {loc.longitude.toFixed(4)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                          <span>Last updated</span>
                          <span className="font-mono tabular-nums">
                            {formatRelativeTime(loc.updatedAt)} ({formatDateTime(loc.updatedAt)})
                          </span>
                        </div>
                      </>
                    ) : (
                      <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                        {grant.canViewLocation
                          ? `${grant.sharerName} has allowed you to view their location, and coordinates will appear once they enable live sharing.`
                          : `${grant.sharerName} has not granted location visibility to your account.`}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                  {grant.canViewLocation && loc && hasCoords ? (
                    <Link
                      to={`/map?member=${grant.sharerUid}`}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#0F2140] text-white hover:bg-[#16305B] dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      View on Map
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed whitespace-nowrap"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Map Unavailable
                    </button>
                  )}

                  {grant.sharerPhone ? (
                    <a
                      href={`tel:${grant.sharerPhone}`}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Call
                    </a>
                  ) : (
                    <a
                      href={`mailto:${grant.sharerEmail}`}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Email
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Emergency History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Recent Emergency History
          </h2>
          <Link
            to="/sos"
            className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
          >
            View All Alerts
          </Link>
        </div>

        {allAlerts.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
            No emergency alerts have been triggered in your family circle.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Sender</th>
                  <th className="py-2.5 pr-4 font-medium">Message</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 font-medium text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {allAlerts.slice(0, 6).map((alert) => (
                  <tr key={alert.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                      {alert.senderName}
                    </td>
                    <td className="py-3 pr-4 text-slate-600 dark:text-slate-300 max-w-xs truncate">
                      {alert.messageText}
                    </td>
                    <td className="py-3 pr-4 text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          alert.status === 'resolved'
                            ? 'text-teal-700 dark:text-teal-400'
                            : alert.status === 'cancelled'
                              ? 'text-slate-500'
                              : 'text-red-700 dark:text-red-400'
                        }
                      >
                        {ALERT_STATUS_LABELS[alert.status]}
                      </span>
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatRelativeTime(alert.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
