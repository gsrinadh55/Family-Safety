import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Crosshair,
  ExternalLink,
  Hospital,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  Play,
  RefreshCw,
  Square,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSafetyData } from '../contexts/SafetyDataContext';
import { MapMarkerPoint, SafetyMap } from '../components/SafetyMap';
import {
  buildGoogleMapsDirectionsUrl,
  formatRelativeTime,
  isLocationActivelyLive,
} from '../lib/formatters';
import {
  AmenityCategory,
  fetchNearbyAmenities,
  formatAmenityLabel,
  formatDistance,
  haversineDistanceMeters,
  NearbyAmenity,
} from '../lib/overpass';
import { DrivingRoute, fetchDrivingRoute, formatDuration } from '../lib/osrm';

type MapFilter = 'all' | 'live' | 'last_known' | 'sos';
type PanelTab = 'pins' | 'amenities';

interface RouteTarget {
  id: string;
  name: string;
  lat: number;
  lng: number;
  kind?: 'member' | 'hospital' | 'amenity' | 'destination';
}

const AMENITY_OPTIONS: Array<{ value: AmenityCategory; label: string }> = [
  { value: 'hospital', label: 'Hospitals' },
  { value: 'police', label: 'Police' },
  { value: 'pharmacy', label: 'Pharmacies' },
  { value: 'fire_station', label: 'Fire Stations' },
  { value: 'all', label: 'All Emergency' },
];

