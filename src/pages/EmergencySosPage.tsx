import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  CheckCircle2,
  ExternalLink,
  Hospital,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  ShieldAlert,
  Users,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSafetyData } from '../contexts/SafetyDataContext';
import {
  ALERT_STATUS_LABELS,
  EmergencyAlert,
  EMERGENCY_PRESETS,
  EmergencyMessageType,
} from '../types/safety';
import {
  buildGoogleMapsDirectionsUrl,
  formatDateTime,
  formatRelativeTime,
} from '../lib/formatters';
import { fetchNearbyHospitals, formatDistance, NearbyHospital } from '../lib/overpass';

const LIFECYCLE_STEPS = [
  { key: 'sos_sent', label: 'SOS Sent' },
  { key: 'alert_received', label: 'Alert Received' },
  { key: 'acknowledged', label: 'Assistance Acknowledged' },
  { key: 'resolved', label: 'Resolved' },
] as const;

function getStepIndex(status: EmergencyAlert['status']): number {
  switch (status) {
    case 'sos_sent':
      return 0;
    case 'alert_received':
      return 1;
    case 'acknowledged':
      return 2;
    case 'resolved':
      return 3;
    default:
      return -1;
  }
}

export const EmergencySosPage: React.FC = () => {
  const { profile } = useAuth();
  const {
    outgoingGrants,
    allAlerts,
    activeAlerts,
    lastLocalCoords,
    myLiveLocation,
    triggerEmergencySos,
    transitionAlertStatus,
  } = useSafetyData();

  const [sendingType, setSendingType] = useState<EmergencyMessageType | null>(null);
  const [updatingAlertId, setUpdatingAlertId] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    alertId: string;
    messageText: string;
    hasLocation: boolean;
    recipientCount: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hospitals, setHospitals] = useState<NearbyHospital[]>([]);
  const [hospitalsLoading, setHospitalsLoading] = useState(false);
  const [hospitalsError, setHospitalsError] = useState<string | null>(null);
  const [browserCoords, setBrowserCoords] = useState<{ lat: number; lng: number } | null>(null);

  const sosContacts = outgoingGrants.filter((g) => g.canReceiveSos);
  const easyRead = Boolean(profile?.accessibilityMode);

  const hospitalCoords =
    lastLocalCoords ??
    (myLiveLocation?.hasCoordinates
      ? { lat: myLiveLocation.latitude, lng: myLiveLocation.longitude }
      : null) ??
    browserCoords;

  const loadNearbyHospitals = useCallback(
    async (lat: number, lng: number, signal?: AbortSignal) => {
      setHospitalsLoading(true);
      setHospitalsError(null);
      try {
        const list = await fetchNearbyHospitals(lat, lng, 2000, signal);
        if (!signal?.aborted) {
          setHospitals(list.slice(0, 6));
        }
      } catch (err) {
        if (signal?.aborted) return;
        setHospitalsError(
          err instanceof Error ? err.message : 'Unable to fetch nearby hospitals.'
        );
      } finally {
        if (!signal?.aborted) {
          setHospitalsLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!hospitalCoords) return;
    const controller = new AbortController();
    void loadNearbyHospitals(hospitalCoords.lat, hospitalCoords.lng, controller.signal);
    return () => controller.abort();
  }, [hospitalCoords?.lat, hospitalCoords?.lng, loadNearbyHospitals]);

  const handleFindHospitals = () => {
    if (hospitalCoords) {
      void loadNearbyHospitals(hospitalCoords.lat, hospitalCoords.lng);
      return;
    }
    if (!navigator.geolocation) {
      setHospitalsError('Geolocation is not supported in this browser.');
      return;
    }
    setHospitalsLoading(true);
    setHospitalsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBrowserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setHospitalsLoading(false);
        setHospitalsError('Allow location access to locate hospitals within 2 km.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSendSos = async (messageType: EmergencyMessageType, messageText: string) => {
    setError(null);
    setSendingType(messageType);
    try {
      const res = await triggerEmergencySos({ messageType, messageText });
      setConfirmation({
        alertId: res.alertId,
        messageText,
        hasLocation: res.hasLocation,
        recipientCount: res.recipientCount,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send emergency alert.');
    } finally {
      setSendingType(null);
    }
  };

  const handleStatusChange = async (
    alert: EmergencyAlert,
    nextStatus: EmergencyAlert['status']
  ) => {
    setUpdatingAlertId(alert.id);
    setError(null);
    try {
      await transitionAlertStatus(alert, nextStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update alert status.');
    } finally {
      setUpdatingAlertId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Contact readiness bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className={`${easyRead ? 'text-2xl' : 'text-xl'} font-bold text-slate-900 dark:text-white`}>
            Emergency SOS & Non-Verbal Assistance
          </h2>
          <p className={`${easyRead ? 'text-base' : 'text-sm'} text-slate-600 dark:text-slate-300 mt-1`}>
            One tap alerts your authorized emergency contacts with your name, time, and available
            GPS location. If location cannot be retrieved, your alert still sends immediately.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <p className="text-xs text-slate-500 dark:text-slate-400">SOS Contacts Ready</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {sosContacts.length}
            </p>
          </div>
          <Link
            to="/members"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Users className="w-4 h-4" />
            Manage Contacts
          </Link>
        </div>
      </div>

      {sosContacts.length === 0 && (
        <div className="p-5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-100 text-sm flex flex-wrap items-center justify-between gap-4">
          <span>
            You do not have any accepted emergency contacts yet. Alerts you send will be logged in
            your emergency history, and once you connect family contacts they will be notified
            instantly.
          </span>
          <Link
            to="/members"
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-900 text-white hover:bg-amber-800 whitespace-nowrap"
          >
            Invite Family Contact
          </Link>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200 text-sm">
          {error}
        </div>
      )}

      {confirmation && (
        <div className="p-6 rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-300 dark:border-teal-800 text-teal-950 dark:text-teal-100">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-lg font-bold">Emergency Alert Submitted</h3>
                <p className="text-sm mt-1">
                  Message: <strong>&ldquo;{confirmation.messageText}&rdquo;</strong>
                </p>
                <p className="text-sm mt-1">
                  {confirmation.hasLocation
                    ? 'Your GPS location was attached to the alert.'
                    : 'Location was unavailable — the alert was still submitted with a location-unavailable notice.'}{' '}
                  Notified {confirmation.recipientCount} authorized emergency contact
                  {confirmation.recipientCount === 1 ? '' : 's'}.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setConfirmation(null)}
              className="text-xs font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Primary SOS Button + Predefined Non-Verbal Emergency Options */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Giant Accessible SOS Trigger */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex flex-col items-center justify-center text-center">
          <p className="text-sm font-semibold text-red-700 dark:text-red-400 mb-4">
            Immediate One-Tap Emergency Alert
          </p>
          <button
            type="button"
            disabled={sendingType !== null}
            onClick={() =>
              handleSendSos(
                'SOS_GENERAL',
                'EMERGENCY SOS — IMMEDIATE ASSISTANCE REQUESTED'
              )
            }
            className="w-52 h-52 sm:w-56 sm:h-56 rounded-full bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white shadow-xl shadow-red-600/25 border-8 border-red-100 dark:border-red-950 flex flex-col items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-500 disabled:opacity-60 cursor-pointer"
          >
            <AlertOctagon className="w-14 h-14" />
            <span className="text-3xl font-extrabold tracking-tight">
              {sendingType === 'SOS_GENERAL' ? 'SENDING...' : 'SOS'}
            </span>
            <span className="text-xs font-semibold text-red-100 px-4">
              Tap once for help
            </span>
          </button>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-6 max-w-xs leading-relaxed">
            For life-threatening emergencies, please also dial your local emergency services (e.g.
            911 / 112).
          </p>
        </div>

        {/* Non-Verbal Predefined Assistance Buttons */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
          <h3 className={`${easyRead ? 'text-xl' : 'text-lg'} font-bold text-slate-900 dark:text-white mb-1`}>
            Quick Non-Verbal Assistance Messages
          </h3>
          <p className={`${easyRead ? 'text-base' : 'text-sm'} text-slate-600 dark:text-slate-400 mb-5`}>
            Tap any statement below to send it immediately with your available location — no typing
            or speaking required.
          </p>

          <div className="space-y-3">
            {EMERGENCY_PRESETS.map((preset) => {
              const isSending = sendingType === preset.type;
              return (
                <button
                  key={preset.type}
                  type="button"
                  disabled={sendingType !== null}
                  onClick={() => handleSendSos(preset.type, preset.label)}
                  className={`w-full text-left px-5 py-4 min-h-[68px] rounded-xl border-2 transition-all flex items-center justify-between gap-4 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-500 ${
                    preset.severity === 'critical'
                      ? 'bg-red-50/80 dark:bg-red-950/35 border-red-300 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-950/60'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <p
                      className={`${
                        easyRead ? 'text-xl' : 'text-base'
                      } font-extrabold tracking-wide ${
                        preset.severity === 'critical'
                          ? 'text-red-800 dark:text-red-200'
                          : 'text-[#0F2140] dark:text-white'
                      }`}
                    >
                      {preset.label}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                      {preset.shortDescription}
                    </p>
                  </div>
                  <span
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 ${
                      preset.severity === 'critical'
                        ? 'bg-red-600 text-white'
                        : 'bg-[#0F2140] text-white dark:bg-teal-600'
                    }`}
                  >
                    {isSending ? 'Sending...' : 'Send Now'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Nearby Hospitals (Overpass API) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Hospital className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Nearby Hospitals (Within 2 km)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                OpenStreetMap emergency & hospital locations near your current coordinates.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={hospitalsLoading}
            onClick={handleFindHospitals}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            {hospitalsLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Hospital className="w-3.5 h-3.5" />
            )}
            {hospitalCoords ? 'Refresh Hospitals' : 'Locate & Find Hospitals'}
          </button>
        </div>

        {hospitalsError && (
          <p className="text-xs text-red-600 dark:text-red-400">{hospitalsError}</p>
        )}

        {!hospitalCoords && !hospitalsLoading && !hospitalsError ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click &ldquo;Locate &amp; Find Hospitals&rdquo; to query nearby hospitals around your GPS
            position.
          </p>
        ) : hospitalsLoading && hospitals.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Searching OpenStreetMap for hospitals within 2 km...
          </p>
        ) : hospitals.length === 0 && hospitalCoords ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No hospitals found within 2 km of your current coordinates.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {hospitals.map((h) => (
              <div
                key={h.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {h.name}
                    </p>
                    <span className="text-xs font-mono font-bold tabular-nums text-sky-700 dark:text-sky-400 shrink-0">
                      {formatDistance(h.distanceMeters)}
                    </span>
                  </div>
                  {h.address && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                      {h.address}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200 dark:border-slate-700/60">
                  <Link
                    to={`/map?routeId=${encodeURIComponent(h.id)}&routeLat=${h.lat}&routeLng=${h.lng}&routeName=${encodeURIComponent(h.name)}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    Show Route
                  </Link>
                  <a
                    href={buildGoogleMapsDirectionsUrl(h.lat, h.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    Maps
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  {h.phone && (
                    <a
                      href={`tel:${h.phone}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:underline"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      {h.phone}
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active Alerts & Emergency History */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            Active Alerts & Emergency History ({allAlerts.length})
          </h3>
          {activeAlerts.length > 0 && (
            <span className="text-xs font-semibold text-red-700 dark:text-red-400">
              {activeAlerts.length} active right now
            </span>
          )}
        </div>

        {allAlerts.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
            <ShieldAlert className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              No emergency alerts recorded
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Any SOS alert you send or receive from authorized family members will appear here in
              real time.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {allAlerts.map((alert) => {
              const isMine = alert.senderUid === profile?.uid;
              const isActive =
                alert.status === 'sos_sent' ||
                alert.status === 'alert_received' ||
                alert.status === 'acknowledged';
              const stepIdx = getStepIndex(alert.status);
              const busy = updatingAlertId === alert.id;

              return (
                <div
                  key={alert.id}
                  className={`bg-white dark:bg-slate-900 rounded-2xl p-6 border ${
                    isActive
                      ? 'border-red-300 dark:border-red-800'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                        <span
                          className={`font-bold ${
                            isActive
                              ? 'text-red-700 dark:text-red-400'
                              : alert.status === 'resolved'
                                ? 'text-teal-700 dark:text-teal-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {ALERT_STATUS_LABELS[alert.status]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{isMine ? 'Sent by you' : `From ${alert.senderName}`}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatRelativeTime(alert.createdAt)} ({formatDateTime(alert.createdAt)})
                        </span>
                      </div>
                      <h4 className="text-lg font-bold text-slate-900 dark:text-white">
                        {alert.messageText}
                      </h4>
                    </div>

                    {alert.senderPhone && !isMine && (
                      <a
                        href={`tel:${alert.senderPhone}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-600 text-white hover:bg-teal-700 whitespace-nowrap"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        Call {alert.senderName}
                      </a>
                    )}
                  </div>

                  {/* Location details */}
                  <div className="py-3 px-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-sm">
                      <MapPin className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                      {alert.hasLocation ? (
                        <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200 text-xs sm:text-sm">
                          {alert.latitude.toFixed(5)}, {alert.longitude.toFixed(5)}
                          {alert.accuracy > 0 ? ` (±${Math.round(alert.accuracy)}m)` : ''}
                        </span>
                      ) : (
                        <span className="text-xs sm:text-sm text-amber-800 dark:text-amber-300 font-medium">
                          Location unavailable when SOS was triggered
                        </span>
                      )}
                    </div>
                    {alert.hasLocation && (
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/map?alert=${alert.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          View on Family Map
                        </Link>
                        <a
                          href={buildGoogleMapsDirectionsUrl(alert.latitude, alert.longitude)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F2140] text-white hover:bg-[#16305B] whitespace-nowrap"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          Directions
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}
                  </div>

                  {/* 4-Stage Status Bar */}
                  {alert.status !== 'cancelled' && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
                      {LIFECYCLE_STEPS.map((step, index) => {
                        const completed = stepIdx >= index;
                        return (
                          <div
                            key={step.key}
                            className={`px-3 py-2 rounded-lg text-xs font-medium border ${
                              completed
                                ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-300 dark:border-teal-800 text-teal-900 dark:text-teal-200'
                                : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {index + 1}. {step.label}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {alert.acknowledgedByName && (
                    <p className="text-xs text-teal-700 dark:text-teal-400 font-medium mb-3">
                      Assistance acknowledged by {alert.acknowledgedByName}
                    </p>
                  )}
                  {alert.resolvedByName && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                      Resolved by {alert.resolvedByName}
                    </p>
                  )}

                  {/* Role-appropriate Action Controls */}
                  {isActive && (
                    <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                      {!isMine && alert.status === 'sos_sent' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleStatusChange(alert, 'alert_received')}
                          className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                        >
                          Mark Alert Received
                        </button>
                      )}

                      {!isMine &&
                        (alert.status === 'sos_sent' || alert.status === 'alert_received') && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleStatusChange(alert, 'acknowledged')}
                            className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
                          >
                            Acknowledge Assistance
                          </button>
                        )}

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStatusChange(alert, 'resolved')}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F2140] text-white hover:bg-[#16305B] dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-50"
                      >
                        Mark Resolved
                      </button>

                      {isMine && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleStatusChange(alert, 'cancelled')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Cancel Accidental Alert
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
