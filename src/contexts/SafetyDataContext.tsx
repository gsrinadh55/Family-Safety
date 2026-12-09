import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  clearAllMyLocationHistory,
  clearMySavedLocation,
  createEmergencySosAlert,
  deleteLocationHistoryEntry,
  formatCoordsLabel,
  publishLiveLocation,
  syncGrantsSharingState,
  updateEmergencyAlertStatus,
  updateUserProfileFields,
} from '../lib/safetyService';
import {
  AlertStatus,
  EmergencyAlert,
  EmergencyMessageType,
  FamilyInvitation,
  LiveLocation,
  LocationHistoryEntry,
  NotificationItem,
  SharingGrant,
} from '../types/safety';
import { useAuth } from './AuthContext';

export type GeoPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported';

interface ToastBanner {
  id: string;
  tone: 'info' | 'success' | 'warning' | 'emergency';
  title: string;
  body: string;
}

interface SafetyDataContextValue {
  dataLoading: boolean;
  sentInvitations: FamilyInvitation[];
  receivedInvitations: FamilyInvitation[];
  outgoingGrants: SharingGrant[];
  incomingGrants: SharingGrant[];
  myLiveLocation: LiveLocation | null;
  sharedFamilyLocations: LiveLocation[];
  myLocationHistory: LocationHistoryEntry[];
  sharedLocationHistory: LocationHistoryEntry[];
  sentAlerts: EmergencyAlert[];
  receivedAlerts: EmergencyAlert[];
  allAlerts: EmergencyAlert[];
  activeAlerts: EmergencyAlert[];
  notifications: NotificationItem[];
  unreadNotificationCount: number;
  pendingIncomingInvitationsCount: number;
  // Geolocation live tracker state
  isTrackingActive: boolean;
  geoPermission: GeoPermissionState;
  geoError: string | null;
  lastLocalCoords: { lat: number; lng: number; accuracy: number; timestamp: number } | null;
  browserNotifPermission: NotificationPermission | 'unsupported';
  requestBrowserNotifications: () => Promise<NotificationPermission | 'unsupported'>;
  enableLocationSharing: () => Promise<boolean>;
  disableLocationSharing: () => Promise<void>;
  sendManualCheckIn: () => Promise<void>;
  clearSavedLocation: () => Promise<void>;
  deleteHistoryItem: (id: string) => Promise<void>;
  clearAllHistory: () => Promise<number>;
  triggerEmergencySos: (params: {
    messageType: EmergencyMessageType;
    messageText: string;
  }) => Promise<{ alertId: string; hasLocation: boolean; recipientCount: number }>;
  transitionAlertStatus: (alert: EmergencyAlert, nextStatus: AlertStatus) => Promise<void>;
  toasts: ToastBanner[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastBanner, 'id'>) => void;
}

const SafetyDataContext = createContext<SafetyDataContextValue | undefined>(undefined);

function getCurrentPositionOnce(timeoutMs = 10000): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Geolocation is not supported by this browser.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: timeoutMs,
      maximumAge: 15000,
    });
  });
}

function mapGeoError(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as GeolocationPositionError).code;
    if (code === 1) {
      return 'Location permission was denied. Enable location access in your browser site settings to share your live position.';
    }
    if (code === 2) {
      return 'Unable to determine your device position. Make sure GPS or location services are turned on.';
    }
    if (code === 3) {
      return 'Location request timed out. Try moving near a window or pressing Refresh Location.';
    }
  }
  return err instanceof Error ? err.message : 'Unable to access browser geolocation.';
}