export const LiveMapPage: React.FC = () => {
  const { profile } = useAuth();
  const {
    myLiveLocation,
    sharedFamilyLocations,
    activeAlerts,
    isTrackingActive,
    lastLocalCoords,
    sendManualCheckIn,
  } = useSafetyData();
  const [searchParams] = useSearchParams();
  const [filter, setFilter] = useState<MapFilter>('all');
  const [panelTab, setPanelTab] = useState<PanelTab>('pins');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Explicit Start / Stop local watchPosition tracking state
  const [watchLocalGps, setWatchLocalGps] = useState(false);
  const [watchedCoords, setWatchedCoords] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
  } | null>(null);
  const [gpsWatchError, setGpsWatchError] = useState<string | null>(null);

  // Nearby amenities (Overpass API)
  const [showAmenities, setShowAmenities] = useState(false);
  const [amenityCategory, setAmenityCategory] = useState<AmenityCategory>('hospital');
  const [amenities, setAmenities] = useState<NearbyAmenity[]>([]);
  const [amenitiesLoading, setAmenitiesLoading] = useState(false);
  const [amenitiesError, setAmenitiesError] = useState<string | null>(null);

  // Click-map-to-select destination & OSRM route state
  const [pickDestinationMode, setPickDestinationMode] = useState(false);
  const [routeTarget, setRouteTarget] = useState<RouteTarget | null>(null);
  const [activeRoute, setActiveRoute] = useState<DrivingRoute | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const lastRouteOriginRef = useRef<{ lat: number; lng: number; targetId: string; ts: number } | null>(
    null
  );

  // Start navigator.geolocation.watchPosition() when Start Tracking or Route is active
  useEffect(() => {
    if (!watchLocalGps) return;
    if (!('geolocation' in navigator)) {
      setGpsWatchError('Geolocation is not supported in this browser.');
      return;
    }

    setGpsWatchError(null);
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setWatchedCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
        setGpsWatchError(null);
      },
      (err) => {
        setGpsWatchError(
          err.code === 1
            ? 'Location permission denied. Allow location access in your browser (requires HTTPS or localhost).'
            : 'Unable to retrieve your live GPS location.'
        );
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [watchLocalGps]);

  const handleStartTracking = () => {
    setGpsWatchError(null);
    setWatchLocalGps(true);
  };

  const handleStopTracking = () => {
    setWatchLocalGps(false);
    setGpsWatchError(null);
  };

  const effectiveSelfCoords = useMemo(() => {
    if (watchedCoords) {
      return {
        lat: watchedCoords.lat,
        lng: watchedCoords.lng,
        accuracy: watchedCoords.accuracy,
      };
    }
    if (lastLocalCoords) {
      return {
        lat: lastLocalCoords.lat,
        lng: lastLocalCoords.lng,
        accuracy: lastLocalCoords.accuracy,
      };
    }
    if (myLiveLocation?.hasCoordinates) {
      return {
        lat: myLiveLocation.latitude,
        lng: myLiveLocation.longitude,
        accuracy: myLiveLocation.accuracy,
      };
    }
    return null;
  }, [watchedCoords, lastLocalCoords, myLiveLocation]);

  const allMarkers: MapMarkerPoint[] = useMemo(() => {
    const items: MapMarkerPoint[] = [];

    // 1. Self marker
    if (effectiveSelfCoords) {
      const live = isTrackingActive || watchLocalGps;
      items.push({
        id: profile?.uid || 'self',
        name: `${profile?.fullName || 'You'} (You)`,
        subtitle: isTrackingActive
          ? 'Sharing live'
          : watchLocalGps
            ? 'Current location (tracking active)'
            : 'Your device',
        lat: effectiveSelfCoords.lat,
        lng: effectiveSelfCoords.lng,
        accuracy: effectiveSelfCoords.accuracy,
        isLive: live,
        isSelf: true,
        updatedAt: myLiveLocation?.updatedAt ?? null,
      });
    }

    // 2. Authorized family members
    sharedFamilyLocations.forEach((loc) => {
      if (!loc.hasCoordinates) return;
      const live = isLocationActivelyLive(loc.isSharing, loc.updatedAt);
      items.push({
        id: loc.userId,
        name: loc.userName,
        subtitle: live ? 'Sharing live with you' : 'Sharing paused — Last known',
        lat: loc.latitude,
        lng: loc.longitude,
        accuracy: loc.accuracy,
        isLive: live,
        updatedAt: loc.updatedAt,
      });
    });

    // 3. Active emergency SOS markers
    activeAlerts.forEach((alert) => {
      if (!alert.hasLocation) return;
      items.push({
        id: `alert:${alert.id}`,
        name: `${alert.senderName} — SOS`,
        subtitle: alert.messageText,
        lat: alert.latitude,
        lng: alert.longitude,
        accuracy: alert.accuracy,
        isLive: true,
        isEmergency: true,
        updatedAt: alert.createdAt,
        phone: alert.senderPhone,
      });
    });

    return items;
  }, [
    effectiveSelfCoords,
    watchLocalGps,
    myLiveLocation,
    sharedFamilyLocations,
    activeAlerts,
    isTrackingActive,
    profile?.fullName,
    profile?.uid,
  ]);

  // Honor ?member=, ?alert=, or ?routeLat=&routeLng=&routeName= deep links
  useEffect(() => {
    const memberParam = searchParams.get('member');
    const alertParam = searchParams.get('alert');
    const routeLat = Number(searchParams.get('routeLat'));
    const routeLng = Number(searchParams.get('routeLng'));
    const routeName = searchParams.get('routeName');

    if (alertParam) {
      setSelectedId(`alert:${alertParam}`);
    } else if (memberParam) {
      setSelectedId(memberParam);
    }

    if (Number.isFinite(routeLat) && Number.isFinite(routeLng) && searchParams.has('routeLat')) {
      setWatchLocalGps(true);
      setRouteTarget({
        id: searchParams.get('routeId') || `route:${routeLat},${routeLng}`,
        name: routeName || 'Destination',
        lat: routeLat,
        lng: routeLng,
        kind: 'amenity',
      });
    }
  }, [searchParams]);

  const filteredMarkers = useMemo(() => {
    switch (filter) {
      case 'live':
        return allMarkers.filter((m) => m.isLive && !m.isEmergency);
      case 'last_known':
        return allMarkers.filter((m) => !m.isLive && !m.isEmergency);
      case 'sos':
        return allMarkers.filter((m) => Boolean(m.isEmergency));
      default:
        return allMarkers;
    }
  }, [allMarkers, filter]);

  const amenityAnchor = useMemo<{ lat: number; lng: number; label: string } | null>(() => {
    if (
      selectedId &&
      !selectedId.startsWith('amenity:') &&
      !selectedId.startsWith('destination:')
    ) {
      const selectedPin = allMarkers.find((m) => m.id === selectedId);
      if (selectedPin) {
        return { lat: selectedPin.lat, lng: selectedPin.lng, label: selectedPin.name };
      }
    }
    if (effectiveSelfCoords) {
      return {
        lat: effectiveSelfCoords.lat,
        lng: effectiveSelfCoords.lng,
        label: 'your location',
      };
    }
    if (allMarkers.length > 0) {
      return { lat: allMarkers[0].lat, lng: allMarkers[0].lng, label: allMarkers[0].name };
    }
    return null;
  }, [selectedId, allMarkers, effectiveSelfCoords]);

  const loadAmenities = useCallback(
    async (lat: number, lng: number, category: AmenityCategory, signal?: AbortSignal) => {
      setAmenitiesLoading(true);
      setAmenitiesError(null);
      try {
        const results = await fetchNearbyAmenities(lat, lng, category, 2000, signal);
        if (!signal?.aborted) {
          setAmenities(results);
        }
      } catch (err) {
        if (signal?.aborted) return;
        setAmenitiesError(
          err instanceof Error ? err.message : 'Unable to fetch nearby amenities from OpenStreetMap.'
        );
      } finally {
        if (!signal?.aborted) {
          setAmenitiesLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!showAmenities || !amenityAnchor) return;
    const controller = new AbortController();
    void loadAmenities(amenityAnchor.lat, amenityAnchor.lng, amenityCategory, controller.signal);
    return () => controller.abort();
  }, [showAmenities, amenityAnchor?.lat, amenityAnchor?.lng, amenityCategory, loadAmenities]);

  // Fetch and auto-refresh OSRM driving route as watched GPS moves
  useEffect(() => {
    if (!routeTarget || !effectiveSelfCoords) return;

    const now = Date.now();
    const prev = lastRouteOriginRef.current;
    if (prev && prev.targetId === routeTarget.id) {
      const movedMeters = haversineDistanceMeters(
        prev.lat,
        prev.lng,
        effectiveSelfCoords.lat,
        effectiveSelfCoords.lng
      );
      if (movedMeters < 30 && now - prev.ts < 15000 && activeRoute) {
        return;
      }
      if (now - prev.ts < 5000 && activeRoute) {
        return;
      }
    }

    lastRouteOriginRef.current = {
      lat: effectiveSelfCoords.lat,
      lng: effectiveSelfCoords.lng,
      targetId: routeTarget.id,
      ts: now,
    };

    const controller = new AbortController();
    setRouteLoading(true);
    setRouteError(null);

    void fetchDrivingRoute(
      { lat: effectiveSelfCoords.lat, lng: effectiveSelfCoords.lng },
      { lat: routeTarget.lat, lng: routeTarget.lng },
      controller.signal
    )
      .then((route) => {
        if (!controller.signal.aborted) {
          setActiveRoute(route);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setRouteError(err instanceof Error ? err.message : 'Unable to load driving route.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setRouteLoading(false);
        }
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    routeTarget?.id,
    routeTarget?.lat,
    routeTarget?.lng,
    effectiveSelfCoords?.lat,
    effectiveSelfCoords?.lng,
  ]);

  const handleStartRoute = useCallback((target: RouteTarget) => {
    setWatchLocalGps(true);
    lastRouteOriginRef.current = null;
    setActiveRoute(null);
    setRouteError(null);
    setRouteTarget(target);
  }, []);

  const handleMapSelectDestination = useCallback(
    (coords: { lat: number; lng: number }) => {
      const destId = 'destination:custom';
      setPickDestinationMode(false);
      setSelectedId(destId);
      handleStartRoute({
        id: destId,
        name: `Destination (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`,
        lat: coords.lat,
        lng: coords.lng,
        kind: 'destination',
      });
    },
    [handleStartRoute]
  );

  const handleClearRoute = () => {
    setRouteTarget(null);
    setActiveRoute(null);
    setRouteError(null);
    lastRouteOriginRef.current = null;
    if (selectedId?.startsWith('destination:')) {
      setSelectedId(null);
    }
  };

  const handleToggleAmenities = () => {
    if (showAmenities) {
      setShowAmenities(false);
      if (selectedId?.startsWith('amenity:')) {
        setSelectedId(null);
      }
      setPanelTab('pins');
      return;
    }

    setShowAmenities(true);
    setPanelTab('amenities');

    if (!amenityAnchor) {
      setWatchLocalGps(true);
    }
  };

  const extraMarkers: MapMarkerPoint[] = useMemo(() => {
    const items = new Map<string, MapMarkerPoint>();
    if (showAmenities) {
      amenities.forEach((a) => {
        items.set(a.id, {
          id: a.id,
          name: a.name,
          subtitle: a.address || (a.emergency === 'yes' ? 'Emergency services available' : undefined),
          lat: a.lat,
          lng: a.lng,
          isLive: false,
          kind: 'amenity',
          amenity: a.amenity,
          distanceLabel: formatDistance(a.distanceMeters),
          phone: a.phone,
        });
      });
    }
    if (routeTarget && !allMarkers.some((m) => m.id === routeTarget.id) && !items.has(routeTarget.id)) {
      items.set(routeTarget.id, {
        id: routeTarget.id,
        name: routeTarget.name,
        lat: routeTarget.lat,
        lng: routeTarget.lng,
        isLive: false,
        kind: routeTarget.kind ?? 'destination',
      });
    }
    return Array.from(items.values());
  }, [showAmenities, amenities, routeTarget, allMarkers]);

  const combinedMarkers = useMemo(
    () => [...filteredMarkers, ...extraMarkers],
    [filteredMarkers, extraMarkers]
  );

  const handleRefreshMe = async () => {
    setRefreshing(true);
    try {
      await sendManualCheckIn();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'all', label: `All (${allMarkers.length})` },
              {
                id: 'live',
                label: `Live (${allMarkers.filter((m) => m.isLive && !m.isEmergency).length})`,
              },
              {
                id: 'last_known',
                label: `Last Known (${allMarkers.filter((m) => !m.isLive && !m.isEmergency).length})`,
              },
              {
                id: 'sos',
                label: `Active SOS (${allMarkers.filter((m) => m.isEmergency).length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={watchLocalGps}
            onClick={handleStartTracking}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default"
          >
            <Play className="w-3.5 h-3.5" />
            Start Tracking
          </button>

          <button
            type="button"
            disabled={!watchLocalGps}
            onClick={handleStopTracking}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default"
          >
            <Square className="w-3.5 h-3.5" />
            Stop Tracking
          </button>

          <button
            type="button"
            onClick={() => setPickDestinationMode((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              pickDestinationMode
                ? 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            {pickDestinationMode ? 'Click Map to Set Destination...' : 'Pick Destination'}
          </button>

          <button
            type="button"
            onClick={handleToggleAmenities}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              showAmenities
                ? 'bg-sky-600 border-sky-600 text-white hover:bg-sky-700'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Hospital className="w-3.5 h-3.5" />
            {showAmenities ? `Nearby (${amenities.length})` : 'Nearby Amenities'}
          </button>

          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefreshMe}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Update My Location
          </button>
        </div>
      </div>

      {gpsWatchError && (
        <div className="px-4 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-medium text-red-800 dark:text-red-200">
          {gpsWatchError}
        </div>
      )}

      {pickDestinationMode && (
        <div className="px-4 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs font-medium text-indigo-900 dark:text-indigo-200 flex items-center justify-between gap-3">
          <span>
            Click anywhere on the map to place a destination pin and calculate the OSRM driving route.
          </span>
          <button
            type="button"
            onClick={() => setPickDestinationMode(false)}
            className="font-semibold underline shrink-0"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Active OSRM Driving Route Banner */}
      {routeTarget && (
        <div className="bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Navigation className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                Driving Route to {routeTarget.name}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {!effectiveSelfCoords ? (
                  'Waiting for your GPS position...'
                ) : routeLoading && !activeRoute ? (
                  'Calculating driving route via OSRM...'
                ) : routeError ? (
                  <span className="text-red-600 dark:text-red-400">{routeError}</span>
                ) : activeRoute ? (
                  <>
                    <span className="font-mono font-semibold tabular-nums text-sky-800 dark:text-sky-300">
                      {formatDistance(activeRoute.distanceMeters)}
                    </span>{' '}
                    · Est.{' '}
                    <span className="font-semibold text-sky-800 dark:text-sky-300">
                      {formatDuration(activeRoute.durationSeconds)}
                    </span>
                    {watchLocalGps && ' · Live GPS tracking'}
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={buildGoogleMapsDirectionsUrl(routeTarget.lat, routeTarget.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F2140] text-white hover:bg-[#16305B]"
            >
              Open Maps
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={handleClearRoute}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Split Map + Family Markers / Nearby Amenities Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 xl:col-span-9">
          <SafetyMap
            markers={combinedMarkers}
            selectedMarkerId={selectedId}
            onSelectMarker={setSelectedId}
            routeCoordinates={activeRoute?.coordinates ?? null}
            routeTargetId={routeTarget?.id ?? null}
            pickDestinationMode={pickDestinationMode}
            onMapSelectDestination={handleMapSelectDestination}
            onShowRoute={(point) =>
              handleStartRoute({
                id: point.id,
                name: point.name,
                lat: point.lat,
                lng: point.lng,
                kind: point.kind,
              })
            }
            heightClass="h-[520px] lg:h-[640px]"
          />
        </div>

        <div className="lg:col-span-4 xl:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col max-h-[640px]">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg mb-3">
            <button
              type="button"
              onClick={() => setPanelTab('pins')}
              className={`flex-1 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                panelTab === 'pins'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Family Pins ({filteredMarkers.length})
            </button>
            <button
              type="button"
              onClick={() => {
                if (!showAmenities) {
                  handleToggleAmenities();
                } else {
                  setPanelTab('amenities');
                }
              }}
              className={`flex-1 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                panelTab === 'amenities'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Amenities ({showAmenities ? amenities.length : '2 km'})
            </button>
          </div>

          {panelTab === 'pins' ? (
            filteredMarkers.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
                <MapPin className="w-7 h-7 text-slate-400 mb-2" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  No locations to display
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Click &ldquo;Start Tracking&rdquo; to show your current location marker or wait for
                  an authorized family member.
                </p>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
                {filteredMarkers.map((m) => {
                  const active = selectedId === m.id;
                  return (
                    <div
                      key={m.id}
                      className={`p-3 rounded-xl transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-100 dark:bg-slate-800'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                      onClick={() => setSelectedId(m.id)}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {m.name}
                        </p>
                        <span
                          className={`text-[11px] font-bold shrink-0 ${
                            m.isEmergency
                              ? 'text-red-600 dark:text-red-400'
                              : m.isLive
                                ? 'text-teal-700 dark:text-teal-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {m.isEmergency ? 'SOS' : m.isLive ? 'LIVE' : 'LAST KNOWN'}
                        </span>
                      </div>
                      {m.subtitle && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
                          {m.subtitle}
                        </p>
                      )}
                      <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1.5">
                        {m.lat.toFixed(4)}, {m.lng.toFixed(4)} · {formatRelativeTime(m.updatedAt)}
                      </p>
                      <div className="flex items-center gap-3 mt-2">
                        {!m.isSelf && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStartRoute({
                                id: m.id,
                                name: m.name,
                                lat: m.lat,
                                lng: m.lng,
                                kind: 'member',
                              });
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                          >
                            <Navigation className="w-3 h-3" />
                            Show Route
                          </button>
                        )}
                        <a
                          href={buildGoogleMapsDirectionsUrl(m.lat, m.lng)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                        >
                          Maps
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                {AMENITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setAmenityCategory(opt.value)}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer ${
                      amenityCategory === opt.value
                        ? 'bg-sky-600 border-sky-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {amenityAnchor && (
                <div className="flex items-center justify-between gap-2 px-1 pb-2 mb-2 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="truncate">Within 2 km of {amenityAnchor.label}</span>
                  <button
                    type="button"
                    disabled={amenitiesLoading}
                    onClick={() =>
                      loadAmenities(amenityAnchor.lat, amenityAnchor.lng, amenityCategory)
                    }
                    className="font-semibold text-sky-700 dark:text-sky-400 hover:underline shrink-0 disabled:opacity-50"
                  >
                    Refresh
                  </button>
                </div>
              )}

              {amenitiesLoading ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
                  <Loader2 className="w-6 h-6 text-sky-600 animate-spin mb-2" />
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Searching OpenStreetMap amenities within 2 km...
                  </p>
                </div>
              ) : amenitiesError ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
                  <Hospital className="w-7 h-7 text-slate-400 mb-2" />
                  <p className="text-xs text-red-600 dark:text-red-400">{amenitiesError}</p>
                </div>
              ) : amenities.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
                  <Hospital className="w-7 h-7 text-slate-400 mb-2" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    No matching amenities within 2 km
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Try switching amenity type or click &ldquo;Start Tracking&rdquo; to search around
                    your GPS position.
                  </p>
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
                  {amenities.map((place) => {
                    const active = selectedId === place.id;
                    return (
                      <div
                        key={place.id}
                        className={`p-3 rounded-xl transition-colors cursor-pointer ${
                          active
                            ? 'bg-sky-50 dark:bg-sky-950/40'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                        onClick={() => setSelectedId(place.id)}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                              {place.name}
                            </p>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-400 mt-0.5">
                              {formatAmenityLabel(place.amenity)}
                            </p>
                          </div>
                          <span className="text-[11px] font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400 shrink-0">
                            {formatDistance(place.distanceMeters)}
                          </span>
                        </div>
                        {place.address && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">
                            {place.address}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-3 mt-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStartRoute({
                                id: place.id,
                                name: place.name,
                                lat: place.lat,
                                lng: place.lng,
                                kind: 'amenity',
                              });
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                          >
                            <Navigation className="w-3 h-3" />
                            Show Route
                          </button>
                          <a
                            href={buildGoogleMapsDirectionsUrl(place.lat, place.lng)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                          >
                            Maps
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          {place.phone && (
                            <a
                              href={`tel:${place.phone}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:underline"
                            >
                              <Phone className="w-3 h-3" />
                              {place.phone}
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
