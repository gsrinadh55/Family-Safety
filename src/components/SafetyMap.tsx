import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ExternalLink, Navigation, Phone } from 'lucide-react';
import {
  buildGoogleMapsDirectionsUrl,
  formatDateTime,
  formatRelativeTime,
  getInitials,
} from '../lib/formatters';
import { formatAmenityLabel } from '../lib/overpass';
import type { Timestamp } from 'firebase/firestore';

export interface MapMarkerPoint {
  id: string;
  name: string;
  subtitle?: string;
  lat: number;
  lng: number;
  accuracy?: number;
  isLive: boolean;
  isEmergency?: boolean;
  isSelf?: boolean;
  kind?: 'member' | 'hospital' | 'amenity' | 'destination';
  amenity?: string;
  distanceLabel?: string;
  updatedAt?: Timestamp | null;
  phone?: string;
}

interface SafetyMapProps {
  markers: MapMarkerPoint[];
  selectedMarkerId?: string | null;
  onSelectMarker?: (id: string | null) => void;
  routeCoordinates?: [number, number][] | null;
  routeTargetId?: string | null;
  onShowRoute?: (point: MapMarkerPoint) => void;
  pickDestinationMode?: boolean;
  onMapSelectDestination?: (coords: { lat: number; lng: number }) => void;
  heightClass?: string;
  defaultCenter?: { lat: number; lng: number };
  defaultZoom?: number;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getAmenityBadgeLetter(amenity?: string): string {
  switch (amenity) {
    case 'hospital':
      return 'H';
    case 'police':
      return 'P';
    case 'pharmacy':
      return '+';
    case 'fire_station':
      return 'F';
    default:
      return 'A';
  }
}

function createPinIcon(point: MapMarkerPoint, isSelected: boolean): L.DivIcon {
  const isAmenity = point.kind === 'hospital' || point.kind === 'amenity';
  const isDestination = point.kind === 'destination';

  const pinColors = isDestination
    ? 'bg-indigo-600 border-white text-white'
    : isAmenity
      ? 'bg-sky-600 border-white text-white'
      : point.isEmergency
        ? 'bg-red-600 border-red-200 text-white'
        : point.isSelf
          ? 'bg-[#0F2140] border-teal-300 text-white'
          : point.isLive
            ? 'bg-teal-600 border-white text-white'
            : 'bg-slate-600 border-white text-white';

  const tipColor = isDestination
    ? 'bg-indigo-600'
    : isAmenity
      ? 'bg-sky-600'
      : point.isEmergency
        ? 'bg-red-600'
        : point.isSelf
          ? 'bg-[#0F2140]'
          : point.isLive
            ? 'bg-teal-600'
            : 'bg-slate-600';

  const labelBox = isDestination
    ? 'bg-indigo-700 text-white border-indigo-800'
    : isAmenity
      ? 'bg-sky-700 text-white border-sky-800'
      : point.isEmergency
        ? 'bg-red-600 text-white border-red-700'
        : 'bg-white text-slate-900 border-slate-200';

  const statusText = isDestination
    ? point.distanceLabel || 'Destination'
    : isAmenity
      ? point.distanceLabel || formatAmenityLabel(point.amenity || 'hospital')
      : point.isEmergency
        ? 'SOS'
        : point.isLive
          ? 'LIVE'
          : 'Last known';

  const scaleClass = isSelected ? 'scale-110' : 'hover:scale-105';
  const safeName = escapeHtml(point.name);
  const badgeText = isDestination
    ? 'D'
    : isAmenity
      ? getAmenityBadgeLetter(point.amenity)
      : escapeHtml(getInitials(point.name));

  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    html: `
      <div class="w-max flex flex-col items-center cursor-pointer select-none" style="transform: translate(-50%, -100%);">
        <div class="px-2.5 py-1 rounded-md text-xs font-semibold shadow-md whitespace-nowrap mb-1 border ${labelBox}">
          ${safeName}
          <span class="ml-1.5 font-normal opacity-85">${escapeHtml(statusText)}</span>
        </div>
        <div class="w-10 h-10 rounded-full border-2 shadow-lg flex items-center justify-center font-bold text-xs transition-transform ${scaleClass} ${pinColors}">
          ${badgeText}
        </div>
        <div class="w-2.5 h-2.5 rotate-45 -mt-1.5 ${tipColor}"></div>
      </div>
    `,
  });
}