export const SafetyDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser, profile, authReady, emailVerified } = useAuth();

  const [dataLoading, setDataLoading] = useState(true);
  const [sentInvitations, setSentInvitations] = useState<FamilyInvitation[]>([]);
  const [receivedInvitations, setReceivedInvitations] = useState<FamilyInvitation[]>([]);
  const [outgoingGrants, setOutgoingGrants] = useState<SharingGrant[]>([]);
  const [incomingGrants, setIncomingGrants] = useState<SharingGrant[]>([]);
  const [myLiveLocation, setMyLiveLocation] = useState<LiveLocation | null>(null);
  const [sharedFamilyLocations, setSharedFamilyLocations] = useState<LiveLocation[]>([]);
  const [myLocationHistory, setMyLocationHistory] = useState<LocationHistoryEntry[]>([]);
  const [sharedLocationHistory, setSharedLocationHistory] = useState<LocationHistoryEntry[]>([]);
  const [sentAlerts, setSentAlerts] = useState<EmergencyAlert[]>([]);
  const [receivedAlerts, setReceivedAlerts] = useState<EmergencyAlert[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [isTrackingActive, setIsTrackingActive] = useState(false);
  const [geoPermission, setGeoPermission] = useState<GeoPermissionState>(() =>
    typeof navigator !== 'undefined' && 'geolocation' in navigator ? 'prompt' : 'unsupported'
  );
  const [geoError, setGeoError] = useState<string | null>(null);
  const [lastLocalCoords, setLastLocalCoords] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
    timestamp: number;
  } | null>(null);

  const [browserNotifPermission, setBrowserNotifPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'unsupported'
  );

  const [toasts, setToasts] = useState<ToastBanner[]>([]);
  const watchIdRef = useRef<number | null>(null);
  const lastPublishAtRef = useRef<number>(0);
  const lastHistoryAtRef = useRef<number>(0);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const initialNotifLoadRef = useRef<boolean>(true);
  const outgoingGrantsRef = useRef<SharingGrant[]>([]);
  const profileRef = useRef(profile);

  useEffect(() => {
    outgoingGrantsRef.current = outgoingGrants;
  }, [outgoingGrants]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastBanner, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
    if (toast.tone !== 'emergency') {
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 6500);
    }
  }, []);

  // Inspect browser geolocation permission state if supported
  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setGeoPermission('unsupported');
      return;
    }
    if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((status) => {
          setGeoPermission(status.state as GeoPermissionState);
          status.onchange = () => {
            setGeoPermission(status.state as GeoPermissionState);
          };
        })
        .catch(() => {
          // Safari/some browsers don't support permissions.query for geolocation
        });
    }
  }, []);

  const stopWatchOnly = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsTrackingActive(false);
  }, []);

  // Clean up geolocation watch on unmount or sign-out
  useEffect(() => {
    if (!firebaseUser) {
      stopWatchOnly();
    }
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [firebaseUser, stopWatchOnly]);

  // Real-time Firestore listeners (ONLY when authReady && verified && profile loaded)
  useEffect(() => {
    if (!authReady || !firebaseUser || !emailVerified || !profile) {
      setSentInvitations([]);
      setReceivedInvitations([]);
      setOutgoingGrants([]);
      setIncomingGrants([]);
      setMyLiveLocation(null);
      setSharedFamilyLocations([]);
      setMyLocationHistory([]);
      setSharedLocationHistory([]);
      setSentAlerts([]);
      setReceivedAlerts([]);
      setNotifications([]);
      setDataLoading(false);
      initialNotifLoadRef.current = true;
      seenNotifIdsRef.current.clear();
      return;
    }

    setDataLoading(true);
    const uid = firebaseUser.uid;
    const emailLower = (firebaseUser.email || profile.email).toLowerCase();
    const unsubs: Array<() => void> = [];

    // 1. Sent invitations
    unsubs.push(
      onSnapshot(
        query(collection(db, 'familyInvitations'), where('fromUid', '==', uid)),
        (snap) => {
          setSentInvitations(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyInvitation, 'id'>) }))
              .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'familyInvitations')
      )
    );

    // 2. Received invitations
    unsubs.push(
      onSnapshot(
        query(collection(db, 'familyInvitations'), where('toEmail', '==', emailLower)),
        (snap) => {
          setReceivedInvitations(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyInvitation, 'id'>) }))
              .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'familyInvitations')
      )
    );

    // 3. Outgoing sharing grants (people I share with / send SOS to)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'sharingGrants'), where('sharerUid', '==', uid)),
        (snap) => {
          setOutgoingGrants(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SharingGrant, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'sharingGrants')
      )
    );

    // 4. Incoming sharing grants (family members connected to me)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'sharingGrants'), where('viewerUid', '==', uid)),
        (snap) => {
          setIncomingGrants(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SharingGrant, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'sharingGrants')
      )
    );

    // 5. My own live location
    unsubs.push(
      onSnapshot(
        doc(db, 'liveLocations', uid),
        (snap) => {
          if (snap.exists()) {
            setMyLiveLocation({ id: snap.id, ...(snap.data() as Omit<LiveLocation, 'id'>) });
          } else {
            setMyLiveLocation(null);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `liveLocations/${uid}`)
      )
    );

    // 6. Family members' live locations authorized for me
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'liveLocations'),
          where('authorizedViewerUids', 'array-contains', uid)
        ),
        (snap) => {
          setSharedFamilyLocations(
            snap.docs
              .filter((d) => d.id !== uid)
              .map((d) => ({ id: d.id, ...(d.data() as Omit<LiveLocation, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'liveLocations')
      )
    );

    // 7. My location history
    unsubs.push(
      onSnapshot(
        query(collection(db, 'locationHistory'), where('userId', '==', uid)),
        (snap) => {
          setMyLocationHistory(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<LocationHistoryEntry, 'id'>) }))
              .sort((a, b) => (b.recordedAt?.toMillis() ?? 0) - (a.recordedAt?.toMillis() ?? 0))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'locationHistory')
      )
    );

    // 8. Shared family location history
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'locationHistory'),
          where('authorizedViewerUids', 'array-contains', uid)
        ),
        (snap) => {
          setSharedLocationHistory(
            snap.docs
              .filter((d) => (d.data() as LocationHistoryEntry).userId !== uid)
              .map((d) => ({ id: d.id, ...(d.data() as Omit<LocationHistoryEntry, 'id'>) }))
              .sort((a, b) => (b.recordedAt?.toMillis() ?? 0) - (a.recordedAt?.toMillis() ?? 0))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'locationHistory')
      )
    );

    // 9. Emergency alerts I sent
    unsubs.push(
      onSnapshot(
        query(collection(db, 'emergencyAlerts'), where('senderUid', '==', uid)),
        (snap) => {
          setSentAlerts(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<EmergencyAlert, 'id'>) }))
              .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'emergencyAlerts')
      )
    );

    // 10. Emergency alerts sent to me
    unsubs.push(
      onSnapshot(
        query(collection(db, 'emergencyAlerts'), where('recipientUids', 'array-contains', uid)),
        (snap) => {
          setReceivedAlerts(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<EmergencyAlert, 'id'>) }))
              .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'emergencyAlerts')
      )
    );

    // 11. Real-time notifications + browser notification fallback
    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('recipientUid', '==', uid)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
          setNotifications(items);
          setDataLoading(false);

          if (initialNotifLoadRef.current) {
            items.forEach((n) => seenNotifIdsRef.current.add(n.id));
            initialNotifLoadRef.current = false;
          } else {
            items.forEach((item) => {
              if (!seenNotifIdsRef.current.has(item.id) && !item.isRead) {
                seenNotifIdsRef.current.add(item.id);
                const isSos = item.type === 'sos_received';
                pushToast({
                  tone: isSos ? 'emergency' : 'info',
                  title: item.title,
                  body: item.body,
                });
                if (
                  typeof window !== 'undefined' &&
                  'Notification' in window &&
                  window.Notification.permission === 'granted'
                ) {
                  try {
                    new window.Notification(item.title, {
                      body: item.body,
                      tag: item.id,
                    });
                  } catch {
                    // ignore browser notification restrictions inside iframes
                  }
                }
              }
            });
          }
        },
        (err) => {
          setDataLoading(false);
          handleFirestoreError(err, OperationType.LIST, 'notifications');
        }
      )
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, firebaseUser, emailVerified, profile?.uid, pushToast]);

  const requestBrowserNotifications = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserNotifPermission('unsupported');
      return 'unsupported';
    }
    const perm = await window.Notification.requestPermission();
    setBrowserNotifPermission(perm);
    return perm;
  }, []);

  const enableLocationSharing = useCallback(async (): Promise<boolean> => {
    const activeProfile = profileRef.current;
    if (!activeProfile) return false;
    setGeoError(null);

    if (!('geolocation' in navigator)) {
      setGeoPermission('unsupported');
      setGeoError('Browser geolocation is not supported on this device.');
      return false;
    }

    try {
      const pos = await getCurrentPositionOnce(12000);
      setGeoPermission('granted');
      const { latitude, longitude, accuracy } = pos.coords;
      const now = Date.now();
      setLastLocalCoords({ lat: latitude, lng: longitude, accuracy, timestamp: now });

      const authorizedViewerUids = outgoingGrantsRef.current
        .filter((g) => g.canViewLocation)
        .map((g) => g.viewerUid);

      await publishLiveLocation({
        profile: activeProfile,
        isSharing: true,
        hasCoordinates: true,
        latitude,
        longitude,
        accuracy,
        addressLabel: formatCoordsLabel(latitude, longitude),
        authorizedViewerUids,
        recordHistory: true,
        source: 'live_update',
      });

      await updateUserProfileFields(activeProfile.uid, { isSharingLocation: true });
      await syncGrantsSharingState(outgoingGrantsRef.current, true, activeProfile);

      lastPublishAtRef.current = now;
      lastHistoryAtRef.current = now;
      setIsTrackingActive(true);

      // Start continuous watch while tab remains open
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      watchIdRef.current = navigator.geolocation.watchPosition(
        async (position) => {
          const currentProfile = profileRef.current;
          if (!currentProfile) return;
          const ts = Date.now();
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;
          const acc = position.coords.accuracy;
          setLastLocalCoords({ lat, lng, accuracy: acc, timestamp: ts });

          // Throttle Firestore writes to every 15s; record history breadcrumb every 90s
          if (ts - lastPublishAtRef.current < 15000) return;
          lastPublishAtRef.current = ts;

          const shouldRecordHistory = ts - lastHistoryAtRef.current >= 90000;
          if (shouldRecordHistory) {
            lastHistoryAtRef.current = ts;
          }

          const viewers = outgoingGrantsRef.current
            .filter((g) => g.canViewLocation)
            .map((g) => g.viewerUid);

          try {
            await publishLiveLocation({
              profile: currentProfile,
              isSharing: true,
              hasCoordinates: true,
              latitude: lat,
              longitude: lng,
              accuracy: acc,
              addressLabel: formatCoordsLabel(lat, lng),
              authorizedViewerUids: viewers,
              recordHistory: shouldRecordHistory,
              source: 'live_update',
            });
          } catch (err) {
            console.error('Failed publishing live update:', err);
          }
        },
        (watchErr) => {
          setGeoError(mapGeoError(watchErr));
          if (watchErr.code === 1) {
            setGeoPermission('denied');
            stopWatchOnly();
          }
        },
        {
          enableHighAccuracy: true,
          maximumAge: 10000,
          timeout: 20000,
        }
      );

      pushToast({
        tone: 'success',
        title: 'Live location sharing enabled',
        body:
          authorizedViewerUids.length > 0
            ? `Sharing live updates with ${authorizedViewerUids.length} approved contact${
                authorizedViewerUids.length === 1 ? '' : 's'
              } while this tab stays open.`
            : 'Live GPS active. Approve at least one family contact in Family Members to let them view your map pin.',
      });
      return true;
    } catch (err) {
      const msg = mapGeoError(err);
      setGeoError(msg);
      if (typeof err === 'object' && err !== null && 'code' in err && (err as GeolocationPositionError).code === 1) {
        setGeoPermission('denied');
      }
      pushToast({
        tone: 'warning',
        title: 'Location permission needed',
        body: msg,
      });
      return false;
    }
  }, [pushToast, stopWatchOnly]);

  const disableLocationSharing = useCallback(async () => {
    const activeProfile = profileRef.current;
    stopWatchOnly();
    if (!activeProfile) return;

    const authorizedViewerUids = outgoingGrantsRef.current
      .filter((g) => g.canViewLocation)
      .map((g) => g.viewerUid);

    if (myLiveLocation || lastLocalCoords) {
      const lat = lastLocalCoords?.lat ?? myLiveLocation?.latitude ?? 0;
      const lng = lastLocalCoords?.lng ?? myLiveLocation?.longitude ?? 0;
      const acc = lastLocalCoords?.accuracy ?? myLiveLocation?.accuracy ?? 0;
      const hasCoords = Boolean(lastLocalCoords || myLiveLocation?.hasCoordinates);
      await publishLiveLocation({
        profile: activeProfile,
        isSharing: false,
        hasCoordinates: hasCoords,
        latitude: lat,
        longitude: lng,
        accuracy: acc,
        addressLabel: hasCoords ? formatCoordsLabel(lat, lng) : 'Sharing stopped',
        authorizedViewerUids,
        recordHistory: false,
      });
    }

    await updateUserProfileFields(activeProfile.uid, { isSharingLocation: false });
    await syncGrantsSharingState(outgoingGrantsRef.current, false, activeProfile);

    pushToast({
      tone: 'info',
      title: 'Location sharing stopped',
      body: 'Your browser is no longer sending live GPS updates. Family members see that sharing is off.',
    });
  }, [lastLocalCoords, myLiveLocation, pushToast, stopWatchOnly]);

  const sendManualCheckIn = useCallback(async () => {
    const activeProfile = profileRef.current;
    if (!activeProfile) return;
    setGeoError(null);
    try {
      const pos = await getCurrentPositionOnce(12000);
      setGeoPermission('granted');
      const { latitude, longitude, accuracy } = pos.coords;
      setLastLocalCoords({ lat: latitude, lng: longitude, accuracy, timestamp: Date.now() });

      const viewers = outgoingGrantsRef.current
        .filter((g) => g.canViewLocation)
        .map((g) => g.viewerUid);

      await publishLiveLocation({
        profile: activeProfile,
        isSharing: isTrackingActive,
        hasCoordinates: true,
        latitude,
        longitude,
        accuracy,
        addressLabel: formatCoordsLabel(latitude, longitude),
        authorizedViewerUids: viewers,
        recordHistory: true,
        source: 'manual_checkin',
      });
      pushToast({
        tone: 'success',
        title: 'Location updated',
        body: `Recorded check-in at ${formatCoordsLabel(latitude, longitude)}.`,
      });
    } catch (err) {
      const msg = mapGeoError(err);
      setGeoError(msg);
      pushToast({ tone: 'warning', title: 'Could not refresh location', body: msg });
    }
  }, [isTrackingActive, pushToast]);

  const clearSavedLocation = useCallback(async () => {
    if (!profile) return;
    stopWatchOnly();
    await clearMySavedLocation(profile.uid);
    await updateUserProfileFields(profile.uid, { isSharingLocation: false });
    setLastLocalCoords(null);
    pushToast({
      tone: 'info',
      title: 'Saved location cleared',
      body: 'Your last known coordinates have been removed from Firestore.',
    });
  }, [profile, pushToast, stopWatchOnly]);

  const deleteHistoryItem = useCallback(
    async (id: string) => {
      await deleteLocationHistoryEntry(id);
      pushToast({
        tone: 'info',
        title: 'History entry deleted',
        body: 'The selected location record has been permanently removed.',
      });
    },
    [pushToast]
  );

  const clearAllHistory = useCallback(async () => {
    if (!profile) return 0;
    const count = await clearAllMyLocationHistory(profile.uid);
    pushToast({
      tone: 'info',
      title: 'Location history cleared',
      body: `Removed ${count} location history record${count === 1 ? '' : 's'}.`,
    });
    return count;
  }, [profile, pushToast]);

  const triggerEmergencySos = useCallback(
    async (params: { messageType: EmergencyMessageType; messageText: string }) => {
      const activeProfile = profileRef.current;
      if (!activeProfile) {
        throw new Error('You must be signed in to send an SOS alert.');
      }

      // Attempt to retrieve live permitted location; if unavailable, STILL send SOS!
      let hasLocation = false;
      let latitude = 0;
      let longitude = 0;
      let accuracy = 0;

      try {
        const pos = await getCurrentPositionOnce(7000);
        hasLocation = true;
        latitude = pos.coords.latitude;
        longitude = pos.coords.longitude;
        accuracy = pos.coords.accuracy;
        setGeoPermission('granted');
        setLastLocalCoords({ lat: latitude, lng: longitude, accuracy, timestamp: Date.now() });
      } catch {
        if (lastLocalCoords && Date.now() - lastLocalCoords.timestamp < 5 * 60 * 1000) {
          hasLocation = true;
          latitude = lastLocalCoords.lat;
          longitude = lastLocalCoords.lng;
          accuracy = lastLocalCoords.accuracy;
        }
      }

      const recipientUids = outgoingGrantsRef.current
        .filter((g) => g.canReceiveSos)
        .map((g) => g.viewerUid);

      const alertId = await createEmergencySosAlert({
        sender: activeProfile,
        messageType: params.messageType,
        messageText: params.messageText,
        hasLocation,
        latitude,
        longitude,
        accuracy,
        recipientUids,
      });

      return { alertId, hasLocation, recipientCount: recipientUids.length };
    },
    [lastLocalCoords]
  );

  const transitionAlertStatus = useCallback(
    async (alert: EmergencyAlert, nextStatus: AlertStatus) => {
      if (!profile) return;
      await updateEmergencyAlertStatus({ alert, nextStatus, actor: profile });
      pushToast({
        tone: 'success',
        title: 'Emergency alert updated',
        body: `Status changed to ${nextStatus.replace('_', ' ')}.`,
      });
    },
    [profile, pushToast]
  );

  const allAlerts = useMemo(() => {
    const map: Record<string, EmergencyAlert> = {};
    sentAlerts.forEach((a) => {
      map[a.id] = a;
    });
    receivedAlerts.forEach((a) => {
      map[a.id] = a;
    });
    return Object.values(map).sort(
      (a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0)
    );
  }, [sentAlerts, receivedAlerts]);

  const activeAlerts = useMemo(
    () =>
      allAlerts.filter(
        (a) => a.status === 'sos_sent' || a.status === 'alert_received' || a.status === 'acknowledged'
      ),
    [allAlerts]
  );

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const pendingIncomingInvitationsCount = useMemo(
    () => receivedInvitations.filter((i) => i.status === 'pending').length,
    [receivedInvitations]
  );

  return (
    <SafetyDataContext.Provider
      value={{
        dataLoading,
        sentInvitations,
        receivedInvitations,
        outgoingGrants,
        incomingGrants,
        myLiveLocation,
        sharedFamilyLocations,
        myLocationHistory,
        sharedLocationHistory,
        sentAlerts,
        receivedAlerts,
        allAlerts,
        activeAlerts,
        notifications,
        unreadNotificationCount,
        pendingIncomingInvitationsCount,
        isTrackingActive,
        geoPermission,
        geoError,
        lastLocalCoords,
        browserNotifPermission,
        requestBrowserNotifications,
        enableLocationSharing,
        disableLocationSharing,
        sendManualCheckIn,
        clearSavedLocation,
        deleteHistoryItem,
        clearAllHistory,
        triggerEmergencySos,
        transitionAlertStatus,
        toasts,
        dismissToast,
        pushToast,
      }}
    >
      {children}
    </SafetyDataContext.Provider>
  );
};

export function useSafetyData(): SafetyDataContextValue {
  const ctx = useContext(SafetyDataContext);
  if (!ctx) throw new Error('useSafetyData must be used inside SafetyDataProvider');
  return ctx;
}
