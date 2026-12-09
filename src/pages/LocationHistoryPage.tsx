import React, { useMemo, useState } from 'react';
import { Clock, ExternalLink, MapPin, Navigation, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSafetyData } from '../contexts/SafetyDataContext';
import { MapMarkerPoint, SafetyMap } from '../components/SafetyMap';
import { LocationHistoryEntry } from '../types/safety';
import { buildGoogleMapsDirectionsUrl, formatDateTime, timestampToDate } from '../lib/formatters';

const SOURCE_LABELS: Record<LocationHistoryEntry['source'], string> = {
  live_update: 'Live Sharing Update',
  manual_checkin: 'Manual Check-In',
  sos_alert: 'Emergency SOS Alert',
};

export const LocationHistoryPage: React.FC = () => {
  const { profile } = useAuth();
  const { myLocationHistory, sharedLocationHistory, deleteHistoryItem, clearAllHistory } =
    useSafetyData();

  const [tab, setTab] = useState<'mine' | 'family'>('mine');
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [clearingAll, setClearingAll] = useState(false);

  const retentionDays = profile?.retentionDays ?? 14;
  const retentionCutoffMs = Date.now() - retentionDays * 24 * 60 * 60 * 1000;

  const visibleEntries = useMemo(() => {
    const raw = tab === 'mine' ? myLocationHistory : sharedLocationHistory;
    return raw.filter((entry) => {
      const date = timestampToDate(entry.recordedAt);
      if (!date) return true;
      return date.getTime() >= retentionCutoffMs;
    });
  }, [tab, myLocationHistory, sharedLocationHistory, retentionCutoffMs]);

  const selectedEntry = useMemo(
    () => visibleEntries.find((e) => e.id === selectedEntryId) || visibleEntries[0] || null,
    [visibleEntries, selectedEntryId]
  );

  const mapMarkers: MapMarkerPoint[] = useMemo(() => {
    if (!selectedEntry) return [];
    return [
      {
        id: selectedEntry.id,
        name: selectedEntry.userName,
        subtitle: SOURCE_LABELS[selectedEntry.source],
        lat: selectedEntry.latitude,
        lng: selectedEntry.longitude,
        accuracy: selectedEntry.accuracy,
        isLive: false,
        isEmergency: selectedEntry.source === 'sos_alert',
        updatedAt: selectedEntry.recordedAt,
      },
    ];
  }, [selectedEntry]);

  const handleDeleteEntry = async (id: string) => {
    setBusyId(id);
    try {
      await deleteHistoryItem(id);
      if (selectedEntryId === id) setSelectedEntryId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleClearAll = async () => {
    setClearingAll(true);
    try {
      await clearAllHistory();
      setSelectedEntryId(null);
    } finally {
      setClearingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Retention Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Consent-Based Location History
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
            Only updates recorded while you explicitly shared location or sent an SOS are stored.
            Showing records within your {retentionDays}-day retention window.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setTab('mine');
                setSelectedEntryId(null);
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                tab === 'mine'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              My History ({myLocationHistory.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('family');
                setSelectedEntryId(null);
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                tab === 'family'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Shared With Me ({sharedLocationHistory.length})
            </button>
          </div>

          {tab === 'mine' && myLocationHistory.length > 0 && (
            <button
              type="button"
              disabled={clearingAll}
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {clearingAll ? 'Clearing...' : 'Delete All My History'}
            </button>
          )}
        </div>
      </div>

      {/* Selected History Map Preview */}
      {selectedEntry && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {selectedEntry.userName} — {SOURCE_LABELS[selectedEntry.source]}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                {formatDateTime(selectedEntry.recordedAt)} · {selectedEntry.latitude.toFixed(5)},{' '}
                {selectedEntry.longitude.toFixed(5)}
              </p>
            </div>
            <a
              href={buildGoogleMapsDirectionsUrl(selectedEntry.latitude, selectedEntry.longitude)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0F2140] text-white hover:bg-[#16305B] whitespace-nowrap"
            >
              <Navigation className="w-3.5 h-3.5" />
              Open in Google Maps
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <SafetyMap
            markers={mapMarkers}
            selectedMarkerId={selectedEntry.id}
            heightClass="h-[320px]"
          />
        </div>
      )}

      {/* History Records Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        {visibleEntries.length === 0 ? (
          <div className="p-12 text-center">
            <Clock className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              No location history records
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {tab === 'mine'
                ? 'Enable live location sharing or tap One-Time Check-In on your dashboard to log a permitted entry.'
                : 'Location updates shared with you by authorized family members will appear here.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5 font-medium">Date & Time</th>
                  <th className="py-3 px-4 font-medium">Member</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">Coordinates</th>
                  <th className="py-3 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {visibleEntries.map((entry) => {
                  const isSelected = selectedEntry?.id === entry.id;
                  return (
                    <tr
                      key={entry.id}
                      onClick={() => setSelectedEntryId(entry.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-teal-50/60 dark:bg-teal-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3.5 px-5 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatDateTime(entry.recordedAt)}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {entry.userName}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {SOURCE_LABELS[entry.source]}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {entry.latitude.toFixed(5)}, {entry.longitude.toFixed(5)}
                      </td>
                      <td
                        className="py-3.5 px-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedEntryId(entry.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
                          >
                            <MapPin className="w-3 h-3" />
                            Map
                          </button>
                          {tab === 'mine' && (
                            <button
                              type="button"
                              disabled={busyId === entry.id}
                              onClick={() => handleDeleteEntry(entry.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50"
                            >
                              <Trash2 className="w-3 h-3" />
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
