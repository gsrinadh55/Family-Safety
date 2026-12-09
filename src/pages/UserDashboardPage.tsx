import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  Info,
  MapPin,
  Power,
  Radio,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSafetyData } from '../contexts/SafetyDataContext';
import { SafetyMap, MapMarkerPoint } from '../components/SafetyMap';
import { formatDateTime, formatRelativeTime, isLocationActivelyLive } from '../lib/formatters';

export const UserDashboardPage: React.FC = () => {
  const { profile } = useAuth();
  const {
    isTrackingActive,
    geoPermission,
    geoError,
    lastLocalCoords,
    myLiveLocation,
    outgoingGrants,
    receivedInvitations,
    activeAlerts,
    enableLocationSharing,
    disableLocationSharing,
    sendManualCheckIn,
    clearSavedLocation,
  } = useSafetyData();

  const [busyAction, setBusyAction] = useState<'toggle' | 'checkin' | 'clear' | null>(null);

  const authorizedViewers = useMemo(
    () => outgoingGrants.filter((g) => g.canViewLocation),
    [outgoingGrants]
  );
  const sosRecipients = useMemo(
    () => outgoingGrants.filter((g) => g.canReceiveSos),
    [outgoingGrants]
  );
  const pendingInvites = useMemo(
    () => receivedInvitations.filter((i) => i.status === 'pending'),
    [receivedInvitations]
  );

  const isLiveNow =
    isTrackingActive ||
    (myLiveLocation ? isLocationActivelyLive(myLiveLocation.isSharing, myLiveLocation.updatedAt) : false);

  const myMarker: MapMarkerPoint[] = useMemo(() => {
    if (lastLocalCoords) {
      return [
        {
          id: 'self',
          name: profile?.fullName || 'You',
          subtitle: isTrackingActive ? 'Sharing live with approved family' : 'Detected locally',
          lat: lastLocalCoords.lat,
          lng: lastLocalCoords.lng,
          accuracy: lastLocalCoords.accuracy,
          isLive: isTrackingActive,
          isSelf: true,
          updatedAt: myLiveLocation?.updatedAt ?? null,
        },
      ];
    }
    if (myLiveLocation && myLiveLocation.hasCoordinates) {
      return [
        {
          id: 'self',
          name: profile?.fullName || 'You',
          subtitle: isLiveNow ? 'Live shared location' : 'Last known saved location',
          lat: myLiveLocation.latitude,
          lng: myLiveLocation.longitude,
          accuracy: myLiveLocation.accuracy,
          isLive: isLiveNow,
          isSelf: true,
          updatedAt: myLiveLocation.updatedAt,
        },
      ];
    }
    return [];
  }, [lastLocalCoords, myLiveLocation, isTrackingActive, isLiveNow, profile?.fullName]);

  const handleToggleSharing = async () => {
    setBusyAction('toggle');
    try {
      if (isTrackingActive) {
        await disableLocationSharing();
      } else {
        await enableLocationSharing();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleCheckIn = async () => {
    setBusyAction('checkin');
    try {
      await sendManualCheckIn();
    } finally {
      setBusyAction(null);
    }
  };

  const handleClear = async () => {
    setBusyAction('clear');
    try {
      await clearSavedLocation();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Pending invitation prompt if any */}
      {pendingInvites.length > 0 && (
        <div className="p-4 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-teal-950 dark:text-teal-100">
            <strong>
              You have {pendingInvites.length} pending family invitation
              {pendingInvites.length === 1 ? '' : 's'}.
            </strong>{' '}
            Review and accept or decline before any family connection becomes active.
          </div>
          <Link
            to="/members"
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-600 whitespace-nowrap"
          >
            Review Invitations
          </Link>
        </div>
      )}

      {/* Primary Location Sharing Control Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Radio
                className={`w-4 h-4 ${
                  isTrackingActive ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400'
                }`}
              />
              <span
                className={
                  isTrackingActive
                    ? 'text-teal-700 dark:text-teal-400'
                    : 'text-slate-500 dark:text-slate-400'
                }
              >
                {isTrackingActive ? 'LIVE LOCATION SHARING ACTIVE' : 'LOCATION SHARING IS OFF'}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-slate-500 dark:text-slate-400">
                Browser permission: {geoPermission}
              </span>
            </div>

            <h2 className="text-2xl font-bold text-[#0F2140] dark:text-white">
              {isTrackingActive
                ? 'Your live GPS location is being shared'
                : 'Share your live location only when you choose'}
            </h2>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {isTrackingActive
                ? `Only the ${authorizedViewers.length} family contact${
                    authorizedViewers.length === 1 ? '' : 's'
                  } you explicitly approved can see your map marker. You can stop sharing at any moment.`
                : 'No family member or administrator can turn on your location remotely. Turn sharing on below to grant browser location permission and share live updates.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleToggleSharing}
              className={`inline-flex items-center gap-2 px-6 py-3.5 text-sm font-bold rounded-xl transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                isTrackingActive
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white'
                  : 'bg-teal-600 text-white hover:bg-teal-700'
              }`}
            >
              <Power className="w-4 h-4" />
              {busyAction === 'toggle'
                ? 'Updating...'
                : isTrackingActive
                  ? 'Stop Location Sharing'
                  : 'Start Live Location Sharing'}
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleCheckIn}
              className="inline-flex items-center gap-2 px-4 py-3.5 text-sm font-semibold rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${busyAction === 'checkin' ? 'animate-spin' : ''}`} />
              One-Time Check-In
            </button>
          </div>
        </div>

        {geoError && (
          <div className="mt-5 p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200 text-sm">
            {geoError}
          </div>
        )}

        {/* Transparent Browser Tracking Disclosure */}
        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
          <p>
            <strong className="text-slate-800 dark:text-slate-200">
              Browser background limitation:
            </strong>{' '}
            Web geolocation updates continue only while this tab remains open and permitted by your
            browser. If you close the browser or lock your device for an extended period, live
            updates pause automatically and contacts will see your marker clearly labeled as{' '}
            <em>Last Known Location</em> rather than live.
          </p>
        </div>
      </div>

      {/* Quick Stats + SOS Shortcut */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Contacts Allowed to View Location
          </p>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#0F2140] dark:text-white mt-2">
            {authorizedViewers.length}
            <span className="text-sm font-normal text-slate-400 ml-1.5">
              / {outgoingGrants.length} connected
            </span>
          </p>
          <Link
            to="/members"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline mt-4"
          >
            <Users className="w-3.5 h-3.5" />
            Manage sharing permissions
          </Link>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Emergency SOS Recipients
          </p>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#0F2140] dark:text-white mt-2">
            {sosRecipients.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-4">
            {activeAlerts.length > 0
              ? `${activeAlerts.length} active SOS alert in progress`
              : 'Ready to receive instant SOS alerts'}
          </p>
        </div>

        <Link
          to="/sos"
          className="bg-red-600 hover:bg-red-700 text-white rounded-2xl p-6 flex flex-col justify-between transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-red-100">
              Immediate Help
            </span>
            <AlertOctagon className="w-6 h-6 text-white" />
          </div>
          <div className="mt-4">
            <p className="text-xl font-extrabold">Open Emergency SOS</p>
            <p className="text-xs text-red-100 mt-1">
              Large SOS trigger & 5 non-verbal one-tap help messages
            </p>
          </div>
        </Link>
      </div>

      {/* Current Position Map + Saved Coordinates */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Your Current Map Position
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {myMarker.length > 0
                  ? `${isLiveNow ? 'LIVE' : 'LAST KNOWN LOCATION'} · Updated ${formatRelativeTime(
                      myLiveLocation?.updatedAt
                    )}`
                  : 'Enable sharing or run a one-time check-in to plot your permitted GPS coordinates.'}
              </p>
            </div>
            {myLiveLocation && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Saved Location
              </button>
            )}
          </div>

          <SafetyMap markers={myMarker} heightClass="h-[360px]" />

          {myMarker.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-mono tabular-nums flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                <MapPin className="w-3.5 h-3.5 text-teal-600" />
                {myMarker[0].lat.toFixed(5)}, {myMarker[0].lng.toFixed(5)}
                {myMarker[0].accuracy ? ` (±${Math.round(myMarker[0].accuracy)}m)` : ''}
              </span>
              <span>Last synced: {formatDateTime(myLiveLocation?.updatedAt)}</span>
            </div>
          )}
        </div>

        {/* Who can currently see my location */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Approved Viewers
            </h3>
            <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>

          {authorizedViewers.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No one can view your location yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 mb-4">
                Accept a family invitation and explicitly grant location permission in Family
                Members.
              </p>
              <Link
                to="/members"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F2140] text-white hover:bg-[#16305B] dark:bg-teal-600"
              >
                Open Family Members
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800 flex-1">
              {authorizedViewers.map((grant) => (
                <li key={grant.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {grant.viewerName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {grant.relationship} · {grant.canReceiveSos ? 'Location & SOS' : 'Location only'}
                    </p>
                  </div>
                  <Link
                    to="/members"
                    className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline shrink-0"
                  >
                    Edit
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