const MapCameraController: React.FC<{
  markers: MapMarkerPoint[];
  selectedMarkerId?: string | null;
  routeCoordinates?: [number, number][] | null;
  routeTargetId?: string | null;
  pickDestinationMode?: boolean;
  onMapSelectDestination?: (coords: { lat: number; lng: number }) => void;
  onClearSelection: () => void;
}> = ({
  markers,
  selectedMarkerId,
  routeCoordinates,
  routeTargetId,
  pickDestinationMode,
  onMapSelectDestination,
  onClearSelection,
}) => {
  const map = useMap();

  useMapEvents({
    click: (e) => {
      if (pickDestinationMode && onMapSelectDestination) {
        onMapSelectDestination({ lat: e.latlng.lat, lng: e.latlng.lng });
      } else {
        onClearSelection();
      }
    },
  });

  useEffect(() => {
    const container = map.getContainer();
    container.style.cursor = pickDestinationMode ? 'crosshair' : '';
  }, [map, pickDestinationMode]);

  useEffect(() => {
    const container = map.getContainer();
    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(container);
    return () => resizeObserver.disconnect();
  }, [map]);

  useEffect(() => {
    if (!routeCoordinates || routeCoordinates.length < 2) return;
    const bounds = L.latLngBounds(routeCoordinates);
    map.fitBounds(bounds, { padding: [56, 56], maxZoom: 16 });
    // Fit bounds when a new route target is chosen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, routeTargetId, Boolean(routeCoordinates && routeCoordinates.length > 1)]);

  const cameraKey = useMemo(
    () => markers.map((m) => `${m.id}:${m.lat.toFixed(5)},${m.lng.toFixed(5)}`).join('|'),
    [markers]
  );

  useEffect(() => {
    if (routeCoordinates && routeCoordinates.length > 1) {
      return;
    }

    if (selectedMarkerId) {
      const target = markers.find((m) => m.id === selectedMarkerId);
      if (target) {
        const nextZoom = Math.max(map.getZoom(), 15);
        map.setView([target.lat, target.lng], nextZoom, { animate: true });
        return;
      }
    }

    if (markers.length === 1) {
      map.setView([markers[0].lat, markers[0].lng], 14, { animate: true });
    } else if (markers.length > 1) {
      const bounds = L.latLngBounds(markers.map((m) => [m.lat, m.lng] as [number, number]));
      map.fitBounds(bounds, { padding: [64, 64], maxZoom: 15 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, cameraKey, selectedMarkerId]);

  return null;
};

const MemberMarkerPin: React.FC<{
  point: MapMarkerPoint;
  isSelected: boolean;
  onOpen: () => void;
  onClose: () => void;
  onShowRoute?: (point: MapMarkerPoint) => void;
}> = ({ point, isSelected, onOpen, onClose, onShowRoute }) => {
  const markerRef = useRef<L.Marker | null>(null);
  const isAmenity = point.kind === 'hospital' || point.kind === 'amenity';
  const isDestination = point.kind === 'destination';

  const icon = useMemo(
    () => createPinIcon(point, isSelected),
    [
      point.name,
      point.isEmergency,
      point.isSelf,
      point.isLive,
      point.kind,
      point.amenity,
      point.distanceLabel,
      isSelected,
    ]
  );

  const zIndexOffset = isDestination
    ? 480
    : isAmenity
      ? isSelected
        ? 450
        : 150
      : point.isEmergency
        ? 500
        : isSelected
          ? 400
          : point.isLive
            ? 200
            : 100;

  useEffect(() => {
    const marker = markerRef.current;
    if (!marker) return;

    if (isSelected && !marker.isPopupOpen()) {
      marker.openPopup();
    } else if (!isSelected && marker.isPopupOpen()) {
      marker.closePopup();
    }
  }, [isSelected]);

  return (
    <Marker
      ref={markerRef}
      position={[point.lat, point.lng]}
      icon={icon}
      zIndexOffset={zIndexOffset}
      title={`${point.name} (${
        isDestination
          ? 'SELECTED DESTINATION'
          : isAmenity
            ? formatAmenityLabel(point.amenity || 'hospital').toUpperCase()
            : point.isEmergency
              ? 'EMERGENCY SOS'
              : point.isLive
                ? 'LIVE'
                : 'LAST KNOWN LOCATION'
      })`}
      eventHandlers={{
        click: () => onOpen(),
        popupclose: () => {
          if (isSelected) {
            onClose();
          }
        },
      }}
    >
      <Popup maxWidth={300} minWidth={230} offset={[0, -76]}>
        <div className="p-0.5 text-slate-900 min-w-[220px]">
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <div>
              <p className="font-bold text-sm text-slate-900 leading-tight">{point.name}</p>
              {point.subtitle && (
                <p className="text-xs text-slate-600 mt-0.5">{point.subtitle}</p>
              )}
            </div>
          </div>

          <div className="text-xs font-semibold mb-2">
            {isDestination ? (
              <span className="text-indigo-700">SELECTED DESTINATION</span>
            ) : isAmenity ? (
              <span className="text-sky-700 uppercase">
                {formatAmenityLabel(point.amenity || 'hospital')}
                {point.distanceLabel ? ` · ${point.distanceLabel}` : ''}
              </span>
            ) : point.isEmergency ? (
              <span className="text-red-700">EMERGENCY SOS LOCATION</span>
            ) : point.isLive ? (
              <span className="text-teal-700">LIVE LOCATION</span>
            ) : (
              <span className="text-slate-600">LAST KNOWN LOCATION (Not live)</span>
            )}
          </div>

          <div className="space-y-1 text-xs text-slate-600 border-t border-slate-200 pt-2 mb-3">
            <div className="font-mono tabular-nums text-slate-800">
              {point.lat.toFixed(5)}, {point.lng.toFixed(5)}
            </div>
            {point.accuracy !== undefined && point.accuracy > 0 && (
              <div className="tabular-nums">Accuracy: ±{Math.round(point.accuracy)} m</div>
            )}
            {point.phone && (
              <div>
                Phone:{' '}
                <a href={`tel:${point.phone}`} className="font-semibold text-sky-700 hover:underline">
                  {point.phone}
                </a>
              </div>
            )}
            {!isAmenity && !isDestination && (
              <div>
                Updated: {formatRelativeTime(point.updatedAt)} ({formatDateTime(point.updatedAt)})
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onShowRoute && !point.isSelf && (
              <button
                type="button"
                onClick={() => onShowRoute(point)}
                className="inline-flex items-center justify-center gap-1.5 flex-1 px-3 py-2 text-xs font-semibold rounded-lg bg-sky-600 text-white hover:bg-sky-700 transition-colors cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" />
                Route
              </button>
            )}
            <a
              href={buildGoogleMapsDirectionsUrl(point.lat, point.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 flex-1 px-3 py-2 text-xs font-semibold rounded-lg bg-[#0F2140] !text-white hover:bg-[#16305B] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Maps
            </a>
            {point.phone && (
              <a
                href={`tel:${point.phone}`}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-100 transition-colors"
              >
                <Phone className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      </Popup>
    </Marker>
  );
};

export const SafetyMap: React.FC<SafetyMapProps> = ({
  markers,
  selectedMarkerId,
  onSelectMarker,
  routeCoordinates,
  routeTargetId,
  onShowRoute,
  pickDestinationMode = false,
  onMapSelectDestination,
  heightClass = 'h-[520px]',
  defaultCenter = { lat: 37.7749, lng: -122.4194 },
  defaultZoom = 11,
}) => {
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const activeSelectedId = selectedMarkerId !== undefined ? selectedMarkerId : internalSelectedId;

  const handleSelect = (id: string | null) => {
    if (onSelectMarker) {
      onSelectMarker(id);
    } else {
      setInternalSelectedId(id);
    }
  };

  const initialCenter = useMemo<[number, number]>(() => {
    if (markers.length > 0) {
      return [markers[0].lat, markers[0].lng];
    }
    return [defaultCenter.lat, defaultCenter.lng];
  }, [markers, defaultCenter]);

  return (
    <div
      className={`${heightClass} w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 relative isolate`}
    >
      <MapContainer
        center={initialCenter}
        zoom={markers.length > 0 ? 13 : defaultZoom}
        scrollWheelZoom={true}
        style={{ width: '100%', height: '100%' }}
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap contributors"
        />
        <MapCameraController
          markers={markers}
          selectedMarkerId={activeSelectedId}
          routeCoordinates={routeCoordinates}
          routeTargetId={routeTargetId}
          pickDestinationMode={pickDestinationMode}
          onMapSelectDestination={onMapSelectDestination}
          onClearSelection={() => handleSelect(null)}
        />
        {routeCoordinates && routeCoordinates.length > 1 && (
          <Polyline
            positions={routeCoordinates}
            pathOptions={{ color: '#0284c7', weight: 5, opacity: 0.9 }}
          />
        )}
        {markers.map((point) => (
          <MemberMarkerPin
            key={point.id}
            point={point}
            isSelected={activeSelectedId === point.id}
            onOpen={() => handleSelect(point.id)}
            onClose={() => handleSelect(null)}
            onShowRoute={onShowRoute}
          />
        ))}
      </MapContainer>
    </div>
  );
};
